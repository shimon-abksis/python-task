import { envStorageKey } from './appEnv';

export const RECENT_SYSTEMS_STORAGE_KEY = envStorageKey('tzavman_recent_systems_v1');

export type RecentSystemsMap = Record<string, number>;

export function loadRecentSystemsMap(): RecentSystemsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(RECENT_SYSTEMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: RecentSystemsMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && k.trim() && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveRecentSystemsMap(map: RecentSystemsMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RECENT_SYSTEMS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota/private mode errors
  }
}

export function recordRecentSystem(
  prev: RecentSystemsMap,
  systemName: string,
  now: number = Date.now()
): RecentSystemsMap {
  const clean = (systemName || '').trim();
  if (!clean || clean === 'HOME' || clean === 'ALL') return prev;
  // Guarantee strictly monotonic timestamp even if two actions occur within the same millisecond
  let maxExisting = 0;
  for (const ts of Object.values(prev)) {
    if (ts > maxExisting) maxExisting = ts;
  }
  const nextTs = Math.max(now, maxExisting + 1);
  const next: RecentSystemsMap = { ...prev, [clean]: nextTs };
  saveRecentSystemsMap(next);
  return next;
}

export function renameRecentSystem(
  prev: RecentSystemsMap,
  oldName: string,
  newName: string
): RecentSystemsMap {
  if (!prev[oldName]) return prev;
  const next: RecentSystemsMap = { ...prev };
  next[newName] = next[oldName];
  delete next[oldName];
  saveRecentSystemsMap(next);
  return next;
}

/**
 * Places recently used systems first (most recent -> #1),
 * while preserving the exact original order for systems never opened yet.
 */
export function sortSystemsByRecency(
  systems: string[],
  recentMap: RecentSystemsMap
): string[] {
  if (!systems || systems.length <= 1) return systems;
  const indexed = systems.map((name, index) => ({
    name,
    index,
    lastUsed: recentMap[name] || 0
  }));
  indexed.sort((a, b) => {
    if (a.lastUsed !== b.lastUsed) {
      return b.lastUsed - a.lastUsed;
    }
    return a.index - b.index;
  });
  return indexed.map((item) => item.name);
}
