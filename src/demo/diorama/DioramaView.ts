// Option B renderer: Three.js with shadow maps, bloom, and a tilt-shift lens pass.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { SceneId } from '../shared/sims';
import type { DemoCtx, DemoEvent, StageView } from '../shared/stage';
import { Fishing3D } from './Fishing3D';
import { Grill3D } from './Grill3D';
import { Harbor3D } from './Harbor3D';
import type { Diorama } from './kit';

type Set3D = Diorama & { tickPoints(px: number): void };

/** One direction of the tilt-shift blur: sharp band at uFocus, softer toward the top (horizon) and bottom. */
const LENS = (final: boolean) => ({
  uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() }, uFocus: { value: 0.45 }, uBlur: { value: 1 }, uExposure: { value: 1 }, uSat: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uDir; uniform float uFocus, uBlur, uExposure, uSat; uniform vec3 uTint; varying vec2 vUv;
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
      // Filmic curve, half per channel and half on the peak, so hot lamps stay orange instead of going yellow-white.
      float pk = max(max(c.r, max(c.g, c.b)), 1e-4), tk = (pk * (2.2 * pk + 0.05)) / (pk * (2.1 * pk + 0.58) + 0.12);
      vec3 hue = c * (tk / pk);
      c = mix((c * (2.2 * c + 0.05)) / (c * (2.1 * c + 0.58) + 0.12), hue, 0.6);
      vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.55;
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));` : ''}
      gl_FragColor = vec4(c, 1.0);
    }`,
});

export class DioramaView implements StageView {
  readonly el = document.createElement('div');
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private pass: RenderPass;
  private bloom: UnrealBloomPass;
  private lensH = new ShaderPass(LENS(false));
  private lensV = new ShaderPass(LENS(true));
  private sets = new Map<SceneId, Set3D>();
  private cur: Set3D | null = null;
  private last = 0;
  private maxRatio = 2;
  private slow = 0;
  private ray = new THREE.Raycaster();
  private diveDone: (() => void) | null = null;

  constructor(host: HTMLElement, private ctx: DemoCtx) {
    this.el.className = 'stage diorama is-off';
    host.append(this.el);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.el.append(this.renderer.domElement);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }));
    this.pass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.65, 0.92);
    for (const p of [this.pass, this.bloom, this.lensH, this.lensV]) this.composer.addPass(p);
    new ResizeObserver(() => this.resize()).observe(this.el);
    this.resize();
  }

  private resize(): void {
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    // About 1440 lines is plenty: the pixel art is far coarser than that.
    const ratio = Math.min(devicePixelRatio, this.maxRatio, 1440 / h);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio); this.composer.setSize(w, h);
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
    this.lensH.uniforms.uDir.value.set(1.15 / (w / h) / 540, 0); this.lensV.uniforms.uDir.value.set(0, 1.15 / 540);
    for (const s of this.sets.values()) { s.cam.aspect = w / h; s.cam.updateProjectionMatrix(); }
  }

  show(scene: SceneId): void {
    let s = this.sets.get(scene);
    if (!s) { s = new ({ harbor: Harbor3D, fishing: Fishing3D, grill: Grill3D }[scene])(this.ctx); this.sets.set(scene, s); }
    this.cur = s; s.diving = 0; this.diveDone = null;
    this.pass.scene = s.scene; this.pass.camera = s.cam;
    this.resize(); s.onShow();
    const g = s.grade;
    this.bloom.strength = g.bloom;
    this.lensV.uniforms.uTint.value.set(g.tint); this.lensV.uniforms.uSat.value = g.sat; this.lensV.uniforms.uExposure.value = g.exposure;
  }
  setRunning(on: boolean): void {
    this.el.classList.toggle('is-off', !on);
    this.last = 0;
    this.renderer.setAnimationLoop(on ? (now) => this.frame(now) : null);
  }

  private frame(now: number): void {
    const ms = this.last ? now - this.last : 16; this.last = now;
    this.slow = ms > 24 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow > 90 && this.maxRatio > 0.7 && !document.hidden) { this.slow = 0; this.maxRatio = Math.max(0.6, Math.min(this.maxRatio, devicePixelRatio) * 0.75); this.resize(); }
    const s = this.cur; if (!s) return;
    const dt = Math.min(0.05, ms / 1000);
    this.ctx.tick(dt);
    if (this.diveDone) { s.diving = Math.min(1, s.diving + Math.min(0.3, ms / 1000) / 1.15); if (s.diving >= 0.86) { this.diveDone(); this.diveDone = null; } }
    s.update(dt);
    s.tickPoints(this.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(s.cam.fov / 2))));
    for (const l of [this.lensH, this.lensV]) { l.uniforms.uFocus.value = s.grade.focus; l.uniforms.uBlur.value = s.grade.blur * (1 - s.diving * 0.8); }
    this.composer.render(dt);
  }

  dive(to: SceneId): Promise<void> {
    const s = this.cur;
    if (!(s instanceof Harbor3D)) return Promise.resolve();
    s.dive(to);
    return new Promise((done) => { this.diveDone = done; });
  }
  event(e: DemoEvent): void { this.cur?.onEvent(e); }

  private cast(cx: number, cy: number): THREE.Ray {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2), this.cur!.cam);
    return this.ray.ray;
  }
  private pick(cx: number, cy: number) {
    if (!this.cur) return null;
    const ray = this.cast(cx, cy), p = new THREE.Vector3();
    let best: Diorama['picks'][number] | null = null, near = Infinity;
    for (const k of this.cur.picks) if (ray.intersectBox(k.box, p)) { const d = p.distanceTo(ray.origin); if (d < near) { near = d; best = k; } }
    return best;
  }
  tap(cx: number, cy: number): void { this.pick(cx, cy)?.hit(); }
  hot(cx: number, cy: number): boolean { return !!this.pick(cx, cy); }
  aim(cx: number, cy: number): number {
    if (!this.cur) return 0;
    const p = this.cast(cx, cy).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.5), new THREE.Vector3());
    return p ? p.x * 16 : 0;
  }
  anchor(id: string): { x: number; y: number } | null {
    const v = this.cur?.anchor(id)?.project(this.cur.cam);
    if (!v) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - v.y * 0.5) * r.height };
  }
}
