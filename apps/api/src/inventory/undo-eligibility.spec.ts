import {
  cookUndoEligibility,
  UNDO_WINDOW_MS,
  type CookUndoAction,
} from './undo-eligibility.js';

describe('cookUndoEligibility', () => {
  const now = new Date();
  const cook = { createdAt: now, userId: 'actor', undoneAt: null };
  const action: CookUndoAction = {
    kind: 'INVENTORY',
    type: 'USE',
    postStockRevision: 1,
    item: {
      stockRevision: 1,
      trackingMode: 'QUANTITY',
      openedTrackingEnabled: false,
      archivedAt: null,
    },
  };
  const input = {
    cook,
    actorId: 'actor',
    now,
    mealBlocked: false,
    actions: [action],
  };
  it('supports zero-action cooks and the inclusive deadline', () => {
    expect(
      cookUndoEligibility({
        ...input,
        actions: [],
        now: new Date(+now + UNDO_WINDOW_MS),
      }),
    ).toMatchObject({ eligible: true, reason: null });
  });
  it('returns no deadline or reason after undo', () => {
    expect(
      cookUndoEligibility({ ...input, cook: { ...cook, undoneAt: now } }),
    ).toEqual({ eligible: false, expiresAt: null, reason: null });
  });
  it.each([
    [{ actorId: 'other' }, 'UNDO_ACTOR_REQUIRED'],
    [{ now: new Date(+now + UNDO_WINDOW_MS + 1) }, 'UNDO_WINDOW_EXPIRED'],
    [{ mealBlocked: true }, 'MEAL_NOT_EDITABLE'],
    [
      { actions: [{ ...action, item: { ...action.item, archivedAt: now } }] },
      'ITEM_ARCHIVED',
    ],
    [
      {
        actions: [
          { ...action, item: { ...action.item, openedTrackingEnabled: true } },
        ],
      },
      'UNDO_UNSUPPORTED',
    ],
    [{ actions: [{ ...action, type: 'RESTOCK' }] }, 'UNDO_UNSUPPORTED'],
    [{ actions: [{ ...action, postStockRevision: null }] }, 'UNDO_UNSUPPORTED'],
    [
      { actions: [{ ...action, item: { ...action.item, stockRevision: 2 } }] },
      'UNDO_STOCK_CHANGED',
    ],
  ])('reports the first blocking reason %#', (override, reason) => {
    expect(cookUndoEligibility({ ...input, ...override })).toMatchObject({
      eligible: false,
      reason,
    });
  });
});
