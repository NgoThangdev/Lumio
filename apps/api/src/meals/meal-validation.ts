import { BadRequestException } from '@nestjs/common';
import { addCalendarDays } from '../inventory/stock-intelligence.js';

function object(input: unknown): Record<string, unknown> {
  return input !== null && typeof input === 'object' && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

export function parseMealInput(input: unknown, today: string) {
  const body = object(input);
  const date = body.plannedDate;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new BadRequestException('INVALID_PLANNED_DATE');
  const plannedDate = new Date(`${date}T00:00:00.000Z`);
  if (
    !Number.isFinite(plannedDate.getTime()) ||
    plannedDate.toISOString().slice(0, 10) !== date
  )
    throw new BadRequestException('INVALID_PLANNED_DATE');
  if (date < today || date > addCalendarDays(today, 14))
    throw new BadRequestException('PLANNED_DATE_OUT_OF_RANGE');
  if (
    !Array.isArray(body.dishes) ||
    body.dishes.length < 1 ||
    body.dishes.length > 10
  )
    throw new BadRequestException('INVALID_DISHES');
  const dishes = body.dishes.map(object);
  if (dishes.some((dish) => typeof dish.recipeId !== 'string'))
    throw new BadRequestException('INVALID_DISHES');
  if (new Set(dishes.map((dish) => dish.recipeId)).size !== dishes.length)
    throw new BadRequestException('DUPLICATE_RECIPE');
  if (
    dishes.some(
      (dish) =>
        dish.servings !== undefined &&
        (typeof dish.servings !== 'number' ||
          !Number.isInteger(dish.servings) ||
          dish.servings < 1 ||
          dish.servings > 50),
    )
  )
    throw new BadRequestException('INVALID_SERVINGS');
  return {
    plannedDate,
    dishes: dishes.map((dish) => ({
      recipeId: dish.recipeId as string,
      servings: dish.servings as number | undefined,
    })),
  };
}

export function parseShortagesInput(input: unknown) {
  const body = object(input);
  if (typeof body.tripId !== 'string' || !body.tripId.trim())
    throw new BadRequestException('INVALID_TRIP_ID');
  if (
    !Array.isArray(body.itemIds) ||
    body.itemIds.length < 1 ||
    body.itemIds.length > 500 ||
    body.itemIds.some((id: unknown) => typeof id !== 'string' || !id.trim()) ||
    new Set(body.itemIds).size !== body.itemIds.length
  )
    throw new BadRequestException('INVALID_ITEM_IDS');
  return { tripId: body.tripId, itemIds: body.itemIds as string[] };
}
