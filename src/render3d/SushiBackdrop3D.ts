// The Pier Sunset Restaurant in 3D.
import * as THREE from 'three';
import type { SushiLive, SushiSetState } from '../ui/sushi/layout';
import type { Backdrop3D, PhaserView } from './backdrop';
import type { Grade } from './kit3d';

export class SushiBackdrop3D implements Backdrop3D<SushiSetState> {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera();
  readonly grade = {} as Grade;
  mount(_s: SushiSetState): void {}
  syncState(_s: SushiSetState): void {}
  setLive(_live: SushiLive): void {}
  update(_dt: number, _view: PhaserView): void {}
  dispose(): void {}
}
