import { ApiError, isMutationOutcomeUnknown } from '@/shared/api/client';
import { tr, type TranslationKey } from '@/shared/i18n';
import { recipeError } from './recipeEditorHelpers';

const messages: Record<string, TranslationKey> = {
  'Insufficient eligible stock for this Use quantity.':
    'meals:cookAutoOpenLimit',
  'No eligible unopened container is available.': 'meals:cookStockChanged',
  'Stock changed while opening this item.': 'meals:cookStockChanged',
  'Stock changed while using this item; retry the action.':
    'meals:cookStockChanged',
  'Inventory item was not found in this household.': 'meals:cookItemNotFound',
  'Use quantity requires QUANTITY tracking.': 'meals:cookPreviewChanged',
  'State actions require five-level or presence/backup tracking.':
    'meals:cookInvalidState',
  'Level updates require five-level tracking.': 'meals:cookInvalidState',
  'Presence updates require presence/backup tracking.':
    'meals:cookInvalidState',
  'This action would not change stock state.': 'meals:cookInvalidState',
  INVALID_DISH_IDS: 'meals:cookInvalidDishIds',
  DISH_NOT_IN_MEAL: 'meals:cookDishNotInMeal',
  INVALID_QUANTITY: 'meals:cookInvalidQuantity',
  INVALID_STATE_UPDATE: 'meals:cookInvalidState',
  DISH_ALREADY_COOKED: 'meals:cookAlreadyCooked',
  COOK_PREVIEW_CHANGED: 'meals:cookPreviewChanged',
  MEAL_COOK_NOT_FOUND: 'meals:cookNotFound',
  UNDO_ACTOR_REQUIRED: 'meals:cookUndoActor',
  UNDO_WINDOW_EXPIRED: 'meals:cookUndoExpired',
  ITEM_ARCHIVED: 'meals:cookItemArchived',
  UNDO_UNSUPPORTED: 'meals:cookUndoUnsupported',
  UNDO_STOCK_CHANGED: 'meals:cookUndoStockChanged',
  UNDO_TARGET_CHANGED: 'meals:cookUndoTargetChanged',
  ITEM_NOT_FOUND: 'meals:cookItemNotFound',
  ACTION_NOT_FOUND: 'meals:cookActionNotFound',

  INVALID_PLANNED_DATE: 'meals:invalidPlannedDate',
  PLANNED_DATE_OUT_OF_RANGE: 'meals:plannedDateOutOfRange',
  INVALID_DISHES: 'meals:invalidDishes',
  DUPLICATE_RECIPE: 'meals:duplicateRecipe',
  INVALID_SERVINGS: 'meals:invalidMealServings',
  RECIPE_NOT_FOUND: 'meals:mealRecipeNotFound',
  RECIPE_ARCHIVED: 'meals:recipeArchived',
  MEAL_NOT_FOUND: 'meals:mealNotFound',
  MEAL_NOT_EDITABLE: 'meals:mealNotEditable',
};
export function mealError(error: unknown) {
  if (isMutationOutcomeUnknown(error)) return tr('meals:mealChangeUnknown');
  const key =
    error instanceof ApiError
      ? messages[error.code ?? error.message]
      : undefined;
  return key ? tr(key) : recipeError(error);
}
export function mealDateWindow() {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const end = new Date(`${today}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 14);
  return { today, lastDate: end.toISOString().slice(0, 10) };
}
export const normalizeMealSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase()
    .trim();
