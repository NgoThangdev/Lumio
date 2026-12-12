import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError } from '@/shared/api/client';
import type { TripSummary } from '@/features/shopping/shoppingTypes';
import { keys } from '@/shared/api/keys';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { formatDate, formatDateOnly, formatNumber, tr } from '@/shared/i18n';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { useSnackbar } from '@/shared/ui/Snackbar';
import { mealsApi, type MealStockItem } from './mealsApi';
import { mealError } from './mealHelpers';
import { MealEditorSheet } from './MealEditorSheet';
import { ShortageTripSheet } from './ShortageTripSheet';
import { CookSheet } from './CookSheet';
import { compareCookDecimals, refreshCookCaches } from './cookHelpers';
import { useUndoCook } from './useUndoCook';
import './meals.css';

export function MealDetailPage() {
  const householdId = useHousehold().id;
  const { mealId = '' } = useParams();
  return (
    <MealDetail
      key={`${householdId}:${mealId}`}
      householdId={householdId}
      mealId={mealId}
    />
  );
}

function MealDetail({
  householdId,
  mealId,
}: {
  householdId: string;
  mealId: string;
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useSnackbar();
  const [editing, setEditing] = useState(false);
  const [cooking, setCooking] = useState(false);
  const [cookMessage, setCookMessage] = useState('');
  const undo = useUndoCook(householdId, mealId);
  const [now, setNow] = useState(Date.now);
  const [cancelling, setCancelling] = useState(false);
  const [unchecked, setUnchecked] = useState<Set<string>>(() => new Set());
  const [shoppingItems, setShoppingItems] = useState<string[] | null>(null);
  const [createUncertain, setCreateUncertain] = useState(false);
  const trips = useQuery({
    queryKey: keys.trips(householdId),
    queryFn: ({ signal }) =>
      api<TripSummary[]>(`/households/${householdId}/trips`, 'GET', undefined, {
        signal,
      }),
  });
  const base = `/households/${householdId}/meals`;
  const detail = useQuery({
    queryKey: keys.meal(householdId, mealId),
    queryFn: ({ signal }) => mealsApi.detail(householdId, mealId, signal),
  });
  const cancel = useMutation({
    retry: false,
    mutationFn: () => mealsApi.cancel(householdId, mealId),
    onSuccess: async (meal) => {
      client.setQueryData(keys.meal(householdId, mealId), meal);
      await client.invalidateQueries({ queryKey: keys.meals(householdId) });
      notify({
        kind: 'success',
        message: tr(
          meal.status === 'COOKED' ? 'meals:mealEnded' : 'meals:mealCancelled',
        ),
      });
      void navigate(base);
    },
  });
  const cooks = detail.data?.cooks;
  useEffect(() => {
    const deadlines = (cooks ?? [])
      .filter(
        (cook) => cook.undo.eligible && !cook.undoneAt && cook.undo.expiresAt,
      )
      .map((cook) => Date.parse(cook.undo.expiresAt!))
      .filter((deadline) => deadline > Date.now());
    if (!deadlines.length) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, Math.min(...deadlines) - Date.now()) + 1,
    );
    return () => window.clearTimeout(timer);
  }, [cooks, now]);
  if (detail.isPending)
    return (
      <Card>
        <p role="status">{tr('meals:loading')}</p>
      </Card>
    );
  if (detail.isError)
    return (
      <Card>
        {cookMessage && <Notice kind="error">{cookMessage}</Notice>}
        {undo.message && <Notice kind="error">{undo.message}</Notice>}
        <Notice kind="error">
          {detail.error instanceof ApiError &&
          detail.error.code === 'MEAL_NOT_FOUND'
            ? tr('meals:mealNotFound')
            : tr('meals:mealLoadError')}
        </Notice>
        <Link to={base}>{tr('meals:backToMeals')}</Link>
        <Button onClick={() => void detail.refetch()}>
          {tr('meals:retry')}
        </Button>
      </Card>
    );
  const meal = detail.data;
  const missing = meal.stockCheck.items.filter((item) =>
    ['SHORT', 'MISSING', 'NEEDS_AMOUNT'].includes(item.status),
  );
  const enough = meal.stockCheck.items.filter(
    (item) => item.status === 'ENOUGH',
  );
  const review = meal.stockCheck.items.filter(
    (item) => item.status === 'ITEM_ARCHIVED',
  );
  const planned = meal.status === 'PLANNED';
  const partlyCooked = meal.dishes.some((dish) => !!dish.cookedAt);
  const eligibleCooks = (meal.cooks ?? []).filter(
    (cook) =>
      cook.undo.eligible &&
      !cook.undoneAt &&
      cook.undo.expiresAt &&
      Date.parse(cook.undo.expiresAt) > now,
  );
  const selectedIds = missing
    .filter((item) => !item.inActiveTrip && !unchecked.has(item.itemId))
    .map((item) => item.itemId);
  return (
    <>
      <Card className="meal-detail">
        <Link to={base}>{tr('meals:backToMeals')}</Link>
        <h2>
          {tr('meals:mealOnDate', { date: formatDateOnly(meal.plannedDate) })}
        </h2>
        {meal.overdue && <p>{tr('meals:pastDate')}</p>}
        {!planned && (
          <p>
            {tr(
              meal.status === 'CANCELLED'
                ? 'meals:cancelledStatus'
                : 'meals:cookedStatus',
            )}
          </p>
        )}
        <ul>
          {meal.dishes.map((dish) => (
            <li key={dish.id}>
              {dish.name} —{' '}
              {tr('meals:servings', { value: formatNumber(dish.servings) })}
              {dish.cookedAt && <strong> · {tr('meals:cookedStatus')}</strong>}
              {!dish.cookedAt && meal.status === 'COOKED' && (
                <strong> · {tr('meals:notCooked')}</strong>
              )}
            </li>
          ))}
        </ul>
        <div className="meal-undo-actions">
          {eligibleCooks.map((cook) => (
            <Button
              key={cook.id}
              variant="secondary"
              disabled={undo.busy || undo.blocked.includes(cook.id)}
              onClick={() => void undo.undoCook(householdId, mealId, cook.id)}
            >
              {tr('meals:undoThisCook')}:{' '}
              {meal.dishes
                .filter((dish) => dish.cookId === cook.id)
                .map((dish) => dish.name)
                .join(', ') || formatDate(cook.cookedAt)}
            </Button>
          ))}
        </div>
        {planned && (
          <>
            <div className="recipe-actions">
              {meal.dishes.some((dish) => !dish.cookedAt) && (
                <Button onClick={() => setCooking(true)}>
                  {tr('meals:cook')}
                </Button>
              )}
              {!meal.dishes.some((dish) => dish.cookedAt !== null) && (
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {tr('meals:editMeal')}
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => {
                  cancel.reset();
                  setCancelling(true);
                }}
              >
                {tr(partlyCooked ? 'meals:endMeal' : 'meals:cancelMeal')}
              </Button>
            </div>
            {missing.length ? (
              <section aria-label={tr('meals:missingGroup')}>
                <h3>{tr('meals:missingGroup')}</h3>
                <StockRows
                  items={missing}
                  base={base}
                  selection={{
                    unchecked,
                    setUnchecked,
                    trips: trips.data,
                    householdId,
                  }}
                />
                <Button
                  disabled={!selectedIds.length}
                  onClick={() => setShoppingItems(selectedIds)}
                >
                  {tr('meals:addShortages', { value: selectedIds.length })}
                </Button>
              </section>
            ) : (
              <p>
                {tr(
                  review.length
                    ? 'meals:ingredientsNeedReview'
                    : 'meals:allIngredientsAvailable',
                )}
              </p>
            )}
            {enough.length > 0 && (
              <details>
                <summary>{tr('meals:enoughGroup')}</summary>
                <StockRows items={enough} base={base} />
              </details>
            )}
            {review.length > 0 && (
              <section>
                <h3>{tr('meals:reviewGroup')}</h3>
                <StockRows items={review} base={base} />
              </section>
            )}
          </>
        )}
      </Card>
      {cookMessage && <Notice kind="error">{cookMessage}</Notice>}
      {undo.message && <Notice kind="error">{undo.message}</Notice>}
      {cooking && (
        <CookSheet
          householdId={householdId}
          meal={meal}
          onClose={() => setCooking(false)}
          onMessage={setCookMessage}
          onUnknown={() => {
            setCooking(false);
            setCookMessage(tr('meals:cookUnknown'));
            void refreshCookCaches(client, householdId);
          }}
          onSuccess={(result, changedState) => {
            client.setQueryData(keys.meal(householdId, mealId), result.meal);
            setCooking(false);
            setCookMessage('');
            const short = result.items.filter(
              (item) => compareCookDecimals(item.shortfall, '0') > 0,
            ).length;
            const changed =
              changedState ||
              result.items.some(
                (item) => compareCookDecimals(item.deducted, '0') > 0,
              );
            const message =
              tr(changed ? 'meals:cookSaved' : 'meals:cookSavedNoStock') +
              (short ? ` ${tr('meals:cookShortfall', { value: short })}` : '');
            notify({
              kind: 'success',
              message,
              ...(result.undo.eligible
                ? {
                    action: {
                      label: tr('meals:cookUndo'),
                      onClick: () =>
                        void undo.undoCook(householdId, mealId, result.cookId),
                    },
                  }
                : {}),
            });
            void refreshCookCaches(client, householdId);
          }}
        />
      )}
      {createUncertain && (
        <Notice kind="error">
          {tr('meals:shortagesUnknown')}{' '}
          <Link to={`/households/${householdId}/shopping`}>
            {tr('meals:checkTrips')}
          </Link>
        </Notice>
      )}
      {shoppingItems &&
        (trips.data ? (
          <ShortageTripSheet
            householdId={householdId}
            mealId={mealId}
            mealDate={meal.plannedDate}
            itemIds={shoppingItems}
            trips={trips.data}
            createUncertain={createUncertain}
            onUnknownCreate={() => setCreateUncertain(true)}
            onClose={() => setShoppingItems(null)}
          />
        ) : (
          <BottomSheet
            title={tr('meals:tripPickerTitle')}
            onClose={() => setShoppingItems(null)}
          >
            {trips.isError ? (
              <>
                <Notice kind="error">{tr('meals:tripsLoadError')}</Notice>
                <Button onClick={() => void trips.refetch()}>
                  {tr('meals:retry')}
                </Button>
              </>
            ) : (
              <p role="status">{tr('meals:tripsLoading')}</p>
            )}
          </BottomSheet>
        ))}
      {editing && planned && (
        <MealEditorSheet
          householdId={householdId}
          meal={meal}
          onClose={() => setEditing(false)}
        />
      )}
      {cancelling && (
        <BottomSheet
          title={tr(partlyCooked ? 'meals:endMeal' : 'meals:cancelMeal')}
          onClose={() => {
            if (!cancel.isPending) setCancelling(false);
          }}
          footer={
            <div className="recipe-actions">
              <Button
                disabled={cancel.isPending}
                onClick={() => cancel.mutate()}
              >
                {tr(partlyCooked ? 'meals:endMeal' : 'meals:confirmCancelMeal')}
              </Button>
              <Button
                variant="secondary"
                disabled={cancel.isPending}
                onClick={() => setCancelling(false)}
              >
                {tr('meals:keepMeal')}
              </Button>
            </div>
          }
        >
          {partlyCooked ? (
            <>
              <p>
                {tr('meals:endMealConfirm', {
                  names: meal.dishes
                    .filter((dish) => !dish.cookedAt)
                    .map((dish) => dish.name)
                    .join(', '),
                })}
              </p>
              <p>{tr('meals:endMealKeepShopping')}</p>
              {eligibleCooks.length > 0 && (
                <p>{tr('meals:endMealUndoWarning')}</p>
              )}
            </>
          ) : (
            <p>{tr('meals:cancelMealConfirm')}</p>
          )}
          {cancel.isError && (
            <Notice kind="error">{mealError(cancel.error)}</Notice>
          )}
        </BottomSheet>
      )}
    </>
  );
}

