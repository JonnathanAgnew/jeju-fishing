// End of day: catch exceeds the cooler, so choose which fish to keep and which to release.
import Phaser from 'phaser';
import { CRAVING_MULTIPLIER, FISH, fishTexture, speciesById } from '../config/fishData';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import { GameState, state, type CaughtFish } from '../state/GameState';
import { INKS, meterBar } from '../ui/gearPreview';
import { uiScale } from '../ui/uiScale';
import { button, glassPanel, glassPill, goTo, money, text, type Button } from '../ui/widgets';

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
    f: CaughtFish; g: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; icon: Phaser.GameObjects.Image;
    badge: Phaser.GameObjects.Text; name: string; twoLine: boolean; w: number; h: number; hover: boolean;
  }[] = [];
  private meter!: Phaser.GameObjects.Graphics;
  private meterText!: Phaser.GameObjects.Text;
  private valueText!: Phaser.GameObjects.Text;
  private startBtn!: Button;

  constructor() { super('CoolerSelect'); }

  create(): void {
    this.cameras.main.fadeIn(250, 23, 20, 28);
    this.tiles = [];
    const sorted = [...state.caught].sort((a, b) => b.tier - a.tier || a.species.localeCompare(b.species) || a.id - b.id);
    this.keep = bestPack(sorted, state.capacity);

    // The sunlit shallows behind a sheet of sky glass.
    this.add.image(0, 0, 'ocean').setOrigin(0);
    const bg = this.add.graphics();
    bg.fillStyle(GLASS.sky, 0.35).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    glassPanel(bg, 8, 8, GAME_WIDTH - 16, 254, { radius: 12 });
    text(this, 18, 14, 'Pack the cooler', { scale: 2, color: GLASS.navy });
    text(this, 18, 36, `Your catch is bigger than the ${state.capacity}-slot cooler. Click a fish to keep it or let it go.`, { color: GLASS.navySoft, maxWidth: 260 });

    this.meter = this.add.graphics();
    this.meterText = text(this, GAME_WIDTH - 18, 15, '', { origin: [1, 0], bold: true });
    this.valueText = text(this, GAME_WIDTH - 18, 38, '', { origin: [1, 0], color: GLASS.navySoft });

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
      const badge = text(this, 11, h - 5.5, `${CRAVING_MULTIPLIER}×`, { color: GLASS.navy, shadow: false, bold: true, origin: [0.5, 0.5], scale: 0.9 }).setVisible(false);
      const zone = this.add.zone(w / 2, h / 2, w, h).setInteractive({ useHandCursor: true });
      const name = cols === 3 || w * k >= 130 ? speciesById(f.species).name : speciesById(f.species).shortName;
      const entry = { f, g, label, icon, badge, name, twoLine, w, h, hover: false };
      zone.on('pointerdown', () => { if (this.keep.has(f.id)) this.keep.delete(f.id); else this.keep.add(f.id); this.refresh(); });
      zone.on('pointerover', () => { entry.hover = true; this.refresh(); });
      zone.on('pointerout', () => { entry.hover = false; this.refresh(); });
      tile.add([g, icon, label, badge, zone]);
      this.tiles.push(entry);
    });

    button(this, 18, 236, 120, 18, 'Pack best value', () => { this.keep = bestPack(sorted, state.capacity); this.refresh(); }, { variant: 'secondary' });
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
      const g = t.g;
      g.clear();
      const r = Math.min(6, t.h / 2);
      if (k) {
        // Kept: a bright raised glass card with a teal edge and a check bubble.
        glassPanel(g, 0, 0, t.w, t.h, { radius: r, fill: crave ? 0xfff6dc : 0xffffff });
        if (t.hover) g.lineStyle(1, GLASS.teal, 0.8).strokeRoundedRect(0, 0, t.w, t.h, r);
        g.fillStyle(GLASS.teal).fillRoundedRect(0, 1, 2.5, t.h - 2, { tl: 1.25, bl: 1.25, tr: 0, br: 0 });
        if (t.w >= 100) {
          const cx = t.w - 8, cy = t.h / 2;
          g.fillStyle(GLASS.teal).fillCircle(cx, cy, 4);
          g.lineStyle(1, 0xffffff, 1).beginPath();
          g.moveTo(cx - 2, cy); g.lineTo(cx - 0.5, cy + 1.5); g.lineTo(cx + 2, cy - 1.5); g.strokePath();
        }
      } else {
        // Released: just an etched outline in the glass, faded fish, an empty bubble.
        g.fillStyle(GLASS.navy, t.hover ? 0.08 : 0.04).fillRoundedRect(0, 0, t.w, t.h, r);
        g.lineStyle(0.5, GLASS.navySoft, 0.45).strokeRoundedRect(0.25, 0.25, t.w - 0.5, t.h - 0.5, r);
        if (t.w >= 100) g.lineStyle(0.75, GLASS.navySoft, 0.5).strokeCircle(t.w - 8, t.h / 2, 3.5);
      }
      if (crave && t.twoLine) glassPill(g, 3, t.h - 10.5, 16, 9.5, { fill: GLASS.gold, shadow: false, alpha: k ? 1 : 0.6 });
      else if (crave) g.fillStyle(GLASS.gold, k ? 1 : 0.6).fillRoundedRect(r, 0, t.w - 2 * r, 1.5, 0.75);
      t.badge.setVisible(crave && t.twoLine).setAlpha(k ? 1 : 0.6);
      const slots = `${t.f.tier} slot${t.f.tier > 1 ? 's' : ''}`;
      t.label.setText(t.twoLine ? `${t.name}\n${slots}, ${money(value(t.f))}` : `${t.name} ${money(value(t.f))}`);
      t.label.setTint(k ? GLASS.navy : 0x6f8aa0);
      t.icon.setAlpha(k ? 1 : 0.3);
    }
    // Slot meter
    const mw = 150, mx = GAME_WIDTH - 18 - mw, my = 28;
    this.meter.clear();
    meterBar(this.meter, mx, my, mw, 7, Math.min(1, used / cap), over ? GLASS.coral : GLASS.teal);
    this.meterText.setText(`${used} of ${cap} slots${over ? ', too full' : ''}`).setTint(over ? GLASS.red : GLASS.navy);
    this.valueText.setText(`${kept.length} fish, worth ${money(kept.reduce((s, f) => s + value(f), 0))}`);
    this.valueText.setTint(INKS.amber);
    this.startBtn.setEnabled(!over);
    this.startBtn.setLabel(over ? `Remove ${used - cap} slot${used - cap > 1 ? 's' : ''}` : 'Head to the grill');
  }
}
