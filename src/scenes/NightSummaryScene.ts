// Night wrap-up: earnings, reviews, star rating, and the rival leaderboard.
import Phaser from 'phaser';
import { PERFECT_ACCURACY } from '../config/cookingData';
import { GAME_HEIGHT, GAME_WIDTH, GLASS } from '../config/gameConfig';
import { audio } from '../systems/AudioManager';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { checkRivalMilestones } from '../systems/JournalSystem';
import { showAwards } from '../ui/milestonePopup';
import { stickerTexture } from '../ui/stickers';
import { leaderboard, scoreNight, writeReviews } from '../systems/RatingSystem';
import { button, glassPanel, glassPill, goTo, money, stars, text } from '../ui/widgets';


// Sea-glass teal ink: readable on the dark Liquid Glass cards.
const INK_TEAL = 0x6fe0e8; // v0.4: bright sea-glass teal on dark glass

/** Shorten a label by its last word, ending in an ellipsis. False when only one word is left. */
function trimWord(t: Phaser.GameObjects.Text): boolean {
  const words = t.text.replace(/…"?$/, '').trim().split(/\s+/);
  if (words.length < 2) return false;
  t.setText(`${words.slice(0, -1).join(' ').replace(/[.,!?]+$/, '')}…${t.text.startsWith('"') ? '"' : ''}`);
  return true;
}

export class NightSummaryScene extends Phaser.Scene {
  constructor() { super('NightSummary'); }

  create(): void {
    this.cameras.main.fadeIn(300, 23, 20, 28);
    this.add.image(0, 0, 'night').setOrigin(0).setAlpha(0.55);
    audio.setAmbient('night');
    audio.stopLoops();

    const night = state.day;
    const prev = state.rating;
    const res = scoreNight(state.served, prev);
    const reviews = writeReviews(state.served, res.avgSatisfaction);
    // Bank the night and roll over to tomorrow, then save so Continue resumes at the next morning.
    state.money += res.earnings;
    state.totalEarned += res.earnings;
    state.rating = res.newRating;
    state.lastNight = { earnings: res.earnings, stars: res.stars, prevRating: prev };
    // Rival milestones: check against tonight's rivals before they drift for tomorrow.
    const rivalAwards = checkRivalMilestones();
    state.advanceDay();
    SaveSystem.save();

    const g = this.add.graphics();
    // Night wash over the beach so the dark glass cards float on it.
    g.fillStyle(0x050c18, 0.45).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    glassPanel(g, 8, 8, 196, 254, { tone: 'night', radius: 10, alpha: 1.22 });
    glassPanel(g, 210, 8, 262, 58, { tone: 'night', radius: 10, alpha: 1.22 });
    glassPanel(g, 210, 70, 262, 84, { tone: 'night', radius: 10, alpha: 1.22 });
    glassPanel(g, 210, 158, 262, 104, { tone: 'night', radius: 10, alpha: 1.22 });

    // ---------- v0.5 itemized night receipt (left card) ----------
    text(this, 18, 14, `Night ${night} receipt`, { color: GLASS.ink, scale: 1.5, bold: true });
    this.drawReceipt(g, res.earnings);

    // ---------- tonight's stars + rating (right top) ----------
    const perfect = state.served.filter((p) => p.accuracy >= PERFECT_ACCURACY).length;
    const bestStreak = state.served.reduce((m, p) => Math.max(m, p.streak ?? 0), 0);
    text(this, 220, 14, 'Tonight', { color: GLASS.inkSoft });
    stars(this, 220, 24, res.stars, { scale: 1.4, color: GLASS.ink });
    text(this, 336, 14, 'Overall rating', { color: GLASS.inkSoft });
    stars(this, 336, 24, res.newRating, { scale: 1.4, color: GLASS.ink });
    const delta = res.newRating - prev;
    const deltaMsg = Math.abs(delta) < 0.05 ? `Holding at ${prev.toFixed(1)}` : `${delta > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(delta).toFixed(1)} from ${prev.toFixed(1)}`;
    text(this, 336, 40, deltaMsg, { color: Math.abs(delta) < 0.05 ? GLASS.inkSoft : delta > 0 ? GLASS.mint : GLASS.rose, bold: true });
    const facts = [
      `${state.served.length} served`, `${perfect} perfect`,
      ...(bestStreak >= 2 ? [`best streak ${bestStreak}`] : []),
      `${Math.round(res.avgSatisfaction * 100)}% happy`,
    ];
    text(this, 220, 40, facts.slice(0, 2).join(' · '), { color: GLASS.ink });
    text(this, 220, 51, facts.slice(2).join(' · '), { color: GLASS.ink });
    if (state.unserved) text(this, 336, 51, `${state.unserved} sent home hungry`, { color: GLASS.rose, bold: true });

    // ---------- reviews ----------
    text(this, 220, 75, 'What guests are saying', { color: GLASS.ink, bold: true, scale: 1.1 });
    let y = 86;
    const bottom = state.rivalsPassed.length ? 138 : 152;
    reviews.forEach((r) => {
      if (y > bottom - 23) return;
      const body = text(this, 224, y + 12.5, `"${r.text}"`, { color: GLASS.ink, maxWidth: 238 });
      while (body.height + 14 > bottom - y && trimWord(body)); // drop words until it fits its card
      const h = Math.min(body.height + 14, bottom - y);
      glassPanel(g, 216, y, 250, h, { tone: 'slate', radius: 6, shadow: false });
      stars(this, 224, y + 3, r.stars, { number: false });
      text(this, 278, y + 3, r.author, { color: GLASS.inkSoft, bold: true });
      body.setDepth(1);
      y += h + 2;
    });
    // Cooler stickers earned by passing rivals: a little shelf at the foot of the reviews card.
    if (state.rivalsPassed.length) {
      glassPill(g, 216, 139.5, 250, 12.5, { tone: 'slate', shadow: false });
      text(this, 224, 145.5, 'Cooler stickers', { color: GLASS.inkSoft, origin: [0, 0.5] });
      state.rivalsPassed.forEach((r, i) => this.add.image(306 + i * 13, 145.5, stickerTexture(this, r)).setDepth(1));
    }

    // ---------- leaderboard ----------
    text(this, 220, 163, 'Jeju grill rankings', { color: GLASS.ink, bold: true, scale: 1.1 });
    leaderboard(state).forEach((row, i) => {
      const ry = 179 + i * 14;
      if (row.you) {
        g.fillStyle(GLASS.teal, 0.28).fillRoundedRect(215, ry - 2.5, 252, 13, 6.5);
        g.lineStyle(0.5, GLASS.teal, 0.9).strokeRoundedRect(215, ry - 2.5, 252, 13, 6.5);
      } else if (i > 0) {
        g.fillStyle(0x6fa3c8, 0.25).fillRect(222, ry - 2.5, 238, 0.5);
      }
      text(this, 226, ry, `${i + 1}`, { color: row.you ? INK_TEAL : GLASS.inkSoft, origin: [0.5, 0], bold: true });
      text(this, 238, ry, row.name, { color: row.you ? INK_TEAL : GLASS.ink, bold: row.you });
      stars(this, 396, ry, row.rating, { color: GLASS.ink });
    });
    showAwards(this, rivalAwards);

    button(this, 14, 243, 184, 15, 'Visit the shop', () => goTo(this, 'UpgradeShop'), { variant: 'primary' });
  }

  /**
   * v0.5 Itemized Night Receipt: every dollar tonight, line by line. Fish sold at list price, the
   * accuracy adjustment for missed order details, cooking tips and streaks, the Fresh-Packed tip and
   * any bounties, then the Night Total and the jar. Long hauls fold the extra lines into "+N more".
   */
  private drawReceipt(g: Phaser.GameObjects.Graphics, plates: number): void {
    const L = state.ledger;
    type Row = { kind: 'head'; label: string } | { kind: 'line'; label: string; amount: number; color?: number; note?: string; plain?: boolean };
    const head = (label: string): Row => ({ kind: 'head', label });
    const line = (label: string, amount: number, color?: number, note?: string, plain = false): Row => ({ kind: 'line', label, amount, color, note, plain });
    const bounties = L.milestoneBounties.reduce((a, b) => a + b.cash, 0);
    const total = plates + bounties;

    // Budget: when a big night won't fit, fold lines in this order: per-species perfect tips into one
    // line, then bounties down to two lines, then fish sold down to two ("+N more").
    const MAX_ROWS = 16;
    let perfectCap = L.perfectTips.length, bountyCap = L.milestoneBounties.length, fishCap = L.fishSold.length;
    const count = () => {
      const tips = (L.cravingBonus ? 1 : 0) + perfectCap + (L.flipTips.count ? 1 : 0) + (L.reefGarnish.count ? 1 : 0) + (L.juiceTips.count ? 1 : 0) + (L.smoothieTips.count ? 1 : 0) + (L.fogTips.count ? 1 : 0);
      return 1 + Math.max(1, fishCap) + (L.accuracyAdjust ? 1 : 0) + (tips ? 1 + tips : 0) + (L.tightPackBonus ? 2 : 0)
        + (bountyCap ? 1 + bountyCap : 0);
    };
    while (count() > MAX_ROWS) {
      if (perfectCap > 1) perfectCap = 1;
      else if (bountyCap > 2) bountyCap--;
      else if (fishCap > 2) fishCap--;
      else break;
    }
    const tipRows = (L.cravingBonus ? 1 : 0) + perfectCap + (L.flipTips.count ? 1 : 0) + (L.reefGarnish.count ? 1 : 0) + (L.juiceTips.count ? 1 : 0) + (L.smoothieTips.count ? 1 : 0) + (L.fogTips.count ? 1 : 0);
    const fold = <T,>(items: T[], cap: number) => (items.length > cap ? { shown: items.slice(0, cap - 1), rest: items.slice(cap - 1) } : { shown: items, rest: [] as T[] });

    const rows: Row[] = [];
    rows.push(head(L.fishSold.some((f) => f.name.endsWith("Po'Boy")) ? "Po'Boys sold" : 'Fish sold'));
    if (!L.fishSold.length) rows.push(line('Nothing served tonight', 0, GLASS.inkSoft, '$0'));
    const fish = fold([...L.fishSold].sort((a, b) => b.baseEarned - a.baseEarned), fishCap);
    for (const f of fish.shown) rows.push(line(`${f.count}× ${f.name}`, f.baseEarned, undefined, undefined, true));
    if (fish.rest.length) rows.push(line(`+${fish.rest.length} more species`, fish.rest.reduce((a, f) => a + f.baseEarned, 0), undefined, undefined, true));
    if (L.accuracyAdjust) rows.push(line(`Missed order details (${L.missedPlates} plate${L.missedPlates === 1 ? '' : 's'})`, L.accuracyAdjust, GLASS.rose));
    if (tipRows) {
      rows.push(head('Cooking tips & streaks'));
      if (L.cravingBonus) rows.push(line('Taste of the Day 2×', L.cravingBonus, GLASS.amber));
      if (perfectCap < L.perfectTips.length) {
        const n = L.perfectTips.reduce((a, t) => a + t.count, 0), tip = L.perfectTips.reduce((a, t) => a + t.tipEarned, 0);
        rows.push(line(`Perfect plates, ${L.perfectTips.length} kinds (×${n})`, tip, GLASS.mint, tip ? undefined : 'full price'));
      } else for (const t of L.perfectTips) rows.push(line(`Perfect ${t.name} (×${t.count})`, t.tipEarned, GLASS.mint, t.tipEarned ? undefined : 'full price'));
      if (L.flipTips.count) rows.push(line(`Crispy flips (×${L.flipTips.count})`, L.flipTips.tipEarned, GLASS.mint));
      if (L.reefGarnish.count) rows.push(line(`Luxury Reef Garnish (×${L.reefGarnish.count})`, L.reefGarnish.tipEarned, 0xff9ab0));
      if (L.juiceTips.count) rows.push(line(`Fresh Juice Tips (×${L.juiceTips.count})`, L.juiceTips.tipEarned, 0xffa83c));
      if (L.smoothieTips.count) rows.push(line(`Smoothie Tips (×${L.smoothieTips.count})`, L.smoothieTips.tipEarned, 0xff8ab8));
      if (L.fogTips.count) rows.push(line(`Sea fog catches (×${L.fogTips.count})`, L.fogTips.tipEarned, 0xd6e2e8));
    }
    if (L.tightPackBonus) { rows.push(head('Tight-Pack freshness')); rows.push(line('Fresh-Packed tips (+10%)', L.tightPackBonus, INK_TEAL)); }
    if (L.milestoneBounties.length) {
      rows.push(head('Bounties & milestones'));
      const b = fold(L.milestoneBounties, bountyCap);
      for (const m of b.shown) rows.push(line(m.title, m.cash, GLASS.amber));
      if (b.rest.length) rows.push(line(`+${b.rest.length} more bounties`, b.rest.reduce((a, m) => a + m.cash, 0), GLASS.amber));
    }

    const x0 = 18, x1 = 194;
    const top = 32, bottomY = 206;
    const rowH = Math.min(10.5, (bottomY - top) / Math.max(1, rows.length + rows.filter((r) => r.kind === 'head').length * 0.25));
    g.fillStyle(0xffffff, 0.05).fillRoundedRect(13, top - 3, 186, bottomY - top + 4, 6);
    let y = top;
    const signed = (n: number) => `${n < 0 ? '−' : '+'}${money(Math.abs(n))}`;
    rows.forEach((r, i) => {
      if (r.kind === 'head') {
        if (i > 0) y += rowH * 0.25;
        text(this, x0, y, r.label.toUpperCase(), { color: GLASS.inkSoft, bold: true, scale: 0.8 });
        y += rowH;
        return;
      }
      const amt = r.note ?? (r.plain ? money(r.amount) : signed(r.amount));
      const label = text(this, x0 + 4, y, r.label, { color: r.color === GLASS.rose ? GLASS.rose : GLASS.ink });
      const val = text(this, x1, y, amt, { color: r.note ? GLASS.inkSoft : r.color ?? GLASS.ink, origin: [1, 0], bold: true });
      while (label.width > x1 - x0 - val.width - 10 && trimWord(label));
      // Leader dots between label and price, like a real till receipt.
      const from = x0 + 4 + label.width + 3, to = x1 - val.width - 3;
      for (let dx = from; dx < to; dx += 3) g.fillStyle(0x9fc3dc, 0.35).fillRect(Math.round(dx), Math.round(y + 6), 1, 0.5);
      y += rowH;
    });

    // Divider, Night Total and Jar Balance.
    const ty = 212;
    for (let dx = 16; dx < 196; dx += 4) g.fillStyle(0xbfe0f2, 0.55).fillRect(dx, ty - 2, 2, 0.5);
    text(this, x0, ty + 2, 'Night total', { color: GLASS.ink, bold: true, scale: 1.2 });
    const tot = text(this, x1, ty, '+$0', { color: INK_TEAL, origin: [1, 0], bold: true, scale: 1.6, shadow: false });
    this.tweens.addCounter({ from: 0, to: total, duration: 900, ease: 'Cubic.easeOut', onUpdate: (tw) => tot.setText(`+${money(tw.getValue() ?? 0)}`) });
    text(this, x0, ty + 17, 'Jar balance', { color: GLASS.inkSoft });
    text(this, x1, ty + 17, money(state.money), { color: GLASS.amber, origin: [1, 0], bold: true });
  }
}
