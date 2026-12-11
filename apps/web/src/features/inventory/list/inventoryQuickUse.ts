import { STOCK_LEVELS } from '@/shared/api/types';
import type { InventoryGroupEntry, Item, StockLevel } from '@/shared/api/types';

export type QuickUseAction =
  { kind: 'use' } | { kind: 'level'; target: StockLevel } | { kind: 'out' };

export function quickUseActionFor(
  item: Item,
  displayedQuantity: string | null,
  stock?: InventoryGroupEntry,
): QuickUseAction | null {
  if (item.trackingMode === 'QUANTITY') {
    return item.openedTrackingEnabled === false &&
      displayedQuantity !== null &&
      Number(displayedQuantity) > 0
      ? { kind: 'use' }
      : null;
  }
  if (item.trackingMode === 'FIVE_LEVEL') {
    const level = stock ? stock.currentLevel : item.currentLevel;
    if (!level || level === 'EMPTY') return null;
    const target = STOCK_LEVELS[STOCK_LEVELS.indexOf(level) + 1];
    return target ? { kind: 'level', target } : null;
  }
  return (stock ? stock.isPresent : item.isPresent) === true
    ? { kind: 'out' }
    : null;
}
