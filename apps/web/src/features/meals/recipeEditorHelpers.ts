import {
  ApiError,
  isMutationOutcomeUnknown,
  OfflineBeforeSendError,
} from '@/shared/api/client';
import { tr, type TranslationKey } from '@/shared/i18n';

const messages: Record<string, TranslationKey> = {
  RECIPE_IN_PLANNED_MEAL: 'meals:recipeInPlannedMeal',
  RECIPE_INPUT_INVALID: 'meals:inputInvalid',
  RECIPE_NAME_REQUIRED: 'meals:nameRequired',
  RECIPE_NAME_TOO_LONG: 'meals:nameTooLong',
  RECIPE_SERVINGS_INVALID: 'meals:servingsInvalid',
  RECIPE_INGREDIENTS_COUNT_INVALID: 'meals:countInvalid',
  RECIPE_INGREDIENT_DUPLICATE: 'meals:duplicateIngredient',
  RECIPE_INGREDIENT_ITEM_NOT_FOUND: 'meals:itemNotFound',
  RECIPE_INGREDIENT_ITEM_ARCHIVED: 'meals:archivedItem',
  RECIPE_INGREDIENT_QUANTITY_REQUIRED: 'meals:quantityRequired',
  RECIPE_INGREDIENT_QUANTITY_INVALID: 'meals:quantityInvalid',
  RECIPE_INGREDIENT_QUANTITY_NOT_ALLOWED: 'meals:quantityNotAllowed',
  RECIPE_NAME_EXISTS: 'meals:nameExists',
  RECIPE_NOT_FOUND: 'meals:notFound',
  HOUSEHOLD_MEMBERSHIP_REQUIRED: 'meals:membershipRequired',
  HOUSEHOLD_NOT_FOUND: 'meals:householdNotFound',
  HOUSEHOLD_PENDING_DELETION: 'meals:householdPendingDeletion',
};
export function recipeError(error: unknown) {
  if (error instanceof OfflineBeforeSendError) return tr('meals:offline');
  if (error instanceof ApiError) {
    if (error.status === 401) return tr('meals:signInRequired');
    if (error.code && messages[error.code]) return tr(messages[error.code]);
  }
  return tr(
    isMutationOutcomeUnknown(error)
      ? 'meals:unknownOutcome'
      : 'meals:saveError',
  );
}
export type IngredientItem =
  import('./recipesApi').RecipeDetail['ingredients'][number]['item'];
