import type { UnifiedMapPoint } from "@/components/maps/BusinessMapFilters";

const KEY = "map-recent-searches";
const MAX = 8;

/** Places picked from the map search on this device, newest first. */
export function getRecentSearches(): UnifiedMapPoint[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(pt: UnifiedMapPoint) {
  try {
    // Phone numbers are not kept on the device
    const others = getRecentSearches().filter((p) => p.id !== pt.id);
    localStorage.setItem(KEY, JSON.stringify([{ ...pt, phoneRaw: null }, ...others].slice(0, MAX)));
  } catch {
    // Storage can be full or blocked: the search itself still works
  }
}

export function clearRecentSearches() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
