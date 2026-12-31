// The night cat in a WindowCamera set: the scene's own painter on a plane at z = 0, which always covers the same Phaser
// pixels, so the paws, the laser dot and the hit boxes in the scene agree with what the set shows.
import * as THREE from 'three';
import type { CatStage } from '../ui/cat/nightCat';
import type { Pen } from '../ui/shop/catStyle';
import { makeCanvas } from './art/sprites';
import { pixTex, U } from './kit3d';
import type { WindowCamera } from './windowCamera';

/** Canvas pixels per world px: the game canvas shows two. */
const DENSITY = 2;

export class CatLedge extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial> {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly map: THREE.Texture;
  private readonly pen: Pen;

  /** `selfLit` is how much he shows without any lamp on him, 0 to 1. */
  constructor(private readonly stage: CatStage, camera: WindowCamera, selfLit: number) {
    const { area } = stage, canvas = makeCanvas(area.w * DENSITY, area.h * DENSITY), ctx = canvas.getContext('2d')!, map = pixTex(canvas);
    super(new THREE.PlaneGeometry(area.w * U, area.h * U), new THREE.MeshLambertMaterial({
      map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: selfLit, transparent: true, depthWrite: false,
    }));
    this.ctx = ctx; this.map = map;
    this.position.copy(camera.toWorld(area.x + area.w / 2, area.y + area.h / 2));
    this.renderOrder = 5;
    ctx.scale(DENSITY, DENSITY);
    const pen = {
      fillStyle(c: number, a = 1) { ctx.fillStyle = `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`; return pen; },
      fillRect(x: number, y: number, w: number, h: number) { ctx.fillRect(x - area.x, y - area.y, w, h); return pen; },
    };
    this.pen = pen as unknown as Pen;
    this.repaint();
  }

  repaint(): void {
    const { area } = this.stage;
    this.ctx.clearRect(0, 0, area.w, area.h);
    this.stage.paint(this.pen);
    this.map.needsUpdate = true;
  }
}
