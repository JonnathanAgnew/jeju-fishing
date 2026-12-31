// Award toasts: journal badges, rival milestones, trophies and closer friends, for the toast lane. Also the medals and icons on them,
// which the Fish Journal shows too.
import Phaser from 'phaser';
import { badgeById, type BadgeIcon, type BadgeMetal } from '../config/journalData';
import { COPY } from '../config/copy';
import { PALETTE } from '../config/gameConfig';
import { TOAST } from '../config/toastData';
import type { Award } from '../systems/JournalSystem';
import { audio } from '../systems/AudioManager';
import { fromRows } from './art';
import { stickerTexture } from './stickers';
import { badgeTexture } from './trophies/plaqueArt';
import { portraitCanvas } from './regulars/regularArt';
import { money } from './widgets';
import { h } from './dom/UiOverlay';
import { laneNote, queueToast } from './dom/toastLane';
import './dom/awards.css';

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

/** Queue award toasts on `scene`. Returns at once; they come up one after another. */
export function showAwards(scene: Phaser.Scene, awards: Award[]): void {
  for (const a of awards) {
    const icon = iconFor(a);
    queueToast(scene, {
      el: build(scene, a, icon), holdMs: TOAST.awardMs,
      shown: () => {
        if (!a.trophy?.quiet) { if (isBig(icon)) audio.perfect(); else audio.coin(); }
        a.shown?.();
      },
    });
  }
}

function build(scene: Phaser.Scene, a: Award, icon: BadgeIcon): HTMLElement {
  const key = a.trophy ? badgeTexture(scene, a.trophy.group) : badgeIconTexture(scene, icon, 26).key;
  const label = a.trophy ? a.trophy.label : a.regular ? 'Closer friends' : icon.kind === 'sticker' ? 'Rival milestone' : icon.kind === 'fish' ? `${COPY.journal} entry` : `${COPY.journal} badge`;
  const img = h('img', { class: 'award-ico', alt: '', src: a.regular ? portraitCanvas(a.regular).toDataURL() : scene.textures.getBase64(key) });
  return h('div', { class: `toast award ${a.trophy ? 'award--trophy' : icon.kind === 'sticker' ? 'award--teal' : ''}`.trim(), role: 'status' },
    h('div', { class: 'award-well' }, img),
    h('div', { class: 'award-text' },
      h('div', { class: 'award-label' }, label),
      h('div', { class: 'award-title' }, a.title),
      h('div', { class: 'award-detail' }, a.detail)),
    a.cash > 0 ? h('div', { class: 'award-cash' }, `+${money(a.cash)}`) : null);
}

// For the browser console and the smoke run, which measures toasts it raises on any screen.
if (typeof window !== 'undefined') Object.assign(window, { __toasts: { showAwards, laneNote } });
