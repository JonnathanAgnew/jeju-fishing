// Photo Mode's look from the side. The eye slides round the scene while the lens shifts back the other way, so the plane the
// game's sprites stand on keeps its place on screen to the pixel and only what is behind or in front of it moves.
import * as THREE from 'three';
import { clampSwing } from '../systems/PhotoFrame';

const NEAREST = 4, FURTHEST = 60;
const eye = new THREE.Vector3(), ahead = new THREE.Vector3(), side = new THREE.Vector3();

/** How far off the camera's line of sight meets the plane z = 0, where most sets keep their subject. */
export function pivotOf(camera: THREE.Camera): number {
  camera.getWorldPosition(eye); camera.getWorldDirection(ahead);
  const d = Math.abs(ahead.z) > 0.05 ? -eye.z / ahead.z : FURTHEST;
  return Math.max(NEAREST, Math.min(FURTHEST, d > 0 ? d : FURTHEST));
}

/** Move the eye `degrees` round the point `pivot` ahead of it. Returns a function that undoes it exactly. */
export function swingCamera(camera: THREE.Camera, degrees: number, pivot: number): () => void {
  const slope = Math.tan((clampSwing(degrees) * Math.PI) / 180), was = camera.position.clone(), lens = camera.projectionMatrix.clone();
  side.setFromMatrixColumn(camera.matrixWorld, 0);
  camera.position.addScaledVector(side, slope * pivot);
  camera.projectionMatrix.elements[8] -= camera.projectionMatrix.elements[0] * slope;
  const settle = () => { camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld(); };
  settle();
  return () => { camera.position.copy(was); camera.projectionMatrix.copy(lens); settle(); };
}
