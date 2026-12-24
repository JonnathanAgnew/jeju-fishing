// The surfboard workshop: a timber beach shack with its shutter propped open. The back wall is the game
// plane (z = 0), so sill, shelf and floor line sit where bayArt has them; the easel stands in front of it.
// The board being painted, the tools, the surfer at the window and the board rack stay Phaser.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FLOOR, WIN } from '../../ui/surf/bayArt';
import { drawBoard } from '../../ui/surf/boardArt';
import { NOISE } from '../art/glsl';
import { makeCanvas, rng, speckle } from '../art/sprites';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { Embers, flat, type Grade, halo, lightRig, makeWater, pixTex, RIGS, skyDome, tex, U, waterTime, wire, wood } from '../kit3d';
import { WindowCamera } from '../windowCamera';
import { basalt, basaltSide, Boxes, Clouds, type Column, merged, put, shadowOnly } from './shared';

const OX = 240, EYE_Y = 9.1, EYE_Z = 22;
const px = (x: number) => (x - OX) * U, py = (y: number) => (FLOOR - y) * U;
/** The point at depth z that shows at a screen spot. */
const at = (x: number, y: number, z: number) => { const k = EYE_Z / (EYE_Z - z); return new THREE.Vector3(px(x) / k, EYE_Y + (py(y) - EYE_Y) / k, z); };

