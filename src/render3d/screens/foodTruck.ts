// The Coastal Food Truck from outside, parked for the evening vignette. Colours and layout follow the 2D
// vignette's truck (ui/vignette/vignetteArt), so a graphics switch keeps the same truck.
import * as THREE from 'three';
import { PALETTE } from '../../config/gameConfig';
import { box, darkWood, flat, lit, wood } from '../kit3d';

const CREAM = 0xf4e8d8, TEAL = PALETTE.turquoise, TEAL_DARK = 0x1d8a8a, TRIM = 0x2a2036;
/** Body width and depth; the cab adds CAB in front. The group's origin is the middle of the body, on the ground. */
const W = 8.2, D = 3.6, CAB = 2.3, FLOOR = 0.75, ROOF = 4.35, F = D / 2;
const WIN = { x: -0.7, y: 2.75, w: 5, h: 1.35 };

export interface FoodTruck3D {
  g: THREE.Group;
  /** Where the cook steps in, and where steam leaves the roof, relative to the group. */
  step: THREE.Vector3; vent: THREE.Vector3;
  /** Serving window light, 0 (dark) to 1 (open for the night). */
  glow(k: number): void;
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

export function foodTruck3D(): FoodTruck3D {
  const g = new THREE.Group(), trim = flat(TRIM, 0.7);
  const band = (y0: number, y1: number, color: number) => g.add(box(W, y1 - y0, D, flat(color, 0.55), 0, (y0 + y1) / 2, 0));
  band(FLOOR, 1.1, TEAL_DARK); band(1.1, 1.8, TEAL); band(1.8, 2, PALETTE.tangerine); band(2, ROOF, CREAM);
  g.add(box(W + 0.16, 0.14, D + 0.16, flat(0xfffaf0, 0.6), 0, ROOF + 0.07, 0));

  // Cab: the same bands, with a windshield leaning back from the bonnet.
  const nose = new THREE.Shape([new THREE.Vector2(0, FLOOR), new THREE.Vector2(CAB, FLOOR), new THREE.Vector2(CAB, 1.85), new THREE.Vector2(1.15, 3.35), new THREE.Vector2(0, 3.35)]);
  const cab = new THREE.Mesh(new THREE.ExtrudeGeometry(nose, { depth: D - 0.3, bevelEnabled: false }), flat(CREAM, 0.55));
  cab.position.set(W / 2, 0, -(D - 0.3) / 2); cab.castShadow = cab.receiveShadow = true; g.add(cab);
  const front = F - 0.15;
  g.add(box(CAB + 0.04, 0.8, D - 0.24, flat(TEAL, 0.55), W / 2 + CAB / 2, 1.2, 0), box(CAB + 0.06, 0.16, D - 0.22, flat(PALETTE.tangerine), W / 2 + CAB / 2, 1.68, 0));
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
  const slats = 10, sw = (WIN.w + 0.8) / slats, orange = flat(PALETTE.tangerine), cream = flat(CREAM);
  for (let i = 0; i < slats; i++) {
    const m = i % 2 ? cream : orange, x = WIN.x - (WIN.w + 0.8) / 2 + (i + 0.5) * sw;
    const s = box(sw, 0.08, 1.5, m, x, ROOF - 0.42, F + 0.68); s.rotation.x = 0.36; g.add(s, box(sw * 0.92, 0.26, 0.05, m, x, ROOF - 0.8, F + 1.38));
  }

  const sign = roll(); sign.position.set(-0.7, ROOF + 0.85, 0.9); g.add(sign);
  for (const x of [-1.8, 0.4]) g.add(box(0.1, 0.5, 0.1, trim, x, ROOF + 0.3, 0.9));
  const vent = new THREE.Vector3(3, ROOF + 0.75, 0.3);
  g.add(box(0.5, 0.6, 0.5, flat(0x6a6372, 0.5), vent.x, ROOF + 0.4, vent.z), box(0.7, 0.1, 0.7, trim, vent.x, vent.y, vent.z));
  g.add(box(0.9, 0.14, 1.4, wood([0.5, 0.5]), -W / 2 - 0.45, 0.6, 0.9)); // the back step

  const lamp = new THREE.PointLight(0xffb050, 0, 11, 1.6); lamp.position.set(WIN.x, WIN.y, F + 1.5); g.add(lamp);
  return {
    g, step: new THREE.Vector3(-W / 2 - 0.75, 0, F + 0.5), vent,
    glow(k) { paneMat.color.copy(warm).multiplyScalar(0.1 + 1.25 * k); lamp.intensity = 13 * k; },
  };
}
