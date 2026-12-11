import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  api,
  ApiError,
  isMutationOutcomeUnknown,
  OfflineBeforeSendError,
} from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { Household } from '@/shared/api/types';
import { localizedError, tr } from '@/shared/i18n';
import { Button, Notice } from '@/shared/ui/primitives';
import { useSnackbar } from '@/shared/ui/Snackbar';

export function HouseholdNameEditor({ household }: { household: Household }) {
  const queryClient = useQueryClient();
  const { notify } = useSnackbar();
  const [name, setName] = useState(household.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(value = name) {
    const next = value.trim();
    if (busy || !next || next.length > 120 || next === household.name) return;
    setBusy(true);
    setError('');
    try {
      const renamed = await api<{ id: string; name: string }>(
        `/households/${household.id}`,
        'PATCH',
        { name: next },
      );
      queryClient.setQueryData<Household[]>(keys.households, (current) =>
        current?.map((entry) =>
          entry.id === renamed.id ? { ...entry, name: renamed.name } : entry,
        ),
      );
      setName(renamed.name);
      notify({
        kind: 'success',
        message: tr('settings:householdRenamed', { name: renamed.name }),
      });
      void queryClient.invalidateQueries({ queryKey: keys.households });
    } catch (cause) {
      if (isMutationOutcomeUnknown(cause)) {
        setError(tr('settings:householdNameUncertain'));
        void queryClient.invalidateQueries({ queryKey: keys.households });
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError(tr('settings:invalidHouseholdName'));
      } else {
        notify({
          kind: 'error',
          message:
            cause instanceof OfflineBeforeSendError
              ? localizedError(cause)
              : tr('settings:saveFailed'),
          action: {
            label: tr('common:retry'),
            onClick: () => void save(next),
          },
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field-stack">
      <label>
        {tr('common:householdName')}
        <input
          value={name}
          maxLength={120}
          disabled={busy}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      {error && <Notice kind="error">{error}</Notice>}
      <Button
        disabled={busy || !name.trim() || name.trim() === household.name}
        onClick={() => void save()}
      >
        {busy ? tr('common:saving') : tr('settings:saveHouseholdName')}
      </Button>
    </div>
  );
}
