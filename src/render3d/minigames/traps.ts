// Winching up the pots: a misty dawn over the water, and the water cut open below it. The cut is the game
// plane (z = 0): the waterline, the stepped seabed and the deck's front edge sit where dawnArt has them.
// Rope, winch, pots, catch, the waterline itself and the front grass stay Phaser.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { COBBLES, DECK_END, DECK_FRONT, DECK_Y, GRASS, POSTS, SEA, seabedY } from '../../ui/traps/dawnArt';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { coral, hallasan, seongsan } from '../art/backdrops';
import { type Canvas, fromRows, makeCanvas, puff, rng, speckle } from '../art/sprites';
import { deck, Embers, type Grade, Lantern, lightRig, makeWater, pixTex, RIGS, skyDome, tex, U, waterTime, wood } from '../kit3d';
import { WindowCamera } from '../windowCamera';
import { basalt, basaltSide, Boxes, CRUST, type Column, type Plant, plants, put, ridge, SeaLook, shadowOnly, Shoal, smooth } from './shared';

const OX = 240, EYE_Y = 3.3, EYE_Z = 16;
const px = (x: number) => (x - OX) * U, py = (y: number) => (SEA - y) * U;
const TOP = py(DECK_FRONT);
/** How far back the deck runs, so its far edge shows at DECK_Y. */
const DEEP = EYE_Z * ((EYE_Y - TOP) / (EYE_Y - py(DECK_Y)) - 1);

