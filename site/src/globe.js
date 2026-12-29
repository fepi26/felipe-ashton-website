import * as Cesium from 'cesium';
import { createApplicationViewer } from '../../src/render/cesium/applicationViewer.js';
import data from './globeData.json';
import {
  GLOW_VS,
  glowFragmentShader,
  LINE_FS,
  LINE_VS,
  POINT_FS,
  POINT_VS,
} from './shaders.js';

const SECONDS_PER_TURN = 90;
const CAMERA_LATITUDE = Cesium.Math.toRadians(18);
const START_LONGITUDE = Cesium.Math.toRadians(-60);
const RADIUS = Cesium.Ellipsoid.WGS84.maximumRadius;
/** How far out the rim's glow reaches, in Earth radii. */
const GLOW_REACH = 1.2;

const rgba = (css, alpha) =>
  Cesium.Color.fromCssColorString(css).withAlpha(alpha);
const CLEAR = rgba('#fff', 0);

/** Each part's color on white and on black, and its strength on the far side. */
const LOOKS = {
  grid: { day: rgba('#5f8ba6', 0.24), night: rgba('#8fd0f5', 0.17), far: 0.35 },
  coast: { day: rgba('#0b1822', 0.92), night: rgba('#b4e2fb', 0.9), far: 0.16 },
  land: { day: rgba('#24465a', 0.62), night: rgba('#6db7e0', 0.42), far: 0 },
  cities: { day: CLEAR, night: rgba('#f2faff', 0.95), far: 0 },
  glow: { day: rgba('#7cc4ee', 0.62), night: rgba('#58b4ea', 0.75), far: 1 },
};

/** Globe width on screen, in CSS pixels. */
const globeDiameter = (width, height) =>
  width < 768
    ? Math.min(width * 0.8, height * 0.5)
    : Math.min(width * 0.3, height * 0.6);

function appearance(
  look,
  night,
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
    u_color: night ? look.night : look.day,
    u_far: look.far,
    u_pixelRatio: 1,
  };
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
function lines(polylines, width, look, night) {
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
  const result = appearance(look, night, LINE_VS, LINE_FS);
  result.uniforms.u_width = width;
  return primitive(new Cesium.GeometryInstance({ geometry }), result);
}

/** @param {Array<[number, number, number]>} points Longitude, latitude, CSS pixels. */
function dots(points, look, night) {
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
    appearance(look, night, POINT_VS, POINT_FS),
  );
}

/** A shell around the Earth, shaded by how close each ray passes its edge. */
function glow(night) {
  const geometry = new Cesium.SphereGeometry({
    radius: RADIUS * GLOW_REACH,
    vertexFormat: Cesium.VertexFormat.POSITION_ONLY,
  });
  return primitive(
    new Cesium.GeometryInstance({ geometry }),
    appearance(
      LOOKS.glow,
      night,
      GLOW_VS,
      glowFragmentShader(RADIUS, GLOW_REACH),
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

/** The hologram Earth, on God's Eye View's own Cesium viewer. */
export function createGlobe({ container, creditContainer, night }) {
  const viewer = createApplicationViewer({ container, creditContainer });
  const { scene, camera } = viewer;

  // God's Eye View's viewer starts with its realistic sky; this page is plain.
  scene.skyBox.show = false;
  scene.skyAtmosphere.show = false;
  scene.sun.show = false;
  scene.moon.show = false;
  scene.fog.enabled = false;
  scene.backgroundColor = night ? Cesium.Color.BLACK : Cesium.Color.WHITE;
  scene.screenSpaceCameraController.enableInputs = false;
  viewer.useBrowserRecommendedResolution = false;

  const coasts = data.coastlines.map((line) => line.map(degrees));
  const layers = [
    glow(night),
    lines(gridLines(), 0.8, LOOKS.grid, night),
    dots(landPoints(), LOOKS.land, night),
    lines(coasts, 0.9, LOOKS.coast, night),
    dots(cityPoints(), LOOKS.cities, night),
  ];
  for (const layer of layers) scene.primitives.add(layer);

  const start = performance.now();
  scene.preUpdate.addEventListener(() => {
    // Moving the camera east carries the surface right to left.
    const turns = (performance.now() - start) / 1000 / SECONDS_PER_TURN;
    const longitude = START_LONGITUDE + (turns % 1) * Cesium.Math.TWO_PI;

    const { clientWidth, clientHeight } = scene.canvas;
    if (!clientWidth || !clientHeight) return;
    const share = globeDiameter(clientWidth, clientHeight) / clientHeight;
    const angle = Math.atan(share * Math.tan(camera.frustum.fovy / 2));
    placeCamera(camera, longitude, RADIUS / Math.sin(angle));

    const pixelRatio = scene.drawingBufferWidth / clientWidth;
    for (const layer of layers)
      layer.appearance.uniforms.u_pixelRatio = pixelRatio;
  });
  return viewer;
}
