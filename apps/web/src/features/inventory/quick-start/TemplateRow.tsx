import type { CatalogOption } from '@/shared/api/types';
import { localizedEnum, tr } from '@/shared/i18n';
import { ItemVisual } from '@/shared/ui/primitives';
import { CatalogPick } from './CatalogPick';
import { QuickStockEditor } from './QuickStockEditor';
import type { ItemTemplate, Selection } from './quickStartApi';
export function TemplateRow({
  template,
  selection,
  categories,
  locations,
  atLimit,
  onToggle,
  onChange,
}: {
  template: ItemTemplate;
  selection?: Selection;
  categories: CatalogOption[];
  locations: CatalogOption[];
  atLimit: boolean;
  onToggle: () => void;
  onChange: (value: Selection) => void;
}) {
  return (
    <div
      className="quick-start-row"
      data-testid="quick-start-template"
      data-tracking-mode={template.trackingMode}
    >
      <label className="quick-start-label">
        <input
          type="checkbox"
          checked={!!selection}
          disabled={!selection && atLimit}
          onChange={onToggle}
        />
        <ItemVisual name={template.name} />
        <span>
          <strong data-testid="template-name">{template.name}</strong>
          <small className="muted">
            {localizedEnum(template.trackingMode)} · {template.primaryUnit}
          </small>
        </span>
      </label>
      {selection && (
        <div className="quick-start-editor">
          {(!categories.some((option) => option.id === template.categoryId) ||
            !categories.some(
              (option) => option.id === selection.categoryId,
            )) && (
            <CatalogPick
              label={tr('common:category')}
              value={selection.categoryId}
              options={categories}
              onChange={(categoryId) => onChange({ ...selection, categoryId })}
            />
          )}
          {(!locations.some((option) => option.id === template.locationId) ||
            !locations.some(
              (option) => option.id === selection.locationId,
            )) && (
            <CatalogPick
              label={tr('common:location')}
              value={selection.locationId}
              options={locations}
              onChange={(locationId) => onChange({ ...selection, locationId })}
            />
          )}
          <QuickStockEditor
            template={template}
            stock={selection.initialStock}
            onChange={(initialStock) =>
              onChange({ ...selection, initialStock })
            }
          />
        </div>
      )}
    </div>
  );
}
