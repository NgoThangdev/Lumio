import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, api, isMutationOutcomeUnknown } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import type {
  Item,
  UndoCandidate,
  UndoEligibility,
  UndoResult,
} from '@/shared/api/types';
import { localizedError, tr } from '@/shared/i18n';
import type { QuickUseAction } from './inventoryQuickUse';

export type QuickUseLast = {
  itemId: string;
  itemName: string;
  action: QuickUseAction;
  grouped: boolean;
  candidate: UndoCandidate;
  undoEligibility?: UndoEligibility;
};

export function useInventoryQuickUse(householdId: string) {
  const queryClient = useQueryClient();
  const busy = useRef(false);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [last, setLast] = useState<QuickUseLast | null>(null);
  const [message, setMessage] = useState('');
  const [undoPending, setUndoPending] = useState(false);
  const [undoHidden, setUndoHidden] = useState(false);

  async function refresh(itemId: string) {
    await Promise.all(
      [
        keys.items(householdId),
        keys.item(householdId, itemId),
        keys.intelligencePrefix(householdId),
        keys.needsAttention(householdId),
        keys.recentActivity(householdId),
        keys.trips(householdId),
        keys.tripDetailsPrefix(householdId),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  }

  async function run(item: Item, action: QuickUseAction, grouped: boolean) {
    if (busy.current) return;
    busy.current = true;
    setPendingItemId(item.id);
    setLast(null);
    setMessage('');
    setUndoHidden(false);
    const path = `/households/${householdId}/items/${item.id}`;
    try {
      let candidate: UndoCandidate;
      let undoEligibility: UndoEligibility | undefined;
      if (action.kind === 'use') {
        const result = await api<{
          id: string;
          undoEligibility?: UndoEligibility;
        }>(`${path}/use`, 'POST', { quantity: '1' });
        candidate = { actionId: result.id, actionKind: 'INVENTORY' };
        undoEligibility = result.undoEligibility;
      } else {
        const result = await api<{
          action: { id: string };
          undoEligibility?: UndoEligibility;
        }>(
          `${path}/state/${action.kind === 'level' ? 'level' : 'presence'}`,
          'POST',
          action.kind === 'level'
            ? { level: action.target }
            : { present: false },
        );
        candidate = { actionId: result.action.id, actionKind: 'STATE' };
        undoEligibility = result.undoEligibility;
      }
      setLast({
        itemId: item.id,
        itemName: item.name,
        action,
        grouped,
        candidate,
        undoEligibility,
      });
      await refresh(item.id);
    } catch (error) {
      if (isMutationOutcomeUnknown(error)) {
        setMessage(tr('inventory:quickOutcomeUnknown'));
        await refresh(item.id);
      } else setMessage(localizedError(error));
    } finally {
      busy.current = false;
      setPendingItemId(null);
    }
  }

  async function undo() {
    if (busy.current || !last?.undoEligibility?.eligible || undoHidden) return;
    busy.current = true;
    setUndoPending(true);
    setMessage('');
    try {
      await api<UndoResult>(
        `/households/${householdId}/items/${last.itemId}/undo`,
        'POST',
        last.candidate,
      );
      setLast(null);
      await refresh(last.itemId);
    } catch (error) {
      if (isMutationOutcomeUnknown(error)) {
        setUndoHidden(true);
        setMessage(tr('inventory:quickOutcomeUnknown'));
        await refresh(last.itemId);
      } else {
        if (error instanceof ApiError && error.status === 409)
          setUndoHidden(true);
        setMessage(localizedError(error));
      }
    } finally {
      busy.current = false;
      setUndoPending(false);
    }
  }

  return {
    pendingItemId,
    last,
    message,
    undoPending,
    undoHidden,
    run,
    undo,
    disabled: pendingItemId !== null || undoPending,
  };
}
