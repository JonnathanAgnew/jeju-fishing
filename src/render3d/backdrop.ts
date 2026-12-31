// The contract between a Phaser scene and its 3D diorama, plus the glue that mounts it.
// Phaser keeps every rule, hitbox, timer and gameplay sprite; a Backdrop3D only draws the set behind.
// Types only from Three.js here: the 3D code is a lazy chunk that Lite players never download.
import Phaser from 'phaser';
import type * as THREE from 'three';
import { getGraphicsMode, dropToLite, onGraphicsMode } from './graphicsMode';
import type { Grade } from './kit3d';
import type { Stage3D } from './Stage3D';

/** What the scene's main camera shows this frame, in Phaser world pixels (480x270 at normal zoom, shake included). */
export interface PhaserView {
  x: number; y: number; w: number; h: number;
  /** Smoothed pointer over the canvas, -1..1 on both axes, +y up. */
  look: { x: number; y: number };
  reducedMotion: boolean;
}

/** One 3D set. Built when its scene starts (mount), thrown away when the scene ends (dispose). */
export interface Backdrop3D<S = void> {
  readonly scene: THREE.Scene;
  readonly camera: THREE.Camera;
  /** Colour grade and tilt-shift band; may change every frame. */
  readonly grade: Grade;
  /** Build the set for the starting state. */
  mount(state: S): void;
  /** The game's state changed (bought a boat, new grill tier...). Called by handle.sync(). */
  syncState(state: S): void;
  /** Every rendered frame. dt is seconds, 0 while the game is paused. */
  update(dt: number, view: PhaserView): void;
  /** Distance from the camera to the plane that keeps its place when a photo is taken from the side. Left out: where the camera looks at z = 0. */
  readonly pivot?: number;
  /** Size of one world unit at distance 1, in device pixels: for Embers.tick(t, px). */
  tickPoints?(px: number): void;
  /** Free anything the stage cannot find by walking `scene` (which it disposes by itself). */
  dispose(): void;
}

export interface BackdropModule<S> { get(): (new () => Backdrop3D<S>) | null; load(): Promise<new () => Backdrop3D<S>> }

const modules: BackdropModule<never>[] = [];
let stageMod: typeof import('./Stage3D') | null = null;
const loadStage = async () => (stageMod ??= await import('./Stage3D'));

/** Declare a lazily loaded backdrop: `const HARBOR = backdropModule(() => import('../render3d/HarborBackdrop3D').then((m) => m.HarborBackdrop3D))`. */
export function backdropModule<S>(load: () => Promise<new () => Backdrop3D<S>>): BackdropModule<S> {
  let ctor: (new () => Backdrop3D<S>) | null = null;
  const m: BackdropModule<S> = { get: () => ctor, load: async () => (ctor ??= await load()) };
  modules.push(m as unknown as BackdropModule<never>);
  return m;
}
/**
 * The 3D set on screen as it stands, seen from up to 12 degrees to the side. Null in 2D Lite. The canvas is only good
 * until the current task ends, so copy it at once.
 */
export function stageStill(degrees: number): HTMLCanvasElement | null {
  return getGraphicsMode() === '3d' ? stageMod?.liveStage()?.still(degrees) ?? null : null;
}
/** Fetch the 3D code ahead of time, so later scenes open straight into 3D. */
export function preloadBackdrops(): void {
  if (getGraphicsMode() !== '3d') return;
  void Promise.all([loadStage(), ...modules.map((m) => m.load())]).catch(() => { /* retried when a scene needs it */ });
}

export interface BackdropHandle<S, B extends Backdrop3D<S> = Backdrop3D<S>> {
  /** The live 3D set, or null while the scene shows its 2D backdrop. */
  readonly current: B | null;
  readonly active: boolean;
  /** Pass the current state to the 3D set (no-op in Lite). */
  sync(): void;
}

export interface AttachOptions<S> {
  module: BackdropModule<S>;
  state(): S;
  /** Called with true when the 3D set takes over (hide the 2D art) and false when 2D is back. Not called before the first takeover. */
  on3d(active: boolean): void;
}

/**
 * Give a scene its 3D backdrop. Follows the Graphics setting live in both directions without
 * restarting the scene; anything that fails leaves the 2D backdrop on screen.
 */
export function attachBackdrop<S, B extends Backdrop3D<S> = Backdrop3D<S>>(scene: Phaser.Scene, opts: AttachOptions<S>): BackdropHandle<S, B> {
  let cur: Backdrop3D<S> | null = null;
  let stage: Stage3D | null = null;
  let gone = false;

  const drop = () => {
    if (!cur) return;
    stage!.unmount(cur); cur = null;
    if (!gone) opts.on3d(false);
  };
  const raise = (mod: typeof import('./Stage3D'), Ctor: new () => Backdrop3D<S>) => {
    if (gone || cur || getGraphicsMode() !== '3d') return;
    try {
      stage = mod.getStage(scene.game);
      const b = new Ctor();
      b.mount(opts.state());
      stage.mount(b as Backdrop3D<never>, scene);
      cur = b;
    } catch (err) {
      console.warn('3D backdrop failed, using 2D Lite.', err);
      cur = null; dropToLite();
      return;
    }
    opts.on3d(true);
  };
  const want = () => {
    if (getGraphicsMode() !== '3d') { drop(); return; }
    const Ctor = opts.module.get();
    if (stageMod && Ctor) { raise(stageMod, Ctor); return; }
    Promise.all([loadStage(), opts.module.load()]).then(([m, C]) => { raise(m, C); preloadBackdrops(); })
      .catch((err) => { console.warn('3D code did not load, staying in 2D.', err); });
  };

  const off = onGraphicsMode(want);
  const end = () => {
    if (gone) return;
    gone = true; off(); drop();
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, end); scene.events.off(Phaser.Scenes.Events.DESTROY, end);
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, end); scene.events.once(Phaser.Scenes.Events.DESTROY, end);
  want();
  return {
    get current() { return cur as B | null; },
    get active() { return cur !== null; },
    sync() { cur?.syncState(opts.state()); },
  };
}

// ---------- hiding the 2D art ----------
/** Run a 2D backdrop builder and collect the top-level objects it added to the scene. */
export function captureArt<T>(scene: Phaser.Scene, build: () => T): { result: T; objects: Phaser.GameObjects.GameObject[] } {
  const before = new Set(scene.children.list);
  const result = build();
  return { result, objects: scene.children.list.filter((o) => !before.has(o)) };
}
/**
 * Show or hide 2D art from the main camera. Uses the camera filter, not `visible`, because the art's
 * own code animates `visible`. Hidden objects also stop receiving pointer input.
 */
export function showArt(scene: Phaser.Scene, objects: Phaser.GameObjects.GameObject[], on: boolean): void {
  const id = scene.cameras.main.id;
  for (const o of objects) o.cameraFilter = on ? o.cameraFilter & ~id : o.cameraFilter | id;
}
