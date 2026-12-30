import * as Cesium from 'cesium';
import { createApplicationViewer } from '../../src/render/cesium/applicationViewer.js';
import data from './globeData.json';
import { PLACES } from './places.js';
import {
  GLOW_VS,
  glowFragmentShader,
  LINE_FS,
  LINE_VS,
  MARKER_FS,
  markerVertexShader,
  POINT_FS,
  POINT_VS,
  PICTURE_FS,
  PICTURE_VS,
  SHAPES,
} from './shaders.js';

const SECONDS_PER_TURN = 90;
const START_LATITUDE = Cesium.Math.toRadians(18);
const START_LONGITUDE = Cesium.Math.toRadians(-80);
const RADIUS = Cesium.Ellipsoid.WGS84.maximumRadius;
/** The Earth's angle of view: its square container is this wide, halved. */
const HALF_VIEW = Math.tan(Cesium.Math.toRadians(30));
/** How far out the rim's glow reaches, in Earth radii. */
const GLOW_REACH = 1.2;

const rgba = (css, alpha) =>
  Cesium.Color.fromCssColorString(css).withAlpha(alpha);

/** The ring's size: the height of the International Space Station's orbit. */
const RING = 1 + 420_000 / RADIUS;

/** Each part's color in the dark and light themes, and its far-side strength. */
const LOOKS = {
  // How the Earth's body and rim look; `BODY` is the sea.
  glow: { dark: rgba('#a39b8c', 0.3), light: rgba('#8b8373', 0.3) },
  land: { dark: rgba('#24211c', 1), light: rgba('#d3cbba', 1) },
  grid: {
    dark: rgba('#a39b8c', 0.07),
    light: rgba('#6d6659', 0.12),
    far: 0.35,
  },
  dots: { dark: rgba('#a39b8c', 0.2), light: rgba('#6d6659', 0.25) },
  // The radar image brings its own colors.
  radar: { dark: rgba('#ffffff', 0.88), light: rgba('#ffffff', 0.75) },
  coast: {
    dark: rgba('#6b665b', 0.85),
    light: rgba('#7d7566', 0.9),
    far: 0.16,
  },
  routes: {
    dark: rgba('#a39b8c', 0.34),
    light: rgba('#6d6659', 0.36),
    far: 0,
  },
  cities: { dark: rgba('#fbecd2', 0.95), light: rgba('#8a5a1c', 0.9) },
};
const BODY = { dark: rgba('#191713', 0.96), light: rgba('#e9e3d7', 0.9) };

const NEWS = {
  dark: rgba('#f2c94c', 1),
  light: rgba('#c98a00', 1),
  size: 7.5,
  touch: 10,
  shape: 'dot',
};

/** Sizes are CSS pixels across, `touch` where fingers do the clicking. */
const MARKERS = {
  fires: {
    dark: rgba('#d8d2c6', 0.6),
    light: rgba('#5d564a', 0.6),
    size: 2.6,
    touch: 4,
    shape: 'dot',
  },
  flights: {
    dark: rgba('#c97a68', 0.85),
    light: rgba('#a8503c', 0.85),
    size: 5,
    touch: 4.5,
    shape: 'arrow',
  },
  satellites: {
    dark: rgba('#5f9dc8', 0.95),
    light: rgba('#3f7ba3', 0.95),
    size: 16,
    touch: 17,
    shape: 'satellite',
  },
  news: NEWS,
  // News dots drawn again, larger: under the mouse, just left, and clicked.
  left: NEWS,
  hovered: NEWS,
  picked: { ...NEWS, dark: rgba('#ffdc73', 1), light: rgba('#b87a00', 1) },
  selected: {
    dark: rgba('#ffffff', 1),
    light: rgba('#0b1822', 1),
    size: 26,
    touch: 28,
    shape: 'ring',
  },
};
const EXTRAS = ['left', 'hovered', 'picked', 'selected'];
/** How much larger a news dot grows, and how many milliseconds it takes. */
const SWELL = { left: 0.8, hovered: 0.8, picked: 1.1 };
const SWELL_MS = 220;
/** What is left of the other news dots' strength while one is clicked. */
const DIMMED = 0.4;
/** How often the dot under a still mouse is looked up, in milliseconds. */
const HOVER_EVERY = 120;
/** The Earth soon carries a grown dot off: it stays grown this close, in pixels. */
const HOVER_KEEP = 28;

/** Into the Earth, on the way to another page. */
const DIVE_ZOOM = 3.4;
/** How far the Earth turns its clicked city toward the viewer, 0 to 1. */
const DIVE_TURN = 0.55;

