// Everybody else on the beach: a two-a-side volleyball rally with a ball that really flies, people
// strolling the boardwalk and the waterline, a skater, a dog walker, the lifeguards, a coconut seller and
// swimmers. Now and then one of them says something in a small bubble that keeps clear of the player and
// the HUD. They step aside for the player and never block the way.
import Phaser from 'phaser';
import { BEACH, CHATTER, PROPS, type Voice } from '../../config/detectorData';
import { asHud } from '../hud';
import { TEXT_SIZE, text } from '../widgets';
import { beachgoerSheet, dogFrame, playMove, type Look, type Move } from './people';
import { DECK, flamingo, towerRail } from './propArt';

/** Things on the sand are layered by the line their feet stand on. */
export const LAYER = (y: number): number => 10 + y;
export interface Rect { x: number; y: number; w: number; h: number; }
const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

interface Talker { x: number; y: number; voice: Voice; }
interface Person extends Talker { s: Phaser.GameObjects.Sprite; key: string; }
interface Stroller extends Person { dir: 1 | -1; v: number; lane: number; dodge: number; x0: number; x1: number; dog?: Phaser.GameObjects.Image; board?: boolean; }
interface Player extends Person { side: 0 | 1; home: { x: number; y: number }; to: { x: number; y: number }; up: number; }

const look = (body: Look['body'], hair: number, hairColor: number, skin: number, suit: Look['suit'], top: number, bottom: number, hat?: Look['hat']): Look => ({ body, hair, hairColor, skin, outfit: 0, top, bottom, suit, hat });
const NET = PROPS.find((p) => p.kind === 'net')!;
const CAST = {
  volley: [look('male', 2, 4, 3, 'trunks', 1, 3), look('female', 2, 1, 5, 'bikini', 3, 3), look('male', 8, 0, 6, 'trunks', 2, 1), look('female', 5, 4, 2, 'bikini', 1, 1)],
  guard: [look('female', 2, 3, 4, 'onepiece', 3, 3), look('male', 3, 1, 5, 'trunks', 3, 3, { kind: 'cap', color: 0xe84a4a })],
  vendor: look('male', 1, 6, 6, 'tee', 1, 8, { kind: 'cap', color: 0xffdf7a }),
};
const SPEED = { stroll: 24, jog: 58, skate: 92 };

export class Crowd {
  private strollers: Stroller[] = [];
  private team: Player[] = [];
  private others: Talker[] = [];
  private floats: { img: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; y: number; ph: number }[] = [];
  private ball: Phaser.GameObjects.Graphics;
  private fly = { x0: 0, y0: 0, x1: 0, y1: 0, k: 0, time: 1, high: 40, by: 0, miss: false };
  private shade: Phaser.GameObjects.Graphics; // soft shadows under everyone's feet
  private wheels: Phaser.GameObjects.Graphics;
  private bubble: { box: Phaser.GameObjects.Container; w: number; h: number; who: Talker; left: number } | null = null;
  private nextTalk = 2.5;
  private said: string[] = [];

