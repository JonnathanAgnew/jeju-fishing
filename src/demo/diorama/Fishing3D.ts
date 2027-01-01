// Option B fishing: the sea cut open like an aquarium. The camera starts above the boat and follows the hook down.
import * as THREE from 'three';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { coral, kelp } from '../shared/backdrops';
import { CAUSTIC, NOISE, SHAFTS } from '../shared/glsl';
import { SEA, type SwimFish } from '../shared/sims';
import { boat, fish as fishArt, lanternfish, person, PLAYER, ROD_COLORS, speckle } from '../shared/sprites';
import { SPRITE_DENSITY } from '../../ui/hires';
import type { DemoCtx, DemoEvent } from '../shared/stage';
import { Billboard, Bits, box, columns, flat, Diorama, Embers, ground, halo, hexGrid, makeWater, pixTex, skyDome, U, waterTime } from './kit';
import { boat3D } from './Harbor3D';

const FRONT = 2.2;       // where the sea is cut open
const FLOOR = -(SEA.depth * U + 3.4);
const depthTint = (y: number): THREE.Color => new THREE.Color(0xb8f4ee).lerp(new THREE.Color(0x5a78d8), Math.min(1, -y / 16)).lerp(new THREE.Color(0x3a3a8a), Math.max(0, Math.min(1, (-y - 16) / 24)));

interface Swimmer { f: SwimFish; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>; w: number }

export class Fishing3D extends Diorama {
  private water: Reflector;
  private swimmers: Swimmer[] = [];
  private lure = new THREE.PointLight(0xffc870, 60, 13, 1.6);
  private lureCyan = new THREE.PointLight(0x40e8e8, 40, 12, 1.6);
  private lureHalo = halo(0xffc060, 5, 0.6);
  private glowMesh!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private hook: THREE.Group;
  private line: THREE.Line<THREE.BufferGeometry>;
  private rod!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private boatG = new THREE.Group();
  private tip = new THREE.Vector3();
  private base = new THREE.Vector3();
  private sheets: THREE.ShaderMaterial[] = [];
  private weeds: Billboard[] = [];
  private specks: Embers[] = [];
  private bits = new Bits(140);
  private sunRig: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private cy = 0;
  private dip = 0;
  private flying: { m: THREE.Mesh; t: number; x: number }[] = [];

