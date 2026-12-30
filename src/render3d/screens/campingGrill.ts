// The Lv.1 Portable Camping Grill, clean and cold on its hallabong crate, as in ui/truck/campingGrill.ts.
import * as THREE from 'three';
import { CAMPING_GRILL } from '../../ui/truck/campingGrill';
import { box, flat, wood } from '../kit3d';

/** About 1.1 wide and 1.5 tall, standing on y = 0. */
export function campingGrill3D(): THREE.Group {
  const g = new THREE.Group(), red = flat(0xc8442a, 0.5), dark = flat(0x3a1c1c), wire = flat(0xd4d0dc, 0.4), slat = wood([0.5, 0.1]);
  g.name = CAMPING_GRILL;
  g.add(box(0.98, 0.66, 0.78, flat(0x6e4326, 0.9), 0, 0.36, 0));
  for (const y of [0.14, 0.37, 0.6]) g.add(box(1.06, 0.18, 0.86, slat, 0, y, 0));
  const fruit = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), flat(0xf39a2b)); fruit.position.set(0, 0.37, 0.436); g.add(fruit);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = box(0.04, 0.34, 0.04, wire, sx * 0.36, 0.84, sz * 0.24); leg.rotation.z = sx * 0.4; g.add(leg); }
  g.add(box(0.9, 0.34, 0.6, red, 0, 1.12, 0), box(0.98, 0.05, 0.68, wire, 0, 1.33, 0));
  for (let i = 0; i < 9; i++) g.add(box(0.025, 0.03, 0.62, dark, -0.36 + i * 0.09, 1.36, 0));
  for (const x of [-0.24, 0, 0.24]) g.add(box(0.12, 0.07, 0.02, dark, x, 1.12, 0.305));
  for (const s of [-1, 1]) g.add(box(0.05, 0.12, 0.26, wire, s * 0.5, 1.18, 0));
  return g;
}
