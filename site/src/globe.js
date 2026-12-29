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
  RADAR_FS,
  RADAR_VS,
  SHAPES,
} from './shaders.js';

const SECONDS_PER_TURN = 90;
const CAMERA_LATITUDE = Cesium.Math.toRadians(18);
const START_LONGITUDE = Cesium.Math.toRadians(-60);
const RADIUS = Cesium.Ellipsoid.WGS84.maximumRadius;
/** How far out the rim's glow reaches, in Earth radii. */
const GLOW_REACH = 1.2;

const rgba = (css, alpha) =>
  Cesium.Color.fromCssColorString(css).withAlpha(alpha);

/** The ring's size: the height of the International Space Station's orbit. */
const RING = 1 + 420_000 / RADIUS;

/** Each part's color in the dark and light themes, and its far-side strength. */
const LOOKS = {
  grid: {
    dark: rgba('#8fd0f5', 0.17),
    light: rgba('#5f8ba6', 0.24),
    far: 0.35,
  },
  coast: {
    dark: rgba('#b4e2fb', 0.8),
    light: rgba('#0b1822', 0.85),
    far: 0.16,
  },
  land: { dark: rgba('#6db7e0', 0.4), light: rgba('#24465a', 0.5), far: 0 },
  cities: { dark: rgba('#f2faff', 0.95), light: rgba('#1f77a8', 0.9), far: 0 },
  glow: { dark: rgba('#58b4ea', 0.75), light: rgba('#7cc4ee', 0.62), far: 1 },
  radar: { dark: rgba('#a9dcfa', 0.6), light: rgba('#3f8fc0', 0.6), far: 0 },
};
/** What the Earth's body lays over the page behind it. */
const BODY = { dark: rgba('#05080b', 0.55), light: rgba('#ffffff', 0.35) };

const MARKERS = {
  fires: {
    dark: rgba('#d8d2c6', 0.6),
    light: rgba('#5d564a', 0.6),
    size: 2.6,
    shape: 'dot',
  },
  cameras: {
    dark: rgba('#f1ece2', 0.85),
    light: rgba('#3a352d', 0.8),
    size: 4,
    shape: 'square',
  },
  flights: {
    dark: rgba('#7cc8f5', 0.95),
    light: rgba('#1c78ad', 0.95),
    size: 5.5,
    shape: 'arrow',
  },
  satellites: {
    dark: rgba('#4d8fbd', 0.9),
    light: rgba('#6fa3c4', 0.95),
    size: 4.5,
    shape: 'dot',
  },
  news: {
    dark: rgba('#f2c94c', 1),
    light: rgba('#c98a00', 1),
    size: 7.5,
    shape: 'dot',
  },
  selected: {
    dark: rgba('#ffffff', 1),
    light: rgba('#0b1822', 1),
    size: 20,
    shape: 'ring',
  },
};
/** How close a click must land, in CSS pixels. */
const CLICK_REACH = 14;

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

/** Look at the Earth's center from above a longitude, north up. */
function placeCamera(camera, longitude, distance) {
  const x = Math.cos(longitude);
  const y = Math.sin(longitude);
  const cos = Math.cos(CAMERA_LATITUDE);
  const sin = Math.sin(CAMERA_LATITUDE);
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

/** NOAA's radar image with the strength of the rain as its opacity. */
function rainStrength(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4)
    if (pixels.data[i + 3])
      pixels.data[i + 3] = 50 + 205 * rainOf(...pixels.data.subarray(i, i + 3));
  context.putImageData(pixels, 0, 0);
  return canvas;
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
  const order = [
    'glow',
    'grid',
    'land',
    'radar',
    'coast',
    'cities',
    ...Object.keys(MARKERS),
  ];
  const slots = new Map(
    order.map((name) => [
      name,
      scene.primitives.add(new Cesium.PrimitiveCollection()),
    ]),
  );
  const drawn = new Map();
  const markers = new Map();
  let menuOpen = false;

  function paint(name) {
    const layer = drawn.get(name);
    if (!layer) return;
    const { uniforms, look } = layer.appearance;
    uniforms.u_color = look[theme];
    if (name === 'glow') uniforms.u_body = BODY[theme];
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

  const coasts = data.coastlines.map((line) => line.map(degrees));
  draw('glow', glow());
  draw('grid', lines(gridLines(), 0.8, LOOKS.grid));
  draw('land', dots(landPoints(), LOOKS.land));
  draw('coast', lines(coasts, 0.9, LOOKS.coast));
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
      u_size: look.size,
      u_shape: SHAPES[look.shape],
      u_age: 0,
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
  function markerAt(x, y) {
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
    let reach = CLICK_REACH;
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
  canvas.addEventListener('click', (event) => {
    if (menuOpen) return;
    const found = markerAt(event.offsetX, event.offsetY);
    select(found);
    onPick(found && { kind: found.name, ...found.record });
  });
  let hover = null;
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') hover = [event.offsetX, event.offsetY];
  });
  canvas.addEventListener('pointerleave', () => (hover = null));

  const start = performance.now();
  scene.preUpdate.addEventListener(() => {
    // Moving the camera east carries the surface right to left.
    const turns = (performance.now() - start) / 1000 / SECONDS_PER_TURN;
    const longitude = START_LONGITUDE + (turns % 1) * Cesium.Math.TWO_PI;

    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const angle = Math.atan(share * Math.tan(camera.frustum.fovy / 2));
    placeCamera(camera, longitude, RADIUS / Math.sin(angle));

    const pixelRatio = scene.drawingBufferWidth / clientWidth;
    for (const [name, layer] of drawn) {
      const { uniforms } = layer.appearance;
      uniforms.u_pixelRatio = pixelRatio;
      if (name in MARKERS) uniforms.u_age = ageOf(markers.get(name));
    }
    if (hover) {
      canvas.style.cursor =
        !menuOpen && markerAt(...hover) ? 'pointer' : 'default';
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
      const { west, south, east, north } = radar.bounds;
      const style = appearance(LOOKS.radar, RADAR_VS, RADAR_FS);
      style.material = Cesium.Material.fromType('Image', {
        image: rainStrength(radar.image),
      });
      const geometry = new Cesium.RectangleGeometry({
        rectangle: Cesium.Rectangle.fromDegrees(west, south, east, north),
        vertexFormat: Cesium.VertexFormat.POSITION_AND_ST,
        granularity: Cesium.Math.toRadians(1),
      });
      draw(
        'radar',
        primitive(new Cesium.GeometryInstance({ geometry }), style),
      );
    },
  };
}