/** How close a click or a tap must land, in CSS pixels. */
const CLICK_REACH = 14;
const TAP_REACH = 26;
/** How far a press may wander, in CSS pixels, before it is a drag. */
const DRAG_START = 6;
/** How gradually satellites go behind the Earth, in Earth radii. */
const SATELLITE_FADE = 0.12;
const MAX_TILT = Cesium.Math.toRadians(80);

/** Flight-map arcs between cities, shown with the menu. */
const ROUTES = [
  ['Honolulu', 'Tokyo'],
  ['Honolulu', 'Los Angeles'],
  ['Honolulu', 'Auckland'],
  ['Auckland', 'Santiago'],
  ['Auckland', 'Sydney'],
  ['Suva', 'Papeete'],
  ['Tokyo', 'Sydney'],
  ['Tokyo', 'Singapore'],
  ['Singapore', 'Perth'],
  ['Singapore', 'Mumbai'],
  ['Los Angeles', 'New York'],
  ['Los Angeles', 'Mexico City'],
  ['New York', 'London'],
  ['New York', 'Miami'],
  ['Miami', 'Lisbon'],
  ['Miami', 'São Paulo'],
  ['Miami', 'Bogota'],
  ['Bogota', 'Lima'],
  ['Lima', 'Santiago'],
  ['São Paulo', 'Lagos'],
  ['São Paulo', 'Cape Town'],
  ['London', 'Istanbul'],
  ['Lagos', 'Cairo'],
  ['Cape Town', 'Nairobi'],
  ['Nairobi', 'Mumbai'],
  ['Istanbul', 'Delhi'],
  ['Mumbai', 'Bangkok'],
  ['Cape Town', 'Perth'],
];

/**
 * How finely the globe is drawn, best first: the most pixels per CSS pixel,
 * and samples per pixel for smooth edges. Slow computers step down.
 */
const QUALITY = [
  { ratio: 1.5, touchRatio: 2, samples: 4 },
  { ratio: 1.25, touchRatio: 1.5, samples: 2 },
  { ratio: 1, touchRatio: 1.25, samples: 2 },
  { ratio: 0.8, touchRatio: 1, samples: 2 },
];
/** Frames slower than this, in milliseconds, are worth a step down. */
const SLOW_FRAME = 24;
const FRAMES_PER_CHECK = 45;

/** Muted radar colors, by heaviness of rain: red, green, blue, opacity. */
const RAIN_COLORS = [
  [0, [88, 122, 150, 90]],
  [0.3, [70, 132, 184, 175]],
  [0.5, [80, 156, 98, 205]],
  [0.65, [92, 150, 80, 210]],
  [0.77, [206, 164, 72, 230]],
  [0.95, [190, 70, 54, 245]],
  [1, [160, 70, 120, 250]],
];

/** Shared by every part; see `toCanvas` in shaders.js. */
const CROP = new Cesium.Cartesian4(1, 1, 0, 0);

function appearance(
  look,
  vertexShaderSource,
  fragmentShaderSource,
  cullBack = false,
) {
  const result = new Cesium.Appearance({
    // Drawn in the order added and blended here, not by Cesium's
    // order-independent pass, which would average the colors.
    translucent: false,
    renderState: {
      depthTest: { enabled: false },
      cull: { enabled: cullBack },
      blending: Cesium.BlendingState.ALPHA_BLEND,
    },
    vertexShaderSource,
    fragmentShaderSource,
  });
  result.uniforms = {
    u_color: look.dark,
    u_far: look.far ?? 0,
    u_pixelRatio: 1,
    u_crop: CROP,
  };
  result.look = look;
  return result;
}

const attribute = (values, componentsPerAttribute) =>
  new Cesium.GeometryAttribute({
    componentDatatype: Cesium.ComponentDatatype.fromTypedArray(values),
    componentsPerAttribute,
    values,
  });

const primitive = (geometryInstances, look) =>
  new Cesium.Primitive({
    geometryInstances,
    appearance: look,
    asynchronous: false,
    allowPicking: false,
    compressVertices: false,
  });

/** Lines of [lon, lat, lon, lat, ...] degrees, `width` CSS pixels wide. */
function lines(polylines, width, look) {
  const position = [];
  const otherEnd = [];
  const side = [];
  const indices = [];
  for (const degreesList of polylines) {
    const points = Cesium.Cartesian3.fromDegreesArray(degreesList).map(
      ({ x, y, z }) => [x, y, z],
    );
    for (let i = 1; i < points.length; i += 1) {
      const [from, to] = [points[i - 1], points[i]];
      const first = side.length;
      position.push(...from, ...from, ...to, ...to);
      otherEnd.push(...to, ...to, ...from, ...from);
      // Seen from the far end, left and right swap.
      side.push(1, -1, -1, 1);
      indices.push(
        first,
        first + 1,
        first + 2,
        first + 2,
        first + 1,
        first + 3,
      );
    }
  }
  const geometry = new Cesium.Geometry({
    attributes: {
      position: attribute(new Float64Array(position), 3),
      otherEnd: attribute(new Float32Array(otherEnd), 3),
      side: attribute(new Float32Array(side), 1),
    },
    indices: new Uint32Array(indices),
    primitiveType: Cesium.PrimitiveType.TRIANGLES,
    boundingSphere: new Cesium.BoundingSphere(Cesium.Cartesian3.ZERO, RADIUS),
  });
  const result = appearance(look, LINE_VS, LINE_FS);
  result.uniforms.u_width = width;
  return primitive(new Cesium.GeometryInstance({ geometry }), result);
}

