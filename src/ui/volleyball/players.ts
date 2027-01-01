// The four on the sand, at twice the usual size: you, Nico the lifeguard and two locals. Phaser moves them where
// systems/Volleyball.ts says, and they reach for the ball in time.
import type Phaser from 'phaser';
import { HIT, type TeamDef } from '../../config/volleyballData';
import { state } from '../../state/GameState';
import { sideOf, type Shot, type Side, type VolleyMatch, type Who } from '../../systems/Volleyball';
import { asHud } from '../hud';
import { addHiResTexture, SPRITE_DENSITY } from '../hires';
import { crewOf, NICO, VOLLEY_REGULARS } from '../people/cast';
import { paintLying } from '../people/lying';
import { type LegPose, paintPerson, type Person, personOf, type Point, type Pose as Stance } from '../people/person';
import { rasterCanvas } from '../people/sprites';
import { GROUND, toWorld } from './court';

const SCALE = 2;
const DENSITY = SPRITE_DENSITY * SCALE;
/** The 24 by 32 figure with room round it for raised arms. */
export const FRAME = { x: -10, y: -12, w: 44, h: 44 };
/** Everyone stands a little behind the ball, so it meets their hands and not their hair. */
const BEHIND = 9;

export const looksOf = (team: TeamDef): [Person, Person] => (team.players ? [VOLLEY_REGULARS[team.players[0]], VOLLEY_REGULARS[team.players[1]]] : crewOf(team.id, team.color));

// ---------- poses ----------

/** An arm as its elbow and hand. Null lets it hang. */
interface Pose { legs: LegPose; bob: number; blink?: boolean; far: [Point, Point] | null; near: [Point, Point] | null; flat?: boolean; mood?: Stance['mood'] }
const pose = (legs: LegPose, bob: number, far: Pose['far'] = null, near: Pose['near'] = null, o: Partial<Pose> = {}): Pose => ({ legs, bob, far, near, ...o });
/** Facing right. Rows count down from the top of the head, so a hand over it has a negative one. */
export const POSES = {
  idle0: pose('stand', 0), idle1: pose('stand', 1), blink: pose('stand', 0, null, null, { blink: true }),
  run0: pose('stepL', 1, [[4, 19], [8, 21]], [[20, 19], [23, 16]]), run1: pose('stand', 0, [[4, 20], [5, 23]], [[20, 20], [21, 22]]),
  run2: pose('stepR', 1, [[4, 20], [2, 22]], [[19, 20], [22, 20]]), run3: pose('stand', 0, [[4, 20], [5, 23]], [[20, 20], [21, 22]]),
  ready: pose('stand', 2, [[10, 21], [19, 20]], [[20, 20], [23, 18]]),
  dig: pose('stand', 2, [[14, 21], [25, 19]], [[19, 20], [26, 18]]), digUp: pose('stand', 0, [[14, 17], [25, 13]], [[19, 17], [26, 12]]),
  setReady: pose('stand', 1, [[5, 11], [10, 0]], [[20, 11], [19, 1]]), setUp: pose('stand', 0, [[7, 6], [12, -6]], [[20, 6], [19, -6]]),
  hold: pose('stand', 0, null, [[19, 19], [23, 18]]), toss: pose('stepR', 0, [[4, 18], [3, 21]], [[21, 13], [25, 6]]),
  cock: pose('stepL', 0, [[3, 10], [0, 3]], [[20, 9], [24, 2]]), smash: pose('stepR', 0, [[4, 19], [6, 22]], [[21, 5], [18, -3]]), follow: pose('stand', 0, [[4, 19], [3, 22]], [[22, 14], [26, 20]]),
  cheer0: pose('stand', 0, [[3, 9], [1, 0]], [[20, 9], [23, 0]], { mood: 'cheer' }), cheer1: pose('stepL', 0, [[3, 9], [2, -3]], [[20, 9], [22, -3]], { mood: 'cheer' }),
  slump: pose('stand', 2, [[5, 21], [6, 26]], [[18, 21], [17, 26]], { mood: 'sad' }),
  dive: pose('stepL', 0, [[7, 6], [9, -8]], [[17, 6], [15, -9]], { flat: true }),
} satisfies Record<string, Pose>;
type PoseId = keyof typeof POSES;
const IDS = Object.keys(POSES) as PoseId[];

