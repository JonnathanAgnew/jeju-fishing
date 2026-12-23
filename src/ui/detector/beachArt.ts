// The beach as a place: the baked ground, every prop layered by where it stands, and all that moves on
// its own (surf, swaying palms, gulls, crabs, a beach ball, footprints, holes and the hints a sharp eye
// can catch). Graphics only draw what is on screen.
import type Phaser from 'phaser';
import { BEACH, FOOT, POOLS, PROPS } from '../../config/detectorData';
import type { Target } from '../../systems/DetectorHunt';
import { hash, Px, texture } from '../hallabong/px';
import { LAYER } from './crowd';
import { bakeGround, poolEdge, shallow, shoreY } from './groundArt';
import { sunbather } from './people';
import { crown, oats, palmTop, propArt } from './propArt';

const VW = 480, VH = 270;
export interface Hole { x: number; y: number; kind: 'empty' | 'loose' | 'done'; }
interface Crab { x: number; home: number; y: number; dir: number; hide: number; pause: number; }
interface Gull { x: number; y: number; z: number; vx: number; vy: number; up: boolean; ph: number; }
interface Cover { img: Phaser.GameObjects.Image; x0: number; x1: number; y0: number; y1: number; base: number; }

export const inPool = (x: number, y: number): boolean => POOLS.some((o) => poolEdge(o, x, y) < 1);

export class Beach {
  holes: Hole[] = [];
  /** What the 3D set replaces. Props, people, animals and marks stay. */
  readonly scenery: Phaser.GameObjects.GameObject[];
  in3d = false;
  /** The clock the waves run on, so the 3D surf meets the walker's ankles where the rules say. */
  tide = 0;
  private film: Phaser.GameObjects.Graphics; // surf and light on the water
  private marks: Phaser.GameObjects.Graphics; // footprints, holes and hints
  private low: Phaser.GameObjects.Graphics; // crabs
  private high: Phaser.GameObjects.Graphics; // gulls
  private feet: Phaser.GameObjects.Graphics; // water round the walker's ankles
  private crowns: { img: Phaser.GameObjects.Image; x: number; ph: number }[] = [];
  private covers: Cover[] = [];
  private prints: { x: number; y: number; age: number }[] = [];
  private lastPrint = { x: 0, y: 0 };
  private foot = 0;
  private toy: { img: Phaser.GameObjects.Image; shade: Phaser.GameObjects.Graphics; x: number; y: number; z: number; vx: number; vy: number; vz: number; roll: number };
  private crabs: Crab[] = [[420, 470], [830, 474], [960, 470], [1240, 468], [540, 476]].map(([x, y], i) => ({ x, home: x, y, dir: i % 2 ? 1 : -1, hide: 0, pause: i * 0.7 }));
  private gulls: Gull[] = [[366, 484], [384, 490], [402, 482], [806, 488], [824, 482], [1210, 486], [1186, 480], [520, 236], [1090, 262]].map(([x, y], i) => ({ x, y, z: 0, vx: 0, vy: 0, up: false, ph: i * 1.3 }));