/** @param {Array<[number, number, number]>} points Longitude, latitude, CSS pixels. */
function dots(points, look) {
  const positions = Cesium.Cartesian3.fromDegreesArray(
    points.flatMap(([lon, lat]) => [lon, lat]),
  );
  const geometry = new Cesium.Geometry({
    attributes: {
      position: attribute(
        new Float64Array(positions.flatMap(({ x, y, z }) => [x, y, z])),
        3,
      ),
      dotSize: attribute(new Float32Array(points.map(([, , size]) => size)), 1),
    },
    primitiveType: Cesium.PrimitiveType.POINTS,
    boundingSphere: new Cesium.BoundingSphere(Cesium.Cartesian3.ZERO, RADIUS),
  });
  return primitive(
    new Cesium.GeometryInstance({ geometry }),
    appearance(look, POINT_VS, POINT_FS),
  );
}

/** A shell around the Earth, shaded by how close each ray passes its edge. */
function glow() {
  const geometry = new Cesium.SphereGeometry({
    radius: RADIUS * GLOW_REACH,
    vertexFormat: Cesium.VertexFormat.POSITION_ONLY,
  });
  return primitive(
    new Cesium.GeometryInstance({ geometry }),
    appearance(
      LOOKS.glow,
      GLOW_VS,
      glowFragmentShader(RADIUS, GLOW_REACH, RING),
      true,
    ),
  );
}

function gridLines() {
  const result = [];
  const steps = Array.from({ length: 91 }, (_, i) => i * 4 - 180);
  for (let lon = -180; lon < 180; lon += 20)
    result.push(
      steps.filter((s) => Math.abs(s) <= 80).flatMap((lat) => [lon, lat]),
    );
  for (let lat = -80; lat <= 80; lat += 20)
    result.push(steps.flatMap((lon) => [lon, lat]));
  return result;
}

const degrees = (packed) => packed / 100;

/** The shores, without the map's own edges at 180 degrees and the pole. */
function coastlines() {
  const result = [];
  for (const ring of data.shores) {
    let line = [];
    for (let i = 0; i < ring.length; i += 2) {
      const onEdge =
        i > 0 &&
        ((Math.abs(ring[i]) === 18000 && ring[i] === ring[i - 2]) ||
          (ring[i + 1] < -8990 && ring[i - 1] < -8990));
      if (onEdge) {
        if (line.length > 2) result.push(line);
        line = [];
      }
      line.push(degrees(ring[i]), degrees(ring[i + 1]));
    }
    if (line.length > 2) result.push(line);
  }
  return result;
}

function landPoints() {
  const points = [];
  for (let i = 0; i < data.landDots.length; i += 2)
    points.push([
      degrees(data.landDots[i]),
      degrees(data.landDots[i + 1]),
      1.7,
    ]);
  return points;
}

/** The shortest ways over the ground between the cities of `ROUTES`. */
function routeLines() {
  const placeOf = (name) => {
    const [, lon, lat] = PLACES.find(([place]) => place === name);
    return Cesium.Cartographic.fromDegrees(lon, lat);
  };
  return ROUTES.map(([from, to]) => {
    const way = new Cesium.EllipsoidGeodesic(placeOf(from), placeOf(to));
    return Array.from({ length: 49 }, (_, i) => {
      const at = way.interpolateUsingFraction(i / 48);
      return [at.longitude, at.latitude].map(Cesium.Math.toDegrees);
    }).flat();
  });
}

function cityPoints() {
  const points = [];
  for (let i = 0; i < data.cities.length; i += 3) {
    // Larger population class, larger light.
    const size = 0.7 + 2.6 * (data.cities[i + 2] / 14) ** 3;
    points.push([degrees(data.cities[i]), degrees(data.cities[i + 1]), size]);
  }
  return points;
}

