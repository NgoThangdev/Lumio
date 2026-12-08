import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useHousehold } from '@/shared/household/HouseholdContext';
import {
  ApiError,
  api,
  isMutationOutcomeUnknown,
  OfflineBeforeSendError,
} from '../../shared/api/client';
import { keys } from '../../shared/api/keys';
import type { CatalogOption, Item, TrackingMode } from '../../shared/api/types';
import { ItemVisual, Notice } from '../../shared/ui/primitives';

import { tr } from '../../shared/i18n';
import { localizedError } from '../../shared/i18n';
function validAmount(
  value: string,
  mode: TrackingMode,
  wholePackages: boolean,
) {
  if (mode !== 'QUANTITY') {
    return (
      /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 2147483647
    );
  }
  return (
    (wholePackages ? /^\d+$/ : /^\d+(?:\.\d{1,6})?$/).test(value) &&
    Number(value) > 0
  );
}

export function QuickPurchasePage() {
  const household = useHousehold();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const base = `/households/${household.id}`;
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [amount, setAmount] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [freezeDate, setFreezeDate] = useState('');
  const [locationChoice, setLocationChoice] = useState<string | null>(null);
  const [failure, setFailure] = useState('');
  const [saved, setSaved] = useState('');
  const [refreshWarning, setRefreshWarning] = useState('');
  const items = useQuery({
    queryKey: keys.items(household.id),
    queryFn: () => api<Item[]>(`${base}/items`),
  });
  const locations = useQuery({
    queryKey: keys.catalog(household.id, 'locations'),
    queryFn: () =>
      api<CatalogOption[]>(`/households/${household.id}/locations`),
  });
  const selectedItem = items.data?.find((item) => item.id === selectedId);
  const detail = useQuery({
    queryKey: keys.item(household.id, selectedId),
    queryFn: () => api<Item>(`${base}/items/${selectedId}`),
    enabled: !!selectedId,
  });
  const item = detail.data ?? selectedItem;
  const mode = item?.trackingMode;
  const openingKnown = typeof item?.openedTrackingEnabled === 'boolean';
  const wholePackages =
    mode === 'QUANTITY' && item?.openedTrackingEnabled === true;
  const locationId = locationChoice ?? item?.preferredRestockLocation?.id ?? '';
  const mutation = useMutation({
    mutationFn: async ({
      itemId,
      trackingMode,
      quantity,
      expiry,
      purchase,
      freeze,
      locationId: selectedLocationId,
    }: {
      itemId: string;
      trackingMode: TrackingMode;
      quantity: string;
      expiry: string;
      purchase: string;
      freeze: string;
      locationId?: string;
    }) => {
      if (trackingMode === 'QUANTITY') {
        return api<unknown>(`${base}/items/${itemId}/restock`, 'POST', {
          quantity,
          expiryDate: expiry || null,
          purchaseDate: purchase || null,
          freezeDate: freeze || null,
          ...(selectedLocationId ? { locationId: selectedLocationId } : {}),
        });
      }
      return api<unknown>(`${base}/items/${itemId}/state/backups`, 'POST', {
        count: quantity,
      });
    },
  });
  const matches = (items.data ?? []).filter(
    (entry) =>
      search.trim() &&
      entry.name
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );

  async function refreshAffectedData(itemId: string) {
    const results = await Promise.allSettled([
      queryClient.invalidateQueries(
        {
          queryKey: keys.item(household.id, itemId),
          exact: true,
          refetchType: 'all',
        },
        { throwOnError: true },
      ),
      queryClient.invalidateQueries(
        { queryKey: keys.items(household.id), refetchType: 'all' },
        { throwOnError: true },
      ),
      queryClient.invalidateQueries(
        { queryKey: keys.needsAttention(household.id), refetchType: 'all' },
        { throwOnError: true },
      ),
      queryClient.invalidateQueries(
        { queryKey: keys.recentActivity(household.id), refetchType: 'all' },
        { throwOnError: true },
      ),
      queryClient.invalidateQueries(
        {
          queryKey: keys.intelligencePrefix(household.id),
          refetchType: 'all',
        },
        { throwOnError: true },
      ),
    ]);
    return results.every((result) => result.status === 'fulfilled');
  }

  async function submitPurchase() {
    if (
      !item ||
      !mode ||
      mutation.isPending ||
      !validAmount(amount, mode, wholePackages)
    )
      return;
    setFailure('');
    setSaved('');
    setRefreshWarning('');
    try {
      await mutation.mutateAsync({
        itemId: item.id,
        trackingMode: mode,
        quantity: amount,
        expiry: expiryDate,
        purchase: purchaseDate,
        freeze: freezeDate,
        ...(mode === 'QUANTITY' && locationId ? { locationId } : {}),
      });
      setSaved(tr('shopping:purchaseSaved'));
      setAmount('');
      setExpiryDate('');
      setPurchaseDate('');
      setFreezeDate('');
      if (!(await refreshAffectedData(item.id))) {
        setRefreshWarning(tr('shopping:purchaseSavedRefreshWarning'));
      }
    } catch (cause) {
      setFailure(
        cause instanceof ApiError &&
          cause.code === 'LOCATION_REQUIRED' &&
          cause.itemId === item.id
          ? ''
          : cause instanceof OfflineBeforeSendError
            ? localizedError(cause)
            : isMutationOutcomeUnknown(cause)
              ? tr('shopping:purchaseOutcomeUncertain')
              : cause instanceof Error
                ? `${tr('shopping:purchaseRejectedDraftKept')} ${localizedError(cause)}`
                : tr('shopping:purchaseRejectedDraftKept'),
      );
    }
  }

  async function retryAfterChoosingLocation() {
    if (!item || mode !== 'QUANTITY' || !locationId || mutation.isPending)
      return;
    setFailure('');
    try {
      await mutation.mutateAsync({
        itemId:
          mutation.error instanceof ApiError && mutation.error.itemId
            ? mutation.error.itemId
            : item.id,
        trackingMode: mode,
        quantity: amount,
        expiry: expiryDate,
        purchase: purchaseDate,
        freeze: freezeDate,
        locationId,
      });
      setSaved(tr('shopping:purchaseSaved'));
      setAmount('');
      setExpiryDate('');
      setPurchaseDate('');
      setFreezeDate('');
      setLocationChoice(null);
      if (!(await refreshAffectedData(item.id)))
        setRefreshWarning(tr('shopping:purchaseSavedRefreshWarning'));
    } catch (cause) {
      setFailure(
        cause instanceof OfflineBeforeSendError
          ? localizedError(cause)
          : isMutationOutcomeUnknown(cause)
            ? tr('shopping:purchaseOutcomeUncertain')
            : cause instanceof Error
              ? `${tr('shopping:purchaseRejectedDraftKept')} ${localizedError(cause)}`
              : tr('shopping:purchaseRejectedDraftKept'),
      );
    }
  }

  function addNewItem() {
    void navigate(`${base}/inventory#add-item`, {
      state: { quickPurchaseDraft: { name: search.trim(), quantity: amount } },
    });
  }

  return (
    <div className="quick-purchase-page">
      <div className="quick-purchase-heading">
        <div>
          <p className="eyebrow">
            {tr('shopping:backShopping')} · {tr('shopping:quickPurchase')}
          </p>
          <h2>{tr('shopping:saveBought')}</h2>
          <p className="muted">{tr('shopping:addHomeInventory')}</p>
        </div>
        <Link className="secondary" to={`${base}/shopping`}>
          {tr('shopping:backShopping')}
        </Link>
      </div>
      {failure && <Notice kind="error">{failure}</Notice>}
      {saved && <Notice kind="success">{saved}</Notice>}
      {refreshWarning && <Notice kind="error">{refreshWarning}</Notice>}
      {items.isError && (
        <Notice kind="error">
          {tr('shopping:inventoryItemsLoaded')} {localizedError(items.error)}
        </Notice>
      )}
      <section className="card quick-purchase-card">
        <label>
          {tr('shopping:findItem')}
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelectedId('');
              setAmount('');
              setExpiryDate('');
              setPurchaseDate('');
              setFreezeDate('');
              setSaved('');
              setFailure('');
            }}
            placeholder={tr('shopping:searchYourInventory')}
            disabled={mutation.isPending}
          />
        </label>
        {items.isPending ? (
          <p className="muted" role="status">
            {tr('common:loadingInventory')}
          </p>
        ) : items.isError ? (
          <button
            type="button"
            className="secondary quick-purchase-new"
            onClick={() => void items.refetch()}
          >
            {tr('shopping:retryInventorySearch')}
          </button>
        ) : (
          search.trim() &&
          !selectedId &&
          (matches.length ? (
            <div
              className="quick-purchase-results"
              aria-label={tr('shopping:matchingInventoryItems')}
            >
              {matches.map((entry) => (
                <button
                  className="row quick-purchase-result"
                  key={entry.id}
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => {
                    setSelectedId(entry.id);
                    setAmount('');
                    setExpiryDate('');
                    setPurchaseDate('');
                    setFreezeDate('');
                    setLocationChoice(null);
                    setSaved('');
                    setFailure('');
                    mutation.reset();
                  }}
                >
                  <ItemVisual name={entry.name} />
                  <span className="item-identity">
                    <strong>{entry.name}</strong>
                    <small>
                      {entry.trackingMode === 'QUANTITY'
                        ? entry.primaryUnit
                        : entry.trackingMode === 'FIVE_LEVEL'
                          ? tr('shopping:fiveLevelBackups')
                          : tr('shopping:presenceBackups')}
                    </small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="quick-purchase-new-draft">
              <p className="muted">{tr('shopping:matchingItemYet')}</p>
              <label>
                {tr('common:amountBought')}
                <input
                  type="number"
                  min="0.000001"
                  step="0.000001"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder={tr('shopping:enterPurchasedAmount')}
                  disabled={mutation.isPending}
                />
              </label>
              <p className="muted">{tr('shopping:quantityItemBecomes')}</p>
              <button
                type="button"
                className="secondary quick-purchase-new"
                disabled={
                  mutation.isPending || !validAmount(amount, 'QUANTITY', false)
                }
                onClick={addNewItem}
              >
                {tr('shopping:continueAddItem')}
              </button>
            </div>
          ))
        )}
        {selectedId &&
          (detail.isPending ? (
            <p className="muted" role="status">
              {tr('shopping:loadingItemDetails')}
            </p>
          ) : detail.isError ? (
            <Notice kind="error">
              {tr('shopping:itemDetailsLoaded')} {localizedError(detail.error)}
            </Notice>
          ) : !item || !mode ? (
            <Notice kind="error">{tr('shopping:itemSTracking')}</Notice>
          ) : (
            <div className="quick-purchase-selected">
              <div className="quick-purchase-picked">
                <ItemVisual name={item.name} />
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {mode === 'QUANTITY'
                      ? item.primaryUnit
                      : mode === 'FIVE_LEVEL'
                        ? tr('shopping:fiveLevelBackup')
                        : tr('shopping:presenceBackupUnits')}
                  </small>
                </div>
                <button
                  type="button"
                  className="link"
                  disabled={mutation.isPending}
                  onClick={() => {
                    setSelectedId('');
                    setLocationChoice(null);
                    setSaved('');
                    mutation.reset();
                  }}
                >
                  {tr('common:change')}
                </button>
              </div>
              {mode === 'QUANTITY' && !openingKnown && (
                <Notice kind="error">
                  {tr('shopping:openingPolicyConfirmed')}
                </Notice>
              )}
              <label>
                {mode === 'QUANTITY'
                  ? wholePackages
                    ? tr('shopping:wholePackagesBought', {
                        unit: item.primaryUnit,
                      })
                    : tr('shopping:actualQuantityBought', {
                        unit: item.primaryUnit,
                      })
                  : tr('shopping:backupUnitsBought')}
                <input
                  type="number"
                  min={mode === 'QUANTITY' && !wholePackages ? '0.000001' : '1'}
                  max={mode === 'QUANTITY' ? undefined : '2147483647'}
                  step={
                    mode === 'QUANTITY' && !wholePackages ? '0.000001' : '1'
                  }
                  inputMode={
                    mode === 'QUANTITY' && !wholePackages
                      ? 'decimal'
                      : 'numeric'
                  }
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder={
                    mode === 'QUANTITY'
                      ? wholePackages
                        ? tr('shopping:enterWholePackageCount')
                        : tr('shopping:enterActualAmount')
                      : tr('shopping:enterWholeBackupCount')
                  }
                  disabled={
                    mutation.isPending || (mode === 'QUANTITY' && !openingKnown)
                  }
                />
              </label>
              {mode === 'QUANTITY' && wholePackages && (
                <p className="muted">
                  {tr('shopping:openingTrackingPurchases')}
                </p>
              )}
              {mode === 'QUANTITY' && (
                <label>
                  {tr('common:expiry')} <em>{tr('common:optional2')}</em>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(event) => setExpiryDate(event.target.value)}
                    disabled={mutation.isPending}
                  />
                </label>
              )}
              {mode === 'QUANTITY' && (
                <details>
                  <summary>
                    {tr('common:batchDates')} <em>{tr('common:optional2')}</em>
                  </summary>
                  <label>
                    {tr('common:purchaseDate')}
                    <input
                      type="date"
                      value={purchaseDate}
                      onChange={(event) => setPurchaseDate(event.target.value)}
                      disabled={mutation.isPending}
                    />
                  </label>
                  <label>
                    {tr('common:freezeDate')}
                    <input
                      type="date"
                      value={freezeDate}
                      onChange={(event) => setFreezeDate(event.target.value)}
                      disabled={mutation.isPending}
                    />
                  </label>
                </details>
              )}
              {mode === 'QUANTITY' && (
                <>
                  {locations.isError && !item.preferredRestockLocation?.id && (
                    <Notice kind="error">
                      {tr('common:householdLocationsLoaded')}{' '}
                      {localizedError(locations.error)}
                    </Notice>
                  )}
                  <label>
                    {tr('common:stockLocation')}
                    <select
                      value={locationId}
                      onChange={(event) =>
                        setLocationChoice(event.target.value)
                      }
                      disabled={
                        mutation.isPending ||
                        locations.isPending ||
                        locations.isError
                      }
                    >
                      <option value="">{tr('common:chooseLocation')}</option>
                      {locations.data?.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name}
                          {entry.id === item.preferredRestockLocation?.id
                            ? ` · ${tr('common:preferred')}`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  {item.preferredRestockLocation?.name && (
                    <p className="muted">
                      {tr('shopping:preferredFutureStock')}{' '}
                      {item.preferredRestockLocation.name}
                      {tr('shopping:existingBatchesOther')}
                    </p>
                  )}
                </>
              )}
              {mutation.error instanceof ApiError &&
                mutation.error.code === 'LOCATION_REQUIRED' &&
                mutation.error.itemId === item.id && (
                  <>
                    <Notice kind="error">
                      {tr('shopping:chooseLocation2')} {mutation.error.itemId}
                      {tr('shopping:stockRecorded')}
                    </Notice>
                    <button
                      type="button"
                      className="secondary wide"
                      disabled={
                        mutation.isPending || !locationId || locations.isError
                      }
                      onClick={() => void retryAfterChoosingLocation()}
                    >
                      {tr('shopping:confirmLocationRetry3')}
                    </button>
                  </>
                )}
              {mode !== 'QUANTITY' && (
                <p className="muted">{tr('shopping:purchaseAddsBackups')}</p>
              )}
              <button
                type="button"
                className="primary wide"
                disabled={
                  mutation.isPending ||
                  (mode === 'QUANTITY' && !openingKnown) ||
                  !validAmount(amount, mode, wholePackages)
                }
                onClick={() => void submitPurchase()}
              >
                {mutation.isPending
                  ? tr('shopping:savingPurchase')
                  : tr('common:savePurchase')}
              </button>
            </div>
          ))}
      </section>
    </div>
  );
}
