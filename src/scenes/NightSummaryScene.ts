// Night wrap-up: earnings, reviews, star rating, and the rival leaderboard.
import Phaser from 'phaser';
import { PERFECT_ACCURACY } from '../config/cookingData';
import { COLORS, PALETTE } from '../config/gameConfig';
import { audio } from '../systems/AudioManager';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { checkRivalMilestones } from '../systems/JournalSystem';
import { showAwards } from '../ui/milestonePopup';
import { stickerTexture } from '../ui/stickers';
import { leaderboard, scoreNight, writeReviews } from '../systems/RatingSystem';
import { button, goTo, money, stonePanel, stars, text } from '../ui/widgets';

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
    stonePanel(g, 8, 8, 196, 254, PALETTE.basalt, 0.94);
    stonePanel(g, 210, 8, 262, 140, PALETTE.basalt, 0.94);
    stonePanel(g, 210, 152, 262, 110, PALETTE.basalt, 0.94);

    // Earnings column
    text(this, 18, 16, `Night ${night} wrap-up`, { color: PALETTE.foam, scale: 2 });
    const earn = text(this, 18, 44, money(0), { color: PALETTE.canola, scale: 3 });
    this.tweens.addCounter({ from: 0, to: res.earnings, duration: 900, ease: 'Cubic.easeOut', onUpdate: (tw) => earn.setText(money(tw.getValue() ?? 0)) });
    const perfect = state.served.filter((p) => p.accuracy >= PERFECT_ACCURACY).length;
    const bestStreak = state.served.reduce((m, p) => Math.max(m, p.streak ?? 0), 0);
    const cravings = state.served.filter((p) => p.craving).length;
    const lines = [
      `Guests served: ${state.served.length}`,
      `Perfect plates: ${perfect}`,
      ...(bestStreak >= 2 ? [`Best streak: ${bestStreak} in a row`] : []),
      `Craving plates: ${cravings}`,
      ...(state.unserved ? [`Sent home hungry: ${state.unserved}`] : []),
      `Satisfaction: ${Math.round(res.avgSatisfaction * 100)}%`,
    ];
    lines.forEach((l, i) => text(this, 18, 78 + i * 12, l, { color: PALETTE.foam }));
    text(this, 18, 150, 'Tonight', { color: COLORS.dim });
    stars(this, 18, 160, res.stars, { scale: 2 });
    text(this, 18, 184, 'Overall rating', { color: COLORS.dim });
    const delta = res.newRating - prev;
    stars(this, 18, 194, res.newRating, { scale: 2 });
    const deltaMsg = Math.abs(delta) < 0.05 ? `Holding at ${prev.toFixed(1)}` : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta).toFixed(1)} from ${prev.toFixed(1)}`;
    text(this, 18, 214, deltaMsg, { color: Math.abs(delta) < 0.05 ? COLORS.dim : delta > 0 ? COLORS.green : COLORS.red });
    text(this, 18, 226, `Jar: ${money(state.money)}`, { color: PALETTE.foam });

    // Reviews
    text(this, 220, 16, 'What guests are saying', { color: PALETTE.tangerine });
    let y = 30;
    reviews.forEach((r) => {
      stars(this, 220, y, r.stars, { number: false });
      text(this, 274, y + 1, r.author, { color: PALETTE.canola });
      const body = text(this, 220, y + 11, `"${r.text}"`, { color: PALETTE.foam, maxWidth: 244 });
      y += 11 + body.height + 10;
    });

    // Leaderboard
    text(this, 220, 160, 'Jeju grill rankings', { color: PALETTE.tangerine });
    leaderboard(state).forEach((row, i) => {
      const ry = 176 + i * 15;
      if (row.you) { g.fillStyle(PALETTE.turquoise, 0.25).fillRect(216, ry - 3, 250, 13); }
      const c = row.you ? PALETTE.turquoise : PALETTE.foam;
      text(this, 220, ry, `${i + 1}`, { color: COLORS.dim });
      text(this, 234, ry, row.name, { color: c });
      stars(this, 399, ry - 1, row.rating);
    });

    // Cooler stickers earned by passing rivals.
    if (state.rivalsPassed.length) {
      text(this, 220, 134, 'Cooler stickers', { color: COLORS.dim });
      state.rivalsPassed.forEach((r, i) => this.add.image(320 + i * 12, 138, stickerTexture(this, r)));
    }
    showAwards(this, rivalAwards);

    button(this, 104, 240, 94, 16, 'Visit the shop', () => goTo(this, 'UpgradeShop'));
  }
}
