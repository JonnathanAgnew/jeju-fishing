// The Pier Sunset Restaurant in 3D: the chef's view over a hinoki counter, out through the open front onto the pier
// and the sun going down behind Beomseom. Phaser draws the guests, their plates, the fillet, the knife and every popup
// on top, so the set is laid out in the Phaser pixels of ui/sushi/layout, in three parts:
//  - the view (sky, sun, sea) is one far picture painted in whole Phaser pixels, with islets and boats before it,
//  - the pier deck, its rail, the noren and the lanterns stand at their real depths and slide against that view,
//  - the shelf and the work counter are two planes tipped a little toward the eye. Everything lying on them is solved
//    from the pixels it has to cover, so the cutting board is exactly the rectangle the scene cuts on.
import * as THREE from 'three';
import type { WallItem } from '../config/regularsData';
import { FINISH_COLORS } from '../config/sushiData';
import { WALL_AT, wallCanvas, wallKey } from '../ui/regulars/wallArt';
import { BAR_AT, BOARD, HORIZON_Y, HUD_Y, OPENING, SHELF, SIDE_WINDOW, SUN, TRAYS, TROPHY_WALL, mountAt, type SushiLive, type SushiSetState } from '../ui/sushi/layout';
import { paintLane, SIDE_LANE } from '../ui/sushi/sideWindowArt';
import { mountLayers, paintWall } from '../ui/sushi/trophyWallArt';
import type { LegendMount } from '../systems/LegendWall';
import type { TruckLook } from '../systems/TruckLook';
import type { FestivalDress } from '../ui/festival/state';
import { campingGrill3D } from './screens/campingGrill';
import { foodTruck3D } from './screens/foodTruck';
import { NOISE } from './art/glsl';
import { type Canvas, type Ctx, makeCanvas, rng, speckle } from './art/sprites';
import type { Backdrop3D, PhaserView } from './backdrop';
import { Festival3D } from './festival3d';
import { box, contactShadow, deck, flat, type Grade, halo, pixTex, setRim, tex, U } from './kit3d';
import { disposeTree } from './RenderCore';
import { CatLedge } from './catLedge';
import { WindowCamera } from './windowCamera';

// ---------- layout ----------
const OX = 240, OY = 135;
const wy = (py: number): number => (OY - py) * U;
/** The eye rests level with the waterline, so the horizon keeps its pixel row whatever stands in front of it. */
const EYE = { up: wy(HORIZON_Y), back: 18 };
/** How much bigger than at z = 0 something at depth z must be to cover the same Phaser pixels. */
const depthScale = (z: number): number => (EYE.back - z) / EYE.back;
/** The point at depth z that shows up at Phaser (px, py). */
const at = (px: number, py: number, z: number): THREE.Vector3 => {
  const k = depthScale(z);
  return new THREE.Vector3((px - OX) * U * k, EYE.up + (wy(py) - EYE.up) * k, z);
};

/** A plane through the row `py0` at z = 0, tipped toward the eye by `tilt` radians. */
class Top {
  readonly up: THREE.Vector3;
  constructor(private py0: number, readonly tilt: number) { this.up = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt)); }
  /** The point `h` above the plane that shows up at Phaser (px, py). */
  at(px: number, py: number, h = 0): THREE.Vector3 {
    const drop = EYE.up - wy(py), z = (drop - (EYE.up - wy(this.py0)) + h / Math.cos(this.tilt)) / (drop / EYE.back + Math.tan(this.tilt));
    return at(px, py, z);
  }
  /**
   * A group standing on the plane, where one unit is one Phaser pixel. It leans along the line of sight, because this
   * wide a view would otherwise tip everything near its sides outward and turn round tubs into slanted ovals.
   */
  stand(px: number, py: number, h = 0): THREE.Group {
    const g = new THREE.Group(), p = this.at(px, py, h), k = U * depthScale(p.z), lean = ((OX - px) * U) / EYE.back, { y: c, z: s } = this.up;
    g.matrixAutoUpdate = false;
    g.matrix.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(lean * s, c, s), new THREE.Vector3(lean * c, -s, c)).scale(new THREE.Vector3(k, k, k)).setPosition(p);
    return g;
  }
}
const COUNTER_BACK = SHELF.y + SHELF.h, SHELF_FRONT = COUNTER_BACK - SHELF.edge;
/** Height of the cutting board's front edge in pixels, inside the layout's rectangle. */
const BOARD_EDGE = 5;
const shelfTop = new Top(SHELF_FRONT, 0.18), counterTop = new Top(COUNTER_BACK, 0.44);
/** How far the counter and shelf run past both sides of the screen, for the camera shake and the eye's drift. */
const SIDE = 40;
/** The open front, where the lintel, noren and lanterns hang. */
const FRONT = -6;
const NOREN = { drop: 17, panel: 80 };
const DECK_Y = EYE.up - 5.5, RAIL_Z = -27, RAIL_X = [30, 140, 250, 360, 470];
const LANTERN_X = [22, 162, 458];
const VIEW_Z = -380;

