import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api, ApiError } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type {
  CatalogOption,
  Item,
  StockLevel,
  TrackingMode,
} from '@/shared/api/types';
import { localizedEnum, localizedError, tr } from '@/shared/i18n';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { AddItemStockFields } from '../add-item/AddItemStockFields';

type TrackingModeChange = { expectedStockRevision: number } & (
  | {
      targetMode: 'QUANTITY';
      quantity: string;
      primaryUnit?: string;
      expiryDate?: string;
      locationId?: string;
    }
  | { targetMode: 'FIVE_LEVEL'; currentLevel: StockLevel; backupCount?: number }
  | { targetMode: 'PRESENCE_BACKUP'; isPresent?: boolean; backupCount?: number }
);

export function TrackingModeForm({
  householdId,
  item,
  locations,
  onSaved,
  onNotice,
}: {
  householdId: string;
  item: Item;
  locations: {
    data?: CatalogOption[];
    isPending: boolean;
    isError: boolean;
    error: Error | null;
  };
  onSaved: () => Promise<void>;
  onNotice: (notice: string) => void;
}) {
  const queryClient = useQueryClient();
  const [targetMode, setTargetMode] = useState<TrackingMode | ''>('');
  const [quantity, setQuantity] = useState('');
  const [primaryUnit, setPrimaryUnit] = useState('');
  const [expiry, setExpiry] = useState('');
  const [locationId, setLocationId] = useState('');
  const [level, setLevel] = useState<StockLevel | ''>('');
  const [present, setPresent] = useState('');
  const [backupCount, setBackupCount] = useState('0');
  const save = useMutation({
    mutationFn: (body: TrackingModeChange) =>
      api<Item>(
        `/households/${householdId}/items/${item.id}/tracking-mode`,
        'PUT',
        body,
      ),
    onSuccess: async (saved) => {
      onNotice(tr('item-detail:trackingModeChanged'));
      queryClient.setQueryData(keys.item(householdId, item.id), saved);
      await onSaved();
    },
  });
  const blockingTrips =
    save.error instanceof ApiError && save.error.status === 409
      ? save.error.tripIds
      : [];

  function submit() {
    if (!targetMode || save.isPending) return;
    const revision = { expectedStockRevision: item.stockRevision };
    let body: TrackingModeChange;
    if (targetMode === 'QUANTITY') {
      body = {
        ...revision,
        targetMode,
        quantity,
        ...(primaryUnit.trim() ? { primaryUnit: primaryUnit.trim() } : {}),
        ...(expiry ? { expiryDate: expiry } : {}),
        ...(locationId ? { locationId } : {}),
      };
    } else if (targetMode === 'FIVE_LEVEL') {
      if (!level) return;
      body = {
        ...revision,
        targetMode,
        currentLevel: level,
        ...(item.trackingMode === 'QUANTITY'
          ? { backupCount: Number(backupCount) }
          : {}),
      };
    } else {
      body = {
        ...revision,
        targetMode,
        ...(item.trackingMode === 'QUANTITY'
          ? { isPresent: present === 'true', backupCount: Number(backupCount) }
          : {}),
      };
    }
    onNotice('');
    save.mutate(body);
  }

  return (
    <Card>
      <details>
        <summary className="settings-summary">
          {tr('item-detail:changeTrackingMode')}
        </summary>
        <p className="muted">{tr('item-detail:trackingModeChangeHint')}</p>
        {save.isError && (
          <Notice kind="error">
            {blockingTrips.length > 0
              ? tr('item-detail:trackingModeBlockedGuidance')
              : save.error instanceof ApiError &&
                  save.error.code === 'INVALID_TRACKING_MODE_CHANGE'
                ? tr('item-detail:invalidTrackingModeChange')
                : localizedError(save.error)}
          </Notice>
        )}
        {blockingTrips.length > 0 && (
          <ul>
            {blockingTrips.map((tripId, index) => (
              <li key={tripId}>
                <Link to={`/households/${householdId}/shopping/${tripId}`}>
                  {tr(
                    blockingTrips.length === 1
                      ? 'item-detail:openBlockingTrip'
                      : 'item-detail:openBlockingTripNumbered',
                    { number: index + 1 },
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <form
          className="field-stack"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <fieldset disabled={save.isPending}>
            <label>
              {tr('inventory:trackingMode')}
              <select
                value={targetMode}
                required
                onChange={(event) => {
                  setTargetMode(event.target.value as TrackingMode | '');
                  save.reset();
                }}
              >
                <option value="">{tr('item-detail:chooseTrackingMode')}</option>
                {(['QUANTITY', 'FIVE_LEVEL', 'PRESENCE_BACKUP'] as const)
                  .filter((mode) => mode !== item.trackingMode)
                  .map((mode) => (
                    <option key={mode} value={mode}>
                      {localizedEnum(mode)}
                    </option>
                  ))}
              </select>
            </label>
            {targetMode &&
              !(
                item.trackingMode === 'FIVE_LEVEL' &&
                targetMode === 'PRESENCE_BACKUP'
              ) && (
                <AddItemStockFields
                  mode={targetMode}
                  quickPurchaseSeed={false}
                  quantity={quantity}
                  onQuantityChange={(value) => {
                    setQuantity(value);
                    if (value === '0') setExpiry('');
                  }}
                  expiry={expiry}
                  onExpiryChange={setExpiry}
                  purchaseDate=""
                  onPurchaseDateChange={() => undefined}
                  freezeDate=""
                  onFreezeDateChange={() => undefined}
                  level={level}
                  onLevelChange={setLevel}
                  present={present}
                  onPresentChange={setPresent}
                  backupCount={backupCount}
                  onBackupCountChange={setBackupCount}
                  showBackupCount={item.trackingMode === 'QUANTITY'}
                  showAdditionalDates={false}
                />
              )}
            {targetMode === 'QUANTITY' && (
              <>
                <label>
                  {tr('common:primaryUnit')} <em>{tr('common:optional2')}</em>
                  <input
                    value={primaryUnit}
                    placeholder={item.primaryUnit}
                    onChange={(event) => setPrimaryUnit(event.target.value)}
                  />
                </label>
                <p className="muted">
                  {tr('item-detail:trackingModeUnitHint')}
                </p>
                <label>
                  {tr('common:location')} <em>{tr('common:optional2')}</em>
                  <select
                    value={locationId}
                    disabled={locations.isPending || locations.isError}
                    onChange={(event) => setLocationId(event.target.value)}
                  >
                    <option value="">{tr('common:locationSet')}</option>
                    {locations.data?.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name}
                      </option>
                    ))}
                  </select>
                </label>
                {locations.isPending && (
                  <p className="muted">{tr('common:loadingLocations')}</p>
                )}
                {locations.isError && (
                  <Notice kind="error">
                    {tr('common:locationsLoad')}{' '}
                    {localizedError(locations.error)}
                  </Notice>
                )}
              </>
            )}
            <Button
              variant="secondary"
              className="wide"
              disabled={!targetMode || save.isPending}
            >
              {save.isPending
                ? tr('common:saving')
                : tr('item-detail:changeTrackingMode')}
            </Button>
          </fieldset>
        </form>
      </details>
    </Card>
  );
}
