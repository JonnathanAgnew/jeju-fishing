// Option B harbor: a pier-and-shack diorama at sunset, seen from about 35 degrees above.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { grassTex, hallasan, seongsan } from '../shared/backdrops';
import { boat, cat, type CatFrame, citrusTree, heart, makeCanvas, person, pineTree, PLAYER, rng, stoneGrandfather, fromRows } from '../shared/sprites';
import type { DemoCtx, DemoEvent } from '../shared/stage';
import type { SceneId } from '../shared/sims';
import { Billboard, Bits, box, columns, darkWood, deck, Diorama, Embers, flat, ground, halo, hexGrid, Lantern, makeWater, piling, shack, skyDome, Smoke, tex, U, voxels, waterTime, wire, wood } from './kit';

export const DECK_Y = 1.15;

/** The game's side-view boats, built up into solid hulls: full beam amidships, tapered at both ends. */
export function boat3D(level: number): THREE.Group {
  const b = boat(level), g = new THREE.Group();
  const beam = Math.min(30, 12 + b.w * 0.18);
  const hull = voxels(b.canvas, (x, y) => {
    const u = Math.abs((x + 0.5) / b.w - 0.46) * 2;
    const low = y > b.waterRow - 9;
    const w = beam * Math.sqrt(Math.max(0.03, 1 - Math.pow(u, 2.6)));
    return low ? w * (y > b.waterRow ? 0.75 : 1) : Math.min(w * 0.62, 12);
  }, b.w / 2, b.waterRow);
  g.add(hull);
  return g;
}

export class Harbor3D extends Diorama {
  private water: Reflector;
  private lamps: Lantern[] = [];
  private embers: Embers[] = [];
  private smoke = new Smoke(18);
  private bits = new Bits(90);
  private faces: Billboard[] = [];
  private player: Billboard;
  private cats: { kind: 'tom' | 'queen'; b: Billboard; happy: number }[] = [];
  private hearts: { b: Billboard; life: number; vx: number }[] = [];
  private boatG = new THREE.Group();
  private hop = 0;
  private target = new THREE.Vector3(0.6, 1.1, -0.6);
  private diveTo: SceneId = 'fishing';

