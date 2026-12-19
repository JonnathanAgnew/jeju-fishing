// Harbor shop: boat/cooler and rod upgrades, plus locked Coming Soon locations.
import Phaser from 'phaser';
import { GAME_WIDTH, GLASS } from '../config/gameConfig';
import { BOATS, LOCKED_LOCATIONS, RODS } from '../config/upgradeData';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { currentBoatLook } from '../ui/boatArt';
import { INKS, boatPreview, drawArrow, drawRodPreview, harborBackdrop, meterBar, previewWindow, well, windowFrame } from '../ui/gearPreview';
import { button, glassPanel, glassPill, goTo, money, stopOverlays, text } from '../ui/widgets';

/** Draws one gear preview window: the player's current gear, or the next upgrade tier. */
type PreviewFn = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, which: 'now' | 'next') => void;

interface StatRow { label: string; cur: number; next: number | null; max: number; fmt: (v: number) => string; }

// Yellow = what you have, green = what the upgrade gives (deepened so they read on light glass).
const STAT_NOW = INKS.amber;
const STAT_NOW_BAR = INKS.amberBar;
const STAT_NEXT = INKS.green;
const STAT_NEXT_BAR = INKS.greenBar;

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
    harborBackdrop(this);
    audio.setAmbient('day');
    const g = this.add.graphics();
    glassPanel(g, 8, 8, GAME_WIDTH - 16, 30, { radius: 12 });
    text(this, 18, 12, 'Harbor shop', { scale: 2, color: GLASS.navy });
    const cash = text(this, GAME_WIDTH - 24, 23, `${money(state.money)} to spend`, { color: GLASS.navy, origin: [1, 0.5], bold: true, shadow: false }).setDepth(1);
    glassPill(g, GAME_WIDTH - 32 - cash.width, 15, cash.width + 16, 16, { fill: GLASS.gold, shadow: false });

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
    glassPanel(g, 8, 194, GAME_WIDTH - 16, 42, { radius: 10 });
    text(this, 16, 196, 'Locations', { color: GLASS.navy, bold: true });
    const cards = [{ name: 'Beach Grill', dish: 'Grilled catch', open: true }, ...LOCKED_LOCATIONS.map((l) => ({ name: l.name, dish: l.dish, open: false }))];
    cards.forEach((c, i) => {
      const x = 14 + i * 152, y = 207;
      if (c.open) glassPanel(g, x, y, 146, 25, { tone: 'sky', radius: 7, shadow: false });
      else well(g, x, y, 146, 25, 7, 0.07);
      text(this, x + 7, y + 2.5, c.name, { color: c.open ? GLASS.navy : GLASS.navySoft, bold: c.open });
      text(this, x + 7, y + 13, c.dish, { color: c.open ? INKS.teal : 0x6f8aa0 });
      text(this, x + 139, y + 13, c.open ? 'Open now' : 'Coming soon', { color: c.open ? GLASS.green : INKS.amber, origin: [1, 0] });
      if (!c.open) {
        // Padlock
        const lx = x + 133, ly = y + 4;
        g.lineStyle(1, GLASS.navySoft, 0.8).strokeRoundedRect(lx + 1.5, ly - 2.5, 4, 5, 2);
        g.fillStyle(GLASS.navySoft, 0.85).fillRoundedRect(lx, ly, 7, 5.5, 1.2);
        g.fillStyle(0xffffff, 0.9).fillRect(lx + 3, ly + 2, 1, 2);
      } else {
        g.fillStyle(GLASS.green).fillCircle(x + 137, y + 7, 2.5);
      }
    });

    button(this, GAME_WIDTH - 158, 241, 150, 18, `Head out for day ${state.day}`, () => { state.resumeAt = 'morning'; SaveSystem.save(); goTo(this, 'Transition', { kind: 'morning', next: 'Fishing' }); });
    // Harbor extras: avatar, boat customization and the fish journal.
    const sec = { variant: 'secondary' as const };
    button(this, 102, 241, 70, 18, 'Your fisher', () => { SaveSystem.save(); goTo(this, 'AvatarCustomize', { returnTo: 'UpgradeShop' }); }, sec);
    button(this, 176, 241, 70, 18, 'Boat look', () => { SaveSystem.save(); goTo(this, 'BoatCustomize', { returnTo: 'UpgradeShop' }); }, sec);
    button(this, 250, 241, 68, 18, 'Journal', () => { SaveSystem.save(); goTo(this, 'FishJournal', { returnTo: 'UpgradeShop' }); }, sec);
    button(this, 8, 241, 90, 18, 'Title screen', () => { SaveSystem.save(); goTo(this, 'Title'); }, sec);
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
    glassPanel(g, x, y, w, h, { radius: 12 });
    text(this, x + 10, y + 5, title, { color: GLASS.navy, bold: true });
    // Level pips: filled teal capsules for owned levels, etched wells for the rest.
    for (let i = 0; i < max; i++) {
      const px = x + w - 68 + i * 12;
      if (i < level) {
        g.fillStyle(GLASS.teal).fillRoundedRect(px, y + 8, 10, 6, 3);
        g.fillStyle(0xffffff, 0.4).fillRoundedRect(px + 1, y + 8.5, 8, 2, 1);
      } else well(g, px, y + 8, 10, 6, 3, 0.12);
    }
    text(this, x + 10, y + 16, current, { color: GLASS.navySoft });

    // Side-by-side gear preview: what you have now -> what the next tier looks like.
    const pw = 96, ph = 40, py = y + 30;
    // Picture windows sit on a separate graphics layer above the boat art's frame-mask (depth 3).
    const fg = this.add.graphics().setDepth(3);
    const chip = (cx: number, label: string, color: number, right = false) => {
      const t = text(this, cx, py + 3, label, { color, depth: 4, shadow: false, bold: true, origin: [right ? 1 : 0, 0] });
      glassPill(fg, right ? cx - t.width - 4 : cx - 4, py + 2.5, t.width + 8, 11, { shadow: false, alpha: 0.9 });
    };
    if (next) {
      preview(g, x + 8, py, pw, ph, 'now');
      preview(g, x + w - 8 - pw, py, pw, ph, 'next');
      windowFrame(fg, x + 8, py, pw, ph);
      windowFrame(fg, x + w - 8 - pw, py, pw, ph);
      drawArrow(fg, x + w / 2, py + ph / 2, GLASS.teal);
      chip(x + 13, 'Now', STAT_NOW);
      chip(x + w - 13, 'Next', STAT_NEXT, true);
    } else {
      preview(g, x + (w - pw) / 2, py, pw, ph, 'now');
      windowFrame(fg, x + (w - pw) / 2, py, pw, ph);
      chip(x + (w - pw) / 2 + 5, 'Yours', STAT_NOW);
    }

    const curX = x + 92, nextX = x + 156, barW = 30;
    const rowsTop = rows.length > 2 ? y + 84 : y + 98;
    text(this, curX, rowsTop - 11, 'Now', { color: STAT_NOW, bold: true });
    text(this, nextX, rowsTop - 11, next ? 'Upgrade' : 'Maxed', { color: next ? STAT_NEXT : GLASS.navySoft, bold: true });
    rows.forEach((r, i) => {
      const ry = rowsTop + i * 8;
      text(this, x + 10, ry - 0.5, r.label, { color: GLASS.navySoft });
      const bar = (bx: number, v: number, color: number, barColor: number) => {
        meterBar(g, bx, ry + 1.5, barW, 5, v / r.max, barColor);
        text(this, bx + barW + 4, ry - 0.5, r.fmt(v), { color, bold: true });
      };
      bar(curX, r.cur, STAT_NOW, STAT_NOW_BAR);
      if (r.next !== null) bar(nextX, r.next, STAT_NEXT, STAT_NEXT_BAR);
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
      text(this, x + 10, y + h - 16, 'Fully upgraded.', { color: GLASS.green, bold: true });
    }
  }
}
