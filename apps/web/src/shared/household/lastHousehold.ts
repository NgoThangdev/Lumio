export function readLastHouseholdId(userId: string): string | null {
  try {
    return window.localStorage.getItem(`lumio:lastHouseholdId:${userId}`);
  } catch {
    return null;
  }
}

export function writeLastHouseholdId(userId: string, id: string): void {
  try {
    window.localStorage.setItem(`lumio:lastHouseholdId:${userId}`, id);
  } catch {
    // Navigation still works when storage is unavailable.
  }
}

export function clearLastHouseholdId(userId: string): void {
  try {
    window.localStorage.removeItem(`lumio:lastHouseholdId:${userId}`);
  } catch {
    // Storage is optional.
  }
}

export function householdTabTarget(pathname: string, newId: string): string {
  const segment = pathname.match(/^\/households\/[^/]+\/([^/?#]+)/)?.[1];
  const tab =
    segment === 'members'
      ? 'manage'
      : segment === 'locations'
        ? 'inventory'
        : segment &&
            ['home', 'inventory', 'shopping', 'manage'].includes(segment)
          ? segment
          : 'home';
  return `/households/${encodeURIComponent(newId)}/${tab}`;
}
