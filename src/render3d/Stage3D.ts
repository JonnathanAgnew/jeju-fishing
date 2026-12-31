// The game's one 3D stage: a Three.js canvas sitting exactly behind the (transparent) Phaser canvas.
// It has no loop of its own. Phaser's POST_RENDER draws it, so both layers always show the same frame,
// and it never takes the pointer. Scenes use it through attachBackdrop() in backdrop.ts.
import Phaser from 'phaser';
import type { Backdrop3D, PhaserView } from './backdrop';
import { dropToLite, isForced } from './graphicsMode';
import { loadRim, WIND } from './kit3d';
import { disposeTree, RenderCore } from './RenderCore';
import { pivotOf, swingCamera } from './swing';

/** Still slower than this at the lowest resolution: the game drops to Lite. */
const MIN_FPS = 18;
const GRACE_MS = 1500; // shader compiling and scene fades right after a mount don't count

type Shake = { isRunning: boolean; _offsetX: number; _offsetY: number };

export class Stage3D {
  readonly el = document.createElement('div');
  private core = new RenderCore(1080);
  private cur: Backdrop3D<never> | null = null;
  private owner: Phaser.Scene | null = null;
  /** Sets waiting under the current one, e.g. the Harbor below an open Fish Journal. */
  private under: { b: Backdrop3D<never>; owner: Phaser.Scene }[] = [];
  private last = 0;
  private since = 0;
  private avg = 16;
  private view: PhaserView = { x: 0, y: 0, w: 480, h: 270, look: { x: 0, y: 0 }, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches };
  /** Debug (window.__stage3d): stop drawing on every game frame and call step() by hand. */
  manual = false;

  constructor(private game: Phaser.Game) {
    this.el.id = 'stage3d';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.style.cssText = 'position:fixed;z-index:0;pointer-events:none;overflow:hidden;visibility:hidden';
    this.core.canvas.style.cssText = 'display:block;image-rendering:auto';
    this.el.append(this.core.canvas);
    document.body.prepend(this.el);
    this.core.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dropToLite(); });

    const later = () => requestAnimationFrame(() => this.fit());
    new ResizeObserver(() => this.fit()).observe(game.canvas);
    game.scale.on(Phaser.Scale.Events.RESIZE, later);
    window.addEventListener('resize', later);
    window.visualViewport?.addEventListener('resize', later);
    game.events.on(Phaser.Core.Events.POST_RENDER, () => { if (!this.manual) this.frame(); });
    // Time spent in a hidden tab is not a slow frame.
    document.addEventListener('visibilitychange', () => { this.last = 0; this.since = performance.now(); });
    this.fit();
  }

  /** Same CSS rectangle as the game canvas. */
  private fit(): void {
    const r = this.game.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    Object.assign(this.el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    this.core.resize(r.width, r.height);
  }

  mount(b: Backdrop3D<never>, owner: Phaser.Scene): void {
    if (this.cur) this.under.push({ b: this.cur, owner: this.owner! });
    this.show(b, owner);
  }
  private show(b: Backdrop3D<never>, owner: Phaser.Scene): void {
    this.cur = b; this.owner = owner; this.last = 0; this.since = performance.now(); this.avg = 16;
    this.core.show(b.scene, b.camera); loadRim(b.scene);
    this.game.canvas.style.backgroundColor = 'transparent';
    this.el.style.visibility = 'visible';
  }
  unmount(b: Backdrop3D<never>): void {
    if (this.cur === b) {
      this.cur = null; this.owner = null;
      const back = this.under.pop();
      if (back) this.show(back.b, back.owner);
      else {
        this.el.style.visibility = 'hidden';
        this.game.canvas.style.backgroundColor = ''; // back to the opaque page style
      }
    } else this.under = this.under.filter((u) => u.b !== b);
    b.dispose(); disposeTree(b.scene);
  }

  private frame(): void {
    // Under a full-screen overlay (Fish Journal) the last image simply stays up.
    if (!this.cur || !this.owner?.sys.isActive()) { this.last = 0; return; }
    const now = performance.now(), ms = this.last ? now - this.last : 16;
    this.last = now;
    this.step(this.owner.time.paused ? 0 : Math.min(0.05, ms / 1000));
    if (now - this.since < GRACE_MS || document.hidden || isForced()) return;
    this.avg += (Math.min(ms, 2000) - this.avg) * 0.05;
    const lowest = this.core.adapt(ms);
    // Under 4 fps there is nothing left to tune, so don't wait for the resolution steps.
    if ((lowest && this.avg > 1000 / MIN_FPS) || this.avg > 250) dropToLite();
  }

  /** The set as it stands, drawn from `degrees` to the side. The game's own camera is back in place afterwards. */
  still(degrees: number): HTMLCanvasElement | null {
    if (!this.cur || !this.owner) return null;
    this.step(0, degrees);
    return this.core.canvas;
  }

  /** Advance and draw the current set once. */
  step(dt: number, degrees = 0): void {
    const b = this.cur, s = this.owner;
    if (!b || !s) return;
    const cam = s.cameras.main, shake = cam.shakeEffect as unknown as Shake, v = this.view;
    v.w = cam.width / cam.zoom; v.h = cam.height / cam.zoom;
    v.x = cam.scrollX - (shake.isRunning ? shake._offsetX : 0); v.y = cam.scrollY - (shake.isRunning ? shake._offsetY : 0);
    const p = s.input.activePointer, k = Math.min(1, dt * 3.5);
    v.look.x += (Phaser.Math.Clamp((p.x / cam.width) * 2 - 1, -1, 1) * (p.moveTime ? 1 : 0) - v.look.x) * k;
    v.look.y += (Phaser.Math.Clamp(1 - (p.y / cam.height) * 2, -1, 1) * (p.moveTime ? 1 : 0) - v.look.y) * k;
    if (!v.reducedMotion) WIND.t += dt;
    b.update(dt, v);
    const back = degrees ? swingCamera(b.camera, degrees, b.pivot ?? pivotOf(b.camera)) : null;
    b.tickPoints?.(this.core.pointScale(b.camera));
    b.camera.updateMatrixWorld();
    this.core.render(dt, b.grade);
    back?.();
  }
}

let stage: Stage3D | null = null;
/** The stage if anything has needed it yet. */
export const liveStage = (): Stage3D | null => stage;
/** The one shared stage, created on first use. Throws if Three.js cannot get a WebGL context. */
export function getStage(game: Phaser.Game): Stage3D {
  if (!stage) { stage = new Stage3D(game); Object.assign(window, { __stage3d: stage }); }
  return stage;
}
