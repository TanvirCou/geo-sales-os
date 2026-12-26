/** A point on the map as [longitude, latitude], the order GeoJSON uses. */
type LngLat = [number, number];
type Pixel = { x: number; y: number };

/** Pixels left clear around the two ends so the line does not cover the pins it connects. */
const END_GAP = 15;

/** The separate lines of a route returned by the routing API. */
export function getRouteLines(geojson: {
  geometry?: { type: string; coordinates: unknown };
}): LngLat[][] {
  const geometry = geojson.geometry;
  if (geometry?.type === "LineString") return [geometry.coordinates as LngLat[]];
  if (geometry?.type === "MultiLineString") return geometry.coordinates as LngLat[][];
  return [];
}

/** Cuts off the start of a line that lies within END_GAP of the pin. */
function trimStart(points: Pixel[], pin: Pixel): Pixel[] {
  const distance = (p: Pixel) => Math.hypot(p.x - pin.x, p.y - pin.y);
  const first = points.findIndex((p) => distance(p) >= END_GAP);
  if (first <= 0) return first === 0 ? points : [];
  const inside = points[first - 1];
  const outside = points[first];
  const share = (END_GAP - distance(inside)) / (distance(outside) - distance(inside));
  const cut = {
    x: inside.x + (outside.x - inside.x) * share,
    y: inside.y + (outside.y - inside.y) * share,
  };
  return [cut, ...points.slice(first)];
}

/**
 * The route drawn as an SVG that sits above the map pins. Both map libraries draw
 * their own lines below the pins, which hides the road wherever pins are dense.
 */
export function createRouteLine(lines: LngLat[][], start: LngLat, end: LngLat) {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  // Clicks pass through to the pins underneath
  svg.style.cssText =
    "position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:1";

  const paths = [
    { color: "#ffffff", width: "9" }, // outline that separates the route from the pins
    { color: "#2563eb", width: "5" },
  ].map(({ color, width }) => {
    const path = document.createElementNS(svgNamespace, "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", width);
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    return path;
  });

  /** Redraws the line; `project` turns a map point into its pixel position. */
  const draw = (project: (point: LngLat) => Pixel) => {
    const pixels = lines.map((line) => line.map(project));
    if (pixels.length > 0) {
      const last = pixels.length - 1;
      pixels[0] = trimStart(pixels[0], project(start));
      pixels[last] = trimStart(pixels[last].reverse(), project(end)).reverse();
    }

    let d = "";
    for (const line of pixels) {
      let previous: Pixel | null = null;
      line.forEach((p, i) => {
        // Points closer than a pixel or so make no visible difference
        const isLast = i === line.length - 1;
        if (previous && !isLast && Math.hypot(p.x - previous.x, p.y - previous.y) < 1.5) return;
        d += `${previous ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        previous = p;
      });
    }
    paths.forEach((path) => path.setAttribute("d", d));
  };

  return { svg, draw };
}
