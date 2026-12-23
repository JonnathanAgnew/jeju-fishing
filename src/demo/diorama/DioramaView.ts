// Option B renderer: Three.js with shadow maps, bloom, and a tilt-shift lens pass.
import * as THREE from 'three';
import { RenderCore } from '../../render3d/RenderCore';
import type { SceneId } from '../shared/sims';
import type { DemoCtx, DemoEvent, StageView } from '../shared/stage';
import { Fishing3D } from './Fishing3D';
import { Grill3D } from './Grill3D';
import { Harbor3D } from './Harbor3D';
import type { Diorama } from './kit';

type Set3D = Diorama & { tickPoints(px: number): void };

export class DioramaView implements StageView {
  readonly el = document.createElement('div');
  private core = new RenderCore(1440);
  private sets = new Map<SceneId, Set3D>();
  private cur: Set3D | null = null;
  private last = 0;
  private ray = new THREE.Raycaster();
  private diveDone: (() => void) | null = null;

  constructor(host: HTMLElement, private ctx: DemoCtx) {
    this.el.className = 'stage diorama is-off';
    host.append(this.el);
    this.el.append(this.core.canvas);
    new ResizeObserver(() => this.resize()).observe(this.el);
    this.resize();
  }

  private resize(): void {
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    this.core.resize(w, h);
    for (const s of this.sets.values()) { s.cam.aspect = w / h; s.cam.updateProjectionMatrix(); }
  }

  show(scene: SceneId): void {
    let s = this.sets.get(scene);
    if (!s) { s = new ({ harbor: Harbor3D, fishing: Fishing3D, grill: Grill3D }[scene])(this.ctx); this.sets.set(scene, s); }
    this.cur = s; s.diving = 0; this.diveDone = null;
    this.core.show(s.scene, s.cam);
    this.resize(); s.onShow();
  }
  setRunning(on: boolean): void {
    this.el.classList.toggle('is-off', !on);
    this.last = 0;
    this.core.renderer.setAnimationLoop(on ? (now) => this.frame(now) : null);
  }

  private frame(now: number): void {
    const ms = this.last ? now - this.last : 16; this.last = now;
    this.core.adapt(ms);
    const s = this.cur; if (!s) return;
    const dt = Math.min(0.05, ms / 1000);
    this.ctx.tick(dt);
    if (this.diveDone) { s.diving = Math.min(1, s.diving + Math.min(0.3, ms / 1000) / 1.15); if (s.diving >= 0.86) { this.diveDone(); this.diveDone = null; } }
    s.update(dt);
    s.tickPoints(this.core.pointScale(s.cam));
    this.core.render(dt, s.grade, s.grade.blur * (1 - s.diving * 0.8));
  }

  dive(to: SceneId): Promise<void> {
    const s = this.cur;
    if (!(s instanceof Harbor3D)) return Promise.resolve();
    s.dive(to);
    return new Promise((done) => { this.diveDone = done; });
  }
  event(e: DemoEvent): void { this.cur?.onEvent(e); }

  private cast(cx: number, cy: number): THREE.Ray {
    const r = this.core.canvas.getBoundingClientRect();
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
    const r = this.core.canvas.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - v.y * 0.5) * r.height };
  }
}