function StockRows({
  items,
  base,
  selection,
}: {
  items: MealStockItem[];
  base: string;
  selection?: {
    unchecked: Set<string>;
    setUnchecked: React.Dispatch<React.SetStateAction<Set<string>>>;
    trips?: TripSummary[];
    householdId: string;
  };
}) {
  return (
    <ul className="meal-stock-list">
      {items.map((item) => (
        <li key={item.itemId}>
          {selection ? (
            <>
              <label className="meal-shortage-checkbox">
                <input
                  type="checkbox"
                  aria-label={item.name}
                  disabled={!!item.inActiveTrip}
                  checked={
                    !item.inActiveTrip && !selection.unchecked.has(item.itemId)
                  }
                  onChange={(event) => {
                    const checked = event.target.checked;
                    selection.setUnchecked((old) => {
                      const next = new Set(old);
                      if (checked) next.delete(item.itemId);
                      else next.add(item.itemId);
                      return next;
                    });
                  }}
                />
                <strong>{item.name}</strong>
              </label>
              {item.inActiveTrip && (
                <Link
                  className="meal-trip-link"
                  to={`/households/${selection.householdId}/shopping/${item.inActiveTrip.tripId}`}
                >
                  {selection.trips?.find(
                    (trip) => trip.id === item.inActiveTrip?.tripId,
                  )?.store
                    ? tr('meals:alreadyInTrip', {
                        store: selection.trips.find(
                          (trip) => trip.id === item.inActiveTrip?.tripId,
                        )!.store,
                      })
                    : tr('meals:alreadyInShoppingTrip')}
                </Link>
              )}
            </>
          ) : (
            <strong>{item.name}</strong>
          )}
          {item.status === 'ITEM_ARCHIVED' ? (
            <>
              <p>{tr('meals:inventoryItemArchived')}</p>
              {item.dishes.map((dish) => (
                <Link
                  key={dish.recipeId}
                  to={`${base}/recipes/${dish.recipeId}`}
                >
                  {tr('meals:fixRecipe', { name: dish.name })}
                </Link>
              ))}
            </>
          ) : (
            <>
              {item.status === 'NEEDS_AMOUNT' ? (
                <p>{tr('meals:amountNotSet')}</p>
              ) : item.status === 'MISSING' && item.shortage === null ? (
                <p>{tr('meals:stockOut')}</p>
              ) : selection &&
                item.shortage !== null &&
                item.required !== null &&
                item.available !== null ? (
                <p>
                  {tr('meals:shortageSummary', {
                    shortage: formatNumber(item.shortage),
                    unit: item.unit,
                    required: formatNumber(item.required),
                    available: formatNumber(item.available),
                  })}
                </p>
              ) : (
                <dl>
                  {item.required !== null && (
                    <>
                      <dt>{tr('meals:requiredAmount')}</dt>
                      <dd>
                        {formatNumber(item.required)} {item.unit}
                      </dd>
                    </>
                  )}
                  {item.available !== null && (
                    <>
                      <dt>{tr('meals:availableAmount')}</dt>
                      <dd>
                        {formatNumber(item.available)} {item.unit}
                      </dd>
                    </>
                  )}
                  {item.shortage !== null && (
                    <>
                      <dt>{tr('meals:shortageAmount')}</dt>
                      <dd>
                        {formatNumber(item.shortage)} {item.unit}
                      </dd>
                    </>
                  )}
                </dl>
              )}
              <p className="muted">
                {tr('meals:usedByDishes', {
                  names: item.dishes.map((dish) => dish.name).join(', '),
                })}
              </p>
            </>
          )}
          {item.expiresBeforeMeal && <p>{tr('meals:expiresBeforeMeal')}</p>}
        </li>
      ))}
    </ul>
  );
}
