import { checkActiveHousehold } from '../households/active-household.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { InventoryStateService } from '../inventory/inventory-state.service.js';
import { InventoryUndoService } from '../inventory/inventory-undo.service.js';
import {
  itemBlocksCookUndo,
  UNDO_WINDOW_MS,
} from '../inventory/undo-eligibility.js';
import { localCalendarDate, usableQuantityOn } from '../inventory/plan-use.js';
import { MealPlansService } from './meal-plans.service.js';
import { quantityString } from './meal-stock-check.js';
import {
  assertQuantitySet,
  capDeduction,
  mergeCookItems,
  parseCookInput,
  parseDishIdsQuery,
  resolveStateUpdates,
  selectCookDishes,
} from './cook-validation.js';

@Injectable()
export class MealCookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly meals: MealPlansService,
    private readonly inventory: InventoryService,
    private readonly states: InventoryStateService,
    private readonly inventoryUndo: InventoryUndoService,
  ) {}

  private async dishes(
    tx: Prisma.TransactionClient,
    householdId: string,
    mealId: string,
    ids: string[],
  ) {
    const meal = await tx.meal.findFirst({
      where: { id: mealId, householdId },
      include: {
        dishes: { include: { recipe: { include: { ingredients: true } } } },
      },
    });
    if (!meal) throw new NotFoundException('MEAL_NOT_FOUND');
    if (meal.status !== 'PLANNED')
      throw new ConflictException('MEAL_NOT_EDITABLE');
    return selectCookDishes(meal.dishes, ids).map((dish) => ({
      id: dish.id,
      recipeId: dish.recipeId,
      recipeName: dish.recipe.name,
      servings: dish.servings,
      recipeServings: dish.recipe.servings,
      cookedAt: dish.cookedAt,
      ingredients: dish.recipe.ingredients,
    }));
  }

  private items(
    tx: Prisma.TransactionClient,
    householdId: string,
    ids: string[],
  ) {
    return tx.inventoryItem.findMany({
      where: { householdId, id: { in: ids } },
      include: { batches: { where: { quantity: { gt: 0 } } } },
      orderBy: { id: 'asc' },
    });
  }

  preview(
    actorId: string,
    householdId: string,
    mealId: string,
    rawDishIds: unknown,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await checkActiveHousehold(tx, actorId, householdId);
      const dishes = await this.dishes(
        tx,
        householdId,
        mealId,
        parseDishIdsQuery(rawDishIds),
      );
      const ids = [
        ...new Set(
          dishes.flatMap((dish) =>
            dish.ingredients.map((ingredient) => ingredient.itemId),
          ),
        ),
      ];
      const items = await this.items(tx, householdId, ids);
      const merged = mergeCookItems(
        dishes,
        new Map(items.map((item) => [item.id, item])),
      );
      const today = localCalendarDate(new Date());
      const serialize = ({
        item,
        recipeQuantity,
        dishes,
      }: (typeof merged.items)[number]) => ({
        itemId: item.id,
        name: item.name,
        trackingMode: item.trackingMode,
        unit: item.primaryUnit,
        recipeQuantity: quantityString(recipeQuantity),
        dishes,
        ...(item.trackingMode === 'QUANTITY'
          ? {
              usableToday: quantityString(
                usableQuantityOn(item.batches, today),
              ),
            }
          : {
              currentLevel: item.currentLevel,
              isPresent: item.isPresent,
              backupCount: item.backupCount,
            }),
      });
      const notUndoableItems = merged.items
        .filter((row) => itemBlocksCookUndo(row.item))
        .map(({ item }) => ({ itemId: item.id, name: item.name }));
      return {
        items: merged.items.map(serialize),
        archivedItems: merged.archivedItems.map(serialize),
        undoable: notUndoableItems.length === 0,
        notUndoableItems,
      };
    });
  }

  cook(actorId: string, householdId: string, mealId: string, body: unknown) {
    const input = parseCookInput(body);
    return this.meals.active(actorId, householdId, async (tx) => {
      await this.meals.lockMeal(tx, householdId, mealId);
      const dishes = await this.dishes(tx, householdId, mealId, input.dishIds);
      const ids = [
        ...new Set(
          dishes.flatMap((dish) =>
            dish.ingredients.map((ingredient) => ingredient.itemId),
          ),
        ),
      ];
      if (ids.length)
        await tx.$queryRaw`SELECT "id" FROM "InventoryItem" WHERE "householdId" = ${householdId} AND "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
      const items = await this.items(tx, householdId, ids);
      const byId = new Map(items.map((item) => [item.id, item]));
      const merged = mergeCookItems(dishes, byId);
      const quantityItems = merged.items.filter(
        (row) => row.item.trackingMode === 'QUANTITY',
      );
      assertQuantitySet(
        quantityItems.map((row) => row.item.id),
        input.quantities.keys(),
      );
      const transitions = resolveStateUpdates(input.states, byId);
      const now = new Date();
      const cook = await tx.mealCook.create({
        data: { mealId, userId: actorId, createdAt: now },
      });
      const actionIds: string[] = [],
        stateIds: string[] = [];
      const results: {
        itemId: string;
        requested: string;
        deducted: string;
        shortfall: string;
      }[] = [];
      for (const { item } of quantityItems) {
        const requested = input.quantities.get(item.id)!;
        const { deducted, shortfall } = capDeduction(
          requested,
          usableQuantityOn(item.batches, localCalendarDate(now)),
        );
        if (deducted.gt(0)) {
          const result = await this.inventory.useQuantityInTransaction(
            tx,
            actorId,
            householdId,
            byId.get(item.id)!,
            deducted,
          );
          actionIds.push(...result.actionIds);
        }
        results.push({
          itemId: item.id,
          requested: requested.toFixed(),
          deducted: deducted.toFixed(),
          shortfall: shortfall.toFixed(),
        });
      }
      for (const { itemId, command } of transitions) {
        const result = await this.states.transitionInTransaction(
          tx,
          actorId,
          householdId,
          itemId,
          command,
        );
        stateIds.push(result.action.id);
      }
      if (actionIds.length)
        await tx.inventoryAction.updateMany({
          where: { id: { in: actionIds } },
          data: { mealCookId: cook.id },
        });
      if (stateIds.length)
        await tx.inventoryStateAction.updateMany({
          where: { id: { in: stateIds } },
          data: { mealCookId: cook.id },
        });
      const updated = await tx.mealDish.updateMany({
        where: { mealId, id: { in: input.dishIds }, cookedAt: null },
        data: { cookedAt: now, cookedByUserId: actorId, cookId: cook.id },
      });
      if (updated.count !== input.dishIds.length)
        throw new ConflictException('DISH_ALREADY_COOKED');
      if (
        (await tx.mealDish.count({ where: { mealId, cookedAt: null } })) === 0
      )
        await tx.meal.update({
          where: { id: mealId },
          data: { status: 'COOKED' },
        });
      const meal = await this.meals.readInTransaction(
        tx,
        householdId,
        mealId,
        actorId,
      );
      return {
        meal,
        cookId: cook.id,
        items: results,
        undo: meal.cooks.find((entry) => entry.id === cook.id)!.undo,
      };
    });
  }

  undo(actorId: string, householdId: string, mealId: string, cookId: string) {
    return this.meals.active(actorId, householdId, async (tx) => {
      await this.meals.lockMeal(tx, householdId, mealId, true);
      const cook = await tx.mealCook.findFirst({
        where: { id: cookId, mealId },
        include: { inventoryActions: true, stateActions: true },
      });
      if (!cook) throw new NotFoundException('MEAL_COOK_NOT_FOUND');
      if (cook.userId !== actorId)
        throw new ForbiddenException('UNDO_ACTOR_REQUIRED');
      const actions = [
        ...cook.inventoryActions.map((action) => ({
          ...action,
          kind: 'INVENTORY' as const,
        })),
        ...cook.stateActions.map((action) => ({
          ...action,
          kind: 'STATE' as const,
        })),
      ].sort(
        (a, b) =>
          a.kind.localeCompare(b.kind) ||
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      );
      const buildResult = async (undoneAt: Date, alreadyUndone: boolean) => ({
        meal: await this.meals.readInTransaction(
          tx,
          householdId,
          mealId,
          actorId,
        ),
        cookId,
        undoneAt,
        undos: (
          await tx.inventoryUndo.findMany({
            where: {
              householdId,
              OR: [
                {
                  inventoryActionId: {
                    in: cook.inventoryActions.map((action) => action.id),
                  },
                },
                {
                  stateActionId: {
                    in: cook.stateActions.map((action) => action.id),
                  },
                },
              ],
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          })
        ).map((undo) => ({
          undoId: undo.id,
          originalActionId: undo.inventoryActionId ?? undo.stateActionId,
          actionKind: undo.inventoryActionId ? 'INVENTORY' : 'STATE',
          itemId: undo.itemId,
          stockRevision: undo.postStockRevision,
        })),
        alreadyUndone,
      });
      if (cook.undoneAt) return buildResult(cook.undoneAt, true);
      const now = new Date();
      if (now.getTime() > cook.createdAt.getTime() + UNDO_WINDOW_MS)
        throw new ConflictException('UNDO_WINDOW_EXPIRED');
      const meal = await tx.meal.findUniqueOrThrow({
        where: { id: mealId },
        include: { dishes: true },
      });
      if (
        meal.status !== 'PLANNED' &&
        (meal.status !== 'COOKED' || meal.dishes.some((dish) => !dish.cookedAt))
      )
        throw new ConflictException('MEAL_NOT_EDITABLE');
      const ids = [...new Set(actions.map((action) => action.itemId))].sort();
      const items = ids.length
        ? await tx.$queryRaw<
            Array<{
              id: string;
              stockRevision: number;
              trackingMode: string;
              openedTrackingEnabled: boolean;
              archivedAt: Date | null;
            }>
          >`SELECT "id", "stockRevision", "trackingMode", "openedTrackingEnabled", "archivedAt" FROM "InventoryItem" WHERE "householdId" = ${householdId} AND "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`
        : [];
      if (items.some((item) => item.archivedAt))
        throw new ConflictException('ITEM_ARCHIVED');
      if (items.some(itemBlocksCookUndo) || ids.length !== actions.length)
        throw new ConflictException('UNDO_UNSUPPORTED');
      const checked = [];
      for (const action of actions) {
        const item = items.find((item) => item.id === action.itemId);
        if (!item) throw new NotFoundException('ITEM_NOT_FOUND');
        const eligibility = await this.inventoryUndo.checkUndoEligibility(
          tx,
          actorId,
          householdId,
          item,
          action.kind,
          action.id,
          { mealCookId: cookId },
        );
        if (eligibility.kind === 'UNDONE')
          throw new ConflictException('UNDO_TARGET_CHANGED');
        checked.push({ item, eligibility });
      }
      for (const { item, eligibility } of checked)
        await this.inventoryUndo.applyUndoInTransaction(
          tx,
          actorId,
          householdId,
          item,
          eligibility,
        );
      await tx.mealDish.updateMany({
        where: { cookId },
        data: { cookedAt: null, cookedByUserId: null, cookId: null },
      });
      await tx.mealCook.update({
        where: { id: cookId },
        data: { undoneAt: now },
      });
      await tx.meal.update({
        where: { id: mealId },
        data: { status: 'PLANNED' },
      });
      return buildResult(now, false);
    });
  }
}
