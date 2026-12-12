import { useEffect, useId, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api,
  ApiError,
  isMutationOutcomeUnknown,
  OfflineBeforeSendError,
} from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { CatalogOption, Household } from '@/shared/api/types';
import { localizedError, tr } from '@/shared/i18n';
import { Button, Notice } from '@/shared/ui/primitives';
import { useSnackbar } from '@/shared/ui/Snackbar';
import {
  CategorySettingsPanel,
  type CatalogCategory,
} from './CategorySettingsPanel';

export const catalogKinds = ['categories', 'locations', 'tags'] as const;
type Kind = (typeof catalogKinds)[number];
export const catalogLabels = {
  categories: 'settings:catalogCategories',
  locations: 'settings:catalogLocations',
  tags: 'settings:catalogTags',
} as const;
type Failure = {
  id: string;
  message: string;
};

export function CatalogKindPanel({
  household,
  kind,
}: {
  household: Household;
  kind: Kind;
}) {
  const queryClient = useQueryClient();
  const { notify } = useSnackbar();
  const catalogKey = keys.catalog(household.id, kind);
  const catalog = useQuery({
    queryKey: catalogKey,
    queryFn: () =>
      api<(CatalogOption | CatalogCategory)[]>(
        `/households/${household.id}/${kind}`,
      ),
  });
  const [busyId, setBusyId] = useState('');
  const [adding, setAdding] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const canEdit = household.role === 'ADMIN';

  function mutationError(cause: unknown, id: string, retry?: () => void) {
    let message =
      cause instanceof OfflineBeforeSendError
        ? localizedError(cause)
        : cause instanceof ApiError && cause.status === 400
          ? tr('settings:catalogInvalidName')
          : tr('settings:catalogChangeFailed');
    if (
      cause instanceof ApiError &&
      cause.status === 409 &&
      (cause.code === 'CATALOG_NAME_EXISTS' ||
        cause.message ===
          'A catalog option with this name already exists in the household.')
    ) {
      message = tr('settings:catalogNameExists');
    } else if (cause instanceof ApiError && cause.code === 'CATEGORY_IN_USE') {
      message = tr('settings:catalogCategoryInUse');
    } else if (cause instanceof ApiError && cause.code === 'LOCATION_IN_USE') {
      message = tr('settings:catalogLocationInUse');
    } else if (
      !(cause instanceof OfflineBeforeSendError) &&
      isMutationOutcomeUnknown(cause)
    ) {
      message = tr('settings:catalogChangeResult');
      void queryClient.invalidateQueries({ queryKey: catalogKey });
    }
    if (
      isMutationOutcomeUnknown(cause) ||
      (cause instanceof ApiError &&
        (cause.status === 400 || message === tr('settings:catalogNameExists')))
    ) {
      setFailure({ id, message });
    } else {
      notify({
        kind: 'error',
        message,
        ...(retry
          ? { action: { label: tr('common:retry'), onClick: retry } }
          : {}),
      });
    }
    if (cause instanceof ApiError) {
      void queryClient.invalidateQueries({
        queryKey: keys.household(household.id),
      });
      void queryClient.invalidateQueries({ queryKey: keys.households });
    }
  }

  async function mutate(
    action: 'create' | 'rename' | 'delete',
    entry?: CatalogOption,
    name?: string,
    onSuccess?: () => void,
  ) {
    if (busyId || !canEdit || (action === 'delete' && kind === 'tags'))
      return false;
    const id = entry?.id ?? 'create';
    setBusyId(id);
    setFailure(null);
    try {
      const saved = await api<CatalogOption | CatalogCategory>(
        `/households/${household.id}/${kind}${entry ? `/${entry.id}` : ''}`,
        action === 'create' ? 'POST' : action === 'rename' ? 'PATCH' : 'DELETE',
        action === 'delete' ? undefined : { name },
      );
      queryClient.setQueryData<(CatalogOption | CatalogCategory)[]>(
        catalogKey,
        (current) =>
          action === 'create'
            ? [...(current ?? []), saved]
            : action === 'delete'
              ? current?.filter((value) => value.id !== id)
              : current?.map((value) =>
                  value.id === id ? { ...value, ...saved } : value,
                ),
      );
      notify({
        kind: 'success',
        message: tr(
          action === 'create'
            ? 'settings:catalogCreated'
            : action === 'rename'
              ? 'settings:catalogRenamed'
              : 'settings:catalogDeleted',
          { name: action === 'delete' ? entry?.name : saved.name },
        ),
      });
      onSuccess?.();
      try {
        await queryClient.invalidateQueries(
          { queryKey: keys.household(household.id), refetchType: 'all' },
          { throwOnError: true },
        );
      } catch {
        notify({
          kind: 'error',
          message: tr('settings:catalogSavedRefreshWarning'),
        });
      }
      return true;
    } catch (cause) {
      mutationError(
        cause,
        id,
        action === 'rename'
          ? () => {
              void mutate(action, entry, name, onSuccess);
            }
          : undefined,
      );
      return false;
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="field-stack">
      {catalog.isPending && (
        <p role="status">
          {tr('common:loading', { catalog: tr(catalogLabels[kind]) })}
        </p>
      )}
      {catalog.isError && (
        <>
          <Notice kind="error">{localizedError(catalog.error)}</Notice>
          <Button variant="secondary" onClick={() => void catalog.refetch()}>
            {tr('settings:retry2', { catalog: tr(catalogLabels[kind]) })}
          </Button>
        </>
      )}
      {catalog.data?.length === 0 && (
        <p className="muted">
          {tr('settings:yet', { catalog: tr(catalogLabels[kind]) })}
        </p>
      )}
      {canEdit &&
        (adding ? (
          <NameForm
            busy={!!busyId}
            error={failure?.id === 'create' ? failure.message : ''}
            onCancel={() => {
              setAdding(false);
              setFailure(null);
            }}
            onSave={async (name) => {
              if (await mutate('create', undefined, name)) setAdding(false);
            }}
          />
        ) : (
          <Button
            disabled={!!busyId}
            onClick={() => {
              setAdding(true);
              setFailure(null);
            }}
          >
            {tr('settings:catalogAdd')}
          </Button>
        ))}
      <ul className="catalog-list field-stack">
        {catalog.data?.map((entry) => (
          <CatalogRow
            key={entry.id}
            entry={entry}
            household={household}
            kind={kind}
            busy={!!busyId}
            setBusy={setBusyId}
            failure={failure?.id === entry.id ? failure : null}
            clearError={() => setFailure(null)}
            onRename={(name, onSuccess) =>
              mutate('rename', entry, name, onSuccess)
            }
            onRemove={() => mutate('delete', entry)}
          />
        ))}
      </ul>
    </div>
  );
}

function NameForm({
  initial = '',
  busy,
  error,
  onCancel,
  onSave,
}: {
  initial?: string;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (error && !busy) {
      input.current?.focus();
      input.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [error, busy]);
  return (
    <form
      className="field-stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && name.trim() && name.trim() !== initial)
          void onSave(name.trim());
      }}
    >
      <label>
        {tr('settings:catalogName')}
        <input
          ref={input}
          autoFocus
          value={name}
          maxLength={80}
          required
          disabled={busy}
          aria-invalid={!!error}
          aria-describedby={error ? id : undefined}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      {error && (
        <div id={id}>
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      <div className="catalog-actions">
        <Button
          type="submit"
          disabled={busy || !name.trim() || name.trim() === initial}
        >
          {tr('settings:catalogSave')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={onCancel}
        >
          {tr('settings:catalogCancel')}
        </Button>
      </div>
    </form>
  );
}

function CatalogRow({
  entry,
  household,
  kind,
  busy,
  setBusy,
  failure,
  clearError,
  onRename,
  onRemove,
}: {
  entry: CatalogOption | CatalogCategory;
  household: Household;
  kind: Kind;
  busy: boolean;
  setBusy: (id: string) => void;
  failure: Failure | null;
  clearError: () => void;
  onRename: (name: string, onSuccess: () => void) => Promise<boolean>;
  onRemove: () => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const canEdit = household.role === 'ADMIN';
  return (
    <li className="category-section-row field-stack" aria-label={entry.name}>
      <p>{entry.name}</p>
      {canEdit && (
        <>
          {editing ? (
            <NameForm
              initial={entry.name}
              busy={busy}
              error={failure?.message ?? ''}
              onCancel={() => {
                setEditing(false);
                clearError();
              }}
              onSave={async (name) => {
                await onRename(name, () => setEditing(false));
              }}
            />
          ) : (
            <div className="catalog-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setEditing(true);
                  setConfirming(false);
                  clearError();
                }}
              >
                {tr('settings:rename')}
              </Button>
              {kind === 'categories' && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {tr('settings:catalogSettings')}
                </Button>
              )}
              {kind !== 'tags' && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setConfirming(true);
                    clearError();
                  }}
                >
                  {tr('settings:catalogDelete')}
                </Button>
              )}
            </div>
          )}
          {confirming && (
            <div
              role="group"
              aria-label={tr('settings:catalogConfirm', { name: entry.name })}
              className="field-stack"
            >
              <p>{tr('settings:catalogConfirm', { name: entry.name })}</p>
              <div className="catalog-actions">
                <Button
                  disabled={busy}
                  onClick={async () => {
                    await onRemove();
                    setConfirming(false);
                  }}
                >
                  {tr('settings:catalogDelete')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                >
                  {tr('settings:catalogCancel')}
                </Button>
              </div>
            </div>
          )}
          {!editing && failure && (
            <Notice kind="error">
              <p>{failure.message}</p>
            </Notice>
          )}
          {expanded &&
            kind === 'categories' &&
            'defaultTrackingMode' in entry && (
              <CategorySettingsPanel
                household={household}
                category={entry}
                busy={busy}
                setBusy={setBusy}
              />
            )}
        </>
      )}
    </li>
  );
}
