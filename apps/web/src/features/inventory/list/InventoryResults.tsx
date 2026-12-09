import { EmptyHouseholdActions } from '../EmptyHouseholdActions';
import { Link } from 'react-router';
import type {
  CatalogOption,
  InventoryGroupEntry,
  InventoryRead,
  Item,
} from '@/shared/api/types';
import { ItemVisual, Notice, StockBadge } from '@/shared/ui/primitives';
import { Doodle } from '@/shared/ui/Doodle';
import { ControlIcon } from '@/shared/ui/ControlIcon';
import { formatNumber, localizedEnum, tr } from '@/shared/i18n';
import { localizedError } from '@/shared/i18n';
import { InventoryQuickUseButton } from './InventoryQuickUseButton';
import { quickUseActionFor, type QuickUseAction } from './inventoryQuickUse';
import { InventoryLifecycleSwipe } from './InventoryLifecycleSwipe';
import type { InventoryIntent } from './inventoryIntent';
import './inventoryQuickUse.css';

type QuickUseControls = {
  pendingItemId: string | null;
  disabled: boolean;
  onRun: (item: Item, action: QuickUseAction) => void;
};

function locationLabel(item: Item, locations?: CatalogOption[]) {
  if (item.trackingMode === 'QUANTITY') {
    const names = [
      ...new Set(
        item.batches
          .map(
            (batch) =>
              locations?.find((location) => location.id === batch.locationId)
                ?.name,
          )
          .filter(Boolean),
      ),
    ];
    return names.length
      ? names.join(', ')
      : item.batches.some((batch) => batch.locationId)
        ? tr('inventory:seeBatchLocations')
        : tr('common:locationSet');
  }
  if (item.currentLocation?.name)
    return `${tr('common:current')} ${item.currentLocation.name}`;
  if (item.backupLocation?.name)
    return `${tr('common:backups')} ${item.backupLocation.name}`;
  return tr('common:locationSet');
}

function InventoryItemRow({
  item,
  assessment,
  base,
  intent,
  place,
  stock,
  locations,
  householdId,
  isAdmin,
  onSaved,
  quickUse,
}: {
  quickUse: QuickUseControls;
  item: Item;
  assessment: InventoryRead['items'][number]['assessment'];
  base: string;
  intent: InventoryIntent | null;
  place?: string;
  stock?: InventoryGroupEntry;
  locations?: CatalogOption[];
  householdId: string;
  isAdmin: boolean;
  onSaved: (message: string, kind: 'success' | 'error') => void;
}) {
  const action = quickUseActionFor(
    item,
    stock ? stock.quantity : assessment.eligibleStock,
    stock,
  );
  const amount =
    item.trackingMode === 'QUANTITY'
      ? `${formatNumber(stock ? (stock.quantity ?? '—') : (assessment.eligibleStock ?? '—'))} ${item.primaryUnit}`
      : item.trackingMode === 'FIVE_LEVEL'
        ? `${stock ? (stock.currentLevel ? localizedEnum(stock.currentLevel) : tr('inventory:currentItemHere')) : item.currentLevel ? localizedEnum(item.currentLevel) : '—'} · ${formatNumber(stock?.backupCount ?? item.backupCount)} ${tr('common:backups2')}`
        : `${stock ? (stock.isPresent === null ? tr('inventory:currentItemHere') : tr(stock.isPresent ? 'common:present' : 'common:absent')) : tr(item.isPresent ? 'common:present' : 'common:absent')} · ${formatNumber(stock?.backupCount ?? item.backupCount)} ${tr('common:backups2')}`;

  return (
    <InventoryLifecycleSwipe
      householdId={householdId}
      item={item}
      action="archive"
      isAdmin={isAdmin}
      onSaved={onSaved}
    >
      <Link
        className={`row inventory-row${isAdmin ? ' has-swipe-actions' : ''}${action ? ' has-quick-use' : ''}`}
        draggable={false}
        to={`${base}/inventory/${item.id}${intent ? `?action=${intent}` : ''}`}
      >
        <ItemVisual name={item.name} />
        <span className="item-identity">
          <strong>{item.name}</strong>
          <small className="inventory-amount">{amount}</small>
          {(place ?? (stock ? '' : locationLabel(item, locations))) && (
            <small className="location-note">
              {place ?? locationLabel(item, locations)}
            </small>
          )}
        </span>
        <span className="item-status">
          <StockBadge status={stock?.lowStockRisk ?? assessment.lowStockRisk} />
          {(stock?.expiryRisk ?? assessment.expiryRisk) === 'USE_SOON' && (
            <StockBadge status="USE_SOON" />
          )}
        </span>
        {!isAdmin && !action && (
          <span className="row-arrow" aria-hidden="true">
            ›
          </span>
        )}
        {action && (
          <InventoryQuickUseButton
            name={item.name}
            action={action}
            pending={quickUse.pendingItemId === item.id}
            disabled={quickUse.disabled}
            onRun={() => quickUse.onRun(item, action)}
          />
        )}
      </Link>
    </InventoryLifecycleSwipe>
  );
}

