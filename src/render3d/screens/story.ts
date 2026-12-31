// The three story scenes in 3D. Each shot is a small set of its own under one sky and one sea. Every prop stands where
// it does on the 2D stage: its foot is sent from the stage's pixels down to the ground through the resting camera, and
// it is sized for the depth it lands at. systems/Cutscene.ts decides what is on stage in both.
import * as THREE from 'three';
import type { CutsceneId, StoryShot } from '../../config/storyData';
import { stageAt, type Prop, type PropId, type Stage } from '../../systems/Cutscene';
import { paintProp, PROP_ART, skinFor, type Skin } from '../../ui/story/propArt';
import { HORIZON, paintShot, shotWidth, SUN } from '../../ui/story/sceneryArt';
import type { PhaserView } from '../backdrop';
import { box, contactShadow, darkWood, deck, halo, Lantern, lightRig, piling, pixTex, RIGS, type RigPreset, rigWater, rimLit, tex, wire } from '../kit3d';
import { disposeTree } from '../RenderCore';
import { type Canvas, makeCanvas, rng } from '../art/sprites';
import { Dusk, FOCAL, ScreenSet } from './base';
import { campingGrill3D } from './campingGrill';
import { foodTruck3D } from './foodTruck';
import { sushiHouse3D } from './sushiHouse';

export interface StoryState extends Skin { id: CutsceneId }

/** Miami's sunset: hot pink over peach, and a violet sea. */
const MIAMI: RigPreset = {
  ...RIGS.sunset,
  sky: [0xffd08a, 0xff8f70, 0xe85a8c, 0x9a469c, 0x523890, 0x33246c], sunColor: 0xffe09a, sunSize: 0.0024,
  hemi: [0xd8a0d8, 0xc06a78, 1.5], key: { color: 0xffa070, power: 3.1, from: [5, 9, -16] }, fill: { color: 0xe8c8ec, power: 1.35, from: [-6, 8, 18] },
  fog: [0xff9a80, 60, 240], rim: { color: 0xffb884, power: 1, dir: [0.6, 0.8] },
  water: { deep: 0x3a2a72, shallow: 0x7a4a94, sunColor: 0xffc070, sky: 0xff9a84, alpha: 0.94 },
};
/** Row each shot's subject stands on, in stage units, the pixels per world unit there, and how high its ground is over the sea. */
const VIEW: Record<StoryShot, { row: number; scale: number; ground: number }> = {
  beach: { row: 122, scale: 30, ground: 0.5 }, letter: { row: 122, scale: 30, ground: 0.5 }, wind: { row: 130, scale: 50, ground: 0.5 },
  sand: { row: 100, scale: 30, ground: 0.4 }, tide: { row: 118, scale: 32, ground: 0.4 },
  room: { row: 118, scale: 48, ground: 0 }, pier: { row: 121, scale: 25, ground: 1.25 }, house: { row: 119, scale: 23.5, ground: 1.25 },
};
/** Where the sand runs into the sea, in stage rows. */
const WATERLINE: Partial<Record<StoryShot, number>> = { beach: 89, letter: 89, wind: 121, sand: 24, tide: 100 };
const TRUCK_LONG = 10.5, TRUCK_FRONT = 1.8, TRUCK_MID = 1.15, EAVES = 10.2, WALL_FRONT = 2.1;

/** The resting camera of a shot, worked out on paper. */
class Lens {
  readonly pitch: number;
  readonly eye: THREE.Vector3;
  constructor(readonly shot: StoryShot) {
    const v = VIEW[shot]; this.pitch = Math.atan(((v.row - HORIZON[shot]) * 2) / FOCAL);
    const d = FOCAL / v.scale; this.eye = new THREE.Vector3(0, v.ground + d * Math.sin(this.pitch), d * Math.cos(this.pitch));
  }
  /** The way out through a stage pixel, one unit along the view's axis. */
  ray(x: number, y: number): THREE.Vector3 {
    const dx = (x * 2 - 240) / FOCAL, up = ((VIEW[this.shot].row - y) * 2) / FOCAL, c = Math.cos(this.pitch), s = Math.sin(this.pitch);
    return new THREE.Vector3(dx, -s + up * c, -c - up * s);
  }
  /** Where a stage pixel meets level ground, how deep that is, and how long one stage unit is there. */
  ground(x: number, y: number, level = VIEW[this.shot].ground): { at: THREE.Vector3; unit: number } {
    const r = this.ray(x, y), depth = (this.eye.y - level) / -r.y;
    return { at: this.eye.clone().addScaledVector(r, depth), unit: (depth * 2) / FOCAL };
  }
  /** Where a stage pixel is at a given depth. */
  at(x: number, y: number, depth: number): THREE.Vector3 { return this.eye.clone().addScaledVector(this.ray(x, y), depth); }
}

