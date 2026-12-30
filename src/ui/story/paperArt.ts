// The two props the player reads: the letter and the phone. Both are held up to the lens and set in real type.
import { LETTER_LINES, MARKET } from '../../config/storyData';
import { listingPrice } from '../../systems/Cutscene';
import { clamp01, type Ctx, hash } from '../paint/pixels';
import { truckCanvas } from '../truck/truckPicture';

/** Canvas pixels per stage unit. */
const Q = 4;
const BODY = "'Plus Jakarta Sans', system-ui, sans-serif", HEAD = "'Fredoka', system-ui, sans-serif", HAND = "'Gaegu', 'Fredoka', cursive";

function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
/** Break text into lines no wider than `w`. */
function wrap(ctx: Ctx, text: string, w: number): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) { const line = out.length ? `${out[out.length - 1]} ${word}` : word; if (out.length && ctx.measureText(line).width <= w) out[out.length - 1] = line; else out.push(word); }
  return out;
}

/** The letter, sun coming through it, held by its bottom corners. */
export function paintPage(ctx: Ctx): void {
  const W = 124 * Q, H = 118 * Q, x = 34, w = W - 68, y = 12, h = H - 70;
  ctx.fillStyle = 'rgba(60,20,50,0.35)'; ctx.fillRect(x + 10, y + 12, w, h);
  const paper = ctx.createLinearGradient(x, y, x + w, y + h);
  paper.addColorStop(0, '#fff3df'); paper.addColorStop(0.55, '#ffe2c4'); paper.addColorStop(1, '#f4bfa4');
  ctx.fillStyle = paper; ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 900; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(190,110,90,0.12)'; ctx.fillRect(x + Math.floor(hash(i, 1) * w / 4) * 4, y + Math.floor(hash(1, i) * h / 4) * 4, 4, 4); }
  // It was folded in three to fit the pocket.
  for (const f of [0.34, 0.67]) { ctx.fillStyle = 'rgba(150,70,80,0.28)'; ctx.fillRect(x, y + h * f, w, 3); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x, y + h * f + 3, w, 3); }
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x, y, w, 4);
  ctx.fillStyle = '#3a2348'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.font = `700 92px ${HAND}`;
  LETTER_LINES.forEach((line, i) => ctx.fillText(line, x + 40, y + 104 + i * 92, w - 60));
  // A signature nobody could read.
  ctx.strokeStyle = '#3a2348'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 190, y + h - 44);
  for (let i = 0; i < 40; i++) ctx.lineTo(x + 190 + i * 4.4, y + h - 46 + Math.sin(i * 0.9) * (18 - i * 0.35) * (i % 7 ? 1 : 0.2));
  ctx.stroke();
  // Two thumbs and the cuffs behind them.
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(W / 2, H); ctx.scale(s, 1);
    ctx.fillStyle = '#2a2746'; round(ctx, 150, -44, 110, 70, 14); ctx.fill(); ctx.fillStyle = '#c0a0aa'; ctx.fillRect(152, -52, 90, 14);
    ctx.fillStyle = '#4a2c42'; round(ctx, 160, -104, 74, 70, 26); ctx.fill(); ctx.translate(176, -84); ctx.rotate(-0.35); round(ctx, -18, -50, 40, 84, 20); ctx.fill();
    ctx.fillStyle = '#7a4a58'; round(ctx, -9, -42, 22, 26, 10); ctx.fill(); ctx.restore();
  }
}

// ---------- the phone ----------

const SEA = '#0f5c66', FOAM = '#eef8f2', CORAL = '#ff6f55', DARK = '#17333a', KELP = '#2f8a78';
/** Screen size, the height of its top bar, one post, and the gap between posts. */
const SW = 288, SH = 484, BAR = 78, POST = 348, GAP = 16;

