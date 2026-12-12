import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma, StockLevel } from '../generated/prisma/browser.js';
import {
  cookUndoEligibility,
  type CookUndoAction,
} from '../inventory/undo-eligibility.js';
import {
  scaleIngredientQuantity,
  type StockCheckDish,
  type StockCheckItem,
} from './meal-stock-check.js';

type Decimal = InstanceType<typeof Prisma.Decimal>;
type State = { level: StockLevel } | { present: boolean };
export type CookDish = StockCheckDish & { id: string };
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

export function parseDishIdsQuery(raw: unknown): string[] {
  const ids =
    typeof raw === 'string'
      ? [
          ...new Set(
            raw
              .split(',')
              .map((id) => id.trim())
              .filter(Boolean),
          ),
        ]
      : [];
  if (!ids.length) throw new BadRequestException('INVALID_DISH_IDS');
  return ids;
}

export function parseCookInput(body: unknown) {
  const input = record(body);
  if (
    !Array.isArray(input.dishIds) ||
    !input.dishIds.length ||
    !input.dishIds.every(validId)
  )
    throw new BadRequestException('INVALID_DISH_IDS');
  const dishIds = [...new Set(input.dishIds)];
  if (!Array.isArray(input.quantities))
    throw new BadRequestException('INVALID_QUANTITY');
  const quantities = new Map<string, Decimal>();
  for (const value of input.quantities) {
    const row = record(value);
    if (
      !validId(row.itemId) ||
      quantities.has(row.itemId) ||
      typeof row.quantity !== 'string' ||
      !/^\d{1,12}(\.\d{1,6})?$/.test(row.quantity)
    )
      throw new BadRequestException('INVALID_QUANTITY');
    quantities.set(row.itemId, new Prisma.Decimal(row.quantity));
  }
  const states = new Map<string, State>();
  if (input.states !== undefined && !Array.isArray(input.states))
    throw new BadRequestException('INVALID_STATE_UPDATE');
  for (const value of (input.states as unknown[] | undefined) ?? []) {
    const row = record(value);
    if (
      !validId(row.itemId) ||
      states.has(row.itemId) ||
      'level' in row === 'present' in row
    )
      throw new BadRequestException('INVALID_STATE_UPDATE');
    if (
      'level' in row &&
      Object.values(StockLevel).includes(row.level as StockLevel)
    )
      states.set(row.itemId, { level: row.level as StockLevel });
    else if ('present' in row && typeof row.present === 'boolean')
      states.set(row.itemId, { present: row.present });
    else throw new BadRequestException('INVALID_STATE_UPDATE');
  }
  return { dishIds, quantities, states };
}

export function selectCookDishes<
  T extends { id: string; cookedAt: Date | null },
>(dishes: T[], ids: string[]): T[] {
  const byId = new Map(dishes.map((dish) => [dish.id, dish]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length)
    throw new BadRequestException({
      code: 'DISH_NOT_IN_MEAL',
      dishIds: missing,
    });
  const cooked = ids.filter((id) => byId.get(id)!.cookedAt !== null);
  if (cooked.length)
    throw new ConflictException({
      code: 'DISH_ALREADY_COOKED',
      dishIds: cooked,
    });
  return ids.map((id) => byId.get(id)!);
}

export function mergeCookItems(
  dishes: CookDish[],
  itemsById: ReadonlyMap<string, StockCheckItem>,
  scaleFn = scaleIngredientQuantity,
) {
  const merged = new Map<
    string,
    {
      item: StockCheckItem;
      recipeQuantity: Decimal | null;
      dishes: { dishId: string; recipeId: string; name: string }[];
    }
  >();
  for (const dish of dishes) {
    if (dish.cookedAt) continue;
    for (const ingredient of dish.ingredients) {
      const item = itemsById.get(ingredient.itemId);
      if (!item) throw new ConflictException('COOK_PREVIEW_CHANGED');
      const row = merged.get(item.id) ?? {
        item,
        recipeQuantity: new Prisma.Decimal(0),
        dishes: [],
      };
      row.recipeQuantity =
        row.recipeQuantity === null || ingredient.quantity === null
          ? null
          : row.recipeQuantity.plus(scaleFn(ingredient.quantity, dish));
      if (!row.dishes.some((entry) => entry.dishId === dish.id))
        row.dishes.push({
          dishId: dish.id,
          recipeId: dish.recipeId,
          name: dish.recipeName,
        });
      merged.set(item.id, row);
    }
  }
  const rows = [...merged.values()].sort((a, b) =>
    a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0,
  );
  return {
    items: rows.filter((row) => !row.item.archivedAt),
    archivedItems: rows.filter((row) => row.item.archivedAt),
  };
}

export function assertQuantitySet(
  expectedIds: Iterable<string>,
  givenIds: Iterable<string>,
) {
  const expected = new Set(expectedIds),
    given = new Set(givenIds);
  const missing = [...expected].filter((id) => !given.has(id)),
    extra = [...given].filter((id) => !expected.has(id));
  if (missing.length || extra.length)
    throw new ConflictException({
      code: 'COOK_PREVIEW_CHANGED',
      missing,
      extra,
    });
}

export function resolveStateUpdates(
  states: ReadonlyMap<string, State>,
  itemsById: ReadonlyMap<string, StockCheckItem>,
) {
  const updates: {
    itemId: string;
    command:
      | { type: 'UPDATE_LEVEL'; level: StockLevel }
      | { type: 'SET_PRESENCE'; present: boolean };
  }[] = [];
  for (const [itemId, state] of states) {
    const item = itemsById.get(itemId);
    if (
      !item ||
      ('level' in state
        ? item.trackingMode !== 'FIVE_LEVEL'
        : item.trackingMode !== 'PRESENCE_BACKUP')
    )
      throw new BadRequestException('INVALID_STATE_UPDATE');
    if (item.archivedAt) throw new ConflictException('COOK_PREVIEW_CHANGED');
    if ('level' in state) {
      if (state.level !== item.currentLevel)
        updates.push({
          itemId,
          command: { type: 'UPDATE_LEVEL', level: state.level },
        });
    } else if (state.present !== item.isPresent)
      updates.push({
        itemId,
        command: { type: 'SET_PRESENCE', present: state.present },
      });
  }
  return updates;
}

export function capDeduction(requested: Decimal, usable: Decimal) {
  const deducted = Prisma.Decimal.min(requested, usable);
  return { deducted, shortfall: requested.minus(deducted) };
}

export function cookUndoInfo(
  cook: { createdAt: Date; userId: string; undoneAt: Date | null },
  actorId: string,
  now: Date,
  actions: CookUndoAction[] = [],
  mealBlocked = false,
) {
  return cookUndoEligibility({ cook, actorId, now, actions, mealBlocked });
}
