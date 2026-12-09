import { STOCK_LEVELS } from '@/shared/api/types';
import { localizedEnum, tr } from '@/shared/i18n';
import { Button } from '@/shared/ui/primitives';
import type { InitialStock, ItemTemplate } from './quickStartApi';
export function validStock(stock: InitialStock, mode: ItemTemplate['trackingMode']) {
  if (mode === 'QUANTITY')
    return (
      stock.quantity !== undefined &&
      stock.quantity.trim() !== '' &&
      Number.isFinite(Number(stock.quantity)) &&
      Number(stock.quantity) >= 0
    );
  if (mode === 'FIVE_LEVEL')
    return stock.level !== undefined && STOCK_LEVELS.includes(stock.level);
  return (
    typeof stock.present === 'boolean' &&
    Number.isInteger(stock.backupCount) &&
    stock.backupCount! >= 0
  );
}
export function QuickStockEditor({
  template,
  stock,
  onChange,
}: {
  template: ItemTemplate;
  stock: InitialStock;
  onChange: (stock: InitialStock) => void;
}) {
  if (template.trackingMode === 'QUANTITY')
    return (
      <label>
        {tr('inventory:startingQuantity')} ({template.primaryUnit})
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          required
          value={stock.quantity ?? ''}
          onChange={(event) =>
            onChange({ ...stock, quantity: event.target.value })
          }
        />
      </label>
    );
  return (
    <>
      <div
        role="group"
        aria-label={tr(
          template.trackingMode === 'FIVE_LEVEL'
            ? 'common:currentLevel'
            : 'common:currentItem',
        )}
        className="quick-start-toggles"
      >
        {template.trackingMode === 'FIVE_LEVEL'
          ? STOCK_LEVELS.map((level) => (
              <Button
                type="button"
                variant="secondary"
                key={level}
                aria-pressed={stock.level === level}
                onClick={() => onChange({ ...stock, level })}
              >
                {localizedEnum(level)}
              </Button>
            ))
          : [true, false].map((present) => (
              <Button
                type="button"
                variant="secondary"
                key={String(present)}
                aria-pressed={stock.present === present}
                onClick={() => onChange({ ...stock, present })}
              >
                {tr(present ? 'common:present' : 'common:absent')}
              </Button>
            ))}
      </div>
      {template.trackingMode === 'PRESENCE_BACKUP' && (
        <label>
          {tr('common:backupCount')}
          <input
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            value={
              Number.isNaN(stock.backupCount) ? '' : (stock.backupCount ?? '')
            }
            onChange={(event) =>
              onChange({
                ...stock,
                backupCount:
                  event.target.value === '' ? NaN : Number(event.target.value),
              })
            }
          />
        </label>
      )}
    </>
  );
}
