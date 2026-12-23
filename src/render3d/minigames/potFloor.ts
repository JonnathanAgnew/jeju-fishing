// Dropping the pots: the seabed map as real ground under clear water. Seen like the metal detector's beach
// (ground = the game plane, looking up it from the south), so clues sit exactly where Phaser and the rules
// have them. Kelp, crabs, shrimp, bubbles, the murk, sonar and skiff stay Phaser.
import * as THREE from 'three';
import type { FloorSet } from '../../ui/traps/seafloorArt';
import { NOISE, SHAFTS } from '../art/glsl';
import { makeCanvas, speckle } from '../art/sprites';
import type { Backdrop3D, PhaserView } from '../backdrop';
import { type Grade, lightRig, RIGS, tex, U } from '../kit3d';
import { WindowCamera } from '../windowCamera';
import { merged, NET, put, shadowOnly } from './shared';

export type PotFloorState = FloorSet;
const W = 480, H = 270, PAD = 16;
const wx = (x: number) => (x - W / 2) * U;

export class PotFloorBackdrop3D implements Backdrop3D<PotFloorState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(W / 2, 0, 6, 130);
  readonly grade: Grade = { ...RIGS.underwater.grade, blur: 0.12, bloom: 0.2, focus: 0.5, sat: 1.2 };
  private root = new THREE.Group();
  private u = { uTime: { value: 0 } };

  mount(s: PotFloorState): void {
    const { scene, root } = this;
    root.rotation.x = Math.PI / 2; scene.add(root); // built y-up, tipped toward the viewer
    const rig = lightRig(scene, 'underwater', { area: 18, at: new THREE.Vector3(0, 0, 8.4), sky: false, fog: false });
    root.add(rig.hemi, rig.key, rig.key.target, rig.fill);
    rig.hemi.position.set(0, 1, 0); rig.hemi.intensity = 0.55; rig.hemi.color.set(0xc4f0ec); rig.hemi.groundColor.set(0x2a6478);
    rig.key.position.set(-13, 24, 13); rig.key.intensity = 2.5; rig.key.color.set(0xf6fff0); rig.fill.position.set(4, 5, 14); rig.fill.intensity = 0.15;
    this.buildFloor(s); this.buildRocks(s);
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(40, 26).rotateX(-Math.PI / 2).translate(0, 0, 8.4), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz * 16.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vP; ${NOISE} ${SHAFTS} void main() { gl_FragColor = vec4(vec3(0.72, 0.98, 0.86) * shafts(vP.x + 300.0, vP.y * 0.9 + 30.0, uTime * 0.6) * 0.05, 1.0); }`,
    }));
    rays.renderOrder = 5; root.add(rays);
  }
  syncState(): void { /* the map is fixed for the day */ }

  /** Light net over a lit material, by ground position. */
  private wet<M extends THREE.MeshStandardMaterial>(mat: M, power: number): M {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <project_vertex>', `#include <project_vertex>
        vec4 gp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gp = instanceMatrix * gp;
        #endif
        vG = gp.xyz * 16.0;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vG; uniform float uTime; ${NOISE} ${NET}`)
        .replace('#include <opaque_fragment>', `
          vec2 cp = floor(vG.xz * 2.0) / 2.0 + vG.y * 0.4;
          float net = net2(cp * 0.036, uTime * 0.6) + 0.5 * net2(cp * 0.062 + 9.0, uTime * 0.8);
          outgoingLight += (outgoingLight + vec3(0.02, 0.05, 0.04)) * net * ${power.toFixed(2)} * smoothstep(0.0, 0.5, reflectedLight.directDiffuse.g);
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `potfloor${power}`;
    return mat;
  }

  private buildFloor(s: PotFloorState): void {
    const flat = s.bare.canvas();
    // Repeat the edge a little past the map, for the camera's shake and the lens.
    const wide = makeCanvas(W + PAD * 2, H + PAD * 2, (c) => { c.drawImage(flat, 0, 0, W + PAD * 2, H + PAD * 2); c.drawImage(flat, PAD, PAD); });
    // The painted tones double as relief: pale crests, dark hollows.
    const relief = makeCanvas(W + PAD * 2, H + PAD * 2, (c, w, h) => { c.filter = 'grayscale(1) blur(1px)'; c.drawImage(wide, 0, 0, w, h); });
    const bump = tex(relief, { smooth: true }); bump.colorSpace = THREE.NoColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry((W + PAD * 2) * U, (H + PAD * 2) * U).rotateX(-Math.PI / 2).translate(0, 0, (H / 2) * U),
      this.wet(new THREE.MeshStandardMaterial({ map: tex(wide), color: 0xf0f6ee, bumpMap: bump, bumpScale: 4, roughness: 0.95 }), 0.8));
    m.receiveShadow = true; this.root.add(m);
  }

  /** The painted columns again, standing up: tops line up with the map, faces drop to the sand below. */
  private buildRocks(s: PotFloorState): void {
    const side = this.wet(new THREE.MeshStandardMaterial({ map: tex(speckle(['#3c5c66', '#2c4a56', '#486a72', '#243e4a'], 32, 9, 0.4)), roughness: 0.95 }), 0.2);
    const cap = this.wet(new THREE.MeshStandardMaterial({ map: tex(speckle(['#7c9a92', '#96b0a2', '#6a8884', '#a8bca8', '#c08a94'], 32, 5, 0.45)), roughness: 0.9 }), 0.55);
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.02, 1, 6), [side, cap, cap], s.cells.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    s.cells.forEach((o, i) => {
      const edge = Math.max(0, 40 - o.y, o.y - 240, 30 - o.x, o.x - 450) / 40; // the reef climbs away at the map's corners
      const h = o.pit ? 0.06 : 0.34 + o.tone * 0.16 + edge * 1.1;
      m.compose(new THREE.Vector3(wx(o.x), h / 2, (o.y + 4) * U), q, new THREE.Vector3(4.15 * U, h, 3.5 * U));
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.setScalar(o.pit ? 0.3 : 0.72 + o.tone * 0.34));
    });
    mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh);
    if (!s.kelp.length) return;
    const shade = new THREE.Mesh(merged(s.kelp.map((k) => put(new THREE.BoxGeometry(0.14, k.h * U, 0.05), wx(k.x), (k.h * U) / 2 + 0.3, k.y * U + 0.1, 0, 0, -0.12))), shadowOnly());
    shade.castShadow = true; this.root.add(shade);
  }

  update(dt: number, v: PhaserView): void {
    this.u.uTime.value += dt * (v.reducedMotion ? 0.3 : 1);
    this.camera.eye.set(0, -46, 60); this.camera.frame(v);
  }
  dispose(): void { /* everything hangs off the scene */ }
}
