import type { TrackingMode } from '../../generated/prisma/client.js';

export interface RecipeSummary {
  id: string;
  name: string;
  servings: number;
  createdAt: Date;
  updatedAt: Date;
  ingredientCount: number;
}

export interface RecipeDetail extends Omit<RecipeSummary, 'ingredientCount'> {
  ingredients: Array<{
    id: string;
    itemId: string;
    quantity: string | null;
    item: {
      id: string;
      name: string;
      trackingMode: TrackingMode;
      primaryUnit: string;
      archivedAt: Date | null;
      illustrationKey: string | null;
    };
  }>;
}
