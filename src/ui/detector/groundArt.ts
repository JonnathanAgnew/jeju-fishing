// The ground of the whole beach in one texture: pavement and boardwalk, dunes, open sand, wet sand with
// its tide pools, and the shallows. Seen from above at an angle, sun high on the left.
import type Phaser from 'phaser';
import { BEACH, COURT, FOOT, POOLS, PROPS } from '../../config/detectorData';
import { bayer, lerpRGB, rgb } from '../art';
import { hash, Px, texture } from '../hallabong/px';
import { paintStreet } from './streetArt';

const { width: W, height: H, street, deckTo } = BEACH;
const N = 64, lattice = Float32Array.from({ length: N * N }, (_, i) => hash(i % N, Math.floor(i / N) + 0.5));
/** Smooth value noise, 0 to 1. */
export function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const at = (a: number, b: number) => lattice[(b & (N - 1)) * N + (a & (N - 1))];
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

/** Where the water's edge rests; the foam breathes a few pixels either side of it. */
export const shoreY = (x: number): number => BEACH.shore + 4 + (noise(x / 120, 3) - 0.5) * 16 + (noise(x / 34, 9) - 0.5) * 5;
const wetY = (x: number): number => shoreY(x) - 44 + (noise(x / 70, 21) - 0.5) * 14;

const DECK = [0xd9a57c, 0xe3b48a, 0xcf9870, 0xdcab80];
const SEA = [0xb8f2e2, 0x8be6da, 0x5fd6d2, 0x36bccb, 0x2399bd, 0x1f7fb0];

function ground(x: number, y: number, shore: number, wet: number): number {
  const b = bayer(x, y);
  if (y < street + 13) { // pavement with a coral ribbon winding through it
    const wave = street + 6 + Math.sin(x * 0.075) * 2.6;
    if (y < street + 1) return 0xc9a9a8;
    if (Math.abs(y - wave) < 1.6) return 0xff9e8c;
    return Math.abs(y - wave - 3) < 0.8 ? 0xffe2ae : y > street + 11 ? 0xd8bfb4 : (x + (y > street + 6 ? 8 : 0)) % 16 === 0 ? 0xeddccd : 0xfaeee0;
  }
  if (y < deckTo) { // planks
    const row = Math.floor((y - street - 13) / 5), seam = (y - street - 13) % 5, joint = (x + row * 37) % 72;
    if (y >= deckTo - 3) return y === deckTo - 3 ? 0xf0cba2 : y === deckTo - 2 ? 0x9a6a50 : 0x74503f;
    if (seam === 4) return 0xa8745a;
    if (joint === 0) return 0xb27d60;
    if ((joint === 2 || joint === 70) && seam === 2) return 0x8f6350;
    const plank = DECK[Math.floor(hash(row, Math.floor((x + row * 37) / 72)) * 4)];
    return seam === 0 ? 0xeec59a : noise(x / 14, row * 3 + seam) > 0.72 ? 0xc99068 : plank;
  }
  if (y > shore + 26) { // the sea floor falling away
    const t = Math.min(1, (y - shore - 26) / 96) * 5, k = Math.min(4, Math.floor(t));
    const c = t - k > b ? SEA[k + 1] : SEA[k];
    return noise(x / 26, y / 7) > 0.74 && y < shore + 90 ? SEA[Math.min(5, k + 2)] : c;
  }
  if (y > wet + 6) { // wet sand, darker and glossier toward the water
    const k = (y - wet) / 46;
    if (noise(x / 40, y / 3.4) > 0.66 + (1 - k) * 0.2) return 0xd9c9a4;
    return k > 0.55 + b * 0.5 ? 0xc79c6c : 0xd4ab78;
  }
  if (y > wet - 6) return (y - wet + 6) / 12 > b ? 0xd4ab78 : 0xe8c893;
  const dune = y < 246 ? 1 - Math.abs(y - 214) / 34 : 0;
  const v = noise(x / 74, y / 34) * 0.62 + noise(x / 19, y / 9) * 0.38 + dune * (noise(x / 60, 40) - 0.35) * 0.5;
  // Wind ripples run in patches, each a lit line over a shaded one.
  const patch = noise(x / 46 + 11, y / 22 + 5), phase = (y / 4.6 + noise(x / 26, y / 30) * 5) % 1;
  if (patch > 0.58 && phase < 0.42) return phase < 0.2 ? 0xe6c78f : 0xfff3d2;
  const q = v + (b - 0.5) * 0.16;
  return q > 0.62 ? 0xfdefc8 : q > 0.4 ? 0xf8e4b4 : q > 0.28 ? 0xf1d8a2 : 0xe9cb92;
}

