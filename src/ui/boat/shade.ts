// Hue-shifted 3-tone shading: highlights lean warm (toward canola), shadows lean cool (toward indigo).

export interface Shades { hi: number; base: number; lo: number; deep: number; }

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
  h = ((h % 360) + 360) % 360; s = Math.min(1, Math.max(0, s)); l = Math.min(1, Math.max(0, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255);
  return (to(r) << 16) | (to(g) << 8) | to(b);
}

/** Move hue h toward target by at most `amt` degrees along the short way round. */
function towards(h: number, target: number, amt: number): number {
  const d = ((target - h + 540) % 360) - 180;
  return h + Math.sign(d) * Math.min(Math.abs(d), amt);
}

const WARM = 48;
const COOL = 238;

export function shade(hex: number): Shades {
  const [h, s, l] = toHsl(hex);
  const grey = s < 0.08;
  const hiH = grey ? WARM : towards(h, WARM, 14);
  const loH = grey ? COOL : towards(h, COOL, 16);
  return {
    base: hex,
    hi: fromHsl(hiH, grey ? 0.25 : s + 0.06, Math.min(0.94, l + 0.13)),
    lo: fromHsl(loH, grey ? 0.16 : s * 0.95, l - 0.15),
    deep: fromHsl(towards(h, COOL, 26), grey ? 0.2 : s * 0.85, l - 0.27),
  };
}
