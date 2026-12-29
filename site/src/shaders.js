/**
 * How squarely a surface point faces the camera: 1 at the globe's middle, 0
 * at its edge, negative on the far side.
 */
const FACING = `
float facingOf(vec3 positionEC) {
  vec3 centerEC = czm_view[3].xyz;
  return dot(normalize(positionEC - centerEC), -normalize(positionEC));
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
void main() {
  vec4 p = czm_computePosition();
  v_facing = facingOf((czm_modelViewRelativeToEye * p).xyz);
  gl_Position = czm_modelViewProjectionRelativeToEye * p;
  vec4 other = czm_viewProjection * vec4(otherEnd, 1.0);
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
void main() {
  vec4 p = czm_computePosition();
  v_facing = facingOf((czm_modelViewRelativeToEye * p).xyz);
  v_radius = dotSize * u_pixelRatio * 0.5;
  // One pixel over, for the soft edge.
  gl_PointSize = v_radius * 2.0 + 1.0;
  gl_Position = czm_modelViewProjectionRelativeToEye * p;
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
void main() {
  vec4 p = czm_computePosition();
  v_positionEC = (czm_modelViewRelativeToEye * p).xyz;
  gl_Position = czm_modelViewProjectionRelativeToEye * p;
}`;

/** @param {number} radius The Earth's, metres. @param {number} reach In radii. */
export const glowFragmentShader = (radius, reach) => `
uniform vec4 u_color;
in vec3 v_positionEC;
void main() {
  // The closest this pixel's ray comes to the Earth's center, in radii.
  float miss = length(cross(normalize(v_positionEC), czm_view[3].xyz)) / ${radius.toFixed(1)};
  float inside = 0.07 + 0.6 * pow(min(miss, 1.0), 9.0);
  float outside = 0.5 * pow(clamp((${reach.toFixed(3)} - miss) / ${(reach - 1).toFixed(3)}, 0.0, 1.0), 3.0);
  float edge = fwidth(miss);
  float alpha = mix(inside, outside, smoothstep(1.0 - edge, 1.0 + edge, miss));
  out_FragColor = vec4(u_color.rgb, u_color.a * alpha);
}`;
