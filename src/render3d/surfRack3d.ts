// The player's surfboards in the 3D Harbor (v0.8): the pier rack with its three places, and the board on
// show. Pixel art from ui/surf turned into solid wood and foam, like the moored boat.
import * as THREE from 'three';
import type { CustomSurfboardData, SurfboardDesign } from '../state/GameState';
import { boardLen, designKey, drawBoard } from '../ui/surf/boardArt';
import { paintRackPanel, rackHalf, rackSpot, type RackPlace } from '../ui/surf/rackArt';
import { makeCanvas } from './art/sprites';
import { box, darkWood, U, voxels } from './kit3d';
import { disposeTree } from './RenderCore';

/** A solid board standing on its tail at the group's origin, thicker along the stringer than at the rails. */
function solidBoard(d: SurfboardDesign, len: number, half: number): THREE.InstancedMesh {
  const w = Math.ceil(half) * 2 + 5, mid = Math.floor(w / 2);
  const c = makeCanvas(w, len + 6, (ctx) => drawBoard(ctx, d, { cx: mid, cy: Math.floor(len / 2) + 3, len, half }));
  return voxels(c, (x) => 1 + 2.2 * Math.max(0, 1 - ((x - mid) / half) ** 2), mid + 0.5, len + 5);
}

export class SurfRack3D extends THREE.Group {
  private key: string | null = null;
  private rack = new THREE.Group();
  private show = new THREE.Group();

  /** `rack` and `show`: where the rack's middle and the show board's tail stand; `lean` tips the show board (radians). */
  constructor(rack: THREE.Vector3, show: THREE.Vector3, lean: number) {
    super();
    this.rack.position.copy(rack); this.rack.rotation.x = -0.1;
    this.show.position.copy(show); this.show.rotation.set(-0.05, 0, lean);
    this.add(this.rack, this.show);
  }

  /** Rebuild when a board was saved, replaced or put on show. */
  sync(boards: (CustomSurfboardData | null)[], shown: SurfboardDesign | null): void {
    const key = [shown, ...boards.map((b) => b?.design ?? null)].map((d) => (d ? designKey(d) : '')).join('/');
    if (key === this.key) return;
    this.key = key;
    for (const g of [this.rack, this.show]) { disposeTree(g); g.clear(); }
    const c = makeCanvas(P.w + 2, P.h + 1, (ctx) => paintRackPanel(ctx, P, boards.map((b) => !b)));
    this.rack.add(voxels(c, (x, y) => (y >= P.h - 3 ? 9 : x < 4 || x > P.w - 3 ? 4 : 1.5), c.width / 2, c.height));
    const post = darkWood([0.2, 0.6]);
    for (const s of [-1, 1]) { // back legs
      const leg = box(0.16, 2.7, 0.16, post, s * (P.w / 2 - 1) * U, 1.25, -0.42);
      leg.rotation.x = 0.28; this.rack.add(leg);
    }
    boards.forEach((b, i) => {
      if (!b) return;
      const at = rackSpot(P, i), o = solidBoard(b.design, boardLen(b.design, P.len), rackHalf(P, b.design));
      o.position.set((at.x + 0.5 - c.width / 2) * U, (c.height - at.y) * U, 0.2);
      this.rack.add(o);
    });
    if (shown) this.show.add(solidBoard(shown, boardLen(shown, 54), 7));
  }
}
/** The rack's art, in pixels of its own small canvas. */
const P: RackPlace = { x: 1, y: 1, w: 50, h: 56, len: 50, half: 6 };
