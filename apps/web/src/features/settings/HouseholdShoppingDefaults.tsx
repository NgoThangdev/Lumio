import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  api,
  isMutationOutcomeUnknown,
  OfflineBeforeSendError,
} from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type {
  Household,
  HouseholdShoppingSettings as ShoppingSettings,
} from '@/shared/api/types';
import { localizedError, tr } from '@/shared/i18n';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { useSnackbar } from '@/shared/ui/Snackbar';

function ShoppingSettingsEditor({
  household,
  initial,
  onSaved,
}: {
  household: Household;
  initial: ShoppingSettings;
  onSaved: (result: ShoppingSettings) => Promise<boolean>;
}) {
  const { notify } = useSnackbar();
  const [cycle, setCycle] = useState(String(initial.defaultShoppingCycleDays));
  const [store, setStore] = useState(initial.defaultStore ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(
    body = {
      defaultShoppingCycleDays: Number(cycle),
      defaultStore: store.trim() || null,
    },
  ) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<ShoppingSettings>(
        `/households/${household.id}/shopping-settings`,
        'PATCH',
        body,
      );
      setCycle(String(result.defaultShoppingCycleDays));
      setStore(result.defaultStore ?? '');
      notify({
        kind: 'success',
        message: tr('settings:shoppingDefaultsSaved'),
      });
      try {
        if (await onSaved(result)) return;
      } catch {
        // The PATCH succeeded; a failed readback does not undo the saved values.
      }
      notify({
        kind: 'error',
        message: tr('settings:shoppingDefaultsRefreshWarning'),
      });
    } catch (cause) {
      if (isMutationOutcomeUnknown(cause)) {
        setError(tr('settings:shoppingDefaultsSaveUncertain'));
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError(
          tr(
            cause.code === 'INVALID_DEFAULT_STORE'
              ? 'settings:invalidDefaultStore'
              : 'settings:invalidShoppingCycle',
          ),
        );
      } else {
        notify({
          kind: 'error',
          message:
            cause instanceof OfflineBeforeSendError
              ? localizedError(cause)
              : tr('settings:saveFailed'),
          action: {
            label: tr('common:retry'),
            onClick: () => void save(body),
          },
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field-stack">
      {error && <Notice kind="error">{error}</Notice>}
      <label>
        {tr('settings:daysUntilNext')}
        <input
          type="number"
          min="1"
          max="30"
          step="1"
          value={cycle}
          disabled={busy}
          onChange={(event) => {
            setCycle(event.target.value);
          }}
        />
      </label>
      <label>
        {tr('settings:defaultStore')}
        <input
          value={store}
          maxLength={120}
          placeholder={tr('settings:noDefaultStore')}
          disabled={busy}
          onChange={(event) => {
            setStore(event.target.value);
          }}
        />
      </label>
      <p className="muted">{tr('settings:clearStoreField')}</p>
      <Button disabled={busy} onClick={() => void save()}>
        {busy ? tr('common:saving') : tr('settings:saveShoppingDefaults')}
      </Button>
    </div>
  );
}

export function HouseholdShoppingDefaults({
  household,
}: {
  household: Household;
}) {
  const queryClient = useQueryClient();
  const settingsKey = keys.shoppingSettings(household.id);
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () =>
      api<ShoppingSettings>(`/households/${household.id}/shopping-settings`),
  });

  return (
    <Card>
      <h2>
        {tr('common:shoppingDefaults')} {household.name}
      </h2>
      <p className="muted">{tr('settings:applyHouseholdS')}</p>
      {settings.isPending && (
        <p role="status">{tr('settings:loadingShoppingDefaults')}</p>
      )}
      {settings.isError && (
        <>
          <Notice kind="error">
            {tr('common:shoppingDefaultsLoaded')}{' '}
            {localizedError(settings.error)}
          </Notice>
          <Button variant="secondary" onClick={() => void settings.refetch()}>
            {tr('common:retryDefaults')}
          </Button>
        </>
      )}
      {settings.data &&
        (household.role === 'ADMIN' ? (
          <ShoppingSettingsEditor
            household={household}
            initial={settings.data}
            onSaved={async (result) => {
              queryClient.setQueryData(settingsKey, result);
              const results = await Promise.allSettled([
                queryClient.invalidateQueries(
                  { queryKey: settingsKey, exact: true, refetchType: 'active' },
                  { throwOnError: true },
                ),
                queryClient.invalidateQueries(
                  { queryKey: keys.intelligencePrefix(household.id) },
                  { throwOnError: true },
                ),
              ]);
              return results.every((entry) => entry.status === 'fulfilled');
            }}
          />
        ) : (
          <>
            <p>
              {tr('settings:shoppingCycleEvery')}{' '}
              {settings.data.defaultShoppingCycleDays} {tr('settings:days')}
            </p>
            <p>
              {tr('settings:defaultStore2')}{' '}
              {settings.data.defaultStore ?? tr('settings:noneSet')}
            </p>
            <p className="muted">{tr('settings:onlyHouseholdAdmin2')}</p>
          </>
        ))}
    </Card>
  );
}