/** An empty canvas of a prop's own size. Its first frame is painted when it comes on stage. */
const blank = (id: PropId): Canvas => { const a = PROP_ART[id]; return makeCanvas(Math.round(a.w * a.density), Math.round(a.h * a.density), () => undefined); };

/** One prop on stage. */
interface Actor { o: THREE.Object3D; pose(p: Prop, lens: Lens): void; free?(): void; /** Paint the picture again on the next pose. */ stale?(): void }

/** A painted prop as a standing card, turning about its middle. */
function card(id: PropId, skin: Skin, glow: number): Actor {
  const art = PROP_ART[id], canvas = blank(id), map = pixTex(canvas);
  const mat = rimLit(new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: glow, alphaTest: 0.5, side: THREE.DoubleSide }));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.castShadow = true;
  let shown: string | null = null;
  return {
    o: m, stale() { shown = null; },
    pose(p, lens) {
      if (shown !== p.frame) { paintProp(id, p.frame, skin, canvas); map.needsUpdate = true; shown = p.frame; }
      const { at, unit } = lens.ground(p.x, p.y), k = unit * p.scale;
      m.scale.set(art.w * k * (p.flip ? -1 : 1), art.h * k, 1);
      m.position.set(at.x, at.y + p.up * unit + (art.h * k) / 2, at.z); m.rotation.z = -p.turn;
      mat.transparent = p.alpha < 1; mat.opacity = p.alpha; mat.alphaTest = 0.5 * p.alpha;
    },
  };
}
/** Held up to the lens: square to it, always in front, and lit by nothing but itself. */
function held(id: PropId, skin: Skin, color = 0xffffff): Actor {
  const art = PROP_ART[id], canvas = blank(id), map = tex(canvas, { smooth: art.density > 2 });
  const mat = new THREE.MeshBasicMaterial({ map, color, transparent: true, depthTest: false, fog: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.renderOrder = 20;
  let shown: string | null = null;
  return {
    o: m, stale() { shown = null; },
    pose(p, lens) {
      if (shown !== p.frame) { paintProp(id, p.frame, skin, canvas); map.needsUpdate = true; shown = p.frame; }
      const depth = 6, unit = (depth * 2) / FOCAL;
      m.position.copy(lens.at(p.x, p.y - p.up - (art.h * p.scale) / 2, depth)); m.rotation.set(-lens.pitch, 0, -p.turn, 'YXZ');
      m.scale.set(art.w * unit * p.scale, art.h * unit * p.scale, 1); mat.opacity = p.alpha;
    },
  };
}
/** Something lying on the sand, seen as the 2D stage sees it: square to the lens at its own depth, with no standing shadow. */
function lying(id: PropId, skin: Skin): Actor {
  const a = card(id, skin, 0.5);
  a.o.castShadow = false;
  return { o: a.o, pose(p, lens) { a.pose(p, lens); a.o.rotation.set(-lens.pitch, 0, -p.turn, 'YXZ'); a.o.position.z -= Math.sin(lens.pitch) * a.o.scale.y * 0.5; } };
}
/** Marks in the sand lie flat on it, as tall on screen as they are painted. */
function print(id: PropId, skin: Skin): Actor {
  const art = PROP_ART[id], mat = new THREE.MeshBasicMaterial({ map: pixTex(paintProp(id, '', skin) as Canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat); m.renderOrder = 1;
  return { o: m, pose(p, lens) { const near = lens.ground(p.x, p.y), far = lens.ground(p.x, p.y - art.h * p.scale); m.position.set(near.at.x, near.at.y + 0.02, (near.at.z + far.at.z) / 2); m.scale.set(art.w * near.unit * p.scale, 1, near.at.z - far.at.z); } };
}

function truck(skin: Skin): Actor {
  const t = foodTruck3D(skin.truck); t.glow(0);
  return { o: t.g, pose(p, lens) {
    const { at, unit } = lens.ground(p.x, p.y), k = (PROP_ART.truck.w * p.scale * unit) / TRUCK_LONG;
    t.hatch(p.frame === 'shut' ? 'shut' : p.frame === 'half' ? 'half' : 'open');
    t.g.scale.setScalar(k); t.g.position.set(at.x - TRUCK_MID * k, at.y + p.up * unit, at.z - TRUCK_FRONT * k);
  } };
}
function house(): Actor {
  const h = sushiHouse3D(), lamps = h.lanterns.map((p, i) => { const l = new Lantern(p.x, p.y, p.z, i % 3 ? 0 : 6); h.g.add(l); return l; });
  return { o: h.g, pose(p, lens) {
    const { at, unit } = lens.ground(p.x, p.y), k = (122 * p.scale * unit) / EAVES, lit = Number(p.frame) || 0;
    h.g.scale.setScalar(k); h.g.position.set(at.x, at.y, at.z - WALL_FRONT * k); h.glow(lit / 4);
    lamps.forEach((l, i) => l.dim(i < lit ? 1 : 0));
  } };
}
function grill(): Actor {
  const g = campingGrill3D();
  return { o: g, pose(p, lens) { const { at, unit } = lens.ground(p.x, p.y), k = (PROP_ART.grill.w * p.scale * unit) / 1.1; g.scale.setScalar(k); g.position.set(at.x, at.y, at.z - 0.4 * k); } };
}
function lantern(): Actor {
  const l = new Lantern(0, 0, 0, 16, 14);
  return { o: l, pose(p, lens) { const { at, unit } = lens.ground(p.x, p.y); l.position.set(at.x, at.y + (p.up + PROP_ART.lantern.h) * unit, at.z); l.scale.setScalar(1.15); } };
}

const cut = (id: PropId, glow = 0.42) => (skin: Skin) => card(id, skin, glow);
/** The 3D version of every prop. People, animals and small things stay painted cards, as everywhere in the game. */
export const PROP_3D: Record<PropId, (skin: Skin) => Actor> = {
  truck, house, grill, lantern, page: (s) => held('page', s), phone: (s) => held('phone', s), steps: (s) => print('steps', s), stick: (s) => lying('stick', s),
  palm: cut('palm', 0.3), tower: cut('tower', 0.36), jetty: cut('jetty', 0.5), gull: cut('gull', 0.5), suit: cut('suit', 0.3), case: cut('case', 0.3),
  // The letter crosses the sun with its dark side to us.
  sheet: (s) => held('sheet', s, 0x8a6480),
  prop7: cut('prop7', 0.3), shell: cut('shell'), weed: cut('weed', 0.3), me: cut('me'), pal: cut('pal'), crate: cut('crate', 0.3), puff: cut('puff', 0.3), flake: cut('flake'),
  chef: cut('chef'), scissors: cut('scissors', 0.5), ribbon: cut('ribbon', 0.45),
};
/** These touch the ground for long enough to need a shadow under them. Width in stage units. */
const FEET: Partial<Record<PropId, number>> = { suit: 22, me: 20, pal: 20, case: 18, chef: 16, prop7: 18, palm: 16, tower: 46, crate: 40, grill: 20, shell: 7, weed: 20 };

export class StorySet extends ScreenSet<StoryState> {
  /** The scene's own clock, in seconds. */
  clock = 0;
  private id: CutsceneId = 'intro';
  private skin!: Skin;
  private lens = Object.fromEntries((Object.keys(VIEW) as StoryShot[]).map((s) => [s, new Lens(s)])) as Record<StoryShot, Lens>;
  private places = new Map<StoryShot, THREE.Group>();
  private actors = new Map<string, Actor>();
  private shadows = new Map<string, THREE.Mesh>();
  private sun = halo(0xffc890, 30, 0.3);
  private dir = new THREE.Vector3();

  constructor() { super('sunset'); }

  mount(s: StoryState): void {
    this.id = s.id; this.skin = skinFor(s.id, s); this.grade.blur = 0.45; this.grade.bloom = 0.22;
    this.rig = lightRig(this.scene, 'sunset', { area: 16, at: new THREE.Vector3(0, 0, -2) });
    this.water = this.add(rigWater('sunset', { w: 380, d: 300, z: -100 }));
    this.sun.material.fog = false; this.add(this.sun);
    const mood = (to: RigPreset, k: number) => new Dusk(this.rig, this.water, this.grade, this.scene.fog as THREE.Fog, RIGS.sunset, to).set(k);
    if (s.id === 'intro') mood(MIAMI, 1); else if (s.id === 'truck') mood(RIGS.night, 0.42); else this.peaks({ hallasan: [-26, -88], seongsan: [16, -66], tint: 0x9a6a84, near: 0x7c5070 });
    if (s.id === 'truck') this.peaks({ hallasan: [-22, -88], seongsan: [22, -62], tint: 0x5e4274, near: 0x4a3462 });
    this.show(this.moment());
  }

  /** Paint every flat prop again. */
  repaint(): void { for (const a of this.actors.values()) a.stale?.(); }

  /** Put a moment on stage. */
  show(s: Stage): void {
    const lens = this.lens[s.shot], v = VIEW[s.shot];
    if (!this.places.has(s.shot)) this.places.set(s.shot, this.add(this.place(s.shot, lens)));
    for (const [shot, g] of this.places) g.visible = shot === s.shot;
    this.shot = { at: new THREE.Vector3(s.pan * lens.ground(0, 121).unit, v.ground, 0), px: [240, v.row * 2], scale: v.scale, pitch: lens.pitch, sway: 0.015, nod: 0.006 };
    this.grade.focus = s.shot === 'sand' ? 0.4 : 0.3; this.grade.blur = s.shot === 'letter' ? 0 : 0.45;
    this.light(s.shot, lens);
    const seen = new Set<string>();
    for (const p of s.props) {
      seen.add(p.key);
      let a = this.actors.get(p.key);
      if (!a) { a = PROP_3D[p.id](this.skin); const stand = new THREE.Group(); stand.name = p.key; stand.userData.prop = p.id; stand.add(a.o); this.actors.set(p.key, { ...a, o: stand }); this.add(stand); }
      this.actors.get(p.key)!.o.visible = p.alpha > 0; a.pose(p, lens); this.shade(p, lens);
    }
    for (const [key, a] of this.actors) if (!seen.has(key)) { a.o.visible = false; const m = this.shadows.get(key); if (m) m.visible = false; }
  }

  private shade(p: Prop, lens: Lens): void {
    const wide = FEET[p.id];
    if (!wide) return;
    let m = this.shadows.get(p.key);
    if (!m) { m = this.add(contactShadow(1, 1, 0, 0, 0, 0.5)); this.shadows.set(p.key, m); }
    const { at, unit } = lens.ground(p.x, p.y), w = wide * p.scale * unit;
    m.visible = p.alpha > 0; m.scale.set(w, w * 0.45, 1); m.position.set(at.x, at.y + 0.02, at.z + 0.02);
  }

  /** The sun hangs where the 2D shot paints it, and lights the water from there. */
  private light(shot: StoryShot, lens: Lens): void {
    const sun = SUN[shot], sky = [this.rig.sky!.material, this.water!.material] as THREE.ShaderMaterial[];
    if (sun) this.dir.copy(lens.ray(sun.x, sun.y)); else this.dir.set(-0.5, shot === 'pier' ? 0.02 : 0.2, -1);
    this.dir.normalize();
    for (const m of sky) (m.uniforms.uSun.value as THREE.Vector3).copy(this.dir);
    if (sun) sky[0].uniforms.uSize.value = ((sun.r * 2) / FOCAL) ** 2 / 2;
    this.sun.visible = !!sun; this.sun.position.copy(lens.eye).addScaledVector(this.dir, 160); this.sun.scale.setScalar(sun ? sun.r * 7 : 1);
    this.water!.visible = shot !== 'room';
  }

  // ---------- places ----------

  private place(shot: StoryShot, lens: Lens): THREE.Group {
    const line = WATERLINE[shot], g = new THREE.Group();
    if (shot === 'room') this.boathouse(g, lens); else if (line !== undefined) this.sand(g, lens, line); else this.boardwalk(g, shot, lens);
    return g;
  }

  /** Dry sand down to the water, with a dark wet edge and a line of foam. */
  private sand(g: THREE.Group, lens: Lens, line: number): void {
    const level = VIEW[lens.shot].ground, edge = lens.ground(120, line).at.z, near = lens.eye.z + 4, slope = 1.6, long = near - edge + slope;
    const geo = new THREE.PlaneGeometry(90, long, 120, 48).rotateX(-Math.PI / 2), p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + (near + edge - slope) / 2, bend = Math.sin(x * 0.5) * 0.16 + Math.sin(x * 1.3) * 0.07, d = z - edge + bend;
      p.setXYZ(i, x, d > 0.4 ? level : level - ((0.4 - d) / (slope + 0.4)) * (level + 0.12), z);
    }
    geo.computeVertexNormals();
    const px = 16, r = rng(11), wide = 32, tall = Math.ceil(long * px), wetTo = Math.round(tall * ((slope + 0.8) / long));
    const c = makeCanvas(wide * px, tall, (ctx, w, h) => {
      ctx.fillStyle = '#ecb092'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < w * h * 0.05; i++) { ctx.fillStyle = r() < 0.5 ? '#f8c8a4' : '#d8967e'; ctx.fillRect(Math.floor(r() * w), Math.floor(r() * h), 2 + Math.floor(r() * 5), 1); }
      for (let i = 0; i < w * h * 0.004; i++) { ctx.fillStyle = '#fff0dc'; ctx.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 1); }
      for (let x = 0; x < w; x++) { const y = wetTo + Math.round(Math.sin(x * 0.0245) * 3 + Math.sin(x * 0.0736) * 2); ctx.fillStyle = '#a86a80'; ctx.fillRect(x, 0, 1, y); ctx.fillStyle = '#c88486'; ctx.fillRect(x, y, 1, 3); }
    });
    // The canvas's far edge is the sea's.
    const map = tex(c, { repeat: [90 / wide, 1] });
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.95 })); m.receiveShadow = true; g.add(m);
    const foam = new THREE.MeshBasicMaterial({ color: 0xffece0, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 90; i++) { const x = -45 + i, f = box(1.02, 0.03, 0.1 + r() * 0.16, foam, x, 0.03, edge - slope * 0.42 - Math.sin(x * 0.5) * 0.16 - Math.sin(x * 1.3) * 0.07 + (r() - 0.5) * 0.08); f.castShadow = false; g.add(f); }
  }

  private boardwalk(g: THREE.Group, shot: StoryShot, lens: Lens): void {
    const y = VIEW[shot].ground, back = lens.ground(120, shot === 'pier' ? 105 : 106).at.z, near = lens.eye.z + 1;
    g.add(deck(-22, 30, back, near, y, 6));
    for (let x = -20; x < 30; x += 5) g.add(piling(x, back - 0.1, y + (shot === 'pier' ? 1.1 : 0.1)));
    if (shot === 'pier') for (let x = -20; x < 24; x += 5) g.add(wire(new THREE.Vector3(x, y + 0.9, back - 0.1), new THREE.Vector3(x + 5, y + 0.9, back - 0.1), 0.35).mesh);
  }

  /** The boathouse wall and floor carry the 2D room, laid on through the resting camera so nothing moves between modes. */
  private boathouse(g: THREE.Group, lens: Lens): void {
    const art = pixTex(paintShot('room') as Canvas), mat = new THREE.MeshBasicMaterial({ map: art, fog: false }), foot = 112, w = shotWidth('room');
    const lay = (at: (x: number, y: number) => THREE.Vector3, y0: number, y1: number) => {
      const geo = new THREE.PlaneGeometry(1, 1, 24, 16), p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const x = -20 + uv.getX(i) * (w + 40), y = y1 - uv.getY(i) * (y1 - y0), v = at(x, y); p.setXYZ(i, v.x, v.y, v.z); uv.setXY(i, x / w, 1 - y / 135); }
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; g.add(m);
    };
    const wall = lens.ground(120, foot).at.z;
    lay((x, y) => { const r = lens.ray(x, y); return lens.eye.clone().addScaledVector(r, (wall - lens.eye.z) / r.z); }, -12, foot);
    lay((x, y) => lens.ground(x, y).at, foot, 150);
    const beam = darkWood([4, 0.2]); g.add(box(20, 0.4, 0.4, beam, 0, lens.eye.y + 2.6, wall + 1.2));
  }

  /** What is on stage now. The volleyball court is this set with a stage of its own. */
  protected moment(): Stage { return stageAt(this.id, this.clock); }
  protected tick(_dt: number, _t: number, _v: PhaserView): void { this.show(this.moment()); }

  override dispose(): void { super.dispose(); for (const a of this.actors.values()) disposeTree(a.o); }
}
