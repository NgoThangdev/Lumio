import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { TrackingMode } from '../generated/prisma/client.js';
import {
  CATALOG_NAME_MAX,
  normalizeCatalogName,
} from '../inventory/catalog-name.js';
import { parseQuantity } from '../inventory/quantity-validation.js';

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('RECIPE_INPUT_INVALID');
  return value as Record<string, unknown>;
}

export function parseRecipeInput(input: unknown) {
  const body = object(input);
  if (
    Object.keys(body).some(
      (key) => !['name', 'servings', 'ingredients'].includes(key),
    )
  )
    throw new BadRequestException('RECIPE_INPUT_INVALID');
  if (typeof body.name !== 'string')
    throw new BadRequestException('RECIPE_NAME_REQUIRED');
  const name = normalizeCatalogName(body.name);
  if (!name.name) throw new BadRequestException('RECIPE_NAME_REQUIRED');
  if (name.name.length > CATALOG_NAME_MAX)
    throw new BadRequestException('RECIPE_NAME_TOO_LONG');
  const servings = body.servings;
  if (
    typeof servings !== 'number' ||
    !Number.isInteger(servings) ||
    servings < 1 ||
    servings > 50
  )
    throw new BadRequestException('RECIPE_SERVINGS_INVALID');
  if (
    !Array.isArray(body.ingredients) ||
    body.ingredients.length < 1 ||
    body.ingredients.length > 50
  )
    throw new BadRequestException('RECIPE_INGREDIENTS_COUNT_INVALID');
  const seen = new Set<string>();
  const ingredients = body.ingredients.map((value: unknown) => {
    const ingredient = object(value);
    if (
      Object.keys(ingredient).some(
        (key) => !['itemId', 'quantity'].includes(key),
      ) ||
      typeof ingredient.itemId !== 'string' ||
      !ingredient.itemId.trim() ||
      (ingredient.quantity !== undefined &&
        ingredient.quantity !== null &&
        typeof ingredient.quantity !== 'string')
    )
      throw new BadRequestException('RECIPE_INPUT_INVALID');
    if (seen.has(ingredient.itemId))
      throw new BadRequestException('RECIPE_INGREDIENT_DUPLICATE');
    seen.add(ingredient.itemId);
    return {
      itemId: ingredient.itemId,
      quantity: (ingredient.quantity as string | null | undefined) ?? null,
    };
  });
  return { ...name, servings, ingredients };
}

export function validateIngredientAgainstItem(
  ingredient: { itemId: string; quantity: string | null },
  item: { archivedAt: Date | null; trackingMode: TrackingMode } | undefined,
) {
  if (!item) throw new NotFoundException('RECIPE_INGREDIENT_ITEM_NOT_FOUND');
  if (item.archivedAt)
    throw new ConflictException('RECIPE_INGREDIENT_ITEM_ARCHIVED');
  if (item.trackingMode !== 'QUANTITY') {
    if (ingredient.quantity !== null)
      throw new BadRequestException('RECIPE_INGREDIENT_QUANTITY_NOT_ALLOWED');
    return;
  }
  if (ingredient.quantity === null)
    throw new BadRequestException('RECIPE_INGREDIENT_QUANTITY_REQUIRED');
  try {
    if (!parseQuantity(ingredient.quantity, 'Use'))
      throw new Error('Invalid quantity');
  } catch {
    throw new BadRequestException('RECIPE_INGREDIENT_QUANTITY_INVALID');
  }
}
