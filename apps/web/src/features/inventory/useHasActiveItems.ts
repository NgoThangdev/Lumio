import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { Item } from '@/shared/api/types';

export function useHasActiveItems(householdId: string): boolean | undefined {
  const query = useQuery({
    queryKey: keys.items(householdId),
    queryFn: () => api<Item[]>(`/households/${householdId}/items`),
  });
  return query.data === undefined ? undefined : query.data.length > 0;
}