  constructor(ctx: DemoCtx) {
    super(ctx);
    const s = this.scene;
    const sunDir = new THREE.Vector3(-13, 11, -20);
    s.fog = new THREE.Fog(0xe88c78, 42, 125);
    s.add(skyDome([0xffcf8a, 0xf89a68, 0xd86a78, 0x8c4c86, 0x453a7e, 0x2a2a5e], new THREE.Vector3(-13, 3.4, -40), 0xffd890, 0.004));
    s.add(new THREE.HemisphereLight(0xc4a0d8, 0x7a4a58, 1.25));
    this.sun(0xffa468, 3.4, sunDir, 24);
    const fill = new THREE.DirectionalLight(0x8a90e0, 0.75); fill.position.set(8, 10, 16); s.add(fill);

    // ---- pier
    s.add(deck(-3.4, 15.5, -2.0, 1.7, DECK_Y, 3));
    s.add(deck(3.4, 15.5, -8.2, -2.0, DECK_Y - 0.01, 5));
    const slip = deck(-3.3, 3.2, -1.05, 1.05, DECK_Y - 0.3, 8); slip.rotation.y = -Math.PI / 2; slip.position.set(5.6, 0, 4.7); s.add(slip);
    const posts: [number, number, number][] = [];
    const post = (x: number, z: number, top: number) => { s.add(piling(x, z, top)); posts.push([x, z, 0.24]); };
    for (let x = -3; x <= 15; x += 4.5) { post(x, 1.75, DECK_Y + (x < 0 ? 0.9 : 0.35)); post(x, -2.05, DECK_Y + 0.3); }
    for (const [x, z] of [[4.4, 7.9], [6.8, 7.9], [4.4, 4.6], [6.8, 4.6]]) post(x, z, DECK_Y + 0.25);
    for (const x of [3.8, 9.5, 15]) post(x, -8.1, DECK_Y);

    // ---- shack
    const house = shack(); house.position.set(9.3, DECK_Y, -5.3); s.add(house);
    this.smoke.position.set(12.4, DECK_Y + 5.4, -6.6);
    s.add(box(0.7, 1.5, 0.7, flat(0x6a6070), 12.4, DECK_Y + 4.8, -6.6), this.smoke, this.bits);

    // ---- headland: grass on basalt columns
    const inland = (x: number, z: number) => Math.hypot((x + 15) / 8.6, (z + 7.5) / 7.8);
    const hills = (x: number, z: number) => 1.5 + Math.max(0, 1 - inland(x, z)) * 2.3 + Math.sin(x * 0.8) * 0.12 + Math.sin(z * 1.1) * 0.12;
    s.add(ground(19, 17, -15, -7.5, (x, z) => (inland(x, z) < 1 ? hills(x, z) : -2.5), grassTex(), 2.2));
    s.add(columns(hexGrid(-26, -4, -17, 3, (x, z) => {
      const d = inland(x, z);
      if (d < 0.86 || d > 1.27) return null;
      const n = Math.sin(x * 7.1 + z * 3.7) * 0.4;
      return { top: Math.max(-0.4, (1.27 - d) * 5.1 + n), bottom: -3, tint: 0xf0e4ee };
    })));
    s.add(columns(hexGrid(16, 27, -12, 3, (x, z) => { const d = Math.hypot((x - 23) / 6.5, (z + 5) / 6.5); return d > 1 ? null : { top: 0.4 + (1 - d) * 3.2 + Math.sin(x * 5 + z * 9) * 0.35, bottom: -3 }; })));

    const stand = (c: HTMLCanvasElement, x: number, z: number, y: number, scale = 1, self = 0.34) => { const b = new Billboard(c, x, y, z, self, scale); this.faces.push(b); s.add(b); return b; };
    stand(pineTree(), -15, -10.5, hills(-15, -10.5) - 0.2, 1.35);
    stand(pineTree(7), -19.5, -7, hills(-19.5, -7) - 0.2, 1.2);
    stand(citrusTree(2), -11, -7, hills(-11, -7) - 0.15, 1.15);
    stand(citrusTree(5), -15.5, -4.6, hills(-15.5, -4.6) - 0.15, 1.0);
    stand(citrusTree(9), -9.6, -11.2, hills(-9.6, -11.2) - 0.15, 1.05);
    stand(stoneGrandfather(), -9.7, -3.4, hills(-9.7, -3.4) - 0.1, 1.25, 0.3);
    stand(pineTree(12), 20.5, -7, 2.8, 1.25); stand(citrusTree(3), 23, -3.5, 3.0, 1.0);
    // Canola flowers, and a low batdam (stone) wall
    const r = rng(12);
    const flower = fromRows(['.y.y.', 'yYyYy', '.gyg.', '..g..', '.gg..'], { y: 0xf5d94a, Y: 0xfff0a0, g: 0x3f7a40 });
    for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = 0.2 + r() * 0.6; const x = -15 + Math.cos(a) * 8.6 * d, z = -7.5 + Math.sin(a) * 7.8 * d; stand(flower, x, z, hills(x, z) - 0.04, 1.1, 0.45).castShadow = false; }
    const stone = flat(0x5e5668, 1);
    for (let i = 0; i < 34; i++) { const u = i % 17, x = -18.6 + u * 0.55, z = -3.1 + Math.sin(u * 0.4) * 0.5; const m = box(0.5 + r() * 0.12, 0.34, 0.42, stone, x, hills(x, z) + 0.12 + (i > 16 ? 0.33 : 0), z); m.rotation.y = r(); s.add(m); }

