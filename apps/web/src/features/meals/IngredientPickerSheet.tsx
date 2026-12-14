import { useState } from 'react';
import { tr } from '@/shared/i18n';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Button, Notice } from '@/shared/ui/primitives';
import { Doodle } from '@/shared/ui/Doodle';
import { InlineRecipeItem } from './InlineRecipeItem';
import type { IngredientItem } from './recipeEditorHelpers';

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase()
    .trim();

export function IngredientPickerSheet({
  householdId,
  items,
  existingIds,
  loading,
  failed,
  onRetry,
  onAdd,
  onClose,
}: {
  householdId: string;
  items: IngredientItem[];
  existingIds: string[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onAdd: (items: IngredientItem[]) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [created, setCreated] = useState<IngredientItem[]>([]);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const available = [
    ...items,
    ...created.filter((item) => !items.some((v) => v.id === item.id)),
  ].filter((item) => !item.archivedAt && !existingIds.includes(item.id));
  const chosen = selected.flatMap(
    (id) => available.find((item) => item.id === id) ?? [],
  );
  const full = existingIds.length + chosen.length >= 50;
  return (
    <BottomSheet
      title={tr('meals:pickerTitle')}
      fill
      onClose={onClose}
      footer={
        <Button
          type="button"
          disabled={!chosen.length || busy || loading || failed}
          onClick={() => onAdd(chosen)}
        >
          {tr('meals:addSelected', { value: chosen.length })}
        </Button>
      }
    >
      <label className="bottom-sheet-search">
        {tr('meals:searchItems')}
        <input
          type="search"
          name="ingredientSearch"
          autoComplete="off"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      {loading && <p role="status">{tr('meals:loading')}</p>}
      {failed && (
        <>
          <Notice kind="error">{tr('meals:inventoryError')}</Notice>
          <Button type="button" onClick={onRetry}>
            {tr('meals:retry')}
          </Button>
        </>
      )}
      {full && (
        <p id="ingredient-limit" role="status">
          {tr('meals:ingredientLimit')}
        </p>
      )}
      <div className="recipe-picker-list">
        {available
          .filter((item) => normalize(item.name).includes(normalize(search)))
          .map((item) => (
            <label className="recipe-picker-item" key={item.id}>
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                disabled={
                  busy || creating || (full && !selected.includes(item.id))
                }
                aria-describedby={full ? 'ingredient-limit' : undefined}
                onChange={(e) =>
                  setSelected((old) =>
                    e.target.checked
                      ? [...old, item.id]
                      : old.filter((id) => id !== item.id),
                  )
                }
              />
              <Doodle
                itemName={item.name}
                inventoryKey={item.illustrationKey}
              />
              <span>{item.name}</span>
            </label>
          ))}
        <Button
          type="button"
          variant="secondary"
          disabled={full || busy}
          onClick={() => setCreating(true)}
        >
          {search.trim()
            ? tr('meals:createTypedItem', { name: search.trim() })
            : tr('meals:createPickerItem')}
        </Button>
      </div>
      {creating && (
        <InlineRecipeItem
          householdId={householdId}
          initialName={search.trim()}
          onBusy={setBusy}
          onCancel={() => setCreating(false)}
          onCreated={(item) => {
            setCreated((old) => [...old, item]);
            setSelected((old) => [...old, item.id]);
            setSearch('');
            setCreating(false);
          }}
        />
      )}
    </BottomSheet>
  );
}
