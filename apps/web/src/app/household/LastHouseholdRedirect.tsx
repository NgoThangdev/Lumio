import { useEffect } from 'react';
import { Navigate } from 'react-router';
import type { User } from '@/shared/api/types';
import {
  clearLastHouseholdId,
  readLastHouseholdId,
} from '@/shared/household/lastHousehold';
import { tr } from '@/shared/i18n';
import { useHouseholdsList } from './useHouseholdsList';

export function LastHouseholdRedirect({ user }: { user: User }) {
  const households = useHouseholdsList();
  const storedId = readLastHouseholdId(user.id);
  const valid = households.data?.some(({ id }) => id === storedId);
  const loading = households.isPending || households.isFetching;
  useEffect(() => {
    if (!loading && households.isSuccess && storedId && !valid) {
      clearLastHouseholdId(user.id);
    }
  }, [loading, households.isSuccess, storedId, valid, user.id]);

  if (loading)
    return (
      <p className="muted" role="status">
        {tr('common:loadingHouseholds')}
      </p>
    );
  return (
    <Navigate
      to={
        !households.isError && valid && storedId
          ? `/households/${encodeURIComponent(storedId)}/home`
          : '/households'
      }
      replace
    />
  );
}
