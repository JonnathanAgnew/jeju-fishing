// The story scenes as a clock: which beat is up, and where every prop stands. The 2D stage and the 3D set both draw
// what stageAt() returns, so they can't drift apart. Also when a scene plays, and which ones the replay list holds.
import { CUES, CUTSCENES, CUTSCENE_ORDER, FADE_IN_SEC, SKIP_GRACE_SEC, type CutsceneId, type StoryShot } from '../config/storyData';
import { TRUCK } from '../config/truckData';
import type { GameState } from '../state/GameState';
import { buyTruck } from './FoodTruck';
import { buySushi } from './SushiCounter';

// ---------- the stage ----------

/** Everything that can be on stage. Each one is painted in ui/story/propArt.ts and stands in 3D in render3d/screens/story.ts. */
export type PropId =
  | 'palm' | 'tower' | 'jetty' | 'gull' | 'suit' | 'case' | 'page' | 'sheet' | 'stick' | 'prop7' | 'shell' | 'weed' | 'steps'
  | 'me' | 'pal' | 'crate' | 'lantern' | 'phone' | 'truck' | 'puff' | 'flake'
  | 'house' | 'chef' | 'scissors' | 'ribbon' | 'grill';

export interface Prop {
  id: PropId;
  /** Tells two of the same kind apart from one frame to the next. */
  key: string;
  /** Middle of its foot on the 240x135 stage. */
  x: number; y: number;
  /** How far its foot is off the ground. */
  up: number;
  scale: number;
  flip: boolean;
  /** Radians, clockwise, about its middle. */
  turn: number;
  /** Which picture of it, in the painter's own words. */
  frame: string;
  alpha: number;
  /** Held up to the lens: in front of everything, square to it. */
  close: boolean;
}

export interface Stage {
  scene: CutsceneId;
  beat: string;
  shot: StoryShot;
  /** Seconds into the beat, and the same as 0..1. */
  t: number;
  k: number;
  /** How far the view has moved right, in stage units. */
  pan: number;
  /** How dark the picture is, 0..1. */
  veil: number;
  props: Prop[];
  done: boolean;
}

export const STAGE = { w: 240, h: 135 };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const ease = (k: number) => k * k * (3 - 2 * k);
const prop = (id: PropId, x: number, y: number, o: Partial<Prop> = {}): Prop => ({ id, key: id, x, y, up: 0, scale: 1, flip: false, turn: 0, frame: '', alpha: 1, close: false, ...o });
/** Four pictures to a stride. */
const stride = (t: number) => Math.floor(t * 7) % 4;

const shore = (t: number): Prop[] => [
  prop('jetty', 92, 74),
  prop('tower', 198, 101),
  prop('palm', 24, 108, { key: 'palm-near' }),
  prop('palm', 54, 95, { key: 'palm-far', scale: 0.75, flip: true }),
  prop('gull', 116 + t * 5, 74, { key: 'gull-1', up: 46, frame: String(Math.floor(t * 4) % 2) }),
  prop('gull', 176 + t * 4, 74, { key: 'gull-2', up: 36, scale: 0.75, frame: String(Math.floor(t * 4 + 1) % 2) }),
];

const startOf = (scene: CutsceneId, beat: string): number => beatsOf(scene).find((b) => b.id === beat)!.from;
const TAP = startOf('truck', 'buy') + CUES.tap, SOLD = startOf('truck', 'buy') + CUES.sold;

function roomProps(t: number): Prop[] {
  const at = CUES.flicks.reduce((s, [a, b]) => s + ease(seg(t, a, b)), 0), flicking = CUES.flicks.some(([a, b]) => t > a - 0.12 && t < b);
  const thumb = t > TAP - 0.5 && t < SOLD ? (t > TAP && t < TAP + 0.2 ? 'tap' : 'buy') : flicking ? 'flick' : 'rest';
  return [
    prop('lantern', 92, 118, { up: 66 }),
    prop('crate', 50, 119),
    prop('me', 50, 118, { up: 8, scale: 2, frame: t > SOLD + 0.2 ? 'sit-cheer' : `sit${Math.floor(t * 1.4) % 2}` }),
    prop('pal', 98, 122, { frame: t > SOLD ? 'perk' : 'nap', flip: true }),
    prop('phone', 206, 134, { frame: [at.toFixed(2), thumb, t >= SOLD ? ease(seg(t, SOLD, SOLD + 0.18)).toFixed(1) : 'open'].join(' '), close: true }),
  ];
}

