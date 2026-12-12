import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, isMutationOutcomeUnknown } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import { tr, type TranslationKey } from '@/shared/i18n';
import { useSnackbar } from '@/shared/ui/Snackbar';
import { refreshCookCaches } from './cookHelpers';
import { mealsApi } from './mealsApi';

type UndoState = { message: string; busy: boolean; blocked: string[] };
const empty: UndoState = { message: '', busy: false, blocked: [] };
const stateKey = (householdId: string, mealId: string) =>
  ['meal-undo', householdId, mealId] as const;
const reasons: Record<string, TranslationKey> = {
  UNDO_ACTOR_REQUIRED: 'meals:cookUndoActor',
  UNDO_WINDOW_EXPIRED: 'meals:cookUndoExpired',
  ITEM_ARCHIVED: 'meals:cookItemArchived',
  UNDO_UNSUPPORTED: 'meals:cookUndoUnsupported',
  UNDO_STOCK_CHANGED: 'meals:cookUndoStockChanged',
  UNDO_TARGET_CHANGED: 'meals:cookUndoTargetChanged',
  MEAL_NOT_EDITABLE: 'meals:undoMealEnded',
  MEAL_COOK_NOT_FOUND: 'meals:cookNotFound',
};

export function useUndoCook(householdId: string, mealId: string) {
  const client = useQueryClient();
  const { notify } = useSnackbar();
  // Cache the notice and lock so snackbar callbacks survive navigation/remounts.
  const { data: state = empty } = useQuery<UndoState>({
    queryKey: stateKey(householdId, mealId),
    queryFn: () => empty,
    enabled: false,
    gcTime: Infinity,
  });
  async function undoCook(
    targetHousehold: string,
    targetMeal: string,
    cookId: string,
  ) {
    const key = stateKey(targetHousehold, targetMeal);
    const previous = client.getQueryData<UndoState>(key) ?? empty;
    if (previous.busy || previous.blocked.includes(cookId)) return;
    client.setQueryData(key, { ...previous, busy: true });
    try {
      const result = await mealsApi.undoCook(
        targetHousehold,
        targetMeal,
        cookId,
      );
      client.setQueryData(keys.meal(targetHousehold, targetMeal), result.meal);
      client.setQueryData(key, { ...previous, busy: true, message: '' });
      notify({ kind: 'success', message: tr('meals:cookUndone') });
    } catch (error) {
      const unknown = isMutationOutcomeUnknown(error);
      const message = unknown
        ? tr('meals:cookUndoUnknown')
        : `${tr(reasons[error instanceof ApiError ? (error.code ?? '') : ''] ?? 'meals:undoFailed')} ${tr('meals:undoNothingReturned')}`;
      client.setQueryData(key, {
        ...previous,
        busy: true,
        message,
        blocked: unknown ? [...previous.blocked, cookId] : previous.blocked,
      });
      notify({ kind: 'error', message });
    } finally {
      try {
        await refreshCookCaches(client, targetHousehold);
        // Also reload an inactive detail if Undo was used after navigation.
        await client.fetchQuery({
          queryKey: keys.meal(targetHousehold, targetMeal),
          queryFn: ({ signal }) =>
            mealsApi.detail(targetHousehold, targetMeal, signal),
          staleTime: 0,
        });
      } catch {
        // The detail query exposes reload failures; never resend the mutation.
      } finally {
        client.setQueryData<UndoState>(key, (current) => ({
          ...(current ?? empty),
          busy: false,
        }));
      }
    }
  }
  return { ...state, undoCook };
}
