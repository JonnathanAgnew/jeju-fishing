// Shared UI: pixel text, basalt-stone panels, and stone buttons.
import Phaser from 'phaser';
import { COLORS, PALETTE } from '../config/gameConfig';
import { FONT_KEY } from './pixelFont';
import { audio } from '../systems/AudioManager';

export interface TextOpts {
  color?: number; scale?: number; origin?: [number, number]; maxWidth?: number;
  align?: 0 | 1 | 2; shadow?: boolean; depth?: number;
}

/** Crisp bitmap text. A 1px drop shadow keeps it legible over busy pixel art. */
export function text(scene: Phaser.Scene, x: number, y: number, str: string, o: TextOpts = {}): Phaser.GameObjects.BitmapText {
  const t = scene.add.bitmapText(Math.round(x), Math.round(y), FONT_KEY, str);
  t.setScale(o.scale ?? 1);
  t.setTint(o.color ?? COLORS.text);
  if (o.maxWidth) t.setMaxWidth(o.maxWidth / (o.scale ?? 1));
  if (o.align !== undefined) t.align = o.align;
  if (o.origin) t.setOrigin(o.origin[0], o.origin[1]);
  if (o.shadow !== false) t.setDropShadow(1, 1, PALETTE.basaltDark, 1);
  if (o.depth !== undefined) t.setDepth(o.depth);
  return t;
}

/** Cheap deterministic hash so the stone speckle pattern is stable per panel. */
function hash(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Basalt panel: porous volcanic stone, the signature surface of the UI.
 * A lighter top edge, a dark outline, and scattered pores.
 */
export function stonePanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number,
  fill: number = PALETTE.basalt, alpha = 1): void {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  g.fillStyle(PALETTE.basaltDark, alpha).fillRect(x, y, w, h);
  g.fillStyle(fill, alpha).fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle(PALETTE.basaltLight, alpha).fillRect(x + 1, y + 1, w - 2, 1).fillRect(x + 1, y + 1, 1, h - 2);
  const pores = Math.floor((w * h) / 90);
  g.fillStyle(PALETTE.basaltDark, alpha * 0.8);
  for (let i = 0; i < pores; i++) {
    const px = x + 3 + Math.floor(hash(i + x * 13 + y * 7) * (w - 6));
    const py = y + 3 + Math.floor(hash(i * 3.7 + w + h) * (h - 6));
    g.fillRect(px, py, hash(i * 9.1) > 0.7 ? 2 : 1, 1);
  }
}

export interface Button {
  container: Phaser.GameObjects.Container;
  setEnabled(v: boolean): void;
  setLabel(s: string): void;
  setSelected(v: boolean): void;
  enabled: boolean;
}

export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string,
  onClick: () => void, opts: { color?: number; swatch?: number } = {}): Button {
  const c = scene.add.container(Math.round(x), Math.round(y));
  const g = scene.add.graphics();
  const labelX = opts.swatch !== undefined ? 10 + (w - 10) / 2 : w / 2;
  const t = text(scene, labelX, h / 2, label, { origin: [0.5, 0.5], shadow: false });
  const sw = opts.swatch !== undefined ? scene.add.rectangle(6, h / 2, 5, 5, opts.swatch).setStrokeStyle(1, PALETTE.basaltDark) : null;
  c.add([g, t, ...(sw ? [sw] : [])]);
  let hover = false;
  let selected = false;
  const b: Button = {
    container: c, enabled: true,
    setEnabled(v) { b.enabled = v; draw(); },
    setLabel(s) { t.setText(s); },
    setSelected(v) { selected = v; draw(); },
  };
  function draw() {
    g.clear();
    if (!b.enabled) {
      stonePanel(g, 0, 0, w, h, PALETTE.basaltDark);
      t.setTint(COLORS.dim);
    } else if (selected) {
      g.fillStyle(PALETTE.basaltDark).fillRect(0, 0, w, h);
      g.fillStyle(PALETTE.turquoise).fillRect(1, 1, w - 2, h - 2);
      t.setTint(PALETTE.basaltDark);
    } else if (hover) {
      g.fillStyle(PALETTE.basaltDark).fillRect(0, 0, w, h);
      g.fillStyle(PALETTE.tangerine).fillRect(1, 1, w - 2, h - 2);
      g.fillStyle(0xffc070).fillRect(1, 1, w - 2, 1);
      t.setTint(PALETTE.basaltDark);
    } else {
      stonePanel(g, 0, 0, w, h);
      t.setTint(opts.color ?? PALETTE.tangerine);
    }
  }
  const zone = scene.add.zone(w / 2, h / 2, w, h).setInteractive({ useHandCursor: true });
  c.add(zone);
  zone.on('pointerover', () => { hover = true; draw(); });
  zone.on('pointerout', () => { hover = false; draw(); });
  zone.on('pointerdown', () => { if (b.enabled) { audio.click(); onClick(); } });
  draw();
  return b;
}

