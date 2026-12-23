// Option A renderer: a small Phaser game of its own, separate from the main one.
import Phaser from 'phaser';
import { SURFACE } from '../shared/backdrops';
import type { SceneId } from '../shared/sims';
import type { DemoCtx, DemoEvent, StageView } from '../shared/stage';
import { type FlatScene, MID, type Spot } from './base';
import { FishingFlat } from './FishingFlat';
import { GrillFlat, SLOT_X } from './GrillFlat';
import { HarborFlat } from './HarborFlat';
import { HD2DPipeline, RipplePipeline } from './pipelines';

const MIN_W = 340, MAX_W = 640;

export class FlatView implements StageView {
  readonly el = document.createElement('div');
  private game!: Phaser.Game;
  private scene: SceneId | null = null;
  private maxZoom = 4;
  private slow = 0;

  static async create(host: HTMLElement, ctx: DemoCtx): Promise<FlatView> {
    const v = new FlatView();
    v.el.className = 'stage flat is-off';
    host.append(v.el);
    const size = v.measure();
    await new Promise<void>((ready) => {
      v.game = new Phaser.Game({
        type: Phaser.WEBGL, parent: v.el, width: size.w, height: size.h, backgroundColor: '#0b0f1f',
        pixelArt: true, roundPixels: false, antialias: false, banner: false, powerPreference: 'high-performance',
        scale: { mode: Phaser.Scale.NONE }, audio: { noAudio: true }, input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        pipeline: { HD2D: HD2DPipeline, Ripple: RipplePipeline } as unknown as Phaser.Types.Core.PipelineConfig,
        callbacks: { postBoot: (game) => { game.registry.set('ctx', ctx); ready(); } },
      });
    });
    v.game.scene.add('harbor', HarborFlat); v.game.scene.add('fishing', FishingFlat); v.game.scene.add('grill', GrillFlat);
    new ResizeObserver(() => v.resize()).observe(v.el);
    v.resize();
    v.game.loop.sleep(); // stays asleep until setRunning(true)
    v.game.events.on('step', (_t: number, ms: number) => v.watch(ms));
    return v;
  }

  /** Whole-number zoom near the screen's real pixels, so the art stays crisp and the effects stay sharp. */
  private measure(): { w: number; h: number; cssW: number; cssH: number } {
    const bw = this.el.clientWidth || innerWidth, bh = this.el.clientHeight || innerHeight;
    const viewW = Math.max(MIN_W, Math.min(MAX_W, (bw / bh) * 270));
    const css = Math.min(bw / viewW, bh / 270);
    const zoom = Math.max(2, Math.min(this.maxZoom, Math.round(css * devicePixelRatio)));
    return { w: Math.round(viewW * zoom), h: 270 * zoom, cssW: viewW * css, cssH: 270 * css };
  }
  private resize(): void {
    const s = this.measure();
    if (!this.game.canvas) return;
    if (this.game.scale.width !== s.w || this.game.scale.height !== s.h) this.game.scale.resize(s.w, s.h);
    this.game.canvas.style.width = `${s.cssW}px`; this.game.canvas.style.height = `${s.cssH}px`;
    (this.current as FlatScene | null)?.layout?.();
  }
  /** Drop one zoom step if the machine can't hold the frame rate. */
  private watch(ms: number): void {
    this.slow = ms > 24 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow > 90 && this.maxZoom > 2 && !document.hidden) { this.slow = 0; this.maxZoom--; this.resize(); }
  }
  private get current(): FlatScene | null { return this.scene ? (this.game.scene.getScene(this.scene) as FlatScene) : null; }

  show(scene: SceneId): void {
    if (this.scene) this.game.scene.stop(this.scene);
    this.scene = scene;
    this.game.scene.start(scene);
  }
  setRunning(on: boolean): void {
    this.el.classList.toggle('is-off', !on);
    if (on) { this.game.loop.wake(); this.resize(); } else this.game.loop.sleep();
  }
  event(e: DemoEvent): void { this.current?.onEvent(e); }

  private toWorld(cx: number, cy: number): { x: number; y: number } {
    const r = this.game.canvas.getBoundingClientRect(), s = this.current!, cam = s.cameras.main;
    return { x: cam.scrollX + ((cx - r.left) / r.width) * s.viewW, y: cam.scrollY + ((cy - r.top) / r.height) * 270 };
  }
  private spotAt(cx: number, cy: number): Spot | undefined {
    if (!this.current) return undefined;
    const p = this.toWorld(cx, cy);
    return this.current.spots.find((s) => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h);
  }
  tap(cx: number, cy: number): void { this.spotAt(cx, cy)?.hit(); }
  hot(cx: number, cy: number): boolean { return !!this.spotAt(cx, cy); }
  aim(cx: number, cy: number): number { return this.current ? this.toWorld(cx, cy).x - MID : 0; }
  anchor(id: string): { x: number; y: number } | null {
    const s = this.current;
    if (!s?.ctx) return null;
    const at = id.startsWith('slot') ? { x: SLOT_X[+id.slice(4)], y: 158 }
      : id === 'hook' ? { x: MID + s.ctx.fishing.hook.x, y: SURFACE + s.ctx.fishing.hook.y - 10 } : { x: MID - 20, y: 44 };
    const r = this.game.canvas.getBoundingClientRect(), cam = s.cameras.main;
    return { x: r.left + ((at.x - cam.scrollX) / s.viewW) * r.width, y: r.top + ((at.y - cam.scrollY) / 270) * r.height };
  }
}