/** How far along its way in the truck is, `t` seconds into the delivery. */
const rollTo = (t: number) => clamp01(1 - (1 - seg(t, 0, CUES.parked)) ** 1.7);
function pierProps(t: number): Prop[] {
  // It lurches: a cough, a roll, a cough. Then it stops with a sigh and the hatch gives way.
  const k = seg(t, 0, CUES.parked), roll = clamp01(rollTo(t) + Math.sin(k * Math.PI * 5) * 0.018 * (1 - k));
  const x = Math.round(lerp(-72, 104, roll)), moving = k < 1, drop = seg(t, CUES.hatch, CUES.hatch + 0.16);
  const props = [
    prop('truck', x, 120, { up: moving && Math.floor(t * 9) % 3 === 0 ? 1 : drop > 0 && drop < 1 ? 1 : 0, frame: drop >= 1 ? 'open' : drop > 0 ? 'half' : 'shut' }),
    prop('me', 200, 122, { frame: t > CUES.hatch + 0.2 ? 'cheer' : `idle${Math.floor(t * 1.8) % 2}`, flip: true }),
    prop('pal', 222, 125, { frame: t > CUES.hatch ? 'perk' : 'sit', flip: true }),
  ];
  // Smoke from the back, thickest when it coughs, and paint coming off along the way.
  for (let i = 0; i < 7; i++) {
    const born = i * 0.42, age = t - born;
    if (age < 0 || age > 1.3) continue;
    const from = lerp(-72, 104, rollTo(born)) - 66;
    props.push(prop('puff', from - age * 9, 120, { key: `puff-${i}`, up: 6 + age * 15, scale: 1, frame: String(Math.min(3, Math.floor(age * 3.2))), alpha: 1 - age / 1.3 }));
  }
  for (let i = 0; i < 6; i++) {
    const born = 0.5 + i * 0.44, age = t - born;
    if (age < 0) continue;
    const from = lerp(-72, 104, rollTo(born)) - 40 + ((i * 37) % 80), fall = Math.max(0, 24 + (i % 3) * 6 - age * 30);
    props.push(prop('flake', from + (fall > 0 ? Math.sin(age * 9 + i) * 2 : 0), 121 + (i % 3), { key: `flake-${i}`, up: fall, frame: String(i % 3), turn: fall > 0 ? age * 6 : 0 }));
  }
  return props;
}

/** The restaurant's door, where the ribbon hangs, and the row of chefs beside it. */
const DOOR_X = 50, CHEF_X = [84, 97, 110, 123];
const WALK_UP = startOf('ribbon', 'chefs'), SNIP = startOf('ribbon', 'snip'), PART = SNIP + CUES.part, LAMPS = startOf('ribbon', 'lamps'), HUSH = startOf('ribbon', 'parked') + CUES.hush;
function houseProps(t: number): Prop[] {
  const walk = seg(t, 0, WALK_UP - 0.4), arrived = walk >= 1, cut = t >= PART, fall = seg(t, PART, PART + 0.9), clap = t > PART && t < HUSH;
  const x = lerp(-14, DOOR_X - 24, ease(walk)), y = lerp(130, 121, ease(walk));
  const lit = Math.max(0, Math.min(4, Math.floor((t - LAMPS) / CUES.lampEvery) + 1)), bite = t >= SNIP && !cut;
  const props = [
    prop('house', DOOR_X, 113, { frame: String(lit) }),
    prop('ribbon', DOOR_X, 117, { up: 9, frame: cut ? `cut${Math.min(3, Math.floor(fall * 4))}` : 'whole' }),
    ...CHEF_X.map((cx, i) => prop('chef', cx, 119 + (i % 2) * 2, { key: `chef-${i}`, frame: `${i} ${clap && Math.floor(t * 6 + i * 1.7) % 2 ? 'clap' : 'stand'}` })),
    prop('grill', 137, 122, { scale: 1 }),
    prop('truck', 192, 121, { scale: 0.75, frame: 'open' }),
    prop('palm', 262, 124, { key: 'palm-near' }),
    prop('gull', 150 + t * 3, 80, { key: 'gull-1', up: 56, frame: String(Math.floor(t * 4) % 2) }),
    prop('pal', x - 21, y + 1, { frame: arrived ? (cut ? 'perk' : 'sit') : `trot${stride(t) % 2}` }),
    prop('me', x, y, { frame: arrived ? (cut && t < HUSH ? 'cheer' : `idle${Math.floor(t * 1.8) % 2}`) : `walk${stride(t)}` }),
    prop('scissors', x + 13, y + 1, { up: arrived ? 10 : 6, turn: arrived ? 0 : -0.5, frame: bite ? 'shut' : 'wide' }),
  ];
  return props;
}

