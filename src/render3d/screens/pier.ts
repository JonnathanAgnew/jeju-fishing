// The end of the pier at golden hour, framed three ways: your fisher (Avatar), your cat (Your Cat) and
// your boat on the water beside it (Boat Look).
import * as THREE from 'three';
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { AvatarSettings } from '../../state/GameState';
import type { BoatLook } from '../../ui/boatArt';
import type { CatPoseState } from '../../ui/shop/harborArt';
import type { PhaserView } from '../backdrop';
import { box, columns, contactShadow, darkWood, deck, flat, hexGrid, lightRig, lit, piling, rigWater, setRim, U, wire } from '../kit3d';
import { Boat, type Cat, type Fisher, ScreenSet } from './base';

export type PierState = { /** Paper lanterns along the pier. */ lanterns?: boolean } & (
  | { mode: 'avatar'; avatar: AvatarSettings }
  | { mode: 'cat'; cat: CatCosmetics }
  | { mode: 'boat'; boat: BoatLook; avatar: AvatarSettings; /** Phaser px per art pixel, as in the 2D preview. */ zoom: number });

const DY = 1.25; // deck height above the water

export class PierSet extends ScreenSet<PierState> {
  private me: Fisher | null = null;
  private tom: Cat | null = null;
  private shade: THREE.Mesh | null = null;
  private boat: Boat | null = null;
  private bob = new THREE.Group();
  private hop = 0;
  private wish = { st: {} as Partial<CatPoseState>, x: 0, flip: false };

  constructor() { super('sunset'); }

  mount(s: PierState): void {
    const g = this.grade;
    if (s.mode === 'avatar') { this.shot = { at: new THREE.Vector3(0, DY, 0), px: [86, 222], scale: 78, pitch: 0.16, yaw: -0.1, sway: 0.09 }; g.focus = 0.48; }
    else if (s.mode === 'cat') { this.shot = { at: new THREE.Vector3(0, DY, 0), px: [138, 214], scale: 64, pitch: 0.19, sway: 0.09 }; g.focus = 0.32; }
    else { this.shot = { at: new THREE.Vector3(0, 0, 0), px: [138, 178], scale: s.zoom * 16, pitch: 0.21, yaw: -0.12 }; g.focus = 0.44; }
    // Close to the lens: a finer blur and less bloom keep the figure crisp against the low sun.
    Object.assign(g, { blur: 0.55, bloom: 0.2, exposure: 0.94, sat: 1.2 });
    this.rig = lightRig(this.scene, 'sunset', { area: s.mode === 'boat' ? 13 : 7 });
    // The cat's pale fur sits right against the glare: less bloom and rim, or its outline melts away.
    if (s.mode === 'cat') g.bloom = 0.08;
    setRim(this.scene, 0xffb070, s.mode === 'boat' ? 0.45 : s.mode === 'cat' ? 0.14 : 0.3, [0.6, 0.8]);
    this.bed();
    this.coast(s.mode);
    if (s.mode === 'boat') this.mooring(s); else this.pierEnd(s);
    this.ember(34, { x: [-6, 7], y: [0.4, 5], z: [-9, 2] }, [0xffa040, 0xffd27a, 0xff7a3a], 0.04, 0.035);
  }

