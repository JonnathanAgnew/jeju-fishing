// The four on the sand, at twice the avatar's size: you, Nico the lifeguard and two locals. Every pose is the avatar's own
// frame with its arms redrawn. Phaser moves them where systems/Volleyball.ts says, and they reach for the ball in time.
import type Phaser from 'phaser';
import { CLOTH_COLORS, SKIN_TONES } from '../../config/avatarData';
import { HIT, type TeamDef, type TeamId } from '../../config/volleyballData';
import type { RegularId } from '../../config/regularsData';
import { state, type AvatarSettings } from '../../state/GameState';
import { sideOf, type Shot, type Side, type VolleyMatch, type Who } from '../../systems/Volleyball';
import { ramp } from '../avatar/color';
import { FH, FW, type FramePose, renderFrame } from '../avatar/render';
import { Px } from '../hallabong/px';
import { asHud } from '../hud';
import { GROUND, toWorld } from './court';

const INK = 0x1a1830;
const SCALE = 2;
/** Room round the 24x32 figure for raised arms, in its own pixels. */
const PAD = { x: 10, top: 12 };
const W = FW + PAD.x * 2, H = FH + PAD.top;
/** Everyone stands a little behind the ball, so it meets their hands and not their hair. */
const BEHIND = 9;

const cloth = (name: string): number => CLOTH_COLORS.findIndex((c) => c.name === name);
type Detail = (p: Px, up: number) => void;
interface Look {
  avatar: AvatarSettings;
  /** A shirt color that isn't in the shop, or bare skin. */
  shirt?: number | 'bare';
  /** Drawn over the head and chest; `up` is how far the breath has lowered them. */
  extra?: Detail;
}
const person = (body: 'male' | 'female', hair: number, hairColor: number, skin: number, top: string, bottom: string, outfit = 0): AvatarSettings => ({ body, hair, hairColor, skin, outfit, top: cloth(top), bottom: cloth(bottom) });

/** One run per row: [row, first column, last column, color]. */
const runs = (...rows: [number, number, number, number][]): Detail => (p, up) => { for (const [y, a, b, c] of rows) for (let x = a; x <= b; x++) p.set(x, y + up, c); };
const both = (...all: Detail[]): Detail => (p, up) => { for (const d of all) d(p, up); };

const headband = (c: number): Detail => { const r = ramp(c); return runs([4, 7, 16, r[2]], [5, 7, 16, r[1]], [4, 8, 11, r[3]], [4, 5, 6, r[1]], [5, 4, 5, r[2]], [6, 4, 4, r[1]]); };

const NICO: Look = {
  avatar: person('male', 6, 5, 4, 'White', 'Coral'), shirt: 'bare',
  extra: both(
    runs([3, 7, 16, 0xd83a44], [4, 7, 16, 0xf0525a], [5, 7, 20, 0xf0525a], [6, 13, 20, 0xb02a3c], [4, 10, 12, 0xfff4e4], [3, 11, 11, 0xfff4e4], [5, 11, 11, 0xfff4e4]),
    // Zinc on the nose, and the whistle on its cord.
    runs([10, 13, 14, 0xfff8ec], [14, 9, 9, 0xf5d94a], [14, 14, 14, 0xf5d94a], [15, 10, 10, 0xf5d94a], [15, 13, 13, 0xf5d94a], [16, 11, 12, 0xf5d94a], [17, 11, 13, 0xffe88a], [18, 11, 12, 0xd8a030]),
  ),
};

