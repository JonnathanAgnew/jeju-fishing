// Fish Journal collection book. As an overlay (overlay: true) it is launched over a paused scene: close with this.scene.stop() then this.scene.resume(returnTo).
// A sea-worn logbook open on the basalt desk: species log on the left, totals, badges and rivals on the right.
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, PALETTE } from '../config/gameConfig';
import { FISH, FISH_TIERS, SPECIES, fishTexture, speciesOfTier, type FishTier, type SpeciesDef } from '../config/fishData';
import {
  EXTRA_BADGES, JOURNAL_BADGES, SPECIES_METALS, SPECIES_THRESHOLDS, badgeById, speciesId, type BadgeDef,
} from '../config/journalData';
import { RIVALS } from '../config/rivalData';
import { state } from '../state/GameState';
import { caughtOf, nextSpeciesGoal, totalCaught } from '../systems/JournalSystem';
import { badgeIconTexture, medalTexture } from '../ui/milestonePopup';
import { stickerTexture } from '../ui/stickers';
import { button, goTo, money, onKey, stonePanel, text } from '../ui/widgets';

export interface FishJournalData { returnTo?: string; overlay?: boolean; }

// Logbook paper and inks.
const PAPER = 0xdccca4;
const PAPER_SHADE = 0xc8b68c;
const PAPER_DEEP = 0xb5a27a; // embossed "not yet" shapes
const INK = 0x1d1b4a;
const INK_DIM = 0x6e6250;
const INK_RED = 0xa8402a;
const INK_SEA = 0x1f6f6a;
const LEATHER = 0x23304a;
const LEATHER_DARK = 0x111826;

const BOOK = { x: 12, y: 8, w: GAME_WIDTH - 24, h: 240 };
const LEFT = { x: 17, y: 12, w: 220, h: 232 };
const RIGHT = { x: 243, y: 12, w: 220, h: 232 };

function hash(n: number): number { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); }

