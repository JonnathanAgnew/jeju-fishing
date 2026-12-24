// The Pier Sunset Restaurant from outside, for the evening vignette. Colours and layout follow the 2D vignette's house
// (ui/vignette/vignetteArt), so a graphics switch keeps the same house.
import * as THREE from 'three';
import { type Canvas, makeCanvas, planks, speckle } from '../art/sprites';
import { box, flat, pixTex, tex } from '../kit3d';

/** Wall width, height and depth. The group's origin is the middle of the floor. */
const W = 7.6, H = 3.3, D = 4.2, F = D / 2;
const DOOR = { w: 2.5, h: 2.7 };
const WIN = { x: 2.45, y: 1.6, w: 1.5, h: 1.75 };
/** Roof: eave and ridge half-sizes, and how far the ridge stands above the eaves. */
const EAVE = { x: 5.1, z: 3.4 }, RIDGE = 2.3, RISE = 2.5;
const NOREN_H = 0.95;
const HINOKI: [string, string, string, string] = ['#e6c795', '#d6b27c', '#c99a62', '#8a5f38'];

export interface SushiHouse3D {
  g: THREE.Group;
  /** Where the chef stops, beside the door, and where kitchen steam leaves the roof, relative to the group. */
  step: THREE.Vector3; vent: THREE.Vector3;
  /** Where the lanterns hang under the front eaves, left to right, relative to the group. */
  lanterns: THREE.Vector3[];
  /** Light behind the paper windows and the noren, 0 (dark) to 1 (open for the night). */
  glow(k: number): void;
}

/** One indigo panel with a row of white crests along the top. The middle ones carry half of the house's coral sun each. */
function norenPanel(sun: -1 | 0 | 1): Canvas {
  return makeCanvas(10, 15, (ctx) => {
    ctx.fillStyle = '#27356b'; ctx.fillRect(0, 0, 10, 15);
    ctx.fillStyle = '#1a244e'; ctx.fillRect(0, 14, 10, 1); ctx.fillRect(0, 0, 1, 15);
    ctx.fillStyle = '#f4ecd8';
    for (let x = 0; x < 10; x++) ctx.fillRect(x, 2 + [1, 0, 0, 1, 2][x % 5], 1, 1);
    ctx.fillStyle = '#f08060';
    if (sun) for (const [y, w] of [[7, 2], [8, 3], [9, 4], [10, 4]]) ctx.fillRect(sun < 0 ? 10 - w : 0, y, w, 1);
  });
}

