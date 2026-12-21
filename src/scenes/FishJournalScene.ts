// Fish Journal collection book. As an overlay (overlay: true) it is launched over a paused scene: close with this.scene.stop() then this.scene.resume(returnTo).
// A frosted-glass logbook floating over deep water: species log on the left, totals, badges and rivals on the right.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import { FISH, FISH_TIERS, SPECIES, fishTexture, speciesOfTier, type FishTier, type SpeciesDef } from '../config/fishData';
import {
  EXTRA_BADGES, JOURNAL_BADGES, SPECIES_METALS, SPECIES_THRESHOLDS, badgeById, speciesId, type BadgeDef,
} from '../config/journalData';
import { RIVALS } from '../config/rivalData';
import { state } from '../state/GameState';
import { caughtOf, nextSpeciesGoal, totalCaught } from '../systems/JournalSystem';
import { badgeIconTexture, medalTexture } from '../ui/milestonePopup';
import { stickerTexture } from '../ui/stickers';
import { button, glassPanel, glassPill, goTo, money, onKey, text } from '../ui/widgets';

export interface FishJournalData { returnTo?: string; overlay?: boolean; }

// Glass-page inks: navy type on ice glass, deep teal for money and progress, a darker gold that
// still reads on light glass, and a frosted blue for things not found yet.
// v0.4: inks for the dark Liquid Glass journal.
const INK = GLASS.ink;
const INK_DIM = GLASS.inkSoft;
const INK_TEAL = 0x6fe0e8;
const INK_GOLD = GLASS.amber;
const FROST = 0x4f6f8a; // silhouettes, locked stickers
const FROST_LINE = 0x4f7fa0;

const LEFT = { x: 17, y: 12, w: 220, h: 232 };
const RIGHT = { x: 243, y: 12, w: 220, h: 232 };

function hash(n: number): number { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); }

export class FishJournalScene extends Phaser.Scene {
  private data0: FishJournalData = {} as FishJournalData;
  private captionTitle!: Phaser.GameObjects.Text;
  private captionDetail!: Phaser.GameObjects.Text;
  private captionCash!: Phaser.GameObjects.Text;
  private closing = false;
  private tab: FishTier = 1;
  private leftLayer: Phaser.GameObjects.GameObject[] = [];

  constructor() { super('FishJournal'); }
  init(data: FishJournalData): void { this.data0 = data ?? ({} as FishJournalData); this.closing = false; this.leftLayer = []; }