export const stance = (p: Pose): Stance => {
  // The points say where a hand ends up, so the breath comes off them here.
  const arm = (a: Pose['far']): [Point, Point] | undefined => (a ? [[a[0][0], a[0][1] - p.bob], [a[1][0], a[1][1] - p.bob]] : undefined);
  return { legs: p.legs, bob: p.bob, blink: p.blink ?? false, look: 1, swing: 0, turned: true, left: arm(p.far), right: arm(p.near), mood: p.mood };
};

let sheets = 0;
/**
 * One look in every pose. Each picture is painted the first time it's wanted, and `warm` paints one that hasn't been yet,
 * so neither walking on nor a first smash holds up a frame.
 */
class Pictures {
  private id = sheets++;
  private left = [...IDS];
  constructor(private scene: Phaser.Scene, private look: Person) {}
  private name(k: PoseId): string { return `volley-${this.id}-${k}`; }
  key(k: PoseId): string {
    const name = this.name(k);
    if (!this.scene.textures.exists(name)) {
      const p: Pose = POSES[k], at = stance(p);
      addHiResTexture(this.scene, name, rasterCanvas(p.flat ? paintLying(this.look, at, 'right', DENSITY, FRAME) : paintPerson(this.look, at, DENSITY, FRAME)), DENSITY);
    }
    return name;
  }
  /** False once every pose is ready. */
  warm(): boolean { const k = this.left.shift(); if (k) this.key(k); return !!k; }
  forget(): void { for (const k of IDS) if (this.scene.textures.exists(this.name(k))) this.scene.textures.remove(this.name(k)); }
}

// ---------- on the sand ----------

const JUMP = { up: 0.26, down: 0.3, high: 15 };
/** Seconds each hit's follow-through is held. */
const HELD: Record<Shot, number> = { serve: 0.4, dig: 0.34, set: 0.36, spike: 0.4 };
const DIVE = 1.1;

interface Figure { img: Phaser.GameObjects.Image; shade: Phaser.GameObjects.Graphics; pics: Pictures; lift: number; from: number; act: { shot: Shot | 'dive'; u: number } | null; way: 1 | -1; clock: number }

export class Players {
  private figures = {} as Record<Who, Figure>;
  private marker: Phaser.GameObjects.Graphics;
  private party: Side | null = null;

  constructor(private scene: Phaser.Scene, team: TeamDef) {
    const [front, back] = looksOf(team), looks: Record<Who, Person> = { you: personOf(state.avatar), nico: NICO, front, back };
    // The two at the net stand a step farther off, so nobody covers you.
    for (const [who, depth] of [['nico', 10], ['front', 10.5], ['back', 11], ['you', 12]] as const) {
      const pics = new Pictures(scene, looks[who]);
      this.figures[who] = { pics, shade: scene.add.graphics().setDepth(4), img: scene.add.image(0, 0, pics.key('idle0')).setOrigin(0.5, 1).setScale(SCALE).setDepth(depth), lift: 0, from: 0, act: null, way: sideOf(who) === 'us' ? 1 : -1, clock: 0 };
    }
    this.marker = asHud(scene.add.graphics().setDepth(24));
    scene.events.once('shutdown', () => { for (const f of Object.values(this.figures)) f.pics.forget(); });
  }

  /** Two new opponents walk on. */
  setTeam(team: TeamDef): void {
    const looks = looksOf(team);
    (['front', 'back'] as const).forEach((who, i) => { const f = this.figures[who], old = f.pics; f.pics = new Pictures(this.scene, looks[i]); f.img.setTexture(f.pics.key('idle0')); old.forget(); });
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
    Object.values(this.figures).some((f) => f.pics.warm());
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
    f.img.setTexture(f.pics.key(id)).setFlipX(f.way < 0).setPosition(Math.round(x + slide), GROUND + (flat ? 18 : 0) - Math.round(f.lift + hop));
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