/** Look at the Earth's center from above a place, north up. */
function placeCamera(camera, longitude, latitude, distance) {
  const x = Math.cos(longitude);
  const y = Math.sin(longitude);
  const cos = Math.cos(latitude);
  const sin = Math.sin(latitude);
  camera.setView({
    destination: new Cesium.Cartesian3(
      distance * cos * x,
      distance * cos * y,
      distance * sin,
    ),
    orientation: {
      direction: new Cesium.Cartesian3(-cos * x, -cos * y, -sin),
      up: new Cesium.Cartesian3(-sin * x, -sin * y, cos),
    },
  });
}

/**
 * How heavy the rain of one of NOAA's radar colors is, 0 to 1. Its scale runs
 * grey, cyan, blue, green, yellow, red, purple and white.
 */
function rainOf(red, green, blue) {
  const high = Math.max(red, green, blue);
  const spread = high - Math.min(red, green, blue);
  if (spread < high * 0.3) return high > 200 ? 1 : 0.08;
  let hue;
  if (high === red) hue = ((green - blue) / spread) * 60;
  else if (high === green) hue = 120 + ((blue - red) / spread) * 60;
  else hue = 240 + ((red - green) / spread) * 60;
  if (hue < 0) hue += 360;
  if (hue > 245) return 1;
  if (hue > 160) return 0.2 + ((hue - 160) / 85) * 0.2;
  return 0.45 + ((160 - hue) / 160) * 0.5;
}

/** The muted color of a heaviness of rain, 0 to 1. */
function rainColor(rain) {
  const next = Math.max(
    1,
    RAIN_COLORS.findIndex(([at]) => at >= rain),
  );
  const [from, low] = RAIN_COLORS[next - 1];
  const [to, high] = RAIN_COLORS[next];
  const share = (rain - from) / (to - from);
  return low.map((value, i) => value + (high[i] - value) * share);
}

/** NOAA's radar image, recolored to sit quietly on this globe. */
function rainPicture(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4)
    if (pixels.data[i + 3])
      pixels.data.set(rainColor(rainOf(...pixels.data.subarray(i, i + 3))), i);
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** The land, white on nothing, as a map of the whole Earth. */
function landPicture() {
  const canvas = document.createElement('canvas');
  canvas.width = innerWidth < 768 ? 2048 : 4096;
  canvas.height = canvas.width / 2;
  const context = canvas.getContext('2d');
  context.scale(canvas.width / 360, -canvas.height / 180);
  context.translate(180, -90);
  context.beginPath();
  for (const ring of data.shores) {
    context.moveTo(degrees(ring[0]), degrees(ring[1]));
    for (let i = 2; i < ring.length; i += 2)
      context.lineTo(degrees(ring[i]), degrees(ring[i + 1]));
  }
  context.fillStyle = '#fff';
  context.fill('evenodd');
  return canvas;
}

const WHOLE_EARTH = { west: -180, south: -90, east: 180, north: 90 };

/** A picture laid on the near side of the Earth. */
function picture(image, { west, south, east, north }, look) {
  const style = appearance(look, PICTURE_VS, PICTURE_FS);
  style.material = Cesium.Material.fromType('Image', { image });
  const geometry = new Cesium.RectangleGeometry({
    rectangle: Cesium.Rectangle.fromDegrees(west, south, east, north),
    vertexFormat: Cesium.VertexFormat.POSITION_AND_ST,
    granularity: Cesium.Math.toRadians(1),
  });
  return primitive(new Cesium.GeometryInstance({ geometry }), style);
}

/**
 * The hologram Earth and its live markers, on God's Eye View's own Cesium
 * viewer.
 * @param {number} share How much of the container's height the Earth fills.
 * @param {(record: object|null) => void} onPick A clicked marker's record.
 */