  constructor(scene: Phaser.Scene) {
    const base = scene.add.image(0, 0, bakeGround(scene)).setOrigin(0).setDepth(0);
    this.film = scene.add.graphics().setDepth(2);
    this.marks = scene.add.graphics().setDepth(3);
    this.low = scene.add.graphics().setDepth(4);
    this.feet = scene.add.graphics();
    this.high = scene.add.graphics().setDepth(1500);
    this.scenery = [base, this.film];
    const cover = (img: Phaser.GameObjects.Image, base: number) => this.covers.push({ img, x0: img.x - 4, x1: img.x + img.width + 4, y0: img.y, y1: img.y + img.height, base });
    for (const p of PROPS) {
      if (p.kind === 'towel') { scene.add.image(p.x - 20, p.y - 11, sunbather(scene, p.v)).setOrigin(0).setDepth(LAYER(p.y)); continue; }
      const a = propArt(scene, p.kind, p.v), img = scene.add.image(p.x - a.ox, p.y - a.oy, a.key).setOrigin(0).setDepth(LAYER(p.y));
      if (p.kind === 'umbrella' || p.kind === 'tower' || p.kind === 'cart' || p.kind === 'boards') cover(img, p.y);
      if (p.kind !== 'palm') continue;
      const c = crown(scene, p.v), top = palmTop(p.v), leaves = scene.add.image(p.x + top.x - c.ox, p.y + top.y - c.oy, c.key).setOrigin(0).setDepth(LAYER(p.y) + 0.5);
      this.crowns.push({ img: leaves, x: leaves.x, ph: p.x * 0.01 });
      cover(leaves, p.y);
    }
    for (let i = 0; i < 64; i++) { // sea oats over the dunes, thicker between the palms
      const x = 12 + i * 22.4 + hash(i, 90) * 16, y = 204 + hash(i, 91) * 32;
      if (PROPS.some((p) => Math.abs(p.x - x) < FOOT[p.kind].rx + 6 && Math.abs(p.y - y) < 14)) continue;
      const a = oats(scene, i);
      scene.add.image(Math.round(x) - a.ox, Math.round(y) - a.oy, a.key).setOrigin(0).setDepth(LAYER(y));
    }
    const key = texture(scene, 'beach-toy', () => {
      const p = new Px(13, 13);
      for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (Math.hypot(x, y) < 5.6) p.set(6 + x, 6 + y, Math.hypot(x, y) < 1.3 ? 0xffffff : [0xff6f8c, 0xfff6ec, 0x43c0c8, 0xfff6ec, 0xffc53a, 0xfff6ec][Math.floor((Math.atan2(y, x) / Math.PI + 1) * 2.999)]);
      p.outline(0x1a1830);
      return p;
    });
    this.toy = { img: scene.add.image(0, 0, key), shade: scene.add.graphics(), x: 836, y: 438, z: 0, vx: 0, vy: 0, vz: 0, roll: 0 };
  }

  /** Leave footprints on the sand as the walker moves. */
  step(x: number, y: number): void {
    const dx = x - this.lastPrint.x, dy = y - this.lastPrint.y, d = Math.hypot(dx, dy);
    if (d < 7) return;
    this.lastPrint = { x, y };
    if (y < BEACH.deckTo + 2 || y > shoreY(x) - 7 || inPool(x, y) || d > 20) return;
    this.foot ^= 1;
    const s = this.foot ? 2 : -2;
    this.prints.push({ x: Math.round(x - dx * 0.4 - (dy / d) * s), y: Math.round(y - dy * 0.4 + (dx / d) * s) - 1, age: 0 });
    if (this.prints.length > 110) this.prints.shift();
  }

  update(t: number, dt: number, me: { x: number; y: number }, targets: Target[], cam: { x: number; y: number }, still: boolean): void {
    const pace = still ? 0.5 : 1;
    this.tide = t * pace;
    if (!this.in3d) this.surf(this.tide, cam);
    this.wade(t * pace, me);
    this.ground(t, dt, targets, cam);
    this.crabbing(t, dt, me, cam);
    this.flock(t, dt, me, cam);
    this.kick(dt, me);
    if (!still) for (const c of this.crowns) c.img.x = c.x + Math.round((Math.sin(t * 0.9 + c.ph) + Math.sin(t * 0.37 + c.ph * 3) * 0.7) * 2) / 2;
    for (const c of this.covers) { // see through whatever the walker is behind
      const behind = me.y < c.base && me.y > c.y0 + 6 && me.y - 26 < c.y1 && me.x > c.x0 && me.x < c.x1;
      c.img.alpha += ((behind ? 0.42 : 1) - c.img.alpha) * Math.min(1, dt * 9);
    }
  }

  // ------------------------------------------------------------------ water

  private edge(x: number, t: number, lag = 0): number { return shoreY(x) + Math.sin(t * 0.72 + x * 0.005 - lag) * 6 + Math.sin(x * 0.05 + t * 1.1) * 1.4 + Math.sin(x * 0.021 - t * 0.5) * 2; }