/** `sec` is how long the beat runs, so every walk ends with it. */
function introProps(beat: string, t: number, sec: number): Prop[] {
  if (beat === 'arrive') return [...shore(t), prop('suit', lerp(-14, 96, seg(t, 0, sec)), 122, { frame: `walk${stride(t)} case paper` })];
  if (beat === 'letter') return [prop('page', 120, 142 - 6 * ease(seg(t, 0, 0.5)), { close: true, turn: Math.sin(t * 2.2) * 0.012 - 0.03 })];
  if (beat === 'let-go') {
    // Out of the hand, across the sun, into the sea.
    const k = ease(seg(t, CUES.release, sec - CUES.splash)), u = 1 - k, x = u * u * 97 + 2 * u * k * 142 + k * k * 214, y = u * u * 83 + 2 * u * k * 6 + k * k * 88;
    const held = t < CUES.release;
    return [
      prop('gull', 40 + t * 6, 74, { key: 'gull-1', up: 44, frame: String(Math.floor(t * 4) % 2) }),
      prop('suit', 72, 139, { scale: 2, frame: held ? 'reach paper' : 'reach' }),
      ...(held ? [] : [prop('sheet', x, 100, { up: 100 - y, frame: k >= 0.98 ? 'float' : String(Math.floor(t * 9) % 4), turn: Math.sin(t * 7) * 0.5, close: true })]),
    ];
  }
  if (beat === 'set-down') {
    const down = t < CUES.walkOff, x = down ? 96 : lerp(96, 142, seg(t, CUES.walkOff, sec)), arrived = beatsOf('intro').find((b) => b.id === 'arrive')!.to;
    return [...shore(arrived + t), prop('case', 108, 123, { alpha: t < CUES.caseDown ? 0 : 1 }), prop('suit', x, 122, { frame: t < CUES.caseDown ? 'stoop case' : down ? 'stoop' : `walk${stride(t)}` })];
  }
  if (beat === 'stick') return [
    prop('steps', 76, 88), prop('case', 38, 60),
    prop('stick', 116, 106, { scale: 1 }),
    prop('weed', 190, 80, { key: 'weed-1' }), prop('prop7', 219, 76), prop('shell', 206, 86, { key: 'shell-3', frame: '1' }),
    prop('shell', 62, 118, { key: 'shell-1', frame: '0' }), prop('shell', 172, 124, { key: 'shell-2', frame: '1' }), prop('weed', 24, 104, { key: 'weed-2', flip: true }),
  ];
  // Picks it up, then walks away from us to the water.
  const bend = t < CUES.toWater, k = seg(t, CUES.toWater, sec);
  return [
    prop('jetty', 92, 74), prop('case', 40, 104, { scale: 0.75 }),
    prop('gull', 60 + t * 6, 74, { key: 'gull-1', up: 42, frame: String(Math.floor(t * 4) % 2) }), prop('gull', 196 - t * 5, 74, { key: 'gull-2', up: 30, scale: 0.75, flip: true, frame: String(Math.floor(t * 4 + 1) % 2) }),
    ...(t < CUES.pickUp ? [prop('stick', 122, 127, { scale: 0.5 })] : []),
    prop('suit', bend ? 104 : lerp(106, 134, k), bend ? 125 : lerp(125, 97, k), { scale: bend ? 1.25 : Math.round(lerp(5, 3, k)) / 4, frame: bend ? (t < CUES.pickUp ? 'stoop' : 'stoop stick') : `away${stride(t)} stick` }),
  ];
}

