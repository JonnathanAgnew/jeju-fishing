// Shared base for the sets behind the menu screens: camera, props that sway, people and cats, all in one place.
// The camera is pinned to a subject: that 3D point stays on the same screen pixel (so Phaser's hit zones,
// hearts and captions line up with it) while parallax orbits the eye around it.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { AvatarSettings } from '../../state/GameState';
import { SPRITE_DENSITY } from '../../ui/hires';
import { BODY_FRAME, type FramePose, personOf } from '../../ui/people/person';
import { personCanvas } from '../../ui/people/sprites';
import type { BoatLook } from '../../ui/boatArt';
import { hullColorOf } from '../../ui/boatArt';
import type { CatPoseState } from '../../ui/shop/harborArt';
import { hallasan, seongsan } from '../art/backdrops';
import { playerBoat, playerCat } from '../art/gameArt';
import { type BoatArt, type Canvas, fromRows, makeCanvas, rng } from '../art/sprites';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { Billboard, Bits, boatHull, box, contactShadow, darkWood, Embers, flat, type Grade, Lantern, type LightRig, lit, PaperString, RIGS, type RigName, Smoke, tex, U, waterTime, wood } from '../kit3d';
import { disposeTree } from '../RenderCore';

const FOV = 36;
export const FOCAL = 135 / Math.tan((FOV * Math.PI) / 360); // Phaser px per unit at distance 1

/** Where the subject stands on screen (Phaser px), how big it is (Phaser px per world unit) and the viewing angle. */
export interface Shot { at: THREE.Vector3; px: [number, number]; scale: number; pitch: number; yaw?: number; sway?: number; nod?: number }

