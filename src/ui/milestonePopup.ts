// Milestone toasts: queued, non-blocking, screen-fixed slips that drop in from the top of the screen.
// Safe in scrolling scenes (scrollFactor 0, no interactive parts) and across scene shutdown.
import Phaser from 'phaser';
import { badgeById, type BadgeIcon, type BadgeMetal } from '../config/journalData';
import { PALETTE } from '../config/gameConfig';
import type { Award } from '../systems/JournalSystem';
import { audio } from '../systems/AudioManager';
import { fromRows } from './art';
import { stickerTexture } from './stickers';
import { badgeTexture } from './trophies/plaqueArt';
import { portraitCanvas } from './regulars/regularArt';
import { money } from './widgets';
import { h, mountSceneUi } from './dom/UiOverlay';
import './dom/awards.css';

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

interface Runner { queue: Award[]; busy: boolean; current: HTMLElement | null; timer: Phaser.Time.TimerEvent | null; layer: HTMLElement | null; }
const runners = new WeakMap<Phaser.Scene, Runner>();

function runnerFor(scene: Phaser.Scene): Runner {
  let r = runners.get(scene);
  if (!r) {
    const run: Runner = { queue: [], busy: false, current: null, timer: null, layer: null };
    runners.set(scene, run);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      run.queue.length = 0;
      run.timer?.remove(false);
      run.current?.remove();
      run.current = null; run.timer = null; run.busy = false;
      runners.delete(scene);
    });
    r = run;
  }
  return r;
}

/** Queue award toasts on `scene`. Non-blocking: returns immediately; slips play one after another. */
export function showAwards(scene: Phaser.Scene, awards: Award[]): void {
  // A scene still inside create() isn't active yet, and may ask all the same.
  if (!awards.length || scene.sys.settings.status >= Phaser.Scenes.SHUTDOWN) return;
  const r = runnerFor(scene);
  r.queue.push(...awards);
  if (!r.busy) next(scene, r);
}

function next(scene: Phaser.Scene, r: Runner): void {
  const a = r.queue.shift();
  if (!a) { r.busy = false; return; }
  r.busy = true;
  const icon = iconFor(a);
  const el = build(scene, a, icon);
  r.current = el;
  if (!a.trophy?.quiet) { if (isBig(icon)) audio.perfect(); else audio.coin(); }
  a.shown?.();
  // Timed on the scene clock, so a toast waits while the game is paused.
  r.timer = scene.time.delayedCall(HOLD_MS, () => {
    r.timer = null;
    el.classList.add('is-leaving');
    r.timer = scene.time.delayedCall(240, () => {
      r.timer = null;
      el.remove();
      if (r.current === el) r.current = null;
      next(scene, r);
    });
  });
}

/** HTML glass toast (drawn above the scene's DOM HUD, which a canvas toast would sit under). */
function build(scene: Phaser.Scene, a: Award, icon: BadgeIcon): HTMLElement {
  const r = runnerFor(scene);
  if (!r.layer || !r.layer.isConnected) {
    const key = scene.scene.key;
    r.layer = mountSceneUi(scene, key === 'Cooking' || key === 'NightSummary' ? 'ember' : 'nautical', 'award-ui');
  }
  const key = a.trophy ? badgeTexture(scene, a.trophy.group) : badgeIconTexture(scene, icon, 26).key;
  const label = a.trophy ? a.trophy.label : a.regular ? 'Closer friends' : icon.kind === 'sticker' ? 'Rival milestone' : icon.kind === 'fish' ? 'Journal entry' : 'Journal badge';
  const img = h('img', { class: 'award-ico', alt: '', src: a.regular ? portraitCanvas(a.regular).toDataURL() : scene.textures.getBase64(key) });
  const el = h('div', { class: `glass award ${a.trophy ? 'award--trophy' : icon.kind === 'sticker' ? 'award--teal' : ''}`.trim(), role: 'status' },
    h('div', { class: 'award-well' }, img),
    h('div', { class: 'award-text' },
      h('div', { class: 'award-label' }, label),
      h('div', { class: 'award-title' }, a.title),
      h('div', { class: 'award-detail' }, a.detail)),
    a.cash > 0 ? h('div', { class: 'award-cash' }, `+${money(a.cash)}`) : null);
  r.layer.append(el);
  return el;
}
