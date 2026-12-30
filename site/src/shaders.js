/**
 * How squarely a surface point faces the camera: 1 at the globe's middle, 0
 * at its edge, negative on the far side.
 */
const FACING = `
float facingOf(vec3 positionEC) {
  vec3 centerEC = czm_view[3].xyz;
  return dot(normalize(positionEC - centerEC), -normalize(positionEC));
}`;

/**
 * The canvas holds only the part of the globe's square that is on the screen:
 * scale and offset from Cesium's own projection to it.
 */
const TO_CANVAS = `
uniform vec4 u_crop;
vec4 toCanvas(vec4 clip) {
  return vec4(clip.xy * u_crop.xy + u_crop.zw * clip.w, clip.zw);
}`;

const FRAGMENT_UNIFORMS = `
uniform vec4 u_color;
uniform float u_far;
in float v_facing;
float strength() { return mix(u_far, 1.0, smoothstep(-0.02, 0.12, v_facing)); }`;

/**
 * One quad per line segment. Coastlines turn too sharply for joined corners,
 * which would stretch into spikes. Single precision is a metre or two here,
 * far below a pixel.
 */
export const LINE_VS = `
in vec3 position3DHigh;
in vec3 position3DLow;
in vec3 otherEnd;
in float side;
in float batchId;
uniform float u_pixelRatio;
uniform float u_width;
out float v_facing;
${FACING}
${TO_CANVAS}
void main() {
  vec4 p = czm_computePosition();
  v_facing = facingOf((czm_modelViewRelativeToEye * p).xyz);
  gl_Position = toCanvas(czm_modelViewProjectionRelativeToEye * p);
  vec4 other = toCanvas(czm_viewProjection * vec4(otherEnd, 1.0));
  vec2 along = (other.xy / other.w - gl_Position.xy / gl_Position.w) * czm_viewport.zw;
  float size = length(along);
  vec2 across = size > 0.0 ? vec2(-along.y, along.x) / size : vec2(0.0);
  gl_Position.xy += across * side * u_width * u_pixelRatio / czm_viewport.zw * gl_Position.w;
}`;

export const LINE_FS = `${FRAGMENT_UNIFORMS}
void main() {
  out_FragColor = vec4(u_color.rgb, u_color.a * strength());
}`;

export const POINT_VS = `
in vec3 position3DHigh;
in vec3 position3DLow;
in float dotSize;
in float batchId;
uniform float u_pixelRatio;
out float v_facing;
out float v_radius;
${FACING}
${TO_CANVAS}
void main() {
  vec4 p = czm_computePosition();
  v_facing = facingOf((czm_modelViewRelativeToEye * p).xyz);
  v_radius = dotSize * u_pixelRatio * 0.5;
  // One pixel over, for the soft edge.
  gl_PointSize = v_radius * 2.0 + 1.0;
  gl_Position = toCanvas(czm_modelViewProjectionRelativeToEye * p);
}`;

export const POINT_FS = `${FRAGMENT_UNIFORMS}
in float v_radius;
void main() {
  float fromCenter = length(gl_PointCoord - 0.5) * (v_radius * 2.0 + 1.0);
  float coverage = clamp(v_radius + 0.5 - fromCenter, 0.0, 1.0);
  float alpha = u_color.a * strength() * coverage;
  if (alpha < 0.004) discard;
  out_FragColor = vec4(u_color.rgb, alpha);
}`;

export const GLOW_VS = `
in vec3 position3DHigh;
in vec3 position3DLow;
in float batchId;
out vec3 v_positionEC;
${TO_CANVAS}
void main() {
  vec4 p = czm_computePosition();
  v_positionEC = (czm_modelViewRelativeToEye * p).xyz;
  gl_Position = toCanvas(czm_modelViewProjectionRelativeToEye * p);
}`;

/**
 * The Earth's body, its rim and the thin ring around it.
 * @param {number} radius The Earth's, metres.
 * @param {number} reach How far out the shell reaches, in radii.
 * @param {number} ring The ring's size, in radii.
 */
export const glowFragmentShader = (radius, reach, ring) => `
uniform vec4 u_color;
uniform vec4 u_body;
in vec3 v_positionEC;
void main() {
  // The closest this pixel's ray comes to the Earth's center, in radii.
  float miss = length(cross(normalize(v_positionEC), czm_view[3].xyz)) / ${radius.toFixed(1)};
  float edge = fwidth(miss);
  float outsideEarth = smoothstep(1.0 - edge, 1.0 + edge, miss);
  float inside = 0.07 + 0.6 * pow(min(miss, 1.0), 9.0);
  float outside = 0.25 * pow(clamp((${reach.toFixed(3)} - miss) / ${(reach - 1).toFixed(3)}, 0.0, 1.0), 3.0);
  float line = 1.4 * (1.0 - smoothstep(0.4, 1.4, abs(miss - ${ring.toFixed(3)}) / edge));
  float glow = u_color.a * max(mix(inside, outside, outsideEarth), line);
  float body = u_body.a * (1.0 - outsideEarth) * (1.0 - glow);
  float alpha = glow + body;
  if (alpha < 0.002) discard;
  out_FragColor = vec4((u_color.rgb * glow + u_body.rgb * body) / alpha, alpha);
}`;

