// Casting Derby: the harbour mouth on a clear morning, built to the derby's own camera (ui/derby/view), so
// a point of the bay in metres lands on the same pixel here as project() gives it. Rings, bobber, wind
// lines, flags, windsock, the crowd and the rivals stay Phaser. One unit is two metres.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { AXIS, CAM_H, D0, DECK, F, HORIZON, X0, YAW } from '../../ui/derby/view';
import { FANS, PIER, POLES } from '../../ui/derby/portArt';
import { RIVAL_SPOTS } from '../../ui/derby/rivalArt';
import { boat, makeCanvas, rng, speckle } from '../art/sprites';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { boatHull, flat, type Grade, halo, lightRig, lit, RIGS, makeWater, skyDome, tex, waterTime } from '../kit3d';
import { Boxes, Clouds, merged, put, ridge, shadowOnly, smooth } from './shared';

export interface DerbyState { festive: boolean; rivals: boolean }

const K = 0.5;

/** The pinhole of ui/derby/view as a Three camera: level, off axis, shake included. */
class DerbyCamera extends THREE.PerspectiveCamera {
  constructor() { super(50, 16 / 9, 2, 420); this.position.set(0, CAM_H * K, 0); }
  frame(v: PhaserView): void {
    const k = this.near / F;
    this.projectionMatrix.makePerspective((v.x - AXIS) * k, (v.x + v.w - AXIS) * k, (HORIZON - v.y) * k, (HORIZON - v.y - v.h) * k, this.near, this.far, this.coordinateSystem);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert(); this.updateMatrixWorld();
  }
  override updateProjectionMatrix(): void { /* set in frame() */ }
}
/** Screen column at a depth in metres, and the height seen at a screen row there. */
const sx = (x: number, d: number) => ((x - AXIS) / F) * d * K;
const sy = (y: number, d: number) => (CAM_H - ((y - HORIZON) * d) / F) * K;
const QUAY = 88; // metres to the far quay

export class DerbyBackdrop3D implements Backdrop3D<DerbyState> {
  readonly scene = new THREE.Scene();
  readonly camera = new DerbyCamera();
  readonly pivot = 20; // among the rings
  readonly grade: Grade = { ...RIGS.morning.grade, focus: 0.36, blur: 0.45, bloom: 0.42 };
  private water!: Reflector;
  private clouds!: Clouds;
  private sails: { o: THREE.Object3D; x: number; v: number; ph: number }[] = [];
  private moored: { o: THREE.Object3D; ph: number }[] = [];
  private lamps: THREE.Sprite[] = [];
  private crowd!: THREE.Object3D;
  private rivals!: THREE.Object3D;
  private t = 0;

  mount(s: DerbyState): void {
    const { scene } = this;
    const rig = lightRig(scene, 'morning', { area: 17, at: new THREE.Vector3(-9, 1, -14), sky: false });
    const p = RIGS.morning;
    scene.add(skyDome([0xfff0cc, 0xcfe9e4, 0x74c0e8, 0x4a9cdc, 0x347cc4], new THREE.Vector3(...p.sun), p.sunColor, p.sunSize, 0.11));
    scene.fog = new THREE.Fog(0xd0e6ea, 62, 400);
    rig.hemi.intensity = 1.25; rig.fill.intensity = 0.9;
    // The tall posts on the pier are what make the shadows worth seeing: keep the sun off to the right.
    rig.key.position.copy(rig.key.target.position).add(new THREE.Vector3(18, 21, -14));
    this.water = makeWater({ w: 420, d: 300, x: 0, z: -148, sun: new THREE.Vector3(...p.sun), deep: 0x0e5a7c, shallow: 0x35b4b4, sunColor: 0xffe0a0, sky: 0xc4e4ec, alpha: 1 }); scene.add(this.water);
    this.clouds = new Clouds([[-58, 30, 0.5], [-12, 33, 0.7], [52, 28, 0.45], [98, 34, 0.6], [-110, 36, 0.55], [20, 21, 0.3]], -150, 150, 0.62, 0xffffff); scene.add(this.clouds);
    this.buildTown(); this.buildMoles(); this.buildPier(); this.buildSails();
    this.syncState(s);
  }
  syncState(s: DerbyState): void { this.crowd.visible = s.festive; this.rivals.visible = s.rivals; }

