import { localizedEnum, tr } from '@/shared/i18n';
import { Button } from '@/shared/ui/primitives';
import type { useInventoryQuickUse } from './useInventoryQuickUse';

export function InventoryQuickUseStatus({
  quickUse,
}: {
  quickUse: ReturnType<typeof useInventoryQuickUse>;
}) {
  const { last, message, undoHidden, undoPending, disabled, undo } = quickUse;
  const hasContent = Boolean(last || message);
  return (
    <div
      role="status"
      className={`inventory-quick-status${hasContent ? ` message ${message ? 'error' : 'success'}` : ''}`}
    >
      {last && (
        <div>
          {last.action.kind === 'use'
            ? tr('inventory:quickUsedQuantity', { name: last.itemName })
            : last.action.kind === 'level'
              ? tr('inventory:quickLowered', {
                  name: last.itemName,
                  level: localizedEnum(last.action.target),
                })
              : tr('inventory:quickMarkedOut', { name: last.itemName })}
          {last.action.kind === 'use' && (
            <small>
              {tr(
                last.grouped
                  ? 'inventory:quickNoteFefoOtherLocation'
                  : 'inventory:quickNoteFefo',
              )}
            </small>
          )}
        </div>
      )}
      {message && <p>{message}</p>}
      {last?.undoEligibility?.eligible && !undoHidden && (
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={() => void undo()}
        >
          {undoPending ? tr('inventory:quickUndoPending') : tr('common:undo')}
        </Button>
      )}
    </div>
  );
}
