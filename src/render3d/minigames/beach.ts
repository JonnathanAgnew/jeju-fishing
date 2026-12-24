// Metal detector: the Miami beach from above. The ground is the game plane (z = 0), so sand, surf and
// everything the rules know about sit exactly where Phaser has them; heights rise toward the camera, which
// looks up the beach from the south, and so stand up on screen. Built y-up inside `root`, then tipped.
// Props, people and finds stay Phaser sprites: here they only throw shadows.
import * as THREE from 'three';
import { BEACH, COURT, POOLS, PROPS } from '../../config/detectorData';
import { NOISE } from '../art/glsl';
import { boat, makeCanvas, rng } from '../art/sprites';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { boatHull, type Grade, lightRig, pixTex, RIGS, tex, U } from '../kit3d';
import { WindowCamera } from '../windowCamera';
import { groundCanvas, noise, shoreY } from '../../ui/detector/groundArt';
import { palmTop } from '../../ui/detector/propArt';
import { streetSet } from '../../ui/detector/streetArt';
import { Boxes, merged, NET, put, shadowOnly } from './shared';

export interface BeachState {
  /** Seconds on the clock the 2D waves use. */
  tide(): number;
  /** Everybody whose shadow moves, player first. */
  walkers(f: (x: number, y: number) => void): void;
}

const W = BEACH.width, H = BEACH.height, OX = W / 2, STREET = BEACH.street * U;
const wx = (x: number) => (x - OX) * U;
const SUN = new THREE.Vector3(-10, 13, 3.4).normalize(), AREA = 19;
const PEOPLE = 24;