export abstract class ScreenSet<S> implements Backdrop3D<S> {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.Camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.3, 420);
  readonly grade: Grade;
  protected t = 0;
  protected shot!: Shot;
  protected rig!: LightRig;
  protected water: Reflector | null = null;
  protected lamps: Lantern[] = [];
  private papers: PaperString[] = [];
  protected embers: Embers | null = null;
  protected smoke: Smoke | null = null;
  protected bits = new Bits(90);
  protected faces: THREE.Object3D[] = [];
  protected people: Fisher[] = [];
  /** Zoom and pan the lens with Phaser's main camera, so a close-up in the scene is one here too. */
  protected follows = false;
  protected gulls: { b: Billboard; phase: number }[] = [];
  private from = new THREE.Vector3();
  private sph = new THREE.Spherical();

  constructor(rig: RigName) { this.grade = { ...RIGS[rig].grade }; this.scene.add(this.bits); }
  abstract mount(s: S): void;
  syncState(_s: S): void { /* most sets never change */ }

  update(dt: number, v: PhaserView): void {
    this.t += dt;
    const t = this.t;
    this.tick(dt, t, v);
    this.aim(v);
    const eye = this.camera.position, yaw = Math.atan2(eye.x - this.from.x, eye.z - this.from.z);
    for (const o of this.faces) o.rotation.y = yaw;
    for (const p of this.people) p.tick(t);
    this.lamps.forEach((l, i) => l.tick(v.reducedMotion ? 0 : t, i));
    for (const p of this.papers) p.tick(v.reducedMotion ? 0 : t);
    for (const g of this.gulls) g.b.scale.x = Math.sin(t * 0.31 + g.phase * 2) > 0.2 ? -1 : 1;
    this.smoke?.tick(dt, t); this.bits.tick(dt);
    if (this.water) waterTime(this.water, t);
  }
  /** Set-specific motion, before the camera is placed. */
  protected abstract tick(dt: number, t: number, v: PhaserView): void;

  private aim(v: PhaserView): void {
    const s = this.shot, cam = this.camera as THREE.PerspectiveCamera;
    if (!s) return;
    const drift = v.reducedMotion ? 0 : Math.sin(this.t * 0.16) * 0.012;
    this.sph.set(FOCAL / s.scale, Math.PI / 2 - s.pitch - v.look.y * (s.nod ?? 0.025), (s.yaw ?? 0) + v.look.x * (s.sway ?? 0.06) + drift);
    this.from.copy(s.at);
    cam.position.setFromSpherical(this.sph).add(this.from);
    cam.lookAt(this.from);
    const x = 240 - s.px[0], y = 135 - s.px[1];
    if (this.follows) cam.setViewOffset(480, 270, x + v.x, y + v.y, v.w, v.h);
    else cam.setViewOffset(480, 270, x, y, 480, 270);
    cam.updateMatrixWorld();
  }
  tickPoints(px: number): void { this.embers?.tick(this.t, px); }
  dispose(): void { for (const p of this.people) p.free(); }

  // ---------- pieces ----------
  protected add<T extends THREE.Object3D>(o: T): T { this.scene.add(o); return o; }
  protected stand(c: Canvas, x: number, y: number, z: number, scale = 1, self = 0.36): Billboard {
    const b = new Billboard(c, x, y, z, self, scale);
    this.faces.push(b); return this.add(b);
  }
  protected fisher(look: AvatarSettings, x: number, y: number, z: number, scale = 1, self = 0.42, close = false): Fisher {
    const f = new Fisher(look, scale, self, close); f.position.set(x, y, z);
    this.faces.push(f); this.people.push(f); return this.add(f);
  }
  protected cat(look: CatCosmetics, x: number, y: number, z: number, scale = 1, self?: number): Cat {
    const c = new Cat(look, scale, self); c.position.set(x, y, z);
    this.faces.push(c); return this.add(c);
  }
  protected lamp(x: number, y: number, z: number, power = 0, reach = 11): Lantern { const l = new Lantern(x, y, z, power, reach); this.lamps.push(l); return this.add(l); }
  /** Bought lanterns, between two points along the pier. */
  protected paper(a: [number, number, number], b: [number, number, number], count: number, sag: number, scale = 1): void {
    this.papers.push(this.add(new PaperString(new THREE.Vector3(...a), new THREE.Vector3(...b), count, sag, scale)));
  }
  protected gull(x: number, y: number, z: number, k = 1): void { this.gulls.push({ b: this.stand(fromRows(GULL, GULL_PAL), x, y, z, k, 0.4), phase: x }); }

  /** Distant Hallasan and Seongsan on the horizon. */
  protected peaks(o: { hallasan?: [x: number, z: number]; seongsan?: [x: number, z: number, k?: number]; tint: number; near: number }): void {
    const far = (f: (x: number) => number, w: number, d: number, x: number, z: number, color: number) => {
      const g = new THREE.PlaneGeometry(w, d, 64, 20).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const e = 1 - Math.pow(Math.abs(p.getZ(i)) / (d / 2), 2); p.setY(i, f(p.getX(i)) * Math.max(0, e) - 0.3 + Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7) * 0.25 * e); }
      g.computeVertexNormals();
      const m = this.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true, fog: false })));
      m.position.set(x, 0, z);
    };
    if (o.hallasan) far((x) => hallasan(x, 0, 38, 14), 76, 26, o.hallasan[0], o.hallasan[1], o.tint);
    if (o.seongsan) { const k = o.seongsan[2] ?? 1; far((x) => seongsan(x, 0, 9 * k, 5 * k), 19 * k, 12, o.seongsan[0], o.seongsan[1], o.near); }
  }
  protected bed(depth = 3): void {
    const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(120, 80), flat(0x1a3044, 1)));
    m.rotation.x = -Math.PI / 2; m.position.set(0, -depth, -12);
  }
  /** A pier post with a lantern on a short arm. */
  protected lampPost(x: number, y: number, z: number, h: number, power: number, arm = 0.7): void {
    const post = darkWood([0.2, 1]);
    this.scene.add(box(0.18, h, 0.18, post, x, y + h / 2, z), box(Math.abs(arm) + 0.3, 0.12, 0.12, post, x + arm / 2, y + h - 0.12, z));
    this.lamp(x + arm, y + h - 0.2, z, power);
  }
  /** A bare post for a string of lanterns. */
  protected pole(x: number, z: number, h: number, deckY = 1.15): void { this.scene.add(box(0.14, h, 0.14, darkWood([0.2, 1]), x, deckY + h / 2, z)); }
  protected ropeCoil(x: number, y: number, z: number, r = 0.34): void {
    const hemp = flat(0xd8b478);
    // Wide at every layer with an open middle: hanks of line, not a cone.
    for (const [k, i] of [[1, 0], [0.98, 1], [1.02, 2], [0.72, 0]]) { const o = this.add(new THREE.Mesh(new THREE.TorusGeometry(r * k, r * 0.13, 6, 18), hemp)); o.rotation.x = Math.PI / 2; o.position.set(x + (i === 1 ? r * 0.05 : 0), y + r * (0.13 + i * 0.22), z); o.castShadow = o.receiveShadow = true; }
  }
  protected float(x: number, y: number, z: number, color: number, r = 0.32): void {
    const b = this.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), flat(color))); b.position.set(x, y + r * 0.92, z); b.castShadow = b.receiveShadow = true;
  }
  protected crate(x: number, y: number, z: number, s = 0.9, turn = 0.1): void { const b = this.add(box(s, s * 0.86, s, wood([0.5, 0.25]), x, y + s * 0.43, z)); b.rotation.y = turn; }
  protected ember(n: number, area: ConstructorParameters<typeof Embers>[1], colors: number[], rise = 0.045, size = 0.07): void { this.embers = this.add(new Embers(n, area, colors, rise, size)); }
  protected splash(x: number, z: number, wide: number, n = 40, power = 1): void {
    for (let i = 0; i < n; i++) this.bits.emit(x + (Math.random() - 0.5) * wide, 0.1, z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 3 * power, (1.6 + Math.random() * 3) * power, (Math.random() - 0.5) * 2.4 * power, { g: 11, life: 0.8, size: 1 + Math.random(), color: i % 3 ? 0xffe6b0 : 0xa8f0f0, power: 1.3 });
  }
}

