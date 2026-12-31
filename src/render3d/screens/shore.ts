// The Beach Grill shack on its pier. Two uses: the evening vignette (boat in, up to tonight's location, which can be
// the Food Truck or the Pier Sunset Restaurant instead, lanterns on as dusk falls) and the night summary (after
// closing, moon up, coals dying down).
import * as THREE from 'three';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { NightLocation } from '../../config/truckData';
import type { AvatarSettings } from '../../state/GameState';
import type { TruckLook } from '../../systems/TruckLook';
import type { BoatLook } from '../../ui/boatArt';
import type { FestivalDress } from '../../ui/festival/state';
import type { PhaserView } from '../backdrop';
import { Festival3D } from '../festival3d';
import { box, contactShadow, darkWood, deck, halo, type Lantern, lightRig, piling, setRim, rigWater, shack, Smoke, U, wire } from '../kit3d';
import { Boat, type Cat, Dusk, type Fisher, kettle, ScreenSet, stars } from './base';
import { foodTruck3D } from './foodTruck';
import { campingGrill3D } from './campingGrill';
import { sushiHouse3D } from './sushiHouse';

interface ShoreLook { boat: BoatLook; avatar: AvatarSettings; cat: CatCosmetics; /** Paper lanterns along the pier. */ lanterns?: boolean }
/** `location` is what stands on the pier in the evening, and `truck` the paint on the Food Truck. At night it's always the shack. */
export type ShoreState = ShoreLook & ({ mode: 'night'; /** The festival that has just closed. */ festival?: FestivalDress | null } | { mode: 'evening'; location: NightLocation; truck: TruckLook | null });