  // ---------- scenery ----------
  private coast(mode: PierState['mode']): void {
    this.peaks({ hallasan: [mode === 'boat' ? -30 : -34, -88], seongsan: mode === 'boat' ? [-9, -60, 0.9] : [20, -64, 1], tint: 0xb27a86, near: 0x9a6678 });
    // Basalt breakwater with a striped lighthouse.
    const far = mode === 'boat' ? -26 : -30, x0 = mode === 'boat' ? 5.5 : 5.2;
    this.scene.add(columns(hexGrid(x0, x0 + 17, far - 1.6, far + 1.6, (x, z) => ({ top: 0.55 + Math.sin(x * 5.1 + z * 7.7) * 0.28, bottom: -2.5, tint: 0xe4d4e0 }), 0.7)));
    const L = x0 + 1.6;
    for (let i = 0; i < 6; i++) {
      const r = 0.62 - i * 0.055, m = this.add(new THREE.Mesh(new THREE.CylinderGeometry(r - 0.05, r, 0.72, 10), flat(i % 2 ? 0xf4ead8 : 0xd8432e))); m.position.set(L, 1.1 + i * 0.72, far); m.castShadow = true;
    }
    const lampGlass = this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 8), lit(0xffd890, 2.2))); lampGlass.position.set(L, 5.35, far);
    const cap = this.add(new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.42, 8), flat(0x3a2c40))); cap.position.set(L, 5.8, far);
  }

  /** Where the fisher or the cat stands. */
  private pierEnd(s: PierState): void {
    const wide = s.mode === 'avatar', back = wide ? -1.25 : -1.15;
    this.water = this.add(rigWater('sunset', { w: 300, d: 230, z: -70, posts: [[-3.4, back - 0.1, 0.24], [1.75, back - 0.1, 0.24], [6.9, back - 0.1, 0.24]] }));
    this.scene.add(deck(-9, 11, back, 4.6, DY, 4));
    for (const x of [-3.4, 1.75, 6.9]) this.scene.add(piling(x, back - 0.1, DY + 0.75));
    // Rope slung between the posts.
    const p = (x: number) => new THREE.Vector3(x, DY + 0.5, back - 0.1);
    for (const [a, b] of [[-3.4, 1.75], [1.75, 6.9]]) { const w = wire(p(a), p(b), 0.3); (w.mesh.material as THREE.MeshBasicMaterial).color.set(0xb08a5c); w.mesh.castShadow = true; w.mesh.scale.setScalar(1); this.scene.add(w.mesh); }

    if (s.lanterns) {
      for (const x of [-3.4, 6.9]) this.pole(x, back - 0.1, 3, DY);
      this.paper([-3.4, DY + 3, back - 0.1], [6.9, DY + 3, back - 0.1], 11, 0.7, 0.62);
    }
    if (s.mode === 'avatar') {
      this.lampPost(1.35, DY, -0.85, 3.05, 7, -0.55);
      this.crate(-1.05, DY, -0.75, 0.62, 0.2); this.float(-1.02, DY + 0.53, -0.74, 0xf39a2b, 0.17); this.float(-0.7, DY, -0.4, 0xe0402a, 0.17);
      this.ropeCoil(0.98, DY, 0.15, 0.25);
      this.me = this.fisher(s.avatar, 0, DY, 0, 1, 0.34, true);
      this.scene.add(contactShadow(1.25, 0.6, 0, DY + 0.02, 0.05, 0.6));
      this.gull(1.75, DY + 0.75, back - 0.1, 0.75);
    } else if (s.mode === 'cat') {
      this.lampPost(-1.75, DY, -0.7, 2.75, 7, 0.55);
      this.crate(-1.35, DY, -0.35, 0.66, 0.25); this.float(1.35, DY, -0.55, 0xf39a2b, 0.2); this.float(1.68, DY, -0.3, 0xe0402a, 0.17);
      this.ropeCoil(-1.1, DY, 0.75, 0.25);
      const pail = this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.36, 10), new THREE.MeshStandardMaterial({ color: 0x3aa6b0, roughness: 0.5 }))); pail.position.set(-1.34, DY + 0.75, -0.35); pail.castShadow = true;
      this.gull(1.75, DY + 0.75, back - 0.1, 0.6);
      this.shade = this.add(contactShadow(1.5, 0.62, 0, DY + 0.02, 0.04, 0.6));
      this.tom = this.cat(s.cat, 0, DY, 0, 1, 0.22);
    }
  }

  /** Your boat on a mooring, a lantern-lit pier behind it. */
  private mooring(s: PierState & { mode: 'boat' }): void {
    const piles: [number, number][] = [[-8.6, -3.1], [-5.4, -3.1], [-2.2, -3.1], [-8.6, -5.9], [-5.4, -5.9], [-2.2, -5.9]];
    this.water = this.add(rigWater('sunset', { w: 300, d: 230, z: -70, posts: piles.map(([x, z]) => [x, z, 0.24]) }));
    this.scene.add(deck(-14, -2, -6, -3, DY, 9));
    for (const [x, z] of piles) this.scene.add(piling(x, z, DY + (z > -4 ? 0.7 : 0.2)));
    this.lampPost(-2.5, DY, -3.4, 3.3, 12, 0.6);
    const mast = box(0.18, 3.3, 0.18, darkWood([0.2, 1]), -8.4, DY + 1.65, -3.4), w = wire(new THREE.Vector3(-8.4, DY + 3.3, -3.4), new THREE.Vector3(-2.5, DY + 3.25, -3.4), 0.6);
    this.scene.add(mast, w.mesh);
    if (s.lanterns) { this.pole(-13.6, -3.4, 3.3, DY); this.paper([-13.6, DY + 3.3, -5.6], [-2.4, DY + 3, -5.6], 9, 0.7); this.paper([-13.6, DY + 3.3, -3.4], [-8.4, DY + 3.3, -3.4], 4, 0.4); this.pole(-13.6, -5.6, 3.3, DY); this.pole(-2.4, -5.6, 3, DY); }
    for (const [i, k] of [0.2, 0.42, 0.64, 0.86].entries()) { const at = w.at(k); this.lamp(at.x, at.y, at.z, i === 1 ? 8 : 0); }
    this.crate(-4.6, DY, -5, 1, 0.1); this.crate(-3.7, DY, -5.2, 0.8, 0.3); this.float(-6.4, DY, -4, 0xf39a2b); this.float(-6.9, DY, -4.4, 0xe0402a); this.ropeCoil(-3.4, DY, -3.7);
    this.gull(-5.4, DY + 0.7, -3.1, 1.1);
    // A marker buoy leaning in the swell on the open side.
    const buoy = this.add(new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 8), flat(0xe0402a))); buoy.position.set(4.6, 0.4, -5.5); buoy.rotation.z = 0.12;

    this.boat = new Boat(s.boat);
    this.bob.add(this.boat);
    this.me = this.fisher(s.avatar, 0, 0, 0, 1); this.me.pose = 'sit';
    this.add(this.bob);
  }

  // ---------- live ----------
  syncState(s: PierState): void {
    if (s.mode === 'avatar') this.me?.wear(s.avatar);
    else if (s.mode === 'boat' && this.boat?.paint(s.boat)) { this.hop = 1; this.splash(0, 0.6, this.boat.art.w * U * 0.9, 36, 0.7); }
  }
  /** The cat as the scene animates it; `x` is its stroll offset in Phaser px. */
  setCat(look: CatCosmetics, st: Partial<CatPoseState>, x: number, flip: boolean): void {
    this.wish = { st, x, flip };
    this.tom?.show(st, look);
  }

  protected tick(dt: number, t: number, v: PhaserView): void {
    const calm = v.reducedMotion ? 0.3 : 1;
    if (this.tom && this.shade) {
      const x = this.wish.x / this.shot.scale;
      this.tom.position.x = this.shade.position.x = x; this.tom.scale.x = this.wish.flip ? -1 : 1;
      this.shade.scale.x = this.wish.st.pose === 'sit' ? 1 : 1.35;
    }
    if (this.boat && this.me) {
      this.hop = Math.max(0, this.hop - dt * 1.7);
      this.bob.position.y = (Math.sin(t * 1.4) * 0.06) * calm + Math.sin(this.hop * Math.PI) * 0.28;
      this.bob.rotation.set(Math.sin(t * 0.9) * 0.03 * calm, 0.12 + Math.sin(t * 0.34) * 0.42 * calm, Math.sin(t * 1.1) * 0.025 * calm);
      this.bob.updateMatrixWorld();
      // The passenger rides the deck but always faces the camera, like every sprite.
      this.bob.localToWorld(this.me.position.copy(this.boat.seat));
    }
  }
}
