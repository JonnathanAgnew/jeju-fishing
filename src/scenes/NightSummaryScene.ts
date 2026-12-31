// Night wrap-up: earnings, reviews, star rating, and the rival leaderboard, over the beach shack
// after closing. The cards are HTML glass (src/ui/screens/nightOverlay.ts); the scene owns every number.
import Phaser from 'phaser';
import { PERFECT_ACCURACY } from '../config/cookingData';
import { RIVALS } from '../config/rivalData';
import { speciesById } from '../config/fishData';
import { regularById } from '../config/regularsData';
import { SMALL_PLATE } from '../config/sushiData';
import { attachBackdrop, backdropModule, captureArt, showArt } from '../render3d/backdrop';
import type { ShoreSet } from '../render3d/ScreenBackdrops3D';
import type { ShoreState } from '../render3d/screens/shore';
import { catLookOf } from '../systems/CatCare';
import { audio } from '../systems/AudioManager';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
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
import { NightOverlay, type ReceiptRow } from '../ui/screens/nightOverlay';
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
    const total = res.earnings + state.ledger.milestoneBounties.reduce((a, b) => a + b.cash, 0);
    setSteps(this, () => (this.input.enabled ? 'night.receipt' : null));
    const ui = this.ui = new NightOverlay(this, {
      title: `Night ${night} receipt`, rows: this.receiptRows(), jar: money(state.money),
      tonight: res.stars, overall: res.newRating,
      delta: { tone: flat ? 'flat' : delta > 0 ? 'up' : 'down', text: flat ? `Holding at ${prev.toFixed(1)}` : `${delta > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(delta).toFixed(1)} from ${prev.toFixed(1)}` },
      facts: [`${state.served.length} served, ${perfect} perfect`, `${Math.round(res.avgSatisfaction * 100)}% happy`, ...(bestStreak >= 2 ? [`Best streak ${bestStreak}`] : []), ...(waved ? [`${regularById(waved.id).name} waved and will be back`] : [])],
      hungry: state.unserved ? `${state.unserved} sent home hungry` : null,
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

  /**
   * v0.5 Itemized Night Receipt: every dollar tonight, line by line. Fish sold at list price, the
   * accuracy adjustment for missed order details, cooking tips and streaks, the Fresh-Packed tip and
   * any bounties, then the Night Total and the jar. Long hauls fold the extra lines into "+N more".
   */
  private receiptRows(): ReceiptRow[] {
    const L = state.ledger;
    const head = (label: string): ReceiptRow => ({ kind: 'head', label });
    const signed = (n: number) => `${n < 0 ? '−' : '+'}${money(Math.abs(n))}`;
    const line = (label: string, amount: number, tone?: string, note?: string, plain = false): ReceiptRow => ({ kind: 'line', label, tone, amount: note ?? (plain ? money(amount) : signed(amount)) });

    // Budget: when a big night won't fit, fold lines in this order: per-species perfect tips into one
    // line, then bounties down to two lines, then fish sold down to two ("+N more").
    const MAX_ROWS = 16;
    let perfectCap = L.perfectTips.length, bountyCap = L.milestoneBounties.length, fishCap = L.fishSold.length;
    const flatTips = [L.flipTips, L.reefGarnish, L.juiceTips, L.smoothieTips, L.breadTips, L.drinkTips, L.fogTips, L.catTips, L.platters, L.trendingTips, L.regularTips].filter((t) => t.count).length;
    const tipLines = () => (L.cravingBonus ? 1 : 0) + perfectCap + flatTips;
    const count = () => {
      const tips = tipLines();
      return 1 + Math.max(1, fishCap) + (L.accuracyAdjust ? 1 : 0) + (tips ? 1 + tips : 0) + (L.tightPackBonus ? 2 : 0)
        + (bountyCap ? 1 + bountyCap : 0);
    };
    while (count() > MAX_ROWS) {
      if (perfectCap > 1) perfectCap = 1;
      else if (bountyCap > 2) bountyCap--;
      else if (fishCap > 2) fishCap--;
      else break;
    }
    const tipRows = tipLines();
    const fold = <T,>(items: T[], cap: number) => (items.length > cap ? { shown: items.slice(0, cap - 1), rest: items.slice(cap - 1) } : { shown: items, rest: [] as T[] });

    const rows: ReceiptRow[] = [];
    const sold = (is: (name: string) => boolean) => L.fishSold.some((f) => is(f.name));
    rows.push(head(sold((n) => n.endsWith("Po'Boy")) ? "Po'Boys sold" : sold((n) => n.endsWith(' sushi') || n === SMALL_PLATE.name) ? 'Sushi sold' : 'Fish sold'));
    if (!L.fishSold.length) rows.push(line('Nothing served tonight', 0, 'soft', '$0'));
    const fish = fold([...L.fishSold].sort((a, b) => b.baseEarned - a.baseEarned), fishCap);
    for (const f of fish.shown) rows.push(line(`${f.count}× ${f.name}`, f.baseEarned, undefined, undefined, true));
    if (fish.rest.length) rows.push(line(`+${fish.rest.length} more species`, fish.rest.reduce((a, f) => a + f.baseEarned, 0), undefined, undefined, true));
    if (L.accuracyAdjust) rows.push(line(`Missed order details (${L.missedPlates} plate${L.missedPlates === 1 ? '' : 's'})`, L.accuracyAdjust, 'rose'));
    if (tipRows) {
      rows.push(head('Cooking tips & streaks'));
      if (L.cravingBonus) rows.push(line('Taste of the Day 2×', L.cravingBonus, 'amber'));
      if (perfectCap < L.perfectTips.length) {
        const n = L.perfectTips.reduce((a, t) => a + t.count, 0), tip = L.perfectTips.reduce((a, t) => a + t.tipEarned, 0);
        rows.push(line(`Perfect plates, ${L.perfectTips.length} kinds (×${n})`, tip, 'mint', tip ? undefined : 'full price'));
      } else for (const t of L.perfectTips) rows.push(line(`Perfect ${t.name.replace(/ sushi$/, '')} (×${t.count})`, t.tipEarned, 'mint', t.tipEarned ? undefined : 'full price'));
      if (L.flipTips.count) rows.push(line(`Crispy flips (×${L.flipTips.count})`, L.flipTips.tipEarned, 'mint'));
      if (L.reefGarnish.count) rows.push(line(`Luxury Reef Garnish (×${L.reefGarnish.count})`, L.reefGarnish.tipEarned, 'coral'));
      if (L.juiceTips.count) rows.push(line(`Fresh Juice Tips (×${L.juiceTips.count})`, L.juiceTips.tipEarned, 'juice'));
      if (L.smoothieTips.count) rows.push(line(`Smoothie Tips (×${L.smoothieTips.count})`, L.smoothieTips.tipEarned, 'smoothie'));
      if (L.breadTips.count) rows.push(line(`Fresh bread tips (×${L.breadTips.count})`, L.breadTips.tipEarned, 'bread'));
      if (L.drinkTips.count) rows.push(line(`Drink tips (×${L.drinkTips.count})`, L.drinkTips.tipEarned, 'drink'));
      if (L.platters.count) rows.push(line(`Festival platters (×${L.platters.count})`, L.platters.tipEarned, 'amber'));
      if (L.fogTips.count) rows.push(line(`Sea fog catches (×${L.fogTips.count})`, L.fogTips.tipEarned, 'fog'));
      if (L.catTips.count) rows.push(line(`Cat Charm (×${L.catTips.count})`, L.catTips.tipEarned, 'amber'));
      if (L.trendingTips.count) rows.push(line(`Trending ${speciesById(state.gazette.trending!).shortName} (×${L.trendingTips.count})`, L.trendingTips.tipEarned, 'amber'));
      if (L.regularTips.count) rows.push(line(`Tip from ${regularById(state.regularTonight!.id).name}`, L.regularTips.tipEarned, 'mint'));
    }
    if (L.tightPackBonus) { rows.push(head('Tight-Pack freshness')); rows.push(line('Fresh-Packed tips (+10%)', L.tightPackBonus, 'teal')); }
    if (L.milestoneBounties.length) {
      rows.push(head('Bounties & milestones'));
      const b = fold(L.milestoneBounties, bountyCap);
      for (const m of b.shown) rows.push(line(m.title, m.cash, 'amber'));
      if (b.rest.length) rows.push(line(`+${b.rest.length} more bounties`, b.rest.reduce((a, m) => a + m.cash, 0), 'amber'));
    }

    return rows;
  }
}