    // ---- distant Seongsan and Hallasan
    const far = (f: (x: number) => number, w: number, d: number, x: number, z: number, color: number) => {
      const g = new THREE.PlaneGeometry(w, d, 72, 24).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const e = 1 - Math.pow(Math.abs(p.getZ(i)) / (d / 2), 2); p.setY(i, f(p.getX(i)) * Math.max(0, e) - 0.3 + Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.7) * 0.25 * e); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true })); m.position.set(x, 0, z); s.add(m);
    };
    far((x) => seongsan(x, 0, 10, 7.5), 21, 14, 9, -40, 0x8a6a80);
    far((x) => hallasan(x, 0, 42, 13), 84, 30, -26, -84, 0x7c5c8c);

    // ---- props
    const crate = wood([0.5, 0.25]);
    s.add(box(1, 0.9, 1, crate, 13.6, DECK_Y + 0.45, -0.9), box(0.8, 0.7, 0.8, crate, 13.4, DECK_Y + 1.25, -1.0), box(1, 0.9, 1, crate, 14.7, DECK_Y + 0.45, -0.6));
    s.add(box(1.5, 0.7, 0.85, flat(0xeef4f4), 3.2, DECK_Y + 0.35, -1.2), box(1.56, 0.2, 0.91, flat(0x3fc6c0), 3.2, DECK_Y + 0.8, -1.2));
    for (const [x, z, c] of [[-2.4, -1.3, 0xf39a2b], [-1.8, -1.6, 0xe0402a], [-2.0, -0.95, 0xf5d94a]]) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), flat(c)); b.position.set(x, DECK_Y + 0.3, z); b.castShadow = true; s.add(b); }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.7), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, color: 0xd8c8a0, map: tex(makeCanvas(32, 32, (c) => { c.fillStyle = '#fff'; for (let i = 0; i < 32; i += 8) { c.fillRect(i, 0, 1, 32); c.fillRect(0, i, 32, 1); } }), { repeat: [2, 1] }) }));
    net.position.set(-1.0, DECK_Y + 1.0, -2.0); net.castShadow = true; s.add(net);

    // ---- lantern line from the pier end to the shack
    const mast = (x: number, z: number, h: number) => { s.add(box(0.2, h, 0.2, darkWood([0.2, 1]), x, DECK_Y + h / 2, z)); return new THREE.Vector3(x, DECK_Y + h, z); };
    const a = mast(-3.0, 1.35, 4.3), b = mast(4.0, 1.35, 4.5), c = new THREE.Vector3(5.0, DECK_Y + 4.0, -2.6), e = mast(6.9, 7.7, 3.6);
    for (const [p, q, n, sag] of [[a, b, 4, 1.0], [b, c, 1, 0.2], [b, e, 2, 0.6]] as const) {
      const w = wire(p, q, sag); s.add(w.mesh);
      for (let i = 0; i < n; i++) { const at = w.at((i + 0.5) / n); const l = new Lantern(at.x, at.y, at.z, n === 4 ? (i % 2 ? 24 : 0) : n === 2 && i ? 22 : 0); this.lamps.push(l); s.add(l); }
    }
    // String along the eaves
    for (let i = 0; i < 5; i++) { const l = new Lantern(5.4 + i * 1.95, DECK_Y + 3.05, -1.75); this.lamps.push(l); s.add(l); }

    // ---- boat, player, cats
    s.add(this.boatG); this.refit();
    this.player = stand(person(PLAYER, 'idle0'), 1.5, 0.5, DECK_Y, 1.05, 0.42).add2('idle0', person(PLAYER, 'idle0')).add2('idle1', person(PLAYER, 'idle1')).add2('blink', person(PLAYER, 'blink'));
    for (const kind of ['tom', 'queen'] as const) {
      const x = kind === 'tom' ? -0.5 : 5.1, z = kind === 'tom' ? 1.0 : 3.0, y = kind === 'tom' ? DECK_Y : DECK_Y - 0.3;
      const bb = stand(cat(kind, 'sit'), x, z, y, 1.2, 0.45);
      for (const f of ['sit', 'blink', 'happy', 'flick'] as CatFrame[]) bb.add2(f, cat(kind, f));
      const cc = { kind, b: bb, happy: 0 };
      this.cats.push(cc);
      this.picks.push({ id: kind, box: new THREE.Box3(new THREE.Vector3(x - 0.7, y, z - 0.4), new THREE.Vector3(x + 0.7, y + 1.4, z + 0.4)), hit: () => this.pet(cc) });
    }
    for (let i = 0; i < 8; i++) { const h = new Billboard(heart(), 0, 0, 0, 1.5, 1); h.visible = false; h.castShadow = false; s.add(h); this.faces.push(h); this.hearts.push({ b: h, life: 0, vx: 0 }); }
    this.picks.push({ id: 'boat', box: new THREE.Box3(new THREE.Vector3(-3, -0.4, 2.6), new THREE.Vector3(3, 2.4, 5)), hit: () => ctx.go('fishing') });
    this.picks.push({ id: 'shack', box: new THREE.Box3(new THREE.Vector3(5, DECK_Y, -8), new THREE.Vector3(13.6, DECK_Y + 5.6, -2.6)), hit: () => ctx.go('grill') });

    this.water = makeWater({ w: 240, d: 190, x: 0, z: -45, deep: 0x1c3a5c, shallow: 0x2f7a88, sun: new THREE.Vector3(-13, 7, -40), sunColor: 0xffb468, alpha: 0.8, posts, sky: 0xf0a080 });
    s.add(this.water);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), flat(0x1a3044, 1)); bed.rotation.x = -Math.PI / 2; bed.position.set(0, -3, -8); s.add(bed);

    this.embers.push(new Embers(70, { x: [-14, 18], y: [0.4, 9], z: [-10, 8] }, [0xffa040, 0xffd27a, 0xff7a3a], 0.045, 0.09));
    s.add(...this.embers);
    const flare = halo(0xff9a50, 16, 0.16); flare.position.set(8, 4, -2); s.add(flare);
    this.grade = { focus: 0.44, blur: 1.0, exposure: 1.02, sat: 1.12, bloom: 0.5, tint: 0xfff4ec };
  }

  private refit(): void {
    this.boatG.clear();
    this.boatG.add(boat3D(this.ctx.gear.boat));
    this.hop = 1;
  }
  private pet(c: { kind: 'tom' | 'queen'; b: Billboard; happy: number }): void {
    c.happy = 1.8;
    this.hearts.filter((h) => h.life <= 0).slice(0, 4).forEach((h, i) => { h.life = 1.4 + i * 0.1; h.vx = (i - 1.5) * 0.4; h.b.position.set(c.b.position.x + h.vx, c.b.position.y + 1.0, c.b.position.z + 0.3); });
    this.ctx.emit({ type: 'pet', cat: c.kind });
  }
  override onEvent(e: DemoEvent): void {
    if (e.type !== 'gear') return;
    this.refit();
    for (let i = 0; i < 40; i++) this.bits.emit((Math.random() - 0.5) * 5, 0.1, 3.7 + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, 2 + Math.random() * 4, (Math.random() - 0.5) * 3, { g: 11, life: 0.9, size: 1 + Math.random(), color: i % 3 ? 0xffe6b0 : 0xa8f0f0, power: 1.4 });
  }
  dive(to: SceneId): void { this.diveTo = to; }

  update(dt: number): void {
    this.t += dt;
    const t = this.t, { x, y } = this.ctx.look;
    const drift = this.ctx.reducedMotion ? 0 : Math.sin(t * 0.16) * 0.05;
    const k = this.diving * this.diving * (3 - 2 * this.diving);
    const aimAt = this.target.clone();
    if (k > 0) aimAt.lerp(this.diveTo === 'fishing' ? new THREE.Vector3(0, 0, 3.8) : new THREE.Vector3(8.4, DECK_Y + 2.1, -3), k);
    this.orbit(aimAt, 28 - 21 * k, THREE.MathUtils.degToRad(29 - y * 7) * (1 - k * (this.diveTo === 'grill' ? 0.7 : 0.1)), (0.05 + x * 0.36 + drift) * (1 - k));

    const yaw = Math.atan2(this.cam.position.x - aimAt.x, this.cam.position.z - aimAt.z);
    for (const f of this.faces) f.rotation.y = yaw;
    this.player.frame(t % 3.7 < 0.13 ? 'blink' : Math.floor(t * 1.8) % 2 ? 'idle1' : 'idle0');
    this.cats.forEach((c, i) => {
      c.happy = Math.max(0, c.happy - dt);
      const p = (t + i * 1.9) % 5.3;
      c.b.frame(c.happy > 0 ? 'happy' : p < 0.14 ? 'blink' : p > 3 && p % 1 < 0.5 ? 'flick' : 'sit');
      c.b.scale.y = c.happy > 0 ? 1 + Math.sin(t * 16) * 0.04 : 1;
    });
    for (const h of this.hearts) { h.life -= dt; h.b.visible = h.life > 0; if (h.life > 0) { h.b.position.y += dt * 1.3; h.b.position.x += h.vx * dt * 0.6 + Math.sin(t * 5 + h.vx * 9) * dt * 0.3; h.b.scale.setScalar(Math.min(1, h.life * 2)); } }
    this.hop = Math.max(0, this.hop - dt * 1.6);
    this.boatG.position.set(Math.sin(t * 0.5) * 0.12, Math.sin(t * 1.4) * 0.07 + Math.sin(this.hop * Math.PI) * 0.6, 3.75);
    this.boatG.rotation.set(Math.sin(t * 0.9) * 0.03, 0.06, Math.sin(t * 1.1) * 0.025);
    this.lamps.forEach((l, i) => l.tick(t, i));
    if (Math.random() < dt * 2.4) this.smoke.puff(0, 0, 0, 0.32, 0.6);
    this.smoke.tick(dt, t); this.bits.tick(dt);
    waterTime(this.water, t);
  }
  tickPoints(px: number): void { for (const e of this.embers) e.tick(this.t, px); }
  anchor(id: string): THREE.Vector3 | null { return id === 'boat' ? new THREE.Vector3(0, 2 + U, 3.7) : null; }
}
