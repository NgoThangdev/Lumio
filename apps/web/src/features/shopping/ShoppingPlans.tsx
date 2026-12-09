import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { HouseholdShoppingSettings } from '@/shared/api/types';
import {
  formatDateOnly,
  formatNumber,
  localizedEnum,
  localizedError,
  tr,
} from '@/shared/i18n';
import { ItemVisual, Notice } from '@/shared/ui/primitives';
import { TripArchiveControl } from './TripArchiveControl';
import type { TripSummary } from './shoppingTypes';

export function ShoppingPlans({
  trips,
  householdId,
  shoppingSettings,
  routeBase,
  store,
  plannedDate,
  busy,
  onCreate,
  onStoreChange,
  onPlannedDateChange,
}: {
  trips: UseQueryResult<TripSummary[]>;
  householdId: string;
  shoppingSettings: UseQueryResult<HouseholdShoppingSettings>;
  routeBase: string;
  store: string;
  plannedDate: string;
  busy: boolean;
  onCreate: () => void;
  onStoreChange: (value: string) => void;
  onPlannedDateChange: (value: string) => void;
}) {
  return (
    <div className="grid">
      <section className="card">
        <p className="eyebrow">{tr('common:shoppingTrips')}</p>
        <h2>{tr('common:plans')}</h2>
        <Link
          className="secondary archived-trips-link"
          to={`${routeBase}/archived`}
        >
          {tr('shopping:archivedTrips')}
        </Link>
        {trips.isPending ? (
          <p className="muted" role="status">
            {tr('common:loadingTrips')}
          </p>
        ) : trips.isError ? (
          <Notice kind="error">{localizedError(trips.error)}</Notice>
        ) : trips.data.length === 0 ? (
          <p className="muted">{tr('common:tripsYetCreate')}</p>
        ) : (
          trips.data.map((entry) => (
            <TripArchiveControl
              key={entry.id}
              householdId={householdId}
              routeBase={routeBase}
              trip={entry}
            >
              <Link
                className="row shopping-plan-row"
                to={`${routeBase}/${entry.id}`}
                draggable={false}
              >
                <ItemVisual name={entry.store} illustrationKey="basket" />
                <span className="item-identity">
                  <strong>{entry.store}</strong>
                  <small>
                    {formatDateOnly(entry.plannedDate)} ·{' '}
                    {formatNumber(entry._count?.entries ?? 0)}
                    {'\u00a0'}
                    {tr(
                      entry._count?.entries === 1
                        ? 'common:item'
                        : 'common:items',
                    )}
                  </small>
                </span>
                <span className="pill">{localizedEnum(entry.status)}</span>
              </Link>
            </TripArchiveControl>
          ))
        )}
      </section>
      <form
        className="card"
        onSubmit={(event) => {
          event.preventDefault();
          onCreate();
        }}
      >
        <p className="eyebrow">{tr('common:plan')}</p>
        <h2>{tr('common:createTrip')}</h2>
        {shoppingSettings.isPending && (
          <p className="muted" role="status">
            {tr('shopping:loadingHouseholdShopping')}
          </p>
        )}
        {shoppingSettings.isError && (
          <Notice kind="error">
            {tr('shopping:defaultsLoadFailed', {
              error: localizedError(shoppingSettings.error),
            })}{' '}
            <button
              type="button"
              className="link"
              onClick={() => void shoppingSettings.refetch()}
            >
              {tr('shopping:retryDefaultsButton')}
            </button>
          </Notice>
        )}
        <label>
          {tr('common:primaryStore')}
          <input
            value={store}
            onChange={(event) => onStoreChange(event.target.value)}
            placeholder={tr('shopping:storeExample')}
            required
          />
        </label>
        <label>
          {tr('common:plannedDate')}
          <input
            type="date"
            value={plannedDate}
            onChange={(event) => onPlannedDateChange(event.target.value)}
            required
          />
        </label>
        {shoppingSettings.data && (
          <p className="muted">
            {tr('shopping:suggestedCycleHint', {
              days: formatNumber(
                shoppingSettings.data.defaultShoppingCycleDays,
              ),
            })}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {tr('common:createTrip2')}
        </button>
      </form>
    </div>
  );
}