/** Below 1 inside a pool, a wobbly ellipse. */
export const poolEdge = (o: { x: number; y: number; rx: number; ry: number }, x: number, y: number): number => ((x - o.x) / o.rx) ** 2 + ((y - o.y) / o.ry) ** 2 + 0.16 * Math.sin(x * 0.3 + o.x) + 0.09 * Math.sin(x * 0.77);

function paintPools(p: Px): void {
  for (const o of POOLS) for (let y = o.y - o.ry - 5; y <= o.y + o.ry + 6; y++) for (let x = o.x - o.rx - 7; x <= o.x + o.rx + 7; x++) {
    const d = poolEdge(o, x, y);
    if (d > 1.32) continue;
    if (d > 1) { p.set(x, y, y < o.y ? 0xa87f58 : 0xf6deac); continue; } // shaded lip behind, lit one in front
    const v = (y - o.y) / o.ry + (bayer(x, y) - 0.5) * 0.7, back = poolEdge(o, x, y - 2) > 1;
    p.set(x, y, back ? 0x2d8a94 : v > 0.4 ? 0xb8f2e2 : v > -0.25 ? 0x7be0d8 : 0x4cc4cc);
  }
  for (const o of POOLS) {
    for (let i = 0; i < 7; i++) { const x = o.x - o.rx * 0.66 + i * 3, y = o.y - 2 + (i % 3); p.rect(x, y - 2, 1, 3, i % 2 ? 0x2f8a6a : 0x4fae70); }
    const sx = Math.round(o.x + o.rx * 0.5), sy = o.y + 2, star = (c: number, dy: number) => { for (const [x, y] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, -2], [-1, 1], [1, 1], [-2, 2], [2, 2]]) p.set(sx + x, sy + y + dy, c); };
    star(0x2d8a94, 1); star(0xff8a4c, 0); p.set(sx, sy, 0xffd08a);
    for (let i = 0; i < 9; i++) p.set(o.x + (hash(i, o.x) - 0.5) * o.rx * 1.3, o.y + (hash(i, 4) - 0.3) * o.ry, i % 2 ? 0xfff6e2 : 0xf4b0b8);
  }
}

/** Lines, tracks and litter that tell you people live here. Spread evenly, so none of it hints at a find. */
function paintTraces(p: Px): void {
  const dry = (x: number, y: number) => y > deckTo + 4 && y < wetY(x) - 4;
  // Raked court with rope lines.
  for (let y = COURT.y0; y <= COURT.y1; y++) for (let x = COURT.x0; x <= COURT.x1; x++) {
    const edge = x - COURT.x0 < 2 || COURT.x1 - x < 2 || y === COURT.y0 || y === COURT.y1;
    p.set(x, y, edge ? 0x3f8fd0 : (x + (y % 2)) % 5 === 0 ? 0xeed3a0 : hash(x, y) > 0.93 ? 0xe9cb92 : 0xfbeac0);
  }
  // The patrol buggy's tyres, all along the beach.
  for (let x = 0; x < W; x++) for (const o of [0, 13]) { const y = Math.round(434 + Math.sin(x / 130) * 7 + Math.sin(x / 47) * 2) + o; if (dry(x, y)) { p.set(x, y, x % 3 ? 0xdcb880 : 0xc9a06a); p.set(x, y + 1, x % 3 === 1 ? 0xc9a06a : 0xe3c48e); p.set(x, y + 2, 0xfff3d2, 0.7); } }
  // Old footprints wandering between the boardwalk and the water.
  for (let i = 0; i < 26; i++) {
    let x = hash(i, 60) * W, y = 215 + hash(i, 61) * 180, a = hash(i, 62) * 6.28;
    for (let k = 0; k < 34; k++) {
      a += (hash(i, k + 70) - 0.5) * 0.5; x += Math.cos(a) * 7; y += Math.sin(a) * 5;
      const s = k % 2 ? 2 : -2, fx = x - Math.sin(a) * s, fy = y + Math.cos(a) * s;
      if (dry(fx, fy)) { p.rect(fx, fy, 3, 1, 0xdcb880); p.rect(fx, fy + 1, 3, 1, 0xfff3d2, 0.8); }
    }
  }
  for (let i = 0; i < 230; i++) { // the strandline: sargassum in ragged clumps
    const x = i * 6.4 + hash(i, 5) * 5, y = wetY(x) + 1 + (hash(i, 6) - 0.5) * 7 + Math.sin(i * 0.4) * 2;
    if (hash(Math.floor(i / 7), 8) < 0.42) continue;
    for (let k = 0; k < 7; k++) p.set(x + hash(i, k + 20) * 6, y + hash(i, k + 30) * 3, [0x7a5a30, 0xa87c3a, 0x5c4428][k % 3]);
  }
  for (let i = 0; i < 260; i++) { // shells, pebbles, flecks
    const x = hash(i, 21) * W, y = 232 + hash(i, 22) * 268, v = hash(i, 23);
    if (y > shoreY(x) - 6) continue;
    if (v < 0.2) { p.rect(x, y, 3, 1, 0xfffaf0); p.set(x + 1, y - 1, 0xffdcd0); p.rect(x, y + 1, 3, 1, 0xc9a06a); } else if (v < 0.3) { p.rect(x, y, 2, 2, 0xffb0a0); p.set(x, y, 0xffe0d4); p.rect(x, y + 2, 2, 1, 0xc9a06a); } else { p.set(x, y, v < 0.6 ? 0xc9a06a : 0xfffaf0); if (v > 0.8) p.set(x + 1, y, 0xd8b47c); }
  }
  // Sand blown across the edge of the deck.
  for (let x = 0; x < W; x++) { const n = Math.round((noise(x / 40, 33) - 0.52) * 26); for (let k = 0; k < n; k++) if (bayer(x, k) < 1 - k / (n + 1)) p.set(x, deckTo - 1 - k, k > n * 0.6 ? 0xf1d8a2 : 0xf8e4b4); }
}

