export const CATALOG_NAME_MAX = 80;

export function normalizeCatalogName(raw: string) {
  const name = raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
  return { name, nameKey: name.toLocaleLowerCase('en-US') };
}