export function money(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US');
}

/**
 * Pixel-art star rating: 5 drawn stars (full / half / empty, rounded to the nearest half)
 * with an optional number after them. Returns a container placed at (x, y), top-left.
 */
export function stars(scene: Phaser.Scene, x: number, y: number, r: number,
  o: { scale?: number; number?: boolean; color?: number; depth?: number } = {}): Phaser.GameObjects.Container {
  const scale = o.scale ?? 1;
  const c = scene.add.container(Math.round(x), Math.round(y));
  const halves = Math.round(Math.max(0, Math.min(5, r)) * 2);
  for (let i = 0; i < 5; i++) {
    const key = halves >= (i + 1) * 2 ? 'star-full' : halves === i * 2 + 1 ? 'star-half' : 'star-empty';
    c.add(scene.add.image(i * 10 * scale, 0, key).setOrigin(0).setScale(scale));
  }
  if (o.number !== false) c.add(text(scene, 50 * scale + 3, Math.round(1 * scale), r.toFixed(1), { color: o.color ?? PALETTE.canola, scale }));
  if (o.depth !== undefined) c.setDepth(o.depth);
  return c;
}

/** Key-up listener paired with onKey, removed when the scene shuts down. */
export function onKeyUp(scene: Phaser.Scene, fn: (e: KeyboardEvent) => void): void {
  const h = (e: KeyboardEvent) => { if (scene.sys.isActive()) fn(e); };
  window.addEventListener('keyup', h);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keyup', h));
}

/**
 * Keep a container fixed on screen in a scrolling scene. Phaser's input hit test misplaces
 * children of a scrollFactor-0 container once the camera scrolls, so instead the container stays
 * at scrollFactor 1 and follows the camera every frame: it draws and clicks where it appears.
 */
export function pinToCamera(scene: Phaser.Scene, obj: Phaser.GameObjects.Container, x: number, y: number): (x: number, y: number) => void {
  const cam = scene.cameras.main;
  let px = x, py = y;
  const follow = () => obj.setPosition(cam.scrollX + px, cam.scrollY + py);
  follow();
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, follow);
  obj.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, follow));
  // Returns a setter to move the pinned screen position (e.g. when the UI scale changes).
  return (nx, ny) => { px = nx; py = ny; follow(); };
}

const leaving = new WeakSet<Phaser.Scene>();

/**
 * Fade to another scene. Only the first call per scene counts, so two quick clicks (say Journal,
 * then Title screen) can't start two scenes on top of each other. Overlays launched over this scene
 * (the Fish Journal from the pause menu) are stopped first so nothing is left paused behind.
 */
export function goTo(scene: Phaser.Scene, key: string, data?: object): void {
  if (leaving.has(scene)) return;
  leaving.add(scene);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => leaving.delete(scene));
  scene.input.enabled = false;
  scene.cameras.main.fadeOut(220, 23, 20, 28);
  scene.cameras.main.once('camerafadeoutcomplete', () => {
    leaving.delete(scene);
    scene.input.enabled = true;
    stopOverlays(scene);
    scene.scene.start(key, data);
  });
}

/** Stop overlay scenes (currently the Fish Journal) so a scene change never leaves one running. */
export function stopOverlays(scene: Phaser.Scene): void {
  const mgr = scene.scene;
  if (scene.scene.key !== 'FishJournal' && (mgr.isActive('FishJournal') || mgr.isPaused('FishJournal'))) mgr.stop('FishJournal');
}

/** One DOM keydown listener per scene (non-repeating), removed when the scene shuts down. */
export function onKey(scene: Phaser.Scene, fn: (e: KeyboardEvent) => void): void {
  const h = (e: KeyboardEvent) => {
    if (e.repeat || !scene.sys.isActive()) return;
    if (e.code === 'Space') e.preventDefault();
    fn(e);
  };
  window.addEventListener('keydown', h);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', h));
}
