// GLSL shared by both renderers.

/** Rippling light net: two warped sine lattices, sharpened. ~0..1.5 */
export const CAUSTIC = `
float caustic(vec2 p, float t) {
  vec2 q = p; float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = t * (1.0 - 0.28 * float(i));
    q = p + vec2(cos(k - q.x) + sin(k + q.y), sin(k - q.y) + cos(k + q.x));
    c += 1.0 / length(vec2(p.x / (sin(q.x + k) * 180.0), p.y / (cos(q.y + k) * 180.0)) + 1e-4);
  }
  c = 1.12 - pow(c / 330.0, 1.35);
  return clamp(pow(abs(c), 7.0), 0.0, 1.6);
}`;

export const NOISE = `
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/** Slanted shafts of light below a surface. x and depth in the same units. */
export const SHAFTS = `
float shafts(float x, float depth, float t) {
  float s = x + depth * 0.38;
  float a = vnoise(vec2(s * 0.035 + t * 0.10, 3.0)) * 0.6 + vnoise(vec2(s * 0.09 - t * 0.16, 9.0)) * 0.4;
  return smoothstep(0.50, 0.86, a);
}`;