  private surf(t: number, cam: { x: number; y: number }): void {
    const g = this.film.clear();
    for (const o of POOLS) { // sky light sliding over the pools
      const k = Math.sin(t * 0.8 + o.x) * o.rx * 0.3;
      g.fillStyle(0xffffff, 0.8).fillRect(Math.round(o.x + k - 8), o.y + 3, 9, 1).fillRect(Math.round(o.x + k + 4), o.y + 5, 5, 1).fillRect(Math.round(o.x - k * 0.7 - 12), o.y - 1, 5, 1);
      const fish = t * 0.5 + o.x, fx = Math.round(o.x + Math.cos(fish) * o.rx * 0.5), fy = Math.round(o.y + 1 + Math.sin(fish * 1.7) * o.ry * 0.4);
      g.fillStyle(0xff8a4c, 1).fillRect(fx, fy, 4, 1).fillStyle(0x1f7f8e, 0.5).fillRect(fx, fy + 2, 4, 1);
    }
    if (cam.y + VH < BEACH.shore - 30) return;
    const x0 = Math.floor(cam.x / 2) * 2 - 2;
    for (let x = x0; x < x0 + VW + 4; x += 2) {
      const rest = shoreY(x), e = Math.round(this.edge(x, t)), high = Math.round(Math.min(e, this.edge(x, t, 1.1)) - 3 - Math.sin(x * 0.03) * 1.5), deep = Math.round(rest + 27);
      // Wet shine the last wave left behind, then the film, thicker toward the sea.
      if (e > high) g.fillStyle(0xd6f4ee, 0.4).fillRect(x, high, 2, e - high).fillStyle(0xfff8e4, 0.6).fillRect(x, high, 2, 1);
      const cuts = [e, e + 6, e + 13, e + 21, deep];
      for (let i = 0; i < 4; i++) { const y0 = Math.min(cuts[i], deep), y1 = Math.min(cuts[i + 1], deep); if (y1 > y0) g.fillStyle(shallow(i / 3), [0.62, 0.78, 0.9, 1][i]).fillRect(x, y0, 2, y1 - y0); }
      // The lip: a solid line of foam with lace behind it and a thin shadow in front.
      const lace = hash(Math.floor(x / 4), Math.floor(t * 1.5 + x / 60));
      g.fillStyle(0x9a7048, 0.35).fillRect(x, e - 2, 2, 1).fillStyle(0xffffff, 1).fillRect(x, e - 1, 2, lace > 0.35 ? 3 : 2);
      if (lace > 0.5) g.fillStyle(0xffffff, 0.8).fillRect(x, e + 4 + Math.floor(lace * 4), 2, 1);
      for (const o of [0, 0.33, 0.66]) { // waves rolling in, breaking as they near the sand
        const f = (t * 0.085 + o) % 1, wy = Math.round(e + 4 + (1 - f) * 112 + Math.sin(x * 0.034 + o * 19) * 2.4 + Math.sin(x * 0.011 + o * 7 + t * 0.2) * 4);
        const a = Math.min(1, f * 5) * Math.min(1, (1 - f) * 4), solid = hash(Math.floor(x / 9), Math.floor(o * 9 + 3)) > 0.62 - f * 0.6;
        g.fillStyle(0xd8fbf0, 0.5 * a).fillRect(x, wy + 1, 2, 2).fillStyle(0x1f8fae, 0.3 * a).fillRect(x, wy - 2, 2, 2);
        if (solid) g.fillStyle(0xffffff, a).fillRect(x, wy, 2, f > 0.5 ? 3 : 2);
      }
    }
    for (let i = 0; i < 60; i++) { // sun glints
      const x = hash(i, 11) * BEACH.width, y = BEACH.shore + 44 + hash(i, 12) * 86, v = Math.sin(t * (1.4 + hash(i, 13)) + i * 2.1);
      if (v > 0.4 && x > cam.x - 8 && x < cam.x + VW) g.fillStyle(0xffffff, v > 0.8 ? 0.95 : 0.5).fillRect(Math.round(x), Math.round(y), v > 0.8 ? 5 : 3, 1);
    }
  }