  /** `hud` gives the screen areas (world units, from the top-left of the view) that bubbles stay out of. */
  constructor(private scene: Phaser.Scene, private hud: () => Rect[]) {
    const stroll = (l: Look, x: number, y: number, dir: 1 | -1, v: number, voice: Voice, extra: Partial<Stroller> = {}) => this.strollers.push({ ...this.person(l, x, y, voice), dir, v, lane: y, dodge: 0, x0: -30, x1: BEACH.width + 30, ...extra });
    stroll(look('female', 4, 1, 3, 'tee', 9, 3, { kind: 'sun', color: 0xf6d490 }), 330, 172, 1, SPEED.stroll, 'stroll');
    stroll(look('male', 9, 6, 2, 'tee', 2, 1), 760, 166, -1, SPEED.stroll * 0.8, 'stroll');
    stroll(look('female', 6, 0, 6, 'tee', 3, 9), 1180, 180, -1, SPEED.stroll, 'stroll');
    stroll(look('male', 5, 7, 4, 'tee', 7, 1), 90, 176, 1, SPEED.skate, 'skate', { board: true });
    stroll(look('female', 9, 4, 4, 'onepiece', 0, 0), 640, 498, 1, SPEED.stroll, 'stroll');
    stroll(look('male', 6, 4, 3, 'trunks', 9, 2), 660, 503, 1, SPEED.stroll, 'stroll');
    stroll(look('female', 0, 5, 1, 'tee', 1, 4, { kind: 'sun', color: 0xff9fbc }), 1250, 500, -1, SPEED.stroll * 1.15, 'dog', { dog: scene.add.image(0, 0, dogFrame(scene, 0)).setOrigin(0.5, 1) });
    stroll(look('male', 0, 0, 7, 'trunks', 9, 6), 200, 505, 1, SPEED.jog, 'stroll');

    CAST.volley.forEach((l, i) => {
      const side = i < 2 ? 0 : 1, home = { x: NET.x + (i % 2 ? 28 : -28), y: NET.y + (side ? 30 : -26) } as const;
      this.team.push({ ...this.person(l, home.x, home.y, 'volley'), side, home: { ...home }, to: { ...home }, up: 0 });
    });
    PROPS.filter((p) => p.kind === 'tower').forEach((p, i) => {
      const g = this.person(CAST.guard[i], p.x + DECK.x, p.y + DECK.y - 4, 'guard');
      g.s.setDepth(LAYER(p.y) + 0.1);
      const rail = towerRail(scene, p.v);
      scene.add.image(p.x - rail.ox, p.y - rail.oy, rail.key).setOrigin(0).setDepth(LAYER(p.y) + 0.2);
    });
    const cart = PROPS.find((p) => p.kind === 'cart')!;
    this.person(CAST.vendor, cart.x - 1, cart.y - 5, 'vendor').s.setDepth(LAYER(cart.y) - 1).setCrop(0, 0, 24, 26); // behind the counter
    // Sunbathers are part of their towels; they only need a place to talk from.
    for (const p of PROPS) if (p.kind === 'towel') this.others.push({ x: p.x - 8, y: p.y + 24, voice: 'sun' });

    const f = flamingo(scene), afloat = (img: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite, y: number, ph: number) => this.floats.push({ img: img.setDepth(5), y, ph });
    afloat(scene.add.image(356, 0, f.key).setOrigin(0.5, 1), 566, 0);
    this.others.push({ x: 350, y: 572, voice: 'float' });
    [[590, 556, look('male', 2, 0, 4, 'trunks', 9, 1)], [614, 560, look('female', 1, 3, 2, 'bikini', 2, 2)], [1176, 562, look('male', 8, 0, 7, 'trunks', 9, 1)]].forEach(([x, y, l], i) => {
      const key = beachgoerSheet(scene, l as Look), s = scene.add.sprite(x as number, 0, key, 0).setOrigin(0.5, 0).setCrop(0, 0, 24, 15);
      afloat(s, (y as number) - 13, 1 + i * 1.7);
    });
    this.ball = scene.add.graphics();
    this.shade = scene.add.graphics().setDepth(6);
    this.wheels = scene.add.graphics();
    this.serve();
  }

  /** Where everybody on foot stands, for their shadows in 3D. */
  each(f: (x: number, y: number) => void): void { for (const p of this.strollers) f(p.x, p.y); for (const p of this.team) f(p.x, p.y); }

  private person(l: Look, x: number, y: number, voice: Voice): Person {
    const key = beachgoerSheet(this.scene, l), s = this.scene.add.sprite(x, y, key, 0).setOrigin(0.5, 1).setDepth(LAYER(y));
    playMove(s, key, 'idle', false);
    s.anims.setProgress(Math.abs(Math.sin(x)) * 0.9); // so nobody breathes in step
    const p = { s, key, x, y, voice };
    if (voice === 'guard' || voice === 'vendor') this.others.push(p);
    return p;
  }

  update(t: number, dt: number, me: { x: number; y: number }): void {
    for (const s of this.strollers) this.walk(s, t, dt, me);
    this.rally(dt);
    for (const f of this.floats) f.img.y = Math.round((f.y + Math.sin(t * 1.3 + f.ph) * 1.6) * 2) / 2;
    const g = this.shade.clear();
    for (const p of [me, ...this.strollers, ...this.team]) g.fillStyle(0x9a6c58, 0.4).fillRect(Math.round(p.x) - 8, Math.round(p.y) - 2, 19, 3).fillRect(Math.round(p.x) - 5, Math.round(p.y) + 1, 14, 1);
    this.talk(dt, me);
  }

