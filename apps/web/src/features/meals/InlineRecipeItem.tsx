import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type { CatalogOption, User } from '@/shared/api/types';
import { tr } from '@/shared/i18n';
import { Button, Notice } from '@/shared/ui/primitives';
import { recipeError, type IngredientItem } from './recipeEditorHelpers';

export function InlineRecipeItem({
  householdId,
  initialName,
  onCreated,
  onCancel,
  onBusy,
}: {
  householdId: string;
  initialName: string;
  onCreated: (item: IngredientItem) => void;
  onCancel: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const client = useQueryClient();
  const user = client.getQueryData<User>(keys.session);
  const storageKey = `lumio:recipe-catalog:${user?.id ?? 'session'}:${householdId}`;
  const [recent] = useState<{ categoryId?: string; locationId?: string }>(
    () => {
      try {
        return JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {};
      } catch {
        return {};
      }
    },
  );
  const [name, setName] = useState(initialName);
  const [unit, setUnit] = useState('');
  const [category, setCategory] = useState(recent.categoryId ?? '');
  const [location, setLocation] = useState(recent.locationId ?? '');
  const base = `/households/${householdId}`;
  const categories = useQuery({
    queryKey: keys.catalog(householdId, 'categories'),
    queryFn: () => api<CatalogOption[]>(`${base}/categories`),
  });
  const locations = useQuery({
    queryKey: keys.catalog(householdId, 'locations'),
    queryFn: () => api<CatalogOption[]>(`${base}/locations`),
  });
  const categoryId =
    categories.data?.find((v) => v.id === category)?.id ??
    categories.data?.[0]?.id ??
    '';
  const locationId =
    locations.data?.find((v) => v.id === location)?.id ??
    locations.data?.[0]?.id ??
    '';
  const create = useMutation({
    mutationFn: () =>
      api<IngredientItem>(`${base}/items`, 'POST', {
        name,
        primaryUnit: unit,
        categoryId,
        locationId,
        trackingMode: 'QUANTITY',
        initialStock: { quantity: '0' },
      }),
    onMutate: () => onBusy(true),
    onSuccess: async (item) => {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ categoryId, locationId }),
        );
      } catch {
        /* Storage is optional. */
      }
      await client.invalidateQueries({
        queryKey: keys.items(householdId),
        refetchType: 'all',
      });
      onCreated(item);
    },
    onSettled: () => onBusy(false),
  });
  const unavailable = categories.isError || locations.isError;
  return (
    <div className="recipe-inline-item">
      <h4>{tr('meals:createItem')}</h4>
      <p className="muted">{tr('meals:zeroStockHint')}</p>
      <fieldset disabled={create.isPending}>
        <label>
          {tr('meals:itemName')}
          <input
            name="newItemName"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </label>
        <label>
          {tr('meals:unit')}
          <input
            name="newItemUnit"
            autoComplete="off"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          />
        </label>
        <label>
          {tr('meals:category')}
          <select
            aria-label={tr('meals:category')}
            name="newItemCategory"
            value={categoryId}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.data?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr('meals:location')}
          <select
            aria-label={tr('meals:location')}
            name="newItemLocation"
            value={locationId}
            onChange={(e) => setLocation(e.target.value)}
          >
            {locations.data?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        {categories.isPending || locations.isPending ? (
          <p role="status">{tr('meals:loading')}</p>
        ) : null}
        {unavailable ? (
          <>
            <Notice kind="error">{tr('meals:catalogError')}</Notice>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                void categories.refetch();
                void locations.refetch();
              }}
            >
              {tr('meals:retry')}
            </Button>
          </>
        ) : !categoryId || !locationId ? (
          <p>{tr('meals:catalogRequired')}</p>
        ) : null}
        {create.isError && (
          <Notice kind="error">{recipeError(create.error)}</Notice>
        )}
        <div className="recipe-actions">
          <Button
            type="button"
            disabled={
              !name.trim() ||
              !unit.trim() ||
              !categoryId ||
              !locationId ||
              unavailable
            }
            onClick={() => create.mutate()}
          >
            {tr('meals:createAndSelect')}
          </Button>
          <Button type="button" variant="secondary" onClick={onCancel}>
            {tr('meals:cancel')}
          </Button>
        </div>
      </fieldset>
    </div>
  );
}
