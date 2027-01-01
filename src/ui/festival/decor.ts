// A festival around the night's location in 2D Lite: strings of paper lanterns, food stalls and a drummer for the Night
// Market; bunting, boards and a bonfire for the Surf Festival; the season's flowers, and a crowd that sways along.
//
// Only scenery, and every object is added in the constructor, so a scene can wrap it in captureArt() and hand it over to
// the 3D set. With reduced motion everything holds still.
import type Phaser from 'phaser';
import { SEASON_LOOKS } from '../../config/festivalData';
import { hash, Px, texture } from '../hallabong/px';
import { addHiResTexture } from '../hires';
import { DRUM, FIRE, FLAG, LANTERN, mix, paintDrum, paintFire, paintFlag, paintGlow, paintLantern, paintFestivalGoer, paintSeller, paintSheet, CROWD_KINDS, SELLER, STALL } from './festivalArt';
import { PLACES, type FestivalPlace, type PlaceSpec } from './place';
import type { FestivalDress } from './state';

export type { FestivalPlace } from './place';

type Img = Phaser.GameObjects.Image;
interface Hung { img: Img; x: number; phase: number; glow?: Img; still: string; blown?: string; }
interface Person { img: Img; front: boolean; y: number; phase: number; pace: number; down: string; up: string; }
interface Petal { x: number; y: number; v: number; phase: number; }

const CHEER = { sec: 1.6, hop: 5, rate: 9 };
/** Motion is stepped like the rest of the pixel animation. */
const FPS = 12;
const PETALS = 12;
const BEAT = 0.42;

/** People have twice the pixels of the scenery. */
const picture = (scene: Phaser.Scene, key: string, paint: () => HTMLCanvasElement): string => { if (!scene.textures.exists(key)) addHiResTexture(scene, key, paint()); return key; };

/** Whoever stands farthest from their own double, so that nobody sees the same person twice in one group. */
export function farthestKind(placed: readonly { x: number; kind: number }[], x: number, kinds: number): number {
  const room = Array.from({ length: kinds }, (_, k) => Math.min(Infinity, ...placed.filter((p) => p.kind === k).map((p) => Math.abs(p.x - x))));
  return room.reduce((best, r, k) => (r > room[best] ? k : best), 0);
}

export class FestivalDecor {
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly spec: PlaceSpec;
  private readonly hung: Hung[] = [];
  private readonly people: Person[] = [];
  private readonly petals: Petal[] = [];
  private readonly heart: Img;
  private readonly heartGlow: Img | null = null;
  private readonly heartFrames: string[];
  private readonly fx: Phaser.GameObjects.Graphics;
  private t = 0;
  private step = -1;
  private cheerT = 0;

  constructor(scene: Phaser.Scene, place: FestivalPlace, private readonly dress: FestivalDress) {
    const spec = this.spec = PLACES[place], surf = dress.id === 'surf', look = SEASON_LOOKS[dress.season], { season } = dress;
    const layer = (i: number) => spec.depth + spec.layer * i;
    const key = (name: string) => `festival-${name}`;

    this.addCrowd(scene, place, surf, layer);
    // The back row stands behind the stalls, so the sheet goes on top of it.
    const sheet = texture(scene, key(`${place}-${dress.id}-${season}`), () => paintSheet(surf, season, spec, (p) => this.paintWires(p), spec.floor, spec.air));
    scene.add.image(0, 0, sheet).setOrigin(0).setDepth(layer(1));

    spec.stalls.forEach(([x, y], i) => {
      const seller = picture(scene, key(`seller-${place}-${dress.id}-${i % 2}`), () => paintSeller(surf, i % 2, spec.air));
      scene.add.image(x - STALL.w / 2 + SELLER.x, y - STALL.h + SELLER.y, seller).setOrigin(0).setDepth(layer(1));
    });

    const [hx, hy] = spec.heart;
    if (surf) {
      this.heartGlow = scene.add.image(hx, hy - 12, texture(scene, key('fire-glow'), () => paintGlow(0xff9a3a, 40))).setDepth(layer(2));
      this.heartFrames = [0, 1, 2, 3].map((f) => texture(scene, key(`fire-${f}`), () => paintFire(f)));
      this.heart = scene.add.image(hx, hy, this.heartFrames[0]).setOrigin(0.5, 1).setDepth(layer(2));
    } else {
      this.heartFrames = ([0, 1] as const).map((f) => picture(scene, key(`drum-${f}`), () => paintDrum(f)));
      this.heart = scene.add.image(hx, hy, this.heartFrames[0]).setOrigin(0.5, 1).setDepth(layer(2));
    }
    // Whole-pixel corners for the odd-sized frames.
    this.heart.setX(hx + ((surf ? FIRE.w : DRUM.w) % 2) / 2);
    for (const p of this.people) if (p.front) scene.children.bringToTop(p.img);

    this.hang(scene, surf, look.colors, key, layer);
    this.fx = scene.add.graphics().setDepth(layer(5));
    if (!this.calm) for (let i = 0; i < PETALS; i++) this.petals.push({ x: spec.petals.x + hash(i, 1) * spec.petals.w, y: spec.petals.y + hash(1, i) * spec.petals.h, v: 5 + hash(i, 4) * 7, phase: hash(i, 7) * 6.3 });
    this.draw();
  }