  private wade(t: number, me: { x: number; y: number }): void {
    const g = this.feet.clear().setDepth(LAYER(me.y) + 0.6);
    if (!inPool(me.x, me.y) && me.y < this.edge(me.x, t) + 1) return;
    const r = 7 + Math.round((t * 2) % 1 * 4);
    g.fillStyle(0xe4fbf4, 0.85).fillRect(me.x - 7, me.y - 2, 14, 2).fillStyle(0xffffff, 1).fillRect(me.x - 6, me.y, 12, 1).fillStyle(0xffffff, 0.6).fillRect(me.x - r - 2, me.y, 3, 1).fillRect(me.x + r, me.y, 3, 1);
  }

  // ------------------------------------------------------------------ marks on the sand

  private ground(t: number, dt: number, targets: Target[], cam: { x: number; y: number }): void {
    const g = this.marks.clear(), seen = (x: number, y: number) => x > cam.x - 20 && x < cam.x + VW + 20 && y > cam.y - 20 && y < cam.y + VH + 20;
    for (const f of this.prints) {
      f.age += dt;
      if (!seen(f.x, f.y)) continue;
      const a = Math.max(0, 1 - f.age / 40);
      g.fillStyle(0xc09460, 0.9 * a).fillRect(f.x - 1, f.y, 4, 2).fillStyle(0xa3774a, 0.7 * a).fillRect(f.x - 1, f.y, 3, 1).fillStyle(0xfff6d8, 0.8 * a).fillRect(f.x - 1, f.y + 2, 4, 1);
    }
    for (const o of targets) if (!o.found && !o.loose && seen(o.x, o.y)) this.hint(g, o, t);
    for (const o of this.holes) if (seen(o.x, o.y)) this.hole(g, o, t);
  }

  /** Quiet signs of something buried: a wink of light every few seconds, or sand that has been turned over. */
  private hint(g: Phaser.GameObjects.Graphics, o: Target, t: number): void {
    if (o.hint === 'mound') {
      for (let i = 0; i < 9; i++) { const x = Math.round(o.x + (hash(i, o.x) - 0.5) * 15), y = Math.round(o.y + (hash(i, o.y) - 0.5) * 8); g.fillStyle(0xcfa66c, 0.8).fillRect(x, y + 1, 3, 1).fillStyle(0xfff6d8, 0.9).fillRect(x, y, 2, 1); }
    }
    if (o.hint !== 'glint' && !inPool(o.x, o.y)) return;
    const every = 4 + hash(o.x, o.y) * 3, k = ((t + hash(o.y, 3) * 9) % every) / 0.7;
    if (k > 1) return;
    const n = Math.round(Math.sin(k * Math.PI) * 4);
    g.fillStyle(0xffd45a, 0.8).fillRect(o.x - n - 1, o.y, n * 2 + 3, 1).fillRect(o.x, o.y - n - 1, 1, n * 2 + 3).fillStyle(0xffffff, 1).fillRect(o.x - n, o.y, n * 2 + 1, 1).fillRect(o.x, o.y - n, 1, n * 2 + 1).fillRect(o.x - 1, o.y - 1, 3, 3);
  }

  private hole(g: Phaser.GameObjects.Graphics, o: Hole, t: number): void {
    if (inPool(o.x, o.y) || o.y > shoreY(o.x) - 6) { // under water: only stirred sand and slow rings
      const r = 5 + ((t * 5) % 9);
      g.fillStyle(0x2d8a94, 0.5).fillRect(o.x - 7, o.y - 1, 14, 3).fillRect(o.x - 4, o.y - 2, 8, 5).fillStyle(0xffffff, 0.7 * (1 - r / 14)).fillRect(Math.round(o.x - r), o.y + 1, 4, 1).fillRect(Math.round(o.x + r - 3), o.y + 1, 4, 1);
      return;
    }
    const r = o.kind === 'loose' ? 8 : 11, at = (y: number, x0: number, w: number, c: number) => g.fillStyle(c, 1).fillRect(o.x + x0, o.y + y, w, 1);
    for (let x = -r - 3; x <= r + 3; x++) { // spoil heaped behind and to the sides
      const q = x / (r + 3), hgt = Math.round((2.4 + hash(x, o.x) * 2.6) * Math.sqrt(1 - q * q * 0.9));
      for (let k = 0; k < hgt; k++) at(-3 - k, x, 1, k === hgt - 1 ? 0xfff6d8 : k === 0 ? 0xc09460 : 0xe4c088);
    }
    ([[-3, r - 4, 0x4a3030], [-2, r - 2, 0x4a3030], [-1, r - 1, 0x5a3e34], [0, r, 0x6e4e3a], [1, r, 0x84603f], [2, r - 1, 0x9e764a], [3, r - 3, 0xb88e58]] as const).forEach(([y, hw, c]) => { at(y, -hw - 2, 2, 0xdab47a); at(y, hw, 2, 0xfbe6b4); at(y, -hw, hw * 2, c); });
    at(4, -r + 2, r * 2 - 4, 0xfff6d8); at(5, -r + 4, r * 2 - 8, 0xe4c088);
    if (o.kind === 'loose') { at(1, -1, 3, 0xffe28a); at(0, 0, 1, 0xffffff); }
  }

