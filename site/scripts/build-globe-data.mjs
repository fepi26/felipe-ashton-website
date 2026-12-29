/**
 * Builds site/src/globeData.json: the shores, land dots and cities the
 * hologram globe draws. All of it is Natural Earth (public domain), at the
 * same pinned commit God's Eye View's own packs use; the cities are read from
 * its bundled populated_places.json.
 *
 *   node site/scripts/build-globe-data.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';

const COMMIT = 'ca96624a56bd078437bca8184e78163e5039ad19';
const SOURCE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${COMMIT}/geojson/`;
const TOLERANCE_DEG = 0.08;
const MIN_EXTENT_DEG = 0.3;
const DOT_SPACING_DEG = 1.45;

const load = async (name) => {
  const response = await fetch(SOURCE + name);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.json();
};
/** Hundredths of a degree: about a kilometre, far below a pixel here. */
const pack = (degrees) => Math.round(degrees * 100);

/** Douglas-Peucker line simplification. */
function simplify(points) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop();
    const [ax, ay] = points[from];
    const dx = points[to][0] - ax;
    const dy = points[to][1] - ay;
    const length = dx * dx + dy * dy;
    let far = -1;
    let farthest = TOLERANCE_DEG;
    for (let i = from + 1; i < to; i += 1) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      const t = length
        ? Math.max(0, Math.min(1, (px * dx + py * dy) / length))
        : 0;
      const distance = Math.hypot(px - t * dx, py - t * dy);
      if (distance > farthest) [far, farthest] = [i, distance];
    }
    if (far < 0) continue;
    keep[far] = 1;
    stack.push([from, far], [far, to]);
  }
  return points.filter((_, i) => keep[i]);
}

/** Every shore as a closed ring, lakes inside land included. */
function shores({ features }) {
  const rings = [];
  for (const { geometry } of features) {
    const polygons =
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.coordinates;
    for (const ring of polygons.flat()) {
      const lon = ring.map((p) => p[0]);
      const lat = ring.map((p) => p[1]);
      const extent = Math.max(
        Math.max(...lon) - Math.min(...lon),
        Math.max(...lat) - Math.min(...lat),
      );
      if (extent < MIN_EXTENT_DEG) continue;
      rings.push(simplify(ring).flatMap((p) => p.map(pack)));
    }
  }
  return rings;
}

/** Evenly spaced points on land, row by row, alternate rows offset. */
function landDots({ features }) {
  const polygons = features
    .flatMap(({ geometry }) =>
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.coordinates,
    )
    .map((rings) => {
      const lat = rings[0].map((p) => p[1]);
      return { rings, south: Math.min(...lat), north: Math.max(...lat) };
    });
  const dots = [];
  let row = 0;
  for (let lat = -89; lat < 89; lat += DOT_SPACING_DEG, row += 1) {
    // Longitudes where this parallel crosses a shore; land is between pairs.
    const spans = polygons
      .filter((p) => p.south <= lat && p.north >= lat)
      .map(({ rings }) => {
        const crossings = [];
        for (const ring of rings)
          for (let i = 1; i < ring.length; i += 1) {
            const [x1, y1] = ring[i - 1];
            const [x2, y2] = ring[i];
            if (y1 > lat !== y2 > lat)
              crossings.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
          }
        return crossings.sort((a, b) => a - b);
      });
    const count = Math.max(
      1,
      Math.round((360 * Math.cos((lat * Math.PI) / 180)) / DOT_SPACING_DEG),
    );
    for (let i = 0; i < count; i += 1) {
      const lon = -180 + ((i + (row % 2) / 2) * 360) / count;
      if (spans.some((c) => c.filter((x) => x < lon).length % 2))
        dots.push(pack(lon), pack(lat));
    }
  }
  return dots;
}

const [land, { places }] = await Promise.all([
  load('ne_50m_land.geojson'),
  readFile(
    new URL(
      '../../src/data/local_data/natural_earth/populated_places.json',
      import.meta.url,
    ),
    'utf8',
  ).then(JSON.parse),
]);
const data = {
  source: `Natural Earth (public domain), ${COMMIT}`,
  shores: shores(land),
  landDots: landDots(land),
  // Longitude, latitude, population class (0 to 14).
  cities: places.flatMap(([, lat, lon, , rank]) => [
    pack(lon),
    pack(lat),
    rank,
  ]),
};
await writeFile(
  new URL('../src/globeData.json', import.meta.url),
  `${JSON.stringify(data)}\n`,
);
console.log(
  `${data.shores.length} shores (${data.shores.flat().length / 2} points), ` +
    `${data.landDots.length / 2} land dots, ${data.cities.length / 3} cities`,
);
