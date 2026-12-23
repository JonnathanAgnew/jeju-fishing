// The Fruit Juicer Stand in a small dusk window for the Harbor shop card (v0.8): a locked silhouette, or
// the stand lit up with a full jug. The legs are cropped so the awning, press, jug and counter show.
import { DEFAULT_FRUIT, fruitById } from '../../config/fruitStandData';
import { paintStand, STAND_W } from '../fruit/standArt';

export const JUICER_W = 84, JUICER_H = 66;
const SEA_Y = 40, SAND_Y = 52;

export function juicerPreview(locked: boolean): string {
  const c = document.createElement('canvas');
  c.width = JUICER_W; c.height = JUICER_H;
  const g = c.getContext('2d')!;
  const px = (color: string, x: number, y: number, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

  // Violet dusk like the grill previews: dithered sky bands, sea, sand.
  const sky = ['#3d3670', '#5f4482', '#92558a', '#cb6f80', '#f0a070'];
  const band = SEA_Y / sky.length;
  for (let y = 0; y < SEA_Y; y++) {
    const i = Math.floor(y / band);
    px(sky[i], 0, y, JUICER_W);
    if (i + 1 < sky.length && (y / band) % 1 >= 0.6) for (let x = y & 1; x < JUICER_W; x += 2) px(sky[i + 1], x, y);
  }
  px('#4a4480', 0, SEA_Y, JUICER_W, SAND_Y - SEA_Y);
  px('#f6b886', 0, SEA_Y, JUICER_W);
  for (let i = 0; i < 14; i++) px(i % 3 ? '#6e5a94' : '#e89a80', (i * 29 + 5) % (JUICER_W - 4), SEA_Y + 2 + ((i * 5) % 8), 4);
  px('#f3dcc4', 0, SAND_Y - 1, JUICER_W);
  px('#c08a68', 0, SAND_Y, JUICER_W, JUICER_H - SAND_Y);
  for (let i = 0; i < 20; i++) px(i % 2 ? '#dba880' : '#8e5a4c', (i * 37 + 3) % JUICER_W, SAND_Y + 1 + ((i * 5) % 12), 2);

  const stand = paintStand({ tint: locked ? null : fruitById(DEFAULT_FRUIT).tint, fill: locked ? 0 : 0.85 });
  if (locked) {
    const s = stand.getContext('2d')!;
    s.globalCompositeOperation = 'source-atop';
    s.fillStyle = 'rgba(30, 20, 50, 0.86)';
    s.fillRect(0, 0, stand.width, stand.height);
  }
  g.drawImage(stand, Math.round((JUICER_W - STAND_W) / 2), 1);
  return c.toDataURL();
}