export class SurfShackBackdrop3D implements Backdrop3D<void> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, FLOOR, 2, 420);
  readonly grade: Grade = { ...RIGS.beach.grade, focus: 0.5, blur: 0.4, bloom: 0.42, sat: 1.14, tint: 0xfff4e4 };
  private water!: Reflector;
  private clouds!: Clouds;
  private dust!: Embers;
  private bulbs: { light: THREE.PointLight; glow: THREE.Sprite; power: number }[] = [];
  private u = { uTime: { value: 0 } };
  private t = 0;

  mount(): void {
    const { scene } = this;
    const rig = lightRig(scene, 'beach', { area: 15, at: new THREE.Vector3(0, 5, 2), sky: false, fog: false });
    // High sun outside: it only comes in through the window, down across the stands.
    rig.key.position.set(-7, 24, -11); rig.key.intensity = 7; rig.key.color.set(0xffe8bc);
    rig.hemi.intensity = 1.15; rig.hemi.color.set(0xffe2bc); rig.hemi.groundColor.set(0x8a6048); rig.fill.intensity = 0.75; rig.fill.color.set(0xffd8a8); rig.fill.position.set(-5, 9, 18);
    this.buildOutside(); this.buildRoom(); this.buildBench(); this.buildLight();
  }
  syncState(): void { /* nothing changes while the scene runs */ }

  private buildOutside(): void {
    const { scene } = this, p = RIGS.beach, sun = new THREE.Vector3(...p.sun);
    scene.add(skyDome([0xe8f6ee, 0x9cdcf2, 0x56b8ea, 0x3aa0e0, 0x2e8cd0, 0x2480c4], sun, p.sunColor, p.sunSize, 0.03));
    this.water = makeWater({ w: 300, d: 300, x: 0, z: -62 - 150, sun: new THREE.Vector3(-6, 9, -40), ...p.water, deep: 0x0a7ca4, shallow: 0x2cc0c4, sky: 0x4ab8d4, alpha: 1 }); scene.add(this.water);
    this.clouds = new Clouds([[-34, 24, 0.5], [6, 30, 0.6], [44, 22, 0.4], [80, 28, 0.5]], -160, 90, 0.42); scene.add(this.clouds);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(90, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(speckle(['#f2dca8', '#e8cc92', '#fbeabc', '#dcbc80'], 64, 4, 0.35), { repeat: [20, 14] }), color: 0xa89c90, roughness: 1 }));
    sand.position.set(0, 0.06, -33); scene.add(sand);
    // Surf running up the beach.
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(130, 80).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; varying vec3 vW; ${NOISE}
        void main() {
          vec2 p = floor(vW.xz * vec2(3.0, 5.0)) / vec2(3.0, 5.0); float a = 0.0;
          for (int i = 0; i < 3; i++) { float f = fract(uTime * 0.09 + float(i) * 0.333), z = -132.0 + (1.0 - pow(1.0 - f, 1.9)) * 69.0 + sin(p.x * 0.3 + float(i) * 2.0) * 0.8 + sin(p.x * 0.11) * 1.6, w = 2.6 - f * 0.9; a = max(a, step(abs(p.y - z), w) * step(0.42 - f * 0.34, vnoise(vec2(p.x * 0.7, float(i) * 9.0 + uTime * 0.2))) * smoothstep(0.0, 0.2, f) * smoothstep(1.0, 0.86, f)); }
          gl_FragColor = vec4(vec3(1.0), a * 0.95);
        }`,
    }));
    foam.position.set(0, 0.12, -99); foam.renderOrder = 2; scene.add(foam);
    // Jusangjeolli's columns, stepping down from a grassy head into the surf.
    const r = rng(7), col: Column[] = [];
    for (let k = 0; k < 19; k++) for (let j = 0; j < 4; j++) {
      const h = (k < 5 ? 13 - k * 0.5 : k < 9 ? 10.4 - (k - 5) * 0.95 : Math.max(1.2, 6.2 - (k - 9) * 0.62)) + r() * 1.5 + j * 0.8;
      col.push({ x: 31 - k * 1.46 + (j % 2) * 0.73, z: -62 - j * 1.28, top: h, bottom: -1, r: 0.83, tint: new THREE.Color(0xffffff).multiplyScalar(0.82 + r() * 0.3) });
    }
    const side = new THREE.MeshStandardMaterial({ map: tex(basaltSide(), { repeat: [1, 1.4] }), color: 0xa8b0c4, roughness: 0.95, emissive: 0x2c3850, emissiveIntensity: 0.4 });
    scene.add(basalt(col.slice(0, 28), [side, new THREE.MeshStandardMaterial({ color: 0x4c7c38, roughness: 1 })]), basalt(col.slice(28), [side, new THREE.MeshStandardMaterial({ color: 0x707480, roughness: 1 })]));
  }

  private buildRoom(): void {
    const { scene } = this, W2 = 17, TOP = 15.5, wy0 = py(WIN.y + WIN.h), wy1 = py(18), wx0 = px(WIN.x), wx1 = px(WIN.x + WIN.w);
    // Upright boards: honeyed timber, with old sea-teal paint left below the shelf.
    const planks = makeCanvas(544, 248, (c, w, h) => {
      const r = rng(11), warm = ['#c08a56', '#b27c4a', '#cc9862', '#a87244', '#ba8450'], teal = ['#4c9cac', '#40909f', '#5cacb4', '#38849a'];
      for (let k = 0; k * 19 < w; k++) {
        const base = warm[Math.floor(r() * 5)], paint = teal[Math.floor(r() * 4)], x0 = k * 19, wear = 118 + r() * 16;
        for (let x = 0; x < 19; x++) {
          let run = 0, dark = false;
          for (let y = 0; y < h; y++) {
            if (run-- <= 0) { run = 8 + r() * 34; dark = r() < 0.28; }
            const painted = y > wear + Math.sin(x * 0.9 + k) * 3 + (r() < 0.06 ? 14 : 0) && r() > 0.035;
            c.fillStyle = x === 0 ? '#3c2418' : painted ? paint : base; c.fillRect(x0 + x, y, 1, 1);
            if (x === 1) { c.fillStyle = 'rgba(255,236,200,0.28)'; c.fillRect(x0 + x, y, 1, 1); } else if (x > 16) { c.fillStyle = 'rgba(40,18,12,0.22)'; c.fillRect(x0 + x, y, 1, 1); } else if (dark && x % 3 === k % 3) { c.fillStyle = 'rgba(50,24,14,0.18)'; c.fillRect(x0 + x, y, 1, 1); }
          }
        }
        for (let i = 0; i < 2; i++) { const y = r() * h, x = 5 + r() * 8; c.fillStyle = '#6a4228'; c.fillRect(x0 + x, y, 3, 4); c.fillStyle = '#4c2c1c'; c.fillRect(x0 + x + 1, y + 1, 1, 2); }
        for (const y of [44, 158]) { c.fillStyle = '#4a3a34'; c.fillRect(x0 + 5, y, 1, 1); c.fillRect(x0 + 13, y, 1, 1); }
      }
    });
    const shape = new THREE.Shape([[-W2, 0], [W2, 0], [W2, TOP], [-W2, TOP]].map(([a, b]) => new THREE.Vector2(a, b)));
    shape.holes.push(new THREE.Path([[wx0, wy0], [wx1, wy0], [wx1, wy1], [wx0, wy1]].map(([a, b]) => new THREE.Vector2(a, b))));
    const g = new THREE.ShapeGeometry(shape), uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + W2) / (W2 * 2), pos.getY(i) / TOP);
    const map = tex(planks), bump = tex(planks, { smooth: true }); bump.colorSpace = THREE.NoColorSpace;
    const wall = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 3, roughness: 0.9, side: THREE.DoubleSide })); wall.receiveShadow = wall.castShadow = true; scene.add(wall);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wood([8, 2]).map, color: 0xd8c4ac, roughness: 0.95 })); floor.position.set(0, 0, 5); floor.receiveShadow = true; scene.add(floor);
    // Roof and side walls, only to keep the sun out.
    const lid = new THREE.Mesh(merged([put(new THREE.BoxGeometry(40, 0.3, 16), 0, TOP, 8), put(new THREE.BoxGeometry(0.3, 16, 16), -W2 - 0.4, 8, 8), put(new THREE.BoxGeometry(0.3, 16, 16), W2 + 0.4, 8, 8)]), shadowOnly()); lid.castShadow = true; scene.add(lid);

    const trim = new Boxes(), cream = 0xf0e4c8, ww = wx1 - wx0, cx = (wx0 + wx1) / 2;
    trim.add(wx0 - 0.2, (wy0 + wy1) / 2, 0.05, 0.42, wy1 - wy0 + 0.4, 0.5, cream).add(wx1 + 0.2, (wy0 + wy1) / 2, 0.05, 0.42, wy1 - wy0 + 0.4, 0.5, cream).add(cx, wy1 + 0.2, 0.05, ww + 1.1, 0.42, 0.5, cream);
    trim.add(cx, wy0 - 0.17, 0.32, ww + 1.5, 0.34, 0.9, 0xf6ecd4); // the sill
    trim.add(wx1 - 0.55, (wy0 + wy1) / 2, -0.5, 0.12, wy1 - wy0, 0.12, 0xb58c58, [0.12, 0, 0]);
    for (let k = 0; k < 6; k++) trim.add(cx, wy1 + 0.55 - k * 0.1, -0.35 - k * 0.44, ww + 0.7, 0.08, 0.42, k % 2 ? 0xa88a60 : 0xb89a70, [0.22, 0, 0]); // the propped shutter
    trim.add(0, 0.16, 0.08, W2 * 2, 0.32, 0.16, 0x7a5236).add(0, 12.7, 0.5, W2 * 2, 0.7, 0.8, 0x8a5c3a); // skirting and the wall plate
    for (const x of [-13.4, -5.6, 9, 14.6]) trim.add(x, 12.9, 3, 0.5, 0.6, 6, 0x7c5234);
    // Shelf and brackets.
    const sy = py(98), sx = px(83); trim.add(sx, sy, 0.42, 8.7, 0.2, 0.86, 0xc89a64); for (const x of [-3.6, 3.6]) trim.add(sx + x, sy - 0.34, 0.28, 0.14, 0.6, 0.5, 0x7a5236);
    scene.add(trim.mesh(new THREE.MeshStandardMaterial({ roughness: 0.85 })));
    // Tins, a jar of brushes, wax.
    const tins = new THREE.CylinderGeometry(0.5, 0.5, 1, 14), metal = new Boxes(), label = new Boxes(), odds = new Boxes(), y0 = sy + 0.1;
    [[20, 20, 0xe25a4c], [38, 16, 0xf2cc3c], [104, 22, 0x2f62b0], [122, 18, 0xf28a2e], [140, 15, 0x3fae98]].forEach(([x, h, c]) => { const X = px(x + 7), H = h * U; metal.add(X, y0 + H / 2, 0.45, 0.9, H, 0.9, 0xd4dade); label.add(X, y0 + H / 2, 0.45, 0.94, H * 0.62, 0.94, c).add(X, y0 + H + 0.01, 0.45, 0.74, 0.04, 0.74, c); });
    scene.add(metal.mesh(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.3 }), tins), label.mesh(new THREE.MeshStandardMaterial({ roughness: 0.55 }), tins.clone()));
    const jar = px(70); odds.add(jar, y0 + 0.5, 0.45, 0.7, 1, 0.5, 0xa9d4d4); [[-0.2, 0.12, 0xf4ead2], [0.02, -0.05, 0x2fb0a6], [0.2, -0.16, 0xe67aa4]].forEach(([dx, a, c]) => odds.add(jar + dx, y0 + 1.4, 0.45, 0.09, 1.5, 0.09, 0xa8703c, [0, 0, a]).add(jar + dx * 1.7 - a * 0.4, y0 + 2.2, 0.45, 0.2, 0.36, 0.14, c, [0, 0, a]));
    odds.add(px(91), y0 + 0.16, 0.45, 0.72, 0.3, 0.5, 0xf6eac0);
    scene.add(odds.mesh());
    // A plywood template and a leash on the wall under the shelf.
    const c = makeCanvas(24, 98, (k) => drawBoard(k, { shape: 'shortboard', baseColor: '#c8965e', stripeColor: '#8a6038', decal: 'stripe', fins: 'none' }, { cx: 12, cy: 49, len: 92, half: 8, angle: 4 }));
    const m = pixTex(c); for (let k = 0; k < 3; k++) { const o = new THREE.Mesh(new THREE.PlaneGeometry(24 * U, 98 * U), new THREE.MeshStandardMaterial({ map: m, alphaTest: 0.5, roughness: 0.8, color: k < 2 ? 0x9a7450 : 0xffffff })); o.position.set(px(38), py(156), 0.12 + k * 0.05); o.castShadow = true; o.receiveShadow = true; scene.add(o); }
    // Hooked over the wall plate: a coil of rope and a string of glass floats.
    const coil = merged([0, 1, 2].map((k) => put(new THREE.TorusGeometry(0.62 + k * 0.07, 0.07, 6, 20), px(152), py(128) - k * 0.07, 0.2 + k * 0.07))); const rope = new THREE.Mesh(coil, flat(0xe0c088)); rope.castShadow = true; scene.add(rope);
  }

  /** The easel the board leans on: pads where the 2D ones show, legs down to the floor in front. */
  private buildBench(): void {
    const b = new Boxes(), pads = new Boxes();
    const stick = (a: THREE.Vector3, z: THREE.Vector3, w: number, c: number) => { const d = z.clone().sub(a), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const m = a.clone().add(z).multiplyScalar(0.5); b.add(m.x, m.y, m.z, w, d.length(), w, c, [q.x, q.y, q.z]); };
    for (const x of [128, 352]) {
      const hi = at(x, 131, 2), lo = at(x, 195, 3.3), up = hi.clone().add(new THREE.Vector3(0, 0.05, -0.2)), down = lo.clone().add(new THREE.Vector3(0, -0.4, 0));
      stick(up, down, 0.5, 0x9a6c44);
      const foot = (dx: number, z: number) => new THREE.Vector3(lo.x + dx, 0, z);
      for (const s of [-1, 1]) { stick(lo.clone().setZ(3.1), foot(s * 1, 4.3), 0.3, s < 0 ? 0xc89a62 : 0xb08450); stick(hi.clone().setZ(1.7), foot(s * 0.9, 0.9), 0.26, 0x8a6040); }
      b.add(lo.x, 1.0, 2.6, 0.24, 0.24, 3, 0x8a6040);
      for (const [p, h] of [[hi, 0.6], [lo, 0.72]] as const) { pads.add(p.x, p.y, p.z, 1.9, h, 0.7, 0x7a66a8).add(p.x, p.y + h * 0.36, p.z + 0.02, 1.92, h * 0.24, 0.7, 0xb09cd4); if (h > 0.7) pads.add(p.x, p.y - 0.1, p.z + 0.02, 1.93, 0.14, 0.7, 0xe0d4c0); }
    }
    this.scene.add(b.mesh(), pads.mesh(new THREE.MeshStandardMaterial({ roughness: 1 })));
    // The board itself is Phaser's; this is its shadow on the wall and floor.
    const mid = at(240, 163, 3), ghost = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.2, 20).rotateX(Math.PI / 2 - 0.4).scale(7.2, 1.7, 1.4), shadowOnly()); ghost.position.copy(mid); ghost.castShadow = true; this.scene.add(ghost);
    // Foam dust swept into drifts on the floor.
    const r = rng(3), fluff = new Boxes(); for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = Math.sqrt(r()); fluff.add(Math.cos(a) * d * 11, 0.03, 3.4 + Math.sin(a) * d * 2.6, 0.06 + r() * 0.16, 0.05, 0.06 + r() * 0.1, i % 9 ? 0xf6efdc : 0xf2a0a8); }
    const o = fluff.mesh(); o.castShadow = false; this.scene.add(o);
  }

  private buildLight(): void {
    const { scene } = this;
    for (const [x, y, z, power] of [[-9.6, 11.3, 1.6, 15], [11.6, 11.5, 1.8, 13]]) { // two work lamps on a cable
      const light = new THREE.PointLight(0xffa858, power, 13, 1.7); light.position.set(x, y - 0.3, z + 0.4); scene.add(light);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.5, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0x2f7f80, roughness: 0.5, side: THREE.DoubleSide })); shade.position.set(x, y + 0.2, z);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffdca0).multiplyScalar(2.2) })); bulb.position.set(x, y - 0.1, z);
      const glow = halo(0xffb060, 3.6, 0.45); glow.position.copy(bulb.position);
      scene.add(shade, bulb, glow, wire(new THREE.Vector3(x, y + 0.4, z), new THREE.Vector3(x + 0.01, 13, z), 0).mesh); this.bulbs.push({ light, glow, power });
    }
    // Shafts of daylight leaning in from the window.
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; vec3 p = vec3((uv.x - 0.5) * 11.5 + 1.6 + (1.0 - uv.y) * 2.6, mix(0.4, 6.0, uv.y), mix(4.9, 0.4, uv.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv; ${NOISE} void main() { float b = smoothstep(0.38, 0.7, vnoise(vec2(vUv.x * 7.0 + uTime * 0.05, 2.0)) * 0.7 + vnoise(vec2(vUv.x * 17.0 - uTime * 0.03, 8.0)) * 0.3); float e = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.7, vUv.y); gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * (0.02 + b * 0.11) * e, 1.0); }`,
    }));
    shaft.frustumCulled = false; shaft.renderOrder = 4; scene.add(shaft);
    this.dust = new Embers(90, { x: [-5, 8], y: [0.6, 11], z: [0.6, 5] }, [0xffe8b8, 0xfff6dc], 0.012, 0.035); scene.add(this.dust);
  }

  update(dt: number, v: PhaserView): void {
    this.t += dt * (v.reducedMotion ? 0.3 : 1); this.u.uTime.value = this.t;
    this.camera.eye.set(0, EYE_Y + (v.y + v.h / 2 - FLOOR) * U, EYE_Z); this.camera.frame(v);
    waterTime(this.water, this.t); this.clouds.tick(dt);
    this.bulbs.forEach((b, i) => { const k = 0.96 + Math.sin(this.t * 7 + i * 3) * 0.02 + Math.sin(this.t * 17 + i) * 0.02; b.light.intensity = b.power * k; b.glow.material.opacity = 0.45 * k; });
  }
  tickPoints(size: number): void { this.dust.tick(this.t, size); }
  dispose(): void { /* everything hangs off the scene */ }
}
