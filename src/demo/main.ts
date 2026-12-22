// HD-2D visual style showcase: one set of rules, two renderers, and a switcher to compare them live.
// Nothing here reads or writes the game's save.
import './demo.css';
import { audio } from '../systems/AudioManager';
import { Hud } from './hud';
import { FishingSim, GrillSim, type ModeId, type SceneId } from './shared/sims';
import type { DemoCtx, DemoEvent, StageView } from './shared/stage';
import { Wipe } from './wipe';

const stage = document.getElementById('stage')!;
const q = new URLSearchParams(location.search);
const pick = <T extends string>(v: string | null, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);

let mode: ModeId = pick(q.get('mode'), ['a', 'b', 'c'] as const, 'a');
let scene: SceneId = pick(q.get('scene'), ['harbor', 'fishing', 'grill'] as const, 'harbor');
let view: StageView | null = null;
let busy = 0;
let sound = true;

const mouse = { x: 0, y: 0, cx: innerWidth / 2, cy: innerHeight / 2 };
const keys = new Set<string>();
let pressed = false;

const emit = (e: DemoEvent): void => { view?.event(e); hud.event(e); if (sound) noise(e); };
const ctx: DemoCtx = {
  gear: { boat: 1, rod: 1 },
  fishing: new FishingSim((e) => emit(e)),
  grill: new GrillSim((e) => emit(e)),
  look: { x: 0, y: 0 },
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  tick(dt) {
    const k = Math.min(1, dt * 4);
    ctx.look.x += (mouse.x - ctx.look.x) * k; ctx.look.y += (mouse.y - ctx.look.y) * k;
    const f = ctx.fishing;
    if (scene === 'fishing') {
      const dir = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      f.update(dt, !busy && (pressed || keys.has(' ')), dir, ctx.gear.rod);
      if (sound && f.state === 'reel') audio.ratchet(f.onHook ? 0.8 : 0.4);
    }
    if (scene === 'grill') { ctx.grill.update(dt); audio.setSizzle(sound ? ctx.grill.heat * 0.8 : 0, false); }
    // The 3D camera keeps drifting after the mouse stops, so check what is under it every frame.
    const cursor = !busy && scene !== 'fishing' && view?.hot(mouse.cx, mouse.cy) ? 'pointer' : '';
    if (stage.style.cursor !== cursor) stage.style.cursor = cursor;
    hud.frame(dt, view);
  },
  emit: (e) => emit(e),
  go: (s) => void go(mode, s),
};

function noise(e: DemoEvent): void {
  switch (e.type) {
    case 'cast': audio.cast(); break;
    case 'bite': if (e.fish!.id === 'lanternfish') audio.legendHook(); else audio.bite(); break;
    case 'land': audio.land(); audio.splash(0.6); break;
    case 'place': audio.clank(); break;
    case 'flip': audio.flip(!!e.good); break;
    case 'season': audio.shaker(); break;
    case 'serve': if (e.good) audio.perfect(); else audio.coin(); break;
    case 'pet': audio.purr(e.cat); audio.meow(e.cat, 0.6); break;
    case 'gear': audio.splash(0.8); audio.chime(); break;
    default:
  }
}

const hud = new Hud(document.getElementById('hud')!, ctx, {
  mode: (m) => void go(m, scene),
  scene: (s) => void go(mode, s),
  sound: () => { sound = !sound; if (!sound) audio.stopLoops(); audio.setAmbient(sound && scene === 'fishing' ? 'day' : null); return sound; },
});
const wipe = new Wipe(document.body, ctx.reducedMotion);

// ---------- renderers, loaded the first time they are needed ----------
const views: Partial<Record<'flat' | 'diorama', Promise<StageView>>> = {};
const kindFor = (m: ModeId, s: SceneId): 'flat' | 'diorama' => (m === 'a' || (m === 'c' && s !== 'harbor') ? 'flat' : 'diorama');
function load(kind: 'flat' | 'diorama'): Promise<StageView> {
  return (views[kind] ??= kind === 'flat'
    ? import('./flat/FlatView').then((m) => m.FlatView.create(stage, ctx))
    : import('./diorama/DioramaView').then((m) => new m.DioramaView(stage, ctx)));
}

async function go(m: ModeId, s: SceneId): Promise<void> {
  if (busy && view) return;
  if (view && m === mode && s === scene) return;
  busy++;
  const from = view, wasHybridHarbor = view && mode === 'c' && scene === 'harbor';
  hud.select(m, s);
  const next = load(kindFor(m, s));
  try {
    // Option C's hand-off: the 3D camera dives at the water (or the shack), and the 2D scene opens under the wipe.
    if (wasHybridHarbor && m === 'c' && !ctx.reducedMotion) await from!.dive?.(s);
    if (from) await wipe.cover(s);
    const to = await next;
    if (from && from !== to) from.setRunning(false);
    mode = m; scene = s; view = to;
    ctx.fishing.reset(); pressed = false;
    audio.setSizzle(0, false);
    audio.setAmbient(sound && s === 'fishing' ? 'day' : null);
    to.show(s); to.setRunning(true);
    hud.ready(m, s);
    q.set('mode', m); q.set('scene', s);
    try { history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`); } catch { /* sandboxed page */ }
    await new Promise((r) => setTimeout(r, 90));
    if (from) await wipe.reveal(); else document.body.classList.add('is-ready');
    if (m === 'c' && s === 'harbor') void load('flat').catch(() => undefined); // have the 2D half ready before the dive
  } catch (err) {
    console.error(err);
    delete views[kindFor(m, s)];
    hud.select(mode, scene);
    hud.fail(view ? 'That style could not start here. The one on screen still works.' : 'This showcase needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.');
    if (from) await wipe.reveal(); else document.body.classList.add('is-ready');
  } finally { busy--; }
}

// ---------- input ----------
const track = (e: PointerEvent): void => {
  mouse.cx = e.clientX; mouse.cy = e.clientY;
  mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = 1 - (e.clientY / innerHeight) * 2;
  if (view && scene === 'fishing') ctx.fishing.aim = view.aim(e.clientX, e.clientY);
};
addEventListener('pointermove', track);
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || busy) return;
  e.preventDefault(); track(e);
  if (scene === 'fishing') pressed = true; else view?.tap(e.clientX, e.clientY);
});
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { pressed = false; if (n === 'blur') keys.clear(); });
stage.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (scene === 'grill' && !e.repeat && ['1', '2', '3'].includes(k)) hud.shake(+k - 1);
  if (scene === 'fishing' && [' ', 'a', 'd', 'arrowleft', 'arrowright'].includes(k)) {
    // Space belongs to the hook here, unless someone is tabbing through the bar.
    if (k === ' ' && document.activeElement?.matches('button:focus-visible')) return;
    e.preventDefault(); keys.add(k);
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

audio.init();
void go(mode, scene);
Object.assign(window, { __demo: { ctx, go, get view() { return view; }, get at() { return { mode, scene, busy }; } } });
