// The Coastal Food Truck from outside. Its proportions are the paint studio's picture (config/truckStudioData.ts), which
// it wears on its service side; every other side takes the average color of the picture at that height.
import * as THREE from 'three';
import { PALETTE } from '../../config/gameConfig';
import { TRUCK_PIC, TRUCK_SHAPE } from '../../config/truckStudioData';
import type { TruckLook } from '../../systems/TruckLook';
import { truckKey, truckPixelsOf, type TruckDress } from '../../ui/truck/truckPixels';
import { makeCanvas } from '../art/sprites';
import { box, darkWood, flat, lit, tex, wood } from '../kit3d';

const CREAM = 0xf4e8d8, TRIM = 0x2a2036;
/** Body width and depth; the cab adds CAB in front. The group's origin is the middle of the body, on the ground. */
const W = 8.2, D = 3.6, CAB = 2.3, FLOOR = 0.75, ROOF = 4.35, F = D / 2;
const WIN = { x: -0.7, y: 2.75, w: 5, h: 1.35 };
/** World units per picture pixel, up the body. */
const PX = (ROOF - FLOOR) / (TRUCK_SHAPE.body.y1 - TRUCK_SHAPE.body.y0 + 1);

export interface FoodTruck3D {
  g: THREE.Group;
  /** Where the cook steps in, and where steam leaves the roof, relative to the group. */
  step: THREE.Vector3; vent: THREE.Vector3;
  /** Serving window light, 0 (dark) to 1 (open for the night). */
  glow(k: number): void;
  /** The hatch over the serving window. It starts open. */
  hatch(how: NonNullable<TruckDress['hatch']>): void;
}

/** The painted side as a texture, and the average color of the paint between two heights, on the body or the cab. */
function coat(look: TruckLook | null) {
  const { w, h } = TRUCK_PIC, px = truckPixelsOf(look, { skin: true });
  const map = tex(makeCanvas(w, h, (c) => { const img = c.createImageData(w, h); img.data.set(px.subarray(0, img.data.length)); c.putImageData(img, 0, 0); }));
  map.name = truckKey(look);
  const average = (y0: number, y1: number, part: { x0: number; x1: number }) => {
    const sum = [0, 0, 0]; let n = 0;
    for (let y = rowAt(y1); y < rowAt(y0); y++) for (let x = part.x0 + 2; x <= part.x1 - 2; x++) { const i = (y * w + x) * 4; if (px[i + 3]) { n++; for (let k = 0; k < 3; k++) sum[k] += px[i + k]; } }
    return n ? (Math.round(sum[0] / n) << 16) | (Math.round(sum[1] / n) << 8) | Math.round(sum[2] / n) : TRIM;
  };
  return { map, average };
}
const rowAt = (y: number) => Math.round(TRUCK_SHAPE.body.y0 + (ROOF - y) / PX);

/** The part of the picture between two columns, standing on the ground line. */
function panel(map: THREE.Texture, x0: number, x1: number, wide: number): THREE.Mesh {
  const { w, h } = TRUCK_PIC, g = new THREE.PlaneGeometry(wide, h * PX), uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (x0 + uv.getX(i) * (x1 - x0)) / w);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.6, alphaTest: 0.5 }));
  m.position.y = ROOF + TRUCK_SHAPE.body.y0 * PX - (h * PX) / 2; m.receiveShadow = true;
  return m;
}

/** A sign face: a golden roll on dark planks. */
function roll(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(3.4, 0.85, 0.16, darkWood([1, 0.4]), 0, 0, 0));
  const bun = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.5, 4, 10), new THREE.MeshStandardMaterial({ color: 0xe0a048, emissive: 0x8a4a14, emissiveIntensity: 0.6, roughness: 0.7 }));
  bun.rotation.z = Math.PI / 2; bun.position.z = 0.14; g.add(bun);
  for (const x of [-0.5, 0, 0.5]) { const cut = box(0.08, 0.3, 0.06, flat(0x8a5020), x, 0.02, 0.4); cut.rotation.z = -0.4; g.add(cut); }
  return g;
}

