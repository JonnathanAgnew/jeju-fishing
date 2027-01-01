// Shared UI kit (v0.3 "Liquid Glass" ocean theme): crisp hi-res text, frosted glass panels and pills,
// and glass buttons (primary ocean-teal, secondary frosted ice, danger coral).
//
// Rendering: the world is 480x270 units drawn on a 960x540 canvas (camera zoom 2, see main.ts).
// Text is vector type rasterized at TEXT_RESOLUTION and smoothed, so it stays sharp at 1x and at
// every UI Scale (85-130%). The `scale` option sets the FONT SIZE (font px = TEXT_SIZE * scale); the
// object's own scale starts at 1, so UI Scale can setScale() it later without stacking.
import Phaser from 'phaser';
import { COLORS, GLASS, PALETTE, RENDER_ZOOM } from '../config/gameConfig';
import { audio } from '../systems/AudioManager';
import { asHud } from './hud';
import { fetchAllScenes, sceneHere } from '../scenes/sceneLoader';
import { waitForScene } from './dom/sceneWait';

/** Text object type used across the UI. */
export type UIText = Phaser.GameObjects.Text;

export const FONT_FAMILY = '"Segoe UI Variable Text", "Segoe UI", -apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, "Helvetica Neue", Arial, sans-serif';
export const TEXT_SIZE = 8; // base font px in world units (16 canvas px at 2x)
export const TEXT_RESOLUTION = RENDER_ZOOM * 2; // raster density; smoothed down so 85-130% stays clean

// Text textures are smoothed (LINEAR) even though pixel art uses NEAREST. Phaser re-uploads a text's
// canvas with the global (nearest) filter on every change, so re-apply after each update.
const TextProto = Phaser.GameObjects.Text.prototype as unknown as { updateText: () => unknown };
const origUpdateText = TextProto.updateText;
TextProto.updateText = function (this: Phaser.GameObjects.Text) {
  const r = origUpdateText.call(this);
  this.texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return r;
};

export interface TextOpts {
  color?: number; scale?: number; origin?: [number, number]; maxWidth?: number;
  align?: 0 | 1 | 2; shadow?: boolean; depth?: number; bold?: boolean;
}

const luminance = (c: number) => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;

/** Phaser's canvas renderer ignores tints, which would leave every word white: there the letters are drawn in the color instead. */
function inkForTint(t: UIText): void {
  t.setTint = (color = 0xffffff) => {
    const ink = `#${color.toString(16).padStart(6, '0')}`;
    return t.style.color === ink ? t : t.setColor(ink);
  };
}

/**
 * Crisp UI text. White glyphs tinted to `color` (so setTint() recolors it later). Light text gets a
 * soft navy shadow for legibility over scenery; dark text on glass gets none unless shadow: true.
 */
export function text(scene: Phaser.Scene, x: number, y: number, str: string, o: TextOpts = {}): UIText {
  const size = TEXT_SIZE * (o.scale ?? 1);
  const t = asHud(scene.add.text(Math.round(x), Math.round(y), str, {
    fontFamily: FONT_FAMILY,
    fontSize: `${size}px`,
    fontStyle: o.bold || (o.scale ?? 1) >= 2 ? 'bold' : '600',
    color: '#ffffff',
    resolution: TEXT_RESOLUTION,
    lineSpacing: -1,
  }));
  if (scene.sys.renderer?.type === Phaser.CANVAS) inkForTint(t);
  const color = o.color ?? COLORS.text;
  t.setTint(color);
  if (o.maxWidth) t.setWordWrapWidth(o.maxWidth, true);
  if (o.align !== undefined) t.setAlign(['left', 'center', 'right'][o.align]);
  if (o.origin) t.setOrigin(o.origin[0], o.origin[1]);
  const shadow = o.shadow ?? luminance(color) > 0.6;
  if (shadow) t.setShadow(0, 0.5, 'rgba(12,42,68,0.75)', 1.5, false, true);
  if (o.depth !== undefined) t.setDepth(o.depth);
  return t;
}

// ---------- glass surfaces ----------

/** The warm light along the top edge of dark glass, matching --rim-hi in glass.css. */
export const GLASS_WARM = 0xffdca4;

export type GlassTone = 'ice' | 'sky' | 'deep' | 'navy' | 'night' | 'slate';
const TONE: Record<GlassTone, { fill: number; alpha: number; sheen: number; rim: number }> = {
  ice: { fill: GLASS.ice, alpha: 0.82, sheen: 0.35, rim: GLASS.edge },
  sky: { fill: GLASS.sky, alpha: 0.78, sheen: 0.3, rim: 0x5aa8d4 },
  deep: { fill: GLASS.deep, alpha: 0.8, sheen: 0.16, rim: 0x0f3d5e },
  navy: { fill: GLASS.navy, alpha: 0.82, sheen: 0.1, rim: 0x06182a },
  // v0.4: dark translucent Liquid Glass to match the HTML overlay (white type on it).
  night: { fill: GLASS.night, alpha: 0.74, sheen: 0.06, rim: 0xc8a878 },
  slate: { fill: 0x1c3048, alpha: 0.62, sheen: 0.05, rim: 0x9a8a78 }, // inner card on night glass
};

