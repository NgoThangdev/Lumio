import type { QueryClient } from '@tanstack/react-query';
import { keys } from '@/shared/api/keys';

export const normalizeCookQuantity = (value: string) =>
  value.trim().replace(',', '.');
export const validCookQuantity = (value: string) =>
  /^\d{1,12}(\.\d{1,6})?$/.test(normalizeCookQuantity(value));

// Compare non-negative plain decimals without rounding through Number.
export function compareCookDecimals(left: string, right: string) {
  const [li, lf = ''] = normalizeCookQuantity(left).split('.');
  const [ri, rf = ''] = normalizeCookQuantity(right).split('.');
  const scale = Math.max(lf.length, rf.length);
  const a = BigInt(li + lf.padEnd(scale, '0'));
  const b = BigInt(ri + rf.padEnd(scale, '0'));
  return a < b ? -1 : a > b ? 1 : 0;
}

export async function refreshCookCaches(
  client: QueryClient,
  householdId: string,
) {
  await Promise.all(
    [
      keys.meals(householdId),
      keys.items(householdId),
      keys.item(householdId, '').slice(0, -1),
      keys.intelligencePrefix(householdId),
      keys.needsAttention(householdId),
      keys.recentActivity(householdId),
      keys.trips(householdId),
      keys.tripDetailsPrefix(householdId),
    ].map((queryKey) => client.invalidateQueries({ queryKey })),
  );
}
