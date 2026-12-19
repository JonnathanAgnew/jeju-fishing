// Harbor shop: boat/cooler and rod upgrades, plus locked Coming Soon locations.
import Phaser from 'phaser';
import { COLORS, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { BOATS, LOCKED_LOCATIONS, RODS } from '../config/upgradeData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { currentBoatLook } from '../ui/boatArt';
import { boatPreview, drawArrow, drawRodPreview, previewWindow } from '../ui/gearPreview';
import { button, goTo, money, stonePanel, stopOverlays, text } from '../ui/widgets';

/** Draws one gear preview window: the player's current gear, or the next upgrade tier. */
type PreviewFn = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, which: 'now' | 'next') => void;

interface StatRow { label: string; cur: number; next: number | null; max: number; fmt: (v: number) => string; }

const STAT_NOW = 0xf5d94a; // yellow: what you have
const STAT_NEXT = 0x7fdc6a; // green: what the upgrade gives

export class UpgradeShopScene extends Phaser.Scene {
  constructor() { super('UpgradeShop'); }

  create(): void {
    // Always come up live: input on, and Continue brings you back here if you quit from the Harbor.
    this.input.enabled = true;
    stopOverlays(this);
    state.resumeAt = 'harbor';
    SaveSystem.save();
    this.cameras.main.fadeIn(250, 23, 20, 28);
    this.build();
  }

