import { Prisma, type TrackingMode } from '../generated/prisma/client.js';
import { InventoryItemLifecycleService } from './inventory-item-lifecycle.service.js';
import { InventoryUndoService } from './inventory-undo.service.js';
import { LocationStockCheckService } from './location-stock-check.service.js';
import { StockCheckService } from '../shopping/stock-check.service.js';

function setup(mode: TrackingMode = 'QUANTITY') {
  const item = {
    id: 'item',
    trackingMode: mode,
    stockRevision: 4,
    archivedAt: null as Date | null,
    currentLevel: mode === 'FIVE_LEVEL' ? 'HALF' : null,
    isPresent: mode === 'PRESENCE_BACKUP' ? true : null,
    backupCount: 2,
    primaryUnit: 'box',
    currentLocationId: 'shelf',
    backupLocationId: 'shelf',
    preferredRestockLocationId: 'shelf',
    batches: [],
    stateActions: [],
    locationStockChecks: [],
    openedTrackingEnabled: false,
  };
  const tx = {
    membership: { findUnique: vi.fn().mockResolvedValue({ role: 'ADMIN' }) },
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'item' }]),
    inventoryItem: {
      findUniqueOrThrow: vi.fn(async () => item),
      findFirst: vi.fn(async () => item),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(item, { ...data, stockRevision: item.stockRevision + 1 });
        return item;
      }),
    },
    stockBatch: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'batch',
          quantity: new Prisma.Decimal('3.5'),
          expiryDate: null,
          locationId: 'shelf',
          openedAt: null,
        },
      ]),
      updateMany: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: 'new-batch' }),
    },
    inventoryAction: { create: vi.fn(), findFirst: vi.fn() },
    inventoryStateAction: { create: vi.fn() },
    inventoryItemChange: { create: vi.fn() },
    shoppingEntry: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    location: { findFirst: vi.fn().mockResolvedValue({ id: 'shelf' }) },
    tripStockCheck: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ decision: 'PENDING', revision: 4 }),
      update: vi.fn(),
    },
    locationStockCheck: { upsert: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(async (run: (client: typeof tx) => unknown) => run(tx)),
  };
  const inventory = { readItem: vi.fn(async () => item) };
  const service = new InventoryItemLifecycleService(
    prisma as never,
    inventory as never,
  );
  const change = (body: Record<string, unknown>) =>
    service.changeTrackingMode('admin', 'home', 'item', {
      expectedStockRevision: item.stockRevision,
      ...body,
    });
  return { item, tx, prisma, inventory, service, change };
}

