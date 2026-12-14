import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, isMutationOutcomeUnknown } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import { STOCK_LEVELS, type StockLevel } from '@/shared/api/types';
import { formatNumber, localizedEnum, tr } from '@/shared/i18n';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Button, Notice } from '@/shared/ui/primitives';
import {
  mealsApi,
  type CookInput,
  type CookPreview,
  type CookResult,
  type MealDetail,
} from './mealsApi';
import { mealError } from './mealHelpers';
import {
  compareCookDecimals,
  normalizeCookQuantity,
  validCookQuantity,
} from './cookHelpers';

export function CookSheet({
  householdId,
  meal,
  onClose,
  onSuccess,
  onUnknown,
  onMessage,
}: {
  householdId: string;
  meal: MealDetail;
  onClose: () => void;
  onSuccess: (result: CookResult, changedState: boolean) => void;
  onUnknown: () => void;
  onMessage: (message: string) => void;
}) {
  const client = useQueryClient();
  const uncooked = meal.dishes.filter((dish) => !dish.cookedAt);
  const availableIds = uncooked.map((dish) => dish.id).join(',');
  const [selection, setSelection] = useState(availableIds);
  const [proposed, setProposed] = useState<string | null>(null);
  const [preview, setPreview] = useState<CookPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [states, setStates] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [quantityError, setQuantityError] = useState(false);
  const edited = useRef(new Set<string>());
  const busy = useRef(false);
  // Keeps the 'already cooked / meal ended' note visible after the reload.
  const keepMessage = useRef(false);
  const selected = selection.split(',').filter(Boolean);

  // Explicit requests only: focus/reconnect must never replace in-progress edits.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void mealsApi
      .cookPreview(
        householdId,
        meal.id,
        selection.split(',').filter(Boolean),
        controller.signal,
      )
      .then((data) => {
        if (!current) return;
        setPreview(data);
        setAmounts((old) =>
          Object.fromEntries(
            data.items
              .filter((item) => item.trackingMode === 'QUANTITY')
              .map((item) => [
                item.itemId,
                edited.current.has(item.itemId) &&
                old[item.itemId] !== undefined
                  ? old[item.itemId]
                  : (item.recipeQuantity ?? ''),
              ]),
          ),
        );
        setStates((old) =>
          Object.fromEntries(
            data.items
              .filter((item) => item.trackingMode !== 'QUANTITY')
              .map((item) => {
                const value = old[item.itemId] ?? '';
                const compatible =
                  item.trackingMode === 'FIVE_LEVEL'
                    ? STOCK_LEVELS.some((level) => level === value)
                    : value === 'present' || value === 'absent';
                return [
                  item.itemId,
                  edited.current.has(item.itemId) && compatible ? value : '',
                ];
              }),
          ),
        );
        setLoading(false);
      })
      .catch(async (error: unknown) => {
        if (!current) return;
        setLoading(false);
        setFailed(true);
        setMessage(
          error instanceof ApiError
            ? mealError(error)
            : tr('meals:cookPreviewFailed'),
        );
        if (
          error instanceof ApiError &&
          [
            'DISH_ALREADY_COOKED',
            'MEAL_NOT_EDITABLE',
            'DISH_NOT_IN_MEAL',
          ].includes(error.code ?? '')
        ) {
          onMessage(mealError(error));
          keepMessage.current = true;
          try {
            const updated = await mealsApi.detail(
              householdId,
              meal.id,
              controller.signal,
            );
            if (current)
              client.setQueryData(keys.meal(householdId, meal.id), updated);
          } catch {
            /* Keep the retry control and the original error visible. */
          }
        }
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [householdId, meal.id, selection, reload, client, onMessage]);

  const closing = meal.status !== 'PLANNED' || !availableIds;
  const remaining = selection
    .split(',')
    .filter((id) => availableIds.split(',').includes(id));
  if (!closing && remaining.join(',') !== selection) {
    // Adjust state while rendering: the dish list changed under the open sheet.
    setLoading(true);
    setFailed(false);
    setSelection(remaining.length ? remaining.join(',') : availableIds);
    setProposed(null);
  }
  useEffect(() => {
    if (closing && !busy.current) onClose();
  }, [closing, onClose]);

  const quantityItems =
    preview?.items.filter((item) => item.trackingMode === 'QUANTITY') ?? [];
  const stateItems =
    preview?.items.filter((item) => item.trackingMode !== 'QUANTITY') ?? [];
  const save = useMutation({
    retry: false,
    mutationFn: (input: CookInput) =>
      mealsApi.cook(householdId, meal.id, input),
    onSuccess: (result, input) => onSuccess(result, !!input.states?.length),
    onError: async (error) => {
      if (isMutationOutcomeUnknown(error)) {
        onUnknown();
        return;
      }
      const code = error instanceof ApiError ? error.code : null;
      const text = mealError(error);
      setMessage(text);
      if (code === 'INVALID_QUANTITY') setQuantityError(true);
      if (code === 'COOK_PREVIEW_CHANGED') {
        setLoading(true);
        setReload((old) => old + 1);
      }
      if (
        code === 'DISH_ALREADY_COOKED' ||
        code === 'MEAL_NOT_EDITABLE' ||
        code === 'DISH_NOT_IN_MEAL'
      ) {
        onMessage(text);
        keepMessage.current = true;
        setLoading(true);
        setFailed(true);
        try {
          const updated = await mealsApi.detail(householdId, meal.id);
          client.setQueryData(keys.meal(householdId, meal.id), updated);
          if (
            updated.status !== 'PLANNED' ||
            updated.dishes.every((dish) => dish.cookedAt)
          )
            onClose();
          else {
            setFailed(false);
            setReload((old) => old + 1);
          }
        } catch {
          setMessage(tr('meals:mealLoadError'));
        } finally {
          setLoading(false);
        }
      }
    },
    onSettled: () => {
      busy.current = false;
    },
  });
  const invalid = quantityItems.some(
    (item) => !validCookQuantity(amounts[item.itemId] ?? ''),
  );
  function choose(next: string) {
    if (edited.current.size) setProposed(next);
    else applySelection(next);
  }
  function applySelection(next: string) {
    edited.current.clear();
    setLoading(true);
    setFailed(false);
    setSelection(next);
    setProposed(null);
    setQuantityError(false);
    keepMessage.current = false;
    setMessage('');
  }
  function submit() {
    if (
      busy.current ||
      loading ||
      failed ||
      !preview ||
      invalid ||
      proposed !== null ||
      !selected.length
    )
      return;
    busy.current = true;
    keepMessage.current = false;
    setQuantityError(false);
    setMessage('');
    const changes: NonNullable<CookInput['states']> = [];
    for (const item of stateItems) {
      const value = states[item.itemId];
      if (!value) continue;
      if (item.trackingMode === 'FIVE_LEVEL' && value !== item.currentLevel)
        changes.push({ itemId: item.itemId, level: value as StockLevel });
      if (
        item.trackingMode === 'PRESENCE_BACKUP' &&
        (value === 'present') !== item.isPresent
      )
        changes.push({ itemId: item.itemId, present: value === 'present' });
    }
    save.mutate({
      dishIds: selected,
      quantities: quantityItems.map((item) => ({
        itemId: item.itemId,
        quantity: normalizeCookQuantity(amounts[item.itemId]),
      })),
      ...(changes.length ? { states: changes } : {}),
    });
  }
  const notUndoable =
    preview?.notUndoableItems.filter(
      (item) =>
        validCookQuantity(amounts[item.itemId] ?? '') &&
        compareCookDecimals(amounts[item.itemId], '0') > 0,
    ) ?? [];
  return (
    <BottomSheet
      title={tr('meals:cook')}
      onClose={() => {
        if (!busy.current) onClose();
      }}
      footer={
        <div className="cook-sheet">
          {notUndoable.length > 0 && (
            <p>
              {tr('meals:cookNotUndoable', {
                names: notUndoable.map((item) => item.name).join(', '),
              })}
            </p>
          )}
          <Button
            disabled={
              save.isPending ||
              loading ||
              failed ||
              !preview ||
              invalid ||
              proposed !== null ||
              !selected.length
            }
            onClick={submit}
          >
            {tr('meals:confirmCooked')}
          </Button>
        </div>
      }
    >
      <div className="meal-editor cook-sheet">
        {message && <Notice kind="error">{message}</Notice>}
        <fieldset disabled={save.isPending || proposed !== null}>
          <legend>{tr('meals:chooseCookDishes')}</legend>
          {uncooked.map((dish) => (
            <label className="meal-checkbox" key={dish.id}>
              <input
                type="checkbox"
                checked={selected.includes(dish.id)}
                disabled={selected.length === 1 && selected.includes(dish.id)}
                onChange={(event) =>
                  choose(
                    (event.target.checked
                      ? [...selected, dish.id]
                      : selected.filter((id) => id !== dish.id)
                    ).join(','),
                  )
                }
              />
              {dish.name}
            </label>
          ))}
        </fieldset>
        {proposed !== null && (
          <Notice kind="error">
            <p>{tr('meals:cookDiscardEdits')}</p>
            <div className="recipe-actions">
              <Button onClick={() => applySelection(proposed)}>
                {tr('meals:cookDiscardConfirm')}
              </Button>
              <Button variant="secondary" onClick={() => setProposed(null)}>
                {tr('meals:cookKeepEdits')}
              </Button>
            </div>
          </Notice>
        )}
        {loading && <p role="status">{tr('meals:cookPreviewLoading')}</p>}
        {failed && !loading && (
          <Button
            onClick={() => {
              keepMessage.current = false;
              setMessage('');
              setLoading(true);
              setFailed(false);
              setReload((old) => old + 1);
            }}
          >
            {tr('meals:retry')}
          </Button>
        )}
        {preview && !loading && !failed && (
          <fieldset disabled={save.isPending || proposed !== null}>
            {quantityItems.map((item) => {
              const value = amounts[item.itemId] ?? '';
              const valid = validCookQuantity(value);
              const zero = valid && compareCookDecimals(value, '0') === 0;
              const out = compareCookDecimals(item.usableToday, '0') === 0;
              return (
                <div className="cook-quantity" key={item.itemId}>
                  <label>
                    {tr('meals:quantityFor', { name: item.name })}
                    <input
                      inputMode="decimal"
                      value={value}
                      aria-invalid={quantityError || (value !== '' && !valid)}
                      aria-describedby={`cook-amount-${item.itemId}`}
                      onChange={(event) => {
                        edited.current.add(item.itemId);
                        setAmounts((old) => ({
                          ...old,
                          [item.itemId]: event.target.value,
                        }));
                        setQuantityError(false);
                      }}
                    />
                  </label>
                  <span>{item.unit}</span>
                  <div id={`cook-amount-${item.itemId}`}>
                    {item.recipeQuantity === null && (
                      <p>{tr('meals:cookNoRecipeAmount')}</p>
                    )}
                    <p>
                      {tr('meals:cookAvailable', {
                        value: formatNumber(item.usableToday),
                        unit: item.unit,
                      })}
                    </p>
                    {(quantityError || (value !== '' && !valid)) && (
                      <p role="alert">{tr('meals:cookInvalidQuantity')}</p>
                    )}
                    {out ? (
                      <p>{tr('meals:cookOut')}</p>
                    ) : zero ? (
                      <p>{tr('meals:cookZero')}</p>
                    ) : valid &&
                      compareCookDecimals(value, item.usableToday) > 0 ? (
                      <p>
                        {tr('meals:cookOnlyAvailable', {
                          value: formatNumber(item.usableToday),
                          unit: item.unit,
                        })}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {stateItems.length > 0 && (
              <details>
                <summary>{tr('meals:cookSpices')}</summary>
                {stateItems.map((item) => (
                  <div key={item.itemId}>
                    <p>
                      <strong>{item.name}</strong> ·{' '}
                      {item.trackingMode === 'FIVE_LEVEL' && item.currentLevel
                        ? localizedEnum(item.currentLevel)
                        : tr(
                            item.isPresent
                              ? 'meals:cookPresent'
                              : 'meals:cookAbsent',
                          )}
                    </p>
                    <select
                      aria-label={tr('meals:cookStateFor', { name: item.name })}
                      value={states[item.itemId] ?? ''}
                      onChange={(event) => {
                        edited.current.add(item.itemId);
                        setStates((old) => ({
                          ...old,
                          [item.itemId]: event.target.value,
                        }));
                      }}
                    >
                      <option value="">{tr('meals:cookKeepState')}</option>
                      {item.trackingMode === 'FIVE_LEVEL' ? (
                        STOCK_LEVELS.map((level) => (
                          <option key={level} value={level}>
                            {localizedEnum(level)}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="present">
                            {tr('meals:cookPresent')}
                          </option>
                          <option value="absent">
                            {tr('meals:cookAbsent')}
                          </option>
                        </>
                      )}
                    </select>
                  </div>
                ))}
              </details>
            )}
            {preview.archivedItems.length > 0 && (
              <section aria-label={tr('meals:cookArchived')}>
                <h3>{tr('meals:cookArchived')}</h3>
                <ul>
                  {preview.archivedItems.map((item) => (
                    <li key={item.itemId}>
                      {item.name}: {tr('meals:cookArchivedHint')}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </fieldset>
        )}
      </div>
    </BottomSheet>
  );
}
