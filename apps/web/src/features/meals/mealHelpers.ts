import { ApiError, isMutationOutcomeUnknown } from '@/shared/api/client';
import { tr, type TranslationKey } from '@/shared/i18n';
import { recipeError } from './recipeEditorHelpers';

const messages: Record<string, TranslationKey> = {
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
    error instanceof ApiError && error.code ? messages[error.code] : undefined;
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