  private build(): void {
    this.children.removeAll(true);
    this.add.image(0, 0, 'title-bg').setOrigin(0).setTint(0x8a8aa0);
    audio.setAmbient('day');
    const g = this.add.graphics();
    stonePanel(g, 8, 8, GAME_WIDTH - 16, 30, PALETTE.basalt, 0.95);
    text(this, 18, 15, 'Harbor shop', { scale: 2, color: PALETTE.foam });
    text(this, GAME_WIDTH - 18, 18, `${money(state.money)} to spend`, { color: PALETTE.canola, origin: [1, 0], scale: 1 });

    const boatNext = state.boatLevel < BOATS.length ? BOATS[state.boatLevel] : null;
    this.upgradeCard(g, 8, 44, 'Boat and cooler', state.boatLevel, BOATS.length,
      `${state.boat.name}, ${state.boat.cooler.toLowerCase()}`, boatNext,
      boatNext ? `Next: ${boatNext.name}` : '',
      [{ label: 'Cooler slots', cur: state.boat.capacity, next: boatNext?.capacity ?? null, max: BOATS[BOATS.length - 1].capacity, fmt: (v) => `${v}` }],
      () => { state.boatLevel += 1; },
      (pg, px, py, pw, ph, which) => {
        // Current boat wears its real paint, decal and stickers; the next one shows any decal you already own for it.
        previewWindow(pg, px, py, pw, ph, 'sea');
        const look = currentBoatLook();
        boatPreview(this, px, py, pw, ph, which === 'now' ? look : { ...look, level: state.boatLevel + 1 }).setDepth(2);
      });

    const rod = state.rod;
    const rodNext = state.rodLevel < RODS.length ? RODS[state.rodLevel] : null;
    const base = RODS[0];
    const top = RODS[RODS.length - 1];
    const pct = (v: number, b: number) => `${Math.round((v / b) * 100)}%`;
    this.upgradeCard(g, 244, 44, 'Fishing rod', state.rodLevel, RODS.length,
      `${rod.name}, level ${rod.level}`, rodNext,
      rodNext ? `Next: ${rodNext.name}` : '',
      [
        { label: 'Drop speed', cur: rod.dropSpeed, next: rodNext?.dropSpeed ?? null, max: top.dropSpeed, fmt: (v) => pct(v, base.dropSpeed) },
        { label: 'Reel-up speed', cur: rod.reelSpeed, next: rodNext?.reelSpeed ?? null, max: top.reelSpeed, fmt: (v) => pct(v, base.reelSpeed) },
        { label: 'Reel power', cur: rod.reelMult, next: rodNext?.reelMult ?? null, max: top.reelMult, fmt: (v) => pct(v, base.reelMult) },
        { label: 'Line strength', cur: rod.tensionMult, next: rodNext?.tensionMult ?? null, max: top.tensionMult, fmt: (v) => pct(v, base.tensionMult) },
        // Steadiness: how much the rod calms a fish's darting and shake (inverse of chaosMult).
        { label: 'Steadiness', cur: 1 / rod.chaosMult, next: rodNext ? 1 / rodNext.chaosMult : null, max: 1 / top.chaosMult, fmt: (v) => pct(v, 1 / base.chaosMult) },
      ],
      () => { state.rodLevel += 1; },
      (pg, px, py, pw, ph, which) => {
        previewWindow(pg, px, py, pw, ph, 'rack');
        drawRodPreview(pg, px, py, pw, ph, which === 'now' ? state.rodLevel : state.rodLevel + 1);
      });

    // Locations
    // Locations: a compact strip so the gear cards have room for their previews.
    stonePanel(g, 8, 194, GAME_WIDTH - 16, 42, PALETTE.basalt, 0.95);
    text(this, 14, 198, 'Locations', { color: PALETTE.tangerine });
    const cards = [{ name: 'Beach Grill', dish: 'Grilled catch', open: true }, ...LOCKED_LOCATIONS.map((l) => ({ name: l.name, dish: l.dish, open: false }))];
    cards.forEach((c, i) => {
      const x = 14 + i * 152, y = 208;
      g.fillStyle(PALETTE.basaltDark).fillRect(x, y, 146, 24);
      g.fillStyle(c.open ? 0x24506a : 0x231f2a).fillRect(x + 1, y + 1, 144, 22);
      text(this, x + 5, y + 4, c.name, { color: c.open ? PALETTE.foam : COLORS.dim });
      text(this, x + 5, y + 14, c.dish, { color: c.open ? PALETTE.turquoise : COLORS.dim });
      text(this, x + 141, y + 14, c.open ? 'Open now' : 'Coming soon', { color: c.open ? COLORS.green : PALETTE.tangerine, origin: [1, 0] });
      if (!c.open) {
        // Padlock
        g.fillStyle(PALETTE.tangerine).fillRect(x + 133, y + 4, 8, 6);
        g.lineStyle(1, PALETTE.tangerine).strokeRect(x + 134.5, y + 1.5, 5, 4);
        g.fillStyle(PALETTE.basaltDark).fillRect(x + 136, y + 6, 2, 2);
      }
    });

    button(this, GAME_WIDTH - 158, 240, 150, 18, `Head out for day ${state.day}`, () => { state.resumeAt = 'morning'; SaveSystem.save(); goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' }); });
    // Harbor extras: avatar, boat customization and the fish journal.
    button(this, 102, 240, 70, 18, 'Your fisher', () => { SaveSystem.save(); goTo(this, 'AvatarCustomize', { returnTo: 'UpgradeShop' }); }, { color: PALETTE.foam });
    button(this, 176, 240, 70, 18, 'Boat look', () => { SaveSystem.save(); goTo(this, 'BoatCustomize', { returnTo: 'UpgradeShop' }); }, { color: PALETTE.foam });
    button(this, 250, 240, 68, 18, 'Journal', () => { SaveSystem.save(); goTo(this, 'FishJournal', { returnTo: 'UpgradeShop' }); }, { color: PALETTE.foam });
    button(this, 8, 240, 90, 18, 'Title screen', () => { SaveSystem.save(); goTo(this, 'Title'); });
  }

  /**
   * Upgrade card with a side-by-side stat comparison: current stats in yellow, the upgrade in green.
   * Bars are scaled to the best level so players can see how far each stat can go.
   */
  private upgradeCard<T extends { level: number; name: string; cost: number }>(
    g: Phaser.GameObjects.Graphics, x: number, y: number, title: string, level: number, max: number,
    current: string, next: T | null, nextName: string, rows: StatRow[], apply: () => void, preview: PreviewFn,
  ): void {
    const w = 228, h = 146;
    stonePanel(g, x, y, w, h, PALETTE.basalt, 0.95);
    text(this, x + 10, y + 8, title, { color: PALETTE.tangerine });
    for (let i = 0; i < max; i++) {
      g.fillStyle(PALETTE.basaltDark).fillRect(x + w - 70 + i * 12, y + 8, 10, 7);
      g.fillStyle(i < level ? PALETTE.turquoise : PALETTE.basaltLight).fillRect(x + w - 69 + i * 12, y + 9, 8, 5);
    }
    text(this, x + 10, y + 19, current, { color: PALETTE.foam });

    // Side-by-side gear preview: what you have now -> what the next tier looks like.
    const pw = 96, ph = 40, py = y + 30;
    if (next) {
      preview(g, x + 8, py, pw, ph, 'now');
      preview(g, x + w - 8 - pw, py, pw, ph, 'next');
      drawArrow(g, x + w / 2, py + ph / 2, STAT_NEXT);
      text(this, x + 11, py + 2, 'Now', { color: STAT_NOW, depth: 3 });
      text(this, x + w - 11, py + 2, 'Next', { color: STAT_NEXT, origin: [1, 0], depth: 3 });
    } else {
      preview(g, x + (w - pw) / 2, py, pw, ph, 'now');
      text(this, x + (w - pw) / 2 + 3, py + 2, 'Yours', { color: STAT_NOW, depth: 3 });
    }

    const curX = x + 94, nextX = x + 156, barW = 30;
    const rowsTop = rows.length > 2 ? y + 84 : y + 98;
    text(this, curX, rowsTop - 11, 'Now', { color: STAT_NOW });
    text(this, nextX, rowsTop - 11, next ? 'Upgrade' : 'Maxed', { color: next ? STAT_NEXT : COLORS.dim });
    rows.forEach((r, i) => {
      const ry = rowsTop + i * 8;
      text(this, x + 10, ry, r.label, { color: COLORS.dim });
      const bar = (bx: number, v: number, color: number) => {
        g.fillStyle(PALETTE.basaltDark).fillRect(bx, ry + 1, barW + 2, 6);
        g.fillStyle(color).fillRect(bx + 1, ry + 2, Math.max(1, Math.round(barW * Math.min(1, v / r.max))), 4);
        text(this, bx + barW + 4, ry, r.fmt(v), { color });
      };
      bar(curX, r.cur, STAT_NOW);
      if (r.next !== null) bar(nextX, r.next, STAT_NEXT);
    });

    if (next) {
      const afford = state.money >= next.cost;
      const b = button(this, x + 10, y + h - 20, w - 20, 15, `Buy ${nextName.replace('Next: ', '')} for ${money(next.cost)}`, () => {
        state.money -= next.cost;
        apply();
        SaveSystem.save();
        this.build();
      });
      b.setEnabled(afford);
      if (!afford) b.setLabel(`${nextName.replace('Next: ', '')}: need ${money(next.cost - state.money)} more`);
    } else {
      text(this, x + 10, y + h - 16, 'Fully upgraded.', { color: COLORS.green });
    }
  }
}
