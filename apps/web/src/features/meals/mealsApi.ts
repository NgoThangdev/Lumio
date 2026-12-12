import { api } from '@/shared/api/client';
import type { StockLevel, TrackingMode } from '@/shared/api/types';

export type MealSummary = {
  id: string;
  plannedDate: string;
  overdue: boolean;
  dishes: {
    recipeId: string;
    name: string;
    servings: number;
    cookedAt: string | null;
    cookedByUserId: string | null;
    cookId: string | null;
  }[];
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
  cooks: {
    id: string;
    cookedAt: string;
    userId: string;
    undoneAt: string | null;
    undo: CookUndo;
  }[];
};
export type CookUndo = {
  eligible: boolean;
  expiresAt: string | null;
  reason: string | null;
};
export type CookPreviewItem = {
  itemId: string;
  name: string;
  unit: string;
  recipeQuantity: string | null;
  dishes: { dishId: string; recipeId: string; name: string }[];
} & (
  | { trackingMode: 'QUANTITY'; usableToday: string }
  | {
      trackingMode: 'FIVE_LEVEL' | 'PRESENCE_BACKUP';
      currentLevel: StockLevel | null;
      isPresent: boolean;
      backupCount: number;
    }
);
export type CookPreview = {
  items: CookPreviewItem[];
  archivedItems: CookPreviewItem[];
  undoable: boolean;
  notUndoableItems: { itemId: string; name: string }[];
};
export type CookInput = {
  dishIds: string[];
  quantities: { itemId: string; quantity: string }[];
  states?: (
    { itemId: string; level: StockLevel } | { itemId: string; present: boolean }
  )[];
};
export type CookResult = {
  meal: MealDetail;
  cookId: string;
  items: {
    itemId: string;
    requested: string;
    deducted: string;
    shortfall: string;
  }[];
  undo: CookUndo;
};
export type UndoCookResult = {
  meal: MealDetail;
  cookId: string;
  undoneAt: string;
  alreadyUndone: boolean;
  undos: {
    undoId: string;
    originalActionId: string;
    actionKind: 'INVENTORY' | 'STATE';
    itemId: string;
    stockRevision: number;
  }[];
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
  cookPreview: (
    householdId: string,
    mealId: string,
    dishIds: string[],
    signal?: AbortSignal,
  ) =>
    api<CookPreview>(
      `${path(householdId, mealId)}/cook-preview?${new URLSearchParams({ dishIds: dishIds.join(',') })}`,
      'GET',
      undefined,
      { signal },
    ),
  cook: (householdId: string, mealId: string, input: CookInput) =>
    api<CookResult>(`${path(householdId, mealId)}/cook`, 'POST', input),
  undoCook: (householdId: string, mealId: string, cookId: string) =>
    api<UndoCookResult>(
      `${path(householdId, mealId)}/cooks/${encodeURIComponent(cookId)}/undo`,
      'POST',
    ),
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
