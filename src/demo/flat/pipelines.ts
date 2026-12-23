// Post-processing for Option A. The scene is drawn as crisp pixel art; everything soft (bloom, lamp
// light, caustics, sunbeams, grading) is added here at the canvas's full resolution.
import Phaser from 'phaser';
import { CAUSTIC, NOISE, SHAFTS } from '../shared/glsl';

const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
varying vec2 outTexCoord;
`;

const BRIGHT = `${HEAD}
uniform float uThreshold;
void main() {
  vec3 c = texture2D(uMainSampler, outTexCoord).rgb;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.28, l), 1.0);
}`;

const BLUR = `${HEAD}
uniform vec2 uStep;
void main() {
  vec3 c = texture2D(uMainSampler, outTexCoord).rgb * 0.227;
  c += (texture2D(uMainSampler, outTexCoord + uStep * 1.385).rgb + texture2D(uMainSampler, outTexCoord - uStep * 1.385).rgb) * 0.316;
  c += (texture2D(uMainSampler, outTexCoord + uStep * 3.231).rgb + texture2D(uMainSampler, outTexCoord - uStep * 3.231).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}`;

export const MAX_LIGHTS = 8;

const COMPOSITE = `${HEAD}
uniform sampler2D uNear;
uniform sampler2D uWide;
uniform vec4 uView;            // left, top, width, height of the camera in world px
uniform float uTime;
uniform float uSurface;        // world y of the sea surface, or a huge number for none
uniform vec3 uAmbient;
uniform float uBloom;
uniform float uSat;
uniform vec4 uL[${MAX_LIGHTS}]; // world x, y, radius, strength
uniform vec4 uC[${MAX_LIGHTS}]; // rgb, unused
${NOISE}
${CAUSTIC}
${SHAFTS}
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
void main() {
  vec2 uv = outTexCoord;
  vec2 px = 1.0 / uView.zw;
  vec3 c = texture2D(uMainSampler, uv).rgb;
  vec2 w = vec2(uView.x + uv.x * uView.z, uView.y + (1.0 - uv.y) * uView.w);
  // Read the pixel art's own shading as a height map, so lamps catch edges that face them.
  float gx = lum(texture2D(uMainSampler, uv + vec2(px.x, 0.0)).rgb) - lum(texture2D(uMainSampler, uv - vec2(px.x, 0.0)).rgb);
  float gy = lum(texture2D(uMainSampler, uv - vec2(0.0, px.y)).rgb) - lum(texture2D(uMainSampler, uv + vec2(0.0, px.y)).rgb);
  vec2 n = clamp(vec2(gx, gy) * 1.6, -1.0, 1.0);

  float depth = w.y - uSurface;
  float under = step(0.0, depth);
  vec3 light = uAmbient * mix(1.0, mix(1.0, 0.5, clamp(depth / 520.0, 0.0, 1.0)), under);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec2 d = uL[i].xy - w;
    float r = length(d) / max(uL[i].z, 1.0);
    float fall = max(0.0, 1.0 - r); fall *= fall;
    float face = 1.0 + dot(n, d / max(length(d), 1.0)) * 0.9;
    light += uC[i].rgb * uL[i].w * fall * face;
  }
  c *= light;

  if (under > 0.5) {
    float fade = exp(-depth / 135.0);
    float net = caustic(w * 0.052 + vec2(0.0, uTime * 0.12), uTime * 0.75 + 20.0);
    c += (c * 0.55 + vec3(0.02, 0.09, 0.08)) * net * fade * 0.62;
    float beam = shafts(w.x, depth, uTime) * exp(-depth / 230.0) * smoothstep(0.0, 26.0, depth);
    c += vec3(0.62, 0.95, 0.82) * beam * 0.17;
  }

  vec3 bloom = texture2D(uNear, uv).rgb * 0.75 + texture2D(uWide, uv).rgb * 0.95;
  c += bloom * uBloom;
  c = mix(vec3(lum(c)), c, uSat);
  float peak = max(c.r, max(c.g, c.b));               // soft shoulder on the brightest channel keeps lamp colors from bleaching
  c *= peak > 0.72 ? (0.72 + 0.28 * (1.0 - exp(-(peak - 0.72) / 0.42))) / peak : 1.0;
  vec2 v = uv - 0.5;
  c *= 1.0 - dot(v, v) * 0.62;
  gl_FragColor = vec4(c, 1.0);
}`;

export interface Light { x: number; y: number; r: number; s: number; color: number }
export interface Look { ambient: number; surface: number; bloom: number; threshold: number; sat: number; lights: Light[]; view: [number, number, number, number]; time: number }

/** The renderer creates pipelines itself, so scenes hand their look over through this object. */
export const look: Look = { ambient: 0xffffff, surface: 1e6, bloom: 1, threshold: 0.7, sat: 1.1, lights: [], view: [0, 0, 480, 270], time: 0 };

const rgb = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

export class HD2DPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) {
    const target = (scale: number) => ({ scale, minFilter: 0, autoClear: true });
    super({
      game, name: 'HD2D',
      renderTarget: [target(1), target(0.25), target(0.25), target(0.09), target(0.09)],
      shaders: [{ name: 'bright', fragShader: BRIGHT }, { name: 'blur', fragShader: BLUR }, { name: 'composite', fragShader: COMPOSITE }],
    } as unknown as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig);
  }

  onDraw(src: Phaser.Renderer.WebGL.RenderTarget): void {
    const [bright, blur, comp] = this.shaders;
    const [, q1, q2, w1, w2] = this.renderTargets;
    this.set1f('uThreshold', look.threshold, bright);
    this.bindAndDraw(src, q1, true, false, bright);
    const pass = (from: Phaser.Renderer.WebGL.RenderTarget, to: Phaser.Renderer.WebGL.RenderTarget, x: number, y: number) => {
      this.set2f('uStep', x / from.width, y / from.height, blur);
      this.bindAndDraw(from, to, true, false, blur);
    };
    pass(q1, q2, 1, 0); pass(q2, q1, 0, 1); pass(q1, q2, 2, 0); pass(q2, q1, 0, 2);
    pass(q1, w1, 2, 2); pass(w1, w2, 1.3, 0); pass(w2, w1, 0, 1.3); pass(w1, w2, 2.6, 0); pass(w2, w1, 0, 2.6);

    const lights = new Float32Array(MAX_LIGHTS * 4), colors = new Float32Array(MAX_LIGHTS * 4);
    look.lights.slice(0, MAX_LIGHTS).forEach((l, i) => { lights.set([l.x, l.y, l.r, l.s], i * 4); colors.set(rgb(l.color), i * 4); });
    const v = look.view, a = rgb(look.ambient);
    this.set1i('uNear', 1, comp); this.set1i('uWide', 2, comp);
    this.set4f('uView', v[0], v[1], v[2], v[3], comp);
    this.set1f('uTime', look.time, comp); this.set1f('uSurface', look.surface, comp);
    this.set3f('uAmbient', a[0], a[1], a[2], comp);
    this.set1f('uBloom', look.bloom, comp); this.set1f('uSat', look.sat, comp);
    this.set4fv('uL', lights, comp); this.set4fv('uC', colors, comp);
    const gl = this.gl;
    const unit = (n: number, t: Phaser.Renderer.WebGL.RenderTarget | null) => {
      gl.activeTexture(gl.TEXTURE0 + n);
      gl.bindTexture(gl.TEXTURE_2D, t ? (t.texture as unknown as { webGLTexture: WebGLTexture }).webGLTexture : null);
    };
    unit(1, q1); unit(2, w1);
    this.bindAndDraw(src, undefined, true, false, comp);
    unit(1, null); unit(2, null); gl.activeTexture(gl.TEXTURE0);
  }
}

/** Water for a side view: wobbles the mirrored art in its layer and lays a glitter path under the sun or moon. */
const RIPPLE = `${HEAD}
uniform vec4 uView;
uniform float uTime;
uniform vec4 uWater;  // horizon y, bottom y, glitter x, glitter strength
uniform vec3 uTint;
uniform float uLine;  // reflections start here
${NOISE}
void main() {
  vec2 uv = outTexCoord;
  vec2 w = vec2(uView.x + uv.x * uView.z, uView.y + (1.0 - uv.y) * uView.w);
  float d = (w.y - uWater.x) / (uWater.y - uWater.x);
  if (d < 0.0) { gl_FragColor = vec4(0.0); return; }
  float row = floor(w.y);
  float wob = sin(row * 0.9 - uTime * 2.1) * 0.9 + sin(row * 0.37 + uTime * 1.3) * 1.6;
  vec4 c = texture2D(uMainSampler, uv + vec2(wob * (0.35 + d * 1.6) / uView.z, 0.0));
  c *= step(uLine, w.y);
  c *= 0.62 + 0.2 * sin(row * 1.7 + uTime * 1.9);
  // Swell lines, flatter and denser toward the horizon.
  float p = 1.0 / (d + 0.06);
  float swell = vnoise(vec2(w.x * 0.05 * p * 0.35 + uTime * 0.25, p * 9.0 + uTime * 0.5));
  float line = smoothstep(0.66, 0.80, swell);
  float width = 9.0 + d * 62.0;
  float path = exp(-pow((w.x - uWater.z) / width, 2.0));
  float spark = smoothstep(0.60, 0.92, vnoise(vec2(w.x * (0.55 - d * 0.32), row * 1.31 - uTime * 2.6)));
  vec3 g = uTint * (path * (0.05 + spark * 0.62) + line * 0.07) * uWater.w;
  gl_FragColor = vec4(c.rgb + g * (1.0 - d * 0.35), c.a);
}`;

export const water = { horizon: 128, bottom: 270, line: 208, x: 250, strength: 1, tint: 0xffc27a };

export class RipplePipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) { super({ game, name: 'Ripple', fragShader: RIPPLE }); }
  onDraw(src: Phaser.Renderer.WebGL.RenderTarget): void {
    const v = look.view, t = rgb(water.tint);
    this.set4f('uView', v[0], v[1], v[2], v[3]);
    this.set1f('uTime', look.time);
    this.set4f('uWater', water.horizon, water.bottom, water.x, water.strength);
    this.set1f('uLine', water.line);
    this.set3f('uTint', t[0], t[1], t[2]);
    this.bindAndDraw(src);
  }
}