/** Contact shadows, thrown a little down and to the right. */
function paintShadows(p: Px): void {
  for (const o of PROPS) {
    const f = FOOT[o.kind], c = o.y < deckTo ? 0x5c3c4c : 0x9a6c58, y = o.y + 1;
    if (o.kind === 'umbrella') p.ellipse(o.x + 3, y + 4, 25, 9, c, 0.4);
    else if (o.kind === 'towel') continue; // in the umbrella's shade
    else if (o.kind === 'palm') {
      p.ellipse(o.x + 5, y, 8, 3, c, 0.4);
      for (let dy = -10; dy <= 10; dy++) for (let dx = -28; dx <= 28; dx++) { // the crown's, feathered into fronds
        const d = Math.hypot(dx, dy * 2.6), a = Math.atan2(dy * 2.6, dx);
        if (d < 13 + 14 * Math.abs(Math.cos(a * 4 + o.x)) ** 0.7) p.set(o.x + 40 + dx, y + 10 + dy, c, 0.26);
      }
    }
    else if (o.kind === 'tower') p.ellipse(o.x + 10, y - 1, 46, 11, c, 0.44);
    else if (o.kind === 'net') p.rect(o.x - 58, y + 3, 124, 2, c, 0.3);
    else p.ellipse(o.x + 4, y, f.rx + 4, f.ry + 2, c, 0.4);
  }
}

let bare: Px | null = null; // painted once, shared by the 2D map and the 3D ground
function bareGround(): Px {
  if (bare) return bare;
  const p = new Px(W, H), d = p.data;
  const cols = Array.from({ length: W }, (_, x) => [shoreY(x), wetY(x)]);
  for (let y = street; y < H; y++) for (let x = 0; x < W; x++) {
    const c = ground(x, y, cols[x][0], cols[x][1]), i = (y * W + x) * 4;
    d[i] = c >> 16; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; d[i + 3] = 255;
  }
  paintTraces(p);
  paintPools(p);
  return (bare = p);
}
/** Pavement, sand and sea floor alone, for the 3D set: its sun throws the shadows. */
export const groundCanvas = (): HTMLCanvasElement => bareGround().canvas();

export function bakeGround(scene: Phaser.Scene): string {
  return texture(scene, 'beach-ground', () => {
    const p = new Px(W, H);
    p.data.set(bareGround().data);
    paintStreet(p);
    paintShadows(p);
    return p;
  });
}

/** Water colour over the sand at a depth, 0 at the edge to 1 where the baked sea takes over. */
export const shallow = (t: number): number => { const v = lerpRGB(rgb(0xcaf7ea), rgb(SEA[0]), t); return (v[0] << 16) | (v[1] << 8) | v[2]; };