function photo(ctx: Ctx, i: number, x: number, y: number, w: number, h: number): void {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const p = (c: string, px: number, py: number, pw: number, ph: number) => { ctx.fillStyle = c; ctx.fillRect(x + px * 4, y + py * 4, pw * 4, ph * 4); };
  if (i === 0) {
    // A kayak in fog, giving off a faint glow it shouldn't.
    p('#38506a', 0, 0, 80, 20); p('#4c6c80', 0, 18, 80, 12); p('#2c4458', 0, 28, 80, 30);
    for (let k = 0; k < 9; k++) p('rgba(190,240,220,0.13)', 8 + (k * 13) % 50, 14 + (k * 7) % 26, 22, 3);
    for (let k = 0; k < 44; k++) { const d = Math.abs(k - 22) / 22, t = Math.round(6 * (1 - d * d)); p('#0f2430', 14 + k, 31 - Math.round(d * d * 4), 1, t + 2); p('#8adcc0', 14 + k, 31 - Math.round(d * d * 4), 1, 1); p('#3c9484', 14 + k, 32 - Math.round(d * d * 4), 1, Math.max(0, t - 1)); }
    p('#0f2430', 31, 29, 10, 2); p('#d0fff0', 33, 21, 6, 8); p('#d0fff0', 32, 23, 8, 5); p('#38506a', 34, 23, 1, 2); p('#38506a', 37, 23, 1, 2);
  } else if (i === 1) {
    // He sees you.
    p('#8cd0e0', 0, 0, 80, 34); p('#e8d8a8', 0, 34, 80, 24); p('#c8b480', 0, 34, 80, 1); p('#fff', 26, 16, 22, 16); p('#fff', 40, 7, 13, 12); p('#c0c8d8', 24, 20, 14, 9); p('#8a92a8', 18, 23, 12, 4);
    p('#1a2430', 48, 11, 2, 2); p('#1a2430', 46, 9, 6, 1); p('#f0a030', 53, 12, 8, 3); p('#d07a20', 53, 14, 7, 1); p('#f0a030', 31, 32, 2, 7); p('#f0a030', 40, 32, 2, 7);
  } else {
    p('#f0b890', 0, 0, 80, 24); p('#d89080', 0, 20, 80, 8); p('#8a7a68', 0, 28, 80, 30); p('#6e6258', 0, 44, 80, 2);
    for (let k = 0; k < 12; k++) p('#5e7a4a', (k * 17) % 78, 42 + (k * 5) % 13, 2, 3);
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = 'rgba(30,20,40,0.35)'; ctx.fillRect(x + 6, y + h - 40, w - 20, 12); ctx.drawImage(truckCanvas(null, { hatch: 'shut' }), x + 4, y + h - 32 - 128, 256, 128);
  }
  ctx.restore();
}