const DY = 1.25, HOUSE = 6.9, GRILL = new THREE.Vector3(7.6, DY, -0.2);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export class ShoreSet extends ScreenSet<ShoreState> {
  /** Evening only: the scene's own clock, in seconds. */
  clock = 0;
  private mode: ShoreState['mode'] = 'night';
  private me!: Fisher;
  private meShade!: THREE.Mesh;
  private tom!: Cat;
  private boat!: Boat;
  private dusk!: Dusk;
  private fire: ReturnType<typeof kettle> | null = null;
  /** The truck's window or the restaurant's rooms, lit from 0 to 1. The shack's coals and panes are driven on their own. */
  private glow: ((k: number) => void) | null = null;
  /** Where the evening's walk ends, and where smoke or steam rises. */
  private stop = new THREE.Vector3(GRILL.x - 1.35, DY, GRILL.z + 0.35);
  private rise = new THREE.Vector3(GRILL.x, DY + 1.5, GRILL.z);
  private fireLight = new THREE.PointLight(0xff7a30, 0, 8, 1.7);
  private fireGlow = halo(0xff7a30, 2.4, 0);
  private sky = stars();
  private lights: { l: Lantern; at: number }[] = [];
  private pane: { m: THREE.MeshBasicMaterial; c: THREE.Color }[] = [];
  private houseLamp: THREE.PointLight | null = null;
  private wake = 0;
  private festival: Festival3D | null = null;
  /** The camera's drift: where it looks along the pier at the start and the end, and how close it gets. */
  private lean = { from: -0.4, to: 2.8, scale: 27.5 };

  constructor() { super('sunset'); }

  mount(s: ShoreState): void {
    this.mode = s.mode;
    const night = s.mode === 'night';
    this.shot = night
      ? { at: new THREE.Vector3(HOUSE - 0.5, DY, 0.8), px: [240, 216], scale: 23, pitch: 0.14, sway: 0.05 }
      : { at: new THREE.Vector3(1.4, 0.6, 0), px: [240, 196], scale: 25, pitch: 0.17, sway: 0.03 };
    this.grade.focus = night ? 0.42 : 0.4; this.grade.blur = 0.5;
    this.rig = lightRig(this.scene, 'sunset', { area: 15, at: new THREE.Vector3(4, 0, 0) });
    if (night) setRim(this.scene, 0xa8c0ff, 0.4, [-0.6, 0.8]);
    const posts: [number, number, number][] = [];
    const end = s.mode === 'evening' && s.location === 'sushi' ? 27 : 17;
    for (let x = 0.2; x < end; x += 4.4) for (const z of [2.7, -6.4]) { posts.push([x, z, 0.24]); this.scene.add(piling(x, z, DY + (z > 0 ? 0.55 : 0.1))); }
    this.water = this.add(rigWater('sunset', { w: 300, d: 230, z: -70, posts }));
    this.bed(); this.peaks({ hallasan: [-22, -88], seongsan: [25, -62], tint: 0x8a6480, near: 0x6c4a66 });
    if (s.mode === 'night' && s.festival) this.afterglow(s.festival);
    this.dusk = new Dusk(this.rig, this.water, this.grade, this.scene.fog as THREE.Fog);
    this.scene.add(this.sky);

    this.scene.add(deck(-0.1, end, -6.6, 2.6, DY, 6));
    const at = s.mode === 'night' ? 'grill' : s.location;
    if (s.mode === 'evening' && at === 'truck') this.park(s.truck); else if (s.mode === 'evening' && at === 'sushi') this.restaurant(s.truck); else this.build(night);

    if (at !== 'sushi') this.stringLanterns(night);
    if (s.lanterns) {
      // In two runs, with a gap in front of the fisher and the cat.
      for (const [a, b, n] of [[0.1, HOUSE - 2.5, 5], [HOUSE + 2.3, end - 0.2, 5]]) {
        for (const x of [a, b]) this.pole(x, 2.45, 2.5, DY);
        this.paper([a, DY + 2.5, 2.45], [b, DY + 2.5, 2.45], n, 0.5, 0.75);
      }
    }

    this.smoke = this.add(new Smoke(16));
    this.crate(HOUSE + 3.6, DY, 0.9, 0.9, 0.3); this.float(1.0, DY, -1.2, 0xf39a2b); this.float(1.5, DY, -1.5, 0xe0402a); this.ropeCoil(1.1, DY, 1.6);
    this.ember(night ? 40 : 60, { x: [-6, 14], y: [0.5, 8], z: [-6, 4] }, [0xffa040, 0xffd27a, 0xff7a3a], 0.05, 0.07);

    this.boat = new Boat(s.boat); this.add(this.boat);
    this.me = this.fisher(s.avatar, 0, DY, 0, night ? 1.25 : 1.1);
    this.meShade = this.add(contactShadow(1.4, 0.65, 0, DY + 0.02, 0, 0.5));
    this.tom = this.cat(s.cat, 0, DY, 0, night ? 1.2 : 1);
    if (night) {
      // Sat on an upturned crate by the cooling grill, cat at his feet.
      this.crate(HOUSE - 1.45, DY, 0.75, 0.9, 0.12);
      this.me.pose = 'sit'; this.me.position.set(HOUSE - 1.45, DY + 0.62, 1.12); this.meShade.position.set(HOUSE - 1.45, DY + 0.02, 1.3);
      this.tom.position.set(HOUSE - 0.05, DY, 1.55); this.scene.add(contactShadow(1.7, 0.6, HOUSE - 0.05, DY + 0.02, 1.58, 0.5));
      this.boat.position.set(-1 - (this.boat.art.w * U) / 2, 0, 0.6);
      this.dusk.set(1); this.sky.material.opacity = 1; this.grade.bloom = 0.36;
      // The moon, placed for this framing: clear of the cards, over the ridge of the roof.
      const disc = new THREE.Mesh(new THREE.CircleGeometry(2.5, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf0ecdc).multiplyScalar(1.5), fog: false })), glow = halo(0x9ab0ff, 22, 0.42);
      disc.position.set(12, 29, -90); glow.position.set(12, 29, -89); glow.material.fog = false; this.scene.add(disc, glow);
    } else {
      this.tom.position.set(9.3, DY, 0.6); this.scene.add(contactShadow(1.4, 0.5, 9.3, DY + 0.02, 0.62, 0.45));
      this.scene.add(contactShadow(1, 0.4, 0, -9, 0, 0));
    }
  }

  /** The Beach Grill: the shack, and the kettle grill in front of it. */
  private build(night: boolean): void {
    const house = shack(); house.position.set(HOUSE + 0.4, DY, -3.9); this.scene.add(house);
    house.traverse((o) => {
      if (o instanceof THREE.PointLight) this.houseLamp = o;
      if (o instanceof THREE.Mesh && o.geometry instanceof THREE.PlaneGeometry && o.material instanceof THREE.MeshBasicMaterial) this.pane.push({ m: o.material, c: o.material.color.clone() });
    });
    const fire = (this.fire = kettle(!night)); fire.g.position.copy(night ? GRILL.clone().add(new THREE.Vector3(0.25, 0, 0.2)) : GRILL); this.scene.add(fire.g);
    this.fireLight.position.copy(fire.g.position).add(new THREE.Vector3(0, 1.9, 0.5)); this.fireGlow.position.copy(fire.g.position).add(new THREE.Vector3(0, 1.45, 0.2));
    this.scene.add(this.fireLight, this.fireGlow, contactShadow(1.7, 0.9, fire.g.position.x, DY + 0.02, fire.g.position.z, 0.5));
  }

  /** After a festival: its strings still lit over the shack, a stall shut for the night, and one couple on the way home. */
  private afterglow(dress: FestivalDress): void {
    const f = this.festival = new Festival3D(dress, { tint: 0xa898c8, power: 0.9, seed: 5 }), p = (x: number, z: number, y = DY) => new THREE.Vector3(x, y, z);
    const back = [f.mast(p(HOUSE - 5.4, -1.2), 7.6), f.mast(p(HOUSE + 4.6, -1.2), 7.6)], front = [f.mast(p(HOUSE - 5.2, 2.2), 4.4), f.mast(p(HOUSE + 4.4, 2.2), 6.6)];
    f.string(back[0], back[1], { count: 9, sag: 0.9, scale: 0.8 }).string(front[1], back[0], { count: 9, sag: 0.5, scale: 0.8 });
    f.planter(p(HOUSE + 2.2, 0.4), 0.9).planter(p(HOUSE - 2.9, 0.5), 0.9).boards(p(HOUSE - 3.4, -0.9), 0.85, 2).stall(p(HOUSE - 5.4, -0.2), 0.9, { keeper: false }).heart(p(HOUSE + 5, 0), 0.8);
    f.petalsIn(p(HOUSE, 0, 5), new THREE.Vector3(13, 9, 5), 34);
    this.scene.add(f.finish());
  }

  private park(look: TruckLook | null): void {
    const t = foodTruck3D(look); this.glow = t.glow; t.g.position.set(HOUSE + 0.6, DY, -2.6); this.scene.add(t.g);
    this.stop.copy(t.g.position).add(t.step); this.rise.copy(t.g.position).add(t.vent);
    this.scene.add(contactShadow(12, 4.6, HOUSE + 1.6, DY + 0.02, -2.4, 0.5));
  }

  /** Lanterns along the front of the pier, sagging from mast to mast. The restaurant hangs its own under the eaves. */
  private stringLanterns(night: boolean): void {
    const post = darkWood([0.2, 1]), mast = (x: number, z: number, h: number) => { this.scene.add(box(0.18, h, 0.18, post, x, DY + h / 2, z)); return new THREE.Vector3(x, DY + h, z); };
    const a = mast(0.35, 1.9, night ? 5.6 : 4.3), b = mast(HOUSE + 5.2, 1.9, night ? 5.6 : 4.3), w = wire(a, b, night ? 0.5 : 1.05); this.scene.add(w.mesh);
    for (let i = 0; i < 9; i++) { const p = w.at((i + 0.5) / 9), l = this.lamp(p.x, p.y, p.z, i === 2 || i === 6 ? (night ? 8 : 9) : 0, 12); this.lights.push({ l, at: 1.9 + i * 0.055 + (i === 4 ? 0.12 : 0) }); }
  }

  private restaurant(look: TruckLook | null): void {
    const h = sushiHouse3D(), at = h.g.position; this.glow = h.glow; at.set(HOUSE + 0.9, DY, -3.1); this.scene.add(h.g);
    this.stop.copy(at).add(h.step); this.rise.copy(at).add(h.vent);
    this.lampPost(0.45, DY, 1.7, 3.1, 7);
    this.lights.push({ l: this.lamps[this.lamps.length - 1], at: 1.82 });
    h.lanterns.forEach((p, i) => this.lights.push({ l: this.lamp(at.x + p.x, at.y + p.y, at.z + p.z, i % 3 ? 0 : 6), at: 1.9 + i * 0.1 }));
    this.scene.add(contactShadow(9.6, 5.4, at.x, DY + 0.02, at.z + 0.2, 0.5));
    // Parked beside it for good: the truck, and the grill it all began with.
    const truck = foodTruck3D(look), t = truck.g.position; t.set(HOUSE + 10.9, DY, -3.4); this.scene.add(truck.g);
    const grill = campingGrill3D(); grill.position.set(HOUSE + 5.7, DY, -0.9); this.scene.add(grill);
    this.scene.add(contactShadow(12, 4.6, t.x + 1, DY + 0.02, t.z + 0.2, 0.5), contactShadow(1.6, 0.9, grill.position.x, DY + 0.02, grill.position.z, 0.5));
    truck.glow(0);
    this.lean = { from: -0.4, to: 11.6, scale: 20 };
  }

  protected tick(dt: number, t: number, v: PhaserView): void {
    if (this.mode === 'night') {
      this.festival?.tick(t, v.reducedMotion);
      this.boat.position.y = Math.sin(t * 1.3) * 0.06; this.boat.rotation.z = Math.sin(t) * 0.02;
      this.tom.show({ pose: 'nap', t });
      // Coals dying down: a slow breath of light.
      const k = 0.55 + Math.sin(t * 1.1) * 0.12 + Math.sin(t * 7.3) * 0.04;
      const fire = this.fire!;
      fire.coals.color.set(0xff6a24).multiplyScalar(1.4 * k); this.fireLight.intensity = 7 * k; this.fireGlow.material.opacity = 0.32 * k;
      if (!v.reducedMotion && Math.random() < dt * 1.6) this.smoke!.puff(fire.g.position.x, DY + 1.9, fire.g.position.z, 0.2, 0.42);
      return;
    }
    this.evening(dt, this.clock, v);
  }

  /** Same beats and times as the 2D vignette: run in (1.0 s), hop out (1.28), walk up (1.85), lights on (1.9). */
  private evening(dt: number, t: number, v: PhaserView): void {
    const k = -(Math.cos(Math.PI * clamp01(t / 2.4)) - 1) / 2;
    this.dusk.set(k * 0.92); this.grade.bloom = lerp(0.4, 0.26, k); this.sky.material.opacity = Math.max(0, k * 1.4 - 0.4);
    const stop = -0.35 - (this.boat.art.w * U) / 2, b = this.boat, x0 = -13, p = ease(seg(t, 0, 1));
    const vx = (3 * Math.pow(1 - seg(t, 0, 1), 2)) * (stop - x0);
    b.position.set(lerp(x0, stop, p), Math.sin(t * 2.1) * 0.05, 0.6); b.rotation.set(Math.sin(t * 1.8) * 0.03, 0, Math.min(0.09, vx * 0.006) + Math.sin(t * 1.6) * 0.015);
    this.wake += dt * vx * 5;
    while (this.wake > 1) { this.wake--; const side = Math.random() < 0.5 ? -1 : 1; this.bits.emit(b.position.x - (b.art.w * U) / 2 + Math.random() * 0.6, 0.06, 0.6 + side * 0.4, -1, 0.7 + Math.random(), side * (0.8 + Math.random()), { g: 4, life: 0.7, size: 1.2 + Math.random(), color: 0xffe4cc, power: 1 }); }
    b.updateMatrixWorld();
    const seat = b.localToWorld(b.seat), land = { x: 0.9, z: 0.6 }, me = this.me;
    if (t < 1) { me.pose = 'sit'; me.position.copy(seat); }
    else if (t < 1.28) { const h = seg(t, 1, 1.28); me.pose = 'idle'; me.position.set(lerp(seat.x, land.x, h), lerp(seat.y, DY, h) + Math.sin(h * Math.PI) * 0.8, lerp(seat.z, land.z, h)); }
    else { const w = seg(t, 1.28, 1.85); me.pose = w < 1 ? 'walk' : 'idle'; me.position.set(lerp(land.x, this.stop.x, w), DY, lerp(land.z, this.stop.z, w)); }
    this.meShade.position.set(me.position.x, DY + 0.02, me.position.z); (this.meShade.material as THREE.MeshBasicMaterial).opacity = t < 1 ? 0 : 0.5;
    this.tom.show({ pose: 'sit', t, happy: t > 1.6 });
    // Lights catch from left to right; the fifth stutters.
    for (const { l, at } of this.lights) l.dim(t >= at && !(at > 2.1 && at < 2.3 && t > at + 0.02 && t < at + 0.06) ? 1 : 0);
    const warm = 0.25 + 0.75 * seg(t, 1.85, 2.1), heat = seg(t, 1.9, 2.4), f = 0.88 + Math.sin(t * 23) * 0.08 + Math.sin(t * 37) * 0.05;
    for (const q of this.pane) q.m.color.copy(q.c).multiplyScalar(warm);
    if (this.houseLamp) this.houseLamp.intensity = 9 * warm;
    this.glow?.(heat * f);
    if (this.fire) { this.fire.coals.color.set(0xff6a24).multiplyScalar(0.12 + 2 * heat * f); this.fireLight.intensity = 8 * heat * f; this.fireGlow.material.opacity = 0.55 * heat * f; }
    if (heat > 0 && Math.random() < dt * 14) this.smoke!.puff(this.rise.x, this.rise.y, this.rise.z, 0.34, 0.5);
    // The camera leans in toward tonight's location.
    if (!v.reducedMotion) { const c = -(Math.cos(Math.PI * seg(t, 0.2, 2.5)) - 1) / 2; this.shot.at.x = lerp(this.lean.from, this.lean.to, c); this.shot.scale = lerp(24, this.lean.scale, c); }
  }
}