const REGULAR: Record<RegularId, Look> = {
  moon: { avatar: person('male', 0, 6, 2, 'Navy', 'Sand'), extra: both(
    runs([0, 8, 15, INK], [1, 6, 17, 0xf6f4ea], [2, 5, 18, 0xf6f4ea], [3, 6, 17, 0xc8ccd8], [4, 6, 17, 0x2c4a86], [5, 6, 17, 0x2c4a86], [6, 6, 19, 0x141c38], [4, 11, 12, 0xffd04a], [5, 11, 12, 0xffd04a]),
    runs([10, 6, 7, 0xf4f4f0], [11, 6, 10, 0xf4f4f0], [11, 14, 17, 0xf4f4f0], [12, 6, 17, 0xf4f4f0], [13, 7, 16, 0xf4f4f0], [14, 8, 15, 0xe0e2ea], [15, 10, 13, 0xc4c8d4], [17, 9, 9, 0xffd04a], [17, 14, 14, 0xffd04a], [19, 9, 9, 0xffd04a], [19, 14, 14, 0xffd04a]),
  ) },
  elder: { avatar: person('male', 9, 6, 2, 'Sand', 'Charcoal'), shirt: 0x3f9a6a, extra: both(
    runs([1, 8, 15, 0xfafaf4], [2, 7, 16, 0xfafaf4], [3, 6, 17, 0xfafaf4], [4, 6, 8, 0xd4d8e0], [4, 15, 17, 0xfafaf4], [5, 6, 7, 0xfafaf4], [5, 16, 17, 0xd4d8e0], [6, 6, 6, 0xfafaf4], [6, 17, 17, 0xd4d8e0], [7, 6, 6, 0xfafaf4], [7, 8, 10, 0xfafaf4], [7, 13, 15, 0xfafaf4]),
    runs([11, 9, 14, 0xfafaf4], [12, 9, 14, 0xfafaf4], [13, 10, 13, 0xfafaf4], [14, 10, 13, 0xe4e6ec], [15, 11, 12, 0xd4d8e0], [16, 9, 9, 0xf6eccc], [16, 14, 14, 0xf6eccc], [18, 11, 12, 0xe0507a], [19, 11, 12, 0xe0507a], [20, 8, 15, 0xf4ead4]),
  ) },
  bora: { avatar: person('female', 4, 4, 3, 'Turquoise', 'Turquoise'), shirt: 0x20607a, extra: runs([15, 8, 9, 0x3fd8c8], [15, 14, 15, 0x3fd8c8], [16, 12, 12, 0xff7a9a], [17, 12, 12, 0xff7a9a], [18, 12, 12, 0xff7a9a], [19, 12, 12, 0xff7a9a], [20, 8, 15, 0x3fd8c8], [3, 9, 12, 0xffe08a], [4, 8, 10, 0xffe08a]) },
  baek: { avatar: person('male', 1, 1, 1, 'Charcoal', 'Charcoal'), extra: both(
    runs([0, 7, 15, INK], [1, 5, 18, 0xb03a5c], [2, 4, 19, 0xb03a5c], [3, 4, 19, 0xb03a5c], [4, 5, 18, 0x7a2444], [1, 7, 11, 0xd8607e], [0, 12, 12, 0xb03a5c]),
    runs([7, 8, 11, 0xf0d060], [7, 13, 16, 0xf0d060], [10, 8, 11, 0xf0d060], [10, 13, 16, 0xf0d060], [8, 8, 8, 0xf0d060], [9, 8, 8, 0xf0d060], [8, 11, 13, 0xf0d060], [9, 11, 11, 0xf0d060], [9, 13, 13, 0xf0d060], [8, 16, 16, 0xf0d060], [9, 16, 16, 0xf0d060]),
    runs([13, 8, 15, 0xf0b83a], [14, 7, 16, 0xf0b83a], [15, 8, 15, 0xb87a20], [16, 13, 15, 0xf0b83a], [17, 13, 15, 0xf0b83a], [18, 13, 14, 0xb87a20]),
  ) },
  haneul: { avatar: person('female', 4, 1, 1, 'Forest', 'Navy'), shirt: 0x5a9080, extra: runs([0, 9, 14, INK], [1, 7, 16, 0x8a68d0], [2, 6, 17, 0x8a68d0], [3, 6, 17, 0x9a78e0], [4, 6, 17, 0x8a68d0], [5, 5, 18, 0x5c3f9c], [6, 5, 18, 0x5c3f9c], [2, 8, 8, 0xb79aee], [3, 11, 11, 0xb79aee], [2, 14, 14, 0xb79aee], [4, 9, 9, 0xb79aee], [4, 14, 14, 0xb79aee]) },
  sora: { avatar: person('female', 0, 3, 0, 'White', 'Navy'), shirt: 0xf6efdc, extra: both(
    runs([-3, 10, 14, INK], [-2, 9, 15, 0xa8452a], [-1, 8, 16, 0xa8452a], [0, 8, 16, 0xa8452a], [1, 9, 15, 0x7a2e20], [-2, 10, 12, 0xd87040], [-1, 10, 11, 0xd87040]),
    runs([-3, 17, 18, 0xf2d49a], [-2, 16, 17, 0xf2d49a], [0, 7, 7, 0xf2d49a], [1, 6, 6, 0x4ad0c8], [2, 5, 5, 0x4ad0c8]),
    runs([16, 9, 10, 0xf39a2b], [17, 9, 10, 0xf39a2b], [18, 13, 14, 0x2fb0b8], [19, 14, 14, 0x2fb0b8], [20, 9, 10, 0xe0507a], [16, 14, 14, 0x5ab06a]),
  ) },
};