  private walk(p: Stroller, t: number, dt: number, me: { x: number; y: number }): void {
    const near = Math.abs(p.x - me.x) < 34 && Math.abs(p.lane - me.y) < 14;
    p.dodge += ((near ? (p.lane >= me.y ? 11 : -11) : 0) - p.dodge) * Math.min(1, dt * 5);
    p.x += p.dir * p.v * dt;
    if (p.x > p.x1) p.dir = -1; else if (p.x < p.x0) p.dir = 1;
    p.y = Math.max(BEACH.street + 12, Math.min(BEACH.maxY + 2, p.lane + p.dodge));
    const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2;
    p.s.setPosition(x, p.board ? y - 4 : y).setDepth(LAYER(p.y)).setFlipX(p.dir < 0);
    playMove(p.s, p.key, p.board ? 'idle' : 'walk', false);
    p.s.anims.timeScale = p.v / 30;
    if (p.board) { // a longboard under the skater
      const g = this.wheels.clear().setDepth(LAYER(p.y) - 0.1);
      g.fillStyle(0x5c3c4c, 0.35).fillRect(x - 11, y, 24, 2);
      g.fillStyle(0x1a1830, 1).fillRect(x - 12, y - 4, 24, 3).fillRect(x - 9, y - 2, 4, 3).fillRect(x + 5, y - 2, 4, 3).fillStyle(0xff8a70, 1).fillRect(x - 11, y - 4, 22, 1).fillStyle(0xffdf7a, 1).fillRect(x - 8, y - 1, 2, 1).fillRect(x + 6, y - 1, 2, 1);
    }
    if (p.dog) { // trotting a little ahead on the lead
      const hop = Math.floor(t * 7) % 2 as 0 | 1;
      p.dog.setTexture(dogFrame(this.scene, hop)).setPosition(x + p.dir * 25, y + 1 - hop).setFlipX(p.dir < 0).setDepth(LAYER(p.y + 1));
    }
  }

  // ------------------------------------------------------------------ volleyball

  private serve(): void {
    const i = Math.floor(Math.random() * 4), p = this.team[i];
    this.fly = { ...this.fly, x1: p.x, y1: p.y, miss: false };
    this.hit(i);
  }

  /** Someone plays the ball: pick who takes it next and where. */
  private hit(i: number): void {
    const p = this.team[i], set = Math.random() < 0.3; // now and then a pass to the team mate first
    const by = set ? (i ^ 1) : (p.side ? 0 : 2) + Math.floor(Math.random() * 2), q = this.team[by];
    const x = NET.x + (by % 2 ? 1 : -1) * (12 + Math.random() * 34), y = NET.y + (q.side ? 14 + Math.random() * 30 : -12 - Math.random() * 30);
    this.fly = { x0: this.fly.x1, y0: this.fly.y1, x1: x, y1: y, k: 0, time: set ? 0.95 : 1.15 + Math.random() * 0.25, high: set ? 26 : 34 + Math.random() * 16, by, miss: Math.random() < 0.12 };
    p.up = 0.26;
    q.to = this.fly.miss ? { x: x + (Math.random() < 0.5 ? 20 : -20), y } : { x, y };
  }

  private rally(dt: number): void {
    const f = this.fly;
    f.k += dt / f.time;
    for (const p of this.team) {
      p.up -= dt;
      if (this.team[f.by] !== p && f.k > 0.3) p.to = p.home;
      const dx = p.to.x - p.x, dy = p.to.y - p.y, d = Math.hypot(dx, dy), step = Math.min(d, 58 * dt);
      if (d > 0.5) { p.x += (dx / d) * step; p.y += (dy / d) * step; }
      const hands = p.up > 0 || (this.team[f.by] === p && f.k > 0.82 && !f.miss);
      const m: Move = hands ? 'reach' : d > 1.5 ? 'walk' : 'idle';
      playMove(p.s, p.key, m, p.side === 1);
      p.s.setPosition(Math.round(p.x), Math.round(p.y) - (p.up > 0 ? Math.round(Math.sin((p.up / 0.26) * Math.PI) * 4) : 0)).setDepth(LAYER(p.y));
      if (m === 'walk') p.s.setFlipX(dx < 0);
    }
    const g = this.ball.clear();
    if (f.k > 1.7) { this.serve(); return; } // it hit the sand and rolled; start again
    if (f.k >= 1 && !f.miss) { this.hit(f.by); return; }
    const k = Math.min(1.3, f.k), x = Math.round(f.x0 + (f.x1 - f.x0) * k), y = Math.round(f.y0 + (f.y1 - f.y0) * k);
    const hand = 27, drop = f.miss ? hand * Math.min(1, k) : 0, z = f.k < 1 ? hand - drop + 4 * f.high * k * (1 - k) : Math.abs(Math.sin((f.k - 1) * 9)) * 7 * Math.max(0, 1.6 - f.k);
    g.setDepth(LAYER(y) + 0.5);
    g.fillStyle(0x9a6c58, 0.4).fillRect(x - 3, y, 7, 2);
    const by = Math.round(y - z);
    g.fillStyle(0x1a1830, 1).fillRect(x - 2, by - 4, 5, 9).fillRect(x - 4, by - 2, 9, 5).fillRect(x - 3, by - 3, 7, 7);
    g.fillStyle(0xfffaf0, 1).fillRect(x - 2, by - 3, 5, 7).fillRect(x - 3, by - 2, 7, 5).fillStyle(0xffc53a, 1).fillRect(x, by - 3, 2, 7).fillStyle(0x43a0d8, 1).fillRect(x - 3, by + 1, 7, 1).fillStyle(0xffffff, 1).fillRect(x - 2, by - 2, 2, 1);
  }

