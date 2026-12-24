// The night crossing in 3D: your own boat on a reflecting sea, with Jeju going down behind it at dusk, stars over the
// middle of the night and cliffs rising ahead at dawn. It reads the scene's clock, like the morning vignette.
import * as THREE from 'three';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { AvatarSettings } from '../../state/GameState';
import { voyageAt } from '../../systems/Voyage';
import type { BoatLook } from '../../ui/boatArt';
import { paintFar, paintNear } from '../../ui/ending/coveArt';
import type { PhaserView } from '../backdrop';
import { Billboard, halo, lightRig, RIGS, type RigPreset, rigWater, U } from '../kit3d';
import { Boat, type Cat, Dusk, type Fisher, ScreenSet, stars } from './base';

export interface CrossingState { boat: BoatLook; avatar: AvatarSettings; cat: CatCosmetics }

/** First light over warm green water. Shared with the cove, so the morning you sail into is the one you walk ashore in. */
export const FIRST_LIGHT: RigPreset = {
  ...RIGS.morning,
  sky: [0xffdc9c, 0xf6bf9c, 0xd4a8c0, 0x9a94c8, 0x6a7cba, 0x4a60a2], sunColor: 0xffe2a0,
  hemi: [0xf0d8e0, 0x6a8a80, 1.5], key: { color: 0xffd09a, power: 2.9, from: [6, 9, -14] }, fill: { color: 0xd8dcf4, power: 1.3, from: [-6, 8, 18] },
  fog: [0xf0c8ae, 70, 260],
  water: { deep: 0x1c7a78, shallow: 0x4cc0aa, sunColor: 0xffdc9c, sky: 0xf6cfae, alpha: 0.9 },
  grade: { ...RIGS.morning.grade, bloom: 0.3, exposure: 0.96, tint: 0xfff4e8 },
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);

export class CrossingSet extends ScreenSet<CrossingState> {
  /** The scene's own clock, in seconds. */
  clock = 0;
  private boat!: Boat;
  private me!: Fisher;
  private pal!: Cat;
  private sky = stars(420, 9);
  private toNight!: Dusk;
  private toDawn!: Dusk;
  private home = new THREE.Group();
  private cliffs = new THREE.Group();
  private cabin = halo(0xffa84a, 3.2, 0);
  private lampLight = new THREE.PointLight(0xffa050, 0, 9, 1.6);
  private wake = 0;
  private sunDir = new THREE.Vector3();

  constructor() { super('sunset'); }

  mount(s: CrossingState): void {
    this.shot = { at: new THREE.Vector3(0, 1.1, 0), px: [240, 176], scale: 34, pitch: 0.1, yaw: 0.3, sway: 0.02, nod: 0.01 };
    this.grade.focus = 0.36; this.grade.blur = 0.6;
    this.rig = lightRig(this.scene, 'sunset', { area: 7 });
    this.water = this.add(rigWater('sunset', { w: 340, d: 340 }));
    this.bed();
    const fog = this.scene.fog as THREE.Fog;
    this.toNight = new Dusk(this.rig, this.water, this.grade, fog);
    this.toDawn = new Dusk(this.rig, this.water, this.grade, fog, RIGS.night, FIRST_LIGHT);
    this.add(this.sky);

    const before = new Set(this.scene.children);
    this.peaks({ hallasan: [-34, -96], seongsan: [2, -80, 1.1], tint: 0x8a6480, near: 0x74506e });
    for (const o of this.scene.children.filter((c) => !before.has(c))) this.home.add(o);
    this.add(this.home);

    this.boat = this.add(new Boat(s.boat));
    const seat = this.boat.seat;
    this.me = this.fisher(s.avatar, seat.x, seat.y, seat.z, 1);
    this.pal = this.cat(s.cat, seat.x - 1.35, seat.y, seat.z, 0.9);
    this.boat.add(this.me, this.pal, this.cabin, this.lampLight);
    this.cabin.position.set(-1.2, 1.3, 0.7); this.lampLight.position.set(-1.0, 1.5, 1.6);

    // The far shore stands off the bow, painted by the same hand as the cove.
    const far = paintFar(), near = paintNear();
    for (const [c, x, z, k] of [[far[0], 44, -96, 1.7], [far[3], 70, -84, 1.9], [far[4], 92, -70, 1.8], [near[2], 62, -62, 0.95], [near[0], 86, -46, 1.05], [near[3], 104, -58, 0.8]] as const) {
      const b = new Billboard(c.canvas, x, -0.4, z, 0.62, k * 2.4);
      b.castShadow = false; b.material.fog = true; this.faces.push(b); this.cliffs.add(b);
    }
    this.add(this.cliffs);
    this.gull(-0.4, -40, 0, 0.8);
  }