export const sceneSec = (id: CutsceneId): number => CUTSCENES[id].beats.reduce((s, b) => s + b.sec, 0);
/** Every beat with its start and end on the scene's clock. */
export function beatsOf(id: CutsceneId): { id: string; shot: StoryShot; from: number; to: number }[] {
  let at = 0;
  return CUTSCENES[id].beats.map((b) => ({ id: b.id, shot: b.shot, from: at, to: (at += b.sec) }));
}

export function stageAt(scene: CutsceneId, clock: number): Stage {
  const beats = beatsOf(scene), now = Math.max(0, clock), b = beats.find((x) => now < x.to) ?? beats[beats.length - 1];
  const t = Math.min(now, b.to) - b.from, k = t / (b.to - b.from);
  const props = scene === 'intro' ? introProps(b.id, t, b.to - b.from) : scene === 'ribbon' ? houseProps(b.from + t) : b.shot === 'room' ? roomProps(b.from + t) : pierProps(t);
  return {
    scene, beat: b.id, shot: b.shot, t, k, props,
    pan: b.id === 'parked' ? 44 * ease(seg(t, 0, 1.6)) : 0,
    veil: Math.max(0, 1 - now / FADE_IN_SEC), done: now >= sceneSec(scene),
  };
}

/** One scene playing: its clock, and whether a press may end it yet. */
export class CutscenePlayer {
  clock = 0;
  private skipped = false;
  constructor(readonly id: CutsceneId) {}
  step(dt: number): void { if (!this.done) this.clock += dt; }
  /** A key or a click. True when it skips. */
  press(): boolean {
    if (this.clock < SKIP_GRACE_SEC || this.done) return false;
    return this.skipped = true;
  }
  get stage(): Stage { return stageAt(this.id, this.clock); }
  get done(): boolean { return this.skipped || this.clock >= sceneSec(this.id); }
}

/** The price on the phone, always the shop's own. */
export const listingPrice = (): string => `$${TRUCK.cost.toLocaleString('en-US')}`;

// ---------- when they play ----------

type Run = Pick<GameState, 'scenesSeen'>;
/** True the first time in a run, which is also when the run remembers it. */
export function firstShowing(s: Run, id: CutsceneId): boolean {
  if (s.scenesSeen.includes(id)) return false;
  s.scenesSeen.push(id);
  return true;
}

/** Start over. Until the new fisher is ready, Continue goes back to making them. */
export function beginRun(s: GameState): void {
  s.newGame();
  firstShowing(s, 'intro');
  s.resumeAt = 'newFisher';
}
/** Where Continue goes for this save, ashore apart (scenes/TitleScene.ts): the new fisher's looks, the Harbor, or morning. */
export function continueTo(s: Pick<GameState, 'resumeAt'>): [scene: string, data?: object] {
  if (s.resumeAt === 'newFisher') return ['AvatarCustomize', NEW_FISHER];
  return s.resumeAt === 'harbor' ? ['UpgradeShop'] : ['Transition', { kind: 'morning', next: 'Fishing' }];
}
/** The new fisher is dressed and saved: the next Continue is Day 1. */
export function fisherReady(s: Pick<GameState, 'resumeAt'>): void { s.resumeAt = 'morning'; }

/** Buy a location. `plays` is its scene when this is the first time, for the caller to save and then start. */
export function buyLocation(s: GameState, id: 'truck' | 'sushi'): { bought: boolean; plays: CutsceneId | null } {
  const bought = id === 'truck' ? buyTruck(s) : buySushi(s), scene = id === 'truck' ? 'truck' : 'ribbon';
  return { bought, plays: bought && firstShowing(s, scene) ? scene : null };
}

/** Character Customization for someone new: it leads to the first morning. */
export const NEW_FISHER = { returnTo: 'Transition', returnData: { kind: 'morning', next: 'Fishing' }, newGame: true };
/** Where each scene leads. */
export const AFTER: Record<CutsceneId, string> = { intro: 'AvatarCustomize', truck: 'TruckStudio', ribbon: 'UpgradeShop' };

/** The scenes this save can replay: the intro always, the others with their location. */
export function unlockedScenes(s: Pick<GameState, 'truckOwned' | 'sushiOwned'>): CutsceneId[] {
  return CUTSCENE_ORDER.filter((id) => id === 'intro' || (id === 'truck' ? s.truckOwned : s.sushiOwned));
}