export interface GlassOpts {
  tone?: GlassTone;
  radius?: number; // corner radius in world px (default 6; pills use h / 2)
  alpha?: number; // overall opacity multiplier (1 = default glass)
  shadow?: boolean; // soft ocean-blue drop shadow (default true)
  fill?: number; // override the surface color
}

/**
 * Frosted "liquid glass" card: soft ocean-blue drop shadow, translucent tinted body, a bright sheen
 * across the top half, a hairline specular top edge and a cooler lower rim. Hairlines are 0.5 world
 * px, which is exactly one canvas pixel at 2x.
 */
export function glassPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, o: GlassOpts = {}): void {
  asHud(g);
  const t = TONE[o.tone ?? 'ice'];
  const k = o.alpha ?? 1;
  const r = Math.max(0, Math.min(o.radius ?? 6, h / 2, w / 2));
  const dark = o.tone === 'night' || o.tone === 'slate';
  if (o.shadow !== false) {
    if (o.tone === 'night') g.fillStyle(0x040a14, 0.1 * k).fillRoundedRect(x - 2.5, y + 2, w + 5, h + 4.5, r + 2.5);
    g.fillStyle(GLASS.shadow, 0.1 * k).fillRoundedRect(x - 1, y + 1.5, w + 2, h + 2, r + 1);
    g.fillStyle(GLASS.shadow, 0.16 * k).fillRoundedRect(x, y + 1, w, h + 0.5, r);
  }
  g.fillStyle(o.fill ?? t.fill, t.alpha * k).fillRoundedRect(x, y, w, h, r);
  // Sheen: brighter top half, like light caught in the glass.
  const sh = Math.max(r, Math.round(h * 0.46));
  if (r > 0) g.fillStyle(0xffffff, t.sheen * k).fillRoundedRect(x + 0.5, y + 0.5, w - 1, sh, { tl: r, tr: r, bl: 0, br: 0 });
  else g.fillStyle(0xffffff, t.sheen * k).fillRect(x + 0.5, y + 0.5, w - 1, sh);
  // Rim: cool outline, then a bright specular line along the top edge.
  g.lineStyle(0.5, t.rim, 0.55 * k).strokeRoundedRect(x, y, w, h, r);
  g.fillStyle(dark ? GLASS_WARM : 0xfff8ea, (o.tone === 'night' ? 0.62 : dark ? 0.34 : 0.95) * k).fillRect(x + r * 0.8, y + 0.5, Math.max(0, w - r * 1.6), 0.5);
}

/** A glass pill (fully rounded ends), e.g. a badge, chip or tag. */
export function glassPill(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, o: GlassOpts = {}): void {
  glassPanel(g, x, y, w, h, { ...o, radius: h / 2 });
}

/**
 * Legacy name kept for v0.2 call sites: now draws a frosted ice glass card. `fill` is ignored unless
 * it is a dark basalt shade, which maps to the deep-ocean glass tone. Prefer glassPanel in new code.
 */
export function stonePanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number,
  fill: number = PALETTE.basalt, alpha = 1): void {
  const dark = fill === PALETTE.basaltDark;
  glassPanel(g, x, y, w, h, { tone: dark ? 'deep' : 'ice', alpha });
}

// ---------- buttons ----------

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'glass';

export interface Button {
  container: Phaser.GameObjects.Container;
  setEnabled(v: boolean): void;
  setLabel(s: string): void;
  setSelected(v: boolean): void;
  enabled: boolean;
}

export interface ButtonOpts {
  variant?: ButtonVariant;
  /** Legacy v0.2 text color: COLORS.red maps to danger, any other color to secondary. Omit both for primary. */
  color?: number;
  swatch?: number; // small color chip at the left (seasonings, toppings)
  radius?: number; // default: pill (h / 2)
}

const BTN: Record<ButtonVariant, { fill: number; hi: number; text: number; alpha: number }> = {
  primary: { fill: GLASS.teal, hi: GLASS.tealHi, text: GLASS.white, alpha: 0.95 },
  secondary: { fill: GLASS.ice, hi: 0xffffff, text: GLASS.navy, alpha: 0.85 },
  danger: { fill: GLASS.coral, hi: GLASS.coralHi, text: GLASS.white, alpha: 0.95 },
  glass: { fill: GLASS.night, hi: 0x24405e, text: GLASS.ink, alpha: 0.74 }, // v0.4 dark translucent glass
};

