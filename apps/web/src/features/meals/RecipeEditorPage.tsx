import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { tr } from '@/shared/i18n';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { ControlIcon } from '@/shared/ui/ControlIcon';
import { Doodle } from '@/shared/ui/Doodle';
import { useSnackbar } from '@/shared/ui/Snackbar';
import { recipesApi, type RecipeDetail } from './recipesApi';
import { recipeError, type IngredientItem } from './recipeEditorHelpers';
import { IngredientPickerSheet } from './IngredientPickerSheet';
import { MealEditorSheet } from './MealEditorSheet';
import './meals.css';

type Row = {
  key: string;
  item: IngredientItem;
  quantity: string;
};
const normalizeQuantity = (value: string) => value.replace(',', '.');

export function RecipeEditorPage() {
  const householdId = useHousehold().id;
  const { recipeId } = useParams();
  const detail = useQuery({
    queryKey: keys.recipe(householdId, recipeId ?? 'new'),
    queryFn: ({ signal }) => recipesApi.detail(householdId, recipeId!, signal),
    enabled: !!recipeId,
  });
  if (recipeId && detail.isPending)
    return (
      <Card>
        <p role="status">{tr('meals:loading')}</p>
      </Card>
    );
  if (recipeId && detail.isError)
    return (
      <Card>
        <Notice kind="error">
          {detail.error instanceof ApiError &&
          detail.error.code === 'RECIPE_NOT_FOUND'
            ? tr('meals:notFound')
            : tr('meals:loadError')}
        </Notice>
        <Link to={`/households/${householdId}/meals`}>
          {tr('meals:backToRecipes')}
        </Link>
        <Button variant="secondary" onClick={() => void detail.refetch()}>
          {tr('meals:retry')}
        </Button>
      </Card>
    );
  return (
    <RecipeForm
      key={`${householdId}:${recipeId ?? 'new'}`}
      householdId={householdId}
      recipe={recipeId ? detail.data : undefined}
    />
  );
}

