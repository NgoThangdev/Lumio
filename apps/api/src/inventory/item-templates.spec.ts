import { ILLUSTRATION_KEY_PATTERN } from './illustration-key.js';
import { readFileSync } from 'node:fs';
import { DEFAULT_CATALOG } from '../households/default-catalog.js';
import { ItemTemplatesController } from './inventory.controller.js';
import { ITEM_TEMPLATES } from './item-templates.js';
import { ItemTemplatesService } from './item-templates.service.js';

function setup(language: 'vi' | 'en' = 'vi') {
  const rows = (
    catalog:
      typeof DEFAULT_CATALOG.categories | typeof DEFAULT_CATALOG.locations,
  ) =>
    catalog.map(({ code, names }) => ({
      id: `home-${code}`,
      nameKey: names[language].normalize('NFKC').toLocaleLowerCase('en-US'),
    }));
  const tx = {
    membership: { findUnique: vi.fn().mockResolvedValue({ role: 'MEMBER' }) },
    $queryRaw: vi
      .fn()
      .mockResolvedValue([{ id: 'home', deletionRequestId: null }]),
    category: {
      findMany: vi.fn().mockResolvedValue(rows(DEFAULT_CATALOG.categories)),
    },
    location: {
      findMany: vi.fn().mockResolvedValue(rows(DEFAULT_CATALOG.locations)),
    },
  };
  const prisma = {
    $transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const service = new ItemTemplatesService(prisma as never);
  return {
    tx,
    prisma,
    service,
    controller: new ItemTemplatesController(service),
  };
}

describe('quick-start template data', () => {
  it('exports exactly T1 through T30 with valid catalog references and mode-specific config', () => {
    expect(Object.keys(ITEM_TEMPLATES)).toEqual(
      Array.from({ length: 30 }, (_, i) => `T${i + 1}`),
    );
    for (const [index, template] of Object.values(ITEM_TEMPLATES).entries()) {
      expect(
        DEFAULT_CATALOG.categories.some(
          ({ code }) => code === template.categoryCode,
        ),
      ).toBe(true);
      expect(
        DEFAULT_CATALOG.locations.some(
          ({ code }) => code === template.locationCode,
        ),
      ).toBe(true);
      expect(template.predictionEnabled).toBe(index < 10);
      if (template.trackingMode === 'QUANTITY') {
        expect(Object.keys(template.config)).toEqual([
          'start',
          'low',
          'buy',
          'target',
        ]);
        expect(template.config.buy).toBeLessThanOrEqual(template.config.low);
        expect(template.config.low).toBeLessThanOrEqual(template.config.target);
      } else if (template.trackingMode === 'FIVE_LEVEL') {
        expect(template.config).toEqual({
          start: 'FULL',
          lowAtLevel: expect.stringMatching(/^(HALF|QUARTER)$/),
          buyAtLevel: 'QUARTER',
        });
      } else {
        expect(template.config).toEqual({ backupCount: expect.any(Number) });
      }
    }
  });

  it('preserves every name, unit, code, threshold, start and never-run-out flag in the approved table', () => {
    const spec = readFileSync(
      new URL(
        '../../../../docs/specs/p3-starter-templates.md',
        import.meta.url,
      ),
      'utf8',
    );
    const rows = spec.split(/\r?\n/).filter((line) => /^\| T\d+ \|/.test(line));
    expect(rows).toHaveLength(30);
    for (const [index, line] of rows.entries()) {
      const [
        key,
        viName,
        enName,
        categoryCode,
        locationCode,
        units,
        ...values
      ] = line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim());
      const [viUnit, enUnit] = units.split(' / ');
      const config =
        index < 10
          ? Object.fromEntries(
              ['start', 'low', 'buy', 'target'].map((field, i) => [
                field,
                Number(values[i]),
              ]),
            )
          : index < 23
            ? { start: 'FULL', lowAtLevel: values[0], buyAtLevel: values[1] }
            : { backupCount: Number(values[0]) };
      expect(ITEM_TEMPLATES[key as keyof typeof ITEM_TEMPLATES]).toEqual({
        illustrationKey:
          ITEM_TEMPLATES[key as keyof typeof ITEM_TEMPLATES].illustrationKey,
        name: { vi: viName, en: enName },
        unit: { vi: viUnit, en: enUnit },
        categoryCode,
        locationCode,
        trackingMode:
          index < 10
            ? 'QUANTITY'
            : index < 23
              ? 'FIVE_LEVEL'
              : 'PRESENCE_BACKUP',
        neverRunOut: values.at(-1) === '✓',
        predictionEnabled: index < 10,
        config,
      });
    }
  });
});

