import { api } from '@/shared/api/client';
import type { TrackingMode } from '@/shared/api/types';

export type MealSummary = {
  id: string;
  plannedDate: string;
  overdue: boolean;
  dishes: { recipeId: string; name: string; servings: number }[];
  shortageCount: number;
};
export type MealStockItem = {
  itemId: string;
  name: string;
  trackingMode: TrackingMode;
  unit: string;
  required: string | null;
  available: string | null;
  shortage: string | null;
  status: 'ENOUGH' | 'SHORT' | 'MISSING' | 'NEEDS_AMOUNT' | 'ITEM_ARCHIVED';
  expiresBeforeMeal: boolean;
  inActiveTrip: { tripId: string; status: 'DRAFT' | 'SHOPPING' } | null;
  dishes: { recipeId: string; name: string }[];
};
export type MealDetail = Omit<MealSummary, 'shortageCount' | 'dishes'> & {
  status: 'PLANNED' | 'CANCELLED' | 'COOKED';
  createdAt: string;
  updatedAt: string;
  dishes: (MealSummary['dishes'][number] & {
    id: string;
    recipeServings: number;
    cookedAt: string | null;
  })[];
  stockCheck: { checkDate: string; items: MealStockItem[] };
};
export type MealInput = {
  plannedDate: string;
  dishes: { recipeId: string; servings: number }[];
};
export type ShortageResult = {
  tripId: string;
  added: string[];
  alreadyInTrip: string[];
  notShort: string[];
};
const base = (householdId: string) =>
  `/households/${encodeURIComponent(householdId)}/meals`;
const path = (householdId: string, mealId: string) =>
  `${base(householdId)}/${encodeURIComponent(mealId)}`;
export const mealsApi = {
  addShortages: (
    householdId: string,
    mealId: string,
    tripId: string,
    itemIds: string[],
  ) =>
    api<ShortageResult>(
      `${path(householdId, mealId)}/shortages-to-trip`,
      'POST',
      { tripId, itemIds },
    ),
  list: (householdId: string, signal?: AbortSignal) =>
    api<MealSummary[]>(base(householdId), 'GET', undefined, { signal }),
  detail: (householdId: string, mealId: string, signal?: AbortSignal) =>
    api<MealDetail>(path(householdId, mealId), 'GET', undefined, { signal }),
  create: (householdId: string, input: MealInput) =>
    api<MealDetail>(base(householdId), 'POST', input),
  update: (householdId: string, mealId: string, input: MealInput) =>
    api<MealDetail>(path(householdId, mealId), 'PUT', input),
  cancel: (householdId: string, mealId: string) =>
    api<MealDetail>(`${path(householdId, mealId)}/cancel`, 'POST'),
};