const GULL = ['..ww.....', '.wkww....', 'ooww.....', '..wwwwgg.', '..wwggggk', '...wwwww.', '....o.o..'];
const GULL_PAL = { w: 0xf4f0f4, k: 0x1a1a22, o: 0xf0a030, g: 0x8a90a8 };

// ---------- the player ----------
const POSE: Record<string, FramePose> = {
  idle0: { legs: 'stand', bob: 0, blink: false, look: 0, swing: 0 }, idle1: { legs: 'stand', bob: 1, blink: false, look: 0, swing: 0 }, blink: { legs: 'stand', bob: 0, blink: true, look: 0, swing: 0 },
  walk0: { legs: 'stepL', bob: 1, blink: false, look: 1, swing: 1 }, walk1: { legs: 'stand', bob: 0, blink: false, look: 1, swing: 0 }, walk2: { legs: 'stepR', bob: 1, blink: false, look: 1, swing: -1 },
  sit0: { legs: 'sit', bob: 0, blink: false, look: 0, swing: 0 }, sit1: { legs: 'sit', bob: 1, blink: false, look: 0, swing: 0 }, sitBlink: { legs: 'sit', bob: 0, blink: true, look: 0, swing: 0 },
};
/** The player's fisher: breathes, blinks, walks and sits, and can change clothes live. Seen `close`, twice as fine, and only standing. */
export class Fisher extends Billboard {
  pose: 'idle' | 'walk' | 'sit' = 'idle';
  private art: Record<string, Canvas>;
  private density: number;
  constructor(look: AvatarSettings, scale: number, self: number, close = false) {
    const density = close ? SPRITE_DENSITY * 2 : SPRITE_DENSITY, poses = Object.keys(POSE).filter((k) => !close || POSE[k].legs === 'stand' && !POSE[k].look);
    const art = Object.fromEntries(poses.map((k) => [k, makeCanvas(BODY_FRAME.w * density, BODY_FRAME.h * density)]));
    super(art.idle0, 0, 0, 0, self, scale / density);
    this.art = art; this.density = density;
    for (const k of poses) this.add2(k, art[k]);
    this.wear(look);
  }
  private each(fn: (k: string, t: THREE.Texture) => void): void { for (const k of Object.keys(this.art)) { this.frame(k); fn(k, this.material.map!); } }
  wear(look: AvatarSettings): void {
    const p = personOf(look);
    this.each((k, t) => { personCanvas(p, POSE[k], this.density, BODY_FRAME, this.art[k]); t.needsUpdate = true; });
  }
  tick(t: number): void {
    const up = Math.floor(t * 1.8) % 2, blink = t % 3.7 < 0.13;
    this.frame(this.pose === 'walk' ? ['walk0', 'walk1', 'walk2', 'walk1'][Math.floor(t * 7.7) % 4] : this.pose === 'sit' ? (blink ? 'sitBlink' : `sit${up}`) : blink ? 'blink' : `idle${up}`);
  }
  free(): void { this.each((_k, t) => t.dispose()); }
}