  protected tick(dt: number, t: number, v: PhaserView): void {
    const m = voyageAt(this.clock), k = ease(m.k), b = this.boat, calm = v.reducedMotion ? 0.4 : 1;
    if (m.dawn > 0) this.toDawn.set(m.dawn); else this.toNight.set(m.night);
    // The sun goes down astern and comes up ahead.
    const morning = m.dawn > 0.12;
    if (morning) this.sunDir.set(62, lerp(-2, 7, m.dawn), -58); else this.sunDir.set(-52, lerp(5, -14, Math.min(1, m.night * 1.5)), -60);
    this.sunDir.normalize();
    for (const mat of [this.rig.sky!.material, this.water!.material]) ((mat as THREE.ShaderMaterial).uniforms.uSun.value as THREE.Vector3).copy(this.sunDir);
    const dark = m.night * (1 - m.dawn);
    this.sky.material.opacity = Math.max(0, (dark - 0.35) / 0.65);
    this.cabin.material.opacity = 0.5 * dark; this.lampLight.intensity = 9 * dark;

    this.home.visible = m.shot === 'leaving'; this.home.position.set(-m.k * 10, -m.k * 1.6, -m.k * 34);
    this.cliffs.visible = m.shot === 'dawn'; this.cliffs.position.set(-m.k * 9, (1 - k) * -7, m.k * 8);

    const s = this.shot;
    if (m.shot === 'leaving') { s.scale = lerp(38, 31, k); s.pitch = lerp(0.13, 0.09, k); s.yaw = lerp(0.42, 0.2, k); s.px = [lerp(214, 250, k), 178]; }
    else if (m.shot === 'dawn') { s.scale = lerp(36, 24, k); s.pitch = lerp(0.1, 0.16, k); s.yaw = lerp(-0.5, -0.82, k); s.px = [lerp(200, 178, k), 186]; }
    else { s.scale = lerp(33, 37, k); s.pitch = 0.06; s.yaw = lerp(0.16, -0.12, k); s.px = [246, 198]; }

    b.position.y = Math.sin(t * 1.1) * 0.07 * calm;
    b.rotation.set(Math.sin(t * 0.8) * 0.03 * calm, 0, Math.sin(t * 0.95 + 1) * 0.022 * calm);
    this.me.pose = 'sit';
    this.pal.show({ pose: 'sit', t, blink: t % 4.7 < 0.16 });

    this.wake += dt * 26;
    while (this.wake > 1) {
      this.wake--;
      const side = Math.random() < 0.5 ? -1 : 1, bow = Math.random() < 0.3, half = (b.art.w * U) / 2;
      this.bits.emit(bow ? half - 0.4 : -half + Math.random() * 0.8, 0.05, side * (bow ? 0.3 : 0.5), -2.6, 0.5 + Math.random() * 0.6, side * (0.5 + Math.random() * 0.7), { g: 3, life: 0.9, size: 0.7 + Math.random() * 0.7, color: dark > 0.5 ? 0x8a9ad8 : 0xffeedc, power: 1 });
    }
  }
}