/** Lay pixels x0-x1, y0-y1 on a plane. The texture runs evenly in screen pixels, so one texel is one Phaser pixel. */
function sheet(on: Top, x0: number, y0: number, x1: number, y1: number, h: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1, 1, 16, 24), p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const q = on.at(x0 + uv.getX(i) * (x1 - x0), y1 - uv.getY(i) * (y1 - y0), h); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  return m;
}
/** A flat slab whose top covers exactly x0-x1, y0-y1; its sides drop from there onto the plane. */
function slab(on: Top, x0: number, y0: number, x1: number, y1: number, h: number, top: THREE.Material, side: THREE.Material): THREE.Group {
  const [a, b, c, d] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => on.at(x, y, h));
  const low = (p: THREE.Vector3) => p.clone().addScaledVector(on.up, -h), pts: THREE.Vector3[] = [];
  for (const [p, q] of [[d, c], [a, d], [c, b]]) pts.push(p, low(p), low(q), p, low(q), q);
  const g = new THREE.BufferGeometry().setFromPoints(pts); g.computeVertexNormals();
  const skirt = new THREE.Mesh(g, side), face = sheet(on, x0, y0, x1, y1, h, top), out = new THREE.Group();
  skirt.receiveShadow = true; face.castShadow = true;
  return out.add(face, skirt);
}
/** An upright box whose front covers the Phaser rectangle at depth z. */
function front(x0: number, y0: number, x1: number, y1: number, z: number, d: number, mat: THREE.Material | THREE.Material[]): THREE.Mesh {
  const a = at(x0, y0, z), b = at(x1, y1, z);
  return box(b.x - a.x, a.y - b.y, d, mat, (a.x + b.x) / 2, (a.y + b.y) / 2, z - d / 2);
}
const lathe = (profile: [number, number][], seg = 18) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const solid = (g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const painted = (c: Canvas, rough = 0.8) => new THREE.MeshStandardMaterial({ map: pixTex(c), roughness: rough });

// ---------- textures ----------
const rect = (c: Ctx, col: string, x: number, y: number, w = 1, h = 1) => { c.fillStyle = col; c.fillRect(x, y, w, h); };

/** Long pale cypress boards: a dark joint, a lit edge, and grain in broken strokes. */
function hinoki(w: number, h: number, board: number, tones: [light: string, mid: string, grain: string, joint: string], seed: number): Canvas {
  return makeCanvas(w, h, (c) => {
    const r = rng(seed);
    rect(c, tones[1], 0, 0, w, h);
    for (let y0 = 0; y0 < h; y0 += board) {
      for (let i = 0; i < w * board / 110; i++) {
        const x = Math.floor(r() * w), y = y0 + 1 + Math.floor(r() * (board - 1)), len = 8 + Math.floor(r() * 34);
        rect(c, r() < 0.55 ? tones[0] : tones[2], x, y, len, 1);
      }
      rect(c, tones[0], 0, y0, w, 1);
      rect(c, tones[3], 0, y0 + board - 1, w, 1);
    }
  });
}
/** The cutting board: pale and quiet in the middle, where the guide lines have to read. */
function boardFace(): Canvas {
  const { w } = BOARD, h = BOARD.h - BOARD_EDGE;
  return makeCanvas(w, h, (c) => {
    const r = rng(12);
    rect(c, '#eed6a8', 0, 0, w, h);
    for (let i = 0; i < 120; i++) rect(c, r() < 0.5 ? '#f2dcb2' : '#e8ce9c', Math.floor(r() * w), Math.floor(r() * h), 14 + Math.floor(r() * 40), 1);
    rect(c, '#fff0cc', 0, 0, w, 1); rect(c, '#f6e2b8', 0, 0, 1, h);
    rect(c, '#c89a62', 0, h - 1, w, 1); rect(c, '#d2a870', w - 1, 0, 1, h);
    for (const x of [6, w - 8]) { rect(c, '#d4b07a', x, 3, 1, h - 6); rect(c, '#f8e6c0', x + 1, 3, 1, h - 6); }
  });
}
/** Honed black stone, flecked. */
const basalt = (w: number, h: number): Canvas => makeCanvas(w, h, (c) => {
  const r = rng(31);
  rect(c, '#383342', 0, 0, w, h);
  for (let i = 0; i < w * h / 12; i++) rect(c, r() < 0.55 ? '#322d3b' : r() < 0.8 ? '#403a4c' : r() < 0.6 ? '#544d62' : '#252130', Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 2), 1);
});
/** A breaking wave, the same crest the 2D noren wears. */
const CREST = ['....#####.......', '..##....##......', '.#..###...#.....', '.#.#...#...#....', '#..#.#.#...#....', '#...##..#...##..', '#........##...##'];
/** One noren panel: indigo cotton in soft folds, a run of white wave crests along its foot. */
function norenPanel(): Canvas {
  const w = NOREN.panel - 2, h = NOREN.drop;
  return makeCanvas(w, h, (c) => {
    for (let x = 0; x < w; x++) { const fold = Math.sin((x / w) * Math.PI * 5 + 1); rect(c, fold > 0.7 ? '#354890' : fold < -0.75 ? '#1f2b5a' : '#27356b', x, 0, 1, h); }
    rect(c, '#1c2650', 0, 0, w, 2); rect(c, '#161e44', 0, h - 1, w, 1);
    for (let k = 0; k < 4; k++) {
      const x0 = 7 + k * 16;
      CREST.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') rect(c, '#f4f0e6', x0 + x, 7 + y); }));
      for (const [x, y] of [[12, 1], [14, 3], [10, -1]]) rect(c, '#d4d6e4', x0 + x, 7 + y);
    }
  });
}
/** A round paper lantern unrolled: ribs across, seams down. */
const lanternPaper = (): Canvas => makeCanvas(32, 16, (c) => {
  for (let y = 0; y < 16; y++) { const lit = 1 - Math.abs(y - 8.5) / 9; rect(c, y % 4 === 0 ? '#eab070' : lit > 0.7 ? '#fff0c4' : lit > 0.35 ? '#ffdc98' : '#f4b468', 0, y, 32, 1); }
});

/** An islet against the glow: a flat top of scrub over sheer rock, lit on the side that faces the sun, and its reflection. */
function islet(w: number, h: number, seed: number, sunRight: boolean, top: (u: number) => number): Canvas {
  const wet = Math.round(h * 0.5);
  return makeCanvas(w, h + wet, (c) => {
    const r = rng(seed), heights = Array.from({ length: w }, (_, x) => Math.max(1, Math.round(top((x + 0.5) / w) * h - (r() < 0.25 ? 1 : 0))));
    heights.forEach((y, x) => {
      const u = (sunRight ? x : w - 1 - x) / w, next = heights[x + (sunRight ? 1 : -1)] ?? 0, edge = next < y - 1;
      rect(c, '#5c3a5e', x, h - y, 1, y);
      if (y > 3) rect(c, '#4a3452', x, h - y, 1, 2 + (r() < 0.4 ? 1 : 0));
      for (let i = h - y + 3; i < h; i++) if (r() < u * 0.55) rect(c, '#85496a', x, i, 1, 1);
      if (edge) rect(c, '#e0806a', x, h - y, 1, Math.max(1, Math.round((y - next) * 0.8)));
      // Every other row of the mirror image, thinning out with the ripples.
      for (let i = 0; i < Math.min(wet, y * 0.6); i++) if ((x + i * 3) % 7 > i * 0.8) rect(c, i % 2 ? '#7a4668' : '#6a3e62', x, h + i, 1, 1);
    });
  });
}
const BEOMSEOM = (u: number) => u < 0.1 ? u * 5 : u < 0.2 ? 0.55 + (u - 0.1) * 3.6 : u < 0.66 ? 0.92 + 0.08 * Math.sin(u * 14) : u < 0.76 ? 0.84 - (u - 0.66) * 3.6 : u < 0.8 ? 0.2 : u < 0.93 ? 0.4 : 0.14;
const LOW_ISLET = (u: number) => Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)) * (0.8 + 0.2 * Math.sin(u * 17));
const HEADLAND = (u: number) => 0.12 + 0.88 * Math.pow(u, 1.6);

