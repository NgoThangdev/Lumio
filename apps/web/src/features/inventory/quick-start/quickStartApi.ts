import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type {
  CatalogOption,
  CategoryOption,
  Item,
  StockLevel,
  TrackingMode,
} from '@/shared/api/types';
import type { AppLanguage } from '@/shared/i18n';

// Add Item currently constructs this wire shape inline rather than exporting a type.
export type InitialStock = {
  quantity?: string;
  level?: StockLevel;
  present?: boolean;
  backupCount?: number;
  expiryDate?: string | null;
  purchaseDate?: string | null;
  freezeDate?: string | null;
};
export type ItemTemplate = {
  key: string;
  name: string;
  trackingMode: TrackingMode;
  primaryUnit: string;
  categoryId: string | null;
  locationId: string | null;
  defaultStart: InitialStock;
};
export type Selection = {
  categoryId: string;
  locationId: string;
  initialStock: InitialStock;
};
export type BulkResult = {
  created: Item[];
  skipped: { templateKey: string; reason: string }[];
};
export function useItemTemplates(householdId: string, locale: AppLanguage) {
  return useQuery({
    queryKey: [...keys.household(householdId), 'item-templates', locale],
    queryFn: () =>
      api<ItemTemplate[]>(
        `/households/${householdId}/item-templates?locale=${locale}`,
      ),
  });
}
export function useQuickStartCatalog(householdId: string) {
  const categories = useQuery({
    queryKey: keys.catalog(householdId, 'categories'),
    queryFn: () =>
      api<CategoryOption[]>(`/households/${householdId}/categories`),
  });
  const locations = useQuery({
    queryKey: keys.catalog(householdId, 'locations'),
    queryFn: () => api<CatalogOption[]>(`/households/${householdId}/locations`),
  });
  return { categories, locations };
}
export function useBulkCreateItems(householdId: string) {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (body: {
      locale: AppLanguage;
      items: (Selection & { templateKey: string })[];
    }) =>
      api<BulkResult>(`/households/${householdId}/items/bulk`, 'POST', body),
    onSuccess: () => {
      for (const queryKey of [
        keys.items(householdId),
        keys.needsAttention(householdId),
        keys.recentActivity(householdId),
        keys.intelligencePrefix(householdId),
      ]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}
