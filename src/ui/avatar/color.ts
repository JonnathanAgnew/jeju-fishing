// Hue-shifted ramps for pixel art: highlights lean warm (toward yellow-orange), shadows lean
// cool (toward blue-violet), so a single base color becomes a 4-step ramp that reads as lit.

export type Ramp = [deep: number, shadow: number, base: number, light: number];

function toHsl(hex: number): [number, number, number] {
  const r = ((hex >> 16) & 255) / 255, g = ((hex >> 8) & 255) / 255, b = (hex & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s, l];
}

function fromHsl(h: number, s: number, l: number): number {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255);
  return (to(r) << 16) | (to(g) << 8) | to(b);
}

/** Rotate hue h toward target by at most `deg` degrees along the short way round. */
function hueToward(h: number, target: number, deg: number): number {
  let d = ((target - h + 540) % 360) - 180;
  if (Math.abs(d) < deg) return target;
  return h + Math.sign(d) * deg;
}

const WARM = 48; // yellow-orange
const COOL = 248; // blue-violet

/** Base color -> [deep, shadow, base, light] with warm highlights and cool shadows. */
export function ramp(base: number): Ramp {
  const [h, s, l] = toHsl(base);
  // Greys have no hue to shift, so give their light/shadow a whisper of saturation instead.
  const grey = s < 0.12;
  const hl = grey ? WARM : hueToward(h, WARM, 12);
  const hs = grey ? COOL : hueToward(h, COOL, 14);
  const hd = grey ? COOL : hueToward(h, COOL, 24);
  const light = fromHsl(hl, grey ? 0.18 : Math.min(1, s * 1.05 + 0.04), l + (1 - l) * 0.3);
  const shadow = fromHsl(hs, grey ? Math.max(s, 0.14) : Math.min(1, s * 0.95 + 0.04), Math.max(0.11, l * 0.74 - 0.02));
  const deep = fromHsl(hd, grey ? Math.max(s, 0.16) : Math.min(1, s * 0.9 + 0.06), Math.max(0.08, l * 0.5 - 0.02));
  return [deep, shadow, base, light];
}

export function mix(a: number, b: number, t: number): number {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) + ((((b >> sh) & 255) - ((a >> sh) & 255)) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export function luminance(c: number): number {
  return (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
}
