// Night wrap-up: earnings, reviews, star rating, and the rival leaderboard, over the beach shack
// after closing. The cards are HTML glass (src/ui/screens/nightOverlay.ts); the scene owns every number.
import Phaser from 'phaser';
import { PERFECT_ACCURACY } from '../config/cookingData';
import { RIVALS } from '../config/rivalData';
import { regularById } from '../config/regularsData';
import { attachBackdrop, backdropModule, captureArt, showArt } from '../render3d/backdrop';
import type { ShoreSet } from '../render3d/ScreenBackdrops3D';
import type { ShoreState } from '../render3d/screens/shore';
import { catLookOf } from '../systems/CatCare';
import { audio } from '../systems/AudioManager';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { happyLine, receiptRows, unservedLine } from '../systems/Receipt';
import { settleBake } from '../systems/BatchBake';
import { checkRivalMilestones } from '../systems/JournalSystem';
import { wishAtNight } from '../systems/GoldenRetirement';
import { nightNews, noteNews } from '../systems/News';
import { showAwards } from '../ui/milestonePopup';
import { withOldBox } from '../ui/oldBox';
import { stickerTexture } from '../ui/stickers';
import { leaderboard, scoreNight, writeReviews } from '../systems/RatingSystem';
import { settleTrophyNight } from '../systems/Trophies';
import { showTrophies } from '../ui/trophies/trophyNotes';
import { makeAvatar } from '../ui/avatarArt';
import { currentBoatLook } from '../ui/boatArt';
import { FestivalDecor } from '../ui/festival/decor';
import { FireworksView } from '../ui/festival/fireworksView';
import { festivalDress, type FestivalDress } from '../ui/festival/state';
import { NightOverlay } from '../ui/screens/nightOverlay';
import { lanternString, light, Shimmer, vignette } from '../ui/screens/shine';
import { drawCatPose } from '../ui/shop/harborArt';
import { padStick, setSteps } from '../ui/actions';
import { goTo, money } from '../ui/widgets';

const NIGHT_3D = backdropModule<ShoreState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.ShoreSet));

export class NightSummaryScene extends Phaser.Scene {
  private ticks: ((dt: number) => void)[] = [];
  /** The festival's last fireworks, over either set. Null on an ordinary night. */
  private fireworks: FireworksView | null = null;
  private ui!: NightOverlay;

  constructor() { super('NightSummary'); }