export function foodTruck3D(look: TruckLook | null): FoodTruck3D {
  const g = new THREE.Group(), trim = flat(TRIM, 0.7), paint = coat(look), { body, cab: nosed } = TRUCK_SHAPE;
  for (const [y0, y1] of [[FLOOR, 1.4], [1.4, 2.3], [2.3, 2.45], [2.45, ROOF]]) g.add(box(W, y1 - y0, D, flat(paint.average(y0, y1, body), 0.55), 0, (y0 + y1) / 2, 0));
  const top = paint.average(ROOF - 0.35, ROOF, body);
  g.add(box(W + 0.16, 0.14, D + 0.16, flat(top, 0.6), 0, ROOF + 0.07, 0));
  const side = panel(paint.map, body.x0, body.x1 + 1, W); side.position.z = F + 0.012; g.add(side);

  // Cab: a windshield leaning back from the bonnet.
  const nose = new THREE.Shape([new THREE.Vector2(0, FLOOR), new THREE.Vector2(CAB, FLOOR), new THREE.Vector2(CAB, 1.85), new THREE.Vector2(1.15, 3.35), new THREE.Vector2(0, 3.35)]);
  const cab = new THREE.Mesh(new THREE.ExtrudeGeometry(nose, { depth: D - 0.3, bevelEnabled: false }), flat(paint.average(1.9, 3.35, nosed), 0.55));
  cab.position.set(W / 2, 0, -(D - 0.3) / 2); cab.castShadow = cab.receiveShadow = true; g.add(cab);
  const front = F - 0.15;
  g.add(box(CAB + 0.04, 0.98, D - 0.32, flat(paint.average(FLOOR, 1.75, nosed), 0.55), W / 2 + CAB / 2, 1.24, 0));
  const door = panel(paint.map, nosed.x0, nosed.x1 + 1, CAB); door.position.set(W / 2 + CAB / 2, door.position.y, front + 0.012); g.add(door);
  const pane = new THREE.Shape([new THREE.Vector2(0.25, 1.95), new THREE.Vector2(1.95, 1.95), new THREE.Vector2(1.05, 3.12), new THREE.Vector2(0.25, 3.12)]);
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(pane), new THREE.MeshStandardMaterial({ color: 0x4a6a8a, roughness: 0.2, metalness: 0.4 }));
  glass.position.set(W / 2, 0, front + 0.02); g.add(glass);
  g.add(box(0.3, 0.3, D - 0.1, trim, W / 2 + CAB + 0.05, 0.8, 0), box(0.1, 0.3, 0.4, lit(0xffe48a, 1.3), W / 2 + CAB + 0.04, 1.35, front - 0.35));

  // Wheels in dark arches.
  for (const x of [-2.6, 4.3]) for (const s of [1, -1]) {
    const disc = (r: number, d: number, z: number, m: THREE.Material) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 18), m); c.rotation.x = Math.PI / 2; c.position.set(x, 0.66, s * z); c.castShadow = true; g.add(c); };
    disc(0.86, 0.06, F, trim); disc(0.66, 0.4, F, flat(0x1c1826, 0.95)); disc(0.28, 0.44, F, flat(0xb8b8c6, 0.4));
  }

  // Serving window: a lit panel with a shelf of jars in front of it, a frame and a wooden ledge.
  const paneMat = new THREE.MeshBasicMaterial(), warm = new THREE.Color(0xffb858);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.h), paneMat); win.position.set(WIN.x, WIN.y, F + 0.02); g.add(win);
  for (const s of [-1, 1]) g.add(box(0.12, WIN.h + 0.24, 0.16, trim, WIN.x + s * (WIN.w / 2 + 0.06), WIN.y, F + 0.04), box(WIN.w + 0.24, 0.12, 0.16, trim, WIN.x, WIN.y + s * (WIN.h / 2 + 0.06), F + 0.04));
  g.add(box(WIN.w, 0.07, 0.1, darkWood([2, 0.1]), WIN.x, WIN.y + 0.1, F + 0.06));
  for (let i = 0; i < 8; i++) g.add(box(0.3, 0.32, 0.1, flat([0xe8603a, 0x6a9a3a, 0xf4ecd8, 0xf5d94a][i % 4]), WIN.x - 2.1 + i * 0.6, WIN.y + 0.3, F + 0.06));
  g.add(box(WIN.w + 0.6, 0.12, 0.7, wood([2, 0.3]), WIN.x, WIN.y - WIN.h / 2 - 0.12, F + 0.32));

  // Awning: striped slats sloping out over the window, each with a hanging tab.
  const awning = new THREE.Group(); awning.position.set(WIN.x, ROOF - 0.15, F); g.add(awning);
  const slats = 10, sw = (WIN.w + 0.8) / slats, orange = flat(PALETTE.tangerine), cream = flat(CREAM);
  for (let i = 0; i < slats; i++) {
    const m = i % 2 ? cream : orange, x = (i + 0.5) * sw - (WIN.w + 0.8) / 2;
    const s = box(sw, 0.08, 1.5, m, x, -0.27, 0.68); s.rotation.x = 0.36; awning.add(s, box(sw * 0.92, 0.26, 0.05, m, x, -0.65, 1.38));
  }
  // The same hatch let down: a ribbed steel shutter over the window.
  const shutter = new THREE.Group(), steel = flat(0x92949c, 0.5), rib = flat(0x6e7078, 0.5), rust = flat(0x9a5230, 0.95); shutter.visible = false; g.add(shutter);
  shutter.add(box(WIN.w + 0.6, 2, 0.1, steel, WIN.x, 3.12, F + 0.14));
  for (let i = 0; i < 7; i++) shutter.add(box(WIN.w + 0.6, 0.06, 0.05, rib, WIN.x, 2.26 + i * 0.29, F + 0.2));
  for (const [x, y, w] of [[-2.6, 3.7, 0.7], [-1.1, 2.5, 0.5], [0.6, 3.3, 0.6], [1.4, 2.3, 0.8], [-0.4, 3.9, 0.4]]) shutter.add(box(w, 0.1, 0.05, rust, x, y, F + 0.18));

  const sign = roll(); sign.position.set(-0.7, ROOF + 0.85, 0.9); g.add(sign);
  for (const x of [-1.8, 0.4]) g.add(box(0.1, 0.5, 0.1, trim, x, ROOF + 0.3, 0.9));
  const vent = new THREE.Vector3(3, ROOF + 0.75, 0.3);
  g.add(box(0.5, 0.6, 0.5, flat(0x6a6372, 0.5), vent.x, ROOF + 0.4, vent.z), box(0.7, 0.1, 0.7, trim, vent.x, vent.y, vent.z));
  g.add(box(0.9, 0.14, 1.4, wood([0.5, 0.5]), -W / 2 - 0.45, 0.6, 0.9)); // the back step

  const lamp = new THREE.PointLight(0xffb050, 0, 11, 1.6); lamp.position.set(WIN.x, WIN.y, F + 1.5); g.add(lamp);
  return {
    g, step: new THREE.Vector3(-W / 2 - 0.75, 0, F + 0.5), vent,
    hatch(how) { awning.visible = how !== 'shut'; awning.rotation.x = how === 'half' ? 0.7 : 0; shutter.visible = how === 'shut'; },
    glow(k) { paneMat.color.copy(warm).multiplyScalar(0.1 + 1.25 * k); lamp.intensity = 13 * k; },
  };
}
