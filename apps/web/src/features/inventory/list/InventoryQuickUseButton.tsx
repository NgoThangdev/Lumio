import type { SyntheticEvent } from 'react';
import { localizedEnum, tr } from '@/shared/i18n';
import { Button } from '@/shared/ui/primitives';
import type { QuickUseAction } from './inventoryQuickUse';

const stop = (event: SyntheticEvent) => event.stopPropagation();

export function InventoryQuickUseButton({
  name,
  action,
  pending,
  disabled,
  onRun,
}: {
  name: string;
  action: QuickUseAction;
  pending: boolean;
  disabled: boolean;
  onRun: () => void;
}) {
  const label = pending
    ? tr('inventory:quickPendingAria', { name })
    : action.kind === 'use'
      ? tr('inventory:quickUseAria', { name })
      : action.kind === 'level'
        ? tr('inventory:quickLowerAria', {
            name,
            level: localizedEnum(action.target),
          })
        : tr('inventory:quickOutAria', { name });
  return (
    <Button
      type="button"
      variant="secondary"
      className="inventory-quick-use"
      data-swipe-ignore
      disabled={disabled}
      aria-busy={pending}
      aria-label={label}
      onPointerDown={stop}
      onPointerUp={stop}
      onTouchStart={stop}
      onTouchEnd={stop}
      onMouseDown={stop}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        onRun();
      }}
    >
      {pending ? (
        tr('inventory:quickPending')
      ) : action.kind === 'use' ? (
        tr('inventory:quickMinusOne')
      ) : action.kind === 'out' ? (
        tr('inventory:quickOut')
      ) : (
        <>
          <span aria-hidden="true">↓ </span>
          {localizedEnum(action.target)}
        </>
      )}
    </Button>
  );
}
