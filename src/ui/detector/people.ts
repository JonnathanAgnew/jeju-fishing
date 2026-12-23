// People on the beach, painted on top of the avatar renderer: the player seen from behind when walking
// up the sand, beachgoers in swimwear, sunbathers on their towels and a small dog.
import type Phaser from 'phaser';
import { AVATAR_SIZE, CLOTH_COLORS, SKIN_TONES } from '../../config/avatarData';
import { state, type AvatarSettings } from '../../state/GameState';
import { ramp } from '../avatar/color';
import { renderFrame, type FramePose } from '../avatar/render';
import { avatarId } from '../avatarArt';
import { Px, texture } from '../hallabong/px';

const { w: W, h: H } = AVATAR_SIZE;
const INK = 0x1a1830;

export type Suit = 'tee' | 'trunks' | 'bikini' | 'onepiece';
export interface Look extends AvatarSettings { suit: Suit; hat?: { kind: 'sun' | 'cap'; color: number }; }

const at = (px: Px, x: number, y: number): number => { const i = (y * W + x) * 4, d = px.data; return d[i + 3] < 128 ? -1 : (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; };

function frame(a: AvatarSettings, pose: FramePose): Px {
  const p = new Px(W, H);
  p.data.set(renderFrame(a, pose));
  return p;
}

/** Beach clothes: the shirt is found by rendering it in two colours, then turned to skin where it's bare. */
function undress(p: Px, look: Look, pose: FramePose): void {
  if (look.suit === 'tee') return;
  const other = frame({ ...look, top: look.top === 4 ? 9 : 4 }, pose), skin = ramp(SKIN_TONES[look.skin].color), cloth = ramp(CLOTH_COLORS[look.top].color);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (at(p, x, y) === at(other, x, y)) continue;
    const row = y - pose.bob, torso = x >= 8 && x <= 15;
    const covered = torso && (look.suit === 'onepiece' ? row > 15 || x === 9 || x === 14 : look.suit === 'bikini' && (row === 16 || row === 17));
    const tone = x > 14 && x < 17 ? 1 : x < 9 && x > 6 ? 3 : 2;
    p.set(x, y, covered ? cloth[x > 13 ? 1 : 2] : skin[tone]);
  }
  if (look.suit === 'trunks') { p.set(10, 18 + pose.bob, skin[1]); p.set(13, 18 + pose.bob, skin[1]); }
}

function wearHat(p: Px, look: Look, bob: number): void {
  if (!look.hat) return;
  const c = ramp(look.hat.color), row = (y: number, x0: number, x1: number, t: number) => { for (let x = x0; x <= x1; x++) p.set(x, y + bob, x === x1 ? c[1] : x === x0 ? c[3] : c[t]); };
  if (look.hat.kind === 'sun') {
    row(1, 8, 15, 3); row(2, 7, 16, 2); row(3, 7, 16, 2); for (let x = 7; x <= 16; x++) p.set(x, 4 + bob, 0xfff6e0);
    row(5, 3, 20, 2); row(6, 4, 19, 1);
    for (let x = 3; x <= 20; x++) p.set(x, 4 + bob, x < 7 || x > 16 ? INK : 0xfff6e0);
    for (const [x, y] of [[2, 5], [21, 5], [3, 6], [20, 6]]) p.set(x, y + bob, INK);
    for (let x = 8; x <= 15; x++) p.set(x, bob, INK);
  } else { row(2, 8, 15, 3); row(3, 7, 16, 2); row(4, 7, 16, 2); row(5, 7, 19, 1); for (let x = 8; x <= 15; x++) p.set(x, 1 + bob, INK); p.set(20, 5 + bob, INK); }
}

/** Seen from behind: whatever covers the crown also covers the back of the head. */
function fromBehind(p: Px, bob: number, hair: number): void {
  const c = ramp(hair);
  for (let y = 5 + bob; y <= 12 + bob; y++) for (let x = 7; x <= 16; x++) {
    if (y === 12 + bob && (x < 9 || x > 14)) continue;
    p.set(x, y, (x + y) % 5 === 0 ? c[1] : x > 14 || y > 10 + bob ? c[1] : x < 10 && y < 8 + bob ? c[3] : c[2]);
  }
}

/** Both hands up for the ball. */
function reachUp(p: Px, look: Look): void {
  const skin = ramp(SKIN_TONES[look.skin].color);
  for (const [x0, x1] of [[3, 6], [17, 20]]) {
    for (let y = 16; y < 24; y++) for (let x = x0; x <= x1; x++) if (x < 7 || x > 16) p.data[(y * W + x) * 4 + 3] = 0;
    for (let y = 2; y < 17; y++) for (let x = x0; x <= x1; x++) p.set(x, y, y === 2 || x === x0 || x === x1 ? INK : skin[x === x0 + 1 ? 2 : 1]);
  }
}

const pose = (legs: FramePose['legs'], bob: number, blink = false, look = 0, swing = 0): FramePose => ({ legs, bob, blink, look, swing });
const POSES = [pose('stand', 0), pose('stand', 1), pose('stand', 0, true), pose('stepL', 1, false, 1, 1), pose('stand', 0, false, 1), pose('stepR', 1, false, 1, -1)];
const UP = POSES.length; // hands up
export type Move = 'idle' | 'walk' | 'reach';

