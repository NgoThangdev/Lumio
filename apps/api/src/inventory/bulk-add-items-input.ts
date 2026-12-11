import { BadRequestException } from '@nestjs/common';
import { parseAddItem, parseInitialStockDates } from './add-item-input.js';
import { ITEM_TEMPLATES } from './item-templates.js';
import type { ItemTemplateKey } from './item-templates.js';

export function parseBulkAddItems(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('Bulk item request is required.');
  const { locale, items } = body as Record<string, unknown>;
  if (locale !== 'vi' && locale !== 'en')
    throw new BadRequestException('Locale must be vi or en.');
  if (!Array.isArray(items) || items.length > 30)
    throw new BadRequestException(
      'Items must be an array of at most 30 items.',
    );
  const keys = new Set<string>();
  return {
    locale: locale as 'vi' | 'en',
    items: items.map((entry: unknown) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        throw new BadRequestException('Each item must be an object.');
      const value = entry as Record<string, unknown>;
      const key = value.templateKey;
      if (typeof key !== 'string' || !Object.hasOwn(ITEM_TEMPLATES, key))
        throw new BadRequestException('Unknown templateKey.');
      if (keys.has(key))
        throw new BadRequestException('Duplicate templateKey.');
      keys.add(key);
      const templateKey = key as ItemTemplateKey;
      const template = ITEM_TEMPLATES[templateKey];
      return {
        templateKey,
        template,
        addItem: parseAddItem(template.trackingMode, {
          categoryId: value.categoryId,
          locationId: value.locationId,
          initialStock: parseInitialStockDates(value.initialStock),
        }),
      };
    }),
  };
}
