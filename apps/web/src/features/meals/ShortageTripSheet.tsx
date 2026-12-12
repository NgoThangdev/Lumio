import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { api, ApiError, isMutationOutcomeUnknown } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import { formatDateOnly, tr, type TranslationKey } from '@/shared/i18n';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Button, Notice } from '@/shared/ui/primitives';
import { useSnackbar } from '@/shared/ui/Snackbar';
import type { TripSummary } from '@/features/shopping/shoppingTypes';
import { mealDateWindow, mealError } from './mealHelpers';
import { mealsApi } from './mealsApi';

const errors: Record<string, TranslationKey> = {
  INVALID_TRIP_ID: 'meals:invalidTripId',
  INVALID_ITEM_IDS: 'meals:invalidItemIds',
  ITEM_NOT_IN_MEAL: 'meals:itemNotInMeal',
  TRIP_ARCHIVED: 'meals:tripArchived',
};

export function ShortageTripSheet({
  householdId,
  mealId,
  mealDate,
  itemIds,
  trips,
  createUncertain,
  onUnknownCreate,
  onClose,
}: {
  householdId: string;
  mealId: string;
  mealDate: string;
  itemIds: string[];
  trips: TripSummary[];
  createUncertain: boolean;
  onUnknownCreate: () => void;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useSnackbar();
  const eligible = trips.filter(
    (trip) => !trip.archivedAt && ['DRAFT', 'SHOPPING'].includes(trip.status),
  );
  const [created, setCreated] = useState<TripSummary | null>(null);
  const options =
    created && !trips.some((trip) => trip.id === created.id)
      ? [...eligible, created]
      : eligible;
  const [selection, setSelection] = useState(() => {
    const drafts = eligible.filter((trip) => trip.status === 'DRAFT');
    return drafts.length === 1 ? drafts[0].id : eligible.length ? '' : 'new';
  });
  const { today } = mealDateWindow();
  const end = new Date(`${today}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 30);
  const lastDate = end.toISOString().slice(0, 10);
  const [store, setStore] = useState('');
  const [date, setDate] = useState(today);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [unknown, setUnknown] = useState(false);
  const creating = useRef(false);
  const routeBase = `/households/${householdId}/shopping`;
  const add = useMutation({
    retry: false,
    mutationFn: async () => {
      creating.current = false;
      let tripId = selection;
      if (selection === 'new') {
        creating.current = true;
        const trip = await api<TripSummary>(
          `/households/${householdId}/trips`,
          'POST',
          { store: store.trim(), plannedDate: date },
        );
        creating.current = false;
        setCreated(trip);
        setSelection(trip.id);
        tripId = trip.id;
        void client.invalidateQueries({ queryKey: keys.trips(householdId) });
      }
      return mealsApi.addShortages(householdId, mealId, tripId, itemIds);
    },
    onSuccess: async (result) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.trips(householdId) }),
        client.invalidateQueries({
          queryKey: keys.trip(householdId, result.tripId),
        }),
        client.invalidateQueries({ queryKey: keys.meals(householdId) }),
        client.invalidateQueries({ queryKey: keys.meal(householdId, mealId) }),
      ]);
      const message = [
        result.added.length
          ? tr('meals:shortagesAdded', { value: result.added.length })
          : tr('meals:noShortagesAdded'),
        result.alreadyInTrip.length
          ? tr('meals:shortagesAlreadyInTrip', {
              value: result.alreadyInTrip.length,
            })
          : '',
        result.notShort.length
          ? tr('meals:shortagesNotShort', { value: result.notShort.length })
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      onClose();
      notify({
        kind: 'success',
        message,
        action: {
          label: tr('meals:openTrip'),
          onClick: () => void navigate(`${routeBase}/${result.tripId}`),
        },
      });
    },
    onError: (error) => {
      if (isMutationOutcomeUnknown(error)) {
        setUnknown(true);
        if (creating.current) onUnknownCreate();
        void client.invalidateQueries({ queryKey: keys.trips(householdId) });
        return;
      }
      const code = error instanceof ApiError ? error.code : null;
      if (
        creating.current &&
        error instanceof ApiError &&
        error.status === 400 &&
        !code
      ) {
        const field = error.message.startsWith('Store') ? 'store' : 'date';
        setFieldErrors({
          [field]: tr(
            field === 'store'
              ? 'meals:tripStoreInvalid'
              : 'meals:tripDateInvalid',
          ),
        });
        return;
      }
      const unavailable =
        !creating.current &&
        error instanceof ApiError &&
        !code &&
        [404, 409].includes(error.status);
      if (unavailable || code === 'TRIP_ARCHIVED')
        void client.invalidateQueries({ queryKey: keys.trips(householdId) });
      setFieldErrors({
        [code === 'INVALID_TRIP_ID' ? 'trip' : 'general']: unavailable
          ? tr('meals:tripUnavailable')
          : code && errors[code]
            ? tr(errors[code])
            : mealError(error),
      });
    },
  });
  function submit() {
    if (add.isPending || (selection === 'new' && createUncertain)) return;
    const next: Record<string, string> = {};
    if (
      !selection ||
      (selection !== 'new' && !options.some((trip) => trip.id === selection))
    )
      next.trip = tr('meals:invalidTripId');
    if (selection === 'new') {
      if (!store.trim() || store.trim().length > 120)
        next.store = tr('meals:tripStoreInvalid');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > lastDate)
        next.date = tr('meals:tripDateInvalid');
    }
    if (!itemIds.length || itemIds.length > 500)
      next.general = tr('meals:invalidItemIds');
    setFieldErrors(next);
    if (!Object.keys(next).length) add.mutate();
  }
  const selectedDate =
    selection === 'new'
      ? date
      : options.find((trip) => trip.id === selection)?.plannedDate.slice(0, 10);
  return (
    <BottomSheet
      title={tr('meals:tripPickerTitle')}
      onClose={() => {
        if (!add.isPending) onClose();
      }}
      footer={
        <Button
          onClick={submit}
          disabled={add.isPending || (selection === 'new' && createUncertain)}
        >
          {tr('meals:addToTrip')}
        </Button>
      }
    >
      <div className="meal-trip-picker">
        {(unknown || createUncertain) && (
          <Notice kind="error">
            {tr('meals:shortagesUnknown')}{' '}
            <Link to={routeBase}>{tr('meals:checkTrips')}</Link>
          </Notice>
        )}
        {fieldErrors.general && (
          <Notice kind="error">{fieldErrors.general}</Notice>
        )}
        <fieldset disabled={add.isPending}>
          <label>
            {tr('meals:chooseTrip')}
            <select
              aria-label={tr('meals:chooseTrip')}
              value={selection}
              onChange={(event) => setSelection(event.target.value)}
              aria-invalid={!!fieldErrors.trip}
              aria-describedby={
                fieldErrors.trip ? 'shortage-trip-error' : undefined
              }
            >
              <option value="" disabled>
                {tr('meals:chooseTrip')}
              </option>
              {options.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.store} — {formatDateOnly(trip.plannedDate)}
                </option>
              ))}
              <option value="new" disabled={createUncertain}>
                {tr('meals:newTrip')}
              </option>
            </select>
          </label>
          {fieldErrors.trip && (
            <p role="alert" id="shortage-trip-error">
              {fieldErrors.trip}
            </p>
          )}
          {selection === 'new' && (
            <>
              <label>
                {tr('meals:tripStore')}
                <input
                  required
                  maxLength={120}
                  value={store}
                  onChange={(event) => setStore(event.target.value)}
                  aria-invalid={!!fieldErrors.store}
                  aria-describedby={
                    fieldErrors.store ? 'shortage-store-error' : undefined
                  }
                />
              </label>
              {fieldErrors.store && (
                <p role="alert" id="shortage-store-error">
                  {fieldErrors.store}
                </p>
              )}
              <label>
                {tr('meals:tripDate')}
                <input
                  type="date"
                  required
                  min={today}
                  max={lastDate}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  aria-invalid={!!fieldErrors.date}
                  aria-describedby={
                    fieldErrors.date ? 'shortage-date-error' : undefined
                  }
                />
              </label>
              {fieldErrors.date && (
                <p role="alert" id="shortage-date-error">
                  {fieldErrors.date}
                </p>
              )}
            </>
          )}
          {selectedDate && selectedDate > mealDate && (
            <p role="status">{tr('meals:tripAfterMeal')}</p>
          )}
        </fieldset>
      </div>
    </BottomSheet>
  );
}