  /** Lanterns, flags, flames, petals and people move with dt. */
  update(dt: number): void {
    if (this.calm) return;
    this.t += dt;
    this.cheerT = Math.max(0, this.cheerT - dt);
    const { x, y, w, h } = this.spec.petals;
    for (const p of this.petals) {
      p.y += p.v * dt; p.x += (4 + Math.sin(this.t * 1.4 + p.phase) * 7) * dt;
      if (p.y > y + h) p.y = y;
      if (p.x > x + w) p.x = x;
    }
    const step = Math.floor(this.t * FPS);
    if (step === this.step) return;
    this.step = step;
    this.draw();
  }

  /** The crowd throws its hands up and jumps for a moment. */
  cheer(): void { if (!this.calm) this.cheerT = CHEER.sec; }

  private wireAt(s: PlaceSpec['strings'][number], u: number): { x: number; y: number } {
    return { x: Math.round(s.from[0] + (s.to[0] - s.from[0]) * u), y: Math.round(s.from[1] + (s.to[1] - s.from[1]) * u + Math.sin(u * Math.PI) * s.sag) };
  }

  private paintWires(p: Px): void {
    for (const s of this.spec.strings) for (let x = s.from[0]; x <= s.to[0]; x++) { const at = this.wireAt(s, (x - s.from[0]) / (s.to[0] - s.from[0])); p.set(x, at.y, 0x2a1c30); }
    for (const [x, top, foot] of this.spec.poles) for (let y = top - 2; y < foot; y++) { const joint = (y - top) % 11 === 9; p.rect(x - 1, y, 3, 1, joint ? 0x4a3a24 : 0x8a7040); p.set(x - 1, y, joint ? 0x5a482c : 0xb8985a); p.set(x + 1, y, 0x4e3e26); }
  }

  private hang(scene: Phaser.Scene, surf: boolean, colors: readonly number[], key: (n: string) => string, layer: (i: number) => number): void {
    const { season } = this.dress;
    let i = 0;
    for (const s of this.spec.strings) for (let k = 0; k < (surf ? s.n * 2 : s.n); k++) {
      const { x, y } = this.wireAt(s, (k + 0.5) / (surf ? s.n * 2 : s.n)), c = i++ % colors.length, phase = i * 1.9;
      if (this.spec.clear.some(([a, b]) => x > a && x < b)) continue;
      if (surf) {
        const flag = (wind: boolean) => texture(scene, key(`flag-${season}-${c}-${i % 2}-${wind}`), () => paintFlag(colors[c], colors[(c + 1) % colors.length], wind, i));
        const still = flag(false);
        this.hung.push({ img: scene.add.image(x - (FLAG.w >> 1), y, still).setOrigin(0).setDepth(layer(4)), x: x - (FLAG.w >> 1), phase, still, blown: flag(true) });
        continue;
      }
      const glow = scene.add.image(x, y + 7, texture(scene, key(`glow-${season}-${c}`), () => paintGlow(mix(colors[c], 0xffa040, 0.35), 18))).setDepth(layer(3));
      const still = texture(scene, key(`lantern-${season}-${c}`), () => paintLantern(colors[c]));
      this.hung.push({ img: scene.add.image(x - (LANTERN.w >> 1), y, still).setOrigin(0).setDepth(layer(4)), x: x - (LANTERN.w >> 1), phase, glow, still });
    }
  }