/** Fishing boat (mast, wheelhouse, lamps along a wire) and a smaller one farther out. */
const fishingBoat = (): Canvas => makeCanvas(26, 15, (c) => {
  const k = '#3a2446', m = '#5a3454';
  for (let i = 0; i < 4; i++) rect(c, i ? k : m, 1 + i, 9 + i, 23 - i * 2, 1);
  rect(c, m, 22, 8, 3, 1); rect(c, k, 6, 5, 6, 4); rect(c, '#ffcf80', 7, 6, 2, 1); rect(c, '#ffcf80', 10, 6, 1, 1);
  rect(c, k, 13, 1, 1, 8); rect(c, k, 19, 3, 1, 6);
  for (let x = 14; x < 19; x += 2) rect(c, '#ffe2a0', x, 3, 1, 1);
  rect(c, '#7a4668', 3, 13, 18, 1); rect(c, '#7a4668', 7, 14, 11, 1);
});
const skiff = (): Canvas => makeCanvas(12, 9, (c) => { rect(c, '#4a2c50', 1, 6, 10, 1); rect(c, '#4a2c50', 2, 7, 8, 1); rect(c, '#4a2c50', 5, 0, 1, 6); rect(c, '#7a4460', 6, 1, 1, 5); rect(c, '#7a4460', 7, 3, 1, 3); rect(c, '#7a4460', 8, 5, 1, 1); });
const gull = (): Canvas => makeCanvas(9, 8, (c) => { rect(c, '#f4e4dc', 2, 2, 3, 2); rect(c, '#f4e4dc', 1, 1, 2, 2); rect(c, '#e8a040', 0, 2); rect(c, '#2a1c30', 1, 1); rect(c, '#b898a4', 3, 4, 4, 1); rect(c, '#b898a4', 4, 3, 4, 1); rect(c, '#4a3450', 7, 3, 2, 1); rect(c, '#d88a50', 4, 5, 1, 3); });
/** A cut branch of hallabong: glossy leaves, one ripe fruit. */
const branch = (): Canvas => makeCanvas(30, 30, (c) => {
  const stem = (y: number) => Math.round(14 + Math.sin((29 - y) / 9) * 3);
  for (let y = 29; y > 5; y--) rect(c, '#6a4a34', stem(y), y);
  for (let i = 0; i < 7; i++) rect(c, '#6a4a34', stem(15) + i, 15 - Math.floor(i / 3));
  // Leaves start on the stem and taper away from it, lit along the top.
  const leaf = (x: number, y: number, dir: number) => {
    [[1, 1, 0], [2, 3, -1], [3, 3, -1], [4, 3, -2], [5, 2, -2], [6, 1, -2]].forEach(([dx, h, dy]) => { rect(c, '#3c6a42', x + dx * dir, y + dy, 1, h); if (h > 1) rect(c, '#78a85a', x + dx * dir, y + dy, 1, 1); });
  };
  for (const [y, dir] of [[21, -1], [17, -1], [19, 1], [12, -1], [10, 1], [7, -1], [6, 1]]) leaf(stem(y), y, dir);
  rect(c, '#d86a1e', 21, 16, 7, 6); rect(c, '#d86a1e', 22, 15, 5, 8); rect(c, '#f59a34', 21, 16, 5, 4); rect(c, '#ffc46a', 22, 16, 2, 2); rect(c, '#e88428', 23, 13, 3, 2);
});

