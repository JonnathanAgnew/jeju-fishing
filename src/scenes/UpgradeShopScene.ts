// Harbor shop: boat/cooler and rod upgrades, plus locked Coming Soon locations.
import Phaser from 'phaser';
import { COLORS, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { BOATS, LOCKED_LOCATIONS, RODS } from '../config/upgradeData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { button, goTo, money, stonePanel, text } from '../ui/widgets';

export class UpgradeShopScene extends Phaser.Scene {
  constructor() { super('UpgradeShop'); }

  create(): void {
    this.cameras.main.fadeIn(250, 23, 20, 28);
    this.build();
  }

  private build(): void {
    this.children.removeAll(true);
    this.add.image(0, 0, 'title-bg').setOrigin(0).setTint(0x8a8aa0);
    const g = this.add.graphics();
    stonePanel(g, 8, 8, GAME_WIDTH - 16, 30, PALETTE.basalt, 0.95);
    text(this, 18, 15, 'Harbor shop', { scale: 2, color: PALETTE.foam });
    text(this, GAME_WIDTH - 18, 18, `${money(state.money)} to spend`, { color: PALETTE.canola, origin: [1, 0], scale: 1 });

    this.upgradeCard(g, 8, 44, 'Boat and cooler', state.boatLevel, BOATS.length,
      `${state.boat.name}, ${state.boat.capacity} slots`,
      state.boatLevel < BOATS.length ? BOATS[state.boatLevel] : null,
      (n) => `${n.name}: ${(n as typeof BOATS[number]).capacity}-slot ${(n as typeof BOATS[number]).cooler.toLowerCase()}`,
      () => { state.boatLevel += 1; });

    this.upgradeCard(g, 244, 44, 'Fishing rod', state.rodLevel, RODS.length,
      `${state.rod.name}, level ${state.rod.level}`,
      state.rodLevel < RODS.length ? RODS[state.rodLevel] : null,
      (n) => {
        const r = n as typeof RODS[number];
        return `${r.name}: drops ${r.dropSpeed} px/s, reels x${r.reelMult.toFixed(2)}, line x${r.tensionMult.toFixed(2)}, calmer fights`;
      },
      () => { state.rodLevel += 1; });

    // Locations
    stonePanel(g, 8, 150, GAME_WIDTH - 16, 80, PALETTE.basalt, 0.95);
    text(this, 18, 157, 'Locations', { color: PALETTE.tangerine });
    const cards = [{ name: 'Beach Grill', dish: 'Grilled catch', open: true }, ...LOCKED_LOCATIONS.map((l) => ({ name: l.name, dish: l.dish, open: false }))];
    cards.forEach((c, i) => {
      const x = 18 + i * 150, y = 170;
      g.fillStyle(PALETTE.basaltDark).fillRect(x, y, 142, 52);
      g.fillStyle(c.open ? 0x24506a : 0x231f2a).fillRect(x + 1, y + 1, 140, 50);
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

    button(this, GAME_WIDTH - 158, 240, 150, 18, `Head out for day ${state.day}`, () => { SaveSystem.save(); goTo(this, 'Fishing'); });
    button(this, 8, 240, 90, 18, 'Title screen', () => { SaveSystem.save(); goTo(this, 'Title'); });
  }

  private upgradeCard<T extends { level: number; name: string; cost: number }>(
    g: Phaser.GameObjects.Graphics, x: number, y: number, title: string, level: number, max: number,
    current: string, next: T | null, describe: (n: T) => string, apply: () => void,
  ): void {
    const w = 228, h = 100;
    stonePanel(g, x, y, w, h, PALETTE.basalt, 0.95);
    text(this, x + 10, y + 8, title, { color: PALETTE.tangerine });
    for (let i = 0; i < max; i++) {
      g.fillStyle(PALETTE.basaltDark).fillRect(x + w - 70 + i * 12, y + 8, 10, 7);
      g.fillStyle(i < level ? PALETTE.turquoise : PALETTE.basaltLight).fillRect(x + w - 69 + i * 12, y + 9, 8, 5);
    }
    text(this, x + 10, y + 22, current, { color: PALETTE.foam });
    if (next) {
      text(this, x + 10, y + 38, `Next: ${describe(next)}`, { color: COLORS.dim, maxWidth: w - 20 });
      const afford = state.money >= next.cost;
      const b = button(this, x + 10, y + h - 24, w - 20, 16, `Buy for ${money(next.cost)}`, () => {
        state.money -= next.cost;
        apply();
        SaveSystem.save();
        this.build();
      });
      b.setEnabled(afford);
      if (!afford) b.setLabel(`Need ${money(next.cost - state.money)} more`);
    } else {
      text(this, x + 10, y + 40, 'Fully upgraded.', { color: COLORS.green });
    }
  }
}
