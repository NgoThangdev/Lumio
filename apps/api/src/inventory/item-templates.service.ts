import { BadRequestException, Injectable } from '@nestjs/common';
import { requireActiveHousehold } from '../households/active-household.js';
import { DEFAULT_CATALOG } from '../households/default-catalog.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ITEM_TEMPLATES } from './item-templates.js';
import type { ItemTemplate } from './item-templates.js';

function defaultStart(template: ItemTemplate) {
  switch (template.trackingMode) {
    case 'QUANTITY':
      return { quantity: String(template.config.start) };
    case 'FIVE_LEVEL':
      return { level: template.config.start, backupCount: 0 };
    case 'PRESENCE_BACKUP':
      return { present: true, backupCount: template.config.backupCount };
  }
}

function resolveCatalogIds(
  catalog: ReadonlyArray<{
    code: string;
    names: { vi: string; en: string };
  }>,
  rows: Array<{ id: string; nameKey: string }>,
) {
  const idsByName = new Map(rows.map((row) => [row.nameKey, row.id]));
  return new Map(
    catalog.map(({ code, names }) => [
      code,
      // Match the existing household nameKey column against either language.
      idsByName.get(names.vi.normalize('NFKC').toLocaleLowerCase('en-US')) ??
        idsByName.get(names.en.normalize('NFKC').toLocaleLowerCase('en-US')) ??
        null,
    ]),
  );
}

@Injectable()
export class ItemTemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actorId: string, householdId: string, locale: unknown) {
    if (locale !== 'vi' && locale !== 'en')
      throw new BadRequestException('Locale must be vi or en.');

    return this.prisma.$transaction(async (tx) => {
      await requireActiveHousehold(tx, actorId, householdId);
      const query = {
        where: { householdId },
        select: { id: true, nameKey: true },
      };
      const [categories, locations] = await Promise.all([
        tx.category.findMany(query),
        tx.location.findMany(query),
      ]);
      const categoryIds = resolveCatalogIds(
        DEFAULT_CATALOG.categories,
        categories,
      );
      const locationIds = resolveCatalogIds(
        DEFAULT_CATALOG.locations,
        locations,
      );
      return Object.entries(ITEM_TEMPLATES).map(([key, template]) => ({
        key,
        name: template.name[locale],
        illustrationKey: template.illustrationKey,
        trackingMode: template.trackingMode,
        primaryUnit: template.unit[locale],
        categoryId: categoryIds.get(template.categoryCode) ?? null,
        locationId: locationIds.get(template.locationCode) ?? null,
        defaultStart: defaultStart(template),
      }));
    });
  }
}
