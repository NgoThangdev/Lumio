import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useParams } from 'react-router';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { api } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { CatalogOption, Item, User } from '@/shared/api/types';
import { Card, Notice } from '@/shared/ui/primitives';
import { ItemLifecyclePanel } from './ItemLifecyclePanel';
import { ItemDetailIdentity } from './ItemDetailIdentity';
import { ItemDetailStockSummary } from './ItemDetailStockSummary';
import {
  ItemDetailAssessment,
  shouldShowReasonExplanations,
} from './ItemDetailAssessment';
import { ItemDetailHistory } from './ItemDetailHistory';
import { ItemDetailManagementSection } from './ItemDetailManagementSection';
import { QuantityStockActions } from './QuantityStockActions';
import { useQuantityStockActions } from './useQuantityStockActions';
import { OpeningActions } from './OpenedQuantityActions';
import { StateModeActions } from './StateModeActions';
import { ConfigForm, OpeningConfigForm } from './ItemStockConfiguration';
import { TrackingModeForm } from './TrackingModeForm';

import { localizedError, tr } from '@/shared/i18n';
export function ItemDetailPage() {
  const household = useHousehold();
  const { itemId = '' } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState(
    (location.state as { notice?: string } | null)?.notice ?? '',
  );
  const itemQuery = useQuery({
    queryKey: keys.item(household.id, itemId),
    queryFn: () => api<Item>(`/households/${household.id}/items/${itemId}`),
  });
  const locations = useQuery({
    queryKey: keys.catalog(household.id, 'locations'),
    queryFn: () =>
      api<CatalogOption[]>(`/households/${household.id}/locations`),
  });
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: keys.item(household.id, itemId),
      }),
      queryClient.invalidateQueries({ queryKey: keys.items(household.id) }),
      queryClient.invalidateQueries({
        queryKey: keys.intelligencePrefix(household.id),
      }),
      queryClient.invalidateQueries({
        queryKey: keys.needsAttention(household.id),
      }),
      queryClient.invalidateQueries({
        queryKey: keys.recentActivity(household.id),
      }),
      queryClient.invalidateQueries({ queryKey: keys.trips(household.id) }),
      queryClient.invalidateQueries({
        queryKey: keys.tripDetailsPrefix(household.id),
      }),
    ]);
  };
  const quantityActions = useQuantityStockActions({
    householdId: household.id,
    itemId,
    item: itemQuery.data,
    onRefresh: refresh,
    onNotice: setNotice,
  });
  const item = itemQuery.data;
  const actionContainerRef = useRef<HTMLDivElement>(null);
  const appliedActionFor = useRef<string | null>(null);
  useEffect(() => {
    if (!item || itemQuery.isError || itemQuery.isPending) return;
    const itemKey = `${household.id}/${itemId}`;
    if (appliedActionFor.current === itemKey) return;
    appliedActionFor.current = itemKey;

    const action = new URLSearchParams(location.search).get('action');
    if (item.archivedAt || (action !== 'use' && action !== 'restock')) return;
    const target = actionContainerRef.current?.querySelector<HTMLElement>(
      `[data-item-action="${action}"]`,
    );
    if (!target) return;
    if (target instanceof HTMLDetailsElement) target.open = true;
    target.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
      block: 'center',
    });
    (target.querySelector<HTMLInputElement>('input') ?? target).focus({
      preventScroll: true,
    });
  }, [
    household.id,
    itemId,
    item,
    itemQuery.isError,
    itemQuery.isPending,
    location.search,
  ]);
  const locationName = (
    locationId: string,
    relation?: { name: string } | null,
  ) =>
    relation?.name ??
    locations.data?.find((place) => place.id === locationId)?.name ??
    locationId;
  const correctionLocations = new Map<string, { name: string; part: string }>();
  if (item?.trackingMode === 'QUANTITY') {
    for (const batch of item.batches) {
      if (batch.locationId)
        correctionLocations.set(batch.locationId, {
          name: locationName(batch.locationId, batch.location),
          part: tr('item-detail:quantityAtLocation'),
        });
    }
    if (
      item.preferredRestockLocationId &&
      !correctionLocations.has(item.preferredRestockLocationId)
    )
      correctionLocations.set(item.preferredRestockLocationId, {
        name: locationName(
          item.preferredRestockLocationId,
          item.preferredRestockLocation,
        ),
        part: tr('item-detail:quantityAtLocation'),
      });
  } else if (item) {
    if (item.currentLocationId)
      correctionLocations.set(item.currentLocationId, {
        name: locationName(item.currentLocationId, item.currentLocation),
        part: tr('item-detail:currentPart'),
      });
    if (item.backupLocationId) {
      const current = correctionLocations.get(item.backupLocationId);
      correctionLocations.set(item.backupLocationId, {
        name: locationName(item.backupLocationId, item.backupLocation),
        part: current
          ? tr('item-detail:currentAndBackups')
          : tr('item-detail:backupsPart'),
      });
    }
  }
  const correctionChoices = [...correctionLocations].map(
    ([locationId, value]) => ({
      locationId,
      ...value,
      to: `/households/${household.id}/locations/${locationId}/check?itemId=${encodeURIComponent(itemId)}&correct=1`,
    }),
  );
  const hasUnlocatedQuantity =
    item?.trackingMode === 'QUANTITY' &&
    item.batches.some((batch) => !batch.locationId);
  const hasMissingStateLocation =
    item?.trackingMode !== 'QUANTITY' &&
    (!item?.currentLocationId || !item?.backupLocationId);
  const assessment = item?.assessment ?? undefined;
  const showReasonExplanations = shouldShowReasonExplanations(assessment);
  const signedInUser = queryClient.getQueryData<User>(keys.session);

  if (itemQuery.isPending)
    return (
      <Card>
        <h1 className="sr-only">{tr('common:itemDetail')}</h1>
        <p className="muted" role="status">
          {tr('common:loadingItemDetail')}
        </p>
      </Card>
    );
  if (itemQuery.isError)
    return (
      <>
        <h1 className="sr-only">{tr('common:itemDetail')}</h1>
        {notice && <Notice kind="success">{notice}</Notice>}
        <Notice kind="error">
          {notice
            ? `${tr('item-detail:savedDetailRefreshFailed')} ${localizedError(itemQuery.error)}`
            : localizedError(itemQuery.error)}
        </Notice>
      </>
    );
  if (!item)
    return (
      <>
        <h1 className="sr-only">{tr('common:itemDetail')}</h1>
        <Notice kind="error">{tr('item-detail:itemDetailUnavailable')}</Notice>
      </>
    );
  return (
    <>
      <ItemDetailIdentity item={item} assessment={assessment} />
      {!item.archivedAt && item.trackingMode === 'QUANTITY' && (
        <div ref={actionContainerRef} className="stack detail-actions">
          <QuantityStockActions
            item={item}
            actions={quantityActions}
            locations={{
              data: locations.data,
              isPending: locations.isPending,
              isError: locations.isError,
              error: locations.error,
            }}
          />
          {item.openedTrackingEnabled && (
            <OpeningActions
              householdId={household.id}
              item={item}
              onRefresh={refresh}
            />
          )}
        </div>
      )}
      {!item.archivedAt && item.trackingMode !== 'QUANTITY' && (
        <StateModeActions
          actionContainerRef={actionContainerRef}
          householdId={household.id}
          item={item}
          recommendedAction={assessment?.recommendedAction}
          onRefresh={refresh}
        />
      )}
      {notice && <Notice kind="success">{notice}</Notice>}
      {!item.archivedAt &&
        !quantityActions.undoCandidate &&
        quantityActions.undoAction.isError && (
          <Notice kind="error">
            {localizedError(quantityActions.undoAction.error)}
          </Notice>
        )}
      <div className="detail-grid">
        <div className="stack detail-overview">
          <ItemDetailStockSummary
            item={item}
            assessment={assessment}
            correctionChoices={correctionChoices}
            hasUnlocatedQuantity={hasUnlocatedQuantity}
            hasMissingStateLocation={hasMissingStateLocation}
          />
          <ItemDetailAssessment
            item={item}
            assessment={assessment}
            shoppingDate={item.shoppingDate ?? undefined}
            isPending={itemQuery.isPending}
            showReasonExplanations={showReasonExplanations}
          />
        </div>
        <ItemDetailHistory
          item={item}
          locations={locations.data ?? []}
          signedInUserId={signedInUser?.id}
        />
      </div>
      {household.role === 'ADMIN' && (
        <ItemDetailManagementSection>
          <ItemLifecyclePanel householdId={household.id} item={item} />
          {!item.archivedAt && (
            <TrackingModeForm
              key={`${item.id}/${item.trackingMode}`}
              householdId={household.id}
              item={item}
              locations={locations}
              onSaved={refresh}
              onNotice={setNotice}
            />
          )}
          {!item.archivedAt && item.trackingMode === 'QUANTITY' && (
            <>
              <ConfigForm
                householdId={household.id}
                item={item}
                onSaved={refresh}
              />
              <OpeningConfigForm
                householdId={household.id}
                item={item}
                onSaved={refresh}
              />
            </>
          )}
        </ItemDetailManagementSection>
      )}
    </>
  );
}