  create(): void {
    this.cameras.main.fadeIn(300, 23, 20, 28);
    this.ticks = [];
    const festival = festivalDress(state.day);
    const art = captureArt(this, () => this.buildBeach(festival)).objects;
    attachBackdrop<ShoreState, ShoreSet>(this, {
      module: NIGHT_3D,
      state: () => ({ mode: 'night', festival, lanterns: state.keepsakes.lanterns, boat: currentBoatLook(), avatar: state.avatar, cat: catLookOf(state) }),
      on3d: (on) => showArt(this, art, !on),
    });
    audio.setAmbient('night');
    audio.stopLoops();
    this.fireworks = festival && new FireworksView(this, 'beach');
    this.fireworks?.launch();

    const night = state.day;
    const prev = state.rating;
    const res = scoreNight(state.served, prev);
    const reviews = writeReviews(state.served, res.avgSatisfaction, state.batchTonight);
    // Bank the night and roll over to tomorrow, then save so Continue resumes at the next morning.
    state.money += res.earnings;
    state.totalEarned += res.earnings;
    state.rating = res.newRating;
    settleBake(state);
    if (festival && state.served.length) state.festivals[festival.id] += 1;
    state.lastNight = { earnings: res.earnings, stars: res.stars, prevRating: prev };
    // Rival milestones: check against tonight's rivals before they drift for tomorrow.
    const rivalAwards = checkRivalMilestones();
    noteNews(state, nightNews(res.stars, state.served.length));
    settleTrophyNight(state, res.stars);
    const wished = wishAtNight(state);
    state.advanceDay();
    SaveSystem.save();

    const perfect = state.served.filter((p) => p.accuracy >= PERFECT_ACCURACY).length;
    const bestStreak = state.served.reduce((m, p) => Math.max(m, p.streak ?? 0), 0);
    const delta = res.newRating - prev, flat = Math.abs(delta) < 0.05;
    const waved = state.regularTonight?.served === false ? state.regularTonight : null;
    const happy = happyLine(state.served.length, res.avgSatisfaction);
    const total = res.earnings + state.ledger.milestoneBounties.reduce((a, b) => a + b.cash, 0);
    setSteps(this, () => (this.input.enabled ? 'night.receipt' : null));
    const ui = this.ui = new NightOverlay(this, {
      title: `Night ${night} receipt`, rows: receiptRows(state), jar: money(state.money),
      tonight: res.stars, overall: res.newRating,
      delta: { tone: flat ? 'flat' : delta > 0 ? 'up' : 'down', text: flat ? `Holding at ${prev.toFixed(1)}` : `${delta > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(delta).toFixed(1)} from ${prev.toFixed(1)}` },
      counts: [`${state.served.length} served, ${perfect} perfect`, ...(bestStreak >= 2 ? [`Best streak ${bestStreak}`] : [])],
      facts: [...(happy ? [happy] : []), ...(waved ? [`${regularById(waved.id).name} waved and will be back`] : [])],
      unserved: unservedLine(state.unserved),
      reviews: reviews.map((r) => ({ stars: r.stars, author: r.author, text: r.text })),
      stickers: state.rivalsPassed.map((r) => ({ src: this.textures.getBase64(stickerTexture(this, r)) as string, name: RIVALS[r]?.name ?? 'Rival' })),
      ranks: leaderboard(state).map((r) => ({ name: r.name, rating: r.rating, you: !!r.you })),
    }, () => goTo(this, 'UpgradeShop'));
    if (wished) withOldBox(this, (box) => ui.addFact(box.grantedLine(state)));
    this.tweens.addCounter({ from: 0, to: total, duration: 900, ease: 'Cubic.easeOut', onUpdate: (tw) => ui.setTotal(`+${money(tw.getValue() ?? 0)}`) });
    showAwards(this, rivalAwards);
    showTrophies(this);
  }

  update(_t: number, dms: number): void {
    const dt = Math.min(dms, 100) / 1000;
    for (const f of this.ticks) f(dt);
    this.fireworks?.update(dt);
    this.ui.scroll(padStick(this, 'R').y * dt);
  }

  /** 2D Lite: the moonlit beach after closing, lanterns still lit, you and the cat by the last coals. */
  private buildBeach(festival: FestivalDress | null): void {
    // Fireworks go off between the sky and everything else.
    this.add.image(0, 0, 'night').setOrigin(0).setDepth(-2);
    light(this, 444, 74, 60, 0xc8d4ff, 0.4);
    const sea = new Shimmer(this, { x: 444, top: 92, bottom: 119, color: 0xfff0c8, swell: 0x8aa8e8, k: 0.9 });
    this.ticks.push((dt) => sea.update(dt));
    light(this, 240, 226, 120, 0xff8a3a, 0.34, 0.4);
    lanternString(this, [150, 64], [330, 64], 6, 22, (fn) => this.ticks.push(fn));
    if (festival) { const decor = new FestivalDecor(this, 'beach', festival); decor.cheer(); this.ticks.push((dt) => decor.update(dt)); }
    this.add.ellipse(214, 233, 44, 7, 0x0c0814, 0.5); this.add.ellipse(268, 236, 56, 7, 0x0c0814, 0.5);
    makeAvatar(this, 214, 233, { scale: 2 });
    const cat = this.add.graphics().setScale(2).setX(268), glow = light(this, 240, 214, 40, 0xff7a30, 0.3);
    let t = 0, step = -1;
    this.ticks.push((dt) => {
      t += dt; glow.setAlpha(0.28 + Math.sin(t * 1.3) * 0.06);
      const s = Math.floor(t * 6);
      if (s === step) return;
      step = s; cat.clear();
      const size = drawCatPose(cat, catLookOf(state), 0, 118, { pose: 'nap', blink: false, happy: false, mouth: false, step: false, t });
      cat.setX(268 - size.w);
    });
    vignette(this, 0.6);
  }
}