export function InventoryResults({
  inventory,
  isPending,
  error,
  groupBy,
  base,
  intent,
  locations,
  hasFilters,
  hasActiveItems,
  householdId,
  isAdmin,
  onLifecycleSaved,
  quickUse,
}: {
  quickUse: QuickUseControls;
  inventory?: InventoryRead;
  isPending: boolean;
  error: Error | null;
  groupBy: string;
  base: string;
  intent: InventoryIntent | null;
  locations?: CatalogOption[];
  hasFilters: boolean;
  hasActiveItems?: boolean;
  householdId: string;
  isAdmin: boolean;
  onLifecycleSaved: (message: string, kind: 'success' | 'error') => void;
}) {
  if (isPending)
    return (
      <p className="muted" role="status">
        {tr('common:loadingInventory')}
      </p>
    );
  if (error) return <Notice kind="error">{localizedError(error)}</Notice>;
  if (!inventory) return null;
  if (inventory.items.length === 0 && !hasFilters && hasActiveItems === false)
    return <EmptyHouseholdActions base={base} />;
  if (inventory.items.length === 0)
    return (
      <div className="empty">
        <ItemVisual name="Inventory" large />
        <h3>
          {hasFilters ? tr('inventory:matchingItems') : tr('common:itemsYet')}
        </h3>
        <p>
          {hasFilters
            ? tr('inventory:tryDifferentSearch')
            : tr('inventory:addItemStarting')}
        </p>
      </div>
    );
  if (groupBy === 'none')
    return (
      <div className="inventory-ungrouped">
        {inventory.items.map(({ item, assessment }) => (
          <InventoryItemRow
            key={item.id}
            item={item}
            assessment={assessment}
            base={base}
            intent={intent}
            locations={locations}
            householdId={householdId}
            isAdmin={isAdmin}
            onSaved={onLifecycleSaved}
            quickUse={quickUse}
          />
        ))}
      </div>
    );

  return (
    <>
      {inventory.groups?.map((group) => (
        <details className="inventory-group" key={group.id ?? 'unlocated'} open>
          <summary className="inventory-group-heading">
            <Doodle kind="inventory" />
            <span className="inventory-group-title">{group.name}</span>
            <span className="inventory-group-count">
              {group.entries.length}{' '}
              {tr(group.entries.length === 1 ? 'common:item' : 'common:items')}
            </span>
            <span className="inventory-group-chevron" aria-hidden="true">
              <ControlIcon
                name="arrowdown"
                className="inventory-chevron-closed"
              />
              <ControlIcon name="arrowup" className="inventory-chevron-open" />
            </span>
          </summary>
          {group.entries.map((entry) => {
            const match = inventory.items.find(
              ({ item }) => item.id === entry.itemId,
            );
            return (
              match && (
                <InventoryItemRow
                  key={entry.itemId}
                  item={match.item}
                  assessment={match.assessment}
                  base={base}
                  intent={intent}
                  place={
                    groupBy === 'location'
                      ? undefined
                      : locationLabel(match.item, locations)
                  }
                  stock={groupBy === 'location' ? entry : undefined}
                  locations={locations}
                  householdId={householdId}
                  isAdmin={isAdmin}
                  onSaved={onLifecycleSaved}
                  quickUse={quickUse}
                />
              )
            );
          })}
        </details>
      ))}
    </>
  );
}
