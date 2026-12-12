import { InventoryService } from './inventory.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { StockIntelligenceService } from './stock-intelligence.service.js';

describe('InventoryService quantity validation', () => {
  it('rejects an over-range Use quantity before opening a transaction', async () => {
    const transaction = vi.fn();
    const service = new InventoryService(
      { $transaction: transaction } as unknown as PrismaService,
      {} as StockIntelligenceService,
    );

    await expect(
      service.useQuantity({
        actorId: 'actor',
        householdId: 'household',
        itemId: 'item',
        quantity: '1000000000000',
      }),
    ).rejects.toThrow('Decimal(18,6) maximum of 999999999999.999999');
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('InventoryService item read assessment', () => {
  function setup(archivedAt: Date | null, assessments: { itemId: string }[]) {
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValue([{ id: 'household', deletionRequestId: null }]),
      household: {
        findUnique: vi.fn().mockResolvedValue({ deletionRequestId: null }),
      },
      membership: {
        findUnique: vi.fn().mockResolvedValue({
          role: 'ADMIN',
          household: { archivedAt: null },
        }),
      },
      inventoryItem: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'item',
          archivedAt,
          batches: [],
          actions: [],
          stateActions: [],
        }),
      },
    };
    const assessInTransaction = vi.fn().mockResolvedValue({
      assessments,
      shoppingDate: '2026-12-15',
    });
    const service = new InventoryService(
      {
        $transaction: (run: (client: typeof tx) => unknown) => run(tx),
      } as unknown as PrismaService,
      { assessInTransaction } as unknown as StockIntelligenceService,
    );
    const read = () =>
      service.readItem({
        actorId: 'actor',
        householdId: 'household',
        itemId: 'item',
      });
    return { tx, assessInTransaction, read };
  }

  it('returns the assessment of an active item from the same transaction', async () => {
    const assessment = { itemId: 'item' };
    const { tx, assessInTransaction, read } = setup(null, [
      { itemId: 'other' },
      assessment,
    ]);

    const result = await read();
    expect(result.assessment).toBe(assessment);
    expect(result.shoppingDate).toBe('2026-12-15');
    expect(assessInTransaction).toHaveBeenCalledWith(tx, 'actor', 'household');
    expect(assessInTransaction.mock.calls[0][0]).toBe(tx);
  });

  it('returns null for an archived item without assessing', async () => {
    const { assessInTransaction, read } = setup(new Date(), []);

    const result = await read();
    expect(result.assessment).toBeNull();
    expect(result.shoppingDate).toBeNull();
    expect(assessInTransaction).not.toHaveBeenCalled();
  });

  it('returns null when an active item has no assessment', async () => {
    const { read } = setup(null, [{ itemId: 'other' }]);

    const result = await read();
    expect(result.assessment).toBeNull();
    expect(result.shoppingDate).toBeNull();
  });
});