/** The two from each rival restaurant wear its color. */
const CREW: Partial<Record<TeamId, [AvatarSettings, AvatarSettings]>> = {
  udo: [person('male', 4, 1, 4, 'White', 'Navy'), person('female', 2, 0, 2, 'White', 'Navy')],
  seongsan: [person('female', 7, 2, 3, 'White', 'Charcoal'), person('male', 2, 0, 5, 'White', 'Charcoal')],
  halla: [person('male', 5, 0, 3, 'White', 'Navy'), person('male', 7, 6, 2, 'White', 'Navy')],
  kim: [person('female', 8, 6, 2, 'White', 'Navy'), person('female', 5, 0, 4, 'White', 'Navy')],
};
const looksOf = (team: TeamDef): [Look, Look] => (team.players
  ? [REGULAR[team.players[0]], REGULAR[team.players[1]]]
  : (CREW[team.id]!.map((avatar) => ({ avatar, shirt: team.color, extra: headband(team.color) })) as [Look, Look]));

// ---------- poses ----------

type Pt = [number, number];
/** An arm from the shoulder through the elbow to the hand. Null keeps the avatar's own. */
interface Pose { legs: FramePose['legs']; bob: number; blink?: boolean; swing?: number; far: Pt[] | null; near: Pt[] | null; flat?: boolean }
const AT = { far: [7, 16] as Pt, near: [16, 16] as Pt };
const pose = (legs: FramePose['legs'], bob: number, far: Pt[] | null = null, near: Pt[] | null = null, o: Partial<Pose> = {}): Pose => ({ legs, bob, far, near, ...o });
/** Facing right. Rows count down from the top of the head, so a hand over it has a negative one. */
const POSES = {
  idle0: pose('stand', 0), idle1: pose('stand', 1), blink: pose('stand', 0, null, null, { blink: true }),
  run0: pose('stepL', 1, [[4, 19], [8, 21]], [[20, 19], [23, 16]]), run1: pose('stand', 0, [[4, 20], [5, 23]], [[20, 20], [21, 22]]),
  run2: pose('stepR', 1, [[4, 20], [2, 22]], [[19, 20], [22, 20]]), run3: pose('stand', 0, [[4, 20], [5, 23]], [[20, 20], [21, 22]]),
  ready: pose('stand', 2, [[10, 21], [19, 20]], [[20, 20], [23, 18]]),
  dig: pose('stand', 2, [[14, 21], [25, 19]], [[19, 20], [26, 18]]), digUp: pose('stand', 0, [[14, 17], [25, 13]], [[19, 17], [26, 12]]),
  setReady: pose('stand', 1, [[5, 11], [10, 0]], [[20, 11], [19, 1]]), setUp: pose('stand', 0, [[7, 6], [12, -6]], [[20, 6], [19, -6]]),
  hold: pose('stand', 0, null, [[19, 19], [23, 18]]), toss: pose('stepR', 0, [[4, 18], [3, 21]], [[21, 13], [25, 6]]),
  cock: pose('stepL', 0, [[3, 10], [0, 3]], [[20, 9], [24, 2]]), smash: pose('stepR', 0, [[4, 19], [6, 22]], [[21, 5], [18, -3]]), follow: pose('stand', 0, [[4, 19], [3, 22]], [[22, 14], [26, 20]]),
  cheer0: pose('stand', 0, [[3, 9], [1, 0]], [[20, 9], [23, 0]]), cheer1: pose('stepL', 0, [[3, 9], [2, -3]], [[20, 9], [22, -3]]),
  slump: pose('stand', 2, [[5, 21], [6, 26]], [[18, 21], [17, 26]], { blink: true }),
  dive: pose('stepL', 0, [[7, 6], [9, -8]], [[17, 6], [15, -9]], { flat: true }),
} satisfies Record<string, Pose>;
type PoseId = keyof typeof POSES;
const IDS = Object.keys(POSES) as PoseId[];

