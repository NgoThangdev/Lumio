import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  api,
  ApiError,
  OfflineBeforeSendError,
  isMutationOutcomeUnknown,
} from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { CategoryOption, Household } from '@/shared/api/types';
import {
  shoppingSections,
  type CategoryShoppingSection,
} from '@/shared/shoppingSections';
import { localizedEnum, localizedError, tr } from '@/shared/i18n';
import { Notice } from '@/shared/ui/primitives';
import { useSnackbar } from '@/shared/ui/Snackbar';
import { DefaultRow, type DefaultChange } from './CategoryDefaultsEditor';

export type CatalogCategory = CategoryOption & {
  shoppingSection: CategoryShoppingSection | null;
};

export function CategorySettingsPanel({
  household,
  category,
  busy,
  setBusy,
}: {
  household: Household;
  category: CatalogCategory;
  busy: boolean;
  setBusy: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const { notify } = useSnackbar();
  const categoryKey = keys.catalog(household.id, 'categories');
  const [error, setError] = useState('');

  async function save(
    change: DefaultChange | { shoppingSection: CategoryShoppingSection | null },
  ) {
    if (busy || household.role !== 'ADMIN') return;
    const section = 'shoppingSection' in change;
    setBusy(category.id);
    setError('');
    try {
      const saved = await api<CatalogCategory>(
        `/households/${household.id}/categories/${category.id}${section ? '' : '/inventory-defaults'}`,
        'PATCH',
        change,
      );
      queryClient.setQueryData<CatalogCategory[]>(categoryKey, (current) =>
        current?.map((entry) =>
          entry.id === saved.id ? { ...entry, ...saved } : entry,
        ),
      );
      notify({
        kind: 'success',
        message: section
          ? tr('settings:nowAppearsUnder', {
              name: saved.name,
              section: localizedEnum(saved.shoppingSection ?? 'OTHER'),
            })
          : tr('settings:inventoryDefaultSaved', { name: saved.name }),
      });
      const refreshes = await Promise.allSettled([
        queryClient.invalidateQueries(
          { queryKey: categoryKey, exact: true, refetchType: 'all' },
          { throwOnError: true },
        ),
        ...(section
          ? [
              queryClient.invalidateQueries(
                {
                  queryKey: keys.tripDetailsPrefix(household.id),
                  refetchType: 'all',
                },
                { throwOnError: true },
              ),
            ]
          : []),
      ]);
      if (refreshes.some((result) => result.status === 'rejected'))
        notify({
          kind: 'error',
          message: tr('settings:catalogSavedRefreshWarning'),
        });
    } catch (cause) {
      const message =
        cause instanceof OfflineBeforeSendError
          ? localizedError(cause)
          : isMutationOutcomeUnknown(cause)
            ? tr('settings:catalogChangeResult')
            : section
              ? tr('settings:catalogMappingRejected', {
                  error:
                    cause instanceof ApiError && cause.status === 400
                      ? localizedError(cause)
                      : tr('settings:saveFailed'),
                })
              : tr('settings:inventoryDefaultRejected', {
                  name: category.name,
                  error:
                    cause instanceof ApiError && cause.status === 400
                      ? localizedError(cause)
                      : tr('settings:saveFailed'),
                });
      if (
        isMutationOutcomeUnknown(cause) ||
        (cause instanceof ApiError && cause.status === 400)
      ) {
        setError(message);
      } else {
        notify({
          kind: 'error',
          message,
          action: {
            label: tr('common:retry'),
            onClick: () => void save(change),
          },
        });
      }
      if (isMutationOutcomeUnknown(cause))
        void queryClient.invalidateQueries({ queryKey: categoryKey });
      if (cause instanceof ApiError) {
        void queryClient.invalidateQueries({
          queryKey: keys.household(household.id),
        });
        void queryClient.invalidateQueries({ queryKey: keys.households });
      }
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="field-stack">
      {error && <Notice kind="error">{error}</Notice>}
      <label>
        {tr('settings:shoppingSections')}
        <select
          value={category.shoppingSection ?? ''}
          disabled={busy}
          onChange={(event) =>
            void save({
              shoppingSection: (event.target.value ||
                null) as CategoryShoppingSection | null,
            })
          }
        >
          <option value="">{tr('settings:otherMapping')}</option>
          {shoppingSections
            .filter((section) => section.code !== 'OTHER')
            .map((section) => (
              <option key={section.code} value={section.code}>
                {localizedEnum(section.code)}
              </option>
            ))}
        </select>
      </label>
      <p className="muted">{tr('settings:inventoryDefaultsHint')}</p>
      <DefaultRow
        key={`${category.id}-${category.defaultPrimaryUnit ?? ''}`}
        category={category}
        canEdit
        busy={busy}
        onSave={(change) => void save(change)}
      />
    </div>
  );
}