export class FishJournalScene extends Phaser.Scene {
  private data0: FishJournalData = {} as FishJournalData;
  private captionTitle!: Phaser.GameObjects.BitmapText;
  private captionDetail!: Phaser.GameObjects.BitmapText;
  private captionCash!: Phaser.GameObjects.BitmapText;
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
      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, PALETTE.basaltDark, 0.82).setOrigin(0);
    } else {
      this.cameras.main.fadeIn(220, 23, 20, 28);
      const desk = this.add.graphics();
      stonePanel(desk, 0, 0, GAME_WIDTH, GAME_HEIGHT, PALETTE.basalt);
    }

    const g = this.add.graphics();
    this.drawBook(g);
    this.rightPage(g);
    this.leftPage();

    // Footer on the desk.
    text(this, 18, GAME_HEIGHT - 15, 'Esc to close   1-5 or arrows: tiers', { color: COLORS.dim });
    const close = button(this, GAME_WIDTH - 78, GAME_HEIGHT - 20, 66, 16, 'Close', () => this.close());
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

  private drawBook(g: Phaser.GameObjects.Graphics): void {
    const { x, y, w, h } = BOOK;
    // Drop shadow on the desk, then the leather cover.
    g.fillStyle(0x000000, 0.35).fillRect(x + 3, y + 4, w, h);
    g.fillStyle(LEATHER_DARK).fillRect(x, y, w, h);
    g.fillStyle(LEATHER).fillRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle(0x34466a).fillRect(x + 1, y + 1, w - 2, 1);
    // Brass corners.
    for (const [cx, cy] of [[x, y], [x + w - 6, y], [x, y + h - 6], [x + w - 6, y + h - 6]]) {
      g.fillStyle(0x8a6a2a).fillRect(cx, cy, 6, 6);
      g.fillStyle(0xd8b050).fillRect(cx + 1, cy + 1, 4, 4);
    }
    // Pages, with a page-stack edge below and shading toward the spine.
    for (const p of [LEFT, RIGHT]) {
      g.fillStyle(PAPER_SHADE).fillRect(p.x, p.y + 2, p.w, p.h);
      g.fillStyle(PAPER).fillRect(p.x, p.y, p.w, p.h - 1);
      // Foxing: a few deterministic age speckles.
      for (let i = 0; i < 70; i++) {
        const px = p.x + 2 + Math.floor(hash(i + p.x) * (p.w - 4));
        const py = p.y + 2 + Math.floor(hash(i * 3.3 + p.x * 0.7) * (p.h - 6));
        g.fillStyle(hash(i * 7.1) > 0.5 ? PAPER_SHADE : 0xe8dab4).fillRect(px, py, 1, 1);
      }
    }
    // Gutter.
    const sx = LEFT.x + LEFT.w;
    g.fillStyle(PAPER_SHADE).fillRect(sx - 4, LEFT.y, 4, LEFT.h - 1).fillRect(RIGHT.x, RIGHT.y, 4, RIGHT.h - 1);
    g.fillStyle(PAPER_DEEP).fillRect(sx - 1, LEFT.y, 1, LEFT.h - 1).fillRect(RIGHT.x, RIGHT.y, 1, RIGHT.h - 1);
    g.fillStyle(LEATHER_DARK).fillRect(sx, BOOK.y + 1, RIGHT.x - sx, BOOK.h - 2);
    // Tangerine ribbon bookmark hanging off the bottom.
    const rx = RIGHT.x + RIGHT.w - 22;
    g.fillStyle(PALETTE.tangerineDark).fillRect(rx, RIGHT.y, 5, RIGHT.h + 10);
    g.fillStyle(PALETTE.tangerine).fillRect(rx + 1, RIGHT.y, 3, RIGHT.h + 9);
    g.fillStyle(PALETTE.tangerineDark).fillRect(rx + 2, RIGHT.y + RIGHT.h + 8, 1, 2);
  }

  private ink(x: number, y: number, s: string, color = INK, o: { scale?: number; origin?: [number, number]; maxWidth?: number } = {}) {
    return text(this, x, y, s, { color, shadow: false, ...o });
  }

  private dotted(g: Phaser.GameObjects.Graphics, x0: number, x1: number, y: number): void {
    g.fillStyle(PAPER_DEEP);
    for (let x = x0; x < x1; x += 3) g.fillRect(x, y, 1, 1);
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
    this.L(this.ink(L.x + 6, L.y + 4, 'Fish journal', INK, { scale: 2 }));
    const found = SPECIES.filter((sp) => caughtOf(sp.id) > 0).length;
    this.L(this.ink(L.x + L.w - 8, L.y + 8, `${found}/${SPECIES.length} found`, INK_DIM, { origin: [1, 0] }));
    g.fillStyle(INK).fillRect(L.x + 6, L.y + 20, L.w - 14, 1);

    // Tier tabs: index cards along the top, the open one joins the page.
    const tabW = Math.floor((L.w - 14) / 5);
    FISH_TIERS.forEach((t, i) => {
      const tx = L.x + 6 + i * tabW, ty = L.y + 23;
      const open = t === this.tab;
      const all = speciesOfTier(t);
      const got = all.filter((sp) => caughtOf(sp.id) > 0).length;
      g.fillStyle(INK).fillRect(tx, ty, tabW - 2, 15);
      g.fillStyle(open ? PAPER : PAPER_SHADE).fillRect(tx + 1, ty + 1, tabW - 4, open ? 14 : 13);
      if (open) g.fillStyle(PALETTE.tangerine).fillRect(tx + 1, ty + 1, tabW - 4, 2);
      this.L(this.ink(tx + 4, ty + 5, `T${t}`, open ? INK : INK_DIM));
      // One pip per species in the tier: filled once you've caught it.
      all.forEach((sp, k) => {
        const px = tx + tabW - 8 - (all.length - 1 - k) * 4, py = ty + 7;
        g.fillStyle(INK).fillRect(px - 1, py - 1, 4, 4);
        g.fillStyle(caughtOf(sp.id) > 0 ? (got === all.length ? INK_SEA : PALETTE.tangerine) : PAPER).fillRect(px, py, 2, 2);
      });
      const hit = this.L(this.add.zone(tx + (tabW - 2) / 2, ty + 7, tabW - 2, 15).setInteractive({ useHandCursor: true }));
      hit.on('pointerdown', () => this.setTab(t));
    });
    const z = FISH[this.tab];
    this.L(this.ink(L.x + 6, L.y + 42, `${z.zone}, ${z.slots} cooler slot${z.slots > 1 ? 's' : ''} each`, INK_SEA));

    const top = L.y + 54;
    const list = speciesOfTier(this.tab);
    const rowH = Math.min(44, Math.floor((L.h - 58) / list.length));
    list.forEach((sp, i) => this.speciesRow(g, sp, L.x + 6, top + i * rowH, L.w - 14));
  }

  private speciesRow(g: Phaser.GameObjects.Graphics, f: SpeciesDef, x: number, y: number, w: number): void {
    const n = caughtOf(f.id);
    const known = n > 0;

    // Specimen plate: a recessed frame with the fish (or its silhouette) pinned inside.
    g.fillStyle(PAPER_DEEP).fillRect(x, y + 2, 46, 30);
    g.fillStyle(known ? 0x2a4a6a : 0xcfbd94).fillRect(x + 1, y + 3, 44, 28);
    if (known) {
      g.fillStyle(0x3a6488).fillRect(x + 1, y + 3, 44, 9);
      g.fillStyle(0x4f7ea0).fillRect(x + 1, y + 3, 44, 1);
    }
    const img = this.L(this.add.image(x + 23, y + 17, fishTexture(f.id)));
    const fr = img.frame;
    img.setScale(Math.min(1, 42 / fr.width, 26 / fr.height));
    if (!known) img.setTintFill(PAPER_DEEP);

    const tx = x + 52;
    this.L(this.ink(tx, y + 2, known ? f.name : '???', known ? INK : INK_DIM));
    this.L(this.ink(x + w, y + 2, known ? money(f.price) : '$ ?', known ? INK_RED : INK_DIM, { origin: [1, 0] }));
    this.L(this.ink(tx, y + 12, known ? f.trait : 'Not caught yet', INK_SEA));
    this.L(this.ink(x + w, y + 12, `x${n}`, known ? INK : INK_DIM, { origin: [1, 0] }));

    // Progress toward the next medal, then the three medal pips.
    const goal = nextSpeciesGoal(f.id);
    const barX = tx, barY = y + 25, barW = 70;
    const prevGoal = goal ? (goal.rank > 0 ? SPECIES_THRESHOLDS[goal.rank - 1] : 0) : 0;
    const frac = goal ? (n - prevGoal) / (goal.goal - prevGoal) : 1;
    g.fillStyle(INK).fillRect(barX, barY, barW, 5);
    g.fillStyle(PAPER_SHADE).fillRect(barX + 1, barY + 1, barW - 2, 3);
    const fill = Math.round((barW - 2) * Phaser.Math.Clamp(frac, 0, 1));
    if (fill > 0) {
      g.fillStyle(goal ? PALETTE.tangerine : PALETTE.canola).fillRect(barX + 1, barY + 1, fill, 3);
      g.fillStyle(0xffc070).fillRect(barX + 1, barY + 1, fill, 1);
    }
    this.L(this.ink(barX + barW + 4, barY - 1, goal ? `${n}/${goal.goal}` : 'Gold', goal ? INK_DIM : INK_RED));

    SPECIES_THRESHOLDS.forEach((_, r) => {
      const id = speciesId(f.id, r);
      const have = state.journal.badges.includes(id);
      const mx = x + w - 34 + r * 12 + 5;
      const m = this.L(this.add.image(mx, y + 27, medalTexture(this, have ? SPECIES_METALS[r] : 'locked')));
      this.inspectable(m, badgeById(id)!, have);
    });
    this.dotted(g, x, x + w, y + 36);
  }

  // ---------- right page: totals, badges, rivals ----------

  private rightPage(g: Phaser.GameObjects.Graphics): void {
    const R = RIGHT;
    const x0 = R.x + 10, inner = R.w - 34; // leave room for the bookmark ribbon
    this.ink(x0, R.y + 4, 'Logbook totals', INK);
    const stats: [string, string, number][] = [
      ['Caught', `${totalCaught()}`, INK],
      ['Top plate', money(state.journal.bestPlate), INK_RED],
      ['Perfect plates', `${state.journal.perfectPlates}`, INK_SEA],
    ];
    const bw = Math.floor((inner - 8) / 3);
    stats.forEach(([label, val, col], i) => {
      const bx = x0 + i * (bw + 4), by = R.y + 15;
      g.fillStyle(INK).fillRect(bx, by, bw, 31);
      g.fillStyle(PAPER).fillRect(bx + 1, by + 1, bw - 2, 29);
      g.fillStyle(PAPER_SHADE).fillRect(bx + 1, by + 1, bw - 2, 1);
      this.ink(bx + bw / 2, by + 4, val, col, { scale: 2, origin: [0.5, 0] });
      this.ink(bx + bw / 2, by + 19, label === 'Perfect plates' ? 'Perfect' : label, INK_DIM, { origin: [0.5, 0] });
    });

    // Badge shelf: a driftwood plank with the extra milestones.
    const earned = JOURNAL_BADGES.filter((b) => state.journal.badges.includes(b.id)).length;
    const sy = R.y + 52;
    this.ink(x0, sy, 'Badges', INK);
    this.ink(x0 + inner, sy, `${earned}/${JOURNAL_BADGES.length} earned`, INK_DIM, { origin: [1, 0] });
    const plankY = sy + 40;
    g.fillStyle(0x5a4030).fillRect(x0 - 2, plankY, inner + 4, 5);
    g.fillStyle(0x8a6648).fillRect(x0 - 2, plankY, inner + 4, 1);
    g.fillStyle(0x000000, 0.15).fillRect(x0, plankY + 5, inner, 2);
    const step = inner / EXTRA_BADGES.length;
    EXTRA_BADGES.forEach((b, i) => {
      const have = state.journal.badges.includes(b.id);
      const { key, scale } = have ? badgeIconTexture(this, b.icon, 26) : { key: medalTexture(this, 'locked'), scale: 2 };
      const img = this.add.image(Math.round(x0 + step * (i + 0.5)), plankY, key).setOrigin(0.5, 1).setScale(scale);
      this.inspectable(img, b, have);
    });
    // Caption: whatever badge is under the pointer.
    this.captionTitle = this.ink(x0, plankY + 9, '', INK);
    this.captionCash = this.ink(x0 + inner, plankY + 9, '', INK_SEA, { origin: [1, 0] });
    this.captionDetail = this.ink(x0, plankY + 19, '', INK_DIM, { maxWidth: inner });
    this.setCaption(null, false);

    // Rival milestones.
    const ry = R.y + 134;
    g.fillStyle(INK).fillRect(x0, ry - 4, inner, 1);
    this.ink(x0, ry, 'Rival milestones', INK);
    this.ink(x0 + inner, ry, `You ${state.rating.toFixed(1)}`, INK_RED, { origin: [1, 0] });
    RIVALS.forEach((rv, i) => {
      const y = ry + 12 + i * 21;
      const passed = state.rivalsPassed.includes(i);
      const s = this.add.image(x0 + 9, y + 9, stickerTexture(this, i)).setScale(2);
      if (!passed) s.setTintFill(PAPER_DEEP);
      const theirs = state.rivalRatings[i] ?? rv.rating;
      this.ink(x0 + 22, y + 2, rv.name, passed ? INK : INK_DIM, { maxWidth: inner - 22 });
      this.ink(x0 + 22, y + 11, passed ? 'Passed! Sticker earned' : `Rated ${theirs.toFixed(1)}. Beat it to earn`,
        passed ? INK_SEA : INK_DIM);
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
    this.captionCash.setText(`+${money(def.cash)}`).setTint(have ? INK_SEA : INK_DIM);
    this.captionDetail.setText(def.detail).setTint(have ? INK_SEA : INK_DIM);
  }
}
