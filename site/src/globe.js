import * as Cesium from 'cesium';
import { createApplicationViewer } from '../../src/render/cesium/applicationViewer.js';
import data from './globeData.json';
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
  cities: { dark: rgba('#fbecd2', 0.95), light: rgba('#8a5a1c', 0.9) },
};
const BODY = { dark: rgba('#191713', 0.96), light: rgba('#e9e3d7', 0.9) };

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
  news: {
    dark: rgba('#f2c94c', 1),
    light: rgba('#c98a00', 1),
    size: 7.5,
    touch: 10,
    shape: 'dot',
  },
  selected: {
    dark: rgba('#ffffff', 1),
    light: rgba('#0b1822', 1),
    size: 26,
    touch: 28,
    shape: 'ring',
  },
};
/** How close a click or a tap must land, in CSS pixels. */
const CLICK_REACH = 14;
const TAP_REACH = 26;
/** How far a press may wander, in CSS pixels, before it is a drag. */
const DRAG_START = 6;
/** How gradually satellites go behind the Earth, in Earth radii. */
const SATELLITE_FADE = 0.12;
const MAX_TILT = Cesium.Math.toRadians(80);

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
}) {
  const viewer = createApplicationViewer({ container, creditContainer });
  const { scene, camera } = viewer;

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
      if (name === 'cities') slot.show = menuOpen;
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

  const viewProjection = new Cesium.Matrix4();
  const point = new Cesium.Cartesian3();
  const clip = new Cesium.Cartesian4();
  /** The visible marker nearest a spot on the canvas, or null. */
  function markerAt(x, y, maximum = CLICK_REACH) {
    const { clientWidth, clientHeight } = scene.canvas;
    Cesium.Matrix4.multiply(
      camera.frustum.projectionMatrix,
      camera.viewMatrix,
      viewProjection,
    );
    const eye = camera.positionWC;
    // Points nearer than the horizon are always in view.
    const horizon = Math.sqrt(
      Cesium.Cartesian3.magnitudeSquared(eye) - RADIUS * RADIUS,
    );
    let best = null;
    let reach = maximum;
    for (const [name, set] of markers) {
      if (name === 'selected') continue;
      const age = ageOf(set);
      for (const record of set.records) {
        positionNow(record, age, point);
        Cesium.Cartesian4.fromElements(point.x, point.y, point.z, 1, clip);
        Cesium.Matrix4.multiplyByVector(viewProjection, clip, clip);
        const dx = ((clip.x / clip.w + 1) / 2) * clientWidth - x;
        const dy = ((1 - clip.y / clip.w) / 2) * clientHeight - y;
        // The rarer markers are easier to hit among thousands of flights.
        const distance =
          Math.hypot(dx, dy) - (name === 'flights' || name === 'fires' ? 0 : 5);
        if (distance >= reach) continue;
        const away = Cesium.Cartesian3.distance(eye, point);
        const fromCenter = Math.hypot(
          ((clip.x / clip.w) * clientWidth) / 2,
          ((clip.y / clip.w) * clientHeight) / 2,
        );
        if (away > horizon && fromCenter < (share * clientHeight) / 2) continue;
        best = { name, record, set };
        reach = distance;
      }
    }
    return best;
  }

  function select(found) {
    setMarkers('selected', found ? [found.record] : []);
    if (found) markers.get('selected').at = found.set.at;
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
    if (event.pointerType === 'mouse') hover = [event.offsetX, event.offsetY];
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
    const radius = (share * canvas.clientHeight) / 2;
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
    const found = markerAt(event.offsetX, event.offsetY, reach);
    select(found);
    onPick(found && { kind: found.name, ...found.record });
  });
  let hover = null;
  listen('pointerleave', () => (hover = null));

  const start = performance.now();
  scene.preUpdate.addEventListener(() => {
    // Moving the camera east carries the surface right to left.
    const turns = (performance.now() - start) / 1000 / SECONDS_PER_TURN;
    const longitude =
      START_LONGITUDE + (turns % 1) * Cesium.Math.TWO_PI + turned;

    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const angle = Math.atan(share * Math.tan(camera.frustum.fovy / 2));
    placeCamera(camera, longitude, latitude, RADIUS / Math.sin(angle));

    const pixelRatio = scene.drawingBufferWidth / clientWidth;
    for (const [name, layer] of drawn) {
      const { uniforms } = layer.appearance;
      uniforms.u_pixelRatio = pixelRatio;
      if (name in MARKERS) uniforms.u_age = ageOf(markers.get(name));
    }
    if (hover && !press?.dragging) {
      canvas.style.cursor = menuOpen
        ? 'default'
        : markerAt(...hover)
          ? 'pointer'
          : 'grab';
      hover = null;
    }
  });

  return {
    setTheme,
    setMarkers,
    clearSelection: () => select(null),
    /** Menu open: city lights in place of the live layers. */
    setMenuOpen(open) {
      menuOpen = open;
      reveal();
    },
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