describe('item template list', () => {
  it.each(['vi', 'en'] as const)(
    'resolves household catalog rows named in %s independently of response locale',
    async (language) => {
      const { service, tx } = setup(language);
      for (const locale of ['vi', 'en'] as const) {
        const items = await service.list('member', 'home', locale);
        expect(items).toHaveLength(30);
        for (const [index, template] of Object.values(
          ITEM_TEMPLATES,
        ).entries()) {
          expect(items[index]).toMatchObject({
            key: `T${index + 1}`,
            name: template.name[locale],
            illustrationKey: template.illustrationKey,
            primaryUnit: template.unit[locale],
            categoryId: `home-${template.categoryCode}`,
            locationId: `home-${template.locationCode}`,
          });
        }
        expect(items[0].defaultStart).toEqual({ quantity: '10' });
        expect(items[10].defaultStart).toEqual({
          level: 'FULL',
          backupCount: 0,
        });
        expect(items[25].defaultStart).toEqual({
          present: true,
          backupCount: 1,
        });
      }
      expect(tx.category.findMany).toHaveBeenCalledWith({
        where: { householdId: 'home' },
        select: { id: true, nameKey: true },
      });
      expect(tx.location.findMany).toHaveBeenCalledWith({
        where: { householdId: 'home' },
        select: { id: true, nameKey: true },
      });
      expect(tx.membership.findUnique).toHaveBeenCalledWith({
        where: {
          userId_householdId: { userId: 'member', householdId: 'home' },
        },
        select: { role: true },
      });
    },
  );

  it('returns null references when catalog rows were renamed', async () => {
    const { service, tx } = setup();
    tx.category.findMany.mockResolvedValue([
      { id: 'renamed', nameKey: 'my food' },
    ]);
    tx.location.findMany.mockResolvedValue([
      { id: 'renamed', nameKey: 'my fridge' },
    ]);
    const items = await service.list('member', 'home', 'vi');
    expect(
      items.every(
        (item) => item.categoryId === null && item.locationId === null,
      ),
    ).toBe(true);
  });

  it('returns null references when catalog rows were deleted', async () => {
    const { service, tx } = setup();
    tx.category.findMany.mockResolvedValue([]);
    tx.location.findMany.mockResolvedValue([]);
    const items = await service.list('member', 'home', 'en');
    expect(
      items.every(
        (item) => item.categoryId === null && item.locationId === null,
      ),
    ).toBe(true);
  });

  it.each([undefined, 'xx', '', 'EN', null, ['vi', 'en']])(
    'rejects missing or invalid locale %j with 400 through the controller',
    async (locale) => {
      const { controller, prisma } = setup();
      await expect(
        controller.list({ actorId: 'member' } as never, 'home', locale),
      ).rejects.toMatchObject({ status: 400 });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );

  it('rejects a non-member before reading catalog rows', async () => {
    const { service, tx } = setup();
    tx.membership.findUnique.mockResolvedValue(null);
    await expect(service.list('outsider', 'home', 'en')).rejects.toMatchObject({
      status: 403,
      message: 'HOUSEHOLD_MEMBERSHIP_REQUIRED',
    });
    expect(tx.category.findMany).not.toHaveBeenCalled();
    expect(tx.location.findMany).not.toHaveBeenCalled();
  });

  it('rejects a household pending deletion', async () => {
    const { service, tx } = setup();
    tx.$queryRaw.mockResolvedValue([
      { id: 'home', deletionRequestId: 'deletion' },
    ]);
    await expect(service.list('member', 'home', 'en')).rejects.toMatchObject({
      status: 409,
    });
    expect(tx.category.findMany).not.toHaveBeenCalled();
  });
});

it('assigns the approved illustration keys to all 30 templates', () => {
  const expected = {
    T1: 'egg-carton',
    T2: 'milk',
    T3: 'yogurt',
    T4: 'pork',
    T5: 'rice',
    T6: 'instant-noodles',
    T7: 'water',
    T8: 'toilet-paper',
    T9: 'tissues',
    T10: 'garbage-bag',
    T11: null,
    T12: 'cooking-oil',
    T13: null,
    T14: 'sugar',
    T15: null,
    T16: null,
    T17: 'shampoo',
    T18: 'body-wash',
    T19: 'soap',
    T20: 'detergent',
    T21: null,
    T22: 'washing-dishes',
    T23: null,
    T24: 'salt',
    T25: 'pepper',
    T26: 'toothpaste',
    T27: 'toothbrush',
    T28: null,
    T29: null,
    T30: 'detergent',
  };
  expect(
    Object.fromEntries(
      Object.entries(ITEM_TEMPLATES).map(([key, template]) => [
        key,
        template.illustrationKey,
      ]),
    ),
  ).toEqual(expected);
  for (const template of Object.values(ITEM_TEMPLATES)) {
    if (template.illustrationKey !== null)
      expect(template.illustrationKey).toMatch(ILLUSTRATION_KEY_PATTERN);
  }
});
