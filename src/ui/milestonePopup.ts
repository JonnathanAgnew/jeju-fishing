// Milestone toasts: queued, non-blocking, screen-fixed slips that drop in from the top of the screen.
// Safe in scrolling scenes (scrollFactor 0, no interactive parts) and across scene shutdown.
import Phaser from 'phaser';
import { badgeById, type BadgeIcon, type BadgeMetal } from '../config/journalData';
import { GAME_WIDTH, GLASS, PALETTE } from '../config/gameConfig';
import type { Award } from '../systems/JournalSystem';
import { audio } from '../systems/AudioManager';
import { fromRows } from './art';
import { stickerTexture } from './stickers';
import { glassPanel, money, text } from './widgets';

const DEPTH = 150;
const W = 264;
const H = 36;
const Y = 48; // rests just under the fishing HUD
const HOLD_MS = 1900;

// ---------- medal art (11x13) ----------

const MEDAL_ROWS = [
  'kkk.....kkk',
  'kRRk...kBBk',
  'kRrRk.kBbBk',
  '.kRrRkBbBk.',
  '..kRrkbBk..',
  '...kkkkk...',
  '..kHHAAAk..',
  '.kHHASAAAk.',
  '.kHASSSADk.',
  '.kAAASAADk.',
  '.kAAAAADDk.',
  '..kADDDDk..',
  '...kkkkk...',
];

const METALS: Record<BadgeMetal | 'locked', [number, number, number]> = {
  bronze: [0xf0b070, 0xc8803a, 0x7a4420],
  silver: [0xffffff, 0xc4ccd8, 0x6f7a8c],
  gold: [0xfff2a0, 0xf5d94a, 0xb88a1a],
  jade: [0xb8f4e8, 0x3fc6c0, 0x1f6a78],
  locked: [0xb4d4ea, 0xb4d4ea, 0x9cc2dc], // frosted into the glass page
};

/** Texture key for a medal of the given metal ('locked' = greyed-out empty slot). */
export function medalTexture(scene: Phaser.Scene, metal: BadgeMetal | 'locked'): string {
  const key = `jm-medal-${metal}`;
  if (!scene.textures.exists(key)) {
    const [hi, base, sh] = METALS[metal];
    const locked = metal === 'locked';
    // A locked medal is just the empty disc pressed into the page: no ribbon, no shine.
    const rows = locked ? MEDAL_ROWS.map((r, i) => (i < 5 ? '...........' : r)) : MEDAL_ROWS;
    fromRows(scene, key, rows, {
      k: locked ? 0x7ea8c6 : 0x141020, H: hi, A: base, D: sh, S: locked ? base : hi,
      R: locked ? 0x4a4352 : PALETTE.tangerine, r: locked ? 0x353040 : PALETTE.tangerineDark,
      B: locked ? 0x4a4352 : PALETTE.turquoise, b: locked ? 0x353040 : 0x1f8a86,
    });
  }
  return key;
}

/** Texture key + display scale for a badge icon, sized to fit roughly `box` px. */
export function badgeIconTexture(scene: Phaser.Scene, icon: BadgeIcon, box = 24): { key: string; scale: number } {
  if (icon.kind === 'fish') {
    const key = `fish-${icon.species}`;
    const f = scene.textures.getFrame(key);
    const s = f ? Math.max(1, Math.floor(box / Math.max(f.width, f.height))) : 1;
    return { key, scale: s };
  }
  if (icon.kind === 'sticker') return { key: stickerTexture(scene, icon.rival), scale: Math.max(1, Math.floor(box / 9)) };
  return { key: medalTexture(scene, icon.metal), scale: Math.max(1, Math.floor(box / 13)) };
}

function iconFor(a: Award): BadgeIcon {
  if (a.sticker !== undefined) return { kind: 'sticker', rival: a.sticker };
  return badgeById(a.id)?.icon ?? { kind: 'medal', metal: 'gold' };
}

const isBig = (icon: BadgeIcon) => icon.kind === 'sticker' || (icon.kind === 'medal' && (icon.metal === 'gold' || icon.metal === 'jade'));