/** A tiled hip roof whose slopes sag and whose corners lift. */
function roof(): THREE.Mesh {
  const cols = 28, rows = 8, pos: number[] = [], uv: number[] = [], index: number[] = [];
  // Four slopes, each a grid from its eave (v = 0) up to the ridge (v = 1).
  const slope = (at: (u: number) => [x: number, z: number], top: (u: number) => number, long: number) => {
    const first = pos.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows, [x, z] = at(u), corner = Math.pow(Math.abs(u * 2 - 1), 5) * (1 - v) * 0.42;
      pos.push(x + (top(u) - x) * v, RISE * Math.pow(v, 1.4) + corner, z * (1 - v));
      uv.push(u * long, v * 2);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = first + j * (cols + 1) + i; index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1); }
  };
  const { x, z } = EAVE;
  slope((u) => [(u * 2 - 1) * x, z], (u) => (u * 2 - 1) * RIDGE, 5);
  slope((u) => [(1 - u * 2) * x, -z], (u) => (1 - u * 2) * RIDGE, 5);
  slope((u) => [x, (1 - u * 2) * z], () => RIDGE, 3.4);
  slope((u) => [-x, (u * 2 - 1) * z], () => -RIDGE, 3.4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  const tiles = tex(makeCanvas(32, 32, (ctx) => {
    for (let c = 0; c < 4; c++) ['#34304a', '#464260', '#5e5a78', '#6e6a86', '#5e5a78', '#56526e', '#464260', '#3a3650'].forEach((color, i) => { ctx.fillStyle = color; ctx.fillRect(c * 8 + i, 0, 1, 32); });
    ctx.fillStyle = 'rgba(20,16,32,.45)'; for (let y = 7; y < 32; y += 8) ctx.fillRect(0, y, 32, 1);
  }), { repeat: [1, 1] });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.7, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function sushiHouse3D(): SushiHouse3D {
  const g = new THREE.Group();
  const cypress = (rx: number, ry: number) => new THREE.MeshStandardMaterial({ map: tex(planks(HINOKI, 64, 64, 8, 11), { repeat: [rx, ry] }), roughness: 0.8 });
  const wall = cypress(1, 0.9), beam = flat(0xc99a62), dark = flat(0x8a5f38);

  // Shell: back, sides, and a front with openings for the door and the two paper windows.
  g.add(box(W, H, 0.18, wall, 0, H / 2, -F), box(0.18, H, D, wall, -W / 2, H / 2, 0), box(0.18, H, D, wall, W / 2, H / 2, 0));
  const span = (x0: number, x1: number, y0: number, y1: number) => g.add(box(x1 - x0, y1 - y0, 0.18, cypress((x1 - x0) / 4, (y1 - y0) / 4), (x0 + x1) / 2, (y0 + y1) / 2, F));
  span(-W / 2, W / 2, DOOR.h, H);
  for (const s of [-1, 1]) {
    const across = (a: number, b: number, y0: number, y1: number) => span(Math.min(s * a, s * b), Math.max(s * a, s * b), y0, y1);
    const w0 = WIN.x - WIN.w / 2, w1 = WIN.x + WIN.w / 2, y0 = WIN.y - WIN.h / 2, y1 = WIN.y + WIN.h / 2;
    across(DOOR.w / 2, w0, 0, DOOR.h); across(w1, W / 2, 0, DOOR.h); across(w0, w1, 0, y0); across(w0, w1, y1, DOOR.h);
    g.add(box(0.16, H, 0.26, beam, s * (W / 2 - 0.02), H / 2, F), box(0.14, DOOR.h, 0.28, beam, s * (DOOR.w / 2 + 0.05), DOOR.h / 2, F));
  }
  const stone = new THREE.MeshStandardMaterial({ map: tex(speckle(['#4a4556', '#2a2632', '#3a3544', '#5a5568'], 32, 9, 0.4), { repeat: [3, 0.3] }), roughness: 0.95 });
  for (const s of [-1, 1]) { const w = (W - DOOR.w) / 2; g.add(box(w, 0.36, 0.34, stone, s * (DOOR.w + w) / 2, 0.18, F)); }

  // Paper windows: glowing paper behind a cypress lattice.
  const paper = new THREE.MeshBasicMaterial(), room = new THREE.MeshBasicMaterial();
  for (const s of [-1, 1]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.h), paper); pane.position.set(s * WIN.x, WIN.y, F + 0.02); g.add(pane);
    for (const k of [-0.5, -1 / 6, 1 / 6, 0.5]) g.add(box(0.07, WIN.h + 0.07, 0.08, dark, s * WIN.x + k * WIN.w, WIN.y, F + 0.09), box(WIN.w + 0.07, 0.07, 0.08, dark, s * WIN.x, WIN.y + k * WIN.h, F + 0.09));
  }

  // Through the door: a lit back wall, the counter with two plates, and its stools.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w + 1.6, DOOR.h), room); back.position.set(0, DOOR.h / 2, F - 1.7); g.add(back);
  g.add(box(DOOR.w + 1, 0.95, 0.6, cypress(1, 0.3), 0, 0.48, F - 1.2), box(DOOR.w + 1.1, 0.08, 0.75, flat(0xe6c795), 0, 1, F - 1.15));
  for (const [x, c] of [[-0.5, 0xf08060], [0.45, 0xf4ecd8]] as const) g.add(box(0.42, 0.06, 0.28, flat(0x2a2632), x, 1.07, F - 1.05), box(0.28, 0.1, 0.14, flat(c), x, 1.14, F - 1.05));
  for (const x of [-0.75, 0, 0.75]) g.add(box(0.34, 0.1, 0.34, flat(0x2a2632), x, 0.55, F - 0.55), box(0.1, 0.5, 0.1, flat(0x2a2632), x, 0.27, F - 0.55));

  // Noren on its rod, in front of the door.
  g.add(box(DOOR.w + 0.3, 0.07, 0.07, dark, 0, DOOR.h - 0.12, F + 0.2));
  const pw = DOOR.w / 4;
  for (let i = 0; i < 4; i++) {
    // Mostly its own colour: under orange light alone the indigo turns brown.
    const map = pixTex(norenPanel(i === 1 ? -1 : i === 2 ? 1 : 0));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(pw * 0.95, NOREN_H), new THREE.MeshStandardMaterial({ map, color: 0x5a5a66, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 1 }));
    cloth.position.set((i - 1.5) * pw, DOOR.h - 0.14 - NOREN_H / 2, F + 0.21 + (i % 2) * 0.03); g.add(cloth);
  }

  // Eaves, roof, and a ridge with a brass cap at each end.
  g.add(box(EAVE.x * 1.8, 0.16, EAVE.z * 1.8, dark, 0, H + 0.02, 0), box(EAVE.x * 1.84, 0.12, 0.12, flat(0xe6c795), 0, H - 0.02, EAVE.z * 0.92));
  const top = roof(); top.position.y = H + 0.06; g.add(top);
  g.add(box(RIDGE * 2 + 0.5, 0.3, 0.36, flat(0x56526e), 0, H + RISE + 0.12, 0), box(RIDGE * 2 + 0.6, 0.08, 0.44, flat(0x8a86a2), 0, H + RISE + 0.3, 0));
  for (const s of [-1, 1]) g.add(box(0.2, 0.5, 0.46, flat(0xe8b45a, 0.4), s * (RIDGE + 0.32), H + RISE + 0.22, 0));

  const lamp = new THREE.PointLight(0xffb050, 0, 9, 1.6); lamp.position.set(0, 1, F + 1.1); g.add(lamp);
  const paperTone = new THREE.Color(0xffc478), roomTone = new THREE.Color(0xffa850);
  return {
    g, step: new THREE.Vector3(-W / 2 - 0.55, 0, F + 0.9), vent: new THREE.Vector3(1.2, H + RISE + 0.5, 0),
    lanterns: [-3.75, -1.55, 1.55, 3.75].map((x) => new THREE.Vector3(x, H - 0.12, F + 0.65)),
    glow(k) { paper.color.copy(paperTone).multiplyScalar(0.12 + 1.05 * k); room.color.copy(roomTone).multiplyScalar(0.06 + 0.95 * k); lamp.intensity = 6 * k; },
  };
}