/** Glass button: a pill with sheen and specular edge. Hover brightens, selected gets a navy ring. */
export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string,
  onClick: () => void, opts: ButtonOpts = {}): Button {
  const variant: ButtonVariant = opts.variant ?? (opts.color === undefined ? 'primary' : opts.color === COLORS.red ? 'danger' : 'secondary');
  const st = BTN[variant];
  const c = asHud(scene.add.container(Math.round(x), Math.round(y)));
  const g = scene.add.graphics();
  const labelX = opts.swatch !== undefined ? 10 + (w - 10) / 2 : w / 2;
  const t = text(scene, labelX, h / 2, label, { origin: [0.5, 0.5], shadow: false, color: st.text });
  const sw = opts.swatch !== undefined ? scene.add.circle(7, h / 2, 2.5, opts.swatch).setStrokeStyle(0.5, GLASS.navy) : null;
  c.add([g, t, ...(sw ? [sw] : [])]);
  const r = opts.radius ?? h / 2;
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
    const dark = variant === 'glass';
    if (!b.enabled && dark) {
      g.fillStyle(GLASS.night, 0.45).fillRoundedRect(0, 0, w, h, r);
      g.lineStyle(0.5, 0x4f7fa0, 0.5).strokeRoundedRect(0, 0, w, h, r);
      t.setTint(0x6f8aa0);
      return;
    }
    if (!b.enabled) {
      g.fillStyle(0xc8dcea, 0.55).fillRoundedRect(0, 0, w, h, r);
      g.lineStyle(0.5, 0x9ab8cc, 0.6).strokeRoundedRect(0, 0, w, h, r);
      t.setTint(0x7a93a8);
      return;
    }
    const fill = selected ? GLASS.teal : hover ? st.hi : st.fill;
    // Shadow, body, sheen, rim, specular line.
    g.fillStyle(GLASS.shadow, hover ? 0.28 : 0.18).fillRoundedRect(0, 1, w, h, r);
    g.fillStyle(fill, selected ? 1 : st.alpha).fillRoundedRect(0, 0, w, h, r);
    g.fillStyle(0xffffff, dark && !selected ? 0.08 : variant === 'secondary' && !selected ? 0.45 : 0.22).fillRoundedRect(0.5, 0.5, w - 1, h * 0.48, { tl: r, tr: r, bl: 0, br: 0 });
    g.lineStyle(0.5, dark && !selected ? 0xd0b080 : variant === 'secondary' && !selected ? GLASS.edge : 0xffffff, 0.7).strokeRoundedRect(0, 0, w, h, r);
    g.fillStyle(dark && !selected ? GLASS_WARM : 0xfff8ea, dark && !selected ? 0.6 : 0.95).fillRect(r * 0.8, 0.5, Math.max(0, w - r * 1.6), 0.5);
    if (selected) g.lineStyle(1, GLASS.navy, 0.9).strokeRoundedRect(-1, -1, w + 2, h + 2, r + 1);
    t.setTint(selected ? GLASS.white : st.text);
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
  const c = asHud(scene.add.container(Math.round(x), Math.round(y)));
  const halves = Math.round(Math.max(0, Math.min(5, r)) * 2);
  for (let i = 0; i < 5; i++) {
    const key = halves >= (i + 1) * 2 ? 'star-full' : halves === i * 2 + 1 ? 'star-half' : 'star-empty';
    c.add(scene.add.image(i * 10 * scale, 0, key).setOrigin(0).setScale(scale));
  }
  if (o.number !== false) c.add(text(scene, 50 * scale + 3, Math.round(1 * scale), r.toFixed(1), { color: o.color ?? PALETTE.canola, scale }));
  if (o.depth !== undefined) c.setDepth(o.depth);
  return c;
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
/** Is this scene on its way out, or still fading in? */
export function isChanging(scene: Phaser.Scene): boolean {
  const fade = scene.cameras.main.fadeEffect as Phaser.Cameras.Scene2D.Effects.Fade & { alpha: number };
  return leaving.has(scene) || fade.isRunning || fade.alpha > 0;
}

/**
 * Fade to another scene. Only the first call per scene counts, so two quick clicks (say Journal,
 * then Title screen) can't start two scenes on top of each other. Overlays launched over this scene
 * (the Fish Journal from the pause menu) are stopped first so nothing is left paused behind.
 * A scene whose code is still on its way starts when it arrives (ui/dom/sceneWait.ts).
 */
export function goTo(scene: Phaser.Scene, key: string, data?: object): void {
  if (leaving.has(scene)) return;
  leaving.add(scene);
  let closed = false;
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { closed = true; leaving.delete(scene); });
  scene.input.enabled = false;
  scene.cameras.main.fadeOut(220, 23, 20, 28);
  const go = () => {
    leaving.delete(scene);
    scene.input.enabled = true;
    stopOverlays(scene);
    // Always pass data: Phaser hands a scene its previous start data again when given none.
    scene.scene.start(key, data ?? {});
  };
  // Asking before the fade ends gives a slow download a head start.
  const arrived = sceneHere(scene.game, key) ? null : waitForScene(scene.game, key, () => closed);
  if (!arrived) void fetchAllScenes(scene.game);
  scene.cameras.main.once('camerafadeoutcomplete', () => {
    if (arrived) void arrived.then((ok) => { if (ok && !closed) go(); });
    else go();
  });
}

/** Stop overlay scenes (the Fish Journal, a replayed cutscene) so a scene change never leaves one running. */
export function stopOverlays(scene: Phaser.Scene): void {
  const mgr = scene.scene;
  for (const key of ['Cutscene', 'FishJournal']) if (scene.scene.key !== key && (mgr.isActive(key) || mgr.isPaused(key))) mgr.stop(key);
}