describe('tracking mode changes', () => {
  it.each([
    [
      'QUANTITY',
      'FIVE_LEVEL',
      { currentLevel: 'QUARTER', backupCount: 3 },
      { currentLevel: 'QUARTER', isPresent: null, backupCount: 3 },
    ],
    [
      'QUANTITY',
      'PRESENCE_BACKUP',
      { isPresent: false, backupCount: 1 },
      { currentLevel: null, isPresent: false, backupCount: 1 },
    ],
    [
      'FIVE_LEVEL',
      'PRESENCE_BACKUP',
      {},
      { currentLevel: null, isPresent: true, backupCount: 2 },
    ],
    [
      'PRESENCE_BACKUP',
      'FIVE_LEVEL',
      { currentLevel: 'FULL' },
      { currentLevel: 'FULL', isPresent: null, backupCount: 2 },
    ],
    [
      'FIVE_LEVEL',
      'QUANTITY',
      {
        quantity: '2.5',
        primaryUnit: 'kg',
        expiryDate: '2027-01-01',
        locationId: 'shelf',
      },
      {
        currentLevel: null,
        isPresent: null,
        backupCount: 0,
        primaryUnit: 'kg',
      },
    ],
    [
      'PRESENCE_BACKUP',
      'QUANTITY',
      { quantity: '2' },
      { currentLevel: null, isPresent: null, backupCount: 0 },
    ],
  ] as const)(
    '%s -> %s records state and increments the revision',
    async (from, targetMode, fields, expected) => {
      const { item, tx, change, prisma, inventory } = setup(from);
      await change({ targetMode, ...fields });
      expect(item).toMatchObject({
        ...expected,
        trackingMode: targetMode,
        stockRevision: 5,
      });
      expect(tx.inventoryItemChange.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          kind: 'MODE_CHANGE',
          actorId: 'admin',
          before: expect.objectContaining({
            trackingMode: from,
            primaryUnit: 'box',
          }),
          after: expect.objectContaining({
            trackingMode: targetMode,
            ...expected,
          }),
        }),
      });
      expect(tx.inventoryAction.create).not.toHaveBeenCalled();
      expect(tx.inventoryStateAction.create).not.toHaveBeenCalled();
      expect(prisma.$transaction).toHaveBeenCalledOnce();
      expect(inventory.readItem).toHaveBeenCalledWith(
        { actorId: 'admin', householdId: 'home', itemId: 'item' },
        tx,
      );
      if (from === 'QUANTITY') {
        expect(tx.stockBatch.updateMany).toHaveBeenCalledWith({
          where: { itemId: 'item', quantity: { not: 0 } },
          data: { quantity: 0 },
        });
        expect(tx.inventoryItemChange.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            before: expect.objectContaining({
              batches: [
                {
                  id: 'batch',
                  quantity: '3.5',
                  expiryDate: null,
                  locationId: 'shelf',
                  openedAt: null,
                },
              ],
            }),
          }),
        });
      } else expect(tx.stockBatch.updateMany).not.toHaveBeenCalled();
      if (targetMode === 'QUANTITY') {
        expect(tx.stockBatch.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            quantity: fields.quantity,
            itemId: 'item',
          }),
        });
        expect(tx.inventoryItemChange.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            after: expect.objectContaining({ batchId: 'new-batch' }),
          }),
        });
      } else expect(tx.stockBatch.create).not.toHaveBeenCalled();
    },
  );

  it('maps EMPTY to absent, and allows an empty quantity without creating a batch', async () => {
    const { item, change, tx } = setup('FIVE_LEVEL');
    item.currentLevel = 'EMPTY';
    await change({ targetMode: 'PRESENCE_BACKUP' });
    expect(item.isPresent).toBe(false);
    await change({ targetMode: 'QUANTITY', quantity: '0' });
    expect(tx.stockBatch.create).not.toHaveBeenCalled();
  });

  it.each([
    [
      {
        targetMode: 'FIVE_LEVEL',
        currentLevel: 'FULL',
        backupCount: 0,
        expectedStockRevision: 3,
      },
      'STOCK_CHANGED',
    ],
    [{ targetMode: 'QUANTITY' }, 'This action would not change stock state.'],
    [
      { targetMode: 'FIVE_LEVEL', currentLevel: 'FULL' },
      'INVALID_TRACKING_MODE_CHANGE',
    ],
    [
      { targetMode: 'FIVE_LEVEL', currentLevel: 'FULL', backupCount: -1 },
      'INVALID_TRACKING_MODE_CHANGE',
    ],
    [
      {
        targetMode: 'FIVE_LEVEL',
        currentLevel: 'FULL',
        backupCount: 0,
        quantity: '1',
      },
      'INVALID_TRACKING_MODE_CHANGE',
    ],
    [{ targetMode: 'OTHER' }, 'INVALID_TRACKING_MODE_CHANGE'],
    [
      { targetMode: 'FIVE_LEVEL', expectedStockRevision: undefined },
      'INVALID_TRACKING_MODE_CHANGE',
    ],
    [
      { targetMode: 'FIVE_LEVEL', unknown: true },
      'INVALID_TRACKING_MODE_CHANGE',
    ],
  ])('rejects invalid or conflicting requests %j', async (body, message) => {
    const { change, tx } = setup();
    await expect(change(body)).rejects.toThrow(message);
    expect(tx.inventoryItem.update).not.toHaveBeenCalled();
    expect(tx.stockBatch.updateMany).not.toHaveBeenCalled();
    expect(tx.inventoryItemChange.create).not.toHaveBeenCalled();
  });

  it.each([
    { quantity: '0', expiryDate: '2027-01-01' },
    { quantity: '1', expiryDate: '2027-02-30' },
    { quantity: '1', primaryUnit: ' ' },
    { quantity: '1', locationId: null },
    { quantity: '1.1234567' },
    { quantity: '-1' },
    { quantity: 1 },
    { quantity: '1', currentLevel: 'FULL' },
  ])(
    'rejects invalid quantity initialization %j without mutation',
    async (fields) => {
      const { change, tx } = setup('FIVE_LEVEL');
      await expect(
        change({ targetMode: 'QUANTITY', ...fields }),
      ).rejects.toMatchObject({ status: 400 });
      expect(tx.stockBatch.create).not.toHaveBeenCalled();
      expect(tx.inventoryItem.update).not.toHaveBeenCalled();
    },
  );

  it('requires presence when leaving quantity and rejects state-to-state backup overrides', async () => {
    const quantity = setup();
    await expect(
      quantity.change({ targetMode: 'PRESENCE_BACKUP', backupCount: 0 }),
    ).rejects.toThrow('INVALID_TRACKING_MODE_CHANGE');
    const presence = setup('PRESENCE_BACKUP');
    await expect(
      presence.change({
        targetMode: 'FIVE_LEVEL',
        currentLevel: 'FULL',
        backupCount: 1,
      }),
    ).rejects.toThrow('INVALID_TRACKING_MODE_CHANGE');
  });

  it('rejects Members before validation, archived items, missing items and foreign locations', async () => {
    const { tx, change, item } = setup('FIVE_LEVEL');
    tx.membership.findUnique.mockResolvedValue({ role: 'MEMBER' });
    await expect(change({})).rejects.toThrow('HOUSEHOLD_ADMIN_REQUIRED');
    tx.membership.findUnique.mockResolvedValue({ role: 'ADMIN' });
    item.archivedAt = new Date();
    await expect(change({ targetMode: 'QUANTITY' })).rejects.toThrow(
      'ITEM_ARCHIVED',
    );
    item.archivedAt = null;
    tx.location.findFirst.mockResolvedValue(null as never);
    await expect(
      change({ targetMode: 'QUANTITY', quantity: '1', locationId: 'other' }),
    ).rejects.toThrow('LOCATION_NOT_IN_HOUSEHOLD');
    tx.$queryRaw
      .mockResolvedValueOnce([{ id: 'home' }])
      .mockResolvedValueOnce([]);
    await expect(change({ targetMode: 'QUANTITY' })).rejects.toThrow(
      'ITEM_NOT_FOUND',
    );
  });

  it('shares archive blocking with sorted, distinct trip IDs', async () => {
    const { tx, change, service } = setup();
    tx.shoppingEntry.findMany.mockResolvedValue([
      { tripId: 'z' },
      { tripId: 'a' },
      { tripId: 'z' },
    ] as never);
    const conflict = {
      status: 409,
      response: { code: 'ACTIVE_TRIP_ENTRY', tripIds: ['a', 'z'] },
    };
    await expect(
      change({
        targetMode: 'FIVE_LEVEL',
        currentLevel: 'FULL',
        backupCount: 0,
      }),
    ).rejects.toMatchObject(conflict);
    await expect(
      service.archive('admin', 'home', 'item'),
    ).rejects.toMatchObject(conflict);
    expect(tx.shoppingEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          itemId: 'item',
          trip: { householdId: 'home', status: { in: ['DRAFT', 'SHOPPING'] } },
        },
      }),
    );
  });

  it('invalidates old Undo and both stock-check submissions, even after returning to the original mode', async () => {
    const { item, change, tx, prisma } = setup();
    await change({
      targetMode: 'FIVE_LEVEL',
      currentLevel: 'FULL',
      backupCount: 0,
    });
    tx.$queryRaw.mockImplementation(async () => [item]);
    tx.inventoryAction.findFirst.mockResolvedValue({
      userId: 'admin',
      type: 'USE',
      createdAt: new Date(),
      postStockRevision: 4,
      allocations: [{ quantityAfter: new Prisma.Decimal(1) }],
      undo: null,
    });
    const undo = new InventoryUndoService(prisma as never);
    await expect(
      undo.undo('admin', 'home', 'item', {
        actionKind: 'INVENTORY',
        actionId: 'use',
      }),
    ).rejects.toThrow('UNDO_UNSUPPORTED');
    await change({ targetMode: 'QUANTITY', quantity: '1' });
    await expect(
      undo.undo('admin', 'home', 'item', {
        actionKind: 'INVENTORY',
        actionId: 'use',
      }),
    ).rejects.toThrow('UNDO_STOCK_CHANGED');
    await expect(
      new LocationStockCheckService(prisma as never).save(
        'admin',
        'home',
        'shelf',
        'item',
        { decision: 'CONFIRM', expectedRevision: 4 },
      ),
    ).rejects.toThrow('STOCK_CHANGED');
    tx.$queryRaw
      .mockResolvedValueOnce([item])
      .mockResolvedValueOnce([
        { id: 'trip', status: 'DRAFT', suggestionsImportedAt: null },
      ] as never)
      .mockResolvedValueOnce([item]);
    await expect(
      new StockCheckService(prisma as never).save(
        'admin',
        'home',
        'trip',
        'item',
        { decision: 'CONFIRM', expectedRevision: 4 },
      ),
    ).rejects.toThrow('STOCK_CHANGED');
    expect(tx.tripStockCheck.update).not.toHaveBeenCalled();
    expect(tx.locationStockCheck.upsert).not.toHaveBeenCalled();
  });
});
