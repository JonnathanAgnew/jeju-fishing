// The Special Orders board at the end of the pier, sun going down behind it. Cork and driftwood are solid;
// the pinned notes stay Phaser on the plane z = 0, just in front of the cork, with their words over them.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { BOARD, corkCanvas } from '../../ui/orders/boardArt';
import { boat, makeCanvas, rng } from '../art/sprites';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { boatHull, deck, Embers, type Grade, halo, Lantern, lightRig, makeWater, piling, RIGS, skyDome, tex, U, waterTime, wire } from '../kit3d';
import { WindowCamera } from '../windowCamera';
import { basalt, Boxes, Clouds, type Column, merged, put, ridge } from './shared';

export interface OrdersState { /** How far the board is knocked, world px. */ jolt(): { x: number; y: number } }

const OX = 240, DECK = 246, EYE_Y = 6, EYE_Z = 20;
const px = (x: number) => (x - OX) * U, py = (y: number) => (DECK - y) * U;

export class OrdersBackdrop3D implements Backdrop3D<OrdersState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, DECK, 2, 420);
  readonly grade: Grade = { ...RIGS.sunset.grade, focus: 0.5, blur: 0.5, bloom: 0.5 };
  private s!: OrdersState;
  private board = new THREE.Group();
  private water!: Reflector;
  private clouds!: Clouds;
  private lamps: Lantern[] = [];
  private flies!: Embers;
  private moored!: THREE.Object3D;
  private t = 0;

  mount(s: OrdersState): void {
    this.s = s;
    const { scene } = this, p = RIGS.sunset, sun = new THREE.Vector3(-13.4, 1.9, -20);
    const rig = lightRig(scene, 'sunset', { area: 19, at: new THREE.Vector3(0, 5, 0), sky: false });
    // The sun is behind on the left; the board's face gets the warm light bouncing off the shore, raking from upper left.
    rig.key.position.set(-17, 20, 17); rig.key.intensity = 2.5; rig.key.color.set(0xffc890); rig.hemi.intensity = 1.05; rig.fill.intensity = 0.5;
    scene.add(skyDome(p.sky, sun, p.sunColor, 0.0015, 0.5));
    this.water = makeWater({ w: 420, d: 300, x: 0, z: -158, sun, ...p.water, alpha: 1 }); this.water.position.y = -2.2; scene.add(this.water);
    this.clouds = new Clouds([[-62, 34, 0.4], [-20, 44, 0.5], [50, 36, 0.45], [86, 46, 0.35], [-96, 48, 0.4]], -160, 130, 0.6, 0xffb48c); scene.add(this.clouds);
    scene.add(ridge((x) => 15 * Math.exp(-((x / 26) ** 2)) + 6 * Math.exp(-(((x + 34) / 14) ** 2)), 130, 26, 104, -130, 0x4a3260, 0xb0708c, 14).translateY(-2.4));
    const r = rng(5), rocks: Column[] = [];
    for (let i = 0; i < 60; i++) { const a = i * 0.21; rocks.push({ x: 33 + a + (i % 3) * 0.5, z: -34 - (i % 5) * 1.1, top: -2.2 + 1 + a * 0.42 + r() * 1.1, bottom: -4, r: 0.72 }); }
    scene.add(basalt(rocks, [new THREE.MeshStandardMaterial({ color: 0x5c4a64, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0xb08a80, roughness: 1 })]));
    this.buildPier(); this.buildBoard();
    this.flies = new Embers(26, { x: [-16, 16], y: [0.4, 9], z: [-5, 3] }, [0xffd890, 0xffb060], 0.02, 0.05); scene.add(this.flies);
  }
  syncState(s: OrdersState): void { this.s = s; }

  private buildPier(): void {
    const { scene } = this;
    scene.add(deck(-24, 24, -5.5, 6.5, 0, 3));
    for (const x of [-17.5, -8.5, 8.5, 17.5]) scene.add(piling(x, -5.6, 1.7, -4));
    const rope = (a: number, b: number) => scene.add(wire(new THREE.Vector3(a, 1.3, -5.6), new THREE.Vector3(b, 1.3, -5.6), 0.35).mesh);
    rope(-17.5, -8.5); rope(8.5, 17.5); rope(-26, -17.5); rope(17.5, 26);
    // Fish boxes and a pot stack at the edges of the view.
    const b = new Boxes(); [[-14.4, 0.42, 1.2, 1.5, 0.84, 1, 0x4f8fa8], [-14.2, 1.16, 1.2, 1.3, 0.6, 0.9, 0xd8a060], [14.6, 0.4, 1.4, 1.5, 0.8, 1, 0xc05a48], [12.9, 0.36, 0.8, 1, 0.72, 0.8, 0xc89858]].forEach(([x, y, z, w, h, d, c]) => b.add(x, y, z, w, h, d, c).add(x, y + h / 2 - 0.05, z, w + 0.06, 0.1, d + 0.06, 0xf0d8b0));
    scene.add(b.mesh());
    this.moored = boatHull(boat(3)); this.moored.scale.setScalar(1.25); this.moored.position.set(23, -2.2, -14); scene.add(this.moored);
    [-15.2, 15.1].forEach((x, i) => { // a lantern post on either side of the board
      scene.add(new Boxes().add(x + (i ? 0.9 : -0.9), 6, -0.9, 0.3, 12.4, 0.3, 0x5a4030).add(x + (i ? 0.2 : -0.2), 11.6, -0.9, 1.6, 0.2, 0.2, 0x6a4c38).mesh());
      const l = new Lantern(x, 11.4, -0.9, 9, 10); l.scale.setScalar(1.25); this.lamps.push(l); scene.add(l);
    });
  }

  private buildBoard(): void {
    const g = this.board, { x, y, w, h } = BOARD; this.scene.add(g);
    const cork = corkCanvas(), map = tex(cork), bump = tex(cork, { smooth: true }); bump.colorSpace = THREE.NoColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry((w - 8) * U, (h - 8) * U), new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 3, roughness: 1, color: 0xffeedd, emissive: 0x4a2c18, emissiveIntensity: 0.5 }));
    face.position.set(px(x + w / 2), py(y + h / 2), -0.04); face.receiveShadow = true; g.add(face);
    // Driftwood beams: slightly bent, bleached, split.
    const grain = tex(makeCanvas(128, 32, (c) => {
      const r = rng(8), tone = ['#a08e78', '#b6a488', '#c4b296', '#8c7a66', '#d6c6a8'];
      for (let j = 0; j < 32; j++) { let k = Math.floor(r() * 5); for (let i = 0; i < 128; i++) { if (r() < 0.1) k = Math.floor(r() * 5); c.fillStyle = tone[k]; c.fillRect(i, j, 1, 1); } }
      for (let i = 0; i < 16; i++) { c.fillStyle = '#54463c'; c.fillRect(r() * 128, Math.floor(r() * 32), 8 + r() * 26, 1); }
    }), { repeat: [2, 1] });
    const parts: THREE.BufferGeometry[] = [];
    const beam = (x0: number, y0: number, x1: number, y1: number, rad: number, z: number, seed: number) => {
      const len = Math.hypot(x1 - x0, y1 - y0), geo = new THREE.CylinderGeometry(rad, rad * 1.06, len, 9, 14).toNonIndexed(), p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const v = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(v * 1.3 + seed) * 0.05 + Math.sin(a * 3 + v * 0.8 + seed) * 0.06; p.setX(i, p.getX(i) * k + Math.sin(v * 0.6 + seed) * 0.035); p.setZ(i, p.getZ(i) * k); }
      const uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len * 0.12, uv.getX(i) * 1.5);
      parts.push(put(geo, (x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2));
    };
    const L = px(x + 4.5), R = px(x + w - 4.5), T = py(y + 4.5), B = py(y + h - 4.5);
    beam(L, B - 0.2, L, T + 0.2, 0.3, 0.02, 1); beam(R, B - 0.2, R, T + 0.2, 0.3, 0.02, 2); beam(L - 0.7, T, R + 0.7, T, 0.31, 0.16, 3); beam(L - 0.55, B, R + 0.55, B, 0.31, 0.16, 4);
    for (const q of [75.5, 405.5]) beam(px(q), -0.3, px(q), B + 1, 0.36, -0.42, q);
    const wood = new THREE.Mesh(merged(parts), new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 2, roughness: 0.95, flatShading: true }));
    wood.castShadow = wood.receiveShadow = true; g.add(wood);
    const cord = new THREE.MeshStandardMaterial({ color: 0xd8b878, roughness: 1 }), ties: THREE.BufferGeometry[] = [];
    for (const cx of [L, R]) for (const cy of [T, B]) for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) ties.push(put(new THREE.TorusGeometry(0.4, 0.07, 5, 14).rotateX(Math.PI / 2).scale(0.92, 1, 0.92), cx + k * 0.1 * s, cy + k * 0.1, 0.1, 0, 0, s * Math.PI / 4));
    const lash = new THREE.Mesh(merged(ties), cord); lash.castShadow = true; g.add(lash);
    // A scrap of net and two glass floats off the right-hand corner.
    const nx = R + 0.62, net: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) net.push(put(new THREE.BoxGeometry(0.03, 3.6, 0.03), nx + 0.1 + i * 0.1, T - 1.9, 0.3, 0, 0, s * (0.18 + i * 0.02)));
    const mesh = new THREE.Mesh(merged(net), new THREE.MeshStandardMaterial({ color: 0x4c8088, roughness: 1 })); mesh.castShadow = true; g.add(mesh);
    for (const [fx, fy, rad, c] of [[nx + 0.1, T - 3.9, 0.46, 0x3fae98], [nx + 0.45, T - 4.7, 0.34, 0x5a90d0]]) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 10), new THREE.MeshStandardMaterial({ color: c, roughness: 0.12, metalness: 0.1, emissive: c, emissiveIntensity: 0.25 })); f.position.set(fx, fy, 0.45); f.castShadow = true; g.add(f);
      const o = halo(c, rad * 3.4, 0.16); o.position.copy(f.position); g.add(o);
    }
  }

  update(dt: number, v: PhaserView): void {
    const calm = v.reducedMotion ? 0.3 : 1; this.t += dt * calm;
    this.camera.eye.set(v.reducedMotion ? 0 : v.look.x * 0.5, EYE_Y + (v.y + v.h / 2 - DECK) * U, EYE_Z); this.camera.frame(v);
    const j = this.s.jolt(); this.board.position.set(j.x * U, -j.y * U, 0);
    waterTime(this.water, this.t); this.clouds.tick(dt * calm); this.lamps.forEach((l, i) => l.tick(this.t, i * 2));
    this.moored.position.y = -2.2 + Math.sin(this.t * 1.1) * 0.06; this.moored.rotation.z = Math.sin(this.t * 0.8) * 0.02;
  }
  tickPoints(size: number): void { this.flies.tick(this.t, size); }
  dispose(): void { /* everything hangs off the scene */ }
}
