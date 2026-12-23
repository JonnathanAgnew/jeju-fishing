// Showcase side of the diorama kit: the building blocks live in src/render3d/kit3d.ts, shared with the game.
import * as THREE from 'three';
import type { Grade } from '../../render3d/kit3d';
import type { DemoCtx, DemoEvent } from '../shared/stage';

export * from '../../render3d/kit3d';

export interface Pick { id: string; box: THREE.Box3; hit(): void }

/** One diorama: its scene, camera rig, clickable volumes and per-frame logic. */
export abstract class Diorama {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 420);
  picks: Pick[] = [];
  grade: Grade = { focus: 0.46, blur: 1, exposure: 1, sat: 1.1, bloom: 0.55, tint: 0xffffff };
  t = 0;
  /** 0..1 progress of the Option C camera dive. */
  diving = 0;
  constructor(protected ctx: DemoCtx) {}
  abstract update(dt: number): void;
  abstract anchor(id: string): THREE.Vector3 | null;
  onEvent(_e: DemoEvent): void { /* optional */ }
  onShow(): void { /* optional */ }
  private fogBase: [number, number] | null = null;
  /** Place the camera on a sphere around a target. Narrow windows pull back so the set still fits. */
  protected orbit(target: THREE.Vector3, dist: number, pitch: number, yaw: number): void {
    const fit = Math.min(2.1, Math.max(1, 1.5 / this.cam.aspect));
    const d = dist * fit, fog = this.scene.fog;
    if (fog instanceof THREE.Fog) { this.fogBase ??= [fog.near, fog.far]; fog.near = this.fogBase[0] + d - dist; fog.far = this.fogBase[1] + d - dist; }
    this.cam.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * d, target.y + Math.sin(pitch) * d, target.z + Math.cos(yaw) * Math.cos(pitch) * d);
    this.cam.lookAt(target);
  }
  protected sun(color: number, power: number, from: THREE.Vector3, span: number, size = 2048): THREE.DirectionalLight {
    const s = new THREE.DirectionalLight(color, power);
    s.position.copy(from); s.castShadow = true; s.shadow.mapSize.set(size, size);
    Object.assign(s.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 90 });
    s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; s.shadow.radius = 3;
    this.scene.add(s, s.target);
    return s;
  }
}
