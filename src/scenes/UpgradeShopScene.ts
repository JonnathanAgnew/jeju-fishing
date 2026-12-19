// Harbor shop: boat/cooler and rod upgrades, plus locked Coming Soon locations.
import Phaser from 'phaser';
import { COLORS, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { BOATS, LOCKED_LOCATIONS, RODS } from '../config/upgradeData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { button, goTo, money, stonePanel, text } from '../ui/widgets';

interface StatRow { label: string; cur: number; next: number | null; max: number; fmt: (v: number) => string; }

const STAT_NOW = 0xf5d94a; // yellow: what you have
const STAT_NEXT = 0x7fdc6a; // green: what the upgrade gives

export class UpgradeShopScene extends Phaser.Scene {
  constructor() { super('UpgradeShop'); }

  create(): void {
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
      () => { state.boatLevel += 1; });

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
      () => { state.rodLevel += 1; });

    // Locations
    stonePanel(g, 8, 156, GAME_WIDTH - 16, 80, PALETTE.basalt, 0.95);
    text(this, 18, 162, 'Locations', { color: PALETTE.tangerine });
    const cards = [{ name: 'Beach Grill', dish: 'Grilled catch', open: true }, ...LOCKED_LOCATIONS.map((l) => ({ name: l.name, dish: l.dish, open: false }))];
    cards.forEach((c, i) => {
      const x = 18 + i * 150, y = 174;
      g.fillStyle(PALETTE.basaltDark).fillRect(x, y, 142, 56);
      g.fillStyle(c.open ? 0x24506a : 0x231f2a).fillRect(x + 1, y + 1, 140, 54);
      text(this, x + 6, y + 6, c.name, { color: c.open ? PALETTE.foam : COLORS.dim });
      text(this, x + 6, y + 18, c.dish, { color: c.open ? PALETTE.turquoise : COLORS.dim });
      text(this, x + 6, y + 38, c.open ? 'Open now' : 'Coming soon', { color: c.open ? COLORS.green : PALETTE.tangerine });
      if (!c.open) {
        // Padlock
        g.fillStyle(PALETTE.tangerine).fillRect(x + 122, y + 30, 12, 10);
        g.lineStyle(2, PALETTE.tangerine).strokeRect(x + 125, y + 24, 6, 8);
        g.fillStyle(PALETTE.basaltDark).fillRect(x + 127, y + 33, 2, 4);
      }
    });

    button(this, GAME_WIDTH - 158, 240, 150, 18, `Head out for day ${state.day}`, () => { SaveSystem.save(); goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' }); });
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
    current: string, next: T | null, nextName: string, rows: StatRow[], apply: () => void,
  ): void {
    const w = 228, h = 108;
    stonePanel(g, x, y, w, h, PALETTE.basalt, 0.95);
    text(this, x + 10, y + 8, title, { color: PALETTE.tangerine });
    for (let i = 0; i < max; i++) {
      g.fillStyle(PALETTE.basaltDark).fillRect(x + w - 70 + i * 12, y + 8, 10, 7);
      g.fillStyle(i < level ? PALETTE.turquoise : PALETTE.basaltLight).fillRect(x + w - 69 + i * 12, y + 9, 8, 5);
    }
    text(this, x + 10, y + 19, current, { color: PALETTE.foam });

    const curX = x + 94, nextX = x + 156, barW = 30;
    const rowsTop = rows.length > 2 ? y + 40 : y + 50;
    text(this, curX, rowsTop - 11, 'Now', { color: STAT_NOW });
    text(this, nextX, rowsTop - 11, next ? 'Upgrade' : 'Maxed', { color: next ? STAT_NEXT : COLORS.dim });
    rows.forEach((r, i) => {
      const ry = rowsTop + i * 9;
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
