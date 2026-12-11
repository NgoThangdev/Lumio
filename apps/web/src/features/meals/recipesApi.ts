import { api } from '@/shared/api/client';
import type { TrackingMode } from '@/shared/api/types';

export type RecipeSummary = {
  id: string;
  name: string;
  servings: number;
  ingredientCount: number;
  createdAt: string;
  updatedAt: string;
};

export type RecipeDetail = Omit<RecipeSummary, 'ingredientCount'> & {
  ingredients: {
    id: string;
    itemId: string;
    quantity: string | null;
    item: {
      id: string;
      name: string;
      trackingMode: TrackingMode;
      primaryUnit: string;
      archivedAt: string | null;
      illustrationKey: string | null;
    };
  }[];
};

export type RecipeInput = {
  name: string;
  servings: number;
  ingredients: { itemId: string; quantity?: string | null }[];
};

const basePath = (householdId: string) =>
  `/households/${encodeURIComponent(householdId)}/recipes`;
const recipePath = (householdId: string, recipeId: string) =>
  `${basePath(householdId)}/${encodeURIComponent(recipeId)}`;

export const recipesApi = {
  list: (householdId: string, signal?: AbortSignal) =>
    api<RecipeSummary[]>(basePath(householdId), 'GET', undefined, { signal }),
  detail: (householdId: string, recipeId: string, signal?: AbortSignal) =>
    api<RecipeDetail>(recipePath(householdId, recipeId), 'GET', undefined, {
      signal,
    }),
  create: (householdId: string, input: RecipeInput) =>
    api<RecipeDetail>(basePath(householdId), 'POST', input),
  update: (householdId: string, recipeId: string, input: RecipeInput) =>
    api<RecipeDetail>(recipePath(householdId, recipeId), 'PUT', input),
  archive: (householdId: string, recipeId: string) =>
    api<void>(recipePath(householdId, recipeId), 'DELETE'),
};