  // ------------------------------------------------------------------ animals and the ball

  private crabbing(t: number, dt: number, me: { x: number; y: number }, cam: { x: number; y: number }): void {
    const g = this.low.clear(), px = (x: number, y: number, w: number, h: number, c: number) => g.fillStyle(c, 1).fillRect(Math.round(x), Math.round(y), w, h);
    for (const c of this.crabs) { // ghost crabs: scuttle, stop, bolt down the burrow when you come close
      if (Math.abs(c.home - cam.x - VW / 2) > VW / 2 + 40 || c.y > cam.y + VH + 10) continue;
      const near = Math.hypot(me.x - c.home, me.y - c.y) < 46;
      px(c.home - 3, c.y + 3, 6, 2, 0x7a5638); px(c.home - 4, c.y + 5, 8, 1, 0xfff6d8);
      if (near) c.x += Math.sign(c.home - c.x) * Math.min(Math.abs(c.home - c.x), 90 * dt);
      c.hide = Math.max(0, Math.min(1, c.hide + (near && Math.abs(c.x - c.home) < 2 ? 5 : -0.8) * dt));
      if (c.hide > 0.5) { px(c.home - 2, c.y + 1, 1, 2, 0x1a1830); px(c.home + 1, c.y + 1, 1, 2, 0x1a1830); continue; }
      if (!near) {
        c.pause -= dt;
        if (c.pause < -0.8) { c.pause = 0.6 + hash(t, c.home) * 1.8; c.dir = c.x > c.home + 16 ? -1 : c.x < c.home - 16 ? 1 : hash(t, 2) > 0.5 ? 1 : -1; }
        if (c.pause < 0) c.x += c.dir * 34 * dt;
      }
      const x = Math.round(c.x), y = c.y, leg = (near || c.pause < 0) && Math.floor(t * 14) % 2 ? 1 : 0;
      px(x - 5, y + 3 + leg, 2, 1, 0x3a2430); px(x + 4, y + 3 + (1 - leg), 2, 1, 0x3a2430);
      px(x - 4, y - 1, 9, 5, 0x3a2430); px(x - 5, y, 11, 3, 0x3a2430); px(x - 3, y, 7, 3, 0xee9a62); px(x - 4, y + 1, 9, 1, 0xee9a62); px(x - 3, y, 5, 1, 0xffd0a0);
      px(x - 2, y - 3, 1, 2, 0x1a1830); px(x + 2, y - 3, 1, 2, 0x1a1830);
      px(x - 8, y - 2, 4, 4, 0x3a2430); px(x - 7, y - 1, 2, 2, 0xffd0a0); px(x + 6, y, 3, 3, 0x3a2430); px(x + 6, y + 1, 2, 1, 0xee9a62);
    }
  }