// ---------- the view ----------
/** Sky, sun and sea as one picture in whole Phaser pixels. uDusk moves it from golden hour toward dusk. */
function buildView(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const x0 = -80, x1 = 560, y0 = -40, y1 = 140, a = at(x0, y0, VIEW_Z), b = at(x1, y1, VIEW_Z);
  const cols = (...c: number[]) => ({ value: c.map((v) => new THREE.Color(v)) });
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uDusk: { value: 0 }, uSun: { value: new THREE.Vector3(SUN.x, SUN.y, SUN.r) },
      uSky: cols(0xffc27a, 0xf99a62, 0xe8705a, 0xa4486a, 0x4a2a5e), uSkyDusk: cols(0xf08a5a, 0xcc5a60, 0x94406c, 0x523070, 0x241c4c),
      uSea: cols(0xf4a878, 0xc06a74, 0x74487c, 0x3c3a70), uSeaDusk: cols(0xb8607a, 0x74447c, 0x3c3270, 0x1e2250),
      uDisc: cols(0xfff2b8, 0xffb45a), uDiscDusk: cols(0xffc070, 0xf4683c),
    },
    vertexShader: `varying vec2 vP; void main() { vP = vec2(mix(${x0}.0, ${x1}.0, uv.x), mix(${y1}.0, ${y0}.0, uv.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uDusk; uniform vec3 uSun; uniform vec3 uSky[5], uSkyDusk[5], uSea[4], uSeaDusk[4], uDisc[2], uDiscDusk[2]; varying vec2 vP;
      ${NOISE}
      float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      float bayer(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
      vec3 sky(float f) { vec3 c = mix(uSky[0], uSkyDusk[0], uDusk); for (int i = 1; i < 5; i++) c = mix(c, mix(uSky[i], uSkyDusk[i], uDusk), clamp(f - float(i - 1), 0.0, 1.0)); return c; }
      vec3 sea(float f) { vec3 c = mix(uSea[0], uSeaDusk[0], uDusk); for (int i = 1; i < 4; i++) c = mix(c, mix(uSea[i], uSeaDusk[i], uDusk), clamp(f - float(i - 1), 0.0, 1.0)); return c; }
      void main() {
        vec2 p = floor(vP); float d = bayer(p); vec3 c;
        vec3 discTop = mix(uDisc[0], uDiscDusk[0], uDusk), discLow = mix(uDisc[1], uDiscDusk[1], uDusk);
        if (p.y < ${HORIZON_Y}.0) {
          float up = (${HORIZON_Y}.0 - p.y) / 62.0, r = length(p + 0.5 - uSun.xy);
          // The warm colours climb higher around the sun.
          float f = clamp(up * 4.0 - 0.9 * exp(-r * r / 2600.0), 0.0, 4.0);
          c = sky(floor(f * 4.0 + d) / 4.0);
          float cloud = vnoise(vec2(p.x * 0.021 + uTime * 0.012, p.y * 0.21 + 4.0)) * 0.75 + vnoise(vec2(p.x * 0.07 + uTime * 0.02, p.y * 0.5)) * 0.25;
          float body = step(0.61 + (d - 0.5) * 0.07, cloud), lip = body * step(cloud, 0.68);
          c = mix(c, mix(c * vec3(0.80, 0.66, 0.80), discTop, lip * 0.42 * exp(-r * r / 14000.0)), body * 0.75 * smoothstep(0.04, 0.2, up));
          float ring = floor(clamp(1.0 - (r - uSun.z) / 30.0, 0.0, 1.0) * 4.0 + d) / 4.0;
          c += discTop * ring * 0.26;
          if (r < uSun.z) { float k = clamp((p.y - uSun.y + uSun.z) / (2.0 * uSun.z), 0.0, 1.0); c = mix(discTop, discLow, floor(k * 5.0 + d) / 5.0) * 1.7; }
        } else {
          float down = p.y - ${HORIZON_Y}.0 + 0.5;
          float f = clamp(pow(down / 34.0, 0.7) * 3.0, 0.0, 3.0);
          c = sea(floor(f * 4.0 + d) / 4.0);
          // Ripples are dashes that lengthen toward the pier; each row slides at its own pace.
          float len = 3.0 + down * 0.5, row = hash21(vec2(p.y, 7.0));
          float x = p.x + row * 40.0 + uTime * (0.6 + down * 0.05) * (row > 0.5 ? 1.0 : -1.0);
          float id = floor(x / len), flick = floor(uTime * 1.6 + hash21(vec2(id, p.y)) * 9.0);
          float h = hash21(vec2(id * 1.7 + p.y * 3.1, flick));
          c = mix(c, sea(max(f - 1.0, 0.0)), step(0.80, h) * 0.7);
          c = mix(c, sea(min(f + 0.8, 3.0)), step(h, 0.16) * 0.7);
          // The sun's path: solid under the disc, breaking into sparks as it widens.
          float off = abs(p.x + 0.5 - uSun.x), wide = 9.0 + down * 0.75, path = 1.0 - smoothstep(wide * 0.25, wide, off);
          float spark = step(1.0 - path * mix(0.95, 0.5, clamp(down / 26.0, 0.0, 1.0)), hash21(vec2(floor(x / (len * 0.6)) + p.y * 5.3, flick)));
          c = mix(c, mix(discTop, discLow, clamp(down / 40.0, 0.0, 1.0)) * 1.5, spark * 0.9);
          c += discLow * path * 0.12;
          if (down < 1.0) c = mix(c, discTop, 0.35);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(b.x - a.x, a.y - b.y), mat);
  m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, VIEW_Z);
  return m;
}

/** A pixel picture far out in the view, its left bottom corner at Phaser (px, py). */
class Far extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  readonly rest: THREE.Vector3;
  constructor(c: Canvas, px: number, py: number, z: number, readonly bob = 0) {
    const k = U * depthScale(z);
    super(new THREE.PlaneGeometry(c.width * k, c.height * k).translate(c.width * k / 2, c.height * k / 2, 0), new THREE.MeshBasicMaterial({ map: pixTex(c), alphaTest: 0.5 }));
    this.rest = at(px, py, z); this.position.copy(this.rest);
  }
  /** Shift by whole Phaser pixels, so the picture stays on the view's pixel grid. */
  shift(dx: number, dy: number): void { const k = U * depthScale(this.rest.z); this.position.set(this.rest.x + Math.round(dx) * k, this.rest.y + Math.round(dy) * k, this.rest.z); }
}

// ---------- props ----------
class PaperLantern extends THREE.Group {
  private paper = new THREE.MeshBasicMaterial({ map: pixTex(lanternPaper()) });
  private glow = halo(0xffa450, 54, 0.2);
  constructor(px: number, private phase: number) {
    super();
    const z = FRONT + 0.6, k = U * depthScale(z);
    this.position.copy(at(px, OPENING.y + 6, z)); this.scale.setScalar(k);
    const cap = flat(0x2a2230, 0.7);
    this.add(solid(new THREE.CylinderGeometry(0.4, 0.4, 14, 4), cap, 0, -7), solid(new THREE.CylinderGeometry(4, 4, 2, 12), cap, 0, -14), solid(new THREE.CylinderGeometry(4, 4, 2, 12), cap, 0, -33.5),
      new THREE.Mesh(lathe([[4, -33], [6.4, -31], [7.8, -28], [8.2, -24.5], [8.2, -22.5], [7.8, -19], [6.4, -16], [4, -14]], 16), this.paper), solid(new THREE.BoxGeometry(1, 5, 1), new THREE.MeshLambertMaterial({ color: 0xc8463a }), 0, -37));
    this.glow.position.set(0, -23.5, 4); this.add(this.glow);
    for (const o of this.children) o.castShadow = false;
  }
  tick(t: number, dusk: number, still: boolean): void {
    this.rotation.z = still ? 0 : Math.sin(t * 0.9 + this.phase) * 0.035;
    this.paper.color.setScalar(1.0 + dusk * 0.9);
    this.glow.material.opacity = 0.14 + dusk * 0.3;
  }
}

// ---------- the set ----------
export class SushiBackdrop3D implements Backdrop3D<SushiSetState> {
  readonly scene = new THREE.Scene();
  readonly camera = new WindowCamera(OX, OY);
  /** Sharp from the shelf down to the HUD; only the far view and the noren soften. */
  readonly grade: Grade = { focus: 0.36, blur: 0.35, exposure: 0.84, sat: 1.08, bloom: 0.3, tint: 0xfff8f0, cool: 0x80788c, warm: 0x8a826e };

  private t = 0;
  private dusk = 0;
  private live: SushiLive = { dusk: 0 };
  private view!: THREE.ShaderMaterial;
  private far: Far[] = [];
  private noren: THREE.Group[] = [];
  private cloth!: THREE.MeshLambertMaterial;
  private lanterns: PaperLantern[] = [];
  private railLamps = new THREE.MeshBasicMaterial();
  private hemi = new THREE.HemisphereLight(0xfff0e6, 0x9a8078, 1.5);
  private sun = new THREE.DirectionalLight(0xffd2a4, 2.3);
  private fill = new THREE.DirectionalLight(0xfff2e8, 1.15);
  private lamps: THREE.PointLight[] = [];
  private bar: THREE.Group | null = null;
  private tea: THREE.Group | null = null;
  private cat!: CatLedge;
  private festival: Festival3D | null = null;
  private wall: THREE.Group | null = null;
  private wallShown = '';
  private readonly dayLight = new THREE.Color(0xffd2a4);
  private readonly duskLight = new THREE.Color(0xe88a9a);
  private readonly dayHaze = new THREE.Color(1, 1, 1);
  private readonly duskHaze = new THREE.Color(0x8a7ab0);

  mount(s: SushiSetState): void {
    this.buildLights();
    this.buildOutside();
    if (s.festival) this.buildFestival(s.festival);
    this.buildFront();
    this.buildSideWindow(s.truck);
    this.buildTrophyWall(s.trophies);
    this.buildCounter();
    this.buildTrays();
    this.cat = new CatLedge(s.cat, this.camera, 0.35);
    this.scene.add(this.cat);
    this.live = s.live; this.dusk = s.live.dusk;
    this.syncState(s);
  }

  syncState(s: SushiSetState): void {
    if (s.fullBar && !this.bar) this.scene.add(this.bar = this.buildBar());
    if (!s.fullBar && !this.tea) this.scene.add(this.tea = this.buildTea());
    if (this.bar) this.bar.visible = s.fullBar;
    if (this.tea) this.tea.visible = !s.fullBar;
    this.setWall(s.wall);
    this.sun.shadow.needsUpdate = true;
  }

  setLive(live: SushiLive): void { this.live = live; }

  /** Little frames standing along the foot of the shelf, behind the cutting board. */
  private setWall(items: WallItem[]): void {
    const key = wallKey('sushi', items);
    if (key === this.wallShown) return;
    this.wallShown = key;
    if (this.wall) { this.scene.remove(this.wall); disposeTree(this.wall); }
    const { x, y, w, h } = WALL_AT.sushi, z = counterTop.at(OX, WALL_AT.sushi.y + WALL_AT.sushi.h).z, map = pixTex(wallCanvas('sushi', items)); map.name = key;
    const k = U * depthScale(z), face = new THREE.Mesh(new THREE.PlaneGeometry(w * k, h * k), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3, transparent: true, alphaTest: 0.05 }));
    face.position.copy(at(x + w / 2, y + h / 2, z));
    this.wall = new THREE.Group().add(face);
    this.scene.add(this.wall);
  }

  private buildLights(): void {
    const s = this.scene;
    // The sun itself is nearly level; its light comes from higher up, so tops are lit and shadows stay short of the board.
    this.sun.position.set(12, 30, -20); this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 2.5;
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 16, bottom: -16, near: 4, far: 70 });
    // Nothing that casts a shadow moves, so the map is drawn when the props change and not every frame.
    this.sun.shadow.autoUpdate = false;
    this.fill.position.set(-5, 12, 18);
    s.add(this.hemi, this.sun, this.sun.target, this.fill);
    for (const px of [120, 380]) { const l = new THREE.PointLight(0xffa858, 0, 16, 1.5); l.position.copy(at(px, 62, FRONT + 3)); this.lamps.push(l); s.add(l); }
    setRim(s, 0xffb878, 0.7, [0.5, 0.85]);
  }

  private buildOutside(): void {
    const s = this.scene, view = buildView(); this.view = view.material; s.add(view);
    const put = (c: Canvas, px: number, waterRow: number, line: number, z: number, bob = 0) => { const f = new Far(c, px, line + (c.height - waterRow), z, bob); this.far.push(f); s.add(f); };
    put(islet(48, 20, 3, true, BEOMSEOM), 95, 20, HORIZON_Y + 1, VIEW_Z + 30);
    put(islet(13, 6, 5, true, LOW_ISLET), 146, 6, HORIZON_Y + 1, VIEW_Z + 32);
    put(islet(150, 11, 9, false, HEADLAND), 362, 11, HORIZON_Y + 1, VIEW_Z + 30);
    put(fishingBoat(), 206, 13, HORIZON_Y + 8, VIEW_Z + 60, 1);
    put(skiff(), 344, 8, HORIZON_Y + 4, VIEW_Z + 50, 1);

    s.add(deck(-44, 44, RAIL_Z - 1, -7, DECK_Y, 4));
    // Shade under the boards, so the bright water never flickers through their joints.
    const under = new THREE.Mesh(new THREE.PlaneGeometry(100, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a1626 })); under.position.set(0, DECK_Y - 0.2, RAIL_Z + 9.5); s.add(under);
    const wood = new THREE.MeshLambertMaterial({ map: pixTex(hinoki(8, 32, 32, ['#a87a58', '#8a5f48', '#74503f', '#5a3c36'], 4)) }), k = depthScale(RAIL_Z);
    const rope = new THREE.MeshLambertMaterial({ color: 0xd8b48a });
    const foot = (HORIZON_Y - OY) + (EYE.up - DECK_Y) / k / U + OY, top = foot - 19;
    RAIL_X.forEach((px, i) => {
      s.add(front(px - 2, top, px + 2, foot + 1, RAIL_Z, 0.5, wood), front(px - 3, top - 1, px + 3, top + 1, RAIL_Z + 0.1, 0.7, wood));
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3 * U * k, 4 * U * k, 0.4), this.railLamps); lamp.position.copy(at(px, top - 3, RAIL_Z)); s.add(lamp);
      if (i) for (const [y, sag] of [[top + 4, 3], [top + 11, 2]]) {
        const pts = Array.from({ length: 9 }, (_, j) => { const u = j / 8; return at(RAIL_X[i - 1] + (px - RAIL_X[i - 1]) * u, y + Math.sin(Math.PI * u) * sag, RAIL_Z); });
        s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.5 * U * k, 4), rope));
      }
    });
    // Two mooring posts off the end of the pier, one of them taken.
    const dark = new THREE.MeshBasicMaterial({ color: 0x4a2f48 });
    s.add(front(270, 79, 274, 98, -60, 1, dark), front(279, 83, 283, 99, -58, 1, dark));
    s.add(new Far(gull(), 267, 79, -59));
  }

  /** Out on the pier, either side of the sun: two poles frame it, and nothing hangs between them. */
  private buildFestival(dress: FestivalDress): void {
    const f = this.festival = new Festival3D(dress, { tint: 0xe8c4c0, power: 1.05, seed: 3 });
    const spot = (px: number, py: number) => at(px, py, EYE.back - (EYE.back * (DECK_Y - EYE.up)) / (wy(py) - EYE.up));
    for (const px of [38, 440]) { const p = spot(px, 104); f.stall(p, 0.8 * depthScale(p.z)); }
    const mid = spot(358, 105); f.heart(mid, 0.72 * depthScale(mid.z));
    f.crowd([[222, 102, 0], [262, 101, 1], [276, 103, 0], [416, 101, 0], [64, 101, 1], [105, 102, 0]].map(([px, py, stroll]) => { const at = spot(px, py); return { at, scale: 0.8 * depthScale(at.z), stroll: !!stroll }; }));
    const rack = spot(268, 98); f.boards(rack, 0.6 * depthScale(rack.z));
    const flowers = spot(312, 109); f.planter(flowers, 0.7 * depthScale(flowers.z), 2);
    const k = depthScale(RAIL_Z), poles = [-10, 128, 280, 344, 490].map((px) => { const top = at(px, 57, RAIL_Z + 0.6); return f.mast(top.clone().setY(DECK_Y), top.y - DECK_Y, k * 0.7); });
    for (const [a, b, count] of [[0, 1, 5], [1, 2, 6], [3, 4, 6]]) f.string(poles[a], poles[b], { count, sag: 5 * U * k, scale: 0.55 * k });
    f.petalsIn(at(240, 70, -18), new THREE.Vector3(66, 14, 12), 40, 2);
    f.lamp(at(400, 84, -16), 26, 20).lamp(at(60, 84, -16), 22, 18);
    this.scene.add(f.finish());
  }

  /** Lintel, noren and lanterns across the top of the open front. */
  private buildFront(): void {
    const s = this.scene, w = 480 + SIDE * 2, k = U * depthScale(FRONT);
    const beam = painted(hinoki(w, 30, 30, ['#e0b47c', '#c99a62', '#b48450', '#8a5f38'], 14));
    const lintel = front(-SIDE, OPENING.y - 30, 480 + SIDE, OPENING.y, FRONT, 0.8, beam), rod = solid(new THREE.CylinderGeometry(1.1 * k, 1.1 * k, w * k, 8).rotateZ(Math.PI / 2), flat(0xc9a86a, 0.6));
    rod.position.copy(at(240, OPENING.y + 1, FRONT + 0.3)); lintel.castShadow = rod.castShadow = false;
    s.add(lintel, rod);
    const post = painted(hinoki(16, 100, 100, ['#d8aa70', '#b98650', '#a87644', '#8a5f38'], 15));
    for (const [a, b] of [[-SIDE, 8], [472, 480 + SIDE]]) { const p = front(a, OPENING.y, b, SHELF.y + 3, FRONT + 0.2, 0.08, post); p.castShadow = false; s.add(p); }
    const map = pixTex(norenPanel());
    this.cloth = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0xffffff, side: THREE.DoubleSide });
    const panel = new THREE.PlaneGeometry(NOREN.panel - 2, NOREN.drop).translate(0, -NOREN.drop / 2, 0);
    for (let px = -NOREN.panel / 2; px < 480 + NOREN.panel; px += NOREN.panel) {
      const g = new THREE.Group(); g.position.copy(at(px, OPENING.y + 1, FRONT + 0.3)); g.scale.setScalar(k);
      g.add(new THREE.Mesh(panel, this.cloth)); this.noren.push(g); s.add(g);
    }
    LANTERN_X.forEach((px, i) => { const l = new PaperLantern(px, i * 2.1); this.lanterns.push(l); s.add(l); });
  }

  /** The lane beside the restaurant, behind a cypress frame. The truck and the grill are models, sized for the pixels they cover. */
  private buildSideWindow(look: TruckLook | null): void {
    const s = this.scene, { x, y, w, h, frame: f } = SIDE_WINDOW, { truck, grill } = SIDE_LANE, back = FRONT - 3, stand = FRONT - 1.4;
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: pixTex(paintLane()) })), k = U * depthScale(back);
    lane.position.copy(at(x + w / 2, y + h / 2, back)); lane.scale.set(w * k, h * k, 1); s.add(lane);
    const van = foodTruck3D(look), kt = (truck.w * U * depthScale(stand)) / 10.5, foot = at(truck.x + truck.w / 2, truck.y, stand);
    van.glow(0); van.g.scale.setScalar(kt); van.g.position.copy(foot).add(new THREE.Vector3(-1.15 * kt, 0, -1.8 * kt)); s.add(van.g);
    const g = campingGrill3D(); g.scale.setScalar((17 * U * depthScale(stand)) / 1.1); g.position.copy(at(grill.x, grill.y, stand + 0.3)); s.add(g);
    const wood = painted(hinoki(60, 12, 12, ['#f0d09a', '#c99a62', '#b48450', '#553620'], 24));
    for (const [x0, y0, x1, y1] of [[x, y, x + w, y + f], [x, y + h - f, x + w, y + h + 2], [x, y, x + f, y + h], [x + w - f, y, x + w, y + h]]) { const b = front(x0, y0, x1, y1, FRONT, 0.4, wood); b.castShadow = false; s.add(b); }
  }

  /** The low wall by the left post. Its boards, fish and plates stand out from it one behind the other. */
  private buildTrophyWall(mounts: (LegendMount | null)[]): void {
    const s = this.scene, { x, y, w, h } = TROPHY_WALL;
    const seen = (c: Canvas, name = '') => { const map = pixTex(c); map.name = name; return new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.42, alphaTest: 0.5 }); };
    const back = front(x, y, x + w, y + h + 2, FRONT, 0.15, seen(paintWall())); back.castShadow = false; s.add(back);
    mounts.forEach((m, i) => {
      const at0 = mountAt(i);
      mountLayers(m).forEach(({ name, art, x: lx, y: ly }, k) => {
        const z = FRONT + 0.1 + k * 0.14, a = at(at0.x + lx, at0.y + ly, z), b = at(at0.x + lx + art.width / 2, at0.y + ly + art.height / 2, z);
        const layer = new THREE.Mesh(new THREE.PlaneGeometry(b.x - a.x, a.y - b.y), seen(art, name));
        layer.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, z); s.add(layer);
      });
    });
  }

  private buildCounter(): void {
    const s = this.scene, x0 = -SIDE, x1 = 480 + SIDE, w = x1 - x0;
    s.add(sheet(shelfTop, x0, SHELF.y, x1, SHELF_FRONT, 0, painted(hinoki(w, SHELF.h - SHELF.edge, 13, ['#f0d6a8', '#e6c795', '#dcb882', '#c08e58'], 21), 0.6)));
    const edge = front(x0, SHELF_FRONT, x1, COUNTER_BACK, 0, 0.3, painted(hinoki(w, SHELF.edge, SHELF.edge, ['#f6e2b8', '#c99a62', '#b98a56', '#7a5232'], 22)));
    edge.castShadow = false;
    s.add(edge, sheet(counterTop, x0, COUNTER_BACK, x1, HUD_Y, 0, painted(basalt(w, HUD_Y - COUNTER_BACK), 0.5)));
    // The counter's cypress nosing, which carries on under the HUD.
    s.add(slab(counterTop, x0, HUD_Y, x1, 310, 2 * U, painted(hinoki(w, 310 - HUD_Y, 28, ['#d8ac74', '#c99a62', '#bd8e58', '#8a5f38'], 23), 0.65), flat(0x553620)));
    // The shelf's own shade along the back of the counter.
    const shade = new THREE.MeshBasicMaterial({ map: pixTex(makeCanvas(2, 8, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 2; x++) if (y < 4 || (x + y) % 2 === 0) rect(c, `rgba(14,10,18,${y < 3 ? 0.6 : 0.34})`, x, y); })), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    shade.map!.wrapS = THREE.RepeatWrapping; shade.map!.repeat.set(w / 2, 1);
    s.add(sheet(counterTop, x0, COUNTER_BACK, x1, COUNTER_BACK + 8, 0.01, shade));

    const board = slab(counterTop, BOARD.x, BOARD.y, BOARD.x + BOARD.w, BOARD.y + BOARD.h - BOARD_EDGE, 6 * U, painted(boardFace(), 0.75), flat(0xb8844e, 0.8));
    s.add(this.shadowOn(BOARD.x - 9, BOARD.y - 4, BOARD.x + BOARD.w + 7, BOARD.y + BOARD.h + 8, 0.7), board);

    const bed = shelfTop.stand(23, 133);
    const cushion = solid(lathe([[15, 0], [17, 1.4], [17, 3], [14, 4.6], [0, 5]], 20), new THREE.MeshLambertMaterial({ color: 0x4a5ea4 })); cushion.scale.z = 0.7;
    bed.add(contactShadow(44, 32, 0, 0.2, 2, 0.5), cushion); s.add(bed);

    const vase = shelfTop.stand(455, 134), twigMap = pixTex(branch());
    const twig = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).translate(0, 15, 0), new THREE.MeshLambertMaterial({ map: twigMap, emissiveMap: twigMap, emissive: 0xffffff, emissiveIntensity: 0.55, alphaTest: 0.5, side: THREE.DoubleSide }));
    twig.position.y = 9;
    vase.add(contactShadow(22, 14, 0, 0.2, 1, 0.45), solid(lathe([[0, 0], [4, 0], [6.5, 3], [6.5, 7], [3, 11], [2.4, 13], [3.2, 14]]), flat(0x2a2632, 0.5)), twig);
    s.add(vase);
  }

  /** A soft dark pool on the counter over the given Phaser rectangle. */
  private shadowOn(x0: number, y0: number, x1: number, y1: number, alpha: number): THREE.Mesh {
    const c = makeCanvas(64, 64, (g) => {
      g.filter = 'blur(4px)'; rect(g, '#000', 9, 9, 46, 46);
    });
    return sheet(counterTop, x0, y0, x1, y1, 0.012, new THREE.MeshBasicMaterial({ map: tex(c, { smooth: true }), color: 0x08060c, transparent: true, opacity: alpha, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  }

  /** On the stone left of the board: the rice tub, nori, wasabi, ice, and the finishes in the colours of their buttons. */
  private buildTrays(): void {
    const T = TRAYS, root = this.scene, on = (px: number, py: number) => { const g = counterTop.stand(T.x + px, T.y + py); root.add(g); return g; };
    const tub = on(25, 25), copper = new THREE.MeshStandardMaterial({ color: 0xd88a48, roughness: 0.35, metalness: 0.4 });
    const cypress = painted(makeCanvas(48, 8, (c) => { for (let x = 0; x < 48; x++) rect(c, x % 6 === 5 ? '#a87a48' : x % 6 === 0 ? '#f4dcae' : '#e0be88', x, 0, 1, 8); }));
    tub.add(contactShadow(62, 54, 0, 0.1, 3, 0.8, 0x08060c), solid(lathe([[0, 0], [22, 0], [23, 11], [20.6, 11], [20, 6]], 32), cypress));
    for (const y of [3, 7]) tub.add(solid(new THREE.TorusGeometry(22.4 + y * 0.09, 0.7, 6, 32).rotateX(Math.PI / 2), copper, 0, y));
    const rice = painted(speckle(['#fff8ec', '#f0e8d8', '#fffdf6', '#d4c6b4'], 32, 6, 0.75), 0.9);
    // The lathe runs inward over the rice, so its faces look down.
    rice.side = THREE.DoubleSide;
    const mound = solid(lathe([[20.4, 6], [17, 8.4], [11, 10], [5, 10.8], [0, 11]], 24), rice); mound.castShadow = false;
    const paddle = new THREE.Group(); paddle.position.set(4, 11.6, 3); paddle.rotation.set(0.05, 0.7, 0.12);
    paddle.add(solid(new THREE.CylinderGeometry(5, 5, 1, 16).scale(1.3, 1, 0.8), flat(0xc99a62)), solid(new THREE.BoxGeometry(17, 1, 3), flat(0xc99a62), 13, 0, 0));
    tub.add(mound, paddle);

    (['Soy', 'Yuzu', 'Chili Oil'] as const).forEach((f, i) => {
      const b = on(9 + i * 17, 60), fill = new THREE.MeshStandardMaterial({ color: FINISH_COLORS[f], roughness: 0.25, emissive: FINISH_COLORS[f], emissiveIntensity: 0.3 });
      b.add(contactShadow(18, 14, 0, 0.1, 1, 0.8, 0x08060c), solid(lathe([[0, 0], [5, 0], [5.6, 1], [5.6, 13], [5, 14.4]], 16), fill), solid(lathe([[5.4, 14], [2.6, 18], [2.4, 21]], 14), flat(0xd8e6ea, 0.2)), solid(new THREE.CylinderGeometry(3, 2.6, 4, 10), flat(0xd8ac70, 0.6), 0, 22.6));
    });

    const nori = on(68, 13), sheetMat = painted(speckle(['#24352c', '#2c4236', '#1a2820', '#3c5444'], 24, 5, 0.6), 0.5);
    nori.add(contactShadow(32, 38, 0, 0.1, 1.5, 0.75, 0x08060c), solid(new THREE.BoxGeometry(24, 1.4, 27), flat(0xf0e6d0, 0.9), 0, 0.7));
    for (let i = 0; i < 3; i++) { const n = solid(new THREE.BoxGeometry(18, 0.9, 20), sheetMat, 0, 2 + i, 0); n.rotation.y = (i - 1) * 0.08; nori.add(n); }

    const wasabi = on(93, 13), glaze = new THREE.MeshStandardMaterial({ color: 0xf0f4ea, roughness: 0.3, side: THREE.DoubleSide });
    wasabi.add(contactShadow(30, 30, 0, 0.1, 1.5, 0.75, 0x08060c), solid(lathe([[0, 0], [6, 0], [10.6, 3.4], [10.4, 4], [6, 1.6], [0, 1.4]], 24), glaze),
      solid(lathe([[6, 1.4], [5.4, 4], [3, 6.6], [0, 7.4]], 12), new THREE.MeshStandardMaterial({ color: 0x93bc4c, roughness: 0.9, flatShading: true, side: THREE.DoubleSide })));

    // Crushed ice in a steel tray, for the sashimi.
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8c6d2, roughness: 0.35, metalness: 0.3 }), x0 = T.x + 56, y0 = T.y + 30, x1 = T.x + T.w, y1 = T.y + T.h - 4;
    root.add(this.shadowOn(x0 - 5, y0 - 3, x1 + 6, y1 + 9, 0.75), slab(counterTop, x0, y0, x1, y1, 4 * U, steel, flat(0x74808e, 0.4)));
    root.add(sheet(counterTop, x0 + 2, y0 + 2, x1 - 2, y1 - 2, 4.1 * U, flat(0x4a6a86)));
    const r = rng(6), cols = 9, rows = 6, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3(), tint = new THREE.Color();
    const ice = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, emissive: 0x5a90b0, emissiveIntensity: 0.35, flatShading: true }), cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      const p = counterTop.at(x0 + 5 + (i % cols) * 4.75 + r(), y0 + 4.5 + Math.floor(i / cols) * 4.5 + r(), 4.2 * U);
      q.setFromEuler(new THREE.Euler(r() * 2, r() * 3, r() * 2));
      ice.setMatrixAt(i, m4.compose(p, q, size.setScalar((3.4 + r() * 1.4) * U * depthScale(p.z)))); ice.setColorAt(i, tint.set(r() < 0.3 ? 0xffffff : r() < 0.6 ? 0xd4ecf8 : 0xb0d4ea));
    }
    ice.castShadow = true; root.add(ice);
  }

  /** The Full Bar: a small lit cabinet of bottles and glasses standing on the counter. */
  private buildBar(): THREE.Group {
    const B = BAR_AT, g = new THREE.Group(), z = counterTop.at(0, B.y + B.h).z, d = 1.1, x1 = B.x + B.w, y0 = B.y + 4, y1 = B.y + B.h, k = U * depthScale(z);
    // Leans along the line of sight like everything on the counter, so its near side doesn't swing out over the board.
    const lean = ((OX - (B.x + B.w / 2)) * U) / EYE.back;
    g.matrixAutoUpdate = false; g.matrix.set(1, 0, lean, -lean * z, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    const wood = painted(hinoki(B.w, 8, 8, ['#e6c795', '#d0a46c', '#c0925a', '#8a5f38'], 41)), trim = painted(hinoki(B.w, 4, 4, ['#f6dcae', '#e6c795', '#d8b07a', '#8a5f38'], 42));
    const back = new THREE.MeshBasicMaterial({ map: pixTex(makeCanvas(B.w, B.h, (c) => {
      const cols = ['#ffd890', '#f8b45c', '#dc8440', '#a85a34', '#6e3a30'];
      // Lit from behind the bottles, the upper shelf brightest.
      for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) { const v = (y < 40 ? 1 - y / 40 : 0.5 + ((72 - y) / 32) * 0.5) * 4.4 + ((x + y) % 2) * 0.3; rect(c, cols[Math.min(4, Math.floor(v))], x, y); }
    })), color: new THREE.Color(1.1, 1.1, 1.1) });
    const pane = front(B.x + 1, y0, x1 - 1, y1, z, 0.05, back); pane.position.z -= d - 0.06;
    g.add(this.shadowOn(B.x - 8, y1 - 16, x1 + 8, y1 + 14, 0.55), pane);
    g.add(front(B.x, y0, x1, y0 + 3, z, d, wood), front(B.x, y0 + 3, B.x + 4, y1, z, d, wood), front(x1 - 4, y0 + 3, x1, y1, z, d, wood));
    const mid = B.y + 40;
    g.add(front(B.x + 4, mid, x1 - 4, mid + 4, z - 0.05, d - 0.1, trim), front(B.x, y1 - 4, x1, y1, z + 0.02, d, trim));


    // Soju, whisky, yuzu, omija, hallabong, gin and sake, then the glasses on the shelf below.
    const bottles: [color: number, label: number, r: number, h: number, neck: number][] = [
      [0x3f9a62, 0xf4ecd8, 5, 17, 7], [0xb0622a, 0xf0d8a0, 6, 15, 6], [0xf0c848, 0xfff8e0, 4.6, 19, 6], [0xd23c5c, 0xffe0d8, 5.6, 14, 8], [0xf08a34, 0xfff0d0, 5.4, 18, 5], [0x5aa8c8, 0xf0f8fa, 5, 16, 8], [0xe8e2d0, 0x27356b, 5, 20, 4],
    ];
    const cap = flat(0x3a2a30, 0.5), shelfAt = (px: number, py: number) => { const s = new THREE.Group(), p = at(px, py, z); s.position.set(p.x, p.y, z - 0.45); s.scale.setScalar(k); g.add(s); return s; };
    bottles.forEach(([color, label, r, h, neck], i) => {
      const s = shelfAt(B.x + 11 + i * 13.7, mid);
      s.add(solid(lathe([[0, 0], [r, 0], [r, h - 2], [r - 1.4, h], [1.8, h + 2], [1.8, h + neck], [0, h + neck]], 14), new THREE.MeshStandardMaterial({ color, roughness: 0.2, emissive: color, emissiveIntensity: 0.35 })),
        solid(new THREE.CylinderGeometry(r + 0.15, r + 0.15, 6.5, 14, 1, true), flat(label), 0, 7), solid(new THREE.CylinderGeometry(2.2, 2.2, 3, 8), cap, 0, h + neck + 1));
    });
    const glass = new THREE.MeshStandardMaterial({ color: 0xe8f4fa, emissive: 0xb0a090, emissiveIntensity: 0.4, transparent: true, opacity: 0.55, roughness: 0.1, side: THREE.DoubleSide });
    const highball = lathe([[4, 0], [4, 15]], 14), coupe = lathe([[5, 0], [4.4, 3], [1, 5.6], [0.7, 12], [3.6, 13]], 14), rocks = lathe([[4.4, 0], [4.2, 9]], 14);
    [highball, highball, highball, coupe, coupe, rocks, rocks, rocks].forEach((geo, i) => shelfAt(B.x + 10 + i * 12, y1 - 4).add(new THREE.Mesh(geo, glass)));
    // Its shade would fall across the cutting board.
    g.traverse((o) => { o.castShadow = false; });
    return g;
  }

  /** Before the Full Bar: spare plates and the staff's tea. */
  private buildTea(): THREE.Group {
    const B = BAR_AT, g = new THREE.Group(), glaze = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, side: THREE.DoubleSide });
    const lift = 2 * U, stand = (px: number, py: number) => { const s = counterTop.stand(B.x + px, B.y + py, lift); g.add(s); return s; };
    g.add(this.shadowOn(B.x - 7, B.y, B.x + B.w + 7, B.y + B.h + 5, 0.7), slab(counterTop, B.x, B.y + 4, B.x + B.w, B.y + B.h - 6, lift, painted(hinoki(B.w, B.h - 10, 21, ['#e6c795', '#d8b07a', '#c99a62', '#a87848'], 44), 0.6), flat(0x8a5f38)));
    const plate = lathe([[0, 0.6], [7, 0], [8, 0.6], [16, 3], [16.4, 3.8], [15, 3.6], [8, 1.6], [0, 1.4]], 28);
    const stack = (px: number, py: number, n: number, size: number, colors: number[]) => {
      const s = stand(px, py); s.add(contactShadow(40 * size, 38 * size, 0, 0.1, 1.5, 0.6));
      const mats = colors.map(glaze);
      for (let i = 0; i < n; i++) { const m = solid(plate, mats[i % mats.length], (i % 3 - 1) * 0.4, i * 2.3); m.scale.set(size, 1, size); s.add(m); }
    };
    stack(26, 25, 6, 1.1, [0x50607a, 0x46546c]);
    stack(24, 55, 4, 0.72, [0xf0e8d8, 0xe4d8c4]);

    const pot = stand(76, 28), iron = new THREE.MeshStandardMaterial({ color: 0x3a4854, roughness: 0.5 }), brass = flat(0x9a6a3c, 0.6);
    pot.add(contactShadow(32, 30, 0, 0.1, 1.5, 0.6), solid(lathe([[0, 0], [8, 0], [12, 4], [12.4, 8], [9, 12.5], [5, 13.6], [4, 14.4], [0, 14.6]], 22), iron), solid(new THREE.SphereGeometry(1.8, 10, 8), brass, 0, 16));
    const handle = solid(new THREE.TorusGeometry(10, 1, 6, 20, Math.PI), brass, 0, 11); handle.scale.y = 1.15;
    const spout = solid(new THREE.CylinderGeometry(1.5, 2.6, 9, 8), iron, -13.5, 9); spout.rotation.z = 0.8;
    pot.add(handle, spout);
    for (const [px, c] of [[62, 0xa8c0b0], [86, 0xa8c0b0]] as const) {
      const cup = stand(px, 56);
      cup.add(contactShadow(16, 15, 0, 0.1, 1, 0.55), solid(lathe([[0, 0], [4, 0], [5.4, 2], [5.6, 8.4], [4.8, 8.4], [4.6, 6]], 16), glaze(c)), solid(new THREE.CircleGeometry(4.8, 16).rotateX(-Math.PI / 2), flat(0xb8742c, 0.3), 0, 6.6));
    }
    return g;
  }

  update(dt: number, view: PhaserView): void {
    this.t += dt;
    const t = this.t, still = view.reducedMotion, sway = still ? 0 : 1;
    // The counter's plane nearly faces the eye, so a small drift moves the pier and the sun and leaves the board in place.
    // It stays put when the window shakes, so every depth shakes by the same pixels as Phaser's sprites.
    this.camera.eye.set(view.look.x * 0.28 * sway - (view.x + view.w / 2 - OX) * U, EYE.up - wy(view.y + view.h / 2) + view.look.y * 0.08 * sway, EYE.back);
    this.camera.frame(view);

    this.dusk += (THREE.MathUtils.clamp(this.live.dusk, 0, 1) - this.dusk) * Math.min(1, dt * 1.5);
    const k = this.dusk, v = this.view.uniforms;
    v.uTime.value = still ? 0 : t; v.uDusk.value = k * 0.85; v.uSun.value.y = SUN.y + k * 9;
    this.sun.color.copy(this.dayLight).lerp(this.duskLight, k); this.sun.intensity = 2.3 - k * 1.1;
    this.hemi.intensity = 1.5 - k * 0.45;
    for (const l of this.lamps) l.intensity = 5 + k * 20;
    this.railLamps.color.set(0xffc878).multiplyScalar(0.9 + k * 1.2);
    // Low sun shines through the cloth.
    this.cloth.emissiveIntensity = 0.42 - k * 0.2;
    for (const f of this.far) { f.material.color.copy(this.dayHaze).lerp(this.duskHaze, k * 0.7); if (f.bob && !still) f.shift(Math.sin(t * 0.05 + f.rest.x) * 6 * f.bob, Math.sin(t * 0.9 + f.rest.x) * 0.7); }
    this.noren.forEach((n, i) => { n.rotation.x = still ? 0 : Math.sin(t * 0.8 + i * 0.7) * 0.07 + Math.sin(t * 1.9 + i * 1.9) * 0.03; });
    for (const l of this.lanterns) l.tick(t, k, still);
    this.festival?.tick(t, still);
    this.cat.repaint();
  }

  dispose(): void { /* everything hangs off `scene` */ }
}