export function createGlobe({
  container,
  creditContainer,
  share,
  theme,
  background,
  onPick,
  onFrame,
}) {
  // Only the part of the square that shows: the rest would be drawn in vain.
  const view = document.createElement('div');
  view.className = 'globe-view';
  container.append(view);
  const viewer = createApplicationViewer({ container: view, creditContainer });
  const { scene, camera } = viewer;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // God's Eye View's viewer starts with its realistic sky; this page is plain.
  scene.skyBox.show = false;
  scene.skyAtmosphere.show = false;
  scene.sun.show = false;
  scene.moon.show = false;
  scene.fog.enabled = false;
  scene.screenSpaceCameraController.enableInputs = false;
  viewer.useBrowserRecommendedResolution = false;

  /** Primitives by name, each kept at its place in the drawing order. */
  const order = [...Object.keys(LOOKS), ...Object.keys(MARKERS)];
  const slots = new Map(
    order.map((name) => [
      name,
      scene.primitives.add(new Cesium.PrimitiveCollection()),
    ]),
  );
  const drawn = new Map();
  const markers = new Map();
  let menuOpen = false;
  const touch = matchMedia('(pointer: coarse)');

  function paint(name) {
    const layer = drawn.get(name);
    if (!layer) return;
    const { uniforms, look } = layer.appearance;
    uniforms.u_color = look[theme];
    if (name === 'glow') uniforms.u_body = BODY[theme];
    if ('u_light' in uniforms) uniforms.u_light = theme === 'dark' ? 1 : 0;
  }
  function reveal() {
    for (const [name, slot] of slots) {
      if (name in MARKERS || name === 'radar') slot.show = !menuOpen;
      if (name === 'cities' || name === 'routes') slot.show = menuOpen;
    }
  }
  function draw(name, layer) {
    slots.get(name).removeAll();
    drawn.delete(name);
    if (!layer) return;
    slots.get(name).add(layer);
    drawn.set(name, layer);
    paint(name);
  }

  draw('glow', glow());
  draw('grid', lines(gridLines(), 0.8, LOOKS.grid));
  draw('land', picture(landPicture(), WHOLE_EARTH, LOOKS.land));
  draw('dots', dots(landPoints(), LOOKS.dots));
  draw('coast', lines(coastlines(), 0.9, LOOKS.coast));
  draw('routes', lines(routeLines(), 0.8, LOOKS.routes));
  draw('cities', dots(cityPoints(), LOOKS.cities));
  reveal();

  function setTheme(next, color) {
    theme = next;
    scene.backgroundColor = Cesium.Color.fromCssColorString(color);
    for (const name of drawn.keys()) paint(name);
  }
  setTheme(theme, background);

  const ageOf = (set) => (performance.now() - set.at) / 1000;

  /**
   * Replace one kind of marker. Each record has a `position` now, and may
   * have a `velocity`, both Earth-fixed: metres and metres a second.
   */
  function setMarkers(name, records) {
    markers.set(name, { records, at: performance.now() });
    if (!records.length) return draw(name, null);
    const look = MARKERS[name];
    const geometry = new Cesium.Geometry({
      attributes: {
        position: attribute(
          new Float64Array(records.flatMap((r) => r.position)),
          3,
        ),
        velocity: attribute(
          new Float32Array(records.flatMap((r) => r.velocity ?? [0, 0, 0])),
          3,
        ),
      },
      primitiveType: Cesium.PrimitiveType.POINTS,
      boundingSphere: new Cesium.BoundingSphere(
        Cesium.Cartesian3.ZERO,
        RADIUS * 8,
      ),
    });
    const style = appearance(look, markerVertexShader(RADIUS), MARKER_FS);
    Object.assign(style.uniforms, {
      u_size: touch.matches ? look.touch : look.size,
      u_shape: SHAPES[look.shape],
      u_age: 0,
      u_light: 1,
      u_fade: records[0].tag === 'Satellite' ? SATELLITE_FADE : 0,
    });
    draw(name, primitive(new Cesium.GeometryInstance({ geometry }), style));
  }

  /** Where a record is now, moved on by its speed as the shader does it. */
  function positionNow({ position, velocity }, age, result) {
    if (!velocity) return Cesium.Cartesian3.fromArray(position, 0, result);
    const [x, y, z] = position.map((value, i) => value + velocity[i] * age);
    const scale = Math.hypot(...position) / Math.hypot(x, y, z);
    return Cesium.Cartesian3.fromElements(
      x * scale,
      y * scale,
      z * scale,
      result,
    );
  }

  // --- Where things are on the page ---
  /** The globe's square, and the part of it the canvas covers: CSS pixels. */
  const box = { left: 0, top: 0, size: 0, x: 0, y: 0, width: 0, height: 0 };
  /** The way into the Earth, once a page is chosen: `at` runs 0 to 1. */
  let dive = null;
  function measure() {
    const square = container.getBoundingClientRect();
    // With the menu open on phones the globe is pinned to the screen.
    const pinned = getComputedStyle(container).position === 'fixed';
    const { top, bottom } = pinned
      ? { top: 0, bottom: innerHeight }
      : container.parentElement.getBoundingClientRect();
    const right = document.documentElement.clientWidth;
    // Zoomed in, the Earth fills the screen, past its own square.
    const edge = dive
      ? (value) => value
      : (value) => Math.round(Cesium.Math.clamp(value, 0, square.width));
    const x = edge(-square.left);
    const y = edge((dive ? 0 : top) - square.top);
    Object.assign(box, {
      left: square.left,
      top: square.top,
      size: square.width,
      x,
      y,
      width: Math.max(1, edge(right - square.left) - x),
      height: Math.max(1, edge((dive ? innerHeight : bottom) - square.top) - y),
    });
    Object.assign(view.style, {
      left: `${box.x}px`,
      top: `${box.y}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
  }
  const resized = new ResizeObserver(measure);
  resized.observe(container);
  resized.observe(container.parentElement);
  addEventListener('resize', measure);
  addEventListener('scroll', measure, { passive: true });

  /** The camera: over a place, at a distance, its axes pointing in space. */
  const eye = { distance: 1, sinLon: 0, cosLon: 1, sinLat: 0, cosLat: 1 };
  const distanceForShare = RADIUS / Math.sin(Math.atan(share * HALF_VIEW));
  /** Enlarges the picture: a spot `p` in the square goes to `p * zoom + x`. */
  const lens = { zoom: 1, x: 0, y: 0 };
  /** Where a point shows in the globe's square, CSS pixels from its corner. */
  function project(point, result) {
    const { sinLon, cosLon, sinLat, cosLat } = eye;
    const outward = point.x * cosLon + point.y * sinLon;
    const right = point.y * cosLon - point.x * sinLon;
    const up = point.z * cosLat - outward * sinLat;
    // Toward the camera, from the Earth's center.
    result.toward = outward * cosLat + point.z * sinLat;
    const scale = box.size / 2 / HALF_VIEW / (eye.distance - result.toward);
    result.x = (box.size / 2 + right * scale) * lens.zoom + lens.x;
    result.y = (box.size / 2 - up * scale) * lens.zoom + lens.y;
    return result;
  }

  const point = new Cesium.Cartesian3();
  const spot = { x: 0, y: 0, toward: 0 };
  /** The visible marker nearest a spot in the square, or null. */
  function markerAt(x, y, maximum = CLICK_REACH) {
    let best = null;
    let reach = maximum;
    for (const [name, set] of markers) {
      if (EXTRAS.includes(name)) continue;
      const age = ageOf(set);
      // The rarer markers are easier to hit among thousands of flights.
      const bonus = name === 'flights' || name === 'fires' ? 0 : 5;
      for (const record of set.records) {
        project(positionNow(record, age, point), spot);
        const distance = Math.hypot(spot.x - x, spot.y - y) - bonus;
        if (distance >= reach) continue;
        // Behind the Earth: past the horizon, and within its outline.
        const fromCenter = Math.hypot(
          spot.x - box.size / 2,
          spot.y - box.size / 2,
        );
        const horizon = (RADIUS * RADIUS) / eye.distance;
        if (spot.toward < horizon && fromCenter < (share * box.size) / 2)
          continue;
        best = { name, record, set };
        reach = distance;
      }
    }
    return best;
  }

  function select(found) {
    setMarkers('selected', found ? [found.record] : []);
    if (found) markers.get('selected').at = found.set.at;
    swell('picked', found?.name === 'news' ? found.record : null);
  }

  // --- News dots that grow ---
  /** Each one's dot, how far grown (0 to 1), and whether it is growing. */
  const swells = new Map(
    Object.keys(SWELL).map((name) => [
      name,
      { record: null, amount: 0, grow: false },
    ]),
  );
  /** Grow a dot, or with null let the one there shrink away. */
  function swell(name, record, amount = 0) {
    const state = swells.get(name);
    state.grow = Boolean(record) && name !== 'left';
    if (!record || record === state.record) return;
    Object.assign(state, { record, amount });
    setMarkers(name, [record]);
  }
  function hoverNews(record) {
    const { record: last, amount } = swells.get('hovered');
    if (record && last && record !== last) swell('left', last, amount);
    swell('hovered', record);
  }
  /** The marker under the mouse, or the grown dot that just slipped from it. */
  function underMouse(x, y, reach) {
    const found = markerAt(x, y, reach);
    const { record, grow } = swells.get('hovered');
    if (found || !grow) return found;
    project(positionNow(record, 0, point), spot);
    return Math.hypot(spot.x - x, spot.y - y) < HOVER_KEEP
      ? { name: 'news', record, set: markers.get('news') }
      : null;
  }
  function growDots(elapsed) {
    const step = reducedMotion.matches ? 1 : elapsed / SWELL_MS;
    for (const [name, state] of swells) {
      if (!state.record) continue;
      state.amount = Cesium.Math.clamp(
        state.amount + (state.grow ? step : -step),
        0,
        1,
      );
      if (!state.grow && !state.amount) {
        state.record = null;
        setMarkers(name, []);
        continue;
      }
      const look = MARKERS[name];
      const eased = state.amount * state.amount * (3 - 2 * state.amount);
      drawn.get(name).appearance.uniforms.u_size =
        (touch.matches ? look.touch : look.size) * (1 + SWELL[name] * eased);
    }
    const news = drawn.get('news')?.appearance.uniforms;
    if (news) {
      const { amount } = swells.get('picked');
      news.u_color = NEWS[theme].withAlpha(1 - (1 - DIMMED) * amount);
    }
  }

  const { canvas } = scene;
  // --- Turning it by hand, on top of its own turning ---
  // Caught before Cesium's own handlers, which would keep fingers from
  // scrolling the page.
  const listen = (type, handler) =>
    container.addEventListener(
      type,
      (event) => {
        if (event.target !== canvas) return;
        event.stopPropagation();
        handler(event);
      },
      { capture: true },
    );
  for (const type of ['touchstart', 'touchmove', 'touchend', 'wheel'])
    container.addEventListener(type, (event) => event.stopPropagation(), {
      capture: true,
      passive: true,
    });
  let turned = 0;
  let latitude = START_LATITUDE;
  /** The press under way: where it is now, and whether it became a drag. */
  let press = null;
  listen('pointerdown', (event) => {
    if (menuOpen || !event.isPrimary || event.button) return;
    press = { x: event.clientX, y: event.clientY, dragging: false };
  });
  listen('pointermove', (event) => {
    if (event.pointerType === 'mouse')
      hover = [event.offsetX + box.x, event.offsetY + box.y];
    if (!press || !event.isPrimary) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.dragging) {
      if (Math.hypot(dx, dy) < DRAG_START) return;
      press.dragging = true;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    }
    press.x = event.clientX;
    press.y = event.clientY;
    // The ground in the middle of the globe keeps up with the finger.
    const radius = (share * box.size) / 2;
    turned -= dx / radius / Math.max(Math.cos(latitude), 0.4);
    latitude = Cesium.Math.clamp(latitude + dy / radius, -MAX_TILT, MAX_TILT);
  });
  const release = () => {
    // The click that ends a drag comes right after, and is not a click.
    if (press?.dragging) setTimeout(() => (press = null));
    else press = null;
    canvas.style.cursor = 'grab';
  };
  listen('pointerup', release);
  listen('pointercancel', release);
  listen('click', (event) => {
    if (menuOpen || press?.dragging) return;
    const reach = event.pointerType === 'touch' ? TAP_REACH : CLICK_REACH;
    const found = underMouse(
      event.offsetX + box.x,
      event.offsetY + box.y,
      reach,
    );
    select(found);
    onPick(found && { kind: found.name, ...found.record });
  });
  /** Where the mouse is over the globe, and when that was last looked up. */
  let hover = null;
  let hoverAt = 0;
  listen('pointerleave', () => {
    hover = null;
    hoverNews(null);
  });

  // --- Keeping it smooth ---
  let quality = -1;
  function setQuality(next) {
    quality = next;
    const { ratio, touchRatio, samples } = QUALITY[next];
    const most = touch.matches ? touchRatio : ratio;
    viewer.resolutionScale = Math.min(1, most / devicePixelRatio);
    // Fine pixels need fewer samples each.
    scene.msaaSamples = Math.min(devicePixelRatio, most) >= 1.5 ? 2 : samples;
  }
  setQuality(0);
  const pace = { last: 0, frames: [], before: Infinity, done: false };
  /** Lowers the quality while frames are slow and doing so helps. */
  function watchPace(now) {
    const took = now - pace.last;
    pace.last = now;
    // Not pauses: a hidden tab, a script loading.
    if (pace.done || dive || took > 400) return;
    pace.frames.push(took);
    if (pace.frames.length < FRAMES_PER_CHECK) return;
    const typical = pace.frames.sort((a, b) => a - b)[FRAMES_PER_CHECK >> 1];
    pace.frames = [];
    // Screens faster than this gain nothing from a globe this slow.
    if (typical < 11) viewer.targetFrameRate = 75;
    if (typical > pace.before * 0.92) {
      // The last step did not help: something else sets the pace.
      setQuality(quality - 1);
      pace.done = true;
    } else if (typical > SLOW_FRAME && quality < QUALITY.length - 1) {
      pace.before = typical;
      setQuality(quality + 1);
    } else pace.before = Infinity;
  }
  // Scrolled out of sight, it rests.
  new IntersectionObserver(([entry]) => {
    viewer.useDefaultRenderLoop = entry.isIntersecting;
  }).observe(container);

  measure();
  /** Turns the clicked city toward the viewer and enlarges the picture on it. */
  function followDive(now, place) {
    const at = Cesium.Math.clamp((now - dive.since) / dive.duration, 0, 1);
    const eased = at * at * (3 - 2 * at);
    const { lon, lat } = dive;
    const turn = Cesium.Math.negativePiToPi(lon - place.longitude) * DIVE_TURN;
    place.longitude += turn * eased;
    place.latitude += (lat - place.latitude) * DIVE_TURN * eased;
    return eased;
  }
  function focus(eased) {
    Object.assign(lens, { zoom: 1, x: 0, y: 0 });
    if (!dive) return;
    const { x, y } = project(dive.ground, spot);
    const zoom = DIVE_ZOOM ** eased;
    // The city drifts to the middle of the screen.
    const middleX = box.x + box.width / 2;
    const middleY = box.y + box.height / 2;
    lens.x = x + (middleX - x) * eased - x * zoom;
    lens.y = y + (middleY - y) * eased - y * zoom;
    lens.zoom = zoom;
  }

  const start = performance.now();
  let lastFrame = start;
  scene.preUpdate.addEventListener(() => {
    const now = performance.now();
    watchPace(now);
    // Moving the camera east carries the surface right to left.
    const turns = reducedMotion.matches
      ? 0
      : (now - start) / 1000 / SECONDS_PER_TURN;
    const place = {
      longitude: START_LONGITUDE + (turns % 1) * Cesium.Math.TWO_PI + turned,
      latitude,
    };
    const eased = dive ? followDive(now, place) : 0;
    const { longitude } = place;
    growDots(now - lastFrame);
    lastFrame = now;

    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    placeCamera(camera, longitude, place.latitude, distanceForShare);
    Object.assign(eye, {
      distance: distanceForShare,
      sinLon: Math.sin(longitude),
      cosLon: Math.cos(longitude),
      sinLat: Math.sin(place.latitude),
      cosLat: Math.cos(place.latitude),
    });
    focus(eased);
    const halfHeight = Math.tan(camera.frustum.fovy / 2) / HALF_VIEW;
    const halfWidth = halfHeight * camera.frustum.aspectRatio;
    const size = box.size * lens.zoom;
    CROP.x = (halfWidth * size) / box.width;
    CROP.y = (halfHeight * size) / box.height;
    CROP.z = (size + 2 * (lens.x - box.x)) / box.width - 1;
    CROP.w = 1 - (size + 2 * (lens.y - box.y)) / box.height;

    const pixelRatio = scene.drawingBufferWidth / clientWidth;
    for (const [name, layer] of drawn) {
      const { uniforms } = layer.appearance;
      // City lights shrink with a phone's smaller Earth.
      uniforms.u_pixelRatio =
        name === 'cities'
          ? pixelRatio * Cesium.Math.clamp(box.size / 1000, 0.55, 1)
          : pixelRatio;
      if (name in MARKERS) uniforms.u_age = ageOf(markers.get(name));
    }
    if (menuOpen) onFrame(now);
    // Again and again: the Earth turns under a still mouse too.
    if (hover && !press?.dragging && now - hoverAt > HOVER_EVERY) {
      hoverAt = now;
      const found = menuOpen ? null : underMouse(...hover);
      canvas.style.cursor = menuOpen ? 'default' : found ? 'pointer' : 'grab';
      hoverNews(found?.name === 'news' ? found.record : null);
    }
  });

  return {
    setTheme,
    setMarkers,
    clearSelection: () => select(null),
    /** Menu open: city lights in place of the live layers. */
    setMenuOpen(open) {
      menuOpen = open;
      dive = null;
      reveal();
      measure();
    },
    /** Zoom into the Earth at a place on the ground, for `duration` ms. */
    dive(ground, duration) {
      const { longitude, latitude: lat } =
        Cesium.Cartographic.fromCartesian(ground);
      dive = {
        ground,
        lon: longitude,
        lat,
        duration,
        since: performance.now(),
      };
      measure();
    },
    /**
     * A place on the ground: where it is on the screen, and how many seconds
     * until the turning Earth carries it to its edge (`Infinity` at rest).
     * `edge` is 0 at the Earth's outline and grows toward its middle.
     */
    locate(ground, margin = 0) {
      const { x, y, toward } = project(ground, spot);
      const horizon = RADIUS / eye.distance;
      const outward = ground.x * eye.cosLon + ground.y * eye.sinLon;
      const east = ground.y * eye.cosLon - ground.x * eye.sinLon;
      const across = Math.hypot(outward, east) * eye.cosLat;
      const limit =
        ((horizon + margin) * RADIUS - ground.z * eye.sinLat) / across;
      const left =
        Math.atan2(east, outward) + Math.acos(Cesium.Math.clamp(limit, -1, 1));
      return {
        x: box.left + x,
        y: box.top + y,
        edge: toward / RADIUS - horizon,
        seconds: reducedMotion.matches
          ? Infinity
          : (left / Cesium.Math.TWO_PI) * SECONDS_PER_TURN,
      };
    },
    places: PLACES.map(([name, lon, lat]) => ({
      name,
      ground: Cesium.Cartesian3.fromDegrees(lon, lat),
    })),
    /** @param {{image: HTMLImageElement, bounds: object}|null} radar */
    setRadar(radar) {
      if (!radar) return draw('radar', null);
      draw(
        'radar',
        picture(rainPicture(radar.image), radar.bounds, LOOKS.radar),
      );
    },
  };
}
