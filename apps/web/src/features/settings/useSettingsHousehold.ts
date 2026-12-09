import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { api } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { Household } from '@/shared/api/types';

/** Household selected for Settings through `?householdId=`, shared by the household and danger-zone sections. */
export function useSettingsHousehold() {
  const [searchParams, setSearchParams] = useSearchParams();
  const households = useQuery({
    queryKey: keys.households,
    queryFn: () => api<Household[]>('/households'),
  });
  const requestedId = searchParams.get('householdId');
  const selected = households.data?.find((entry) => entry.id === requestedId);

  function chooseHousehold(householdId: string) {
    const next = new URLSearchParams(searchParams);
    if (householdId) next.set('householdId', householdId);
    else next.delete('householdId');
    setSearchParams(next, { replace: true });
  }

  return { households, requestedId, selected, chooseHousehold };
}