export class TrapBackdrop3D implements Backdrop3D<void> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, SEA, 2, 420);
  readonly grade: Grade = { ...RIGS.morning.grade, focus: 0.45, blur: 0.4, bloom: 0.42, exposure: 0.98 };
  private sea = new SeaLook([[0, 0x78d4bc], [3, 0x3aa49c], [7, 0x1c7484], [12, 0x104e66]], 0.125, 15, 0xfff0c4);
  private water!: Reflector;
  private mist: { s: THREE.Sprite; v: number; ph: number }[] = [];
  private lamp!: Lantern;
  private specks!: Embers;
  private shoal!: Shoal;
  private t = 0;

  mount(): void {
    const { scene, sea } = this;
    const rig = lightRig(scene, 'morning', { area: 19, at: new THREE.Vector3(0, -3, -4), sky: false });
    rig.key.position.set(15, 22, 6); rig.key.intensity = 3; rig.hemi.intensity = 1.5; rig.fill.intensity = 0.8;
    scene.fog = new THREE.Fog(0xe0d8d0, 34, 260);
    const sun = new THREE.Vector3(6.5, 1.55, -16);
    scene.add(skyDome([0xffe4b0, 0xf6d2b8, 0xb8c8d4, 0x7ca8c8, 0x5a8cb8], sun, 0xfff0cc, 0.0016, 0.12));
    // From z = 0 back, so the sea is sliced exactly along the game plane.
    this.water = makeWater({ w: 420, d: 300, x: 0, z: -150, sun, deep: 0x2c6e7c, shallow: 0x7cc0b0, sunColor: 0xffe6b0, sky: 0xe8dccc, alpha: 1, posts: POSTS.map((x) => [px(x + 3), -0.5, 0.2]) });
    scene.add(this.water, sea.back(-19, 110, 24), sea.rays(-9, 0.1, 90, 22), sea.rays(-4, 0.08, 80, 22), sea.rays(-0.8, 0.04, 70, 20));
    this.buildFar(); this.buildBed(); this.buildPier();
    this.specks = new Embers(70, { x: [-17, 17], y: [-10, -0.4], z: [-8, 0.5] }, [0xc8f0d8, 0x9cd8c4], 0.03, 0.035); scene.add(this.specks);
    const fish = fromRows(['..bb...', 'b.bbbb.', 'bbaaaab', 'b.aaaa.', '...a...'], { a: 0xc8ecdc, b: 0x4f9c98 }), map = pixTex(fish);
    this.shoal = new Shoal(fish, 16, sea.wet(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 })), { x: 4, y: -3.4, z: -5, rx: 9, ry: 0.5, secs: 50 }, 4); scene.add(this.shoal);
  }
  syncState(): void { /* nothing changes while the scene runs */ }

  private buildFar(): void {
    const { scene } = this;
    scene.add(ridge((x) => hallasan(x, 2, 72, 20), 170, 30, 22, -172, 0x8ea6b4, 0xc4d2d6, 20));
    scene.add(ridge((x) => Math.max(seongsan(x, 0, 9, 8.4), 1.2 - Math.abs(x) * 0.08), 34, 12, 62, -72, 0x5c8478, 0xb4c0a0, 8));
    // Sea stacks off the point.
    const r = rng(6), stacks: Column[] = [];
    for (const [cx, z, h] of [[2, -40, 4.2], [-4, -46, 2.6], [8, -52, 3]]) for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 1.7; stacks.push({ x: cx + Math.cos(a) * d, z: z + Math.sin(a) * d, top: h - d * 1.1 - r() * 0.8, bottom: -1, r: 0.5 }); }
    scene.add(basalt(stacks, [new THREE.MeshStandardMaterial({ map: tex(speckle(['#6a6276', '#544c60', '#7e768a', '#40394c'], 32, 9, 0.4)), roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x9aa88c, roughness: 1 })]));
    // Mist lying in banks on the water.
    const maps = [puff(5), puff(11), puff(23)].map((c) => tex(c, { smooth: true }));
    for (let i = 0; i < 11; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: maps[i % 3], color: 0xfff2dc, transparent: true, depthWrite: false, opacity: 0.3, fog: false }));
      const z = -9 - i * 5.5; s.scale.set(16 + i * 2.4, 2 + i * 0.28, 1); s.position.set(((i * 37) % 60) - 30, 0.7 + i * 0.06, z);
      scene.add(s); this.mist.push({ s, v: 0.22 + (i % 3) * 0.12, ph: i * 1.3 });
    }
  }

  private buildBed(): void {
    const { scene, sea } = this, r = rng(21);
    // The seabed goes through the game plane exactly at seabedY, then rolls a little on either side.
    const X0 = -36, X1 = 36, Z0 = -20, Z1 = 5.6, g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, 144, 60).rotateX(-Math.PI / 2), p = g.attributes.position as THREE.BufferAttribute;
    const top = (x: number, z: number) => py(seabedY(Math.max(-60, Math.min(540, x / U + OX)))) + (z < 0 ? smooth(-z, 0.5, 9) * (Math.sin(x * 0.42 + z * 0.3) * 0.7 + Math.sin(x * 0.9 - z * 0.6) * 0.3 + 0.5) : -z * 0.02);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (X0 + X1) / 2, z = p.getZ(i) + (Z0 + Z1) / 2; p.setXYZ(i, x, top(x, z), z); }
    g.computeVertexNormals();
    const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 8, p.getZ(i) / 8);
    const sand = makeCanvas(128, 128, (c) => {
      const q = rng(4);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        const w = (y + Math.sin((x / 128) * Math.PI * 4) * 3 + Math.sin((x / 128) * Math.PI * 10) * 1.2) % 8, v = q();
        c.fillStyle = v > 0.985 ? '#fff4d8' : v < 0.02 ? '#9a8e6c' : w < 1.4 ? '#f2e2b4' : w > 6.2 ? '#bfae82' : v > 0.6 ? '#dccb9c' : '#d4c292'; c.fillRect(x, y, 1, 1);
      }
    });
    const bed = new THREE.Mesh(g, sea.wet(new THREE.MeshStandardMaterial({ map: tex(sand, { repeat: [1, 1] }), color: 0x7fa49c, roughness: 1 }), { soak: 1 }));
    bed.receiveShadow = true; scene.add(bed);
    const side = sea.wet(new THREE.MeshStandardMaterial({ map: tex(basaltSide(), { repeat: [1, 1] }), color: 0xa8c4c4, roughness: 0.95 }), { tall: 6, soak: 0.6, extra: CRUST });
    const cap = sea.wet(new THREE.MeshStandardMaterial({ map: tex(speckle(['#8c9698', '#a8b0a8', '#76828a', '#c8808f', '#84ae66'], 32, 9, 0.5)), color: 0xa0c4c0, roughness: 0.95 }), { soak: 0.6 });
    const rocks: Column[] = [];
    const heap = (x: number, z: number, w: number, h: number) => { for (let a = -w; a <= w; a += 0.42) for (let b = 0; b <= w * 1.1; b += 0.38) { const e = Math.hypot(a / w, b / w - 0.4); if (e > 1) continue; const bx = x + a + (Math.round(b / 0.38) % 2) * 0.21, bz = z - b; rocks.push({ x: bx, z: bz, top: top(bx, bz) + h * (1 - e * e) + (r() - 0.5) * 0.18, bottom: -13, r: 0.25, tint: new THREE.Color(0xffffff).multiplyScalar(0.8 + r() * 0.3) }); } };
    for (const [x, w, h] of COBBLES) heap(px(x), -0.55, (w * U) * 1.15, h * U * 1.2);
    for (const [x, z, w, h] of [[-13, -7, 2.4, 3], [-6.5, -9, 2, 2.2], [1, -8, 2.6, 2.8], [7, -10, 3, 4], [13, -7, 2.6, 3.6], [18, -11, 3, 5], [-19, -10, 3, 4.4]]) heap(x, z, w, h);
    scene.add(basalt(rocks, [side, cap]));
    // Eelgrass on the same clumps as the 2D art, thinning out toward the back.
    const blade = (c0: string, c1: string, seed: number): Canvas => makeCanvas(18, 36, (c) => { const q = rng(seed); for (let i = 0; i < 7; i++) { const x0 = 2 + q() * 13, h = 18 + q() * 17, b = (q() - 0.5) * 7; for (let k = 0; k < h; k++) { const f = k / h; c.fillStyle = f > 0.76 ? c1 : f < 0.3 ? '#2d6a50' : c0; c.fillRect(Math.round(x0 + b * f * f), 35 - k, f < 0.6 ? 2 : 1, 1); } } });
    [blade('#3f8f5c', '#b4dc7c', 3), blade('#357c60', '#7cbc78', 8)].forEach((c, v) => {
      const list: Plant[] = [];
      GRASS.forEach(([cx, n], i) => { for (let k = 0; k < n / 2.4; k++) { const x = px(cx + (r() - 0.5) * 26), z = -0.35 - r() * 1.6; if ((i + k) % 2 === v) list.push({ x, y: top(x, z), z, k: 0.6 + r() * 0.4, flip: r() < 0.5 }); } });
      for (let i = 0; i < 26; i++) { const x = -18 + r() * 38, z = -3 - r() * 8; list.push({ x, y: top(x, z), z, k: 0.7 + r() * 0.6, flip: r() < 0.5 }); }
      const map = pixTex(c); scene.add(plants(c, list, sea.wet(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 }), { sway: 0.5 })));
    });
    const fan = coral(1), map = pixTex(fan), corals: Plant[] = [];
    for (const x of [-9, -1.4, 3.2, 6.4, 11.4, 14]) { const z = -1.6 - r() * 2.4; corals.push({ x, y: top(x, z), z, k: 0.55 + r() * 0.3, flip: r() < 0.5 }); }
    scene.add(plants(fan, corals, sea.wet(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 }), { sway: 0.2 })));
  }

  private buildPier(): void {
    const { scene, sea } = this, x1 = px(DECK_END), x0 = -19;
    scene.add(deck(x0, x1, -DEEP, 0, TOP, 4));
    const trim = new Boxes().add((x0 + x1) / 2, TOP - 0.2, 0.02, x1 - x0, 0.34, 0.14, 0x7a6054);
    for (let x = 14; x < DECK_END; x += 46) trim.add(px(x + 1), TOP - 0.18, 0.1, 0.12, 0.12, 0.04, 0xd8c8a8);
    // Crates, a coil and a tyre at the back of the deck, clear of where the pots land.
    trim.add(-14.4, TOP + 0.4, -DEEP + 0.7, 1.1, 0.8, 0.8, 0xa8784a).add(-14.2, TOP + 1.05, -DEEP + 0.7, 0.8, 0.5, 0.6, 0x3f8fae);
    scene.add(trim.mesh());
    const legs = new Boxes(), back = new Boxes(), bottom = -9;
    for (const x of POSTS) { legs.add(px(x + 3), (TOP + bottom) / 2, -0.5, 0.36, TOP - bottom, 0.36, 0x8a705e); back.add(px(x + 3) - 0.6, (TOP + bottom) / 2, -DEEP + 0.6, 0.36, TOP - bottom, 0.36, 0x6c584e); }
    const bark = () => sea.wet(new THREE.MeshStandardMaterial({ map: wood([1, 6]).map, color: 0x9cb0a4, roughness: 1 }), { extra: `
          float weed = step(0.62, vnoise(floor(vWet.xy * 14.0) / 3.0)) * smoothstep(0.1, -0.6, vWet.y);
          cw = mix(cw, vec3(0.10, 0.26, 0.14), weed * 0.8);
          cw = mix(cw, vec3(0.62, 0.66, 0.54), step(0.72, hash21(floor(vWet.xy * 16.0))) * smoothstep(-1.9, -0.4, vWet.y) * step(vWet.y, 0.1) * 0.8);` });
    scene.add(legs.mesh(bark()), back.mesh(bark()));
    this.lamp = new Lantern(-11.2, TOP + 3.1, -DEEP + 0.3, 7, 8); scene.add(this.lamp);
    scene.add(new Boxes().add(-11.6, TOP + 1.6, -DEEP + 0.3, 0.16, 3.3, 0.16, 0x5a4238).add(-11.4, TOP + 3.2, -DEEP + 0.3, 0.6, 0.12, 0.12, 0x5a4238).mesh());
    // The fisher and the winch mast, which Phaser draws.
    const fisher = new THREE.Mesh(put(new THREE.CylinderGeometry(0.34, 0.3, 2.3, 7), -15.6, TOP + 1.15, -4), shadowOnly()), mast = new THREE.Mesh(put(new THREE.BoxGeometry(0.4, 4.6, 0.4), px(75) * (EYE_Z + DEEP - 0.4) / EYE_Z, TOP + 2.3, -DEEP + 0.4), shadowOnly());
    fisher.castShadow = mast.castShadow = true; scene.add(fisher, mast);
  }

  update(dt: number, v: PhaserView): void {
    const calm = v.reducedMotion ? 0.35 : 1;
    this.t += dt * calm; this.sea.tick(dt * calm);
    this.camera.eye.set(0, EYE_Y + (v.y + v.h / 2 - SEA) * U, EYE_Z); this.camera.frame(v);
    waterTime(this.water, this.t); this.shoal.tick(this.t); this.lamp.tick(this.t, 0);
    for (const m of this.mist) { m.s.position.x += m.v * dt * calm; if (m.s.position.x > 44) m.s.position.x = -44; m.s.material.opacity = 0.13 + Math.sin(this.t * 0.3 + m.ph) * 0.05; }
  }
  tickPoints(size: number): void { this.specks.tick(this.t, size); }
  dispose(): void { /* everything hangs off the scene */ }
}