/** A sheet of front and back frames with idle, walk and hands-up animations. */
function sheet(scene: Phaser.Scene, key: string, make: (i: number, p: FramePose, back: boolean) => Px): string {
  if (!scene.textures.exists(key)) {
    const n = UP + 1, tex = scene.textures.createCanvas(key, W * n, H * 2)!;
    for (let b = 0; b < 2; b++) for (let i = 0; i < n; i++) {
      tex.getContext().drawImage(make(i, POSES[i] ?? POSES[0], b === 1).canvas(), i * W, b * H);
      tex.add(b * n + i, 0, i * W, b * H, W, H);
    }
    tex.refresh();
    for (const [name, o] of [['front', 0], ['back', n]] as const) {
      const anim = (m: Move, fr: [number, number][]) => scene.anims.create({ key: `${key}-${name}-${m}`, frames: fr.map(([f, duration]) => ({ key, frame: f + o, duration })), frameRate: 1000, repeat: -1 });
      anim('idle', [[0, 560], [1, 520], [0, 560], [1, 520], [0, 380], [2, 130], [1, 520]]);
      anim('walk', [[3, 130], [4, 130], [5, 130], [4, 130]]);
      anim('reach', [[UP, 200]]);
    }
  }
  return key;
}

/** The player: their own look from the front, and from behind for walking up the beach. */
export function playerSheet(scene: Phaser.Scene): string {
  const a = state.avatar;
  return sheet(scene, `beach-me-${avatarId(a)}`, (_, p, back) => {
    const f = frame(a, p), crown = at(f, 11, 4 + p.bob);
    if (back) fromBehind(f, p.bob, crown);
    return f;
  });
}

export function beachgoerSheet(scene: Phaser.Scene, look: Look): string {
  return sheet(scene, `beach-npc-${avatarId(look)}-${look.suit}`, (i, p, back) => {
    const f = frame(look, p), crown = at(f, 11, 4 + p.bob);
    undress(f, look, p);
    if (back) fromBehind(f, p.bob, crown);
    wearHat(f, look, p.bob);
    if (i === UP) reachUp(f, look);
    return f;
  });
}

export const playMove = (s: Phaser.GameObjects.Sprite, key: string, m: Move, back: boolean): void => { s.play(`${key}-${back ? 'back' : 'front'}-${m}`, true); };

// ------------------------------------------------------------------ sunbathers and the dog

const TOWELS: [number, number][] = [[0xff8fa8, 0xfff4ec], [0x4fc4c8, 0xfff4d8], [0xffc84a, 0xfff8e4], [0xa58ae0, 0xf4ecff], [0xff8a5c, 0xffeec8]];

/** Someone flat out on a striped towel, head to the left. */
export function sunbather(scene: Phaser.Scene, i: number): string {
  return texture(scene, `beach-sun-${i}`, () => {
    const p = new Px(40, 20), [a, b] = TOWELS[i % TOWELS.length], skin = ramp(SKIN_TONES[[2, 5, 3, 6, 1][i % 5]].color);
    const suit = ramp([0xe04a6a, 0x2c6aa8, 0x2aa58c, 0xf0a020, 0x7a4ac0][i % 5]), hair = ramp([0x4a2e1e, 0x24202a, 0xc89048, 0x24202a, 0x9a3a22][i % 5]);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 34; x++) p.set(2 + x + (13 - y) * 0.2, 4 + y, x < 2 || x > 31 ? b : Math.floor(x / 4) % 2 ? a : b);
    for (let x = 3; x < 36; x++) if (x % 2) p.set(x < 18 ? 2 : 37, 4 + (x % 14), b, 0.9);
    const q = new Px(40, 20), bar = (x: number, y: number, w: number, h: number, r: number[]) => { for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) q.set(x + k, y + j, j === 0 ? r[3] : j === h - 1 ? r[1] : r[2]); };
    bar(15, 5, 6, 2, skin); bar(15, 13, 6, 2, skin); // arms
    bar(13, 7, 11, 6, skin);
    if (i % 2 === 0) { bar(15, 7, 3, 6, suit); bar(21, 7, 4, 6, suit); } else bar(20, 7, 6, 6, suit);
    bar(25, 7, 9, 2, skin); bar(25, 11, 9, 2, skin); q.rect(34, 6, 1, 3, skin[2]); q.rect(34, 10, 1, 3, skin[2]);
    q.ellipse(9, 10, 3.6, 3.6, skin[2]);
    for (let y = 6; y <= 14; y++) for (let x = 5; x < 9; x++) if (Math.hypot(x - 9, y - 10) < 4.2 && x < 8) q.set(x, y, hair[y < 9 ? 3 : 2]);
    q.rect(9, 8, 2, 4, 0x20202c); q.set(9, 8, 0x7ad0e0); // shades
    q.outline(INK);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 40; x++) { const c = (y * 40 + x) * 4; if (q.data[c + 3]) p.set(x, y, [q.data[c], q.data[c + 1], q.data[c + 2]]); }
    return p;
  });
}

/** Churro, a small caramel dog, in two trotting frames. */
export function dogFrame(scene: Phaser.Scene, f: 0 | 1): string {
  return texture(scene, `beach-dog-${f}`, () => {
    const p = new Px(19, 14), c = ramp(0xd08a48);
    p.rect(4, 5, 9, 4, c[2]); p.rect(4, 5, 9, 1, c[3]); p.rect(5, 8, 7, 1, 0xfff0d8);
    p.rect(11, 2, 5, 5, c[2]); p.rect(11, 2, 5, 1, c[3]); p.rect(15, 4, 2, 2, 0xfff0d8); p.set(17, 4, INK); p.set(14, 4, INK); p.rect(10, 2, 2, 4, c[1]);
    p.rect(11, 7, 3, 1, 0xe0405a);
    p.set(3, 4 - f, c[2]); p.set(2, 3 - f, c[2]); p.set(2, 2 - f, 0xfff0d8);
    for (const x of f ? [5, 7, 10, 12] : [4, 8, 9, 12]) p.rect(x, 9, 1, 3, c[x % 2 ? 2 : 1]);
    p.outline(INK);
    return p;
  });
}
