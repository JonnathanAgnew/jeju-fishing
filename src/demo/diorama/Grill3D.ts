// Option B beach grill: moonlit sand, a real charcoal box, and lanterns that cast light and shadow.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { coals, hallasan, sandTex, seongsan } from '../shared/backdrops';
import { cat, type CatFrame, citrusTree, DIVER, FILLETS, fillet, fromRows, GUEST, heart, person, pineTree, PLAYER, SEAR_STEPS, SEASONINGS, shaker, stoneGrandfather } from '../shared/sprites';
import { SPRITE_DENSITY } from '../../ui/hires';
import { FLIP_TIME, searStep } from '../shared/sims';
import type { DemoCtx, DemoEvent } from '../shared/stage';
import { Billboard, Bits, box, columns, darkWood, deck, Diorama, Embers, flat, ground, halo, hexGrid, Lantern, makeWater, pixTex, shack, skyDome, Smoke, U, voxels, waterTime, wire, wood } from './kit';

const FLOOR = 1.0, GRATE = FLOOR + 1.75;
const SLOTS = [-2.55, 0, 2.55];
const Z = 1.1;

/** A fillet with real thickness: a stack of cut-out layers with separate top and bottom art. */
class Steak extends THREE.Group {
  private top: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private under: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private mids: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>[] = [];
  readonly grains: THREE.InstancedMesh;
  grainsOn = '';
  constructor(first: THREE.Texture) {
    super();
    const g = new THREE.PlaneGeometry(34 * U, 16 * U).rotateX(-Math.PI / 2);
    const mk = (y: number, tint = 0xffffff) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: first, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45, color: tint })); m.position.y = y; m.castShadow = true; this.add(m); return m; };
    for (let i = 1; i < 6; i++) this.mids.push(mk(-0.15 + i * 0.05, 0xc09080));
    this.under = mk(-0.15); this.top = mk(0.15); this.top.receiveShadow = true;
    this.grains = new THREE.InstancedMesh(new THREE.BoxGeometry(U * 0.9, U * 0.9, U * 0.9), new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x443322 }), 48);
    this.grains.count = 0; this.add(this.grains);
    this.scale.setScalar(1.08);
  }
  art(top: THREE.Texture, under: THREE.Texture): void { this.top.material.map = top; this.under.material.map = under; for (const m of this.mids) m.material.map = under; }
  season(spice: number[]): void {
    const key = spice.join();
    if (key === this.grainsOn) return;
    this.grainsOn = key;
    const m = new THREE.Matrix4(), c = new THREE.Color(); let n = 0;
    for (const sp of spice) for (let k = 0; k < 16; k++, n++) { const a = k * 2.4 + sp * 1.3, r = Math.sqrt((k + 1) / 17); m.makeRotationY(a).setPosition(Math.cos(a) * r * 0.85, 0.18, Math.sin(a) * r * 0.32); this.grains.setMatrixAt(n, m); this.grains.setColorAt(n, c.set(SEASONINGS[sp].color)); }
    this.grains.count = n; this.grains.instanceMatrix.needsUpdate = true; if (this.grains.instanceColor) this.grains.instanceColor.needsUpdate = true;
  }
}

export class Grill3D extends Diorama {
  private water: Reflector;
  private lamps: Lantern[] = [];
  private smoke = new Smoke(56);
  private bits = new Bits(200);
  private faces: Billboard[] = [];
  private chef: Billboard;
  private cats: { kind: 'tom' | 'queen'; b: Billboard; happy: number }[] = [];
  private hearts: { b: Billboard; life: number; vx: number }[] = [];
  private steaks: Steak[] = [];
  private art: THREE.Texture[][] = [];
  private beds: THREE.MeshBasicMaterial[] = [];
  private coal = new THREE.PointLight(0xff6426, 40, 12, 1.6);
  private coalHalo = halo(0xff5a1c, 9, 0.4);
  private flames: THREE.Mesh[] = [];
  private torches: THREE.PointLight[] = [];
  private embers: Embers[] = [];
  private jars: THREE.InstancedMesh[] = [];
  private shake: { slot: number; spice: number; t: number } | null = null;
  private plates: { m: THREE.Group; t: number; x: number }[] = [];
  private kick = 0;

