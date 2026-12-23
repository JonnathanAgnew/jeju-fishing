// A camera that lines a 3D set up with Phaser to the pixel, for scenes whose gameplay sprites stay in Phaser.
//
// World plane z = 0 is the game plane: Phaser point (px, py) is always at ((px - originX) / 16, (originY - py) / 16, 0),
// whatever the scroll, zoom or shake. The eye may move anywhere in front of that plane (raise it to look down
// onto a deck, slide it sideways for parallax): the projection is sheared so the plane never shifts on screen.
// Things behind the plane (z < 0) shrink and drift like a real set; things in front grow.
import * as THREE from 'three';
import type { PhaserView } from './backdrop';
import { U } from './kit3d';

export class WindowCamera extends THREE.PerspectiveCamera {
  /** Eye offset from the middle of the view, in world units. +y looks down on the set. */
  readonly eye = new THREE.Vector3(0, 0, 26);

  /** `originX/originY`: the Phaser world point that sits at the 3D origin. */
  constructor(readonly originX: number, readonly originY: number, near = 1, far = 420) { super(36, 16 / 9, near, far); }

  toWorld(px: number, py: number, z = 0): THREE.Vector3 { return new THREE.Vector3((px - this.originX) * U, (this.originY - py) * U, z); }

  /** Aim the window at what Phaser's camera shows. Call every update, after moving `eye`. */
  frame(v: PhaserView): void {
    const l = (v.x - this.originX) * U, r = l + v.w * U, t = (this.originY - v.y) * U, b = t - v.h * U;
    const x = (l + r) / 2 + this.eye.x, y = (t + b) / 2 + this.eye.y, d = this.eye.z, k = this.near / d;
    this.position.set(x, y, d); this.rotation.set(0, 0, 0);
    this.projectionMatrix.makePerspective((l - x) * k, (r - x) * k, (t - y) * k, (b - y) * k, this.near, this.far, this.coordinateSystem);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    this.updateMatrixWorld();
  }
  /** The projection only comes from frame(). */
  override updateProjectionMatrix(): void { /* set in frame() */ }
}

/** Where a 3D point shows up, in Phaser world pixels of the given view. Works with any camera. */
export function toPhaser(p: THREE.Vector3, camera: THREE.Camera, v: PhaserView): { x: number; y: number } {
  const q = p.clone().project(camera);
  return { x: v.x + (q.x * 0.5 + 0.5) * v.w, y: v.y + (0.5 - q.y * 0.5) * v.h };
}