  constructor(ctx: DemoCtx) {
    super(ctx);
    const s = this.scene;
    s.fog = new THREE.Fog(0x8cc8de, 60, 170);
    const sunDir = new THREE.Vector3(-10, 22, -12);
    s.add(skyDome([0xe8cfa0, 0x8cc4dc, 0x4a9cd0, 0x2a70b8], new THREE.Vector3(-14, 34, -26), 0xfff0c8, 0.003, 0.3));
    this.hemi = new THREE.HemisphereLight(0xe4f8ff, 0x3a7a90, 1.7); s.add(this.hemi);
    this.sunRig = this.sun(0xfff0d0, 2.6, sunDir, 18);

    // Back wall of water: gradient, light net and slanted beams, plus thinner beam sheets between the fish
    const sheet = (z: number, back: boolean, power: number) => {
      const h = -FLOOR + 1;
      const m = new THREE.ShaderMaterial({
        transparent: !back, depthWrite: back, fog: false, blending: back ? THREE.NormalBlending : THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uP: { value: power }, uZ: { value: z } },
        vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uTime, uP, uZ; varying vec3 vW; ${NOISE} ${CAUSTIC} ${SHAFTS}
          void main() {
            float d = max(0.0, -vW.y) * 16.0, x = vW.x * 16.0 + uZ * 23.0;
            float beam = shafts(x, d, uTime) * exp(-d / 150.0) * smoothstep(0.0, 20.0, d);
            ${back ? `
            float k = clamp(d / 690.0, 0.0, 1.0);
            float st = (floor(k * 34.0) + step(hash21(floor(vW.xy * 10.0)), fract(k * 34.0))) / 34.0;
            vec3 c = mix(vec3(0.04, 0.40, 0.44), vec3(0.012, 0.17, 0.33), smoothstep(0.0, 0.30, st));
            c = mix(c, vec3(0.007, 0.036, 0.13), smoothstep(0.20, 0.52, st)); c = mix(c, vec3(0.004, 0.006, 0.030), smoothstep(0.45, 0.86, st));
            float net = caustic(vec2(x, d) * 0.045, uTime * 0.7 + 20.0) * exp(-d / 130.0);
            c += (c * 1.2 + vec3(0.02, 0.07, 0.07)) * net * 0.8 + vec3(0.30, 0.62, 0.50) * beam * 0.35;
            gl_FragColor = vec4(c, 1.0);` : `
            gl_FragColor = vec4(vec3(0.36, 0.72, 0.58) * beam * uP, 1.0);`}
          }`,
      });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(90, h), m);
      p.position.set(0, -h / 2 - 0.02, z); p.renderOrder = back ? -1 : 4;
      this.sheets.push(m); s.add(p);
    };
    sheet(-9, true, 1); sheet(-4.5, false, 0.28); sheet(-1.2, false, 0.20); sheet(1.4, false, 0.13);

    // Rock frame: hexagonal basalt stepping down both sides, tinted by depth
    const rocks: Parameters<typeof columns>[0] = [];
    for (let level = 0; level < 9; level++) {
      const top = -1.2 - level * 4.8, reach = 14.4 - level * 0.42 + Math.sin(level * 2.3) * 0.9;
      for (const side of [-1, 1]) for (const c of hexGrid(reach, reach + 9, -8, 1.4, (x, z) => {
        const lip = Math.sin(x * 5 + z * 3 + level * 4) * 0.7;
        return x - reach < 1.0 + Math.sin(z * 1.8 + level) * 0.9 ? { top: top - 2.6 + lip, bottom: top - 4.8 } : { top: top + lip, bottom: top - 5.4 };
      }, 0.8)) rocks.push({ ...c, x: c.x * side + (side < 0 ? 0 : 0), tint: depthTint((c.top + c.bottom) / 2).getHex() });
    }
    s.add(columns(rocks));
    // Shore stacks above the waterline
    s.add(columns(hexGrid(-28, 28, -22, -11, (x, z) => { const d = Math.min(Math.hypot((x + 17) / 7, (z + 16) / 5), Math.hypot((x - 20) / 6, (z + 17) / 4)); return d > 1 ? null : { top: (1 - d) * 5.2 + Math.sin(x * 4 + z * 7) * 0.4, bottom: -1 }; })));
    s.add(ground(110, 12, 0, -3.5, (x, z) => FLOOR + 0.6 + Math.sin(x * 0.5) * 0.35 + Math.sin(x * 1.3 + z) * 0.2, speckle(['#3a3260', '#463c74', '#2c264e', '#564a86'], 64, 8, 0.4), 1.2));
    s.add(box(110, 10, 12, flat(0x1c1734, 1), 0, FLOOR - 4.75, -3.45));
    for (const [x, z] of [[-5.5, -4], [-1.2, -5.5], [5.2, -4.4]]) {
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.0, 2.6, 7), new THREE.MeshStandardMaterial({ color: 0x3a305c, roughness: 1, flatShading: true })); v.position.set(x, FLOOR + 1.7, z); s.add(v);
      const l = new THREE.PointLight(0xff7030, 16, 7, 1.6); l.position.set(x, FLOOR + 3.3, z + 0.3); const h = halo(0xff7a30, 2.6, 0.7); h.position.copy(l.position); s.add(l, h);
    }
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1, y = -5.4 - Math.floor(i / 2) * 4.8 + 1.1;
      const c = new Billboard(coral(i % 3), side * (13.2 - (i % 3) * 0.5), y, 1.0 - (i % 4) * 0.8, 0.5, 1.25); c.material.color.copy(depthTint(y)); s.add(c);
    }
    for (let i = 0; i < 9; i++) { const w = new Billboard(kelp(80 + (i % 3) * 16, i % 3), -11 + i * 2.7 + (i % 2), FLOOR + 0.5, -6 + (i % 3) * 1.4, 0.3, 1.1); w.material.color.set(0x7a9ae0); this.weeds.push(w); s.add(w); }

    // Fish
    for (const f of ctx.fishing.fish) {
      const lantern = f.id === 'lanternfish';
      const c = lantern ? lanternfish() : fishArt(f.id), w = c.width * U * 1.15, h = c.height * U * 1.15;
      const map = pixTex(c);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 10, 1), new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.4 }));
      m.castShadow = true; s.add(m); this.swimmers.push({ f, mesh: m, w });
      if (lantern) {
        const g = pixTex(lanternfish(true));
        this.glowMesh = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ map: g, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(2.6, 2.6, 2.6), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        m.add(this.glowMesh);
      }
    }
    s.add(this.lure, this.lureCyan, this.lureHalo, this.bits);

    // Hook and line
    this.hook = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xe8eef4, roughness: 0.3, metalness: 0.3, emissive: 0x9ab0c0, emissiveIntensity: 0.6 });
    const bend = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 14, Math.PI * 1.25), steel); bend.rotation.z = Math.PI * 0.95; bend.position.set(-0.2, -0.5, 0);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 6), steel); shank.position.y = -0.25;
    this.hook.add(bend, shank); s.add(this.hook);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(21 * 3), 3));
    this.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.85 })); this.line.frustumCulled = false; s.add(this.line);
    s.add(this.boatG);
    this.refit();

    this.water = makeWater({ w: 240, d: 160, x: 0, z: FRONT - 80, deep: 0x0f5f7c, shallow: 0x2ea8a8, sun: new THREE.Vector3(-14, 26, -26), sunColor: 0xc8b480, alpha: 0.62, sky: 0x7fc4dc });
    s.add(this.water);
    // Bright lip where the surface is cut
    const lip = new THREE.Mesh(new THREE.PlaneGeometry(120, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.15, 1.1), transparent: true, opacity: 0.85 })); lip.position.set(0, -0.05, FRONT); s.add(lip);

    this.specks.push(new Embers(60, { x: [-13, 13], y: [-22, -1], z: [-7, 2] }, [0xd8fff0, 0xa8f0e8], 0.03, 0.045), new Embers(90, { x: [-13, 13], y: [FLOOR + 1, -22], z: [-7, 2] }, [0x40e0ff, 0x5a8aff, 0x9a6aff], 0.02, 0.07));
    s.add(...this.specks);
    this.grade = { focus: 0.5, blur: 0.7, exposure: 1.0, sat: 1.14, bloom: 0.42, tint: 0xffffff };
  }

  private refit(): void {
    const b = boat(this.ctx.gear.boat);
    this.boatG.clear();
    const hull = boat3D(this.ctx.gear.boat);
    const rider = new Billboard(person(PLAYER, 'sit'), b.seat.x * U, -b.seat.y * U - 0.2, 0.35, 0.42, 1 / SPRITE_DENSITY);
    this.base.set(b.rodBase.x * U, -b.rodBase.y * U, 0.5); this.tip.set(b.rodTip.x * U, -b.rodTip.y * U, 0.5);
    this.rod = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: ROD_COLORS[this.ctx.gear.rod - 1], roughness: 0.5 })); this.rod.castShadow = true;
    this.boatG.add(hull, rider, this.rod);
    this.bendRod(0);
  }
  private bendRod(bend: number): void {
    const mid = this.base.clone().lerp(this.tip, 0.6); mid.y += 0.22;
    const end = this.tip.clone(); end.y -= bend;
    this.rod.geometry.dispose();
    this.rod.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(this.base, mid, end), 10, 0.055, 5);
  }
  override onShow(): void { this.cy = 0; this.dip = 0; this.refit(); }
  override onEvent(e: DemoEvent): void {
    const hx = this.ctx.fishing.hook.x * U;
    if (e.type === 'cast' || e.type === 'home' || e.type === 'land') {
      const n = e.type === 'land' ? 34 : 16;
      for (let i = 0; i < n; i++) this.bits.emit(hx, 0.05, 0.3, (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 3, { g: 12, life: 0.8, size: 1 + Math.random(), color: i % 3 ? 0xf0fcff : 0x9fe6f0 });
    }
    if (e.type === 'bite' && e.fish) for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28; this.bits.emit(e.fish.x * U, -e.fish.y * U, 0.6, Math.cos(a) * 4, Math.sin(a) * 4, 0, { life: 0.5, size: 2, color: 0xffe08a, power: 2.4 }); }
    if (e.type === 'land' && e.fish) { const src = this.swimmers.find((s) => s.f === e.fish)!.mesh; const m = new THREE.Mesh(src.geometry, src.material); this.scene.add(m); this.flying.push({ m, t: 0, x: hx }); }
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t, sim = this.ctx.fishing, { x, y } = this.ctx.look;
    const hx = sim.hook.x * U, hy = -sim.hook.y * U;
    const wantY = sim.state === 'idle' ? 0 : hy + (sim.state === 'sink' ? -1.6 : 1.2);
    this.cy += (wantY - this.cy) * Math.min(1, dt * 4.2);
    this.dip += ((this.cy < -2.5 ? 1 : 0) - this.dip) * Math.min(1, dt * 2.2);
    const d = this.dip;
    const pitch = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(33, 9, d) - y * 4);
    this.orbit(new THREE.Vector3(hx * 0.35 * d, Math.max(FLOOR + 6.5, this.cy - 0.6 - (1 - d) * 1.4), -0.5), THREE.MathUtils.lerp(24, 23, d), pitch, x * 0.2);
    // The day fades with depth; the abyss is lit by its own animals.
    const deep = Math.min(1, Math.max(0, -this.cy / 34));
    this.hemi.intensity = THREE.MathUtils.lerp(1.7, 0.5, deep); this.sunRig.intensity = THREE.MathUtils.lerp(2.6, 0.25, Math.min(1, deep * 1.6));
    this.sunRig.target.position.set(0, this.cy, 0); this.sunRig.position.set(-10, this.cy + 26, 14 * d - 12);

    const bob = Math.sin(t * 1.5) * 0.09;
    this.boatG.position.set(-this.tip.x, bob, 0); this.boatG.rotation.z = Math.sin(t * 1.2) * 0.02; this.boatG.rotation.x = Math.sin(t * 0.9) * 0.03;
    const bend = sim.onHook ? 0.45 + Math.sin(t * 17) * 0.1 : sim.state === 'reel' ? 0.1 : 0;
    this.bendRod(bend);
    const tx = 0, ty = this.tip.y + bob - bend, p = this.line.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= 20; i++) { const u = i / 20; p.setXYZ(i, tx + (hx - tx) * u * u, ty + (hy - ty) * u, 0.5); }
    p.needsUpdate = true;
    this.hook.position.set(hx, hy, 0.5); this.hook.visible = !sim.onHook;

    const yaw = Math.atan2(this.cam.position.x - hx * 0.35 * d, this.cam.position.z);
    for (const { f, mesh, w } of this.swimmers) {
      mesh.visible = f.away <= 0;
      const z = f.hooked ? 0.5 : f.lane * 2.4 - 0.9;
      if (f.hooked) { mesh.position.set(f.x * U, -f.y * U - w * 0.42, z); mesh.rotation.set(0, 0, Math.PI / 2 + Math.sin(t * 15) * 0.2); mesh.scale.x = 1; }
      else { mesh.position.set(f.x * U, -f.y * U, z); mesh.rotation.set(0, yaw * 0.6 + Math.sin(t * 5 + f.phase) * 0.16, Math.cos(t * 1.1 + f.phase) * 0.05); mesh.scale.x = f.vx < 0 ? -1 : 1; }
      mesh.material.color.copy(depthTint(mesh.position.y)); mesh.material.emissiveIntensity = f.id === 'lanternfish' ? 0.3 : THREE.MathUtils.lerp(0.42, 0.24, Math.min(1, -mesh.position.y / 36));
      if (f.id === 'lanternfish') {
        const pulse = 0.78 + Math.sin(t * 2.4) * 0.22, dir = mesh.scale.x;
        const at = f.hooked ? new THREE.Vector3(mesh.position.x - 0.7, mesh.position.y + 1.3, 1) : new THREE.Vector3(mesh.position.x + 1.3 * dir, mesh.position.y + 0.72, z + 0.4);
        this.lure.position.copy(at); this.lureCyan.position.set(mesh.position.x, mesh.position.y - 0.4, z + 1.2); this.lureHalo.position.copy(at);
        this.lure.visible = this.lureCyan.visible = this.lureHalo.visible = mesh.visible;
        this.lure.intensity = 60 * pulse; this.lureCyan.intensity = 34 * pulse; this.lureHalo.material.opacity = 0.55 * pulse;
        this.glowMesh.material.color.setScalar(1.6 + pulse * 1.2);
      }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t += dt / 0.7; const u = Math.min(1, f.t);
      f.m.position.set(f.x + (this.boatG.position.x - f.x) * u, 0.4 + Math.sin(u * Math.PI) * 3 + u * 0.6, 0.6); f.m.rotation.z = u * 5;
      if (u >= 1) { this.scene.remove(f.m); this.flying.splice(i, 1); }
    }
    this.weeds.forEach((w, i) => { w.rotation.z = Math.sin(t * 0.9 + i) * 0.08; });
    if (sim.state === 'sink' && hy < -0.6 && Math.random() < dt * 16) this.bits.emit(hx + Math.random() * 0.3, hy, 0.6, (Math.random() - 0.5) * 0.5, 2.6, 0, { life: 1.1, size: 1 + Math.random(), color: 0xb8f4ff });
    for (const m of this.sheets) m.uniforms.uTime.value = t;
    this.bits.tick(dt); waterTime(this.water, t);
    this.grade.blur = 0.8 - d * 0.35;
  }
  tickPoints(px: number): void { for (const e of this.specks) e.tick(this.t, px); }
  anchor(id: string): THREE.Vector3 | null {
    const h = this.ctx.fishing.hook;
    return id === 'hook' ? new THREE.Vector3(h.x * U, -h.y * U + 0.7, 0.5) : new THREE.Vector3(-1, 3.4, 0);
  }
}
