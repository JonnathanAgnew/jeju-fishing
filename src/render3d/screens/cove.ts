// The cove in 3D. The painted cliffs, palms and house from coveArt.ts stand as cutouts at their real distances on a
// reflecting lagoon, each placed so it lands on the same pixel as in 2D: the photo has to match the view here too.
// You, the cat, the hammock and the fishing line stay Phaser sprites in front.
import * as THREE from 'three';
import { COVE } from '../../config/endingData';
import type { BoatLook } from '../../ui/boatArt';
import { paintFar, paintHouse, paintNear, paintPalms, shoreline, SUN } from '../../ui/ending/coveArt';
import { photoPicture } from '../../ui/ending/keepsakes';
import { D, type Piece } from '../../ui/ending/paint';
import { makeCanvas, rng, speckle } from '../art/sprites';
import type { PhaserView } from '../backdrop';
import { Billboard, contactShadow, deck, ground, halo, lightRig, piling, RIGS, type RigPreset, rigWater, U } from '../kit3d';
import { Boat, Dusk, FOCAL, ScreenSet } from './base';
import { FIRST_LIGHT } from './crossing';

/** The same morning over shallow green water. */
const LAGOON: RigPreset = {
  ...FIRST_LIGHT,
  water: { deep: 0x147e7c, shallow: 0x3cbfa8, sunColor: 0xffdc9c, sky: 0xa6dcc0, alpha: 0.96 },
  grade: { ...FIRST_LIGHT.grade, bloom: 0.1, sat: 1.2 },
};

export interface CoveState { boat: BoatLook }

/** The jetty's height over the water, which the camera is pinned to. */
const DECK = 0.62, SCALE = 20, ORIGIN: [number, number] = [240, COVE.jetty.deck];
/** Puts the horizon where the painting has it. */
const PITCH = Math.atan((ORIGIN[1] - COVE.horizon) / FOCAL);
const EYE = new THREE.Vector3(0, DECK + Math.sin(PITCH) * (FOCAL / SCALE), Math.cos(PITCH) * (FOCAL / SCALE));

/** The world point behind a screen pixel, on the plane where `axis` is `value`, and how far down the lens it is. */
function behind(px: number, py: number, axis: 'y' | 'z', value: number): { p: THREE.Vector3; depth: number } {
  const u = (px - ORIGIN[0]) / FOCAL, w = (ORIGIN[1] - py) / FOCAL;
  const ray = new THREE.Vector3(u, -Math.sin(PITCH) + w * Math.cos(PITCH), -Math.cos(PITCH) - w * Math.sin(PITCH));
  const depth = (value - EYE[axis]) / ray[axis];
  return { p: ray.multiplyScalar(depth).add(EYE), depth };
}

export class CoveSet extends ScreenSet<CoveState> {
  private boat!: Boat;
  private glow = halo(0xffb45a, 4.2, 0.34);
  protected override follows = true;

  constructor() { super('morning'); }

  /** Stand a cutout on the plane `axis` = `value`, at the size that puts it exactly over its painted self. */
  private cut(p: Piece, axis: 'y' | 'z', value: number, self: number): Billboard {
    const w = p.canvas.width / D, at = behind(p.x + w / 2, p.foot, axis, value);
    const b = new Billboard(p.canvas, at.p.x, at.p.y, at.p.z, self, at.depth / (FOCAL * D * U));
    b.material.fog = false;
    this.scene.add(b);
    return b;
  }

