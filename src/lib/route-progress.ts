/** A point as [longitude, latitude], the order GeoJSON uses. */
type LngLat = [number, number];

const METERS_PER_DEGREE = 111_320;

/** Flat-earth distance in metres, accurate enough within a city. */
export function metersBetween(a: LngLat, b: LngLat): number {
  const scale = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((b[0] - a[0]) * scale, b[1] - a[1]) * METERS_PER_DEGREE;
}

/** Where a position falls on a route, and how much of the route is still ahead. */
export function progressOnRoute(route: LngLat[], position: LngLat) {
  const scale = Math.cos((position[1] * Math.PI) / 180);
  let nearest = { off: Infinity, next: 1, point: route[0] };
  let total = 0;

  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    total += metersBetween(a, b);
    const dx = (b[0] - a[0]) * scale;
    const dy = b[1] - a[1];
    const length = dx * dx + dy * dy;
    const along = length
      ? Math.min(1, Math.max(0, ((position[0] - a[0]) * scale * dx + (position[1] - a[1]) * dy) / length))
      : 0;
    const point: LngLat = [a[0] + (b[0] - a[0]) * along, a[1] + dy * along];
    const off = metersBetween(position, point);
    if (off < nearest.off) nearest = { off, next: i, point };
  }

  const ahead: LngLat[] = [nearest.point, ...route.slice(nearest.next)];
  let remaining = 0;
  for (let i = 1; i < ahead.length; i++) remaining += metersBetween(ahead[i - 1], ahead[i]);

  return { offRoute: nearest.off, ahead, share: total ? remaining / total : 0 };
}