  constructor(ctx: DemoCtx) {
    super(ctx);
    const s = this.scene;
    s.fog = new THREE.Fog(0x1c2454, 34, 120);
    const moon = new THREE.Vector3(9, 6, -34);
    s.add(skyDome([0x2e2a60, 0x1c1c50, 0x10123a, 0x080a22], moon, 0x6c78a8, 0.0016, 0.05));
    s.add(new THREE.HemisphereLight(0x6478d8, 0x2a2444, 1.0));
    this.sun(0x9fb4ff, 1.7, new THREE.Vector3(11, 17, -14), 20);
    const key = new THREE.SpotLight(0xffb468, 120, 30, 0.46, 0.8, 1.7); key.position.set(-5.5, 11.5, 8); key.target.position.set(0.5, FLOOR, 0);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.04; key.shadow.camera.near = 2; key.shadow.camera.far = 30; s.add(key, key.target);

    // Beach and deck
    const sand = (x: number, z: number) => Math.min(1.0, 1.15 + (z + 9) * 0.11 + Math.sin(x * 0.45) * 0.28 + Math.sin(x * 1.1 + z * 0.8) * 0.08) - (z < -9 ? (-9 - z) * 0.32 : 0);
    s.add(ground(70, 40, 0, 2, (x, z) => sand(x, z) - (Math.abs(x) < 7.4 && z > -3.6 && z < 5 ? 0.25 : 0), sandTex(), 1.4));
    s.add(deck(-7.2, 7.2, -3.4, 4.6, FLOOR, 4));
    const house = shack(); house.position.set(-8.6, FLOOR - 0.1, -6.4); house.rotation.y = 0.3; s.add(house);
    s.add(columns(hexGrid(11, 25, -16, -4, (x, z) => { const d = Math.hypot((x - 19) / 7, (z + 10) / 6); return d > 1 ? null : { top: 0.6 + (1 - d) * 4.2 + Math.sin(x * 5 + z * 9) * 0.35, bottom: -2 }; })));

    // The grill
    const iron = new THREE.MeshStandardMaterial({ color: 0x35313c, roughness: 0.55, metalness: 0.35 });
    const w = 8.6, dp = 2.5, y0 = FLOOR + 0.7, h = 0.95;
    s.add(box(w, 0.12, dp, iron, 0, y0, Z), box(w, h, 0.14, iron, 0, y0 + h / 2, Z + dp / 2), box(w, h, 0.14, iron, 0, y0 + h / 2, Z - dp / 2), box(0.14, h, dp, iron, -w / 2, y0 + h / 2, Z), box(0.14, h, dp, iron, w / 2, y0 + h / 2, Z));
    for (const x of [-w / 2 + 0.4, w / 2 - 0.4]) for (const z of [Z - 0.9, Z + 0.9]) s.add(box(0.18, 0.75, 0.18, iron, x, FLOOR + 0.35, z));
    for (let i = 0; i < 6; i++) { const v = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.14), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.62, 0.16) })); v.position.set(-3.3 + i * 1.32, y0 + 0.36, Z + dp / 2 + 0.08); s.add(v); }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.MeshBasicMaterial({ map: pixTex(coals(136, 38, i)), transparent: true, depthWrite: i === 0, opacity: i ? 0 : 1 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, dp - 0.2).rotateX(-Math.PI / 2), m); p.position.set(0, y0 + 0.5 + i * 0.012, Z); p.renderOrder = i; s.add(p); this.beds.push(m);
    }
    const lumps = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: 0x2a1c1e, roughness: 1, emissive: 0xff4a10, emissiveIntensity: 0.55 }), 70);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < 70; i++) { q.setFromEuler(new THREE.Euler(i, i * 2, i * 3)); m4.compose(new THREE.Vector3((((i * 61) % 100) / 100 - 0.5) * (w - 0.7), y0 + 0.52, Z + (((i * 37) % 100) / 100 - 0.5) * (dp - 0.6)), q, new THREE.Vector3(1, 0.8, 1).multiplyScalar(0.7 + ((i * 17) % 10) / 16)); lumps.setMatrixAt(i, m4); }
    s.add(lumps);
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8b2c0, roughness: 0.4, metalness: 0.4 });
    const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, dp, 6).rotateX(Math.PI / 2), steel, 34);
    for (let i = 0; i < 34; i++) bars.setMatrixAt(i, m4.identity().setPosition(-w / 2 + 0.2 + i * ((w - 0.4) / 33), GRATE - 0.08, Z));
    bars.castShadow = true; s.add(bars, box(w + 0.1, 0.07, 0.09, steel, 0, GRATE - 0.09, Z + dp / 2), box(w + 0.1, 0.07, 0.09, steel, 0, GRATE - 0.09, Z - dp / 2));
    this.coal.position.set(0, GRATE + 0.5, Z); this.coalHalo.position.set(0, GRATE, Z); this.coalHalo.scale.set(13, 5, 1);
    s.add(this.coal, this.coalHalo, this.smoke, this.bits);
    const fl = pixTex(fromRows(['...y...', '..yy...', '..ywy..', '.ywwy..', '.ywwwy.', 'ywwwwwy', 'ywWWWwy', '.yWWWy.'], { y: 0xff6a1a, w: 0xffb040, W: 0xfff0b0 }));
    for (let i = 0; i < 12; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.5).translate(0, 0.25, 0), new THREE.MeshBasicMaterial({ map: fl, alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(2, 1.8, 1.6) })); f.visible = false; s.add(f); this.flames.push(f); }

    // Fillets
    for (let k = 0; k < FILLETS.length; k++) this.art.push(Array.from({ length: SEAR_STEPS }, (_, st) => pixTex(fillet(k, st))));
    SLOTS.forEach((x, i) => {
      const f = new Steak(this.art[0][0]); f.visible = false; s.add(f); this.steaks.push(f);
      this.picks.push({ id: `slot${i}`, box: new THREE.Box3(new THREE.Vector3(x - 1.2, GRATE - 0.4, Z - 1.1), new THREE.Vector3(x + 1.2, GRATE + 0.7, Z + 1.3)), hit: () => ctx.grill.tap(i) });
    });
    SEASONINGS.forEach((sp) => { const j = voxels(shaker(sp.color), (px) => 9 - Math.abs(px - 4.5) * 0.9, 5, 6); j.visible = false; s.add(j); this.jars.push(j); });

    // People, cats and trees
    const stand = (c: HTMLCanvasElement, x: number, z: number, y: number, scale = 1, self = 0.2) => { const b = new Billboard(c, x, y, z, self, scale); this.faces.push(b); s.add(b); return b; };
    this.chef = stand(person(PLAYER, 'idle0'), 0.2, -1.2, FLOOR + 0.6, 1.12 / SPRITE_DENSITY, 0.26).add2('idle0', person(PLAYER, 'idle0')).add2('idle1', person(PLAYER, 'idle1')).add2('blink', person(PLAYER, 'blink'));
    stand(person(DIVER, 'idle0'), -5.1, -1.7, FLOOR, 1.08 / SPRITE_DENSITY, 0.24); stand(person(GUEST, 'idle0'), 5.8, -0.4, FLOOR, 1.08 / SPRITE_DENSITY, 0.24);
    const crate = wood([0.5, 0.25]);
    s.add(box(2.2, 0.6, 1.2, crate, 0.2, FLOOR + 0.3, -1.3)); // step for the cook
    s.add(box(1.5, 0.9, 1.1, crate, -5.6, FLOOR + 0.45, 3.0), box(1.5, 0.7, 1.1, crate, 5.8, FLOOR + 0.35, 3.0));
    for (const kind of ['tom', 'queen'] as const) {
      const x = kind === 'tom' ? -5.6 : 5.8, y = FLOOR + (kind === 'tom' ? 0.9 : 0.7), z = 3.0;
      const b = stand(cat(kind, 'sit'), x, z, y, 1.2, 0.32); if (kind === 'queen') b.scale.x = -1;
      for (const f of ['sit', 'blink', 'happy', 'flick'] as CatFrame[]) b.add2(f, cat(kind, f));
      const c = { kind, b, happy: 0 };
      this.cats.push(c);
      this.picks.push({ id: kind, box: new THREE.Box3(new THREE.Vector3(x - 0.7, y, z - 0.4), new THREE.Vector3(x + 0.7, y + 1.4, z + 0.4)), hit: () => {
        c.happy = 1.8; ctx.emit({ type: 'pet', cat: kind });
        this.hearts.filter((q2) => q2.life <= 0).slice(0, 4).forEach((q2, i) => { q2.life = 1.4 + i * 0.1; q2.vx = (i - 1.5) * 0.4; q2.b.position.set(x + q2.vx, y + 1, z + 0.3); });
      } });
    }
    for (let i = 0; i < 8; i++) { const hb = new Billboard(heart(), 0, 0, 0, 1.2, 1); hb.visible = false; hb.castShadow = false; s.add(hb); this.faces.push(hb); this.hearts.push({ b: hb, life: 0, vx: 0 }); }
    stand(pineTree(), 12.5, -5, 0.9, 1.35); stand(citrusTree(2), 9.8, -2.2, 0.8, 1.05); stand(pineTree(7), -16, -4, 0.8, 1.35); stand(citrusTree(6), -12.4, 1.4, 0.85, 1.1); stand(stoneGrandfather(), 8.8, 1.2, 0.8, 1.2, 0.16);
    // Bench, cooler, driftwood
    s.add(box(1.7, 0.85, 1, flat(0xe4eef0), 3.6, FLOOR + 0.42, -2.4), box(1.78, 0.22, 1.06, flat(0x3fc6c0), 3.6, FLOOR + 0.95, -2.4));
    s.add(box(2.4, 0.16, 1.1, wood([1, 0.3]), -3.2, FLOOR + 1.1, -2.4), box(0.2, 1.1, 0.9, darkWood(), -4.2, FLOOR + 0.55, -2.4), box(0.2, 1.1, 0.9, darkWood(), -2.2, FLOOR + 0.55, -2.4));
    SEASONINGS.forEach((sp, i) => { const j = voxels(shaker(sp.color), (px) => 9 - Math.abs(px - 4.5) * 0.9, 5, 12); j.position.set(-3.8 + i * 0.75, FLOOR + 1.18, -2.3); s.add(j); });

    // Posts, strings of lanterns, torches
    const mast = (x: number, z: number, hh: number) => { s.add(box(0.22, hh, 0.22, darkWood([0.2, 1]), x, FLOOR + hh / 2, z)); return new THREE.Vector3(x, FLOOR + hh, z); };
    const p1 = mast(-7, -3.2, 5.4), p2 = mast(7, -3.2, 5.4), p3 = mast(-7, 4.4, 5.0), p4 = mast(7, 4.4, 5.0);
    for (const [a, b, n, on] of [[p1, p2, 5, true], [p1, p3, 2, false], [p2, p4, 2, false]] as const) {
      const wr = wire(a, b, n === 5 ? 1.3 : 0.7); s.add(wr.mesh);
      for (let i = 0; i < n; i++) { const at = wr.at((i + 0.5) / n); const l = new Lantern(at.x, at.y, at.z, on ? (i % 2 ? 13 : 0) : i ? 9 : 0, 12); this.lamps.push(l); s.add(l); }
    }
    for (const [x, z] of [[-10.5, 4.6], [10.5, 4.4]]) { s.add(box(0.24, 2.6, 0.24, darkWood([0.2, 1]), x, 2.0, z)); const l = new THREE.PointLight(0xff8030, 30, 11, 1.6); l.position.set(x, 3.9, z); const hh = halo(0xff8030, 3.4, 0.55); hh.position.copy(l.position); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ map: fl, alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(2.2, 2, 1.8) })); f.position.set(x, 3.75, z); s.add(l, hh, f); this.torches.push(l); }

    // Sea and far shore
    this.water = makeWater({ w: 240, d: 150, x: 0, z: -82, deep: 0x0c1c44, shallow: 0x1c4a78, sun: new THREE.Vector3(9, 9, -34), sunColor: 0x4a5688, alpha: 0.9, sky: 0x1c2256 });
    s.add(this.water);
    const far = (f: (x: number) => number, ww: number, d: number, x: number, z: number, color: number) => {
      const g = new THREE.PlaneGeometry(ww, d, 60, 16).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, f(p.getX(i)) * Math.max(0, 1 - Math.pow(Math.abs(p.getZ(i)) / (d / 2), 2)) - 0.3);
      g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true })); m.position.set(x, 0, z); s.add(m);
    };
    far((x) => seongsan(x, 0, 10, 7.5), 21, 14, -4, -44, 0x3a3a70); far((x) => hallasan(x, 0, 40, 12), 82, 28, 30, -88, 0x30306a);
    this.embers.push(new Embers(70, { x: [-4.4, 4.4], y: [GRATE - 0.2, GRATE + 7], z: [Z - 1, Z + 1] }, [0xff7a20, 0xffb040, 0xff5a1a], 0.16, 0.075), new Embers(36, { x: [-14, 14], y: [1, 8], z: [-8, 6] }, [0xffc060, 0xd8ff8a], 0.03, 0.08));
    s.add(...this.embers);
    this.grade = { focus: 0.45, blur: 1.05, exposure: 0.62, sat: 1.12, bloom: 0.42, tint: 0xfff6f0 };
  }

  override onEvent(e: DemoEvent): void {
    if (e.type === 'season') this.shake = { slot: e.slot, spice: e.spice!, t: 0 };
    if (e.type === 'flip' || e.type === 'place') {
      const n = e.type === 'flip' ? 40 : 18; this.kick = e.type === 'flip' ? 1 : 0.4;
      for (let i = 0; i < n; i++) this.bits.emit(SLOTS[e.slot] + (Math.random() - 0.5) * 2, GRATE, Z + (Math.random() - 0.5), (Math.random() - 0.5) * 4, 2 + Math.random() * 5, (Math.random() - 0.5) * 3, { g: 5, life: 0.6 + Math.random() * 0.6, size: 0.7 + Math.random() * 0.7, color: i % 3 ? 0xff9030 : 0xffe090, power: 2.6 });
      for (let i = 0; i < 5; i++) this.smoke.puff(SLOTS[e.slot] + (Math.random() - 0.5), GRATE + 0.9, Z - 0.5, 0.24, 0.9);
    }
    if (e.type === 'serve') { const src = this.steaks[e.slot]; const m = new THREE.Group(); for (const c of src.children) m.add(c.clone()); this.scene.add(m); this.plates.push({ m, t: 0, x: SLOTS[e.slot] }); }
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t, g = this.ctx.grill, { x, y } = this.ctx.look;
    this.kick = Math.max(0, this.kick - dt * 3);
    const at = new THREE.Vector3(0, FLOOR + 1.5 + Math.sin(t * 40) * this.kick * 0.03, 0.1);
    this.orbit(at, 18.5 - this.kick * 0.5, THREE.MathUtils.degToRad(31 - y * 7), x * 0.32 + (this.ctx.reducedMotion ? 0 : Math.sin(t * 0.17) * 0.04));
    const yaw = Math.atan2(this.cam.position.x - at.x, this.cam.position.z - at.z);
    for (const f of this.faces) f.rotation.y = yaw;
    this.chef.frame(t % 3.7 < 0.13 ? 'blink' : Math.floor(t * 1.8) % 2 ? 'idle1' : 'idle0');
    this.cats.forEach((c, i) => {
      c.happy = Math.max(0, c.happy - dt); const p = (t + i * 1.9) % 5.3;
      c.b.frame(c.happy > 0 ? 'happy' : p < 0.14 ? 'blink' : p > 3 && p % 1 < 0.5 ? 'flick' : 'sit');
    });
    for (const h of this.hearts) { h.life -= dt; h.b.visible = h.life > 0; if (h.life > 0) { h.b.position.y += dt * 1.3; h.b.position.x += h.vx * dt * 0.6; h.b.scale.setScalar(Math.min(1, h.life * 2)); } }
    this.lamps.forEach((l, i) => l.tick(t, i));
    this.torches.forEach((l, i) => { l.intensity = 9 + Math.sin(t * 11 + i * 3) * 2 + Math.sin(t * 27 + i) * 1.5; });
    this.coal.intensity = 13 + g.heat * 9 + g.flare * 20 + Math.sin(t * 8) * 1.2;
    this.coalHalo.material.opacity = 0.05 + g.heat * 0.03 + g.flare * 0.08;
    const ph = (t * 1.4) % 4;
    this.beds.forEach((m, i) => { const d = Math.min(Math.abs(ph - i), 4 - Math.abs(ph - i)); m.opacity = i === 0 ? 1 : Math.max(0, 1 - d); m.color.setScalar(1.15 + g.heat * 0.35 + g.flare * 0.7); });
    this.flames.forEach((f, i) => {
      f.visible = i < 3 + g.heat * 4 + g.flare * 6;
      const near = g.flare > 0.2 && i > 3 ? SLOTS[g.last] + Math.sin(i * 7) * 1.1 : Math.sin(i * 12.3 + Math.floor(t * 2 + i * 0.37)) * 3.9;
      f.position.set(near, GRATE - 0.75, Z + Math.sin(i * 5.1) * 0.8); f.rotation.y = yaw; f.scale.set(1, 0.7 + Math.abs(Math.sin(t * 9 + i * 2)) * (0.7 + g.flare * 1.3), 1);
    });

    this.steaks.forEach((m, i) => {
      const f = g.slots[i];
      m.visible = !!f;
      if (!f) return;
      const u = f.flip > 0 ? 1 - f.flip / FLIP_TIME : 1, drop = Math.max(0, 1 - f.age * 4);
      m.position.set(SLOTS[i], GRATE + 0.12 + Math.sin(u * Math.PI) * 2.1 * (u < 1 ? 1 : 0) + drop * drop * 2, Z);
      m.rotation.set(u < 1 ? (1 - u) * -Math.PI : 0, 0.16, 0);
      m.art(this.art[f.kind][searStep(f.sear[1 - f.down])], this.art[f.kind][searStep(f.sear[f.down])]);
      m.season(u >= 1 ? f.spice : []);
      if (u >= 1 && Math.random() < dt * 5) this.smoke.puff(SLOTS[i] + (Math.random() - 0.5) * 1.4, GRATE + 0.7, Z - 0.5 + (Math.random() - 0.5) * 0.5, f.sear[f.down] > 5.6 ? 0.34 : 0.15, 0.7);
      if (u >= 1 && Math.random() < dt * 9) this.bits.emit(SLOTS[i] + (Math.random() - 0.5) * 2, GRATE, Z + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 1.4 + Math.random() * 2, (Math.random() - 0.5) * 2, { g: 7, life: 0.45, size: 0.6, color: 0xffd080, power: 2 });
    });
    if (Math.random() < dt * 1.5) this.smoke.puff((Math.random() - 0.5) * 7, GRATE + 0.4, Z, 0.08, 0.8);

    if (this.shake) {
      const sh = this.shake, j = this.jars[sh.spice]; sh.t += dt;
      j.visible = sh.t < 0.8;
      j.position.set(SLOTS[sh.slot] + Math.sin(sh.t * 38) * 0.28, GRATE + 2.0 + Math.cos(sh.t * 38) * 0.18, Z + 0.1); j.rotation.z = Math.PI + Math.sin(sh.t * 38) * 0.25;
      for (let i = 0; i < 3; i++) this.bits.emit(j.position.x + (Math.random() - 0.5) * 0.6, GRATE + 1.4, Z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.2, -0.6, (Math.random() - 0.5) * 0.8, { g: 9, life: 0.5, size: 0.8, color: SEASONINGS[sh.spice].color, power: 1.3 });
      if (sh.t >= 0.8) this.shake = null;
    }
    for (let i = this.plates.length - 1; i >= 0; i--) {
      const p = this.plates[i]; p.t += dt / 0.7; const u = Math.min(1, p.t);
      p.m.position.set(p.x + (5.6 - p.x) * u, GRATE + 0.1 + Math.sin(u * Math.PI) * 2.6 - u * 0.3, Z - 1.3 * u); p.m.rotation.y = u * 3; p.m.scale.setScalar(1.08 - u * 0.5);
      if (u >= 1) { this.scene.remove(p.m); this.plates.splice(i, 1); }
    }
    this.smoke.tick(dt, t); this.bits.tick(dt); waterTime(this.water, t);
  }
  tickPoints(px: number): void { for (const e of this.embers) e.tick(this.t, px); }
  anchor(id: string): THREE.Vector3 | null { return id.startsWith('slot') ? new THREE.Vector3(SLOTS[+id.slice(4)], GRATE + 1.1, Z) : null; }
}