function RecipeForm({
  householdId,
  recipe,
}: {
  householdId: string;
  recipe?: RecipeDetail;
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { notify } = useSnackbar();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(recipe?.name ?? '');
  const [servings, setServings] = useState(String(recipe?.servings ?? 1));
  const [rows, setRows] = useState<Row[]>(
    () =>
      recipe?.ingredients.map((v) => ({
        key: v.id,
        item: v.item,
        quantity: v.quantity ?? '',
      })) ?? [],
  );
  const [planning, setPlanning] = useState(false);
  const [planUncertain, setPlanUncertain] = useState(false);
  const [savedDraft] = useState(() =>
    JSON.stringify({
      name: recipe?.name ?? '',
      servings: String(recipe?.servings ?? 1),
      ingredients:
        recipe?.ingredients.map((item) => [item.itemId, item.quantity ?? '']) ??
        [],
    }),
  );
  const dirty =
    JSON.stringify({
      name,
      servings,
      ingredients: rows.map((row) => [row.item.id, row.quantity]),
    }) !== savedDraft;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [missing, setMissing] = useState(false);
  const listPath = `/households/${householdId}/meals`;
  const inventory = useQuery({
    queryKey: [...keys.items(householdId), 'recipe-picker'],
    queryFn: ({ signal }) =>
      api<IngredientItem[]>(
        `/households/${householdId}/items`,
        'GET',
        undefined,
        { signal },
      ),
  });
  // Keep saved metadata when an archived item is absent from the active inventory.
  const currentRows = rows.map((row) => ({
    ...row,
    item: row.item.archivedAt
      ? row.item
      : (inventory.data?.find((item) => item.id === row.item.id) ?? row.item),
  }));
  const archived = currentRows.some((row) => row.item?.archivedAt);
  const patchRow = (key: string, patch: Partial<Row>) =>
    setRows((old) =>
      old.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  function handleError(error: unknown) {
    const code = error instanceof ApiError ? (error.code ?? '') : '';
    if (code === 'RECIPE_NOT_FOUND') {
      setMissing(true);
      return;
    }
    const field = code.startsWith('RECIPE_NAME_')
      ? 'name'
      : code === 'RECIPE_SERVINGS_INVALID'
        ? 'servings'
        : code.startsWith('RECIPE_INGREDIENT')
          ? 'ingredients'
          : 'general';
    const nextErrors: Record<string, string> = { [field]: recipeError(error) };
    if (code.startsWith('RECIPE_INGREDIENT_QUANTITY_')) {
      currentRows
        .filter((row) => row.item?.trackingMode === 'QUANTITY')
        .forEach((row) => {
          nextErrors[row.key] = recipeError(error);
        });
    }
    setErrors(nextErrors);
    if (field === 'general')
      notify({ kind: 'error', message: recipeError(error) });
    requestAnimationFrame(() =>
      form.current
        ?.querySelector<HTMLElement>(`[data-error-field="${field}"]`)
        ?.focus(),
    );
    if (code === 'RECIPE_INGREDIENT_ITEM_ARCHIVED') {
      // Detail includes archived metadata; never replace the user's draft with it.
      if (recipe)
        void recipesApi
          .detail(householdId, recipe.id)
          .then((latest) => {
            setRows((old) =>
              old.map((row) => ({
                ...row,
                item:
                  latest.ingredients.find((v) => v.itemId === row.item?.id)
                    ?.item ?? row.item,
              })),
            );
          })
          .catch(() => undefined);
      void inventory.refetch();
    }
  }
  async function finished(message: string) {
    await client.invalidateQueries({ queryKey: keys.meals(householdId) });
    await client.invalidateQueries({ queryKey: keys.recipes(householdId) });
    notify({ kind: 'success', message });
    void navigate(listPath);
  }
  const save = useMutation({
    mutationFn: () => {
      const input = {
        name,
        servings: Number(servings),
        ingredients: currentRows.map((row) => ({
          itemId: row.item!.id,
          quantity:
            row.item!.trackingMode === 'QUANTITY'
              ? normalizeQuantity(row.quantity)
              : null,
        })),
      };
      return recipe
        ? recipesApi.update(householdId, recipe.id, input)
        : recipesApi.create(householdId, input);
    },
    onSuccess: () => finished(tr('meals:saved')),
    onError: handleError,
  });
  const archive = useMutation({
    mutationFn: () => recipesApi.archive(householdId, recipe!.id),
    onSuccess: async () => {
      // Leave the editor first so the deleted recipe is not fetched again.
      notify({ kind: 'success', message: tr('meals:archived') });
      await navigate(listPath);
      client.removeQueries({ queryKey: keys.recipe(householdId, recipe!.id) });
      await client.invalidateQueries({ queryKey: keys.meals(householdId) });
      await client.invalidateQueries({ queryKey: keys.recipes(householdId) });
    },
    onError: handleError,
  });
  const busy = save.isPending || archive.isPending;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || archived || pickerOpen) return;
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = tr('meals:nameRequired');
    if (
      !Number.isInteger(Number(servings)) ||
      Number(servings) < 1 ||
      Number(servings) > 50
    )
      next.servings = tr('meals:servingsInvalid');
    if (rows.length < 1 || rows.length > 50)
      next.ingredients = tr('meals:countInvalid');
    currentRows.forEach((row) => {
      if (
        row.item.trackingMode === 'QUANTITY' &&
        (!/^\d+(?:\.\d{1,6})?$/.test(normalizeQuantity(row.quantity)) ||
          Number(normalizeQuantity(row.quantity)) <= 0 ||
          Number(normalizeQuantity(row.quantity)) >= 1e12)
      )
        next[row.key] = tr('meals:quantityInvalid');
    });
    setErrors(next);
    if (Object.keys(next).length)
      requestAnimationFrame(() =>
        form.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
    else save.mutate();
  }
  if (missing)
    return (
      <Card>
        <Notice kind="error">{tr('meals:notFound')}</Notice>
        <Link className="min-h-11 inline-flex items-center" to={listPath}>{tr('meals:backToRecipes')}</Link>
      </Card>
    );
  return (
    <Card className="recipe-editor">
      <Link className="min-h-11 inline-flex items-center" to={listPath}>{tr('meals:backToRecipes')}</Link>
      <h2>{tr(recipe ? 'meals:editRecipe' : 'meals:addRecipe')}</h2>
      <form autoComplete="off" ref={form} onSubmit={submit} noValidate>
        {errors.general && <Notice kind="error">{errors.general}</Notice>}
        <fieldset disabled={busy}>
          <label>
            {tr('meals:recipeName')}
            <input
              name="recipeName"
              data-error-field="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? 'recipe-name-error' : undefined}
            />
          </label>
          {errors.name && (
            <p id="recipe-name-error" role="alert">
              {errors.name}
            </p>
          )}
          <label>
            {tr('meals:servingsLabel')}
            <input
              name="servings"
              data-error-field="servings"
              type="number"
              min="1"
              max="50"
              step="1"
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              aria-invalid={!!errors.servings}
              aria-describedby={
                errors.servings ? 'recipe-servings-error' : undefined
              }
            />
          </label>
          {errors.servings && (
            <p id="recipe-servings-error" role="alert">
              {errors.servings}
            </p>
          )}
          <h3 tabIndex={-1} data-error-field="ingredients">
            {tr('meals:ingredientsLabel')}
          </h3>
          {errors.ingredients && (
            <Notice kind="error">{errors.ingredients}</Notice>
          )}
          {inventory.isPending && <p role="status">{tr('meals:loading')}</p>}
          {inventory.isError && (
            <>
              <Notice kind="error">{tr('meals:inventoryError')}</Notice>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void inventory.refetch()}
              >
                {tr('meals:retry')}
              </Button>
            </>
          )}
          <div className="recipe-ingredients">
            {currentRows.map((row) => (
              <div
                className={`recipe-ingredient${row.item.archivedAt ? ' recipe-ingredient-archived' : ''}`}
                key={row.key}
              >
                <div className="recipe-ingredient-line">
                  <Doodle
                    itemName={row.item.name}
                    inventoryKey={row.item.illustrationKey}
                  />
                  <span
                    className="recipe-ingredient-name"
                    title={row.item.name}
                  >
                    {row.item.name}
                    {row.item.archivedAt && (
                      <small>{tr('meals:archivedLabel')}</small>
                    )}
                  </span>
                  {row.item.trackingMode === 'QUANTITY' ? (
                    <span className="recipe-quantity">
                      <input
                        aria-label={tr('meals:quantityFor', {
                          name: row.item.name,
                        })}
                        name={`quantity-${row.key}`}
                        autoComplete="off"
                        inputMode="decimal"
                        value={row.quantity}
                        onChange={(e) =>
                          patchRow(row.key, { quantity: e.target.value })
                        }
                        aria-invalid={!!errors[row.key]}
                        aria-describedby={
                          errors[row.key] ? `error-${row.key}` : undefined
                        }
                      />
                      <span>{row.item.primaryUnit}</span>
                    </span>
                  ) : (
                    <span className="recipe-needed">{tr('meals:needed')}</span>
                  )}
                  <Button
                    type="button"
                    variant="link"
                    aria-label={tr('meals:removeIngredient', {
                      name: row.item.name,
                    })}
                    onClick={() =>
                      setRows((old) => old.filter((v) => v.key !== row.key))
                    }
                  >
                    ✕
                  </Button>
                </div>
                {errors[row.key] && (
                  <p id={`error-${row.key}`} role="alert">
                    {errors[row.key]}
                  </p>
                )}
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setPickerOpen(true)}
          >
            {tr('meals:addIngredient')}
          </Button>
          {archived && <p role="alert">{tr('meals:removeArchivedHint')}</p>}
          <Button
            className="recipe-save"
            type="submit"
            disabled={
              archived || pickerOpen || inventory.isPending || inventory.isError
            }
          >
            {tr('meals:saveRecipe')}
          </Button>
        </fieldset>
      </form>
      {recipe && (
        <div className="recipe-secondary">
          <div className="recipe-secondary-row">
            <Button
              type="button"
              variant="secondary"
              aria-label={tr('meals:cookThisDish')}
              disabled={
                dirty || busy || pickerOpen || confirmArchive || planUncertain
              }
              aria-describedby={dirty ? 'recipe-save-before-cook' : undefined}
              onClick={() => setPlanning(true)}
            >
              <ControlIcon name="meal" />
              {tr('meals:cookShort')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="recipe-delete"
              aria-label={tr('meals:archiveRecipe')}
              disabled={busy}
              onClick={() => setConfirmArchive(true)}
            >
              <ControlIcon name="trash" />
              {tr('meals:deleteShort')}
            </Button>
          </div>
          {dirty && (
            <p id="recipe-save-before-cook">{tr('meals:saveBeforeCooking')}</p>
          )}
          {confirmArchive && (
            <div
              className="recipe-confirm"
              role="group"
              aria-label={tr('meals:archiveRecipe')}
            >
              <p>{tr('meals:archiveConfirm', { name })}</p>
              <div className="recipe-actions">
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setErrors({});
                    archive.mutate();
                  }}
                >
                  {tr('meals:confirmArchive')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setConfirmArchive(false)}
                >
                  {tr('meals:cancel')}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      {planUncertain && (
        <Notice kind="error">{tr('meals:mealCreateUnknown')}</Notice>
      )}
      {planning && recipe && (
        <MealEditorSheet
          householdId={householdId}
          initialRecipe={recipe}
          onClose={() => setPlanning(false)}
          onUnknownCreate={() => setPlanUncertain(true)}
        />
      )}
      {pickerOpen && (
        <IngredientPickerSheet
          householdId={householdId}
          items={inventory.data ?? []}
          existingIds={rows.map((row) => row.item.id)}
          loading={inventory.isPending}
          failed={inventory.isError}
          onRetry={() => void inventory.refetch()}
          onClose={() => setPickerOpen(false)}
          onAdd={(items) => {
            setRows((old) => [
              ...old,
              ...items
                .filter((item) => !old.some((row) => row.item.id === item.id))
                .slice(0, 50 - old.length)
                .map((item) => ({
                  key: crypto.randomUUID(),
                  item,
                  quantity: '',
                })),
            ]);
            setPickerOpen(false);
          }}
        />
      )}
    </Card>
  );
}
