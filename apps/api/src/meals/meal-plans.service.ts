import { cookUndoInfo } from './cook-validation.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { requireActiveHousehold } from '../households/active-household.js';
import { localCalendarDate } from '../inventory/plan-use.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  computeMealStockCheck,
  countShortages,
  type MealStockCheckInput,
} from './meal-stock-check.js';
import { parseMealInput, parseShortagesInput } from './meal-validation.js';

const mealInclude = {
  dishes: {
    include: { recipe: { include: { ingredients: true } } },
    orderBy: [{ recipe: { name: 'asc' as const } }, { id: 'asc' as const }],
  },
} satisfies Prisma.MealInclude;
type MealRow = Prisma.MealGetPayload<{ include: typeof mealInclude }>;
type Tx = Prisma.TransactionClient;
const dateString = (date: Date) => date.toISOString().slice(0, 10);

@Injectable()
export class MealPlansService {
  constructor(private readonly prisma: PrismaService) {}

  active<T>(
    actorId: string,
    householdId: string,
    work: (tx: Tx) => Promise<T>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await requireActiveHousehold(tx, actorId, householdId);
      return work(tx);
    });
  }

  async lockMeal(
    tx: Tx,
    householdId: string,
    mealId: string,
    allowEnded = false,
  ) {
    const rows = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT "status" FROM "Meal" WHERE "id" = ${mealId}
      AND "householdId" = ${householdId} FOR UPDATE
    `;
    if (!rows.length) throw new NotFoundException('MEAL_NOT_FOUND');
    if (!allowEnded && rows[0].status !== 'PLANNED')
      throw new ConflictException('MEAL_NOT_EDITABLE');
  }

  private async checks(
    tx: Tx,
    householdId: string,
    meals: MealRow[],
    withTrips: boolean,
  ) {
    const today = localCalendarDate(new Date());
    const itemIds = [
      ...new Set(
        meals.flatMap((meal) =>
          meal.dishes
            .filter((dish) => !dish.cookedAt)
            .flatMap((dish) =>
              dish.recipe.ingredients.map((ingredient) => ingredient.itemId),
            ),
        ),
      ),
    ];
    const items = await tx.inventoryItem.findMany({
      where: { householdId, id: { in: itemIds } },
      select: {
        id: true,
        name: true,
        trackingMode: true,
        primaryUnit: true,
        archivedAt: true,
        openedTrackingEnabled: true,
        currentLevel: true,
        isPresent: true,
        backupCount: true,
        batches: {
          where: { quantity: { gt: 0 } },
          select: { quantity: true, expiryDate: true, openedUseByDate: true },
        },
      },
    });
    const activeTrips = new Map<
      string,
      { tripId: string; status: 'DRAFT' | 'SHOPPING' }
    >();
    if (withTrips) {
      const entries = await tx.shoppingEntry.findMany({
        where: {
          itemId: { in: itemIds },
          status: { in: ['PENDING', 'PURCHASED'] },
          trip: {
            householdId,
            archivedAt: null,
            status: { in: ['DRAFT', 'SHOPPING'] },
          },
        },
        select: {
          itemId: true,
          tripId: true,
          trip: { select: { status: true } },
        },
        orderBy: [{ trip: { createdAt: 'desc' } }, { tripId: 'desc' }],
      });
      for (const entry of entries)
        if (
          !activeTrips.has(entry.itemId) &&
          (entry.trip.status === 'DRAFT' || entry.trip.status === 'SHOPPING')
        )
          activeTrips.set(entry.itemId, {
            tripId: entry.tripId,
            status: entry.trip.status,
          });
    }
    const itemMap = new Map(items.map((item) => [item.id, item]));
    return new Map(
      meals.map((meal) => {
        const input: MealStockCheckInput = {
          today,
          plannedDate: dateString(meal.plannedDate),
          items: itemMap,
          activeTrips,
          dishes: meal.dishes.map((dish) => ({
            recipeId: dish.recipeId,
            recipeName: dish.recipe.name,
            servings: dish.servings,
            recipeServings: dish.recipe.servings,
            cookedAt: dish.cookedAt,
            ingredients: dish.recipe.ingredients,
          })),
        };
        return [meal.id, computeMealStockCheck(input)];
      }),
    );
  }

  async list(actorId: string, householdId: string) {
    return this.active(actorId, householdId, async (tx) => {
      const meals = await tx.meal.findMany({
        where: { householdId, status: 'PLANNED' },
        include: mealInclude,
        orderBy: [{ plannedDate: 'asc' }, { id: 'asc' }],
      });
      const checks = await this.checks(tx, householdId, meals, false);
      return meals.map((meal) => ({
        id: meal.id,
        plannedDate: dateString(meal.plannedDate),
        overdue: checks.get(meal.id)!.overdue,
        dishes: meal.dishes.map((dish) => ({
          recipeId: dish.recipeId,
          name: dish.recipe.name,
          servings: dish.servings,
          cookedAt: dish.cookedAt,
          cookedByUserId: dish.cookedByUserId,
          cookId: dish.cookId,
        })),
        shortageCount: countShortages(checks.get(meal.id)!.items),
      }));
    });
  }

  async readInTransaction(
    tx: Tx,
    householdId: string,
    mealId: string,
    actorId: string,
  ) {
    const meal = await tx.meal.findFirst({
      where: { id: mealId, householdId },
      include: mealInclude,
    });
    if (!meal) throw new NotFoundException('MEAL_NOT_FOUND');
    const check =
      meal.status === 'PLANNED'
        ? (await this.checks(tx, householdId, [meal], true)).get(meal.id)!
        : {
            overdue: false,
            checkDate: dateString(meal.plannedDate),
            items: [],
          };
    return {
      id: meal.id,
      plannedDate: dateString(meal.plannedDate),
      status: meal.status,
      overdue: check.overdue,
      createdAt: meal.createdAt,
      updatedAt: meal.updatedAt,
      dishes: meal.dishes.map((dish) => ({
        id: dish.id,
        recipeId: dish.recipeId,
        name: dish.recipe.name,
        servings: dish.servings,
        recipeServings: dish.recipe.servings,
        cookedAt: dish.cookedAt,
        cookId: dish.cookId,
        cookedByUserId: dish.cookedByUserId,
      })),
      cooks: (
        await tx.mealCook.findMany({
          where: { mealId },
          include: {
            inventoryActions: {
              include: {
                item: {
                  select: {
                    stockRevision: true,
                    trackingMode: true,
                    openedTrackingEnabled: true,
                    archivedAt: true,
                  },
                },
              },
            },
            stateActions: {
              include: {
                item: {
                  select: {
                    stockRevision: true,
                    trackingMode: true,
                    openedTrackingEnabled: true,
                    archivedAt: true,
                  },
                },
              },
            },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        })
      ).map((cook) => ({
        id: cook.id,
        cookedAt: cook.createdAt,
        userId: cook.userId,
        undoneAt: cook.undoneAt,
        undo: cookUndoInfo(
          cook,
          actorId,
          new Date(),
          [
            ...cook.inventoryActions.map((action) => ({
              ...action,
              kind: 'INVENTORY' as const,
            })),
            ...cook.stateActions.map((action) => ({
              ...action,
              kind: 'STATE' as const,
            })),
          ],
          meal.status !== 'PLANNED' &&
            (meal.status !== 'COOKED' ||
              meal.dishes.some((dish) => !dish.cookedAt)),
        ),
      })),
      stockCheck: {
        checkDate: check.checkDate,
        items: check.items.map(
          ({
            primaryUnit,
            requiredQuantity,
            availableQuantity,
            shortageQuantity,
            ...row
          }) => ({
            ...row,
            unit: primaryUnit,
            required: row.status === 'NEEDS_AMOUNT' ? null : requiredQuantity,
            available: row.status === 'NEEDS_AMOUNT' ? null : availableQuantity,
            shortage: shortageQuantity,
          }),
        ),
      },
    };
  }

  detail(actorId: string, householdId: string, mealId: string) {
    return this.active(actorId, householdId, (tx) =>
      this.readInTransaction(tx, householdId, mealId, actorId),
    );
  }

  private save(
    actorId: string,
    householdId: string,
    body: unknown,
    mealId?: string,
  ) {
    const input = parseMealInput(body, localCalendarDate(new Date()));
    return this.active(actorId, householdId, async (tx) => {
      if (mealId !== undefined) {
        await this.lockMeal(tx, householdId, mealId);
        if (
          await tx.mealDish.findFirst({
            where: { mealId, cookedAt: { not: null } },
            select: { id: true },
          })
        )
          throw new ConflictException('MEAL_NOT_EDITABLE');
      }
      const ids = input.dishes.map((dish) => dish.recipeId);
      const recipes = await tx.$queryRaw<
        Array<{ id: string; servings: number; archivedAt: Date | null }>
      >`
        SELECT "id", "servings", "archivedAt" FROM "Recipe"
        WHERE "id" IN (${Prisma.join(ids)}) AND "householdId" = ${householdId}
        ORDER BY "id" FOR SHARE
      `;
      if (recipes.length !== ids.length)
        throw new NotFoundException('RECIPE_NOT_FOUND');
      if (recipes.some((recipe) => recipe.archivedAt))
        throw new ConflictException('RECIPE_ARCHIVED');
      const dishes = input.dishes.map((dish) => ({
        recipeId: dish.recipeId,
        servings:
          dish.servings ??
          recipes.find((recipe) => recipe.id === dish.recipeId)!.servings,
      }));
      let id: string;
      if (mealId === undefined) {
        const meal = await tx.meal.create({
          data: {
            householdId,
            createdByUserId: actorId,
            plannedDate: input.plannedDate,
            status: 'PLANNED',
            dishes: { createMany: { data: dishes } },
          },
        });
        id = meal.id;
      } else {
        id = mealId;
        await tx.meal.update({
          where: { id },
          data: { plannedDate: input.plannedDate },
        });
        await tx.mealDish.deleteMany({ where: { mealId: id } });
        await tx.mealDish.createMany({
          data: dishes.map((dish) => ({ ...dish, mealId: id })),
        });
      }
      return this.readInTransaction(tx, householdId, id, actorId);
    });
  }

  create(actorId: string, householdId: string, body: unknown) {
    return this.save(actorId, householdId, body);
  }
  update(actorId: string, householdId: string, mealId: string, body: unknown) {
    return this.save(actorId, householdId, body, mealId);
  }
  cancel(actorId: string, householdId: string, mealId: string) {
    return this.active(actorId, householdId, async (tx) => {
      await this.lockMeal(tx, householdId, mealId);
      await tx.meal.update({
        where: { id: mealId },
        data: {
          status: (await tx.mealDish.findFirst({
            where: { mealId, cookedAt: { not: null } },
            select: { id: true },
          }))
            ? 'COOKED'
            : 'CANCELLED',
        },
      });
      return this.readInTransaction(tx, householdId, mealId, actorId);
    });
  }

  shortages(
    actorId: string,
    householdId: string,
    mealId: string,
    body: unknown,
  ) {
    const { tripId, itemIds } = parseShortagesInput(body);
    return this.active(actorId, householdId, async (tx) => {
      const trips = await tx.$queryRaw<
        Array<{ status: string; archivedAt: Date | null }>
      >`
        SELECT "status", "archivedAt" FROM "ShoppingTrip" WHERE "id" = ${tripId} AND "householdId" = ${householdId} FOR UPDATE
      `;
      if (!trips.length)
        throw new NotFoundException(
          'Shopping trip was not found in this household.',
        );
      if (trips[0].archivedAt) throw new ConflictException('TRIP_ARCHIVED');
      if (!['DRAFT', 'SHOPPING'].includes(trips[0].status))
        throw new ConflictException('This trip is already finished.');
      await this.lockMeal(tx, householdId, mealId);
      // Only the write operation locks items, to serialize with item archive.
      await tx.$queryRaw`SELECT "id" FROM "InventoryItem" WHERE "householdId" = ${householdId} AND "id" IN (${Prisma.join(itemIds)}) ORDER BY "id" FOR UPDATE`;
      const detail = await this.readInTransaction(
        tx,
        householdId,
        mealId,
        actorId,
      );
      const byId = new Map(
        detail.stockCheck.items.map((row) => [row.itemId, row]),
      );
      const invalid = itemIds.filter((id) => !byId.has(id));
      if (invalid.length)
        throw new BadRequestException({
          code: 'ITEM_NOT_IN_MEAL',
          itemIds: invalid,
        });
      const existing = new Set(
        (
          await tx.shoppingEntry.findMany({
            where: { tripId, itemId: { in: itemIds } },
            select: { itemId: true },
          })
        ).map((entry) => entry.itemId),
      );
      const added: string[] = [],
        alreadyInTrip: string[] = [],
        notShort: string[] = [];
      for (const id of itemIds) {
        if (existing.has(id)) alreadyInTrip.push(id);
        else if (
          ['SHORT', 'MISSING', 'NEEDS_AMOUNT'].includes(byId.get(id)!.status)
        )
          added.push(id);
        else notShort.push(id);
      }
      if (added.length)
        await tx.shoppingEntry.createMany({
          data: added.map((itemId) => ({
            tripId,
            itemId,
            mealId,
            source: 'RECIPE',
            priority: 'MUST_BUY',
            suggestedQuantity: byId.get(itemId)!.shortage,
            suggestedReason: null,
          })),
        });
      return { tripId, added, alreadyInTrip, notShort };
    });
  }
}