  mount(s: CoveState): void {
    this.shot = { at: new THREE.Vector3(0, DECK, 0), px: ORIGIN, scale: SCALE, pitch: PITCH, sway: 0.028, nod: 0.012 };
    this.grade.focus = 0.4; this.grade.blur = 0.25;
    this.rig = lightRig(this.scene, 'morning', { area: 13 });
    const posts: [number, number, number][] = [];
    const jetty = [behind(COVE.jetty.x0, ORIGIN[1], 'z', 0).p.x, behind(COVE.jetty.x1, ORIGIN[1], 'z', 0).p.x];
    for (let x = jetty[0] + 0.4; x < jetty[1]; x += 1.7) for (const z of [-0.6, 0.6]) posts.push([x, z, 0.16]);
    this.water = this.add(rigWater('morning', { w: 360, d: 330, z: -130, posts, mirror: 0.32, alpha: 0.96 }));
    new Dusk(this.rig, this.water, this.grade, this.scene.fog as THREE.Fog, RIGS.morning, LAGOON).set(1);
    this.bed(1.6);
    const sun = behind(SUN.x, SUN.y, 'z', -160).p.sub(EYE).normalize();
    for (const m of [this.rig.sky!.material, this.water.material]) ((m as THREE.ShaderMaterial).uniforms.uSun.value as THREE.Vector3).copy(sun);
    (this.rig.sky!.material as THREE.ShaderMaterial).uniforms.uSize.value = 0.0005;
    (this.rig.sky!.material as THREE.ShaderMaterial).uniforms.uGlow.value = 0.16;
    this.rig.sky!.position.copy(EYE);

    // Distance keeps the far ones flat and hazy; only what is close takes the light.
    const unlit = (b: Billboard, tone: number) => { b.castShadow = false; b.material.color.setScalar(tone); };
    for (const p of paintFar()) unlit(this.cut({ ...p, foot: COVE.horizon + 3 }, 'z', -120, 0.84), 0.04);
    for (const p of paintNear()) unlit(this.cut(p, 'y', 0, 0.7), 0.16);

    this.scene.add(ground(40, 13, 4, 2.4, (x, z) => {
      const on = new THREE.Vector3(x, 0.3, z).sub(EYE), depth = -on.z * Math.cos(PITCH) - on.y * Math.sin(PITCH);
      const px = ORIGIN[0] + (FOCAL * on.x) / depth, py = ORIGIN[1] - (FOCAL * (on.y * Math.cos(PITCH) - on.z * Math.sin(PITCH))) / depth;
      return THREE.MathUtils.clamp((py - shoreline(px)) * 0.045, -0.7, 0.34 + Math.sin(x * 0.7) * 0.04);
    }, speckle(['#e2be8c', '#efd3a2', '#d6b07e', '#f9e6bf', '#c9a274'], 64, 4, 0.3), 3));
    this.grass();
    this.scene.add(deck(jetty[0], jetty[1], -0.75, 0.75, DECK, 4));
    for (const [x, z] of posts) { const p = piling(x, z, DECK - 0.1, -1.4); p.scale.set(0.7, 1, 0.7); p.position.x = x * 0.3; p.position.z = z * 0.3; this.scene.add(p); }

    for (const p of paintPalms()) { this.cut(p, 'z', -0.7, 0.5); const at = behind(p.x + p.canvas.width / D / 2, p.foot, 'z', -0.7).p; this.scene.add(contactShadow(1.6, 0.6, at.x, 0.4, -0.6, 0.35)); }
    this.cut(paintHouse(photoPicture()), 'z', -0.5, 0.6);
    const { x, floor, door } = COVE.house, lamp = behind(door + 28, 184, 'z', 0.1).p, pane = behind(x + 24, 191, 'z', 0.4).p;
    const lantern = new THREE.PointLight(0xffa850, 5, 6, 1.7), bulb = halo(0xffb45a, 1.1, 0.5);
    lantern.position.copy(lamp).setZ(0.9); bulb.position.copy(lamp); this.scene.add(lantern, bulb);
    this.glow.position.copy(pane); this.scene.add(this.glow);
    this.scene.add(contactShadow(6.4, 1.6, behind(x + 53, floor + 14, 'z', 0).p.x, 0.36, 0.1, 0.4));

    const boat = behind(COVE.boat.x, COVE.boat.y, 'y', 0);
    this.boat = this.add(new Boat(s.boat));
    this.boat.position.copy(boat.p); this.boat.scale.setScalar(boat.depth / (FOCAL * U));
    this.ember(26, { x: [-10, 10], y: [0.6, 6], z: [-9, 3] }, [0xffe6b0, 0xfff4d0], 0.012, 0.04);
  }

  /** Beach grass under the house and along the front of the picture, where the painting has it. */
  private grass(): void {
    const r = rng(8), tufts = [0, 1, 2].map((n) => makeCanvas(18, 14, (ctx) => {
      for (let i = 0; i < 15; i++) {
        const x = 2 + Math.floor(r() * 14), h = 4 + Math.floor(r() * 9), lean = r() < 0.5 ? -1 : 1;
        ctx.fillStyle = ['#2c5038', '#46703f', '#6f9448', '#a5b25a'][(i + n) % 4];
        for (let k = 0; k < h; k++) ctx.fillRect(x + (k > h * 0.6 ? lean : 0), 13 - k, 1, 1);
      }
    }));
    for (let i = 0; i < 120; i++) {
      const front = i % 3 > 0, px = front ? 126 + r() * 360 : 338 + r() * 150, z = front ? 5.2 + r() * 1.6 : 0.5 + r() * 2.6;
      this.stand(tufts[i % 3], behind(px, ORIGIN[1], 'z', z).p.x, 0.3, z, 0.7 + r() * 0.45, 0.4).castShadow = false;
    }
  }

  protected tick(_dt: number, t: number, v: PhaserView): void {
    const k = v.reducedMotion ? 0.3 : 1;
    this.boat.position.y = Math.sin(t * 1.3) * 0.045 * k;
    this.boat.rotation.set(Math.sin(t * 0.9) * 0.02 * k, 0, Math.sin(t * 1.1) * 0.014 * k);
    this.glow.material.opacity = 0.32 + Math.sin(t * 7) * 0.02 * k;
  }
}
