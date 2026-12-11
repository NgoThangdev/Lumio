import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import { useHousehold } from '@/shared/household/HouseholdContext';
import { tr } from '@/shared/i18n';
import { Button, Card, Notice } from '@/shared/ui/primitives';
import { Doodle } from '@/shared/ui/Doodle';
import { useSnackbar } from '@/shared/ui/Snackbar';
import { recipesApi, type RecipeDetail } from './recipesApi';
import { recipeError, type IngredientItem } from './recipeEditorHelpers';
import { InlineRecipeItem } from './InlineRecipeItem';
import './meals.css';

type Row = {
  key: string;
  item: IngredientItem | null;
  quantity: string;
  search: string;
};
const emptyRow = (): Row => ({
  key: crypto.randomUUID(),
  item: null,
  quantity: '',
  search: '',
});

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
        search: '',
      })) ?? [emptyRow()],
  );
  const [creatingRow, setCreatingRow] = useState<string | null>(null);
  const [creatingItem, setCreatingItem] = useState(false);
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
    item: inventory.data?.find((item) => item.id === row.item?.id) ?? row.item,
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
          quantity: row.item!.trackingMode === 'QUANTITY' ? row.quantity : null,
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
      await client.invalidateQueries({ queryKey: keys.recipes(householdId) });
    },
    onError: handleError,
  });
  const busy = save.isPending || archive.isPending || creatingItem;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || archived || creatingRow) return;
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
      if (!row.item) next[row.key] = tr('meals:chooseItem');
      else if (
        row.item.trackingMode === 'QUANTITY' &&
        (!/^\d+(?:\.\d{1,6})?$/.test(row.quantity) ||
          Number(row.quantity) <= 0 ||
          Number(row.quantity) >= 1e12)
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
        <Link to={listPath}>{tr('meals:backToRecipes')}</Link>
      </Card>
    );
  return (
    <Card className="recipe-editor">
      <Link to={listPath}>{tr('meals:backToRecipes')}</Link>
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
          {currentRows.map((row, index) => (
            <fieldset
              className={`recipe-ingredient${row.item?.archivedAt ? ' recipe-ingredient-archived' : ''}`}
              key={row.key}
            >
              <legend>
                {tr('meals:ingredientNumber', { value: index + 1 })}
              </legend>
              {row.item && (
                <div className="recipe-item-heading">
                  <Doodle
                    itemName={row.item.name}
                    inventoryKey={row.item.illustrationKey}
                  />
                  <strong>{row.item.name}</strong>
                </div>
              )}
              {row.item?.archivedAt ? (
                <p role="alert">{tr('meals:archivedItem')}</p>
              ) : (
                <>
                  <label>
                    {tr('meals:searchItems')}
                    <input
                      name={`search-${row.key}`}
                      type="search"
                      value={row.search}
                      onChange={(e) =>
                        patchRow(row.key, { search: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    {tr('meals:inventoryItem')}
                    <select
                      aria-label={tr('meals:inventoryItem')}
                      name={`item-${row.key}`}
                      value={row.item?.id ?? ''}
                      aria-invalid={!!errors[row.key] && !row.item}
                      aria-describedby={
                        errors[row.key] ? `error-${row.key}` : undefined
                      }
                      onChange={(e) =>
                        patchRow(row.key, {
                          item:
                            inventory.data?.find(
                              (v) => v.id === e.target.value,
                            ) ?? null,
                          quantity: '',
                          search: '',
                        })
                      }
                    >
                      <option value="">{tr('meals:chooseItem')}</option>
                      {row.item && (
                        <option value={row.item.id}>{row.item.name}</option>
                      )}
                      {inventory.data
                        ?.filter(
                          (item) =>
                            !item.archivedAt &&
                            !currentRows.some(
                              (other) => other.item?.id === item.id,
                            ) &&
                            item.name
                              .toLocaleLowerCase()
                              .includes(row.search.toLocaleLowerCase()),
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {row.item?.trackingMode === 'QUANTITY' ? (
                    <label>
                      {tr('meals:quantity')}
                      <span className="recipe-quantity">
                        <input
                          aria-label={tr('meals:quantity')}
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
                    </label>
                  ) : row.item ? (
                    <p>{tr('meals:needed')}</p>
                  ) : null}
                  {creatingRow === row.key ? (
                    <InlineRecipeItem
                      householdId={householdId}
                      onBusy={setCreatingItem}
                      onCancel={() => setCreatingRow(null)}
                      onCreated={(item) => {
                        patchRow(row.key, { item, quantity: '', search: '' });
                        setCreatingRow(null);
                      }}
                    />
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!!creatingRow}
                      onClick={() => setCreatingRow(row.key)}
                    >
                      {tr('meals:createItem')}
                    </Button>
                  )}
                </>
              )}
              {errors[row.key] && (
                <p id={`error-${row.key}`} role="alert">
                  {errors[row.key]}
                </p>
              )}
              <Button
                type="button"
                variant="link"
                onClick={() => {
                  setRows((old) => old.filter((v) => v.key !== row.key));
                  if (creatingRow === row.key) setCreatingRow(null);
                }}
              >
                {tr('meals:removeIngredient')}
              </Button>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={rows.length >= 50}
            onClick={() => setRows((old) => [...old, emptyRow()])}
          >
            {tr('meals:addIngredient')}
          </Button>
          {archived && <p role="alert">{tr('meals:removeArchivedHint')}</p>}
          <div className="recipe-actions">
            <Button
              type="submit"
              disabled={
                archived ||
                !!creatingRow ||
                inventory.isPending ||
                inventory.isError
              }
            >
              {tr('meals:saveRecipe')}
            </Button>
            {recipe && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmArchive(true)}
              >
                {tr('meals:archiveRecipe')}
              </Button>
            )}
          </div>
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
                  onClick={() => setConfirmArchive(false)}
                >
                  {tr('meals:cancel')}
                </Button>
              </div>
            </div>
          )}
        </fieldset>
      </form>
    </Card>
  );
}
