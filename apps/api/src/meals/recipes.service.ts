import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { requireActiveHousehold } from '../households/active-household.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RecipeDetail, RecipeSummary } from './dto/recipe-response.js';
import {
  parseRecipeInput,
  validateIngredientAgainstItem,
} from './recipe-validation.js';

const summarySelect = {
  id: true,
  name: true,
  servings: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class RecipesService {
  constructor(private readonly prisma: PrismaService) {}

  private async active<T>(
    actorId: string,
    householdId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await requireActiveHousehold(tx, actorId, householdId);
      return work(tx);
    });
  }

  async list(actorId: string, householdId: string): Promise<RecipeSummary[]> {
    return this.active(actorId, householdId, async (tx) => {
      const rows = await tx.recipe.findMany({
        where: { householdId, archivedAt: null },
        select: { ...summarySelect, _count: { select: { ingredients: true } } },
        orderBy: [{ nameKey: 'asc' }, { id: 'asc' }],
      });
      return rows.map(({ _count, ...row }) => ({
        ...row,
        ingredientCount: _count.ingredients,
      }));
    });
  }

  private async read(
    tx: Prisma.TransactionClient,
    householdId: string,
    id: string,
  ): Promise<RecipeDetail> {
    const recipe = await tx.recipe.findFirst({
      where: { id, householdId, archivedAt: null },
      select: {
        ...summarySelect,
        ingredients: {
          orderBy: [{ item: { name: 'asc' } }, { id: 'asc' }],
          select: {
            id: true,
            itemId: true,
            quantity: true,
            item: {
              select: {
                id: true,
                name: true,
                trackingMode: true,
                primaryUnit: true,
                archivedAt: true,
                illustrationKey: true,
              },
            },
          },
        },
      },
    });
    if (!recipe) throw new NotFoundException('RECIPE_NOT_FOUND');
    return {
      ...recipe,
      ingredients: recipe.ingredients.map((ingredient) => ({
        ...ingredient,
        quantity: ingredient.quantity?.toString() ?? null,
      })),
    };
  }

  detail(actorId: string, householdId: string, recipeId: string) {
    return this.active(actorId, householdId, (tx) =>
      this.read(tx, householdId, recipeId),
    );
  }

  private async lockRecipe(
    tx: Prisma.TransactionClient,
    householdId: string,
    recipeId: string,
  ) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Recipe" WHERE "id" = ${recipeId}
        AND "householdId" = ${householdId} AND "archivedAt" IS NULL FOR UPDATE
    `;
    if (!rows.length) throw new NotFoundException('RECIPE_NOT_FOUND');
  }

  private async validateItems(
    tx: Prisma.TransactionClient,
    householdId: string,
    ingredients: ReturnType<typeof parseRecipeInput>['ingredients'],
  ) {
    const ids = ingredients.map((ingredient) => ingredient.itemId);
    // Match lifecycle FOR UPDATE locks; lock in stable order across recipes.
    await tx.$queryRaw`
      SELECT "id" FROM "InventoryItem" WHERE "id" IN (${Prisma.join(ids)})
        AND "householdId" = ${householdId} ORDER BY "id" FOR SHARE
    `;
    const items = await tx.inventoryItem.findMany({
      where: { id: { in: ids }, householdId },
      select: { id: true, archivedAt: true, trackingMode: true },
    });
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const ingredient of ingredients)
      validateIngredientAgainstItem(ingredient, byId.get(ingredient.itemId));
  }

  private async save(
    actorId: string,
    householdId: string,
    input: unknown,
    recipeId?: string,
  ) {
    const { ingredients, ...fields } = parseRecipeInput(input);
    try {
      return await this.active(actorId, householdId, async (tx) => {
        if (recipeId !== undefined)
          await this.lockRecipe(tx, householdId, recipeId);
        await this.validateItems(tx, householdId, ingredients);
        const duplicate = await tx.recipe.findFirst({
          where: {
            householdId,
            nameKey: fields.nameKey,
            archivedAt: null,
            ...(recipeId === undefined ? {} : { id: { not: recipeId } }),
          },
          select: { id: true },
        });
        if (duplicate) throw new ConflictException('RECIPE_NAME_EXISTS');
        let id: string;
        if (recipeId === undefined) {
          const recipe = await tx.recipe.create({
            data: {
              ...fields,
              householdId,
              createdByUserId: actorId,
              ingredients: { createMany: { data: ingredients } },
            },
            select: { id: true },
          });
          id = recipe.id;
        } else {
          id = recipeId;
          await tx.recipe.update({ where: { id }, data: fields });
          await tx.recipeIngredient.deleteMany({ where: { recipeId: id } });
          await tx.recipeIngredient.createMany({
            data: ingredients.map((ingredient) => ({
              ...ingredient,
              recipeId: id,
            })),
          });
        }
        return this.read(tx, householdId, id);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('RECIPE_NAME_EXISTS');
      throw error;
    }
  }

  create(actorId: string, householdId: string, input: unknown) {
    return this.save(actorId, householdId, input);
  }

  update(
    actorId: string,
    householdId: string,
    recipeId: string,
    input: unknown,
  ) {
    return this.save(actorId, householdId, input, recipeId);
  }

  archive(actorId: string, householdId: string, recipeId: string) {
    return this.active(actorId, householdId, async (tx) => {
      await this.lockRecipe(tx, householdId, recipeId);
      const planned = await tx.mealDish.findFirst({
        where: { recipeId, meal: { status: 'PLANNED' } },
        select: { id: true },
      });
      if (planned) throw new ConflictException('RECIPE_IN_PLANNED_MEAL');
      await tx.recipe.update({
        where: { id: recipeId },
        data: { archivedAt: new Date() },
      });
    });
  }
}
