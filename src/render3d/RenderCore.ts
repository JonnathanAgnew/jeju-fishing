// Three.js renderer with shadow maps, bloom and a tilt-shift lens pass. Used by the game's Stage3D and by demo.html.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Grade } from './kit3d';

/** ACES filmic tone mapping (Stephen Hill's fit of the RRT and ODT): linear HDR in, linear display out. */
const ACES = `
    vec3 aces(vec3 c) {
      const mat3 IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      c = IN * (c * 1.5);
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
      return clamp(OUT * c, 0.0, 1.0);
    }`;

/** One direction of the tilt-shift blur: sharp band at uFocus, softer toward the top (horizon) and bottom. */
const LENS = (final: boolean) => ({
  uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() }, uFocus: { value: 0.45 }, uBlur: { value: 1 }, uExposure: { value: 1 }, uSat: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uCool: { value: new THREE.Color(0.5, 0.5, 0.5) }, uWarm: { value: new THREE.Color(0.5, 0.5, 0.5) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uDir; uniform float uFocus, uBlur, uExposure, uSat; uniform vec3 uTint, uCool, uWarm; varying vec2 vUv;
    ${final ? ACES : ''}
    void main() {
      float up = smoothstep(0.20, 0.56, vUv.y - uFocus), down = smoothstep(0.26, 0.52, uFocus - vUv.y) * 0.7;
      vec2 s = uDir * (up + down) * uBlur;
      vec3 c = texture2D(tDiffuse, vUv).rgb * 0.1964;
      c += (texture2D(tDiffuse, vUv + s).rgb + texture2D(tDiffuse, vUv - s).rgb) * 0.1747;
      c += (texture2D(tDiffuse, vUv + s * 2.0).rgb + texture2D(tDiffuse, vUv - s * 2.0).rgb) * 0.1210;
      c += (texture2D(tDiffuse, vUv + s * 3.0).rgb + texture2D(tDiffuse, vUv - s * 3.0).rgb) * 0.0650;
      c += (texture2D(tDiffuse, vUv + s * 4.0).rgb + texture2D(tDiffuse, vUv - s * 4.0).rgb) * 0.0411;
      ${final ? `
      c *= uTint * uExposure;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(vec3(0.0), mix(vec3(l), c, uSat));
      // ACES filmic curve. Part of it runs on the peak only, so hot lamps stay orange instead of going yellow-white.
      float pk = max(max(c.r, max(c.g, c.b)), 1e-4), tk = aces(vec3(pk)).g;
      c = mix(aces(c), c * (tk / pk), 0.45);
      // Split toning: uCool colours the shadows and uWarm the highlights (mid grey = no change).
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)), hi = smoothstep(0.12, 0.75, lum);
      c = max(vec3(0.0), c + ((uCool - 0.5) * (1.0 - hi) * (0.10 + lum) + (uWarm - 0.5) * hi * 0.35) * 0.55);
      vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.55;
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));` : ''}
      gl_FragColor = vec4(c, 1.0);
    }`,
});

export class RenderCore {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  private composer: EffectComposer;
  private pass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  private bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.65, 0.92);
  private lensH = new ShaderPass(LENS(false));
  private lensV = new ShaderPass(LENS(true));
  private w = 2;
  private h = 2;
  private maxRatio = 2;
  private slow = 0;
  private size = new THREE.Vector2();

  /** `maxLines` caps the rendered height: the pixel art is far coarser than a 4K screen. */
  constructor(private maxLines: number) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.canvas = this.renderer.domElement;
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }));
    for (const p of [this.pass, this.bloom, this.lensH, this.lensV]) this.composer.addPass(p);
  }

  /** Match a CSS size; the drawing buffer follows the screen's pixel ratio within the caps. */
  resize(w: number, h: number): void {
    this.w = w; this.h = h;
    const ratio = Math.min(devicePixelRatio, this.maxRatio, this.maxLines / h);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio); this.composer.setSize(w, h);
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
    this.lensH.uniforms.uDir.value.set(1.15 / (w / h) / 540, 0); this.lensV.uniforms.uDir.value.set(0, 1.15 / 540);
  }

  /** Lower the resolution after a run of slow frames. Returns true when it is already at the lowest and still slow. */
  adapt(ms: number): boolean {
    this.slow = ms > 24 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow <= 90 || document.hidden) return false;
    this.slow = 0;
    if (this.maxRatio <= 0.7) return true;
    this.maxRatio = Math.max(0.6, Math.min(this.maxRatio, devicePixelRatio) * 0.75);
    this.resize(this.w, this.h);
    return false;
  }

  show(scene: THREE.Scene, camera: THREE.Camera): void { this.pass.scene = scene; this.pass.camera = camera; }

  /** Size of one world unit at distance 1 from the camera, in device pixels (Embers.tick). */
  pointScale(camera: THREE.Camera): number { return (camera.projectionMatrix.elements[5] * this.renderer.getDrawingBufferSize(this.size).y) / 2; }

  render(dt: number, g: Grade, blur = g.blur): void {
    this.bloom.strength = g.bloom;
    const v = this.lensV.uniforms;
    v.uTint.value.set(g.tint); v.uCool.value.set(g.cool ?? 0x808080).convertLinearToSRGB(); v.uWarm.value.set(g.warm ?? 0x808080).convertLinearToSRGB(); v.uSat.value = g.sat; v.uExposure.value = g.exposure;
    for (const l of [this.lensH, this.lensV]) { l.uniforms.uFocus.value = g.focus; l.uniforms.uBlur.value = blur; }
    this.composer.render(dt);
  }
}

/** Free a set's GPU memory: geometry, materials, textures, shadow maps and mirrors. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as Partial<THREE.Mesh> & { dispose?: () => void };
    m.geometry?.dispose();
    for (const mat of m.material ? [m.material].flat() : []) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      if (mat instanceof THREE.ShaderMaterial) for (const u of Object.values(mat.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose();
      mat.dispose();
    }
    m.dispose?.(); // InstancedMesh buffers, light shadow maps, Reflector targets
  });
}
