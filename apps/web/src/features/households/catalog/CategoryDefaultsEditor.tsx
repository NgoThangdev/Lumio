import { useState, type FormEvent } from 'react';
import type { CategoryOption, TrackingMode } from '@/shared/api/types';
import { localizedEnum, tr } from '@/shared/i18n';
import { Button } from '@/shared/ui/primitives';
import {
  InventoryDefaultNumberFields,
  type InventoryDefaultNumbers,
} from '../../settings/InventoryDefaultNumberFields';

export type DefaultChange =
  | { defaultTrackingMode: TrackingMode | null }
  | { defaultPrimaryUnit: string | null }
  | InventoryDefaultNumbers;

export function DefaultRow({
  category,
  canEdit,
  busy,
  onSave,
}: {
  category: CategoryOption;
  canEdit: boolean;
  busy: boolean;
  onSave: (change: DefaultChange) => void;
}) {
  const [unit, setUnit] = useState(category.defaultPrimaryUnit ?? '');

  function saveUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unit.trim() && unit.trim() !== category.defaultPrimaryUnit) {
      onSave({ defaultPrimaryUnit: unit.trim() });
    }
  }

  return (
    <div className="category-section-row field-stack">
      {canEdit ? (
        <>
          <label>
            {tr('settings:defaultTrackingMode')}
            <select
              value={category.defaultTrackingMode ?? ''}
              disabled={busy}
              onChange={(event) =>
                onSave({
                  defaultTrackingMode: (event.target.value ||
                    null) as TrackingMode | null,
                })
              }
            >
              <option value="">{tr('settings:noModeDefault')}</option>
              <option value="QUANTITY">{localizedEnum('QUANTITY')}</option>
              <option value="FIVE_LEVEL">{localizedEnum('FIVE_LEVEL')}</option>
              <option value="PRESENCE_BACKUP">
                {localizedEnum('PRESENCE_BACKUP')}
              </option>
            </select>
          </label>
          <form className="field-stack" onSubmit={saveUnit}>
            <label>
              {tr('settings:defaultPrimaryUnit')}
              <input
                value={unit}
                maxLength={40}
                disabled={busy}
                onChange={(event) => setUnit(event.target.value)}
                placeholder={tr('settings:noUnitDefault')}
              />
            </label>
            <div className="form-actions">
              <Button
                type="submit"
                variant="secondary"
                disabled={
                  busy ||
                  !unit.trim() ||
                  unit.trim() === category.defaultPrimaryUnit
                }
              >
                {tr('settings:saveUnitDefault')}
              </Button>
              {category.defaultPrimaryUnit !== null && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => onSave({ defaultPrimaryUnit: null })}
                >
                  {tr('settings:clearUnitDefault')}
                </Button>
              )}
            </div>
          </form>
          <InventoryDefaultNumberFields
            key={`${category.id}-${category.defaultLowStockThreshold}-${category.defaultBuyThreshold}-${category.defaultTargetStock}-${category.defaultSafetyBuffer}-${category.defaultExpiryReminderDays}`}
            values={category}
            canEdit={canEdit}
            busy={busy}
            household={false}
            onSave={onSave}
          />
        </>
      ) : (
        <>
          <p className="muted">
            {tr('settings:defaultTrackingMode')}:{' '}
            {category.defaultTrackingMode
              ? localizedEnum(category.defaultTrackingMode)
              : tr('settings:noneSet')}
            <br />
            {tr('settings:defaultPrimaryUnit')}:{' '}
            {category.defaultPrimaryUnit ?? tr('settings:noneSet')}
          </p>
          <InventoryDefaultNumberFields
            values={category}
            canEdit={false}
            busy={busy}
            household={false}
            onSave={onSave}
          />
        </>
      )}
    </div>
  );
}
