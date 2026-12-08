import { Prisma } from '../generated/prisma/client.js';
import { rankNeedsAttention } from './needs-attention.service.js';
import { assessStateItem } from './state-assessment.js';
import { assessItem } from './stock-intelligence.js';

const quantity = (id: string, name: string, stock: string) => ({
  ...assessItem(
    {
      id,
      name,
      primaryUnit: 'box',
      minimumStock: null,
      lowStockThreshold: new Prisma.Decimal(5),
      buyThreshold: null,
      targetStock: null,
      openedTrackingEnabled: false,
      neverRunOut: false,
      predictionEnabled: false,
      batches: [{ quantity: new Prisma.Decimal(stock), expiryDate: null }],
      actions: [],
    },
    new Date('2026-10-14T03:00:00.000Z'),
    '2026-10-21',
  ),
  trackingMode: 'QUANTITY' as const,
});

const state = (
  id: string,
  name: string,
  trackingMode: 'FIVE_LEVEL' | 'PRESENCE_BACKUP',
  backupCount: number,
) =>
  assessStateItem({
    id,
    name,
    primaryUnit: 'bottle',
    trackingMode,
    currentLevel: trackingMode === 'FIVE_LEVEL' ? 'EMPTY' : null,
    isPresent: trackingMode === 'PRESENCE_BACKUP' ? false : null,
    backupCount,
    lowAtLevel: 'QUARTER',
    buyAtLevel: 'QUARTER',
    neverRunOut: false,
  });

describe('Needs Attention amounts', () => {
  it('gives a quantity entry its unit and the assessed eligible stock', () => {
    const assessment = quantity('rice', 'Rice', '2.5');

    expect(rankNeedsAttention([assessment])).toEqual([
      expect.objectContaining({
        primaryUnit: 'box',
        eligibleStock: '2.5',
        backupCount: null,
      }),
    ]);
    expect(assessment.eligibleStock).toBe('2.5');
  });

  it.each(['FIVE_LEVEL', 'PRESENCE_BACKUP'] as const)(
    'gives a %s entry its unit and backup count',
    (trackingMode) => {
      for (const backupCount of [0, 2]) {
        expect(
          rankNeedsAttention([
            state('soap', 'Soap', trackingMode, backupCount),
          ]),
        ).toEqual([
          expect.objectContaining({
            trackingMode,
            primaryUnit: 'bottle',
            eligibleStock: null,
            backupCount,
          }),
        ]);
      }
    },
  );

  it('keeps the ranking order and the limit of four', () => {
    const items = rankNeedsAttention([
      quantity('low-b', 'B low', '1'),
      state('refill', 'Refill', 'FIVE_LEVEL', 1),
      quantity('low-a', 'A low', '1'),
      quantity('out', 'Z out', '0'),
      state('absent', 'Y absent', 'PRESENCE_BACKUP', 0),
    ]);

    expect(items.map((item) => item.itemId)).toEqual([
      'absent',
      'out',
      'refill',
      'low-a',
    ]);
  });
});