  // ------------------------------------------------------------------ small talk

  private talk(dt: number, me: { x: number; y: number }): void {
    const b = this.bubble;
    if (b) {
      b.left -= dt;
      const at = this.place(b.who, b.w, b.h);
      if (!this.free(at, me)) b.left = Math.min(b.left, 0.12);
      b.box.setPosition(at.x, at.y).setAlpha(Math.min(1, b.left / 0.15));
      if (b.left <= 0) { b.box.destroy(); this.bubble = null; }
      return;
    }
    this.nextTalk -= dt;
    if (this.nextTalk > 0) return;
    this.nextTalk = 2.2 + Math.random() * 2.6;
    const near = Phaser.Utils.Array.Shuffle([...this.strollers, ...this.team, ...this.others]);
    for (const who of near) if (this.say(who, who.voice, me)) return;
  }

  /** The closest person comments on a dig. */
  react(kind: 'cheer' | 'dud', me: { x: number; y: number }): void {
    const near = [...this.strollers, ...this.team, ...this.others].filter((p) => Math.hypot(p.x - me.x, p.y - me.y) < 170).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    this.bubble?.box.destroy();
    this.bubble = null;
    for (const who of near) if (this.say(who, kind, me)) return;
  }

  private place(who: Talker, w: number, h: number): Rect { return { x: Math.round((who.x - w / 2) * 2) / 2, y: Math.round((who.y - 38 - h) * 2) / 2, w, h }; }

  /** On screen, off the HUD and clear of the player and the detector. */
  private free(r: Rect, me: { x: number; y: number }): boolean {
    const c = this.scene.cameras.main, v = { ...r, x: r.x - c.scrollX, y: r.y - c.scrollY };
    if (v.x < 4 || v.y < 4 || v.x + v.w > 476 || v.y + v.h > 262) return false;
    return !meets({ ...r, h: r.h + 5 }, { x: me.x - 32, y: me.y - 40, w: 64, h: 66 }) && !this.hud().some((o) => meets(v, o));
  }

  private say(who: Talker, voice: Voice, me: { x: number; y: number }): boolean {
    const line = Phaser.Utils.Array.GetRandom(CHATTER[voice].filter((l) => !this.said.includes(l)));
    if (!line) return false;
    const label = text(this.scene, 0, 0, line, { scale: 6.6 / TEXT_SIZE, bold: true, color: 0x3a3560, shadow: false });
    const w = Math.ceil(label.width) + 9, h = 12;
    if (!this.free(this.place(who, w, h), me)) { label.destroy(); return false; }
    const g = this.scene.add.graphics(), mid = Math.round(w / 2);
    g.fillStyle(0x3a3560, 1).fillRect(1, 0, w - 2, h).fillRect(0, 1, w, h - 2).fillRect(mid - 3, h, 6, 1).fillRect(mid - 2, h + 1, 4, 1).fillRect(mid - 1, h + 2, 2, 1);
    g.fillStyle(0xffffff, 1).fillRect(1, 1, w - 2, h - 2).fillRect(mid - 2, h - 1, 4, 1).fillRect(mid - 1, h, 2, 1);
    label.setPosition(Math.round((w - label.width) / 2), Math.round((h - label.height) / 2));
    const box = asHud(this.scene.add.container(0, 0, [g, label])).setDepth(2500), at = this.place(who, w, h);
    box.setPosition(at.x, at.y);
    this.bubble = { box, w, h, who, left: 2.6 };
    this.said = [...this.said, line].slice(-12);
    return true;
  }

  hush(): void { this.bubble?.box.destroy(); this.bubble = null; this.nextTalk = 1e9; }
}