const at = (d: Uint8ClampedArray, x: number, y: number): number => { const i = (y * FW + x) * 4; return d[i + 3] < 128 ? -1 : (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; };

/** The avatar in a pose, with its shirt changed if the look asks: cloth is whatever changes when the shop color does. */
function body(look: Look, p: Pose): Uint8ClampedArray {
  const fp: FramePose = { legs: p.legs, bob: p.bob, blink: p.blink ?? false, look: 1, swing: p.swing ?? 0 }, a = look.avatar, d = renderFrame(a, fp);
  if (look.shirt === undefined) return d;
  const top = a.top === 4 ? 9 : 4, o = renderFrame({ ...a, top }, fp), from = ramp(CLOTH_COLORS[a.top].color), to = ramp(look.shirt === 'bare' ? SKIN_TONES[a.skin].color : look.shirt);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const c = at(d, x, y);
    if (c < 0 || c === at(o, x, y)) continue;
    // Prints on the shirt go plain.
    const tone = from.indexOf(c), v = to[tone < 0 ? 2 : tone], i = (y * FW + x) * 4;
    d[i] = v >> 16; d[i + 1] = (v >> 8) & 255; d[i + 2] = v & 255;
  }
  return d;
}

/** A three-pixel limb with an ink edge. */
function limb(p: Px, pts: Pt[], sleeve: number, skin: number, dark: number, behind: boolean): void {
  const dots: [number, number, number][] = [], total = pts.length - 1;
  for (let s = 0; s < total; s++) {
    const [[x0, y0], [x1, y1]] = [pts[s], pts[s + 1]], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) dots.push([Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), (s + i / n) / total]);
  }
  const put = (x: number, y: number, c: number) => p.set(x + PAD.x, y + PAD.top, c);
  for (const [x, y] of dots) for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) if ((j > -1 && j < 2) || (i > -1 && i < 2)) put(x + i, y + j, INK);
  for (const [x, y, k] of dots) { const c = k < 0.34 ? sleeve : behind ? dark : skin; put(x, y, c); put(x + 1, y, c); put(x, y + 1, c); put(x + 1, y + 1, k < 0.34 ? sleeve : dark); }
}

/** One finished frame, on the padded canvas. */
function paint(look: Look, p: Pose): Px {
  const d = body(look, p), out = new Px(W, H), female = look.avatar.body === 'female', [a0, a1] = female ? [5, 18] : [4, 19], U = p.bob;
  const sleeve = at(d, a1, 16 + U), hand = ramp(SKIN_TONES[look.avatar.skin].color), arms = p.far && p.near, edge = female ? [7, 16] : [6, 17];
  if (arms) {
    // Take the hanging arms off, and close the shirt's side where they were.
    for (let y = 14 + U; y <= Math.min(FH - 1, 24 + U); y++) for (const [lo, hi, rim] of [[a0 - 1, edge[0], edge[0]], [edge[1], a1 + 1, edge[1]]]) for (let x = lo; x <= hi; x++) {
      const i = (y * FW + x) * 4, side = x === rim && y >= 15 + U && y <= 22 + U;
      if (y < 15 + U && x === rim) continue;
      d[i] = INK >> 16; d[i + 1] = (INK >> 8) & 255; d[i + 2] = INK & 255; d[i + 3] = side ? 255 : 0;
    }
    limb(out, [[AT.far[0], AT.far[1] + U], ...p.far!], sleeve < 0 ? hand[1] : sleeve, hand[1], hand[1], true);
  }
  const fig = new Px(FW, FH + 4);
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const c = at(d, x, y); if (c >= 0) fig.set(x, y + 4, c); }
  look.extra?.(fig, U + 4);
  for (let y = 0; y < FH + 4; y++) for (let x = 0; x < FW; x++) { const i = (y * FW + x) * 4; if (fig.data[i + 3] > 127) out.set(x + PAD.x, y - 4 + PAD.top, [fig.data[i], fig.data[i + 1], fig.data[i + 2]]); }
  if (arms) limb(out, [[AT.near[0] - 1, AT.near[1] + U], ...p.near!], sleeve < 0 ? hand[2] : sleeve, hand[2], hand[1], false);
  return out;
}
/** Laid out along the sand, head first: a quarter turn, pixel for pixel. */
function laid(p: Px): Px {
  const o = new Px(H, W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (p.data[i + 3] > 127) o.set(H - 1 - y, x, [p.data[i], p.data[i + 1], p.data[i + 2]]); }
  return o;
}