  /** A back row and a front row, in loose groups. */
  private addCrowd(scene: Phaser.Scene, place: FestivalPlace, surf: boolean, layer: (i: number) => number): void {
    const { crowd, air } = this.spec, light = SEASON_LOOKS[this.dress.season].colors[0];
    const placed: { x: number; kind: number }[] = [];
    for (const front of [false, true]) for (const c of crowd) for (const [a, b] of c.spans) {
      const feet = front ? c.feet : c.back, gap = front ? 17 : 13;
      if (feet === undefined) continue;
      for (let x = a + (front ? 6 : 1), k = 0; x < b; x += gap + hash(x, front ? 2 : 5) * (front ? 10 : 6), k++) {
        const kind = farthestKind(placed, x, CROWD_KINDS);
        placed.push({ x, kind });
        const sink = front ? air : { color: air.color, k: Math.min(0.8, air.k + 0.24) };
        const [down, up] = [false, true].map((hands) => picture(scene, `festival-person-${place}-${surf}-${this.dress.season}-${kind}-${hands}-${front}`, () => paintFestivalGoer(surf, kind, hands, light, sink)));
        const y = feet - (hash(k, x) > 0.6 ? 1 : 0);
        const img = scene.add.image(Math.round(x), y, down).setOrigin(0.5, 1).setDepth(layer(front ? 2 : 0)).setFlipX(hash(x, 31) > 0.5);
        img.setX(img.x + 0.5);
        this.people.push({ img, front, y, phase: hash(x, 3) * 6.3, pace: 2.4 + hash(3, x) * 2.2, down, up });
      }
    }
  }

  private draw(): void {
    const t = this.t, g = this.fx.clear(), cheering = this.cheerT > 0;
    for (const h of this.hung) {
      const wind = Math.sin(t * 1.3 + h.phase);
      if (h.blown) { h.img.setTexture(!this.calm && Math.sin(t * 2.6 + h.phase) > 0.15 ? h.blown : h.still); continue; }
      const sway = this.calm ? 0 : Math.round(wind * 0.8);
      h.img.setX(h.x + sway);
      h.glow!.setX(h.x + (LANTERN.w >> 1) + sway).setAlpha(this.calm ? 0.8 : 0.78 + 0.1 * Math.sin(t * 5.1 + h.phase) + 0.08 * Math.sin(t * 2.3 + h.phase));
    }
    for (const p of this.people) {
      const beat = Math.sin(t * p.pace + p.phase);
      p.img.setTexture(cheering || (!this.calm && Math.sin(t * 0.7 + p.phase * 3) > 0.86) ? p.up : p.down);
      p.img.setY(p.y - (cheering ? Math.round(Math.abs(Math.sin(this.cheerT * CHEER.rate + p.phase)) * CHEER.hop) : this.calm ? 0 : beat > 0.2 ? 1 : 0));
    }
    const beat = Math.floor(t / (cheering ? BEAT / 2 : BEAT));
    this.heart.setTexture(this.heartFrames[(this.dress.id === 'surf' ? Math.floor(t * 8) : beat) % this.heartFrames.length]);
    this.heartGlow?.setAlpha(this.calm ? 0.8 : 0.78 + 0.12 * Math.sin(t * 7) + 0.06 * Math.sin(t * 17));
    if (this.calm) return;
    const { petal } = SEASON_LOOKS[this.dress.season], low = mix(petal, 0x3a1440, 0.3);
    for (const p of this.petals) {
      const flat = Math.sin(t * 3 + p.phase) > 0, x = Math.round(p.x), y = Math.round(p.y);
      g.fillStyle(petal, 0.9).fillRect(x, y, flat ? 2 : 1, flat ? 1 : 2).fillStyle(low, 0.9).fillRect(x + (flat ? 1 : 0), y + (flat ? 0 : 1), 1, 1);
    }
    // Sparks climb out of the bonfire.
    if (this.dress.id === 'surf') for (let k = 0; k < 7; k++) {
      const u = (t * (0.5 + hash(k, 2) * 0.4) + hash(2, k)) % 1, [hx, hy] = this.spec.heart;
      g.fillStyle(u < 0.4 ? 0xffe08a : 0xff8a3a, 1 - u).fillRect(Math.round(hx + Math.sin(t * 2 + k * 2) * 3 * u + (hash(k, 6) - 0.5) * 12), Math.round(hy - 14 - u * 26), 1, 1);
    }
  }
}