/** `frame`: how far it has scrolled in posts, what the thumb is doing, and "open" or how far the stamp has landed. */
export function paintPhone(ctx: Ctx, frame: string): void {
  const [scroll, thumb, state] = frame.split(' '), W = 96 * Q /* the phone; the canvas runs on for the hand */, ox = (W - SW) / 2 - 14, oy = 20;
  ctx.fillStyle = '#1c1626'; round(ctx, ox - 14, oy - 16, SW + 28, SH + 60, 40); ctx.fill();
  ctx.fillStyle = '#4a3f58'; round(ctx, ox - 14, oy - 16, 5, SH + 60, 3); ctx.fill();
  ctx.save(); round(ctx, ox, oy, SW, SH + 40, 26); ctx.clip();
  ctx.fillStyle = '#d6ebe4'; ctx.fillRect(ox, oy, SW, SH + 40);
  const posts = [...MARKET.posts.map((p, i) => ({ ...p, i })), { ...MARKET.truck, price: listingPrice(), i: 2 }], top = oy + BAR + 10 - Number(scroll) * (POST + GAP);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  posts.forEach((p, n) => {
    const y = top + n * (POST + GAP), x = ox + 12, w = SW - 24, big = n === 2;
    if (y > oy + SH + 40 || y + POST < oy) return;
    ctx.fillStyle = 'rgba(20,70,70,0.18)'; round(ctx, x, y + 5, w, POST, 18); ctx.fill();
    ctx.save(); ctx.fillStyle = FOAM; round(ctx, x, y, w, POST, 18); ctx.fill(); ctx.clip(); photo(ctx, p.i, x, y, w, 168); ctx.restore();
    ctx.fillStyle = DARK; ctx.font = `800 ${big ? 23 : 25}px ${BODY}`;
    const lines = wrap(ctx, p.title, w - 28); lines.forEach((l, k) => ctx.fillText(l, x + 14, y + 198 + k * 27));
    const under = y + 198 + (lines.length - 1) * 27;
    ctx.fillStyle = KELP; ctx.font = `600 19px ${BODY}`; ctx.fillText(p.note, x + 14, under + 27, w - 28);
    ctx.fillStyle = CORAL; ctx.font = `700 38px ${HEAD}`; ctx.fillText(p.price, x + 14, y + POST - 18);
    if (big) {
      const down = thumb === 'tap', bw = 88, bx = x + w - bw - 14, by = y + POST - 58 + (down ? 4 : 0);
      ctx.fillStyle = down ? '#c84a38' : CORAL; round(ctx, bx, by, bw, 46, 23); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `700 26px ${HEAD}`; ctx.textAlign = 'center'; ctx.fillText(MARKET.buy, bx + bw / 2, by + 32); ctx.textAlign = 'left';
    }
  });
  // The marketplace's own bar: a tide line under its name.
  ctx.fillStyle = SEA; ctx.fillRect(ox, oy, SW, BAR - 8);
  ctx.beginPath(); ctx.moveTo(ox, oy + BAR - 10); for (let i = 0; i <= 12; i++) ctx.quadraticCurveTo(ox + (i + 0.5) * 24, oy + BAR + (i % 2 ? -8 : 10), ox + (i + 1) * 24, oy + BAR - 8); ctx.lineTo(ox + SW, oy); ctx.lineTo(ox, oy); ctx.fill();
  ctx.fillStyle = FOAM; ctx.font = `700 25px ${HEAD}`; ctx.fillText(MARKET.name, ox + 16, oy + 40, SW - 32);
  ctx.fillStyle = '#9ed8cc'; ctx.font = `600 15px ${BODY}`; ctx.fillText(MARKET.tagline, ox + 17, oy + 60);
  if (state !== 'open') {
    const k = clamp01(Number(state)), size = 1.9 - 0.9 * k;
    ctx.save(); ctx.globalAlpha = Math.min(1, 0.35 + k); ctx.translate(ox + SW / 2, oy + 172); ctx.rotate(-0.2); ctx.scale(size, size);
    ctx.fillStyle = 'rgba(255,250,240,0.88)'; round(ctx, -108, -50, 216, 100, 14); ctx.fill(); ctx.strokeStyle = '#c8261e'; ctx.lineWidth = 9; round(ctx, -100, -42, 200, 84, 10); ctx.stroke();
    ctx.fillStyle = '#c8261e'; ctx.font = `700 74px ${HEAD}`; ctx.textAlign = 'center'; ctx.fillText(MARKET.sold, 0, 26); ctx.restore(); ctx.textAlign = 'left';
  }
  ctx.restore();
  // The thumb: resting off the glass, swiping up it, or reaching for the button.
  const at = { rest: [W - 34, oy + SH - 60, -0.5], flick: [W - 110, oy + SH - 190, -0.75], buy: [W - 88, oy + SH - 18, -0.95], tap: [W - 98, oy + SH - 28, -0.95] }[thumb] ?? [W - 34, oy + SH - 60, -0.5];
  ctx.save(); ctx.translate(at[0], at[1]); ctx.rotate(at[2]);
  ctx.fillStyle = '#5a3440'; round(ctx, -27, -6, 60, 380, 28); ctx.fill(); ctx.fillStyle = '#c98a68'; round(ctx, -24, -4, 52, 380, 26); ctx.fill(); ctx.fillStyle = '#f0c0a0'; round(ctx, -15, 6, 32, 34, 14); ctx.fill();
  ctx.restore();
}
