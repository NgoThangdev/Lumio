import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/browser.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { StockIntelligenceService } from './stock-intelligence.service.js';
import { InventoryService } from './inventory.service.js';
import { parseBulkAddItems } from './bulk-add-items-input.js';

const entry = {
  templateKey: 'T1',
  categoryId: 'category',
  locationId: 'location',
  initialStock: { quantity: '0' },
};

function setup(names: string[] = []) {
  let saved: Record<string, unknown> = {};
  const tx = {
    $queryRaw: vi
      .fn()
      .mockResolvedValue([{ id: 'household', deletionRequestId: null }]),
    membership: { findUnique: vi.fn().mockResolvedValue({ role: 'MEMBER' }) },
    category: { findFirst: vi.fn().mockResolvedValue({ id: 'category' }) },
    location: { findFirst: vi.fn().mockResolvedValue({ id: 'location' }) },
    tag: { findMany: vi.fn().mockResolvedValue([]) },
    household: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        defaultSafetyBuffer: new Prisma.Decimal('1.2'),
        defaultExpiryReminderDays: 3,
      }),
    },
    inventoryItem: {
      findMany: vi.fn().mockResolvedValue(names.map((name) => ({ name }))),
      create: vi
        .fn()
        .mockImplementation(({ data }: { data: Record<string, unknown> }) => {
          saved = { id: 'item', ...data };
          return Promise.resolve(saved);
        }),
      findUniqueOrThrow: vi
        .fn()
        .mockImplementation(() => Promise.resolve(saved)),
    },
    inventoryStateAction: { create: vi.fn().mockResolvedValue({}) },
  };
  const transaction = vi.fn((run: (client: typeof tx) => unknown) => run(tx));
  const service = new InventoryService(
    { $transaction: transaction } as unknown as PrismaService,
    {} as StockIntelligenceService,
  );
  return { tx, transaction, service };
}

describe('bulk template creation', () => {
  it.each([
    { locale: 'fr', items: [entry] },
    { locale: 'en', items: Array.from({ length: 31 }, () => entry) },
    { locale: 'en', items: [{ ...entry, templateKey: 'unknown' }] },
    { locale: 'en', items: [{ ...entry, templateKey: 'toString' }] },
    { locale: 'en', items: [entry, entry] },
    ...[null, undefined].flatMap((value) =>
      ['categoryId', 'locationId'].map((key) => ({
        locale: 'en',
        items: [{ ...entry, [key]: value }],
      })),
    ),
    { locale: 'en', items: [{ ...entry, initialStock: { quantity: '-1' } }] },
  ])('rejects invalid requests with 400: %j', (body) => {
    expect(() => parseBulkAddItems(body)).toThrow(BadRequestException);
  });

  it.each([
    [
      'T1',
      { quantity: '0' },
      {
        name: 'Eggs',
        illustrationKey: 'egg-carton',
        primaryUnit: 'egg',
        trackingMode: 'QUANTITY',
        neverRunOut: false,
        predictionEnabled: true,
      },
    ],
    [
      'T11',
      { level: 'HALF', backupCount: 2 },
      {
        name: 'Fish sauce',
        illustrationKey: null,
        trackingMode: 'FIVE_LEVEL',
        lowAtLevel: 'HALF',
        buyAtLevel: 'QUARTER',
        neverRunOut: true,
        predictionEnabled: false,
        backupCount: 2,
      },
    ],
    [
      'T26',
      { present: true, backupCount: 3 },
      {
        name: 'Toothpaste',
        illustrationKey: 'toothpaste',
        trackingMode: 'PRESENCE_BACKUP',
        neverRunOut: true,
        predictionEnabled: false,
        backupCount: 3,
      },
    ],
  ])(
    'takes config only from %s, retaining caller stock',
    async (templateKey, initialStock, expected) => {
      const { tx, service, transaction } = setup();
      const result = await service.bulkCreateItems('actor', 'household', {
        locale: 'en',
        items: [
          {
            ...entry,
            templateKey,
            initialStock,
            name: 'Override',
            illustrationKey: 'client-override',
            primaryUnit: 'wrong',
            trackingMode: 'wrong',
            lowStockThreshold: '999',
            buyThreshold: '999',
            targetStock: '999',
            lowAtLevel: 'EMPTY',
            buyAtLevel: 'EMPTY',
            neverRunOut: false,
            predictionEnabled: false,
          },
        ],
      });
      expect(result.created[0]).toMatchObject(expected);
      expect(result.created[0].preferredRestockLocationId).toBe('location');
      expect(transaction).toHaveBeenCalledTimes(1);
      if (templateKey === 'T1') {
        const data = tx.inventoryItem.create.mock.calls[0][0].data;
        expect(String(data.lowStockThreshold)).toBe('6');
        expect(String(data.buyThreshold)).toBe('4');
        expect(String(data.targetStock)).toBe('20');
      } else {
        expect(tx.inventoryStateAction.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              type: 'INITIALIZE',
              userId: 'actor',
            }),
          }),
        );
      }
    },
  );

  it.each(['ＥＧＧＳ', 'Trứng gà'.normalize('NFD')])(
    'skips normalized active names in either language: %s',
    async (name) => {
      const { service, tx } = setup([name]);
      await expect(
        service.bulkCreateItems('actor', 'household', {
          locale: 'vi',
          items: [entry],
        }),
      ).resolves.toEqual({
        created: [],
        skipped: [{ templateKey: 'T1', reason: 'ACTIVE_ITEM_NAME_EXISTS' }],
      });
      expect(tx.inventoryItem.create).not.toHaveBeenCalled();
      expect(tx.inventoryItem.findMany).toHaveBeenCalledWith({
        where: { householdId: 'household', archivedAt: null },
        select: { name: true },
      });
    },
  );

  it('rejects invalid references even on skipped items', async () => {
    const { service, tx } = setup(['Eggs']);
    tx.category.findFirst.mockResolvedValue(null);
    await expect(
      service.bulkCreateItems('actor', 'household', {
        locale: 'en',
        items: [entry],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.inventoryItem.create).not.toHaveBeenCalled();
  });

  it('uses the Add Item date conversion and stock validator', () => {
    const parsed = parseBulkAddItems({
      locale: 'en',
      items: [
        { ...entry, initialStock: { quantity: '2', expiryDate: '2027-01-01' } },
      ],
    });
    expect(parsed.items[0].addItem.initialStock).toMatchObject({
      expiryDate: new Date('2027-01-01T00:00:00.000Z'),
    });
  });
});