export class BeachBackdrop3D implements Backdrop3D<BeachState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, 0, 8, 130);
  readonly grade: Grade = { ...RIGS.beach.grade, blur: 0.2, bloom: 0.34, exposure: 1, sat: 1.16, tint: 0xfff6e6, cool: 0x807c90 };
  private root = new THREE.Group();
  private key!: THREE.DirectionalLight;
  private u = { uTime: { value: 0 } };
  private palms: { m: THREE.Mesh; ph: number }[] = [];
  private folk!: THREE.InstancedMesh;
  private afloat: { o: THREE.Object3D; ph: number }[] = [];
  private s!: BeachState;
  private t = 0;
  private tmp = new THREE.Matrix4();

  mount(s: BeachState): void {
    this.s = s;
    const { scene, root } = this;
    root.rotation.x = Math.PI / 2; scene.add(root);
    const rig = lightRig(scene, 'beach', { area: AREA, sky: false, fog: false });
    this.key = rig.key; rig.key.intensity = 3.9; rig.key.color.set(0xffefd2); rig.hemi.intensity = 0.95; rig.hemi.color.set(0xc4c0f4); rig.hemi.groundColor.set(0xc89a78); rig.fill.intensity = 0.5;
    rig.hemi.position.set(0, 1, 0); rig.fill.position.set(3, 5, 14);
    root.add(rig.hemi, rig.key, rig.key.target, rig.fill);
    this.buildGround(); this.buildSea(); this.buildStreet(); this.buildShade(); this.buildFloats();
  }
  syncState(s: BeachState): void { this.s = s; }

  private buildGround(): void {
    const map = tex(groundCanvas()); map.anisotropy = 4;
    // Dunes, wind ripples and plank seams as relief the sun can rake across.
    const relief = makeCanvas(W, H, (c) => {
      const img = c.createImageData(W, H), d = img.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let v = 0.5;
        if (y >= BEACH.deckTo) {
          const shore = Math.min(1, Math.max(0, (520 - y) / 60)), court = x > COURT.x0 && x < COURT.x1 && y > COURT.y0 && y < COURT.y1;
          v = 0.30 + noise(x / 62, y / 30) * 0.42 + noise(x / 15, y / 8) * 0.10;
          v += court ? Math.sin(x * 1.25) * 0.02 : Math.sin((y / 5.2 + noise(x / 30, y / 34) * 7) * Math.PI * 2) * 0.05 * Math.max(0, noise(x / 46 + 11, y / 22 + 5) - 0.32) * 2.2;
          v = 0.4 + (v - 0.4) * shore;
        } else if (y >= BEACH.street + 13) v = (y - BEACH.street - 13) % 5 === 4 ? 0.3 : 0.5 + noise(x / 20, Math.floor((y - BEACH.street - 13) / 5) * 7) * 0.05;
        const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = v * 255; d[i + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    });
    const bump = tex(relief, { smooth: true }); bump.colorSpace = THREE.NoColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 14, roughness: 0.93 });
    mat.onBeforeCompile = (sh) => { // wet sand shines; dry grains wink
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = vec2(position.x, position.z) * 16.0;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP; ${NOISE}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float wetK = smoothstep(${(BEACH.shore - 44).toFixed(1)}, ${(BEACH.shore - 6).toFixed(1)}, vP.y); roughnessFactor = mix(roughnessFactor, 0.34, wetK);`)
        .replace('#include <opaque_fragment>', `
          vec2 gp = floor(vP); float dry = step(${(BEACH.deckTo + 2).toFixed(1)}, vP.y) * (1.0 - wetK);
          outgoingLight *= 0.955 + 0.09 * hash21(gp * 1.7);
          outgoingLight += vec3(0.5, 0.46, 0.36) * step(0.9975, hash21(gp + 7.0)) * dry * reflectedLight.directDiffuse * 1.6;
          #include <opaque_fragment>`);
    };
    const g = new THREE.PlaneGeometry(W * U, H * U).rotateX(-Math.PI / 2).translate(0, 0, (H * U) / 2);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
    this.root.add(m);
  }

  /** The surf, on the same curve the walker wades by (Beach.edge), and light over the tide pools. */
  private buildSea(): void {
    const line = new THREE.DataTexture(Float32Array.from({ length: W }, (_, x) => shoreY(x)), W, 1, THREE.RedFormat, THREE.FloatType); line.needsUpdate = true;
    const y0 = 440, h = H + 6 - y0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...this.u, uShore: { value: line }, uPools: { value: POOLS.map((o) => new THREE.Vector4(o.x, o.y, o.rx, o.ry)) } },
      vertexShader: 'varying vec2 vP; void main() { vP = vec2(position.x * 16.0 + 720.0, position.z * 16.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; uniform sampler2D uShore; uniform vec4 uPools[3]; varying vec2 vP; ${NOISE} ${NET}
        float edge(float x, float s, float lag) { return s + sin(uTime * 0.72 + x * 0.005 - lag) * 6.0 + sin(x * 0.05 + uTime * 1.1) * 1.4 + sin(x * 0.021 - uTime * 0.5) * 2.0; }
        vec4 over(vec4 a, vec3 c, float k) { float o = k + a.a * (1.0 - k); return vec4((c * k + a.rgb * a.a * (1.0 - k)) / max(o, 0.0001), o); }
        void main() {
          vec2 p = floor(vP * 2.0) / 2.0;                           // half art pixels, the canvas's own grid
          float s = texelFetch(uShore, ivec2(clamp(p.x, 0.0, 1439.0), 0), 0).r, e = floor(edge(p.x, s, 0.0) + 0.5), y = p.y - e;
          vec4 o = vec4(0.0);
          float high = min(edge(p.x, s, 0.0), edge(p.x, s, 1.1)) - 3.0;
          if (y < 0.0) {                                            // the last wave's wet shine, sky in it
            float k = step(high, p.y);
            o = over(o, vec3(0.42, 0.66, 0.74), k * (0.30 + 0.25 * vnoise(p * vec2(0.05, 0.4))));
            o = over(o, vec3(0.28, 0.16, 0.08), step(-2.0, y) * 0.30);
          } else {
            float d = smoothstep(0.0, 120.0, y);
            vec2 q = p * vec2(0.040, 0.075);
            float a = vnoise(q * vec2(1.0, 1.6) + vec2(uTime * 0.22, -uTime * 0.34)) * 0.6 + vnoise(q * vec2(2.6, 4.2) - vec2(uTime * 0.3, uTime * 0.5)) * 0.4;
            vec3 body = mix(vec3(0.05, 0.60, 0.55), vec3(0.0, 0.31, 0.44), smoothstep(0.0, 0.5, d));
            body = mix(body, vec3(0.0, 0.10, 0.27), smoothstep(0.4, 1.0, d));
            body *= 0.62 + a * 0.30;
            float net = net2(p * 0.052, uTime * 0.7);
            body += vec3(0.45, 0.75, 0.62) * net * mix(0.55, 0.12, d);
            o = over(o, body, mix(0.5, 0.95, smoothstep(0.0, 26.0, y)));
            // Sky and sun riding the ripples.
            o = over(o, vec3(0.30, 0.74, 0.82), smoothstep(0.66, 0.74, a) * 0.3 * smoothstep(8.0, 40.0, y));
            float g = hash21(floor(p / vec2(4.0, 1.0)) + floor(uTime * 2.4));
            o = over(o, vec3(2.4, 2.3, 2.0), step(0.985, g) * step(0.58, a) * smoothstep(14.0, 60.0, y));
          }
          for (int i = 0; i < 3; i++) {                             // rollers coming in, breaking as they near the sand
            float k = float(i) * 0.33, f = fract(uTime * 0.085 + k);
            float wy = e + 4.0 + (1.0 - f) * 112.0 + sin(p.x * 0.034 + k * 19.0) * 2.4 + sin(p.x * 0.011 + k * 7.0 + uTime * 0.2) * 4.0;
            float r = p.y - wy, v = min(1.0, f * 5.0) * min(1.0, (1.0 - f) * 4.0);
            float lace = vnoise(vec2(p.x * 0.11, k * 40.0)) * 0.6 + hash21(floor(p / 2.0) + k * 9.0) * 0.4;
            o = over(o, vec3(0.02, 0.38, 0.52), smoothstep(-9.0, -1.0, r) * step(r, 0.0) * 0.38 * v);     // the dark face
            o = over(o, vec3(0.62, 1.0, 0.92), step(0.0, r) * smoothstep(12.0, 0.0, r) * 0.42 * v);       // light through the back
            o = over(o, vec3(1.18), step(abs(r - 1.0), 1.0 + f) * step(0.62 - f * 0.55, lace) * v);
            o = over(o, vec3(1.05), step(2.0, r) * step(r, 3.0 + f * 9.0) * step(0.80 - f * 0.22, lace) * 0.7 * v);
          }
          float cell = hash21(floor(vec2(p.x / 3.0, uTime * 1.5 + p.x / 60.0)));
          o = over(o, vec3(1.22), step(-1.0, y) * step(y, 1.0 + cell * 2.0));                              // the lip of foam
          float trail = vnoise(vec2(p.x * 0.16, y * 0.28 - uTime * 0.25));
          o = over(o, vec3(1.08), step(2.0, y) * step(y, 16.0) * step(0.62 + y * 0.014, trail) * 0.75);
          for (int i = 0; i < 3; i++) {
            vec4 b = uPools[i]; vec2 r = (vP - b.xy) / b.zw;
            float q = dot(r, r) + 0.16 * sin(vP.x * 0.3 + b.x) + 0.09 * sin(vP.x * 0.77);
            if (q < 1.0) {
              float n = net2(p * 0.075 + b.x, uTime * 0.5);
              o = over(o, vec3(0.70, 1.0, 0.92), n * 0.55);
              o = over(o, vec3(1.7, 1.75, 1.7), step(0.76, vnoise(vec2(p.x * 0.09 + uTime * 0.35, p.y * 0.55))) * 0.75);
              o = over(o, vec3(0.03, 0.30, 0.36), smoothstep(0.72, 1.0, q) * step(r.y, 0.1) * 0.35);
            }
          }
          gl_FragColor = o;
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W * U, h * U).rotateX(-Math.PI / 2).translate(0, 0, (y0 + h / 2) * U), mat);
    m.position.y = 0.004; m.renderOrder = 1; this.root.add(m);
  }

  /** The Art Deco row as real buildings: painted fronts, awnings and ledges that stick out, roofs lived on. */
  private buildStreet(): void {
    const { row, sky, fronts } = streetSet(), r = rng(12), T = BEACH.street;
    const skin = pixTex(row), solid = new Boxes(), glowing = new Boxes(), DEEP = 2.3;
    const face = new THREE.MeshStandardMaterial({ map: skin, color: 0xe2dadc, alphaTest: 0.9, roughness: 0.9, emissive: 0xffffff, emissiveMap: skin, emissiveIntensity: 0.18 });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(W * U, T * U).translate(0, (T * U) / 2, STREET + 0.02), face);
    strip.receiveShadow = true; this.root.add(strip);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W * U * 1.3, T * U * 1.3), new THREE.MeshBasicMaterial({ map: tex(sky) }));
    back.position.set(0, T * U * 0.62, STREET - 5.6); this.root.add(back);
    const awn: THREE.BufferGeometry[] = [], C = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
    fronts.forEach((f, i) => {
      const x = wx(f.x + f.w / 2), w = f.w * U, h = f.h * U, z = STREET;
      solid.add(x, h / 2, z - DEEP / 2, w, h, DEEP, C(f.wall, 0.92));
      solid.add(x, h + 0.02, z - DEEP / 2, w - 0.34, 0.06, DEEP - 0.34, [0xe9ddd0, 0xd9cfd8, 0xf0dcc4][i % 3]);
      for (const [dx, dz, ww, dd] of [[0, -DEEP + 0.09, w, 0.18], [-w / 2 + 0.09, -DEEP / 2, 0.18, DEEP], [w / 2 - 0.09, -DEEP / 2, 0.18, DEEP]]) solid.add(x + dx, h + 0.12, z + dz, ww, 0.24, dd, f.trim);
      // Window eyebrows and the shop's sill.
      const floors = Math.max(1, Math.floor((f.h - 58) / 22));
      for (let k = 0; k < floors; k++) solid.add(x, h - (18 + k * 22) * U, z + 0.12, w - 0.5, 0.11, 0.26, C(f.trim, 1));
      // The awning, cut from the painted front and tipped out over the pavement.
      const u0 = (f.x + 2 - 3) / W, u1 = (f.x + f.w - 2 + 3) / W, v0 = 22 / T, v1 = 32 / T, g = new THREE.PlaneGeometry(w, 0.86);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) ? u1 : u0, uv.getY(k) ? v1 : v0);
      awn.push(put(g, x, 27.5 * U, z + 0.36, -0.95));
      // Up on the roof.
      const px = (k: number) => x + (k - 0.5) * (w - 1.6);
      if (i % 4 === 1) { // a pool, a parasol and two loungers
        solid.add(px(0.42), h + 0.13, z - 1.25, 2.5, 0.12, 1.1, 0xfaf4ea); glowing.add(px(0.42), h + 0.2, z - 1.25, 2.2, 0.05, 0.84, 0x49cfe0, [0, 0, 0], 0.95);
        for (const dx of [0.86, 1]) solid.add(px(dx), h + 0.2, z - 1.0, 0.24, 0.12, 0.66, 0xff8a70);
        solid.add(px(0.93), h + 0.45, z - 1.5, 0.05, 0.8, 0.05, 0xfaf4ea).add(px(0.93), h + 0.86, z - 1.5, 0.8, 0.1, 0.8, 0xffdf7a, [0, 0.6, 0]);
      } else if (i % 4 === 3) { // planters and a pergola
        for (const dx of [0.1, 0.36, 0.62]) solid.add(px(dx), h + 0.18, z - 1.7, 0.7, 0.26, 0.34, 0xb87058).add(px(dx), h + 0.42, z - 1.7, 0.62, 0.3, 0.3, [0x4f9e58, 0x6db65a, 0x3d9458][Math.floor(dx * 4) % 3]);
        for (const dx of [0, 0.25, 0.5, 0.75, 1]) solid.add(px(0.78) + (dx - 0.5) * 1.5, h + 0.86, z - 1.1, 0.08, 0.08, 1.3, 0xfff6e2);
        for (const [dx, dz] of [[-0.7, -1.7], [0.7, -1.7], [-0.7, -0.5], [0.7, -0.5]]) solid.add(px(0.78) + dx, h + 0.44, z + dz, 0.08, 0.8, 0.08, 0xfff6e2);
      } else {
        for (let k = 0; k < 3; k++) { const dx = px(0.14 + k * 0.3 + r() * 0.1), s = 0.5 + r() * 0.24; solid.add(dx, h + 0.26, z - 0.9 - r() * 0.8, s, 0.44, s * 0.8, 0xd2d6dc).add(dx, h + 0.5, z - 1.3, s * 0.6, 0.06, s * 0.5, 0x7a8492); }
        solid.add(px(0.94), h + 0.45, z - 1.5, 0.95, 0.8, 0.95, f.trim).add(px(0.94), h + 0.9, z - 1.5, 1.1, 0.1, 1.1, 0xfff6e2);
      }
    });
    const a = new THREE.Mesh(merged(awn), new THREE.MeshStandardMaterial({ map: skin, color: 0xeae4e4, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: skin, emissiveIntensity: 0.14 }));
    a.castShadow = a.receiveShadow = true;
    const glow = glowing.mesh(new THREE.MeshBasicMaterial()); glow.castShadow = false;
    this.root.add(a, solid.mesh(new THREE.MeshStandardMaterial({ roughness: 0.9, color: 0xdcd4d8 })), glow);
  }

  /** Bodies for the sun to catch on: nothing here is drawn, only its shadow. */
  private buildShade(): void {
    const g: THREE.BufferGeometry[] = [], mat = shadowOnly();
    const pole = (x: number, z: number, r: number, h: number, lean = 0) => { const c = new THREE.CylinderGeometry(r * 0.8, r, h, 6); c.translate(0, h / 2, 0); g.push(put(c, x, 0, z, 0, 0, lean)); };
    const slab = (x: number, y: number, z: number, w: number, h: number, d: number) => g.push(put(new THREE.BoxGeometry(w, h, d), x, y, z));
    const fronds = [0, 1, 2].map((v) => {
      const c = makeCanvas(96, 96, (k) => {
        k.translate(48, 48); k.fillStyle = '#fff';
        for (let i = 0; i < 9; i++) { k.save(); k.rotate((i / 9) * Math.PI * 2 + v); for (let x = 4; x < 46; x++) { const w = Math.sin(Math.min(1, x / 44) * Math.PI) * 8 + 1; k.fillRect(x, -1, 1, 2); if (x % 4 < 3) k.fillRect(x, -w / 2, 1, w); } k.restore(); }
      });
      return new THREE.MeshBasicMaterial({ map: pixTex(c), alphaTest: 0.5, colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    });
    for (const p of PROPS) {
      const x = wx(p.x), z = p.y * U;
      if (p.kind === 'palm') {
        const top = palmTop(p.v), h = -top.y * U;
        pole(x, z, 0.15, h, -Math.atan2(top.x, -top.y));
        const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), fronds[p.v % 3]);
        m.position.set(x + top.x * U, h, z); m.castShadow = true;
        this.root.add(m); this.palms.push({ m, ph: p.x * 0.01 });
      } else if (p.kind === 'umbrella') { pole(x, z, 0.05, 2.7); g.push(put(new THREE.ConeGeometry(1.5, 0.75, 16), x, 2.35, z)); }
      else if (p.kind === 'tower') {
        for (const dx of [-29, -10, 12, 32]) for (const dz of [-9, 8]) slab(x + dx * U, 0.8, z + dz * U, 0.24, 1.6, 0.24);
        slab(x, 1.7, z, 4.8, 0.36, 1.5); slab(x - 8 * U, 2.9, z - 0.1, 3, 2.1, 1.2); slab(x - 8 * U, 4.1, z, 4.1, 0.4, 1.6);
      } else if (p.kind === 'net') { pole(x - 59 * U, z, 0.09, 1.95); pole(x + 59 * U, z, 0.09, 1.95); slab(x, 1.72, z, 7.4, 0.1, 0.04); slab(x, 0.88, z, 7.4, 0.05, 0.04); for (let k = -11; k <= 11; k++) slab(x + k * 0.32, 1.3, z, 0.035, 0.85, 0.03); }
      else if (p.kind === 'cart') { slab(x, 0.95, z, 2.9, 1.1, 0.8); slab(x, 2.8, z, 3.1, 0.3, 1.2); pole(x - 1.2, z, 0.05, 2.8); pole(x + 1.2, z, 0.05, 2.8); }
      else if (p.kind === 'boards') for (const dx of [-11, 0, 11]) g.push(put(new THREE.CylinderGeometry(0.28, 0.28, 2.5, 8).scale(1, 1, 0.2), x + dx * U, 1.25, z));
      else if (p.kind === 'lamp') { pole(x, z, 0.09, 2.6); g.push(put(new THREE.SphereGeometry(0.3, 8, 6), x, 2.7, z)); }
      else if (p.kind === 'rocks') for (const [dx, w, h] of [[-24, 1.5, 0.8], [-3, 2, 1.7], [14, 1.4, 1.2], [27, 1.6, 0.8]]) g.push(put(new THREE.IcosahedronGeometry(w / 2, 1).scale(1, h / w * 1.6, 0.6), x + dx * U, h * 0.4, z - 0.1));
      else if (p.kind === 'bush') g.push(put(new THREE.IcosahedronGeometry(1, 1).scale(1.15, 0.8, 0.5), x, 0.4, z - 0.1));
      else if (p.kind === 'kayak') slab(x, 0.3, z, 3.6, 0.5, 0.7);
      else if (p.kind === 'castle') { slab(x, 0.3, z, 1.4, 0.6, 0.6); slab(x, 0.7, z, 0.5, 0.7, 0.4); }
      else if (p.kind === 'bench') slab(x, 0.5, z, 1.7, 0.7, 0.2);
      else if (p.kind === 'planter') slab(x, 0.7, z, 1, 1.4, 0.6);
    }
    const all = new THREE.Mesh(merged(g), mat); all.castShadow = true; this.root.add(all);
    const body = new THREE.LatheGeometry([[0, 0], [0.14, 0], [0.17, 0.5], [0.27, 0.8], [0.27, 1.12], [0.1, 1.22], [0.22, 1.32], [0.24, 1.55], [0, 1.72]].map(([a, b]) => new THREE.Vector2(a, b)), 7);
    this.folk = new THREE.InstancedMesh(body, mat, PEOPLE); this.folk.castShadow = true; this.folk.frustumCulled = false; this.root.add(this.folk);
  }

  /** Out past the swimmers: a moored boat, a raft and the buoy line. */
  private buildFloats(): void {
    const add = (o: THREE.Object3D, x: number, y: number, ph: number) => { o.position.set(wx(x), 0, y * U); this.root.add(o); this.afloat.push({ o, ph }); };
    const b = boatHull(boat(4)); b.scale.setScalar(0.8); add(b, 880, 592, 0);
    const c = boatHull(boat(2)); c.scale.setScalar(0.8); add(c, 220, 594, 2);
    const raft = new Boxes().add(0, 0.16, 0, 3, 0.24, 1.7, 0xe3b48a); for (let i = 0; i < 6; i++) raft.add(-1.25 + i * 0.5, 0.3, 0, 0.42, 0.06, 1.7, i % 2 ? 0xf0cba2 : 0xd9a57c);
    add(raft.mesh(), 1330, 598, 4);
    const buoys = new Boxes(); for (let i = 0; i < 46; i++) buoys.add(wx(16 + i * 31), 0.08, (612 + Math.sin(i * 0.7) * 3) * U, 0.24, 0.24, 0.24, i % 3 ? 0xfff6ec : 0xff6a52);
    this.root.add(buoys.mesh());
  }

  update(dt: number, v: PhaserView): void {
    this.t += dt * (v.reducedMotion ? 0.3 : 1);
    this.u.uTime.value = this.s.tide();
    this.camera.eye.set(0, -46, 60); this.camera.frame(v);
    for (const p of this.palms) {
      p.m.rotation.y = Math.sin(this.t * 0.9 + p.ph) * 0.07; p.m.rotation.z = Math.sin(this.t * 0.55 + p.ph * 3) * 0.09;
    }
    for (const f of this.afloat) { f.o.position.y = Math.sin(this.t * 1.1 + f.ph) * 0.05 - 0.02; f.o.rotation.z = Math.sin(this.t * 0.9 + f.ph) * 0.025; }
    let n = 0;
    this.s.walkers((x, y) => { if (n < PEOPLE) this.folk.setMatrixAt(n++, this.tmp.makeTranslation(wx(x), 0, y * U)); });
    this.folk.count = n; this.folk.instanceMatrix.needsUpdate = true;
    const step = (AREA * 2) / 2048 * 4; // whole shadow texels, so edges don't crawl
    const cx = Math.round(((v.x + v.w / 2 - OX) * U) / step) * step, cz = Math.round(((v.y + v.h / 2) * U) / step) * step;
    this.key.target.position.set(cx, 0, cz); this.key.position.copy(this.key.target.position).addScaledVector(SUN, 36);
  }
  dispose(): void { /* everything hangs off the scene */ }
}
