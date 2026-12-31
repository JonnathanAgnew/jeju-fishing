// Where the festival stands at each location, in world px (480x270). The decorations and the fireworks both lay
// themselves out from these. Guests sit at x 84, 240 and 396 everywhere but the harbor and the beach, with their order
// tickets above them, so lanterns dip in the gaps between them and stalls stay out of those three columns.
import type { SkyArea } from '../../systems/Fireworks';

export type FestivalPlace = 'grill' | 'truck' | 'sushi' | 'harbor' | 'beach';
export type Span = readonly [from: number, to: number];

export interface PlaceSpec {
  /** Lowest depth the decorations use, and how much each of the six layers adds. */
  depth: number;
  layer: number;
  /** How far the figures sink into the scene's light, and its color. */
  air: { color: number; k: number };
  /** Nothing is painted below this line: the counter or ledge there belongs to the scene's own art. */
  floor: number;
  strings: { from: readonly [number, number]; to: readonly [number, number]; sag: number; n: number }[];
  /** Bamboo masts that hold the wires up. */
  poles: readonly (readonly [x: number, top: number, foot: number])[];
  /** Columns that lanterns and flags leave clear. */
  clear: Span[];
  /** Stalls by middle and foot. */
  stalls: readonly (readonly [x: number, y: number])[];
  /** The drum or the bonfire. */
  heart: readonly [x: number, y: number];
  plants: readonly (readonly [x: number, y: number])[];
  /** Groups of people. `back` is where a second row stands behind them. */
  crowd: { spans: Span[]; feet: number; back?: number }[];
  petals: SkyArea;
  fireworks: { depth: number; /** Middles of the bursts. */ sky: SkyArea; /** Sparks never leave this. */ clip: SkyArea; /** Where the water starts to mirror them. */ water: number };
}

const NIGHT = { color: 0x14143a, k: 0.34 };
const HEADS: Span[] = [[62, 106], [218, 262], [374, 418]];

export const PLACES: Record<FestivalPlace, PlaceSpec> = {
  grill: {
    depth: -12, layer: 0.5, air: NIGHT, floor: 108,
    strings: [{ from: [6, 60], to: [84, 58], sag: 5, n: 3 }, { from: [84, 58], to: [240, 58], sag: 9, n: 7 }, { from: [240, 58], to: [396, 58], sag: 9, n: 7 }, { from: [396, 58], to: [474, 60], sag: 5, n: 3 }],
    poles: [[84, 58, 108], [240, 58, 108], [396, 58, 108]],
    clear: HEADS,
    stalls: [[123, 105], [352, 105]], heart: [296, 106], plants: [[13, 107], [61, 106], [200, 106], [274, 106], [422, 106], [466, 107]],
    crowd: [{ spans: [[18, 62], [106, 144], [180, 218], [262, 282], [312, 374], [420, 462]], feet: 107, back: 101 }],
    petals: { x: 8, y: 58, w: 464, h: 48 },
    fireworks: { depth: -19, sky: { x: 44, y: 44, w: 392, h: 32 }, clip: { x: 7, y: 8, w: 466, h: 86 }, water: 66 },
  },
  truck: {
    depth: -9, layer: 0.5, air: NIGHT, floor: 112,
    strings: [{ from: [12, 60], to: [84, 58], sag: 5, n: 3 }, { from: [84, 58], to: [240, 58], sag: 9, n: 7 }, { from: [396, 58], to: [468, 60], sag: 5, n: 3 }],
    poles: [[84, 58, 108], [240, 58, 108], [396, 58, 108]],
    clear: HEADS,
    stalls: [[124, 104], [442, 104]], heart: [186, 106], plants: [[20, 107], [60, 106], [212, 106], [272, 106], [364, 106], [420, 107]],
    // One low row in front of the road mirror, so your truck shows over their heads.
    crowd: [{ spans: [[20, 62], [106, 146], [204, 218], [422, 462]], feet: 109, back: 103 }, { spans: [[264, 374]], feet: 113 }],
    petals: { x: 14, y: 40, w: 452, h: 66 },
    fireworks: { depth: -19.5, sky: { x: 46, y: 42, w: 388, h: 31 }, clip: { x: 12, y: 26, w: 456, h: 64 }, water: 64 },
  },
  sushi: {
    depth: -12, layer: 0.4, air: { color: 0x2a1638, k: 0.4 }, floor: 112,
    strings: [{ from: [8, 58], to: [84, 54], sag: 4, n: 3 }, { from: [240, 54], to: [396, 54], sag: 10, n: 7 }, { from: [396, 54], to: [472, 58], sag: 4, n: 3 }],
    poles: [[84, 54, 112], [240, 54, 112], [396, 54, 112]],
    clear: HEADS,
    stalls: [[36, 109], [352, 109]], heart: [288, 110], plants: [[13, 111], [212, 111], [266, 111], [422, 111], [466, 111]],
    crowd: [{ spans: [[16, 62], [208, 218], [262, 276], [306, 374], [422, 462]], feet: 112, back: 106 }],
    petals: { x: 10, y: 48, w: 460, h: 60 },
    fireworks: { depth: -14.5, sky: { x: 44, y: 50, w: 392, h: 30 }, clip: { x: 8, y: 30, w: 464, h: 70 }, water: 68 },
  },
  harbor: {
    depth: 1.3, layer: 0.01, air: { color: 0x4a2a5a, k: 0.24 }, floor: 270,
    strings: [{ from: [-6, 56], to: [150, 46], sag: 16, n: 7 }, { from: [150, 46], to: [312, 40], sag: 19, n: 7 }, { from: [150, 78], to: [312, 72], sag: 17, n: 7 }, { from: [312, 40], to: [486, 56], sag: 16, n: 8 }],
    poles: [[150, 46, 174], [312, 40, 178]],
    clear: [],
    stalls: [[306, 176], [368, 176], [432, 176]], heart: [32, 172], plants: [[14, 172], [148, 172], [340, 176], [402, 176], [470, 176]],
    crowd: [{ spans: [[44, 76], [112, 146], [292, 476]], feet: 177, back: 176 }],
    petals: { x: 0, y: 30, w: 480, h: 150 },
    fireworks: { depth: 0.5, sky: { x: 40, y: 34, w: 400, h: 50 }, clip: { x: 0, y: 0, w: 480, h: 112 }, water: 122 },
  },
  beach: {
    depth: 0, layer: 0, air: { color: 0x14143a, k: 0.26 }, floor: 270,
    strings: [{ from: [70, 44], to: [170, 34], sag: 10, n: 5 }, { from: [170, 34], to: [310, 34], sag: 13, n: 7 }, { from: [310, 34], to: [410, 44], sag: 10, n: 5 }],
    poles: [[170, 34, 142], [310, 34, 142]],
    clear: [],
    stalls: [[120, 141], [202, 141], [360, 141], [278, 141]], heart: [240, 154], plants: [[182, 144], [226, 141], [254, 141], [298, 144]],
    crowd: [{ spans: [[80, 226], [254, 400]], feet: 150, back: 138 }],
    petals: { x: 60, y: 20, w: 360, h: 190 },
    fireworks: { depth: -1, sky: { x: 196, y: 34, w: 88, h: 38 }, clip: { x: 0, y: 0, w: 480, h: 92 }, water: 96 },
  },
};
