// Two sets seen from straight above, lined up to the pixel with Phaser (WindowCamera): the boat deck under
// Pack the Cooler, and the navigator's desk under the Fish Journal. The game plane z = 0 is the top of the
// cooler, the tray and the book; the wood lies D below it, so their sides and shadows are real.
import * as THREE from 'three';
import { NOISE } from '../art/glsl';
import { DARKWOOD } from '../art/backdrops';
import { makeCanvas, planks, rng } from '../art/sprites';
import type { PhaserView } from '../backdrop';
import { box, contactShadow, flat, halo, lightRig, lit, RIGS, tex, U, wire } from '../kit3d';
import { ScreenSet } from './base';
import { WindowCamera } from '../windowCamera';

export interface Rect { x: number; y: number; w: number; h: number }

abstract class TopSet<S> extends ScreenSet<S> {
  override readonly camera = new WindowCamera(240, 135);
  /** Build in here with y up off the wood (viewer side) and z down the screen; y = 0 is the wood itself. */
  protected floor = new THREE.Group();
  constructor(rig: 'sunset' | 'night', protected D: number) {
    super(rig);
    this.floor.rotation.x = Math.PI / 2; this.floor.position.z = -D;
    this.scene.add(this.floor);
  }
  protected X(px: number): number { return (px - 240) * U; }
  protected Z(py: number): number { return (py - 135) * U; }
  /** A box whose footprint is a Phaser rectangle, from height y0 to y1 above the wood. */
  protected slab(r: Rect, y0: number, y1: number, mat: THREE.Material | THREE.Material[]): THREE.Mesh {
    const m = box(r.w * U, y1 - y0, r.h * U, mat, this.X(r.x + r.w / 2), (y0 + y1) / 2, this.Z(r.y + r.h / 2));
    this.floor.add(m); return m;
  }
  protected sun(from: [number, number, number], area = 18): void {
    const k = this.rig.key; k.position.set(...from).normalize().multiplyScalar(area * 1.5); k.target.position.set(0, 0, 0);
    this.rig.hemi.position.set(0, 0, 1); this.rig.fill.position.set(0, 2, 16);
  }
  protected look(v: PhaserView, eyeY: number, sway = 1): void {
    const calm = v.reducedMotion ? 0 : 1;
    this.camera.eye.set(v.look.x * 1.6 * sway + Math.sin(this.t * 0.21) * 0.25 * calm, eyeY + v.look.y * 1.2 * sway, 26);
    this.camera.frame(v);
  }
}

// ---------- the deck ----------
const TEAK: [string, string, string, string] = ['#d0a470', '#b98a58', '#a67848', '#5a3c28'];
export interface DeckState { /** The coat on the rail, and what covers most of the hull below it. */ rail: number; side: number; box: Rect; body: number; rim: number; tray: Rect }

/** The boat's side seen from above: the deck narrows toward the bow on the right. */
const port = (px: number) => 15 + 48 * Math.pow(Math.max(0, px) / 480, 2.2), star = (px: number) => 284 - 52 * Math.pow(Math.max(0, px) / 480, 2.2);

export class DeckSet extends TopSet<DeckState> {
  private sea!: THREE.ShaderMaterial;
  private lampGlow!: THREE.Sprite;
  private lampLight!: THREE.PointLight;
  constructor() { super('sunset', 0.95); }