  create(): void {
    const overlay = !!this.data0.overlay;
    if (overlay) {
      // Swallow every click so nothing reaches the paused scene underneath.
      this.add.zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT).setInteractive();
      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, GLASS.navy, 0.62).setOrigin(0);
    } else {
      this.cameras.main.fadeIn(220, 23, 20, 28);
      this.drawSea(this.add.graphics());
    }

    const g = this.add.graphics();
    this.drawBook(g);
    this.rightPage(g);
    this.leftPage();

    // Footer on the desk.
    const foot = this.add.graphics();
    glassPill(foot, 12, GAME_HEIGHT - 20, 168, 15, { tone: 'navy', alpha: 0.8, shadow: false });
    text(this, 96, GAME_HEIGHT - 12.5, 'Esc to close · 1-5 or arrows: tiers', { color: 0xcfeeff, origin: [0.5, 0.5], scale: 0.9 });
    const close = button(this, GAME_WIDTH - 78, GAME_HEIGHT - 20, 66, 16, 'Close', () => this.close(), { variant: 'primary' });
    close.container.setDepth(5);
    onKey(this, (e) => {
      if (e.code === 'Escape' || e.code === 'KeyJ') { e.stopImmediatePropagation(); this.close(); return; }
      const digit = /^Digit([1-5])$/.exec(e.code);
      if (digit) this.setTab(Number(digit[1]) as FishTier);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.setTab((this.tab === 1 ? 5 : this.tab - 1) as FishTier);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.setTab((this.tab === 5 ? 1 : this.tab + 1) as FishTier);
    });
  }

  private close(): void {
    if (this.closing) return;
    this.closing = true;
    const back = this.data0.returnTo;
    if (this.data0.overlay) {
      // Resume the scene underneath if it is still paused; if it was shut down meanwhile, fall back
      // to the Harbor so the player never lands on a frozen screen.
      const mgr = this.scene;
      if (back && mgr.isPaused(back)) { mgr.resume(back); mgr.stop(); }
      else if (back && mgr.isActive(back)) mgr.stop();
      else mgr.start(back && back !== 'FishJournal' ? back : 'UpgradeShop');
    } else {
      goTo(this, back ?? 'UpgradeShop');
    }
  }

  // ---------- book ----------

  /** Standalone backdrop: deep water banded from ocean blue down to navy, with a few light shafts. */
  private drawSea(g: Phaser.GameObjects.Graphics): void {
    const bands = 9;
    for (let i = 0; i < bands; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.IntegerToColor(GLASS.deep), Phaser.Display.Color.IntegerToColor(GLASS.navy), bands - 1, i);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b)).fillRect(0, Math.floor((GAME_HEIGHT * i) / bands), GAME_WIDTH, Math.ceil(GAME_HEIGHT / bands) + 1);
    }
    for (let i = 0; i < 5; i++) {
      const x = 40 + i * 100 + hash(i) * 40;
      g.fillStyle(0xbfe6fb, 0.05).fillTriangle(x, 0, x + 26, 0, x - 30, GAME_HEIGHT);
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle(0xffffff, 0.12 + hash(i * 2.7) * 0.15).fillCircle(hash(i * 5.1) * GAME_WIDTH, hash(i * 1.9) * GAME_HEIGHT, 0.5 + hash(i * 3.3));
    }
  }

  private drawBook(g: Phaser.GameObjects.Graphics): void {
    // Two dark Liquid Glass pages side by side (v0.4), with a denser tint under the glass so text stays
    // crisp over whatever is behind (the deep sea, or the paused scene in overlay mode).
    for (const p of [LEFT, RIGHT]) {
      g.fillStyle(0x06101e, this.data0.overlay ? 0.55 : 0.3).fillRoundedRect(p.x - 3, p.y - 3, p.w + 6, p.h + 6, 10);
      glassPanel(g, p.x - 3, p.y - 3, p.w + 6, p.h + 6, { tone: 'night', radius: 10 });
    }
  }

  private ink(x: number, y: number, s: string, color: number = INK, o: { scale?: number; origin?: [number, number]; maxWidth?: number; bold?: boolean } = {}) {
    return text(this, x, y, s, { color, shadow: false, ...o });
  }

  // ---------- left page: species log, one depth tier per tab ----------

  private setTab(t: FishTier): void {
    if (t === this.tab || this.closing) return;
    this.tab = t;
    this.leftPage();
  }

  /** Track objects on the left page so a tab switch can rebuild just that page. */
  private L<T extends Phaser.GameObjects.GameObject>(o: T): T { this.leftLayer.push(o); return o; }

  private leftPage(): void {
    this.leftLayer.forEach((o) => o.destroy());
    this.leftLayer = [];
    const L = LEFT;
    const g = this.L(this.add.graphics());
    this.L(this.ink(L.x + 6, L.y + 3, 'Fish journal', INK, { scale: 1.7 }));
    const found = SPECIES.filter((sp) => caughtOf(sp.id) > 0).length;
    this.L(this.ink(L.x + L.w - 6, L.y + 7, `${found}/${SPECIES.length} found`, INK_TEAL, { origin: [1, 0], bold: true }));

    // Tier tabs: index cards along the top, the open one joins the page.
    // Tier tabs: glass pills; the open one is solid ocean teal.
    const tabW = Math.floor((L.w - 10) / 5);
    FISH_TIERS.forEach((t, i) => {
      const tx = L.x + 6 + i * tabW, ty = L.y + 22;
      const open = t === this.tab;
      const all = speciesOfTier(t);
      const got = all.filter((sp) => caughtOf(sp.id) > 0).length;
      const th = 18, cx = tx + (tabW - 3) / 2;
      if (open) {
        g.fillStyle(GLASS.shadow, 0.2).fillRoundedRect(tx, ty + 1, tabW - 3, th, 8);
        g.fillStyle(GLASS.teal, 1).fillRoundedRect(tx, ty, tabW - 3, th, 8);
        g.fillStyle(0xffffff, 0.22).fillRoundedRect(tx + 0.5, ty + 0.5, tabW - 4, 8, { tl: 8, tr: 8, bl: 0, br: 0 });
      } else {
        glassPanel(g, tx, ty, tabW - 3, th, { tone: 'slate', radius: 8, shadow: false });
      }
      this.L(this.ink(cx, ty + 6.5, `Tier ${t}`, open ? GLASS.white : INK, { origin: [0.5, 0.5], bold: true, scale: 0.85 }));
      // One pip per species in the tier, under the label: filled once you've caught it.
      all.forEach((sp, k) => {
        const px = cx + (k - (all.length - 1) / 2) * 4.5, py = ty + 13.5;
        const have = caughtOf(sp.id) > 0;
        const full = got === all.length;
        g.fillStyle(have ? (open ? GLASS.white : full ? INK_TEAL : GLASS.gold) : open ? 0x0b6f80 : FROST, 1).fillCircle(px, py, 1.6);
      });
      const hit = this.L(this.add.zone(tx + (tabW - 2) / 2, ty + 9, tabW - 2, 18).setInteractive({ useHandCursor: true }));
      hit.on('pointerdown', () => this.setTab(t));
    });
    const z = FISH[this.tab];
    this.L(this.ink(L.x + 7, L.y + 42, `${z.zone}, ${z.slots} cooler slot${z.slots > 1 ? 's' : ''} each`, INK_DIM, { scale: 0.9 }));

    const top = L.y + 54;
    const list = speciesOfTier(this.tab);
    const rowH = Math.min(44, Math.floor((L.h - 56) / list.length));
    list.forEach((sp, i) => this.speciesRow(g, sp, L.x + 3, top + i * rowH, L.w - 6, rowH - 3));
  }

  private speciesRow(g: Phaser.GameObjects.Graphics, f: SpeciesDef, x: number, y: number, w: number, h: number): void {
    const n = caughtOf(f.id);
    const known = n > 0;

    // Row card in slate glass; the specimen sits in a porthole well (deep water once you've caught it).
    glassPanel(g, x, y, w, h, { tone: 'slate', radius: 6, shadow: false, alpha: known ? 1 : 0.7 });
    const wy = y + (h - 30) / 2;
    glassPanel(g, x + 3, wy, 44, 30, { tone: known ? 'deep' : 'night', radius: 5, shadow: false });
    const img = this.L(this.add.image(x + 25, wy + 15, fishTexture(f.id)));
    const fr = img.frame;
    img.setScale(Math.min(1, 40 / fr.width, 26 / fr.height));
    if (!known) img.setTintFill(FROST);

    const tx = x + 52, rx = x + w - 5;
    const ty = y + Math.max(1, (h - 38) / 2);
    this.L(this.ink(tx, ty + 1, known ? f.name : '???', known ? INK : INK_DIM, { bold: true }));
    this.L(this.ink(rx, ty + 1, known ? money(f.price) : '$ ?', known ? INK_TEAL : INK_DIM, { origin: [1, 0], bold: true }));
    this.L(this.ink(tx, ty + 11.5, known ? f.trait : 'Not caught yet', INK_DIM, { scale: 0.9 }));
    this.L(this.ink(rx, ty + 11.5, `×${n}`, known ? INK : INK_DIM, { origin: [1, 0], scale: 0.9 }));

    // Progress toward the next medal, then the three medal pips.
    const goal = nextSpeciesGoal(f.id);
    const barX = tx, barY = ty + 25, barW = 66;
    const prevGoal = goal ? (goal.rank > 0 ? SPECIES_THRESHOLDS[goal.rank - 1] : 0) : 0;
    const frac = goal ? (n - prevGoal) / (goal.goal - prevGoal) : 1;
    g.fillStyle(0x000000, 0.35).fillRoundedRect(barX, barY, barW, 5, 2.5);
    const fill = Math.round(barW * Phaser.Math.Clamp(frac, 0, 1));
    if (fill > 0) {
      g.fillStyle(goal ? GLASS.teal : GLASS.gold, 1).fillRoundedRect(barX, barY, Math.max(5, fill), 5, 2.5);
      g.fillStyle(0xffffff, 0.45).fillRect(barX + 2, barY + 1, Math.max(1, fill - 4), 1);
    }
    this.L(this.ink(barX + barW + 4, barY - 2.5, goal ? `${n}/${goal.goal}` : 'Gold', goal ? INK_DIM : INK_GOLD, { scale: 0.85, bold: !goal }));

    SPECIES_THRESHOLDS.forEach((_, r) => {
      const id = speciesId(f.id, r);
      const have = state.journal.badges.includes(id);
      const mx = rx - 31 + r * 12 + 5;
      const m = this.L(this.add.image(mx, barY + 2, medalTexture(this, have ? SPECIES_METALS[r] : 'locked')));
      this.inspectable(m, badgeById(id)!, have);
    });
  }

  // ---------- right page: totals, badges, rivals ----------

  private rightPage(g: Phaser.GameObjects.Graphics): void {
    const R = RIGHT;
    const x0 = R.x + 6, inner = R.w - 12;
    this.ink(x0, R.y + 3, 'Logbook totals', INK, { bold: true, scale: 1.1 });
    const stats: [string, string, number][] = [
      ['Caught', `${totalCaught()}`, INK],
      ['Top plate', money(state.journal.bestPlate), INK_TEAL],
      ['Perfect plates', `${state.journal.perfectPlates}`, INK],
    ];
    const bw = Math.floor((inner - 8) / 3);
    stats.forEach(([label, val, col], i) => {
      const bx = x0 + i * (bw + 4), by = R.y + 16;
      glassPanel(g, bx, by, bw, 31, { tone: 'slate', radius: 6, shadow: false });
      this.ink(bx + bw / 2, by + 3, val, col, { scale: 1.8, origin: [0.5, 0] });
      this.ink(bx + bw / 2, by + 20, label === 'Perfect plates' ? 'Perfect' : label, INK_DIM, { origin: [0.5, 0], scale: 0.85 });
    });

    // Badge shelf: a driftwood plank with the extra milestones.
    const earned = JOURNAL_BADGES.filter((b) => state.journal.badges.includes(b.id)).length;
    const sy = R.y + 52;
    this.ink(x0, sy, 'Badges', INK, { bold: true, scale: 1.1 });
    this.ink(x0 + inner, sy + 1, `${earned}/${JOURNAL_BADGES.length} earned`, INK_TEAL, { origin: [1, 0], bold: true });
    // Shelf: a frosted glass ledge the badges stand on.
    const plankY = sy + 40;
    g.fillStyle(0xffffff, 0.05).fillRoundedRect(x0, sy + 13, inner, 30, 6);
    glassPill(g, x0 - 1, plankY - 1, inner + 2, 6, { tone: 'deep', shadow: true });
    const step = inner / EXTRA_BADGES.length;
    EXTRA_BADGES.forEach((b, i) => {
      const have = state.journal.badges.includes(b.id);
      const { key, scale } = have ? badgeIconTexture(this, b.icon, 26) : { key: medalTexture(this, 'locked'), scale: 2 };
      const img = this.add.image(Math.round(x0 + step * (i + 0.5)), plankY, key).setOrigin(0.5, 1).setScale(scale);
      this.inspectable(img, b, have);
    });
    // Caption: whatever badge is under the pointer.
    this.captionTitle = this.ink(x0, plankY + 9, '', INK, { bold: true });
    this.captionCash = this.ink(x0 + inner, plankY + 9, '', INK_TEAL, { origin: [1, 0], bold: true });
    this.captionDetail = this.ink(x0, plankY + 19, '', INK_DIM, { maxWidth: inner, scale: 0.9 });
    this.setCaption(null, false);

    // Rival milestones.
    const ry = R.y + 134;
    g.fillStyle(FROST_LINE, 0.7).fillRect(x0, ry - 4, inner, 0.5);
    this.ink(x0, ry, 'Rival milestones', INK, { bold: true, scale: 1.1 });
    glassPill(g, x0 + inner - 52, ry - 1, 52, 12, { tone: 'deep', shadow: false });
    this.ink(x0 + inner - 26, ry + 5, `You ${state.rating.toFixed(1)}★`, GLASS.white, { origin: [0.5, 0.5], bold: true, scale: 0.9 });
    RIVALS.forEach((rv, i) => {
      const y = ry + 14 + i * 21;
      const passed = state.rivalsPassed.includes(i);
      if (passed) g.fillStyle(GLASS.teal, 0.14).fillRoundedRect(x0 - 1, y - 1, inner + 2, 20, 6);
      const s = this.add.image(x0 + 10, y + 9, stickerTexture(this, i)).setScale(2);
      if (!passed) s.setTintFill(FROST);
      const theirs = state.rivalRatings[i] ?? rv.rating;
      this.ink(x0 + 23, y + 0.5, rv.name, passed ? INK : INK_DIM, { maxWidth: inner - 24, bold: passed });
      this.ink(x0 + 23, y + 10, passed ? 'Passed. Sticker earned' : `Rated ${theirs.toFixed(1)}. Beat it to earn its sticker`,
        passed ? INK_TEAL : INK_DIM, { scale: 0.85 });
    });
  }

  // ---------- hover captions ----------

  private inspectable(obj: Phaser.GameObjects.Image, def: BadgeDef, have: boolean): void {
    obj.setInteractive({ useHandCursor: false });
    obj.on('pointerover', () => this.setCaption(def, have));
    obj.on('pointerdown', () => this.setCaption(def, have));
    obj.on('pointerout', () => this.setCaption(null, false));
  }

  private setCaption(def: BadgeDef | null, have: boolean): void {
    if (!this.captionTitle) return;
    if (!def) {
      this.captionTitle.setText('Point at a medal to read it').setTint(INK_DIM);
      this.captionDetail.setText('');
      this.captionCash.setText('');
      return;
    }
    this.captionTitle.setText(def.title).setTint(have ? INK : INK_DIM);
    this.captionCash.setText(`+${money(def.cash)}`).setTint(have ? INK_TEAL : INK_DIM);
    this.captionDetail.setText(def.detail).setTint(have ? INK_TEAL : INK_DIM);
  }
}