  private flock(t: number, dt: number, me: { x: number; y: number }, cam: { x: number; y: number }): void {
    const g = this.high.clear(), px = (x: number, y: number, w: number, h: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(Math.round(x), Math.round(y), w, h);
    let air = false;
    for (const b of this.gulls) { // up and away as you come near
      if (!b.up && Math.hypot(me.x - b.x, me.y - b.y) < 50 + b.ph * 3) { b.up = true; b.vx = (b.x >= me.x ? 1 : -1) * (60 + b.ph * 7); b.vy = -12 - b.ph * 2; }
      if (b.up) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += (24 + b.z * 0.7) * dt; }
      const sy = b.y - b.z;
      if (b.x < cam.x - 24 || b.x > cam.x + VW + 24 || sy < cam.y - 24 || sy > cam.y + VH + 24) continue;
      const x = Math.round(b.x), y = Math.round(sy), d = b.vx < 0 ? -1 : 1;
      if (b.up) {
        air = true;
        if (b.z < 120) px(x - 5, b.y + 2, 11, 2, 0x9a6c58, 0.35 * (1 - b.z / 120));
        const w = [-5, -2, 3, -2][Math.floor(t * 9 + b.ph) % 4];
        for (const s of [-1, 1]) for (let k = 1; k < 10; k++) { const wy = y + Math.round((w * k) / 8 - Math.sin((k / 9) * Math.PI) * 1.5); px(x + s * k, wy - 1, 1, 4, 0x2c3442); px(x + s * k, wy, 1, 2, k > 7 ? 0x3a4250 : k < 4 ? 0xffffff : 0xb8c8d4); }
        px(x - 3, y - 1, 7, 4, 0x2c3442); px(x - 2, y, 5, 2, 0xffffff); px(x + d * 4, y, 2, 1, 0xf0a830);
      } else {
        const peck = Math.sin(t * 0.9 + b.ph * 2) > 0.82 ? 3 : 0;
        px(x - 4, y + 2, 11, 2, 0x9a6c58, 0.4);
        px(x - 5, y - 6, 10, 6, 0x2c3442); px(x - 4, y - 5, 8, 4, 0xffffff); px(x - 5, y - 5, 6, 2, 0xa4b6c4); px(x - 7, y - 5, 3, 1, 0x2c3442);
        px(x + 2, y - 10 + peck, 5, 6, 0x2c3442); px(x + 3, y - 9 + peck, 3, 4, 0xffffff); px(x + 5, y - 8 + peck, 1, 1, 0x1a1830); px(x + 7, y - 7 + peck, 3, 1, 0xf0a830);
        px(x - 1, y, 1, 3, 0xe8904a); px(x + 2, y, 1, 3, 0xe8904a);
      }
    }
    this.high.setDepth(air ? 1500 : LAYER(450));
  }

  /** Walk into the beach ball and off it goes. */
  private kick(dt: number, me: { x: number; y: number }): void {
    const b = this.toy, dx = b.x - me.x, dy = b.y - me.y, d = Math.hypot(dx, dy * 1.3);
    if (d < 11 && b.z < 14) { const u = Math.max(1, Math.hypot(dx, dy)); b.vx = (dx / u) * 95; b.vy = (dy / u) * 70; b.vz = 62; }
    b.vz -= 190 * dt;
    b.z += b.vz * dt;
    if (b.z < 0) { b.z = 0; b.vz = b.vz < -26 ? -b.vz * 0.55 : 0; }
    const drag = Math.exp(-dt * (b.z > 0 ? 0.5 : 2.2));
    b.vx *= drag; b.vy *= drag;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < 30 || b.x > BEACH.width - 30) { b.vx = -b.vx; b.x = Math.max(30, Math.min(BEACH.width - 30, b.x)); }
    if (b.y < 210 || b.y > 496) { b.vy = -b.vy; b.y = Math.max(210, Math.min(496, b.y)); }
    for (const p of PROPS) { const f = FOOT[p.kind], qx = (b.x - p.x) / (f.rx + 6), qy = (b.y - p.y) / (f.ry + 5), q = Math.hypot(qx, qy); if (q < 1 && q > 0.01) { b.x = p.x + (qx / q) * (f.rx + 6); b.y = p.y + (qy / q) * (f.ry + 5); b.vx *= -0.5; b.vy *= -0.5; } }
    b.roll += b.vx * dt * 6;
    b.img.setPosition(Math.round(b.x), Math.round(b.y - 5 - b.z)).setAngle(Math.round(b.roll / 90) * 90).setDepth(LAYER(b.y));
    b.shade.clear().setDepth(5).fillStyle(0x9a6c58, 0.4).fillRect(Math.round(b.x) - 5, Math.round(b.y) - 1, 12, 3);
  }
}
