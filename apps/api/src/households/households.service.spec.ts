import { BadRequestException } from '@nestjs/common';
import { DEFAULT_CATALOG } from './default-catalog.js';
import { HouseholdsService } from './households.service.js';

function setup() {
  const tx = {
    household: {
      create: vi.fn().mockResolvedValue({ id: 'home', name: 'My home' }),
    },
    category: { createMany: vi.fn().mockResolvedValue({ count: 12 }) },
    location: { createMany: vi.fn().mockResolvedValue({ count: 9 }) },
  };
  const prisma = {
    $transaction: vi.fn((run: (db: typeof tx) => unknown) => run(tx)),
  };
  return {
    service: new HouseholdsService(prisma as never, {} as never),
    prisma,
    tx,
  };
}

describe('household starter catalog', () => {
  it.each(['vi', 'en', undefined] as const)(
    'creates the household, ADMIN and localized catalog in one transaction (%s)',
    async (locale) => {
      const { service, prisma, tx } = setup();
      await expect(
        service.create('admin', '  My home  ', locale),
      ).resolves.toEqual({
        id: 'home',
        name: 'My home',
      });
      expect(prisma.$transaction).toHaveBeenCalledOnce();
      expect(tx.household.create).toHaveBeenCalledWith({
        data: {
          name: 'My home',
          memberships: { create: { userId: 'admin', role: 'ADMIN' } },
        },
        select: { id: true, name: true },
      });
      const language = locale ?? 'en';
      expect(tx.category.createMany).toHaveBeenCalledExactlyOnceWith({
        data: DEFAULT_CATALOG.categories.map((category) => ({
          householdId: 'home',
          name: category.names[language].normalize('NFKC'),
          nameKey: category.names[language]
            .normalize('NFKC')
            .toLocaleLowerCase('en-US'),
          shoppingSection: category.shoppingSection,
        })),
      });
      expect(tx.location.createMany).toHaveBeenCalledExactlyOnceWith({
        data: DEFAULT_CATALOG.locations.map((location) => ({
          householdId: 'home',
          name: location.names[language].normalize('NFKC'),
          nameKey: location.names[language]
            .normalize('NFKC')
            .toLocaleLowerCase('en-US'),
        })),
      });
    },
  );

  it.each(['fr', '', 'EN', null, 1, {}, ['vi']])(
    'rejects invalid locale %j before any writes',
    async (locale) => {
      const { service, prisma } = setup();
      const error = await service
        .create('admin', 'My home', locale)
        .catch((error: unknown) => error);
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getStatus()).toBe(400);
      expect((error as BadRequestException).message).toBe('INVALID_LOCALE');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it.each(['category', 'location'] as const)(
    'propagates a %s insert failure out of the transaction',
    async (kind) => {
      const { service, tx } = setup();
      const failure = new Error('Catalog insert failed');
      tx[kind].createMany.mockRejectedValue(failure);
      await expect(service.create('admin', 'My home')).rejects.toBe(failure);
      if (kind === 'category')
        expect(tx.location.createMany).not.toHaveBeenCalled();
    },
  );
});