let sheets = 0;
/** Pictures of one look in every pose. Painted fresh for each match, because the player may have changed clothes. */
function pictures(scene: Phaser.Scene, look: Look): Record<PoseId, string> {
  const id = sheets++, keys = {} as Record<PoseId, string>;
  for (const k of IDS) { const pic = paint(look, POSES[k]); scene.textures.addCanvas(keys[k] = `volley-${id}-${k}`, ((POSES[k] as Pose).flat ? laid(pic) : pic).canvas()); }
  return keys;
}

// ---------- on the sand ----------

const JUMP = { up: 0.26, down: 0.3, high: 15 };
/** Seconds each hit's follow-through is held. */
const HELD: Record<Shot, number> = { serve: 0.4, dig: 0.34, set: 0.36, spike: 0.4 };
const DIVE = 1.1;

interface Figure { img: Phaser.GameObjects.Image; shade: Phaser.GameObjects.Graphics; keys: Record<PoseId, string>; lift: number; from: number; act: { shot: Shot | 'dive'; u: number } | null; way: 1 | -1; clock: number }

export class Players {
  private figures = {} as Record<Who, Figure>;
  private marker: Phaser.GameObjects.Graphics;
  private party: Side | null = null;

  constructor(private scene: Phaser.Scene, team: TeamDef) {
    const [front, back] = looksOf(team), looks: Record<Who, Look> = { you: { avatar: state.avatar }, nico: NICO, front, back };
    // The two at the net stand a step farther off, so nobody covers you.
    for (const [who, depth] of [['nico', 10], ['front', 10.5], ['back', 11], ['you', 12]] as const) {
      const keys = pictures(scene, looks[who]);
      this.figures[who] = { keys, shade: scene.add.graphics().setDepth(4), img: scene.add.image(0, 0, keys.idle0).setOrigin(0.5, 1).setScale(SCALE).setDepth(depth), lift: 0, from: 0, act: null, way: sideOf(who) === 'us' ? 1 : -1, clock: 0 };
    }
    this.marker = asHud(scene.add.graphics().setDepth(24));
    scene.events.once('shutdown', () => { for (const f of Object.values(this.figures)) this.forget(f.keys); });
  }

  private forget(keys: Record<PoseId, string>): void { for (const k of Object.values(keys)) if (this.scene.textures.exists(k)) this.scene.textures.remove(k); }

  /** Two new opponents walk on. */
  setTeam(team: TeamDef): void {
    const looks = looksOf(team);
    (['front', 'back'] as const).forEach((who, i) => { const f = this.figures[who], old = f.keys; f.keys = pictures(this.scene, looks[i]); f.img.setTexture(f.keys.idle0); this.forget(old); });
    this.party = null;
  }

  /** Call when someone hits the ball, for the follow-through. */
  hit(who: Who, shot: Shot): void { const f = this.figures[who]; f.act = { shot, u: 0 }; f.from = Math.max(f.lift, shot === 'spike' ? JUMP.high * 0.7 : 0); }
  /** A last reach for a ball that's gone. */
  dive(who: Who): void { this.figures[who].act = { shot: 'dive', u: 0 }; }
  /** One side throws its arms up, and the other hangs its heads, until the next serve. */
  celebrate(side: Side): void { this.party = side; }

  update(m: VolleyMatch, t: number, dt: number): void {
    if (m.phase === 'rally' || m.phase === 'serve') this.party = null;
    (Object.keys(this.figures) as Who[]).forEach((who, i) => this.pose(who, this.figures[who], m, t + i * 0.37, dt));
    this.mark(m, t);
  }

