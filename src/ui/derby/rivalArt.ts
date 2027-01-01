// The three rivals on the pier: who they are, how they stand, and their quick-casts, drawn in the derby's own
// camera. What they throw, and when, is settled in systems/DerbyRivals.ts.
import Phaser from 'phaser';
import { DERBY_RIVALS, QUICK_CAST } from '../../config/derbyData';
import type { DerbyRing } from '../../systems/DerbyCast';
import type { RivalCast } from '../../systems/DerbyRivals';
import { drawArm, drawBobber, drawLine, drawRod, drawSmear, type Pt } from './castArt';
import { rivalPerson } from '../people/cast';
import { castingArm, type Person } from '../people/person';
import { addPerson } from '../people/sprites';
import { DECK, project } from './view';

/** Where each rival stands on the deck (metres), in the order of DERBY_RIVALS: the easiest is farthest from you. */
export const RIVAL_SPOTS: [number, number][] = [[-6.56, -1.7], [-4.5, -1.85], [-2.35, -2]];
/** Each keeps the hair and outfit they always turn up in, with the top in their own color. */
export const RIVALS: Person[] = DERBY_RIVALS.map((r, i) => rivalPerson(i, r.color));
const ROD = 32, REST = 74; // rod length in pixels, and the angle it is held at between casts
const FLICK = { back: 0.05, out: 0.15 }; // seconds: the rod is fully loaded, then has thrown
const FLOAT = 1.1, REEL = 0.3; // seconds a bobber sits on the water, and takes to come home

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (v: number) => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };
const lighter = (c: number, k: number) => [16, 8, 0].reduce((s, sh) => s | (Math.round(mix((c >> sh) & 255, 255, k)) << sh), 0);

interface Angler { body: Phaser.GameObjects.Sprite; x: number; y: number; tip: Pt; since: number; } // `since` the last throw, in seconds
interface Shot { rival: number; ring: number; cast: RivalCast; u: number; from: Pt; down: boolean; }

export class RivalCrew {
  private rods: Phaser.GameObjects.Graphics;
  private air: Phaser.GameObjects.Graphics;
  private anglers: Angler[];
  private shots: Shot[] = [];
  private up = false;

  constructor(scene: Phaser.Scene, private still: boolean) {
    this.anglers = RIVAL_SPOTS.map(([x, z], i) => {
      const at = project(x, z, DECK), body = addPerson(scene, at.x, at.y, `derby-rival-${i}`, RIVALS[i], { oneArm: true }).setDepth(12.2);
      body.anims.setProgress(i * 0.31);
      return { body, x: Math.round(at.x), y: Math.round(at.y), tip: { x: at.x, y: at.y }, since: 99 };
    });
    this.rods = scene.add.graphics().setDepth(12.4);
    this.air = scene.add.graphics().setDepth(17);
    this.show(false);
  }

  /** Bring them out for a scored round, or send them home. Any bobber still out goes with them. */
  show(on: boolean): void {
    this.up = on;
    this.shots = [];
    this.anglers.forEach((a) => { a.body.setVisible(on); a.since = 99; });
    this.rods.setVisible(on);
    this.air.setVisible(on);
  }
  get out(): boolean { return this.up; }

  throw(rival: number, ring: number, cast: RivalCast): void {
    this.anglers[rival].since = 0;
    this.shots = this.shots.filter((s) => s.rival !== rival || !s.down); // the last one is already on its way back
    this.shots.push({ rival, ring, cast, u: 0, from: { ...this.anglers[rival].tip }, down: false });
  }
  splash(rival: number, cast: RivalCast): void {
    const s = this.shots.find((q) => q.rival === rival && q.cast === cast);
    if (s) { s.down = true; s.u = 0; }
  }

  update(t: number, dt: number, rings: DerbyRing[], clock: number): void {
    if (!this.up) return;
    const g = this.rods.clear(), air = this.air.clear();
    this.anglers.forEach((a, i) => this.paintAngler(g, a, i, t, dt));
    for (const s of this.shots) {
      s.u += dt;
      const at = rings[s.ring].at(clock), spot = project(at.x + s.cast.dx, at.z + s.cast.dz), tip = this.anglers[s.rival].tip, def = DERBY_RIVALS[s.rival], paint: [number, number] = [def.color, lighter(def.color, 0.45)];
      if (!s.down) {
        if (s.u < FLICK.back) s.from = { ...tip };
        const k = Math.max(0, Math.min(1, (s.u - FLICK.back) / (QUICK_CAST.flight - FLICK.back))), arch = 26 + Math.abs(spot.x - s.from.x) * 0.12;
        const x = mix(s.from.x, spot.x, k), y = mix(s.from.y, spot.y, k) - Math.sin(k * Math.PI) * arch;
        drawLine(air, tip, { x, y }, 6 * (1 - k), 0, 0.55);
        drawBobber(air, x, y, 2.4, s.u * 16, paint);
      } else if (s.u < FLOAT) {
        const y = spot.y - 1 + (this.still ? 0 : Math.sin(s.u * 8) * 1.2 * Math.exp(-s.u * 2));
        drawLine(air, tip, { x: spot.x, y: y - 2 }, -Math.min(14, 4 + s.u * 18), 0, 0.35);
        drawBobber(air, spot.x, y, 2.2, 0, paint);
      } else {
        const k = ease((s.u - FLOAT) / REEL);
        drawBobber(air, mix(spot.x, tip.x, k), mix(spot.y, tip.y + 8, k), 2.2, 0, paint);
      }
    }
    this.shots = this.shots.filter((s) => !s.down || s.u < FLOAT + REEL);
  }

  private paintAngler(g: Phaser.GameObjects.Graphics, a: Angler, i: number, t: number, dt: number): void {
    a.since += dt;
    const u = a.since, out = (u - FLICK.back) / (FLICK.out - FLICK.back);
    let angle = REST + (this.still ? 0 : Math.sin(t * 1.3 + i * 2) * 2), bend = -10;
    if (u < FLICK.back) { angle = mix(REST, 128, u / FLICK.back); bend = 30; }
    else if (u < FLICK.out) { angle = mix(128, 38, out); bend = 46 * Math.sin(out * Math.PI); }
    else if (u < 1) { angle = mix(38, REST, ease((u - 0.45) / 0.55)); bend = -10 + Math.exp(-(u - FLICK.out) * 7) * Math.cos(u * 30) * 30; }
    const lean = u < 0.4 ? 1 : 0, hx = a.x + lean + Math.round(mix(8, -3, Math.max(0, Math.min(1, (angle - 60) / 70)))), hy = a.y - Math.round(mix(15, 23, Math.max(0, Math.min(1, (angle - 40) / 70))));
    a.body.setX(a.x + lean);
    g.fillStyle(0x7c6c60, 0.55).fillRect(a.x - 9, a.y - 1, 19, 2);
    if (u >= FLICK.back && u < FLICK.out && !this.still) drawSmear(g, hx, hy, angle + 22, bend, ROD, 0.7);
    a.tip = drawRod(g, hx, hy, angle, bend, ROD, DERBY_RIVALS[i].color);
    drawArm(g, a.x + lean + 4, a.y - 16, hx, hy, castingArm(RIVALS[i]));
    if (!this.shots.some((s) => s.rival === i)) drawBobber(g, a.tip.x, a.tip.y + 8, 2.2, 0, [DERBY_RIVALS[i].color, lighter(DERBY_RIVALS[i].color, 0.45)]);
  }
}