// ---------- queue ----------

interface Runner { queue: Award[]; busy: boolean; current: Phaser.GameObjects.Container | null; timer: Phaser.Time.TimerEvent | null; }
const runners = new WeakMap<Phaser.Scene, Runner>();

function runnerFor(scene: Phaser.Scene): Runner {
  let r = runners.get(scene);
  if (!r) {
    const run: Runner = { queue: [], busy: false, current: null, timer: null };
    runners.set(scene, run);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      run.queue.length = 0;
      run.timer?.remove(false);
      if (run.current) { scene.tweens.killTweensOf(run.current); run.current.destroy(); }
      run.current = null; run.timer = null; run.busy = false;
      runners.delete(scene);
    });
    r = run;
  }
  return r;
}

/** Queue award toasts on `scene`. Non-blocking: returns immediately; slips play one after another. */
export function showAwards(scene: Phaser.Scene, awards: Award[]): void {
  if (!awards.length || (!scene.sys.isActive() && !scene.sys.isPaused())) return;
  const r = runnerFor(scene);
  r.queue.push(...awards);
  if (!r.busy) next(scene, r);
}

function next(scene: Phaser.Scene, r: Runner): void {
  const a = r.queue.shift();
  if (!a) { r.busy = false; return; }
  r.busy = true;
  const icon = iconFor(a);
  const c = build(scene, a, icon);
  r.current = c;
  if (isBig(icon)) audio.perfect(); else audio.coin();

  const x = Math.round((GAME_WIDTH - W) / 2);
  c.setPosition(x, -H - 4);
  scene.tweens.add({ targets: c, y: Y, duration: 260, ease: 'Back.easeOut' });
  const ico = c.getByName('icon') as Phaser.GameObjects.Image | null;
  if (ico) {
    const s = ico.scale;
    ico.setScale(s * 1.8).setAlpha(0);
    scene.tweens.add({ targets: ico, scale: s, alpha: 1, duration: 220, delay: 180, ease: 'Quad.easeIn' });
  }
  r.timer = scene.time.delayedCall(HOLD_MS, () => {
    r.timer = null;
    scene.tweens.add({
      targets: c, y: -H - 4, alpha: 0.4, duration: 220, ease: 'Quad.easeIn',
      onComplete: () => { c.destroy(); if (r.current === c) r.current = null; next(scene, r); },
    });
  });
}

function build(scene: Phaser.Scene, a: Award, icon: BadgeIcon): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0).setDepth(DEPTH);
  const g = scene.add.graphics();
  const accent = icon.kind === 'sticker' ? GLASS.teal : GLASS.gold;
  // Frosted ice glass toast: a denser frost under the glass, an accent bar at the left and a deep
  // ocean glass well for the icon.
  g.fillStyle(GLASS.ice, 0.55).fillRoundedRect(0, 0, W, H, 9);
  glassPanel(g, 0, 0, W, H, { tone: 'ice', radius: 9 });
  glassPanel(g, 4, 4, 28, 28, { tone: 'deep', radius: 7, shadow: false });
  g.fillStyle(accent, 1).fillRoundedRect(W - 4, 8, 2, H - 16, 1);
  c.add(g);

  const { key, scale } = badgeIconTexture(scene, icon, 26);
  c.add(scene.add.image(18, 17, key).setScale(scale).setName('icon'));

  const label = icon.kind === 'sticker' ? 'Rival milestone' : icon.kind === 'fish' ? 'Journal entry' : 'Journal badge';
  c.add(text(scene, 38, 3, label, { color: GLASS.navySoft, scale: 0.8 }));
  c.add(text(scene, 38, 12, a.title, { color: GLASS.navy, bold: true }));
  c.add(text(scene, 38, 23, a.detail, { color: GLASS.navySoft, scale: 0.9 }));
  if (a.cash > 0) c.add(text(scene, W - 9, 4, `+${money(a.cash)}`, { color: GLASS.green, origin: [1, 0], bold: true }));
  c.setScrollFactor(0, 0, true);
  return c;
}
