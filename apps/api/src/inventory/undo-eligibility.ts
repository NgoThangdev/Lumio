export const UNDO_WINDOW_MS = 2 * 60 * 1000;

export function undoEligibility(
  createdAt: Date,
  eligible: boolean,
  reason = 'UNDO_UNSUPPORTED',
) {
  return eligible
    ? {
        eligible: true as const,
        expiresAt: new Date(createdAt.getTime() + UNDO_WINDOW_MS),
      }
    : {
        eligible: false as const,
        expiresAt: null,
        reason,
      };
}

export const itemBlocksCookUndo = (item: { openedTrackingEnabled: boolean }) =>
  item.openedTrackingEnabled;

export type CookUndoAction = {
  kind: 'INVENTORY' | 'STATE';
  type: string;
  postStockRevision: number | null;
  item: {
    stockRevision: number;
    trackingMode: string;
    openedTrackingEnabled: boolean;
    archivedAt: Date | null;
  };
};

export function cookUndoEligibility({
  cook,
  actorId,
  now,
  mealBlocked,
  actions,
}: {
  cook: { createdAt: Date; userId: string; undoneAt: Date | null };
  actorId: string;
  now: Date;
  mealBlocked: boolean;
  actions: CookUndoAction[];
}) {
  if (cook.undoneAt) return { eligible: false, expiresAt: null, reason: null };
  const expiresAt = new Date(cook.createdAt.getTime() + UNDO_WINDOW_MS);
  const reason =
    cook.userId !== actorId
      ? 'UNDO_ACTOR_REQUIRED'
      : now > expiresAt
        ? 'UNDO_WINDOW_EXPIRED'
        : mealBlocked
          ? 'MEAL_NOT_EDITABLE'
          : actions.some(({ item }) => item.archivedAt)
            ? 'ITEM_ARCHIVED'
            : actions.some(
                  ({ kind, type, item, postStockRevision }) =>
                    itemBlocksCookUndo(item) ||
                    postStockRevision === null ||
                    !(kind === 'INVENTORY'
                      ? type === 'USE' && item.trackingMode === 'QUANTITY'
                      : (type === 'UPDATE_LEVEL' &&
                          item.trackingMode === 'FIVE_LEVEL') ||
                        (type === 'SET_PRESENCE' &&
                          item.trackingMode === 'PRESENCE_BACKUP')),
                )
              ? 'UNDO_UNSUPPORTED'
              : actions.some(
                    ({ postStockRevision, item }) =>
                      postStockRevision !== item.stockRevision,
                  )
                ? 'UNDO_STOCK_CHANGED'
                : null;
  return { eligible: reason === null, expiresAt, reason };
}
