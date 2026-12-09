export type InventoryIntent = 'use' | 'restock';

export function getInventoryIntent(
  params: URLSearchParams,
): InventoryIntent | null {
  const intent = params.get('intent');
  return intent === 'use' || intent === 'restock' ? intent : null;
}
