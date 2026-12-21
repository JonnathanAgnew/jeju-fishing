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
    glassPanel(g, 210, 8, 262, 140, { tone: 'night', radius: 10, alpha: 1.22 });
    glassPanel(g, 210, 152, 262, 110, { tone: 'night', radius: 10, alpha: 1.22 });

    // Earnings column: the night's take is the headline.
    text(this, 18, 15, `Night ${night} wrap-up`, { color: GLASS.ink, scale: 1.5, bold: true });
    text(this, 18, 33, 'Earned tonight', { color: GLASS.inkSoft });
    const earn = text(this, 17, 42, money(0), { color: INK_TEAL, scale: 3.2, shadow: false });
    this.tweens.addCounter({ from: 0, to: res.earnings, duration: 900, ease: 'Cubic.easeOut', onUpdate: (tw) => earn.setText(money(tw.getValue() ?? 0)) });
    const perfect = state.served.filter((p) => p.accuracy >= PERFECT_ACCURACY).length;
    const bestStreak = state.served.reduce((m, p) => Math.max(m, p.streak ?? 0), 0);
    const cravings = state.served.filter((p) => p.craving).length;
    const rows: [string, string, number?][] = [
      ['Guests served', `${state.served.length}`],
      ['Perfect plates', `${perfect}`],
      ...(bestStreak >= 2 ? [['Best streak', `${bestStreak} in a row`] as [string, string]] : []),
      ...(state.served.some((p) => p.craving) || cravings ? [['Taste of the Day plates', `${cravings}`] as [string, string]] : []),
      ...(state.unserved ? [['Sent home hungry', `${state.unserved}`, GLASS.rose] as [string, string, number]] : []),
      ['Satisfaction', `${Math.round(res.avgSatisfaction * 100)}%`],
    ];
    const rowH = 11;
    g.fillStyle(0xffffff, 0.05).fillRoundedRect(14, 72, 184, rows.length * rowH + 6, 6);
    rows.forEach(([label, val, col], i) => {
      const y = 75 + i * rowH;
      if (i > 0) g.fillStyle(0x6fa3c8, 0.25).fillRect(20, y - 1, 172, 0.5);
      text(this, 20, y, label, { color: GLASS.inkSoft });
      text(this, 192, y, val, { color: col ?? GLASS.ink, origin: [1, 0], bold: true });
    });
    const sy = 80 + rows.length * rowH + 4;
    text(this, 18, sy, 'Tonight', { color: GLASS.inkSoft });
    stars(this, 18, sy + 10, res.stars, { scale: 2, color: GLASS.ink });
    text(this, 18, sy + 32, 'Overall rating', { color: GLASS.inkSoft });
    const delta = res.newRating - prev;
    stars(this, 18, sy + 42, res.newRating, { scale: 2, color: GLASS.ink });
    const deltaMsg = Math.abs(delta) < 0.05 ? `Holding at ${prev.toFixed(1)}` : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta).toFixed(1)} from ${prev.toFixed(1)}`;
    text(this, 18, sy + 62, deltaMsg, { color: Math.abs(delta) < 0.05 ? GLASS.navySoft : delta > 0 ? GLASS.mint : GLASS.rose, bold: true });
    // Money jar as a small pill beside the shop button.
    glassPill(g, 14, 240, 84, 16, { tone: 'slate', shadow: false });
    text(this, 56, 248, `Jar ${money(state.money)}`, { color: GLASS.ink, origin: [0.5, 0.5], bold: true });

    // Reviews: each one is its own small glass card.
    text(this, 220, 14, 'What guests are saying', { color: GLASS.ink, bold: true, scale: 1.1 });
    let y = 29;
    const bottom = state.rivalsPassed.length ? 128 : 142;
    reviews.forEach((r) => {
      if (y > bottom - 24) return;
      const body = text(this, 224, y + 15, `"${r.text}"`, { color: GLASS.ink, maxWidth: 238 });
      const h = Math.min(body.height + 19, bottom - y);
      glassPanel(g, 216, y, 250, h, { tone: 'slate', radius: 6, shadow: false });
      stars(this, 224, y + 4, r.stars, { number: false });
      text(this, 278, y + 4, r.author, { color: GLASS.inkSoft, bold: true });
      body.setDepth(1);
      y += h + 5;
    });

    // Cooler stickers earned by passing rivals: a little shelf at the foot of the reviews card.
    if (state.rivalsPassed.length) {
      glassPill(g, 216, 130, 250, 14, { tone: 'slate', shadow: false });
      text(this, 224, 137, 'Cooler stickers', { color: GLASS.inkSoft, origin: [0, 0.5] });
      state.rivalsPassed.forEach((r, i) => this.add.image(306 + i * 13, 137, stickerTexture(this, r)).setDepth(1));
    }

    // Leaderboard
    text(this, 220, 158, 'Jeju grill rankings', { color: GLASS.ink, bold: true, scale: 1.1 });
    leaderboard(state).forEach((row, i) => {
      const ry = 174 + i * 17;
      if (row.you) {
        g.fillStyle(GLASS.teal, 0.28).fillRoundedRect(215, ry - 3, 252, 15, 7.5);
        g.lineStyle(0.5, GLASS.teal, 0.9).strokeRoundedRect(215, ry - 3, 252, 15, 7.5);
      } else if (i > 0) {
        g.fillStyle(0x6fa3c8, 0.25).fillRect(222, ry - 3.5, 238, 0.5);
      }
      text(this, 226, ry, `${i + 1}`, { color: row.you ? INK_TEAL : GLASS.navySoft, origin: [0.5, 0], bold: true });
      text(this, 238, ry, row.name, { color: row.you ? INK_TEAL : GLASS.ink, bold: row.you });
      stars(this, 396, ry, row.rating, { color: GLASS.ink });
    });
    showAwards(this, rivalAwards);

    button(this, 104, 240, 94, 16, 'Visit the shop', () => goTo(this, 'UpgradeShop'), { variant: 'primary' });
  }
}