const CAT_UNITS = 2.5; // width of playerCat()'s canvas in the world, whatever its pixel density
/** The player's cat, repainted by the game's own cat painter whenever its pose changes. */
export class Cat extends Billboard {
  private key = '';
  private ctx: CanvasRenderingContext2D;
  constructor(private look: CatCosmetics, scale: number, self = 0.45) {
    // A canvas of our own: the painter's context comes back scaled.
    const first = playerCat(look), c = makeCanvas(first.width, first.height, (x) => x.drawImage(first, 0, 0));
    super(c, 0, 0, 0, self, (CAT_UNITS / (c.width * U)) * scale);
    this.ctx = c.getContext('2d')!;
  }
  show(st: Partial<CatPoseState>, look = this.look): void {
    // 12 poses a second is all the art has.
    const s = { ...st, t: Math.floor((st.t ?? 0) * 12) / 12 }, key = JSON.stringify([look, s]);
    if (key === this.key) return;
    this.key = key; this.look = look;
    const c = playerCat(look, s);
    this.ctx.clearRect(0, 0, c.width, c.height); this.ctx.drawImage(c, 0, 0);
    this.material.map!.needsUpdate = true;
  }
}

// ---------- the player's boat ----------
/** The boat as a solid hull with an optional passenger. Rides at the group's origin, waterline at y = 0. */
export class Boat extends THREE.Group {
  art!: BoatArt;
  private hull: THREE.Object3D | null = null;
  private key = '';
  constructor(look: BoatLook) { super(); this.paint(look); }
  /** Rebuild for a new paint, decal or boat. False when nothing changed. */
  paint(look: BoatLook): boolean {
    const key = JSON.stringify(look);
    if (key === this.key) return false;
    this.key = key;
    if (this.hull) { this.remove(this.hull); disposeTree(this.hull); }
    this.art = playerBoat(look); this.hull = boatHull(this.art); this.add(this.hull);
    return true;
  }
  /** The seat, in the boat's own space. */
  get seat(): THREE.Vector3 { return new THREE.Vector3(this.art.seat.x * U, -this.art.seat.y * U, 0.42); }
}
export const hullPaint = (look: BoatLook): number => hullColorOf(look);