  private pose(who: Who, f: Figure, m: VolleyMatch, t: number, dt: number): void {
    const p = m.players[who], home = sideOf(who) === 'us' ? 1 : -1, b = m.ball, mine = m.phase === 'rally' && b?.next?.who === who, left = m.closing;
    const inReach = mine && Math.abs(p.x - b!.to.x) <= HIT.reach + 6;
    f.clock += dt * (p.speed / 13);
    if (f.act) { f.act.u += dt; if (f.act.u > (f.act.shot === 'dive' ? DIVE : HELD[f.act.shot])) f.act = null; }

    // Up for a spike so the top of the jump meets the ball.
    const jumping = inReach && b!.next!.shot === 'spike' && left < JUMP.up;
    if (jumping) f.lift = JUMP.high * (1 - (Math.max(-JUMP.up, left) / JUMP.up) ** 2);
    else if (f.act?.shot === 'spike') f.lift = f.from * Math.max(0, 1 - (f.act.u / JUMP.down) ** 2);
    else f.lift = Math.max(0, f.lift - dt * 110);

    f.way = home;
    let id: PoseId = t % 3.7 < 0.13 ? 'blink' : Math.floor(t * 1.8) % 2 ? 'idle1' : 'idle0';
    const running = p.going !== 0;
    if (f.act) id = ({ serve: 'toss', dig: 'digUp', set: 'setUp', spike: f.act.u < 0.12 ? 'smash' : 'follow', dive: 'dive' } as const)[f.act.shot];
    else if (jumping) id = left > 0.05 ? 'cock' : 'smash';
    else if (inReach && left < 0.4) id = b!.next!.shot === 'dig' ? 'dig' : b!.next!.shot === 'set' ? 'setReady' : 'ready';
    else if (running) { id = (['run0', 'run1', 'run2', 'run3'] as const)[Math.floor(f.clock) % 4]; f.way = p.going === -1 ? -1 : 1; }
    else if (this.party) id = this.party === sideOf(who) ? (Math.floor(t * 5) % 2 ? 'cheer1' : 'cheer0') : 'slump';
    else if (m.phase === 'serve' && Math.abs(p.x) > 130 && sideOf(who) === m.server) id = 'hold';
    else if (m.phase === 'rally' && (mine || (b?.next && sideOf(b.next.who) === sideOf(who)))) id = 'ready';

    const flat = id === 'dive', x = toWorld(p.x) - home * (running && !inReach ? 0 : BEHIND), hop = this.party === sideOf(who) && !f.act && !running ? Math.abs(Math.sin(t * 8)) * 6 : 0;
    const slide = flat ? Math.min(1, f.act!.u / 0.25) * 10 * home : 0;
    // A diver lies along the bottom of a wider picture.
    f.img.setTexture(f.keys[id]).setFlipX(f.way < 0).setPosition(Math.round(x + slide), GROUND + (flat ? 18 : 0) - Math.round(f.lift + hop));
    const g = f.shade.clear(), w = (flat ? 30 : 17) - (f.lift + hop) * 0.25;
    g.fillStyle(0x3a1444, 0.36);
    for (let j = -3; j <= 3; j++) { const r = Math.round(w * Math.sqrt(1 - (j / 3.6) ** 2)); g.fillRect(Math.round(x + slide) - r, GROUND + j, r * 2, 1); }
  }

  /** A small arrow over your head: gold while a ball is yours, pale while you may walk about. */
  private mark(m: VolleyMatch, t: number): void {
    const g = this.marker.clear(), f = this.figures.you;
    if (m.phase === 'over' || (m.yours && m.closing < 0.3)) return;
    const x = Math.round(f.img.x), y = Math.round(f.img.y - 76 - Math.abs(Math.sin(t * 4)) * 3), c = m.yours ? 0xffd93a : 0xffffff, a = m.yours ? 1 : 0.6;
    for (let i = 0; i < 6; i++) g.fillStyle(0x2a1838, a).fillRect(x - 7 + i, y + i - 1, 14 - i * 2, 3);
    for (let i = 0; i < 5; i++) g.fillStyle(c, a).fillRect(x - 5 + i, y + i, 10 - i * 2, 1);
  }
}
