/** Height at the top of the map hidden under the phone search bar; 0 on large screens. */
export function mapTopInset(view: HTMLElement) {
  const bar = document.querySelector("[data-map-top-bar]")?.getBoundingClientRect();
  return bar?.height ? Math.max(0, bar.bottom - view.getBoundingClientRect().top) : 0;
}

/** How far to pan so that `box` (an open popup) is fully inside the clear part of the map. */
export function panToFit(view: HTMLElement, box: HTMLElement): [number, number] {
  const margin = 12;
  const topInset = mapTopInset(view);
  const v = view.getBoundingClientRect();
  const b = box.getBoundingClientRect();

  // The left and top edges win if the box cannot fit entirely
  const overflow = (start: number, end: number, from: number, to: number) => {
    if (start < from) return start - from;
    if (end > to) return Math.min(end - to, start - from);
    return 0;
  };
  // With the phone layout, buttons also float along the bottom
  const bottom = topInset ? 84 : margin;
  return [
    overflow(b.left, b.right, v.left + margin, v.right - margin),
    overflow(b.top, b.bottom, v.top + topInset + margin, v.bottom - bottom),
  ];
}

/** Space to leave around a route so it is clear of the search bar and the Distance & Time card. */
export function routePadding(view: HTMLElement) {
  const height = view.clientHeight;
  return {
    top: Math.min(60 + mapTopInset(view), height * 0.35),
    bottom: Math.min(220, height * 0.4),
    left: 60,
    right: 60,
  };
}