  mount(s: DeckState): void {
    Object.assign(this.grade, { focus: 0.48, blur: 0.35, bloom: 0.34, exposure: 1.02 });
    this.rig = lightRig(this.scene, 'sunset', { area: 17, sky: false, fog: false });
    this.sun([-11, 9, 8]); this.rig.key.color.set(0xffc890); this.rig.key.intensity = 2.9; this.rig.hemi.color.set(0xd8c8ec); this.rig.hemi.intensity = 1.1;
    this.buildSea();
    const f = this.floor;

    // Planks running to the bow, cut to the hull's curve.
    const shape = new THREE.Shape(); const xs = Array.from({ length: 33 }, (_, i) => -40 + i * 18);
    xs.forEach((px, i) => shape[i ? 'lineTo' : 'moveTo'](this.X(px), -this.Z(port(px)))); [...xs].reverse().forEach((px) => shape.lineTo(this.X(px), -this.Z(star(px))));
    const board = tex(planks(TEAK, 256, 128, 11, 21), { repeat: [1 / 16, 1 / 8] });
    const teak = new THREE.MeshStandardMaterial({ map: board, bumpMap: board, bumpScale: 2.2, roughness: 0.6 });
    const deck = new THREE.Mesh(new THREE.ShapeGeometry(shape), teak); deck.rotation.x = -Math.PI / 2; deck.receiveShadow = true; f.add(deck);

    // Gunwales in the boat's coat, a pale cap on top, and the painted hull dropping into the water.
    const [paint, below] = [s.rail, s.side].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.4 })), cap = new THREE.MeshStandardMaterial({ color: 0xf0e2c8, roughness: 0.5 });
    for (const [side, out] of [[port, -1], [star, 1]] as const) {
      const run = (dz: number, y: number) => new THREE.CatmullRomCurve3(xs.map((px) => new THREE.Vector3(this.X(px), y, this.Z(side(px)) + dz * out)));
      const rail = (w: number, h: number, dz: number, y: number, mat: THREE.Material) => {
        const c = new THREE.Shape(); c.moveTo(-h / 2, -w / 2); c.lineTo(h / 2, -w / 2); c.lineTo(h / 2, w / 2); c.lineTo(-h / 2, w / 2);
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(c, { steps: 48, bevelEnabled: false, extrudePath: run(dz, y) }), mat); m.castShadow = m.receiveShadow = true; f.add(m);
      };
      rail(0.42, 0.62, 0.1, 0.3, paint); rail(0.3, 0.1, 0.08, 0.66, cap); rail(0.5, 1.6, 0.34, -0.7, below);
      for (let px = 20; px < 480; px += 58) { const c = box(0.2, 0.14, 0.34, flat(0xc8a050, 0.35), this.X(px), 0.74, this.Z(side(px)) + 0.08 * out); f.add(c); }
    }

    // Catch tray: a wet slatted crate with a real rim.
    const t = s.tray, rim = new THREE.MeshStandardMaterial({ map: tex(planks(TEAK, 64, 16, 8, 3), { repeat: [2, 1] }), roughness: 0.6 }), r = 5;
    for (const q of [{ x: t.x, y: t.y, w: t.w, h: r }, { x: t.x, y: t.y + t.h - r, w: t.w, h: r }, { x: t.x, y: t.y + r, w: r, h: t.h - 2 * r }, { x: t.x + t.w - r, y: t.y + r, w: r, h: t.h - 2 * r }]) this.slab(q, 0, this.D, rim);
    const slat = tex(planks(['#7a5438', '#6a4630', '#5c3c2a', '#2c1a14'], 32, 128, 128, 9)), wet = new THREE.MeshStandardMaterial({ map: slat, roughness: 0.32 });
    for (let x = 0, n = 0; x < t.w - 2 * r; x += 11, n++) this.slab({ x: t.x + r + x, y: t.y + r, w: Math.min(10.2, t.w - 2 * r - x), h: t.h - 2 * r }, 0, 0.5 + (n % 2) * 0.03, wet);

    // The cooler's body under the painted top (Phaser draws lid, rim and ice on the game plane).
    const b = s.box; this.slab({ x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, 0, this.D - 0.03, new THREE.MeshStandardMaterial({ color: s.body, roughness: 0.45 }));

    this.props(b);
    // A deck lantern warming the bow side.
    const L = { x: this.X(322), z: this.Z(238) }, brass = new THREE.MeshStandardMaterial({ color: 0xc89040, roughness: 0.3, metalness: 0.5 });
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.14, 12), brass), glass = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 10), lit(0xffb050, 2)), top = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.24, 10), brass);
    foot.position.set(L.x, 0.07, L.z); glass.position.set(L.x, 0.4, L.z); top.position.set(L.x, 0.76, L.z); foot.castShadow = top.castShadow = true;
    this.lampLight = new THREE.PointLight(0xff9c48, 9, 9, 1.6); this.lampLight.position.set(L.x, 1.5, L.z);
    this.lampGlow = halo(0xff9a3a, 3, 0.35); this.lampGlow.position.set(L.x, 0.9, L.z);
    f.add(foot, glass, top, this.lampLight, this.lampGlow, contactShadow(1.3, 1.3, L.x, 0.02, L.z, 0.5));
    this.ember(26, { x: [-14, 14], y: [-8, 8], z: [0, 3] }, [0xffd27a, 0xffb060], 0.02, 0.05);
  }

  /** Bits and pieces wherever this boat's cooler leaves room. */
  private props(b: Rect): void {
    const f = this.floor, hemp = flat(0xd8b478);
    const coil = (px: number, py: number, k = 1) => { for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry((0.72 - i * 0.15) * k, 0.085 * k, 7, 24), hemp); o.rotation.x = Math.PI / 2; o.position.set(this.X(px), 0.08 + (3 - i) * 0.05, this.Z(py)); o.castShadow = o.receiveShadow = true; f.add(o); } };
    const ring = (px: number, py: number) => {
      for (let i = 0; i < 8; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.2, 9, 8, Math.PI / 4), flat(i % 2 ? 0xf4ead8 : 0xe0402a, 0.5)); o.rotation.set(Math.PI / 2, 0, (i * Math.PI) / 4); o.position.set(this.X(px), 0.2, this.Z(py)); o.castShadow = o.receiveShadow = true; f.add(o); }
    };
    coil(170, 234, 0.8);
    if (b.y > 74) { ring(312, 58); const p = (x: number, y: number, z: number) => new THREE.Vector3(this.X(x), y, this.Z(z)); const w = wire(p(158, 0.62, 44), p(236, 0.1, 58), 0.1); (w.mesh.material as THREE.MeshBasicMaterial).color.set(0xa88454); f.add(w.mesh); }
    // Tangerine floats rolled against the rail.
    for (const [px, py, c, r] of [[192, 243, 0xf39a2b, 0.3], [203, 238, 0xe0402a, 0.24], [345, 214, 0xf5d94a, 0.28]] as const) { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), flat(c, 0.5)); o.position.set(this.X(px), r, this.Z(py)); o.castShadow = o.receiveShadow = true; f.add(o); }
  }

  /** Sunset sea from above: swell, a warm sheen, broken sun glints and foam along the hull. */
  private buildSea(): void {
    const p = RIGS.sunset.water;
    this.sea = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color(p.deep) }, uShallow: { value: new THREE.Color(p.shallow) }, uSky: { value: new THREE.Color(0xf08a68) }, uSun: { value: new THREE.Color(0xffd890) } },
      vertexShader: 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform vec3 uDeep, uShallow, uSky, uSun; varying vec2 vP; ${NOISE}
        float hull(float px) { return pow(max(px, 0.0) / 480.0, 2.2); }
        void main() {
          vec2 p = (floor(vP * 12.0) + 0.5) / 12.0; float t = uTime;
          float a = vnoise(p * vec2(0.5, 1.1) + vec2(t * 0.25, t * 0.12)) * 0.6 + vnoise(p * vec2(1.5, 2.9) - vec2(t * 0.4, t * 0.2)) * 0.4;
          float b = vnoise((p + 0.16) * vec2(0.5, 1.1) + vec2(t * 0.25, t * 0.12)) * 0.6 + vnoise((p + 0.16) * vec2(1.5, 2.9) - vec2(t * 0.4, t * 0.2)) * 0.4;
          float slope = (a - b) * 5.0;
          vec3 c = mix(uDeep, uShallow, smoothstep(0.35, 0.75, a));
          c = mix(c, uSky, smoothstep(0.05, 0.7, slope) * 0.6 + 0.10);
          c += uSun * step(0.62, slope) * step(0.55, hash21(floor(vP * 6.0) + floor(t * 4.0))) * 1.5;
          float px = vP.x * 16.0 + 240.0, py = 135.0 - vP.y * 16.0;
          float d = min(abs(py - (15.0 + 48.0 * hull(px)) + 14.0), abs(py - (284.0 - 52.0 * hull(px)) - 14.0)) / 16.0;
          float foam = smoothstep(0.45, 0.1, d + sin(t * 1.4 + px * 0.05) * 0.12) * step(0.42, vnoise(p * 3.6 + vec2(t * 0.5, 0.0)));
          c = mix(c, vec3(1.0, 0.9, 0.84), foam * 0.8);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(60, 40), this.sea)); m.position.z = -this.D - 1.5;
  }

  protected tick(_dt: number, t: number, v: PhaserView): void {
    this.sea.uniforms.uTime.value = v.reducedMotion ? 2 : t;
    this.lampLight.intensity = 9 * (0.93 + Math.sin(t * 9) * 0.04 + Math.sin(t * 23) * 0.03);
    this.look(v, -11);
  }
}