// ---------- night ----------
/** Slide a sunset rig toward night by k (0..1): sky, lamps, fog, sea and grade together. */
export class Dusk {
  private c = new THREE.Color(); private d = new THREE.Color();
  constructor(private rig: LightRig, private water: Reflector | null, private grade: Grade, private fog: THREE.Fog | null, private a = RIGS.sunset, private b = RIGS.night) {}
  private mix(out: THREE.Color, a: number, b: number, k: number): void { out.copy(this.c.set(a)).lerp(this.d.set(b), k); }
  set(k: number): void {
    const { a, b, rig } = this, num = (x: number, y: number) => x + (y - x) * k;
    if (rig.sky) {
      const u = (rig.sky.material as THREE.ShaderMaterial).uniforms;
      (u.uC.value as THREE.Color[]).forEach((c, i) => this.mix(c, a.sky[i], b.sky[i], k));
      (u.uSunC.value as THREE.Color).copy(this.c.set(a.sunColor)).multiplyScalar(this.b === RIGS.night ? 1 - k * 0.92 : 0.6);
    }
    this.mix(rig.hemi.color, a.hemi[0], b.hemi[0], k); this.mix(rig.hemi.groundColor, a.hemi[1], b.hemi[1], k); rig.hemi.intensity = num(a.hemi[2], b.hemi[2]);
    this.mix(rig.key.color, a.key.color, b.key.color, k); rig.key.intensity = num(a.key.power, b.key.power);
    this.mix(rig.fill.color, a.fill.color, b.fill.color, k); rig.fill.intensity = num(a.fill.power, b.fill.power);
    if (this.fog) this.mix(this.fog.color, a.fog[0], b.fog[0], k);
    if (this.water) {
      const u = (this.water.material as THREE.ShaderMaterial).uniforms;
      this.mix(u.uDeep.value, a.water.deep, b.water.deep, k); this.mix(u.uShallow.value, a.water.shallow, b.water.shallow, k);
      this.mix(u.uSunColor.value, a.water.sunColor, b.water.sunColor, k); this.mix(u.uSky.value, a.water.sky, b.water.sky, k);
    }
    this.grade.bloom = num(a.grade.bloom, b.grade.bloom); this.grade.exposure = num(a.grade.exposure, b.grade.exposure);
  }
}
/** Hard little stars high in the dome. */
export function stars(n = 170, seed = 5): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const r = rng(seed), p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 2.4, y = 0.1 + r() * 0.55, d = 170, f = Math.sqrt(1 - y * y), l = 0.5 + r() * 1.3;
    p.set([Math.cos(a) * f * d, y * d, Math.sin(a) * f * d], i * 3); c.set(r() < 0.2 ? [l, l * 0.8, l * 0.45] : [l * 0.8, l * 0.88, l], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false }));
}
/** A kettle grill: iron bowl on legs, its lid shut or tipped open, coals inside. */
export function kettle(open: boolean): { g: THREE.Group; coals: THREE.MeshBasicMaterial } {
  const g = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color: 0x3a3442, roughness: 0.5, metalness: 0.3 }), red = new THREE.MeshStandardMaterial({ color: 0xc8402a, roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide });
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), iron); bowl.position.y = 1.25;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), red);
  if (open) { lid.position.set(0.1, 1.42, -0.55); lid.rotation.x = -1.15; } else lid.position.y = 1.27;
  const coals = lit(0xff6a24, 1.6), bed = new THREE.Mesh(new THREE.CircleGeometry(0.56, 14), coals); bed.rotation.x = -Math.PI / 2; bed.position.y = 1.2;
  g.add(bowl, lid, bed);
  for (const a of [0.6, 2.7, 4.7]) { const l = box(0.07, 0.95, 0.07, iron, Math.cos(a) * 0.38, 0.45, Math.sin(a) * 0.38); l.rotation.set(Math.sin(a) * -0.2, 0, Math.cos(a) * 0.2); g.add(l); }
  g.traverse((o) => { if (o !== bed) o.castShadow = o.receiveShadow = true; });
  return { g, coals };
}
export { contactShadow, tex };