export const SHAPES = { dot: 0, arrow: 1, ring: 2, satellite: 3 };

/** Live markers: moved on by their speed, and hidden behind the Earth. */
export const markerVertexShader = (radius) => `
in vec3 position3DHigh;
in vec3 position3DLow;
in vec3 velocity;
in float batchId;
uniform float u_pixelRatio;
uniform float u_size;
uniform float u_age;
// How gradually it goes behind the Earth, in Earth radii.
uniform float u_fade;
flat out vec2 v_heading;
flat out float v_pixels;
flat out float v_visible;
${TO_CANVAS}
void main() {
  vec3 start = position3DHigh + position3DLow;
  vec3 world = normalize(start + velocity * u_age) * length(start);
  vec3 positionEC = (czm_view * vec4(world, 1.0)).xyz;
  vec3 centerEC = czm_view[3].xyz;
  // How far from the Earth's center it is seen, in Earth radii.
  float miss = length(cross(normalize(positionEC), centerEC)) / ${radius.toFixed(1)};
  v_visible = 1.0;
  if (dot(positionEC - centerEC, positionEC) > 0.0)
    v_visible = u_fade > 0.0
      ? smoothstep(1.0 - u_fade, 1.0 + 0.3 * u_fade, miss)
      : step(1.0, miss);
  gl_Position = toCanvas(czm_projection * vec4(positionEC, 1.0));
  vec4 ahead = toCanvas(czm_viewProjection * vec4(world + velocity * 300.0, 1.0));
  vec2 heading = (ahead.xy / ahead.w - gl_Position.xy / gl_Position.w) * czm_viewport.zw;
  v_heading = length(heading) > 0.0 ? normalize(heading) : vec2(0.0, 1.0);
  v_pixels = u_size * u_pixelRatio + 2.0;
  gl_PointSize = v_pixels;
  // Hidden: moved out of the view.
  if (v_visible <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const MARKER_FS = `
uniform vec4 u_color;
uniform float u_shape;
uniform float u_light;
uniform float u_pixelRatio;
flat in vec2 v_heading;
flat in float v_pixels;
flat in float v_visible;
float box(vec2 p, vec2 halfSize) {
  vec2 q = abs(p) - halfSize;
  return max(q.x, q.y);
}
void main() {
  vec3 color = u_color.rgb;
  vec2 p = (gl_PointCoord - 0.5) * vec2(v_pixels, -v_pixels);
  float r = v_pixels * 0.5 - 1.0;
  float d;
  if (u_shape < 0.5) {
    d = length(p) - r;
  } else if (u_shape < 1.5) {
    // A slim arrowhead along the heading.
    float along = dot(p, v_heading);
    float across = abs(dot(p, vec2(-v_heading.y, v_heading.x)));
    d = max(across - (r - along) * 0.3, -along - r * 0.75);
  } else if (u_shape < 2.5) {
    d = abs(length(p) - r + u_pixelRatio) - 0.7 * u_pixelRatio;
  } else {
    // A cabin along the heading, with a solar wing on each side.
    vec2 q = vec2(dot(p, v_heading), abs(dot(p, vec2(-v_heading.y, v_heading.x)))) / r;
    float cabin = box(q, vec2(0.42, 0.17));
    float wings = box(q - vec2(0.0, 0.65), vec2(0.25, 0.31));
    float mast = box(q, vec2(0.05, 0.4));
    if (cabin < wings) color = mix(color, vec3(u_light), 0.55);
    d = min(cabin, min(wings, mast)) * r;
  }
  float alpha = u_color.a * v_visible * clamp(0.5 - d, 0.0, 1.0);
  if (alpha < 0.01) discard;
  out_FragColor = vec4(color, alpha);
}`;

/** A picture laid on the surface: the land, or the rain radar. */
export const PICTURE_VS = `
in vec3 position3DHigh;
in vec3 position3DLow;
in vec2 st;
in float batchId;
out float v_facing;
out vec2 v_st;
${FACING}
${TO_CANVAS}
void main() {
  vec4 p = czm_computePosition();
  v_facing = facingOf((czm_modelViewRelativeToEye * p).xyz);
  v_st = st;
  gl_Position = toCanvas(czm_modelViewProjectionRelativeToEye * p);
}`;

export const PICTURE_FS = `${FRAGMENT_UNIFORMS}
in vec2 v_st;
void main() {
  czm_materialInput materialInput;
  materialInput.s = v_st.s;
  materialInput.st = v_st;
  materialInput.str = vec3(v_st, 0.0);
  czm_material picture = czm_getMaterial(materialInput);
  float alpha = u_color.a * picture.alpha * strength();
  if (alpha < 0.01) discard;
  out_FragColor = vec4(u_color.rgb * picture.diffuse, alpha);
}`;