// ---------- the desk ----------
export interface DeskState { book: Rect }

export class DeskSet extends TopSet<DeskState> {
  private bulb!: THREE.PointLight;
  constructor() { super('night', 0.85); }

  mount(s: DeskState): void {
    Object.assign(this.grade, { focus: 0.5, blur: 0.3, bloom: 0.5, exposure: 1.08, tint: 0xfff2e2 });
    this.rig = lightRig(this.scene, 'night', { area: 17, sky: false, fog: false });
    // The brass lamp up left casts the shadows; moonlight only cools the far side.
    this.sun([-10, 8, 11]); this.rig.key.color.set(0xffb468); this.rig.key.intensity = 1.5; this.rig.hemi.intensity = 0.55; this.rig.fill.color.set(0x88a4ff); this.rig.fill.intensity = 0.35;
    const f = this.floor, D = this.D;
    const board = tex(planks(DARKWOOD, 128, 64, 21, 33), { repeat: [4, 4] });
    const walnut = new THREE.Mesh(new THREE.PlaneGeometry(48, 32), new THREE.MeshStandardMaterial({ map: board, bumpMap: board, bumpScale: 1.6, roughness: 0.42, metalness: 0.05, color: 0xf0c8a4 }));
    walnut.rotation.x = -Math.PI / 2; walnut.receiveShadow = true; f.add(walnut);

    // The book as a solid: covers and a block of pages, under the painted spread.
    const b = s.book, hide = new THREE.MeshStandardMaterial({ color: 0x6a3a20, roughness: 0.7 }), paper = new THREE.MeshStandardMaterial({ color: 0xd8c08c, roughness: 0.95 });
    this.slab({ x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, 0, 0.16, hide); this.slab({ x: b.x + 6, y: b.y + 5, w: b.w - 12, h: b.h - 10 }, 0.16, D - 0.04, paper); this.slab({ x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, D - 0.1, D - 0.02, hide);

    // A sea chart half under the book, corners lifting out at the top right and bottom left.
    const chart = makeCanvas(320, 200, (c) => {
      c.fillStyle = '#cdb27c'; c.fillRect(0, 0, 320, 200); const r = rng(4);
      for (let i = 0; i < 900; i++) { c.fillStyle = r() < 0.5 ? 'rgba(120,84,40,.16)' : 'rgba(255,240,200,.2)'; c.fillRect(r() * 320, r() * 200, 2, 1); }
      c.strokeStyle = 'rgba(70,90,110,.6)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(i * 40, 0); c.lineTo(i * 40, 200); c.moveTo(0, i * 25); c.lineTo(320, i * 25); c.stroke(); }
      c.strokeStyle = '#6a3a24'; c.lineWidth = 2; c.strokeRect(4, 4, 312, 192); c.beginPath(); for (let x = 0; x <= 320; x += 8) c.lineTo(x, 30 + Math.sin(x * 0.05) * 14 + Math.sin(x * 0.17) * 5); c.stroke();
    });
    for (const [px, py, rot] of [[430, 40, -0.16], [60, 236, 0.1]] as const) { const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 8), new THREE.MeshStandardMaterial({ map: tex(chart), roughness: 1 })); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(this.X(px), 0.03, this.Z(py)); m.castShadow = m.receiveShadow = true; f.add(m); }

    // Brass lamp foot top left, its light pooling across the desk.
    const brass = new THREE.MeshStandardMaterial({ color: 0xd8a048, roughness: 0.25, metalness: 0.6, emissive: 0x3a2008 });
    const at = (o: THREE.Mesh, px: number, py: number, y: number) => { o.position.set(this.X(px), y, this.Z(py)); o.castShadow = o.receiveShadow = true; f.add(o); return o; };
    at(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.2, 28), brass), -4, 6, 0.1); at(new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.24, 24), brass), -4, 6, 0.3);
    const flame = halo(0xffa850, 9, 0.5); flame.position.set(this.X(0), 2.4, this.Z(4)); f.add(flame);
    this.bulb = new THREE.PointLight(0xffa858, 60, 34, 1.5); this.bulb.position.set(this.X(8), 4.4, this.Z(8)); f.add(this.bulb);

    // Compass by the bottom-left corner, a few coins beside the Close plate, a pencil along the top.
    at(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.3, 0.34, 26), brass), 6, 214, 0.17);
    const dial = at(new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.05, 26), flat(0xf4e8cc)), 6, 214, 0.36); dial.castShadow = false;
    const north = box(0.14, 0.05, 0.9, flat(0xc8322a), 0, 0, 0), south = box(0.14, 0.05, 0.9, flat(0x2a2a3a), 0, 0, 0);
    north.position.set(this.X(6) + 0.3, 0.42, this.Z(214) - 0.32); south.position.set(this.X(6) - 0.3, 0.42, this.Z(214) + 0.32); north.rotation.y = south.rotation.y = -0.75; f.add(north, south);
    for (const [px, py, y] of [[392, 263, 0.05], [401, 265, 0.05], [397, 262, 0.14], [474, 236, 0.05]] as const) at(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.09, 14), brass), px, py, y);
    const pencil = at(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.6, 6), flat(0x2f7f78)), 250, 4, 0.1); pencil.rotation.z = Math.PI / 2;

    // Night outside: the window's panes fall across the wood in moonlight.
    const panes = makeCanvas(64, 64, (c) => { c.filter = 'blur(1.5px)'; c.fillStyle = '#fff'; for (const x of [6, 34]) for (const y of [6, 34]) c.fillRect(x, y, 24, 24); });
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(13, 9), new THREE.MeshBasicMaterial({ map: tex(panes, { smooth: true }), color: 0x5a74c0, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    moon.rotation.set(-Math.PI / 2, 0, -0.35); moon.position.set(this.X(430), 0.06, this.Z(235)); f.add(moon);
    this.ember(20, { x: [-15, 4], y: [-6, 8], z: [0.2, 4] }, [0xffd8a0], 0.012, 0.03);
  }

  protected tick(_dt: number, t: number, v: PhaserView): void {
    this.bulb.intensity = 60 * (v.reducedMotion ? 1 : 0.96 + Math.sin(t * 7.3) * 0.02 + Math.sin(t * 17) * 0.02);
    this.look(v, -9, 0.7);
  }
}
