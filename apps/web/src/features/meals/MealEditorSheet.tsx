import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ApiError, isMutationOutcomeUnknown } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import { tr } from '@/shared/i18n';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Button, Notice } from '@/shared/ui/primitives';
import { useSnackbar } from '@/shared/ui/Snackbar';
import { recipesApi } from './recipesApi';
import { mealsApi, type MealDetail } from './mealsApi';
import { mealDateWindow, mealError, normalizeMealSearch } from './mealHelpers';

export function MealEditorSheet({
  householdId,
  meal,
  initialRecipe,
  onClose,
  onUnknownCreate,
}: {
  householdId: string;
  meal?: MealDetail;
  initialRecipe?: { id: string; servings: number };
  onClose: () => void;
  onUnknownCreate?: () => void;
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useSnackbar();
  const { today, lastDate } = mealDateWindow();
  const [date, setDate] = useState(
    meal && !meal.overdue ? meal.plannedDate : today,
  );
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      meal?.dishes.map((dish) => [dish.recipeId, String(dish.servings)]) ??
        (initialRecipe
          ? [[initialRecipe.id, String(initialRecipe.servings)]]
          : []),
    ),
  );
  const [search, setSearch] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uncertain, setUncertain] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const recipes = useQuery({
    queryKey: keys.recipes(householdId),
    queryFn: ({ signal }) => recipesApi.list(householdId, signal),
  });
  const save = useMutation({
    retry: false,
    mutationFn: () => {
      const input = {
        plannedDate: date,
        dishes: Object.entries(selected).map(([recipeId, servings]) => ({
          recipeId,
          servings: Number(servings),
        })),
      };
      return meal
        ? mealsApi.update(householdId, meal.id, input)
        : mealsApi.create(householdId, input);
    },
    onSuccess: async (saved) => {
      client.setQueryData(keys.meal(householdId, saved.id), saved);
      await client.invalidateQueries({ queryKey: keys.meals(householdId) });
      if (meal) notify({ kind: 'success', message: tr('meals:mealSaved') });
      onClose();
      if (!meal) void navigate(`/households/${householdId}/meals/${saved.id}`);
    },
    onError: (error) => {
      if (!meal && isMutationOutcomeUnknown(error)) {
        setUncertain(true);
        onUnknownCreate?.();
        void client.invalidateQueries({ queryKey: keys.meals(householdId) });
        return;
      }
      const code = error instanceof ApiError ? error.code : null;
      const message = mealError(error);
      setSearch('');
      if (code === 'INVALID_SERVINGS')
        setErrors(
          Object.fromEntries(Object.keys(selected).map((id) => [id, message])),
        );
      else
        setErrors({
          [code === 'INVALID_PLANNED_DATE' ||
          code === 'PLANNED_DATE_OUT_OF_RANGE'
            ? 'date'
            : code === 'INVALID_DISHES' || code === 'DUPLICATE_RECIPE'
              ? 'dishes'
              : 'general']: message,
        });
      if (meal && isMutationOutcomeUnknown(error))
        void client.invalidateQueries({ queryKey: keys.meals(householdId) });
    },
  });
  function submit() {
    if (save.isPending || uncertain) return;
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      next.date = tr('meals:invalidPlannedDate');
    else if (date < today || date > lastDate)
      next.date = tr('meals:plannedDateOutOfRange');
    if (Object.keys(selected).length < 1 || Object.keys(selected).length > 10)
      next.dishes = tr('meals:invalidDishes');
    for (const [id, value] of Object.entries(selected)) {
      if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 50)
        next[id] = tr('meals:invalidMealServings');
    }
    setErrors(next);
    if (Object.keys(next).length) setSearch('');
    if (Object.keys(next).length)
      requestAnimationFrame(() =>
        body.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
    else save.mutate();
  }
  const full = Object.keys(selected).length >= 10;
  // Retain an unavailable saved recipe so the user can explicitly remove it.
  const options = [
    ...(recipes.data ?? []),
    ...(meal?.dishes
      .filter(
        (dish) => !recipes.data?.some((recipe) => recipe.id === dish.recipeId),
      )
      .map((dish) => ({
        id: dish.recipeId,
        name: dish.name,
        servings: dish.recipeServings,
      })) ?? []),
  ];
  return (
    <BottomSheet
      title={tr(meal ? 'meals:editMeal' : 'meals:planMeal')}
      fill
      onClose={() => {
        if (!save.isPending) onClose();
      }}
      footer={
        <Button
          type="button"
          disabled={
            save.isPending || recipes.isPending || recipes.isError || uncertain
          }
          onClick={submit}
        >
          {tr(meal ? 'meals:saveMeal' : 'meals:planMeal')}
        </Button>
      }
    >
      <div className="meal-editor" ref={body}>
        {uncertain && (
          <Notice kind="error">{tr('meals:mealCreateUnknown')}</Notice>
        )}
        {errors.general && <Notice kind="error">{errors.general}</Notice>}
        <fieldset disabled={save.isPending || uncertain}>
          <label>
            {tr('meals:cookingDate')}
            <input
              type="date"
              min={today}
              max={lastDate}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              aria-invalid={!!errors.date}
              aria-describedby={errors.date ? 'meal-date-error' : undefined}
            />
          </label>
          {errors.date && (
            <p role="alert" id="meal-date-error">
              {errors.date}
            </p>
          )}
          <label className="bottom-sheet-search">
            {tr('meals:searchRecipes')}
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <h3 tabIndex={-1} aria-invalid={!!errors.dishes}>
            {tr('meals:chooseRecipes')}
          </h3>
          {errors.dishes && <Notice kind="error">{errors.dishes}</Notice>}
          {full && (
            <p id="meal-recipe-limit" role="status">
              {tr('meals:mealRecipeLimit')}
            </p>
          )}
          {recipes.isPending && <p role="status">{tr('meals:loading')}</p>}
          {recipes.isError && (
            <>
              <Notice kind="error">{tr('meals:loadError')}</Notice>
              <Button type="button" onClick={() => void recipes.refetch()}>
                {tr('meals:retry')}
              </Button>
            </>
          )}
          {options
            .filter((recipe) =>
              normalizeMealSearch(recipe.name).includes(
                normalizeMealSearch(search),
              ),
            )
            .map((recipe) => (
              <div className="meal-recipe-choice" key={recipe.id}>
                <label className="meal-checkbox">
                  <input
                    type="checkbox"
                    checked={recipe.id in selected}
                    disabled={full && !(recipe.id in selected)}
                    aria-describedby={full ? 'meal-recipe-limit' : undefined}
                    onChange={(event) =>
                      setSelected((old) => {
                        const next = { ...old };
                        if (event.target.checked)
                          next[recipe.id] = String(recipe.servings);
                        else delete next[recipe.id];
                        return next;
                      })
                    }
                  />
                  <span>{recipe.name}</span>
                </label>
                {recipe.id in selected && (
                  <>
                    <label>
                      {tr('meals:servingsFor', { name: recipe.name })}
                      <input
                        type="number"
                        min={1}
                        max={50}
                        step={1}
                        value={selected[recipe.id]}
                        onChange={(event) =>
                          setSelected((old) => ({
                            ...old,
                            [recipe.id]: event.target.value,
                          }))
                        }
                        aria-invalid={!!errors[recipe.id]}
                        aria-describedby={
                          errors[recipe.id]
                            ? `meal-servings-${recipe.id}`
                            : undefined
                        }
                      />
                    </label>
                    {errors[recipe.id] && (
                      <p role="alert" id={`meal-servings-${recipe.id}`}>
                        {errors[recipe.id]}
                      </p>
                    )}
                  </>
                )}
              </div>
            ))}
          {recipes.isSuccess && !options.length && (
            <p>{tr('meals:recipeFirstHint')}</p>
          )}
        </fieldset>
      </div>
    </BottomSheet>
  );
}
