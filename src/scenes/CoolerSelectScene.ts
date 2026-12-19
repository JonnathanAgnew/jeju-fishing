// End of day: catch exceeds the cooler, so choose which fish to keep and which to release.
import Phaser from 'phaser';
import { CRAVING_MULTIPLIER, FISH, fishTexture, speciesById } from '../config/fishData';
import { COLORS, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { GameState, state, type CaughtFish } from '../state/GameState';
import { uiScale } from '../ui/uiScale';
import { button, goTo, money, stonePanel, text, type Button } from '../ui/widgets';

const value = (f: CaughtFish) => speciesById(f.species).price * (state.isCraving(f.tier) ? CRAVING_MULTIPLIER : 1);

/** Exact 0/1 knapsack on slots: the most valuable set that fits. */
function bestPack(fish: CaughtFish[], cap: number): Set<number> {
  const n = fish.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(cap + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    const w = FISH[fish[i - 1].tier].slots;
    const v = value(fish[i - 1]);
    for (let c = 0; c <= cap; c++) dp[i][c] = Math.max(dp[i - 1][c], c >= w ? dp[i - 1][c - w] + v : 0);
  }
  const keep = new Set<number>();
  for (let i = n, c = cap; i > 0; i--) if (dp[i][c] !== dp[i - 1][c]) { keep.add(fish[i - 1].id); c -= FISH[fish[i - 1].tier].slots; }
  return keep;
}

export class CoolerSelectScene extends Phaser.Scene {
  private keep = new Set<number>();
  private tiles: {
    f: CaughtFish; g: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.BitmapText; icon: Phaser.GameObjects.Image;
    badge: Phaser.GameObjects.BitmapText; name: string; twoLine: boolean; w: number; h: number;
  }[] = [];
  private meter!: Phaser.GameObjects.Graphics;
  private meterText!: Phaser.GameObjects.BitmapText;
  private valueText!: Phaser.GameObjects.BitmapText;
  private startBtn!: Button;

  constructor() { super('CoolerSelect'); }

  create(): void {
    this.cameras.main.fadeIn(250, 23, 20, 28);
    this.tiles = [];
    const sorted = [...state.caught].sort((a, b) => b.tier - a.tier || a.species.localeCompare(b.species) || a.id - b.id);
    this.keep = bestPack(sorted, state.capacity);

    this.add.image(0, 0, 'ocean').setOrigin(0).setTint(0x9a7a8a);
    const bg = this.add.graphics();
    stonePanel(bg, 8, 8, GAME_WIDTH - 16, 254);
    text(this, 18, 16, 'Pack the cooler', { scale: 2, color: PALETTE.foam });
    text(this, 18, 36, `Your catch is bigger than the ${state.capacity}-slot cooler. Click a fish to keep it (lit) or release it (dim).`, { color: COLORS.dim, maxWidth: 300 });

    this.meter = this.add.graphics();
    this.meterText = text(this, GAME_WIDTH - 18, 18, '', { origin: [1, 0] });
    this.valueText = text(this, GAME_WIDTH - 18, 28, '', { origin: [1, 0], color: PALETTE.canola });

    // Roomy 3-column tiles with full names; denser grids with short names for very big hauls.
    const n = sorted.length;
    const cols = n <= 21 ? 3 : n <= 32 ? 4 : 5;
    const top = 62, bottom = 228, gap = 3;
    const w = Math.floor((GAME_WIDTH - 36 - gap * (cols - 1)) / cols);
    const rows = Math.ceil(n / cols);
    const h = Math.max(12, Math.min(28, Math.floor((bottom - top) / Math.max(1, rows)) - 2));
    const twoLine = h >= 18;
    // UI Scale: each tile is a container scaled by k. Bigger tiles use fewer columns; if the haul
    // no longer fits the panel, k steps down until it does (never below the Normal layout).
    const fits = (k: number) => {
      const c = Math.max(1, Math.floor((GAME_WIDTH - 36 + gap) / (w * k + gap)));
      return { c, ok: k <= 1 || Math.ceil(n / c) * (h * k + 2) <= bottom - top };
    };
    let k = uiScale();
    while (k > 1 && !fits(k).ok) k = Math.max(1, k - 0.05);
    const c2 = k === 1 ? cols : fits(k).c;
    const cellW = w * k + gap, cellH = h * k + 2;
    const maxRows = Math.max(1, Math.floor((bottom - top) / cellH));
    sorted.slice(0, c2 * maxRows).forEach((f, i) => {
      const tile = this.add.container(Math.round(18 + (i % c2) * cellW), Math.round(top + Math.floor(i / c2) * cellH)).setScale(k);
      const g = this.add.graphics();
      const icon = this.add.image(11, twoLine ? 8 : h / 2, fishTexture(f.species));
      icon.setScale(Math.min(0.8, 20 / icon.width)); // long fish (swordfish, hairtail) shrink to fit the tile
      const label = text(this, 26, twoLine ? h / 2 - 8 : h / 2 - 4, '', { shadow: false });
      const badge = text(this, 4, h - 9, '2x', { color: PALETTE.basaltDark, shadow: false }).setVisible(false);
      const zone = this.add.zone(w / 2, h / 2, w, h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => { if (this.keep.has(f.id)) this.keep.delete(f.id); else this.keep.add(f.id); this.refresh(); });
      tile.add([g, icon, label, badge, zone]);
      const name = cols === 3 || w * k >= 130 ? speciesById(f.species).name : speciesById(f.species).shortName;
      this.tiles.push({ f, g, label, icon, badge, name, twoLine, w, h });
    });

    button(this, 18, 236, 120, 18, 'Pack best value', () => { this.keep = bestPack(sorted, state.capacity); this.refresh(); });
    this.startBtn = button(this, GAME_WIDTH - 148, 236, 130, 18, 'Head to the grill', () => {
      state.cooler = state.caught.filter((f) => this.keep.has(f.id));
      goTo(this, 'Transition', { kind: 'evening', next: 'Cooking' });
    });
    this.refresh();
  }

  private refresh(): void {
    const kept = state.caught.filter((f) => this.keep.has(f.id));
    const used = GameState.slotsOf(kept);
    const cap = state.capacity;
    const over = used > cap;
    for (const t of this.tiles) {
      const k = this.keep.has(t.f.id);
      const crave = state.isCraving(t.f.tier);
      t.g.clear();
      if (k) {
        t.g.fillStyle(PALETTE.basaltDark).fillRect(0, 0, t.w, t.h);
        t.g.fillStyle(0x24506a).fillRect(1, 1, t.w - 2, t.h - 2);
        t.g.fillStyle(PALETTE.turquoise).fillRect(1, 1, 2, t.h - 2);
      } else {
        t.g.lineStyle(1, PALETTE.basaltLight).strokeRect(0.5, 0.5, t.w - 1, t.h - 1);
      }
      if (crave) {
        // Craving: canola corner tab with a 2x badge under the fish icon.
        t.g.fillStyle(PALETTE.canola).fillRect(2, t.h - 10, 15, 9);
        t.g.fillStyle(PALETTE.canola).fillRect(0, 0, t.w, 1);
      }
      t.badge.setVisible(crave && t.twoLine);
      const slots = `${t.f.tier} slot${t.f.tier > 1 ? 's' : ''}`;
      t.label.setText(t.twoLine ? `${t.name}\n${slots}  ${money(value(t.f))}` : `${t.name} ${money(value(t.f))}`);
      t.label.setTint(k ? PALETTE.foam : COLORS.dim);
      t.icon.setAlpha(k ? 1 : 0.35);
    }
    // Slot meter
    const mx = 250, my = 18, mw = 100;
    this.meter.clear();
    this.meter.fillStyle(PALETTE.basaltDark).fillRect(mx - 1, my - 1, mw + 2, 9);
    const fill = Math.min(1, used / cap);
    this.meter.fillStyle(over ? COLORS.red : PALETTE.turquoise).fillRect(mx, my, Math.round(mw * fill), 7);
    this.meterText.setText(`${used}/${cap} slots`).setTint(over ? COLORS.red : PALETTE.foam);
    this.valueText.setText(`${kept.length} fish, worth ${money(kept.reduce((s, f) => s + value(f), 0))}`);
    this.startBtn.setEnabled(!over);
    this.startBtn.setLabel(over ? `Remove ${used - cap} slot${used - cap > 1 ? 's' : ''}` : 'Head to the grill');
  }
}
