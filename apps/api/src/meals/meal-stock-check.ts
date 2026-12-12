import {
  Prisma,
  type StockLevel,
  type TrackingMode,
} from '../generated/prisma/browser.js';
import { usableQuantityOn, type UseBatch } from '../inventory/plan-use.js';
import { purchasableSuggestionQuantity } from '../inventory/stock-intelligence.js';

type Decimal = InstanceType<typeof Prisma.Decimal>;
type ActiveTrip = { tripId: string; status: 'DRAFT' | 'SHOPPING' };

export interface StockCheckIngredient {
  itemId: string;
  quantity: Decimal | null;
}

export interface StockCheckDish {
  recipeId: string;
  recipeName: string;
  servings: number;
  recipeServings: number;
  cookedAt: Date | null;
  ingredients: StockCheckIngredient[];
}

export interface StockCheckItem {
  id: string;
  name: string;
  trackingMode: TrackingMode;
  primaryUnit: string;
  archivedAt: Date | null;
  openedTrackingEnabled: boolean;
  currentLevel: StockLevel | null;
  isPresent: boolean | null;
  backupCount: number;
  batches: Pick<UseBatch, 'quantity' | 'expiryDate' | 'openedUseByDate'>[];
}

export interface MealStockCheckInput {
  today: string;
  plannedDate: string;
  dishes: StockCheckDish[];
  items: ReadonlyMap<string, StockCheckItem>;
  activeTrips?: ReadonlyMap<string, ActiveTrip>;
}

export const SHORT_STATUSES = ['SHORT', 'MISSING', 'NEEDS_AMOUNT'] as const;
export type MealStockStatus =
  (typeof SHORT_STATUSES)[number] | 'ENOUGH' | 'ITEM_ARCHIVED';

export interface MealStockRow {
  itemId: string;
  name: string;
  trackingMode: TrackingMode;
  primaryUnit: string;
  requiredQuantity: string | null;
  availableQuantity: string | null;
  shortageQuantity: string | null;
  status: MealStockStatus;
  expiresBeforeMeal: boolean;
  inActiveTrip: ActiveTrip | null;
  dishes: { recipeId: string; name: string }[];
}

export function countShortages(rows: readonly MealStockRow[]): number {
  return rows.filter((row) =>
    SHORT_STATUSES.some((status) => status === row.status),
  ).length;
}

export function quantityString(quantity: Decimal | null): string | null {
  return (
    quantity?.toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP).toFixed() ?? null
  );
}

export function scaleIngredientQuantity(
  quantity: Decimal,
  dish: Pick<StockCheckDish, 'servings' | 'recipeServings'>,
): Decimal {
  return quantity.mul(dish.servings).div(dish.recipeServings);
}

/** Checks one meal independently; no stock is reserved or changed. */
export function computeMealStockCheck(input: MealStockCheckInput): {
  overdue: boolean;
  checkDate: string;
  items: MealStockRow[];
} {
  const overdue = input.plannedDate < input.today;
  const checkDate = overdue ? input.today : input.plannedDate;
  const totals = new Map<
    string,
    {
      knownSum: Decimal | null;
      hasUnknown: boolean;
      dishes: MealStockRow['dishes'];
    }
  >();
  for (const dish of input.dishes) {
    if (dish.cookedAt !== null) continue;
    for (const ingredient of dish.ingredients) {
      if (!input.items.has(ingredient.itemId)) {
        throw new Error(`Missing stock-check item: ${ingredient.itemId}`);
      }
      const total = totals.get(ingredient.itemId) ?? {
        knownSum: null,
        hasUnknown: false,
        dishes: [],
      };
      if (ingredient.quantity === null) {
        total.hasUnknown = true;
      } else {
        total.knownSum = (total.knownSum ?? new Prisma.Decimal(0)).plus(
          scaleIngredientQuantity(ingredient.quantity, dish),
        );
      }
      total.dishes.push({ recipeId: dish.recipeId, name: dish.recipeName });
      totals.set(ingredient.itemId, total);
    }
  }

  const rows: MealStockRow[] = [];
  for (const [itemId, total] of totals) {
    const item = input.items.get(itemId)!;
    let required: Decimal | null = null;
    let available: Decimal | null = null;
    let shortage: Decimal | null = null;
    let status: MealStockStatus;
    let expiresBeforeMeal = false;
    if (item.archivedAt !== null) {
      status = 'ITEM_ARCHIVED';
    } else if (item.trackingMode === 'FIVE_LEVEL') {
      status =
        (item.currentLevel !== null && item.currentLevel !== 'EMPTY') ||
        item.backupCount > 0
          ? 'ENOUGH'
          : 'MISSING';
    } else if (item.trackingMode === 'PRESENCE_BACKUP') {
      status =
        item.isPresent === true || item.backupCount > 0 ? 'ENOUGH' : 'MISSING';
    } else {
      required = total.knownSum;
      available = usableQuantityOn(item.batches, checkDate);
      if (total.hasUnknown && available.isZero()) {
        status = 'NEEDS_AMOUNT';
      } else if (required === null || available.gte(required)) {
        status = 'ENOUGH';
      } else {
        status = available.isZero() ? 'MISSING' : 'SHORT';
        shortage = purchasableSuggestionQuantity(
          required.minus(available),
          item.openedTrackingEnabled,
        ).toDecimalPlaces(6, Prisma.Decimal.ROUND_UP);
      }
      expiresBeforeMeal =
        status !== 'ENOUGH' &&
        !overdue &&
        usableQuantityOn(item.batches, input.today).gt(available);
    }
    rows.push({
      itemId,
      name: item.name,
      trackingMode: item.trackingMode,
      primaryUnit: item.primaryUnit,
      requiredQuantity: quantityString(required),
      availableQuantity: quantityString(available),
      shortageQuantity: quantityString(shortage),
      status,
      expiresBeforeMeal,
      inActiveTrip: input.activeTrips?.get(itemId) ?? null,
      dishes: total.dishes,
    });
  }
  const collator = new Intl.Collator('vi', { sensitivity: 'base' });
  rows.sort(
    (a, b) =>
      collator.compare(a.name, b.name) ||
      (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0),
  );
  return { overdue, checkDate, items: rows };
}