  private buildTown(): void {
    const { scene } = this, r = rng(4), bell = (x: number, c: number, w: number, h: number) => h * Math.exp(-(((x - c) / w) ** 2));
    // Oreum cones behind, groves and roofs in front; the land runs out where the red lighthouse stands.
    const far = ridge((x) => bell(x, 4, 13, 12.5) + bell(x, 24, 9, 6.5) + bell(x, -22, 15, 8), 110, 22, sx(96, 150) - 4, -78, 0x5f9c90, 0xa6ccb0, 11);
    const near = ridge((x) => (bell(x, -8, 9.5, 6.4) + bell(x, 10, 8, 3.6) + 1.5) * smooth(x, 27, 19), 62, 14, sx(120, 104), -59, 0x4e8a58, 0xa8c878, 6);
    scene.add(far, near);
    const walls = new Boxes(), trees = new Boxes(), roofs: THREE.BufferGeometry[] = [], tint: number[] = [];
    const colors = [0xe2603c, 0x3a7fb4, 0xe8943a, 0x4c9c8c, 0xc44c46, 0x4a6fa8, 0xe0a044];
    const house = (x: number, y: number, w: number, h: number, i: number) => {
      const d = QUAY + 4 + (110 - y) * 1.1, m = (d / F) * K, ww = w * m, hh = h * m, cx = sx(x + w / 2, d), base = Math.max(sy(111, QUAY), sy(y, d) - 0.1), dd = 1.7;
      walls.add(cx, base + hh / 2, -d * K, ww, hh, dd, 0xf6ecd6);
      for (let k = 0; k < Math.floor(ww / 0.75); k++) walls.add(cx - ww / 2 + 0.5 + k * 0.75, base + hh * 0.55, -d * K + dd / 2, 0.34, 0.34, 0.06, k % 3 === 1 ? 0xffd890 : 0x3f7488);
      const g = new THREE.CylinderGeometry(0.01, 1, 1, 4, 1).rotateY(Math.PI / 4).scale((ww + 0.4) / Math.SQRT2, 0.75, (dd + 0.5) / Math.SQRT2).toNonIndexed();
      g.computeVertexNormals(); roofs.push(put(g, cx, base + hh + 0.37, -d * K)); for (let k = 0; k < g.attributes.position.count; k++) tint.push(...new THREE.Color(colors[i % 7]).toArray());
    };
    [[2, 105, 17, 9], [23, 103, 14, 8], [41, 106, 19, 11], [64, 104, 13, 7], [81, 107, 17, 10], [102, 105, 15, 8], [121, 108, 18, 11], [143, 107, 13, 7], [160, 109, 16, 8], [-14, 107, 14, 9], [32, 99, 13, 7], [92, 99, 13, 7], [55, 97, 11, 6]].forEach(([x, y, w, h], i) => house(x, y, w, h, i));
    // The market hall, and the quay it all stands on.
    const m = (QUAY + 6) / F * K, hx = sx(199, QUAY + 6), top = sy(111, QUAY);
    walls.add(hx, top + 1.2, -(QUAY + 6) * K, 34 * m, 2.4, 2.4, 0xeadfca);
    for (let k = 0; k < 4; k++) walls.add(hx - 2.2 + k * 1.45, top + 0.75, -(QUAY + 6) * K + 1.22, 1.05, 1.5, 0.08, 0x54636e).add(hx - 2.2 + k * 1.45, top + 1.55, -(QUAY + 6) * K + 1.35, 1.15, 0.3, 0.3, 0xe2603c);
    for (const s of [-1, 1]) walls.add(hx, top + 2.75, -(QUAY + 6) * K + s * 0.68, 38 * m, 0.14, 1.6, 0x3f8ab8, [s * 0.5, 0, 0]);
    const x0 = sx(-60, QUAY), x1 = sx(226, QUAY), stone = tex(makeCanvas(64, 32, (c) => {
      const q = rng(8); for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) { c.fillStyle = ['#6e6a74', '#5a5660', '#7c7680', '#4e4a56'][Math.floor(q() * 4)]; c.fillRect(x * 8 - (y % 2) * 4, y * 8, 7, 7); c.fillStyle = '#2f2c38'; c.fillRect(x * 8 - (y % 2) * 4 + 7, y * 8, 1, 8); c.fillRect(x * 8 - (y % 2) * 4, y * 8 + 7, 8, 1); }
    }), { repeat: [16, 1] });
    const cap = flat(0xd8ccb4), face = new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95 });
    const quay = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, top + 1, 9), [face, face, cap, cap, face, face]); quay.position.set((x0 + x1) / 2, (top - 1) / 2, -(QUAY * K) - 4.5); scene.add(quay);
    // Tangerine groves on the slope.
    for (let i = 0; i < 90; i++) { const x = -39 + r() * 34, d = 98 + r() * 16, s = 0.5 + r() * 0.5, y = top + 0.5 + (d - 98) * 0.15 * smooth(x, -4, -16); trees.add(x, y, -d * K, s * 1.2, s, s, [0x3f7c4c, 0x5a9a56, 0x72ac5c][i % 3]); if (i % 2) trees.add(x + 0.2, y + s * 0.3, -d * K + s * 0.5, 0.17, 0.17, 0.1, 0xffa03c, [0, 0, 0], 1.3); }
    const rg = merged(roofs); rg.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    scene.add(walls.mesh(), trees.mesh(), new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
    // Fishing boats along the quay, bow to the open water.
    [[26, 5, 0.95], [82, 3, 1.25], [136, 4, 0.95], [187, 6, 0.75]].forEach(([x, level, k], i) => { const b = boatHull(boat(level)); b.scale.setScalar(k); b.position.set(sx(x, QUAY - 4 - (i % 2) * 2), 0, -(QUAY - 4 - (i % 2) * 2) * K); scene.add(b); this.moored.push({ o: b, ph: i * 1.7 }); });
  }

  private buildMoles(): void {
    const { scene } = this, r = rng(17);
    // A tetrapod: four stubby legs, thrown down any way up.
    const legs = [[0, 1, 0], [0.94, -0.33, 0], [-0.47, -0.33, 0.82], [-0.47, -0.33, -0.82]].map(([x, y, z]) => { const d = new THREE.Vector3(x, y, z), g = new THREE.CylinderGeometry(0.15, 0.25, 0.72, 6).translate(0, 0.36, 0); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); });
    const pods: [number, number, number][] = [], walk = new Boxes();
    const mole = (a: [number, number], b: [number, number]) => { // screen column and depth of both ends
      const p = new THREE.Vector2(sx(a[0], a[1]), -a[1] * K), q = new THREE.Vector2(sx(b[0], b[1]), -b[1] * K), len = p.distanceTo(q), ang = -Math.atan2(q.y - p.y, q.x - p.x);
      walk.add((p.x + q.x) / 2, 0.55, (p.y + q.y) / 2 - 0.9, len, 1.9, 1.5, 0xc4bcb0, [0, ang, 0]).add((p.x + q.x) / 2, 1.62, (p.y + q.y) / 2 - 1.5, len, 0.5, 0.24, 0xe8dcc6, [0, ang, 0]);
      for (let u = 0; u < len; u += 0.42) for (let k = 0; k < 3; k++) { const f = u / len; pods.push([p.x + (q.x - p.x) * f + (r() - 0.5) * 0.3, 1.15 - k * 0.5 + (r() - 0.5) * 0.2, p.y + (q.y - p.y) * f - 0.1 + k * 0.42]); }
    };
    mole([224, 92], [271, 92]); mole([350, 94], [560, 82]);
    const mesh = new THREE.InstancedMesh(merged(legs), new THREE.MeshStandardMaterial({ map: tex(speckle(['#c4bcb0', '#dcd2c2', '#aaa39c', '#e8dfce'], 32, 6, 0.4)), roughness: 0.95 }), pods.length);
    const M = new THREE.Matrix4(), e = new THREE.Euler(), Q = new THREE.Quaternion(), c = new THREE.Color();
    pods.forEach(([x, y, z], i) => { mesh.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), new THREE.Vector3(1, 1, 1))); mesh.setColorAt(i, c.setScalar(y < 0.35 ? 0.55 : 0.85 + r() * 0.2)); });
    scene.add(mesh, walk.mesh());
    const tower = (x: number, d: number, h: number, body: number) => {
      const g = new THREE.Group(), paint = flat(body, 0.55), white = flat(0xf6eedc), cyl = (r0: number, r1: number, hh: number, y: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, hh, 14), m); o.position.y = y; g.add(o); };
      cyl(1.5, 1.6, 0.9, 1.7, white); cyl(0.52, 0.88, h, 2.1 + h / 2, paint); cyl(0.86, 0.7, 0.28, 2.2 + h, white); cyl(0.42, 0.42, 0.8, 2.7 + h, lit(0xffe09a, 1.7)); cyl(0.05, 0.62, 0.5, 3.35 + h, paint); cyl(0.03, 0.03, 0.7, 3.9 + h, flat(0x2c2838));
      const win = new Boxes(); for (const y of [0.3, 0.62]) win.add(-0.05, 2.1 + h * y, 0.76 - y * 0.12, 0.2, 0.34, 0.2, 0x35566a); win.add(0, 2.6, 0.82, 0.42, 0.9, 0.2, 0x3a3440); g.add(win.mesh());
      const l = halo(0xffe0a0, 3.4, 0.5); l.position.y = 2.7 + h; g.add(l); this.lamps.push(l);
      g.position.set(sx(x, d), 0, -d * K); scene.add(g);
    };
    tower(260, 94, 5.2, 0xd8402f); tower(364, 95, 5.5, 0xf8f2e2);
  }

  private buildPier(): void {
    const g = new THREE.Group(); g.position.set(X0 * K, 0, -D0 * K); g.rotation.y = YAW; this.scene.add(g); // local x runs out along the cast, local -z away from the viewer
    const x0 = -44, len = PIER.end - x0, wide = PIER.far - PIER.near;
    const concrete = makeCanvas(len * 8, Math.round(wide * 8), (c, w, h) => {
      const r = rng(3);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const mx = x / 8, mz = y / 8, slab = Math.floor(mx / 3) * 7 + Math.floor(mz / 2.9), edge = Math.min(mz, wide - mz, len - mx), n = r();
        c.fillStyle = edge < 0.12 ? '#fff0cc' : edge < 0.56 ? (Math.floor((mx + mz) / 1.1) % 2 ? '#eebc38' : '#413e4a') : mx % 3 < 0.13 || Math.abs((mz % 2.9)) < 0.13 ? '#8d7f74' : n > 0.93 ? '#a5937f' : slab % 3 === 0 ? '#cdb99c' : slab % 3 === 1 ? '#c2ae92' : '#d2c0a4';
        c.fillRect(x, y, 1, 1);
      }
      for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(96,82,74,0.16)'; c.fillRect(r() * w, r() * h, 6 + r() * 22, 3 + r() * 8); } // old puddle marks
    });
    const blocks = tex(makeCanvas(96, 48, (c) => {
      const r = rng(5), cols = ['#5e5a68', '#514d5c', '#464250', '#6a6472'];
      for (let row = 0; row < 6; row++) for (let i = -1; i < 7; i++) {
        const x = i * 16 + (row % 2) * 8, y = row * 8; c.fillStyle = cols[Math.floor(r() * 4)]; c.fillRect(x, y, 16, 8); c.fillStyle = '#817a88'; c.fillRect(x, y, 15, 1); c.fillStyle = '#28253a'; c.fillRect(x + 15, y, 1, 8); c.fillRect(x, y + 7, 16, 1);
        for (let k = 0; k < 8; k++) { c.fillStyle = r() < 0.5 ? '#3a3644' : '#767080'; c.fillRect(x + 1 + r() * 12, y + 1 + r() * 5, 1, 1); }
      }
      for (let x = 0; x < 96; x++) { const n = 3 + r() * 9; for (let y = 0; y < n; y++) { c.fillStyle = r() < 0.5 ? '#4c7a54' : '#35604c'; c.fillRect(x, 47 - y, 1, 1); } }
    }), { repeat: [len / 9, 1] });
    const top = new THREE.MeshStandardMaterial({ map: tex(concrete), roughness: 0.92 }), side = new THREE.MeshStandardMaterial({ map: blocks, roughness: 0.9, emissive: 0xffffff, emissiveMap: blocks, emissiveIntensity: 0.2 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(len * K, (DECK + 1.6) * K, wide * K), [side, side, top, side, side, side]);
    body.position.set(((x0 + PIER.end) / 2) * K, ((DECK - 1.6) / 2) * K, 0); body.castShadow = body.receiveShadow = true; g.add(body);
    // Tyres, ladder and bollards along the near face.
    const rubber = flat(0x23212e, 0.95), rope = new Boxes(), near = -PIER.near * K;
    for (const x of [-2.4, -6.2, -10, -13.8]) { const o = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.1, 7, 14), rubber); o.position.set(x * K, 1.05 * K, near + 0.07); o.castShadow = true; g.add(o); rope.add(x * K, 1.72 * K, near + 0.03, 0.05, 0.4, 0.05, 0xd8c8a0); }
    for (const dx of [-0.28, 0.28]) rope.add((-0.2 + dx) * K, 1.05 * K, near + 0.08, 0.06, 2.5 * K, 0.06, 0xe07038);
    for (let i = 0; i < 5; i++) rope.add(-0.2 * K, (0.1 + i * 0.45) * K, near + 0.08, 0.3, 0.05, 0.05, 0xf09a58);
    for (const [x, z] of [[-1.25, 3.1], [-9.6, 3.1], [-0.9, -3.3], [-14, -3.3]]) { rope.add(x * K, (DECK + 0.42) * K, z * K, 0.36, 0.42, 0.36, 0xd84f30).add(x * K, (DECK + 0.92) * K, z * K, 0.48, 0.14, 0.48, 0xff8a60); }
    g.add(rope.mesh());
    // Shadows of whoever stands on the deck in Phaser.
    const ghost = shadowOnly(), man = (x: number, z: number) => put(new THREE.CylinderGeometry(0.2, 0.17, 1.4, 7), x * K, DECK * K + 0.7, -z * K), stick = (x: number, z: number, h: number) => put(new THREE.CylinderGeometry(0.035, 0.035, h * K, 5), x * K, (DECK + h / 2) * K, -z * K);
    const fixed = new THREE.Mesh(merged([man(0, 0), stick(1.05, 4, 8.6)]), ghost);
    this.crowd = new THREE.Mesh(merged([...FANS.map(([x, z]) => man(x, z)), ...POLES.map((x) => stick(x, 4, 9.6))]), ghost);
    this.rivals = new THREE.Mesh(merged(RIVAL_SPOTS.map(([x, z]) => man(x, z))), ghost);
    fixed.castShadow = this.crowd.castShadow = this.rivals.castShadow = true; g.add(fixed, this.crowd, this.rivals);
  }

  /** Yachts out past the lighthouses. */
  private buildSails(): void {
    const cloth = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xfff0dc, emissiveIntensity: 0.35 });
    [[-6, 116, 1.0, 0.24, 0xe2603c], [14, 150, 1.2, -0.18, 0x2f7fb0], [44, 128, 1.0, 0.2, 0xf0b63c], [70, 170, 1.3, -0.16, 0x3f9c80]].forEach(([x, d, k, v, c], i) => {
      const g = new THREE.Group(), dir = Math.sign(v);
      const tri = (a: [number, number], b: [number, number], e: [number, number]) => { const s = new THREE.Shape([a, b, e].map(([p, q]) => new THREE.Vector2(p * dir, q))); return new THREE.Mesh(new THREE.ShapeGeometry(s), cloth); };
      const hull = new Boxes().add(0, 0.18, 0, 3, 0.5, 0.8, 0xf8f2e6).add(0, 0.36, 0, 3.1, 0.12, 0.86, c).add(1.6 * dir, 0.24, 0, 0.5, 0.36, 0.4, 0xf8f2e6).add(0.2 * dir, 2.6, 0, 0.07, 4.6, 0.07, 0x7a5a48);
      const jib = tri([0.32, 0.7], [1.8, 0.6], [0.24, 4.3]); (jib.material as THREE.Material) = cloth.clone(); (jib.material as THREE.MeshStandardMaterial).color.set(c);
      g.add(hull.mesh(), tri([0.1, 0.8], [-1.6, 0.8], [0.1, 4.8]), jib);
      g.scale.setScalar(k); g.position.set(x, 0, -d * K); this.scene.add(g); this.sails.push({ o: g, x, v, ph: i });
    });
  }

  update(dt: number, v: PhaserView): void {
    this.t += dt; const t = this.t, sway = v.reducedMotion ? 0.3 : 1;
    this.camera.frame(v);
    waterTime(this.water, t * sway); this.clouds.tick(dt * sway);
    for (const s of this.sails) { s.x += s.v * dt * sway; if (Math.abs(s.x) > 86) s.x = -Math.sign(s.v) * 86; s.o.position.x = s.x; s.o.rotation.z = Math.sin(t * 0.7 + s.ph) * 0.04 * sway - Math.sign(s.v) * 0.05; }
    for (const m of this.moored) { m.o.position.y = Math.sin(t * 1.1 + m.ph) * 0.05 * sway; m.o.rotation.z = Math.sin(t * 0.8 + m.ph) * 0.02 * sway; }
    this.lamps.forEach((l, i) => { l.material.opacity = 0.32 + 0.3 * Math.max(0, Math.sin(t * 1.4 + i * 2)) ** 3; });
  }
  dispose(): void { /* everything hangs off the scene */ }
}
