import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { Household } from '@/shared/api/types';

export function useHouseholdsList() {
  return useQuery({
    queryKey: keys.households,
    queryFn: () => api<Household[]>('/households'),
  });
}
