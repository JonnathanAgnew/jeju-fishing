// Fish Journal: a leather-bound journal lies open across
// two aged parchment pages on a dark wooden ship's desk: worn edges, a stitched spine shadow, a faint
// compass-rose watermark and a crimson ribbon bookmark. Leather tabs on the right edge switch spreads:
//   Species      left: 4x4 grid of ink-framed cards (uncaught = sepia silhouette, "???", depth hint)
//                right: the picked species' field-guide entry (sprite, depth gauge, flavor and fight
//                note, Total Caught / Heaviest / Fastest / Best Plate, Bronze-Silver-Gold wax seals)
//   Legendaries  crimson-and-gold trophy plates for the 4 Day 10+ legendaries, sealed once landed
//   Records      totals and record holders (or the six regulars), and the milestone medal shelf with captions
//   Rivals       the rival restaurants, their stickers and how far you are from passing each
//   Festivals    left: the two festivals, nights played and the two fish each brings
//                right: the picked fish's entry, with the festival it follows where a species has its seals
//   Trophies     28 carved plaques across both pages, bare wood until won and brass after, with a line on the picked one
//   Album        your Polaroids, six a spread (HTML on the pages, from ui/photo/albumPage.ts)
// As an overlay (overlay: true) it runs over a paused scene: close with stop() then resume(returnTo).
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/gameConfig';
import { ALL_FISH, FISH, LEGENDARIES, LEGENDARY, SPECIES, fishTexture, speciesById, type FishTier, type SpeciesDef } from '../config/fishData';
import { FESTIVALS, FESTIVAL_FISH, type FestivalDef, type FestivalId } from '../config/festivalData';
import {
  DEPTH_HINT, EXTRA_BADGES, JOURNAL_BADGES, SPECIES_FLAVOR, SPECIES_RANKS, SPECIES_THRESHOLDS, legendId, speciesId, type BadgeDef,
} from '../config/journalData';
import { fruitById } from '../config/fruitStandData';
import { TROPHIES, TROPHY_GROUPS } from '../config/trophyData';
import { REGULARS, type FavoriteKind } from '../config/regularsData';
import { RIVALS } from '../config/rivalData';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import type { DeskState } from '../render3d/screens/tops';
import { state } from '../state/GameState';
import { caughtOf, statsOf, totalCaught } from '../systems/JournalSystem';
import { drinkName } from '../systems/Bar';
import { rankName, rankOf } from '../systems/Regulars';
import { checkTrophies, isWon, trophyLine } from '../systems/Trophies';
import { audio } from '../systems/AudioManager';
import { bayer } from '../ui/art';
import { silhouette } from '../ui/dye';
import { device, onAction, openSheet, setSteps, type ActionEvent } from '../ui/actions';
import { padSpots, PadBar, type Hint } from '../ui/dom/padHints';
import { onPrompts } from '../ui/dom/prompts';
import { replayList } from '../ui/dom/replayList';
import { asHud } from '../ui/hud';
import { h, mountSceneUi } from '../ui/dom/UiOverlay';
import { badgeIconTexture, medalTexture } from '../ui/milestonePopup';
import { AlbumPage } from '../ui/photo/albumPage';
import { addHiResTexture } from '../ui/hires';
import { portraitCanvas } from '../ui/regulars/regularArt';
import { light } from '../ui/screens/shine';
import { stickerTexture } from '../ui/stickers';
import { PLAQUE, plaqueTexture } from '../ui/trophies/plaqueArt';
import { TEXT_RESOLUTION, goTo, money } from '../ui/widgets';

const DESK_3D = backdropModule<DeskState>(() => import('../render3d/ScreenBackdrops3D').then((m) => m.DeskSet));

export interface FishJournalData { returnTo?: string; overlay?: boolean; }

type Tab = 'species' | 'legend' | 'records' | 'rivals' | 'festival' | 'trophies' | 'album';
const STEP: Partial<Record<ActionEvent['id'], [number, number]>> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
/** The nearest of `at` from the one at `from`, in a direction, or -1. */
function nearest(at: readonly { x: number; y: number }[], from: number, [dx, dy]: readonly [number, number]): number {
  const o = at[from];
  return at.map((p, i) => ({ i, on: (p.x - o.x) * dx + (p.y - o.y) * dy, off: Math.abs((p.x - o.x) * dy) + Math.abs((p.y - o.y) * dx) }))
    .filter((p) => p.on > 1).sort((a, b) => a.on + a.off * 4 - b.on - b.off * 4)[0]?.i ?? -1;
}
const TABS: [Tab, string][] = [['species', 'Species'], ['legend', 'Legendaries'], ['records', 'Records'], ['rivals', 'Rivals'], ['festival', 'Festivals'], ['trophies', 'Trophies'], ['album', 'Album']];

// Inks on parchment.
const INK = 0x3a2614;
const INK_SOFT = 0x6e5232;
const INK_FAINT = 0x9a7e56;
const INK_RED = 0x8e2a1c;
const INK_GOLD = 0x9a6a14;
const SEPIA = 0x8a6a44;
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "DejaVu Serif", serif';

// Book geometry (world units).
const BOOK = { x: 22, y: 10, w: 426, h: 246 };
const LP = { x: 32, y: 17, w: 200, h: 232 }; // left page
const RP = { x: 238, y: 17, w: 200, h: 232 }; // right page
const SPINE_X = 235;
// The brass plates on the desk below the book: the way out at the bottom left, and one more beside it on the Records tab.
const PLATE = { y: 252, h: 17, close: { x: 8, w: 52 }, replays: { x: 66, w: 92 } };

const SEAL_COLORS = { bronze: [0xc07a3a, 0x8a4e1e, 0xe8a868], silver: [0xb8c0c8, 0x7a8490, 0xeef2f6], gold: [0xe0b040, 0x9a7016, 0xfff0a0], legend: [0xb4202a, 0x6a0c14, 0xff6a5a] } as const;

/** Each festival's own inks: the band behind its name, and the lanterns or flags strung over it. */
const FESTIVAL_INK: Record<FestivalId, { band: number; string: number[] }> = {
  market: { band: 0x7a2432, string: [0xf0563a, 0xffc04a, 0xf0563a, 0xffe2a0] },
  surf: { band: 0x1c5a78, string: [0xffd24a, 0xf4fbff, 0xf0705a, 0x5ad0f0] },
};

function hash(n: number): number { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); }
const hexCss = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Shrink a line that a wide font has made too long for `room`. */
const fit = (t: Phaser.GameObjects.Text, room: number): Phaser.GameObjects.Text => t.setScale(1).setScale(Math.min(1, room / t.width));
const kgText = (kg: number) => (kg <= 0 ? '—' : kg < 10 ? `${kg.toFixed(2)} kg` : `${kg.toFixed(1)} kg`);
const secText = (s: number) => (s <= 0 ? '—' : `${s.toFixed(1)} s`);

export class FishJournalScene extends Phaser.Scene {
  private data0: FishJournalData = {};
  private closing = false;
  private replays: { layer: HTMLElement; giveBack(): void } | null = null;
  private bar!: PadBar;
  private signs!: ReturnType<typeof padSpots>;
  private album: AlbumPage | null = null;
  private tab: Tab = 'species';
  private pick = SPECIES[0].id;
  private festPick = FESTIVAL_FISH[0].id;
  /** TROPHIES index of the plaque being read. */
  private trophyPick = 0;
  private plaques: { x: number; y: number }[] = [];
  private showTrophy: (i: number) => void = () => undefined;
  /** The medals of the Records tab, and which one is being read. */
  private medals: { x: number; y: number; read(): void }[] = [];
  private medalPick = -1;
  private medalFrame: Phaser.GameObjects.Graphics | null = null;
  /** The Records tab's left page shows the regulars instead of the tallies. */
  private showRegulars = false;
  private page: Phaser.GameObjects.GameObject[] = [];
  private tabObjs: Phaser.GameObjects.GameObject[] = [];
  private caption: { title: Phaser.GameObjects.Text; detail: Phaser.GameObjects.Text; cash: Phaser.GameObjects.Text } | null = null;

  constructor() { super('FishJournal'); }

  init(data: FishJournalData): void {
    this.data0 = data ?? {};
    this.closing = false;
    this.replays = null;
    this.album = null;
    this.page = [];
    this.tabObjs = [];
    this.tab = 'species';
    this.showRegulars = false;
    // Open on the most recently relevant fish: the first caught one, else the first species.
    this.pick = SPECIES.find((s) => caughtOf(s.id) > 0)?.id ?? SPECIES[0].id;
    this.festPick = FESTIVAL_FISH.find((s) => caughtOf(s.id) > 0)?.id ?? FESTIVAL_FISH[0].id;
  }

  create(): void {
    checkTrophies(state);
    const overlay = !!this.data0.overlay;
    const under: Phaser.GameObjects.GameObject[] = []; // what the 3D desk replaces
    if (overlay) {
      // Swallow every click so nothing reaches the paused scene underneath.
      this.add.zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT).setInteractive();
      under.push(this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0c0806, 0.6).setOrigin(0));
    } else {
      this.cameras.main.fadeIn(220, 23, 20, 28);
    }
    this.ensureTextures();
    if (!overlay) under.push(this.add.image(0, 0, 'logbook-desk').setOrigin(0), light(this, 0, 0, 230, 0xffa450, 0.32));
    this.add.image(0, 0, 'logbook-book').setOrigin(0);
    this.drawRibbon();
    this.bar = new PadBar('logbook-bar');
    // The plates have the left of the desk.
    Object.assign(this.bar.el.style, { left: 'auto', right: '2.6%' });
    mountSceneUi(this, 'nautical', 'logbook-ui').append(this.bar.el);
    this.signs = padSpots(this, 'nautical');
    this.drawTabs();
    this.render();
    this.lampOnBook();
    this.attachDesk(under);

    this.deskPlate(PLATE.close, 'Close', () => this.close()).setName('foot-back');
    const hint = asHud(this.add.text(GAME_WIDTH - 12, GAME_HEIGHT - 4, 'Esc to close · 1-7 tabs · arrows browse', this.font(6.5, 0xd8c098, { italic: true })).setOrigin(1, 1).setDepth(6));
    hint.setShadow(0, 1, '#000', 2, false, true);
    onPrompts(this, () => { hint.setVisible(device.now !== 'pad'); if (this.medalPick < 0) this.setCaption(null, false); this.showKeys(); });

    setSteps(this, () => (this.closing ? null : this.tab === 'album' ? 'logbook.album' : 'logbook.pages'));
    onAction(this, (e) => { if (e.down) this.act(e); });
  }

  private act(e: ActionEvent): void {
    if (e.id === 'back') { this.close(); return; }
    if (e.id === 'tab') { this.setTab(TABS[e.index][0]); return; }
    if (e.id === 'tabPrev' || e.id === 'tabNext') { this.setTab(TABS[(TABS.findIndex(([t]) => t === this.tab) + (e.id === 'tabNext' ? 1 : TABS.length - 1)) % TABS.length][0]); return; }
    if (this.tab === 'album') { this.album?.act(e); return; }
    if (this.tab === 'records' && e.id === 'swap') { this.turnRecords(); return; }
    if (this.tab === 'records' && e.id === 'replays') { this.openReplays(); return; }
    const dir = STEP[e.id];
    if (!dir) return;
    if (this.tab === 'trophies') { this.moveTrophy(dir); return; }
    if (this.tab === 'records') { this.moveMedal(dir); return; }
    const list: SpeciesDef[] = this.tab === 'species' ? SPECIES : this.tab === 'festival' ? FESTIVAL_FISH : [], row = this.tab === 'species' ? 4 : 2;
    if (!list.length) return;
    const i = list.findIndex((s) => s.id === this.picked);
    this.select(list[(i + dir[0] + dir[1] * row + list.length) % list.length].id);
  }

  /** What the pad's buttons do on this tab, along the edge of the desk. */
  private showKeys(): void {
    const at = this.tab, hints: Hint[] = [[['logbook.pages/tabPrev', 'logbook.pages/tabNext'], 'Tabs']];
    if (at === 'album') { if (this.album?.size) hints.push(['logbook.album/choose', 'Open'], ['logbook.album/savePng', 'Save as PNG'], ['logbook.album/caption', 'Caption'], ['logbook.album/deletePhoto', 'Delete']); }
    else if (at !== 'legend' && at !== 'rivals') hints.push([['logbook.pages/left', 'logbook.pages/right'], 'Browse']);
    if (at === 'records') hints.push(['logbook.pages/swap', this.showRegulars ? 'Records' : 'Regulars']);
    this.bar.show(hints);
    this.signs.show([[at === 'album' ? 'logbook.album/back' : 'logbook.pages/back', PLATE.close.x + 2, PLATE.y + 2],
      ...(at === 'records' ? [['logbook.pages/replays', PLATE.replays.x + 2, PLATE.y + 2] as const] : [])] as Parameters<typeof this.signs.show>[0]);
  }

  /** Lamplight falling across the open pages from the top left, the far corner left in the cool dark. */
  private lampOnBook(): void {
    if (!this.textures.exists('logbook-shade')) {
      const tex = this.textures.createCanvas('logbook-shade', BOOK.w / 2, BOOK.h / 2)!, c = tex.getContext();
      const g = c.createRadialGradient(30, 10, 60, 60, 20, 250);
      g.addColorStop(0, 'rgba(30,14,30,0)'); g.addColorStop(0.5, 'rgba(34,16,34,0.1)'); g.addColorStop(1, 'rgba(26,14,44,0.42)');
      c.fillStyle = g; c.fillRect(0, 0, BOOK.w / 2, BOOK.h / 2);
      tex.refresh(); tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    this.add.image(BOOK.x, BOOK.y, 'logbook-shade').setOrigin(0).setDisplaySize(BOOK.w, BOOK.h).setDepth(4);
    light(this, 70, 30, 200, 0xffa850, 0.2).setDepth(4);
  }

  /**
   * The 3D desk under the book. As an overlay it replaces the paused scene, so that scene's own picture
   * is switched off while the desk is up (it would show through the clear canvas) and put back after.
   */
  private attachDesk(under: Phaser.GameObjects.GameObject[]): void {
    const host = this.data0.overlay ? this.data0.returnTo : undefined;
    let hid = false;
    const cover = (on: boolean) => {
      if (!host || on === hid || (on && !this.scene.isVisible(host))) return;
      hid = on; this.scene.setVisible(!on, host);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => cover(false));
    attachBackdrop<DeskState>(this, { module: DESK_3D, state: () => ({ book: BOOK }), on3d: (on) => { showArt(this, under, !on); cover(on); } });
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

  // ------------------------------------------------------------------ helpers

  private font(size: number, color: number, o: { bold?: boolean; italic?: boolean } = {}): Phaser.Types.GameObjects.Text.TextStyle {
    return {
      fontFamily: SERIF, fontSize: `${size}px`, color: hexCss(color), resolution: TEXT_RESOLUTION,
      fontStyle: `${o.italic ? 'italic ' : ''}${o.bold ? 'bold' : 'normal'}`.trim(), lineSpacing: -1,
    };
  }

  /** Ink text on the current spread (destroyed on tab / selection change). */
  private ink(x: number, y: number, s: string, size = 7, color = INK, o: { bold?: boolean; italic?: boolean; origin?: [number, number]; wrap?: number; align?: 'left' | 'center' | 'right' } = {}): Phaser.GameObjects.Text {
    const t = this.add.text(Math.round(x), Math.round(y), s, this.font(size, color, o)).setDepth(3);
    if (o.origin) t.setOrigin(...o.origin);
    if (o.wrap) t.setWordWrapWidth(o.wrap, true);
    if (o.align) t.setAlign(o.align);
    this.page.push(t);
    return t;
  }

  private P<T extends Phaser.GameObjects.GameObject>(o: T): T { this.page.push(o); return o; }

  private setTab(t: Tab): void {
    if (t === this.tab || this.closing) return;
    audio.click();
    this.tab = t;
    this.drawTabs();
    this.render();
  }

  /** The fish whose entry is open on this tab. */
  private get picked(): string { return this.tab === 'festival' ? this.festPick : this.pick; }

  private select(id: string): void {
    if (id === this.picked) return;
    audio.click();
    if (this.tab === 'festival') this.festPick = id; else this.pick = id;
    this.render();
  }

  private render(): void {
    this.page.forEach((o) => o.destroy());
    this.page = [];
    this.caption = null;
    this.medals = []; this.medalPick = -1;
    this.showKeys();
    if (this.tab !== 'album') { this.album?.destroy(); this.album = null; }
    if (this.tab === 'species') { this.speciesGrid(); this.fieldEntry(); }
    else if (this.tab === 'legend') this.legendSpread();
    else if (this.tab === 'records') this.recordsSpread();
    else if (this.tab === 'rivals') this.rivalsSpread();
    else if (this.tab === 'festival') { this.festivalPage(); this.fieldEntry(); }
    else if (this.tab === 'trophies') this.trophySpread();
    else this.albumSpread();
  }

  // ------------------------------------------------------------------ Species spread

  private speciesGrid(): void {
    const g = this.P(this.add.graphics().setDepth(2));
    const found = SPECIES.filter((s) => caughtOf(s.id) > 0).length;
    this.ink(LP.x + 8, LP.y + 5, 'Species of the Jeju Sea', 10, INK, { bold: true });
    this.ink(LP.x + LP.w - 8, LP.y + 8, `${found} of ${SPECIES.length} logged`, 6.5, INK_RED, { origin: [1, 0], italic: true });
    this.inkRule(g, LP.x + 8, LP.y + 20, LP.w - 16);
    const cw = 44, ch = 46, gap = 3.5;
    const x0 = LP.x + (LP.w - (cw * 4 + gap * 3)) / 2, y0 = LP.y + 26;
    SPECIES.forEach((sp, i) => {
      const x = x0 + (i % 4) * (cw + gap), y = y0 + Math.floor(i / 4) * (ch + gap);
      const known = caughtOf(sp.id) > 0;
      const on = sp.id === this.pick;
      // Ink-framed card: a slightly darker wash, double sepia rule, corner ticks.
      g.fillStyle(on ? 0xf6e8c2 : 0xe2cc98, on ? 1 : 0.55).fillRect(x, y, cw, ch);
      g.lineStyle(1, on ? INK_RED : SEPIA, on ? 1 : 0.8).strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
      g.lineStyle(0.5, SEPIA, 0.6).strokeRect(x + 2.5, y + 2.5, cw - 5, ch - 5);
      for (const [cx, cy] of [[x + 1, y + 1], [x + cw - 3, y + 1], [x + 1, y + ch - 3], [x + cw - 3, y + ch - 3]]) g.fillStyle(SEPIA, 0.9).fillRect(cx, cy, 2, 2);
      const img = this.P(this.add.image(x + cw / 2, y + 16, fishTexture(sp.id)).setDepth(3));
      img.setScale(Math.min(1, (cw - 8) / img.frame.width, 20 / img.frame.height));
      if (!known) img.setTexture(silhouette(this, fishTexture(sp.id), SEPIA)).setAlpha(0.55);
      this.ink(x + cw / 2, y + 28, known ? sp.shortName : '???', known ? (sp.shortName.length > 10 ? 5 : 6) : 7, known ? INK : INK_SOFT, { origin: [0.5, 0], bold: !known });
      if (!known) this.ink(x + cw / 2, y + 35.5, FISH[sp.tier].zone, 5.5, INK_FAINT, { origin: [0.5, 0], italic: true });
      else {
        // Little seal pips: bronze / silver / gold earned.
        SPECIES_THRESHOLDS.forEach((_, r) => {
          const have = state.journal.badges.includes(speciesId(sp.id, r));
          const c = have ? [SEAL_COLORS.bronze, SEAL_COLORS.silver, SEAL_COLORS.gold][r][0] : 0xcbb488;
          g.fillStyle(c, 1).fillCircle(x + cw / 2 - 6 + r * 6, y + ch - 7, 2);
        });
      }
      const hit = this.P(this.add.zone(x + cw / 2, y + ch / 2, cw, ch).setInteractive({ useHandCursor: true }).setDepth(4));
      hit.on('pointerdown', () => this.select(sp.id));
    });
  }

  private fieldEntry(): void {
    const sp = ALL_FISH.find((s) => s.id === this.picked) ?? SPECIES[0];
    const festival = FESTIVALS.find((f) => f.id === FESTIVAL_FISH.find((s) => s.id === sp.id)?.festival);
    const st = statsOf(sp.id);
    const n = caughtOf(sp.id);
    const known = n > 0;
    const g = this.P(this.add.graphics().setDepth(2));
    const x0 = RP.x + 10, w = RP.w - 20;
    this.ink(x0, RP.y + 5, known ? sp.name : 'Unknown specimen', 11, INK, { bold: true });
    this.ink(x0, RP.y + 19, `Tier ${sp.tier} · ${FISH[sp.tier].zone} · ${FISH[sp.tier].slots} cooler slot${sp.tier > 1 ? 's' : ''}`, 6.5, INK_SOFT, { italic: true });
    this.inkRule(g, x0, RP.y + 29, w);

    // Specimen plate + depth gauge.
    const py = RP.y + 34;
    g.fillStyle(0xf4e6c0, 1).fillRect(x0, py, 128, 50);
    g.lineStyle(1, SEPIA, 1).strokeRect(x0 + 0.5, py + 0.5, 127, 49);
    g.lineStyle(0.5, SEPIA, 0.5).strokeRect(x0 + 3, py + 3, 122, 44);
    const img = this.P(this.add.image(x0 + 64, py + 25, fishTexture(sp.id)).setDepth(3));
    img.setScale(Math.min(3, Math.floor(Math.min(110 / img.frame.width, 38 / img.frame.height) * 2) / 2 || 1));
    if (!known) img.setTexture(silhouette(this, fishTexture(sp.id), SEPIA)).setAlpha(0.6);
    this.depthGauge(g, x0 + 136, py, sp.tier, false);

    const ty = py + 56;
    const flavor = known ? SPECIES_FLAVOR[sp.id] ?? sp.trait : `${festival ? `Only comes in for the ${festival.name}` : DEPTH_HINT[sp.tier]}. Catch one to fill in this page.`;
    this.ink(x0, ty, `“${flavor}”`, 6.5, INK_SOFT, { italic: true, wrap: w });
    this.ink(x0, ty + 22, known ? `Fight note: ${sp.trait}. Sells for ${money(sp.price)}.` : 'Fight note: unknown.', 6.5, INK, { wrap: w });

    // Records table.
    const ry = ty + 36;
    const rows: [string, string][] = [
      ['Total caught', `${n}`],
      ['Heaviest', known ? kgText(st.maxWeightKg) : '—'],
      ['Fastest catch', known ? secText(st.fastestCatchSec) : '—'],
      ['Best plate', known && st.bestPlatePayout > 0 ? money(st.bestPlatePayout) : '—'],
    ];
    rows.forEach(([k, v], i) => {
      const cx = x0 + (i % 2) * (w / 2), cy = ry + Math.floor(i / 2) * 19;
      this.ink(cx, cy, k, 6, INK_FAINT, { italic: true });
      this.ink(cx, cy + 7, v, 8.5, INK, { bold: true });
    });
    this.inkRule(g, x0, ry + 40, w);

    const sy = ry + 46;
    if (festival) { this.festivalNote(g, festival, x0, sy, w); return; }
    // Wax seals: Bronze / Silver / Gold with progress to the next.
    const metals = ['bronze', 'silver', 'gold'] as const;
    SPECIES_THRESHOLDS.forEach((goal, r) => {
      const have = state.journal.badges.includes(speciesId(sp.id, r));
      const cx = x0 + 18 + r * 38;
      this.waxSeal(g, cx, sy + 13, 11, have ? metals[r] : null, r * 3.1 + sp.price);
      this.ink(cx, sy + 27, `${SPECIES_RANKS[r]} ×${goal}`, 5.5, have ? INK : INK_FAINT, { origin: [0.5, 0], bold: have });
    });
    const next = SPECIES_THRESHOLDS.findIndex((t) => n < t);
    const px = x0 + 122, pw = w - 122;
    if (next < 0) this.ink(px, sy + 6, 'All three seals pressed.', 6.5, INK_GOLD, { italic: true, wrap: pw });
    else {
      const prev = next > 0 ? SPECIES_THRESHOLDS[next - 1] : 0;
      const frac = (n - prev) / (SPECIES_THRESHOLDS[next] - prev);
      this.ink(px, sy + 2, `Next: ${SPECIES_RANKS[next]} seal`, 6.5, INK);
      g.lineStyle(0.75, SEPIA, 1).strokeRect(px + 0.5, sy + 13.5, pw - 1, 5);
      g.fillStyle(INK_RED, 0.85).fillRect(px + 1.5, sy + 14.5, Math.max(0, (pw - 3) * Phaser.Math.Clamp(frac, 0, 1)), 3);
      this.ink(px, sy + 21, `${n} of ${SPECIES_THRESHOLDS[next]} caught`, 6, INK_SOFT, { italic: true });
    }
  }

  /** Five-band depth column with a pointer at the fish's tier. */
  private depthGauge(g: Phaser.GameObjects.Graphics, x: number, y: number, tier: FishTier, legend: boolean): void {
    const bands = [0x8ad0d0, 0x5aa8c0, 0x3a7aa0, 0x2a4a80, 0x1a2450];
    const bh = 9;
    bands.forEach((c, i) => g.fillStyle(c, 0.75).fillRect(x, y + i * bh + 3, 10, bh));
    g.lineStyle(0.75, INK, 1).strokeRect(x + 0.5, y + 3.5, 9, bh * 5 - 1);
    const my = y + 3 + (tier - 1) * bh + bh / 2 + (legend ? 3 : 0);
    g.fillStyle(legend ? INK_RED : INK, 1).fillTriangle(x + 12, my, x + 17, my - 3, x + 17, my + 3);
    this.ink(x + 19, my - 4, legend ? 'Sea floor' : FISH[tier].zone, 6, legend ? INK_RED : INK, { bold: true });
    if (tier > 1) this.ink(x + 19, y, 'Surface', 5, INK_FAINT, { italic: true });
    if (tier < 5) this.ink(x + 19, y + bh * 5 - 2, 'Abyss', 5, INK_FAINT, { italic: true });
  }

  // ------------------------------------------------------------------ Festivals spread

  private festivalPage(): void {
    const g = this.P(this.add.graphics().setDepth(2));
    const found = FESTIVAL_FISH.filter((s) => caughtOf(s.id) > 0).length;
    this.ink(LP.x + 8, LP.y + 5, 'Festival fish', 10, INK, { bold: true });
    this.ink(LP.x + LP.w - 8, LP.y + 8, `${found} of ${FESTIVAL_FISH.length} caught`, 6.5, INK_RED, { origin: [1, 0], italic: true });
    this.inkRule(g, LP.x + 8, LP.y + 20, LP.w - 16);
    const x = LP.x + 8, w = LP.w - 16, gap = 6, cw = (w - gap) / 2, ch = 68;
    FESTIVALS.forEach((f, i) => {
      const y = LP.y + 25 + i * 102, nights = state.festivals[f.id];
      g.fillStyle(FESTIVAL_INK[f.id].band, 1).fillRect(x, y, w, 26);
      g.lineStyle(0.75, 0xe8c070, 0.9).strokeRect(x + 1.5, y + 1.5, w - 3, 23);
      this.festoon(g, f.id, x + 4, y + 2, w - 8);
      this.ink(x + 7, y + 12, f.name, 8, 0xffecc4, { bold: true });
      this.ink(x + w - 7, y + 13, `${nights} night${nights === 1 ? '' : 's'} played`, 6.5, 0xffd890, { origin: [1, 0], italic: true });
      FESTIVAL_FISH.filter((s) => s.festival === f.id).forEach((sp, k) => this.festivalCard(g, sp, x + k * (cw + gap), y + 29, cw, ch));
    });
  }

  private festivalCard(g: Phaser.GameObjects.Graphics, sp: SpeciesDef, x: number, y: number, w: number, h: number): void {
    const n = caughtOf(sp.id), known = n > 0, on = sp.id === this.festPick;
    g.fillStyle(on ? 0xf6e8c2 : 0xe2cc98, on ? 1 : 0.55).fillRect(x, y, w, h);
    g.lineStyle(1, on ? INK_RED : SEPIA, on ? 1 : 0.8).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.lineStyle(0.5, SEPIA, 0.6).strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
    const img = this.P(this.add.image(x + w / 2, y + 25, known ? fishTexture(sp.id) : silhouette(this, fishTexture(sp.id), SEPIA)).setDepth(3));
    img.setScale(img.frame.width * 1.5 <= w - 12 ? 1.5 : 1).setAlpha(known ? 1 : 0.55);
    this.ink(x + w / 2, y + 45, known ? sp.name : '???', known ? 7 : 8, known ? INK : INK_SOFT, { origin: [0.5, 0], bold: true });
    this.ink(x + w / 2, y + 55, known ? `Caught ×${n}` : 'Not caught yet', 6, known ? INK_RED : INK_FAINT, { origin: [0.5, 0], italic: true });
    this.P(this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).setDepth(4)).on('pointerdown', () => this.select(sp.id));
  }

  /** What a festival fish has where a species has its seals: the festival it follows. */
  private festivalNote(g: Phaser.GameObjects.Graphics, f: FestivalDef, x: number, y: number, w: number): void {
    g.fillStyle(FESTIVAL_INK[f.id].band, 1).fillRect(x, y, w, 40);
    g.lineStyle(0.75, 0xe8c070, 0.9).strokeRect(x + 1.5, y + 1.5, w - 3, 37);
    this.festoon(g, f.id, x + 4, y + 2, w - 8);
    this.ink(x + 7, y + 13, `Comes with the ${f.name}`, 7.5, 0xffecc4, { bold: true });
    this.ink(x + 7, y + 25, f.blurb, 6, 0xffd890, { italic: true, wrap: w - 14 });
  }

  /** A sagging string of paper lanterns, or of bunting for the surf. */
  private festoon(g: Phaser.GameObjects.Graphics, id: FestivalId, x: number, y: number, w: number): void {
    const swags = 4, colors = FESTIVAL_INK[id].string, sag = (t: number) => Math.round(Math.sin(((t * swags) % 1) * Math.PI) * 3);
    g.fillStyle(0xe8c890, 0.8);
    for (let i = 0; i < w; i++) g.fillRect(x + i, y + sag(i / w), 1, 0.5);
    const n = swags * 4;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, px = Math.round(x + t * w), py = y + sag(t), c = colors[i % colors.length];
      if (id === 'surf') { g.fillStyle(c, 1).fillTriangle(px - 2.5, py + 0.5, px + 2.5, py + 0.5, px, py + 5); continue; }
      g.fillStyle(c, 0.25).fillCircle(px, py + 3, 4.5);
      g.fillStyle(c, 1).fillRect(px - 1.5, py + 1, 3, 4).fillRect(px - 2, py + 1.5, 4, 3);
      g.fillStyle(0xfff6d8, 0.9).fillRect(px - 0.5, py + 2, 1, 2);
    }
  }

  // ------------------------------------------------------------------ Legendaries spread

  private legendSpread(): void {
    const g = this.P(this.add.graphics().setDepth(2));
    const landed = LEGENDARIES.filter((l) => caughtOf(l.id) > 0).length;
    this.ink(LP.x + 8, LP.y + 5, 'Legends of the Abyss', 10, INK_RED, { bold: true });
    this.ink(LP.x + LP.w - 8, LP.y + 8, `${landed} of ${LEGENDARIES.length} landed`, 6.5, INK_GOLD, { origin: [1, 0], italic: true, bold: true });
    this.inkRule(g, LP.x + 8, LP.y + 20, LP.w - 16, INK_RED);
    this.ink(RP.x + 10, RP.y + 5, state.day >= LEGENDARY.minDay ? 'Sonar pings in the deep…' : `Whispers say they rise from Day ${LEGENDARY.minDay}`, 7, INK_SOFT, { italic: true });
    this.inkRule(g, RP.x + 10, RP.y + 20, RP.w - 20, INK_RED);
    LEGENDARIES.forEach((l, i) => {
      const page = i < 2 ? LP : RP;
      this.trophyPlate(g, l, page.x + 8, page.y + 26 + (i % 2) * 103, page.w - 16, 98);
    });
  }

  /** Crimson-and-gold trophy plate; a Legendary wax seal is pressed on it once you've landed one. */
  private trophyPlate(g: Phaser.GameObjects.Graphics, l: SpeciesDef, x: number, y: number, w: number, h: number): void {
    const n = caughtOf(l.id);
    const st = statsOf(l.id);
    const got = n > 0;
    // Gold frame, crimson field, inner gold rule.
    g.fillStyle(0x7a5a14, 1).fillRect(x, y, w, h);
    g.fillStyle(0xd8a838, 1).fillRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle(0x5a0c12, 1).fillRect(x + 3, y + 3, w - 6, h - 6);
    g.fillStyle(0x7a1420, 1).fillRect(x + 4, y + 4, w - 8, (h - 8) * 0.55);
    g.lineStyle(0.5, 0xffd870, 0.8).strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
    // Corner studs.
    for (const [cx, cy] of [[x + 8, y + 8], [x + w - 8, y + 8], [x + 8, y + h - 8], [x + w - 8, y + h - 8]]) g.fillStyle(0xffe08a, 1).fillCircle(cx, cy, 1.5);
    const img = this.P(this.add.image(x + w / 2 - 12, y + 34, fishTexture(l.id)).setDepth(3));
    img.setScale(Math.min(2, Math.floor(Math.min((w - 70) / img.frame.width, 40 / img.frame.height) * 2) / 2 || 1));
    if (!got) img.setTexture(silhouette(this, fishTexture(l.id), 0x2a0608)).setAlpha(0.85);
    const name = got ? l.name : '? ? ?';
    this.ink(x + 11, y + 55, name, 9, 0xffe08a, { bold: true });
    this.ink(x + w - 11, y + 57, got ? money(l.price) : `${money(Math.floor(l.price / 100) * 100)}+`, 7, 0xffe08a, { origin: [1, 0], bold: true });
    if (got) {
      this.ink(x + 11, y + 68, `Landed ×${n} · heaviest ${kgText(st.maxWeightKg)} · fastest ${secText(st.fastestCatchSec)}`, 5.5, 0xf8d8c0, { wrap: w - 22 });
      this.ink(x + 11, y + 76, SPECIES_FLAVOR[l.id] ?? l.trait, 5.5, 0xe8b8a8, { italic: true, wrap: w - 22 });
    } else {
      this.ink(x + 11, y + 70, `${l.trait.replace('Legendary: ', '')}. A glowing silhouette near the Abyss floor, from Day ${LEGENDARY.minDay}.`, 5.5, 0xe8b8a8, { italic: true, wrap: w - 22 });
    }
    const have = state.journal.badges.includes(legendId(l.id));
    this.waxSeal(g, x + w - 24, y + 28, 15, have ? 'legend' : null, l.price);
    if (!have) this.ink(x + w - 24, y + 24, 'unsealed', 5, 0xc89a80, { origin: [0.5, 0], italic: true });
  }

  // ------------------------------------------------------------------ Records spread

  private recordsSpread(): void {
    const g = this.P(this.add.graphics().setDepth(2));
    const j = state.journal;
    if (this.showRegulars) this.regularsPage(g); else this.tallyPage(g);
    const other = this.ink(LP.x + LP.w - 8, LP.y + 7, this.showRegulars ? 'Your records ›' : 'Your regulars ›', 7.5, INK_RED, { origin: [1, 0], bold: true });
    other.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.turnRecords());
    this.P(this.deskPlate(PLATE.replays, 'Replay cutscenes', () => this.openReplays()));

    // Right page: the medal shelf.
    const x0 = RP.x + 10, w = RP.w - 20;
    const earned = JOURNAL_BADGES.filter((b) => j.badges.includes(b.id)).length;
    this.ink(x0, RP.y + 5, 'Medals & bounties', 10, INK, { bold: true });
    this.ink(x0 + w, RP.y + 8, `${earned}/${JOURNAL_BADGES.length} earned`, 6.5, INK_RED, { origin: [1, 0], italic: true });
    this.inkRule(g, x0, RP.y + 20, w);
    const per = 3, cw = w / per;
    EXTRA_BADGES.forEach((b, i) => {
      const have = j.badges.includes(b.id);
      const cx = x0 + cw * (i % per) + cw / 2, cy = RP.y + 46 + Math.floor(i / per) * 46;
      const { key, scale } = have ? badgeIconTexture(this, b.icon, 24) : { key: medalTexture(this, 'locked'), scale: 2 };
      const img = this.P(this.add.image(cx, cy, key).setScale(scale).setDepth(3));
      if (!have) img.setTint(0xb8a078);
      this.ink(cx, cy + 15, b.short, 6, have ? INK : INK_FAINT, { origin: [0.5, 0], bold: have });
      this.inspectable(img, b, have);
    });
    this.medalFrame = this.P(this.add.graphics().setDepth(3));
    const capY = RP.y + 150;
    this.inkRule(g, x0, capY - 4, w);
    this.caption = {
      title: this.ink(x0, capY, '', 7.5, INK, { bold: true }),
      cash: this.ink(x0 + w, capY, '', 7.5, INK_RED, { origin: [1, 0], bold: true }),
      detail: this.ink(x0, capY + 11, '', 6.5, INK_SOFT, { italic: true, wrap: w }),
    };
    this.setCaption(null, false);
    // Legendary seals in a row at the foot.
    this.ink(x0, RP.y + 186, 'Legendary seals', 7, INK_RED, { bold: true });
    LEGENDARIES.forEach((l, i) => {
      const have = j.badges.includes(legendId(l.id));
      this.waxSeal(g, x0 + 22 + i * 46, RP.y + 213, 10, have ? 'legend' : null, l.price);
    });
  }

  private tallyPage(g: Phaser.GameObjects.Graphics): void {
    const j = state.journal;
    this.ink(LP.x + 8, LP.y + 5, 'Captain’s Records', 10, INK, { bold: true });
    this.inkRule(g, LP.x + 8, LP.y + 20, LP.w - 16);
    const found = SPECIES.filter((s) => caughtOf(s.id) > 0).length;
    const legends = LEGENDARIES.filter((s) => caughtOf(s.id) > 0).length;
    const tallies: [string, string][] = [
      ['Fish caught', `${totalCaught()}`], ['Species logged', `${found}/${SPECIES.length}`],
      ['Legendaries', `${legends}/${LEGENDARIES.length}`], ['Days at sea', `${state.day}`],
      ['Perfect plates', `${j.perfectPlates}`], ['Top plate', money(j.bestPlate)],
    ];
    tallies.forEach(([k, v], i) => {
      const x = LP.x + 12 + (i % 2) * 94, y = LP.y + 26 + Math.floor(i / 2) * 25;
      this.ink(x, y, k, 6, INK_FAINT, { italic: true });
      this.ink(x, y + 7, v, 11, INK, { bold: true });
    });
    this.inkRule(g, LP.x + 8, LP.y + 104, LP.w - 16);
    this.ink(LP.x + 8, LP.y + 109, 'Record holders', 8, INK, { bold: true });
    const all = [...SPECIES, ...LEGENDARIES];
    const best = (key: 'maxWeightKg' | 'bestPlatePayout') => all.reduce<SpeciesDef | null>((b, s) => (statsOf(s.id)[key] > (b ? statsOf(b.id)[key] : 0) ? s : b), null);
    const fastest = all.reduce<SpeciesDef | null>((b, s) => {
      const t = statsOf(s.id).fastestCatchSec;
      return t > 0 && (!b || t < statsOf(b.id).fastestCatchSec) ? s : b;
    }, null);
    const heavy = best('maxWeightKg'), plate = best('bestPlatePayout');
    const holders: [string, SpeciesDef | null, string][] = [
      ['Heaviest catch', heavy, heavy ? kgText(statsOf(heavy.id).maxWeightKg) : ''],
      ['Quickest fight', fastest, fastest ? secText(statsOf(fastest.id).fastestCatchSec) : ''],
      ['Richest plate', plate, plate ? money(statsOf(plate.id).bestPlatePayout) : ''],
    ];
    holders.forEach(([k, sp, v], i) => {
      const y = LP.y + 124 + i * 34;
      g.fillStyle(0xe2cc98, 0.5).fillRect(LP.x + 10, y, LP.w - 20, 30);
      g.lineStyle(0.75, SEPIA, 0.9).strokeRect(LP.x + 10.5, y + 0.5, LP.w - 21, 29);
      if (sp) {
        const img = this.P(this.add.image(LP.x + 34, y + 15, fishTexture(sp.id)).setDepth(3));
        img.setScale(Math.min(1, 40 / img.frame.width, 24 / img.frame.height));
      }
      this.ink(LP.x + 62, y + 4, k, 6, INK_FAINT, { italic: true });
      this.ink(LP.x + 62, y + 13, sp ? sp.name : 'No record yet', 7.5, sp ? INK : INK_FAINT, { bold: !!sp });
      if (sp) this.ink(LP.x + LP.w - 14, y + 13, v, 7.5, INK_RED, { origin: [1, 0], bold: true });
    });
  }

  /** The six regulars, their ranks and the favorites found so far. */
  private regularsPage(g: Phaser.GameObjects.Graphics): void {
    this.ink(LP.x + 8, LP.y + 5, 'Your regulars', 10, INK, { bold: true });
    this.inkRule(g, LP.x + 8, LP.y + 20, LP.w - 16);
    REGULARS.forEach((r, i) => {
      const y = LP.y + 25 + i * 34, x = LP.x + 40, friend = state.regulars[r.id];
      const { points, found } = friend ?? { points: 0, found: [] };
      g.fillStyle(0xe2cc98, 0.5).fillRect(LP.x + 10, y, LP.w - 20, 31);
      g.lineStyle(0.75, SEPIA, 0.9).strokeRect(LP.x + 10.5, y + 0.5, LP.w - 21, 30);
      const key = `logbook-${r.id}`;
      if (!this.textures.exists(key)) addHiResTexture(this, key, portraitCanvas(r.id));
      const face = this.P(this.add.image(LP.x + 25, y + 18.5, key).setDepth(3));
      if (!friend) face.setTexture(silhouette(this, key, SEPIA)).setAlpha(0.55);
      this.ink(x, y + 2, friend ? r.name : '???', 7.5, friend ? INK : INK_SOFT, { bold: true });
      this.ink(LP.x + LP.w - 14, y + 3, rankName(rankOf(points)) ?? (friend ? 'New face' : 'Not met yet'), 6.5, INK_RED, { origin: [1, 0], italic: true });
      const known = (k: FavoriteKind, name: string) => (found.includes(k) ? name : '?');
      this.ink(x, y + 12, `Fish: ${known('fish', speciesById(r.fish).shortName)}   Fruit: ${known('fruit', fruitById(r.fruit).name)}`, 6, INK);
      this.ink(x, y + 20.5, `At the bar: ${known('drink', drinkName(r.drink))}`, 6, INK);
    });
  }

  private openReplays(): void {
    if (this.replays) return;
    const layer = mountSceneUi(this, 'nautical', 'pause-ui is-open'), list = replayList(this, () => this.closeReplays());
    layer.append(h('div', { class: 'scrim' }, list));
    this.replays = { layer, giveBack: openSheet({ step: 'replays.list', el: layer, scene: this, on: (e) => { if (e.id === 'back' && e.down) this.closeReplays(); } }) };
    list.querySelector('button')!.focus({ preventScroll: true });
  }
  private closeReplays(): void {
    const was = this.replays;
    this.replays = null;
    was?.layer.remove(); was?.giveBack();
  }

  private inspectable(obj: Phaser.GameObjects.Image, def: BadgeDef, have: boolean): void {
    const read = () => this.setCaption(def, have);
    this.medals.push({ x: obj.x, y: obj.y, read });
    obj.setInteractive({ useHandCursor: false });
    obj.on('pointerover', () => { this.medalPick = -1; this.medalFrame?.clear(); read(); });
    obj.on('pointerdown', read);
    obj.on('pointerout', () => { if (this.medalPick < 0) this.setCaption(null, false); });
  }

  private setCaption(def: BadgeDef | null, have: boolean): void {
    const c = this.caption;
    if (!c) return;
    if (!def) {
      c.title.setText(device.now === 'pad' ? 'Move to a medal to read it' : 'Point at a medal to read it').setColor(hexCss(INK_FAINT));
      c.cash.setText('');
      c.detail.setText('');
      return;
    }
    c.title.setText(def.title).setColor(hexCss(have ? INK : INK_FAINT));
    c.cash.setText(`+${money(def.cash)}`).setColor(hexCss(have ? INK_RED : INK_FAINT));
    c.detail.setText(def.detail);
  }

  // ------------------------------------------------------------------ Rivals spread

  private rivalsSpread(): void {
    const g = this.P(this.add.graphics().setDepth(2));
    this.ink(LP.x + 8, LP.y + 5, 'Rival restaurants', 10, INK, { bold: true });
    this.inkRule(g, LP.x + 8, LP.y + 20, LP.w - 16);
    RIVALS.forEach((rv, i) => {
      const y = LP.y + 26 + i * 50;
      const passed = state.rivalsPassed.includes(i);
      const theirs = state.rivalRatings[i] ?? rv.rating;
      g.fillStyle(passed ? 0xe8d8a8 : 0xe2cc98, passed ? 0.9 : 0.45).fillRect(LP.x + 10, y, LP.w - 20, 45);
      g.lineStyle(0.75, passed ? INK_RED : SEPIA, 0.9).strokeRect(LP.x + 10.5, y + 0.5, LP.w - 21, 44);
      const s = this.P(this.add.image(LP.x + 30, y + 22, stickerTexture(this, i)).setScale(3).setDepth(3));
      if (!passed) s.setTexture(silhouette(this, stickerTexture(this, i), SEPIA)).setAlpha(0.45);
      this.ink(LP.x + 52, y + 5, rv.name, rv.name.length > 22 ? 6.5 : 8, passed ? INK : INK_SOFT, { bold: true });
      this.ink(LP.x + 52, y + 17, `Rated ${theirs.toFixed(1)} ★`, 6.5, INK_SOFT, { italic: true });
      this.ink(LP.x + 52, y + 28, passed ? 'Passed. Sticker on your cooler.' : `Beat ${theirs.toFixed(1)} to earn its sticker`, 6, passed ? INK_RED : INK_FAINT, { italic: true });
    });

    // Right page: your spot.
    const x0 = RP.x + 10, w = RP.w - 20;
    this.ink(x0, RP.y + 5, 'Jay’s Beach Grill', 10, INK, { bold: true });
    this.inkRule(g, x0, RP.y + 20, w);
    this.ink(x0, RP.y + 26, 'Your rating', 6, INK_FAINT, { italic: true });
    this.ink(x0, RP.y + 33, `${state.rating.toFixed(1)} ★`, 16, INK_RED, { bold: true });
    const passed = state.rivalsPassed.length;
    this.ink(x0 + w, RP.y + 26, 'Stickers', 6, INK_FAINT, { italic: true, origin: [1, 0] });
    this.ink(x0 + w, RP.y + 33, `${passed}/${RIVALS.length}`, 16, INK, { bold: true, origin: [1, 0] });
    const next = RIVALS.map((r, i) => ({ r, i, theirs: state.rivalRatings[i] ?? r.rating }))
      .filter((o) => !state.rivalsPassed.includes(o.i)).sort((a, b) => a.theirs - b.theirs)[0];
    this.inkRule(g, x0, RP.y + 58, w);
    const gap = next ? next.theirs - state.rating : 0;
    this.ink(x0, RP.y + 64, !next ? 'Every rival passed. The harbor is yours.'
      : gap < 0 ? `Next to pass: ${next.r.name}. You're already rated higher; it counts at tonight's summary.`
        : `Next to pass: ${next.r.name}. You need more than ${next.theirs.toFixed(1)} stars (${(gap + 0.1).toFixed(1)} to go).`, 7, INK, { wrap: w });
    this.ink(x0, RP.y + 96, 'Perfect plates and happy guests lift your stars each night. Each rival you pass pays a small bounty and leaves its sticker on your cooler.', 6.5, INK_SOFT, { italic: true, wrap: w });
    // Ledger of the standings as a hand-ruled table.
    const rows = [{ name: 'You', v: state.rating, me: true }, ...RIVALS.map((r, i) => ({ name: r.name, v: state.rivalRatings[i] ?? r.rating, me: false }))].sort((a, b) => b.v - a.v);
    const ty = RP.y + 140;
    this.ink(x0, ty - 10, 'Tonight’s standings', 7, INK, { bold: true });
    rows.forEach((row, i) => {
      const y = ty + i * 14;
      g.lineStyle(0.5, SEPIA, 0.5).lineBetween(x0, y + 12, x0 + w, y + 12);
      this.ink(x0, y + 2, `${i + 1}.  ${row.name}`, 7, row.me ? INK_RED : INK, { bold: row.me });
      this.ink(x0 + w, y + 2, `${row.v.toFixed(1)} ★`, 7, row.me ? INK_RED : INK, { origin: [1, 0], bold: row.me });
    });
  }

  // ------------------------------------------------------------------ Trophies spread

  private trophySpread(): void {
    const g = this.P(this.add.graphics().setDepth(2)), frame = this.P(this.add.graphics().setDepth(4)), x0 = RP.x + 6, w = RP.w - 12;
    const won = TROPHIES.filter((t) => isWon(state, t.id)).length;
    this.ink(LP.x + 8, LP.y + 5, 'Trophy shelf', 10, INK, { bold: true });
    this.inkRule(g, LP.x + 6, LP.y + 20, LP.w - 12);
    this.ink(RP.x + RP.w - 8, RP.y + 8, `${won} of ${TROPHIES.length} won`, 6.5, INK_RED, { origin: [1, 0], italic: true });
    this.inkRule(g, x0, RP.y + 20, w);

    const row = PLAQUE.h + 1.5, foot = RP.y + RP.h - 24;
    this.plaques = [];
    for (const [page, groups] of [[LP, ['kitchen', 'sea']], [RP, ['places', 'harbor', 'friends']]] as const) {
      let y = page.y + 23;
      for (const id of groups) {
        this.ink(page.x + 8, y, TROPHY_GROUPS.find((t) => t.id === id)!.name, 6.5, INK_SOFT, { italic: true });
        y += 9;
        const shelf = TROPHIES.filter((t) => t.group === id);
        shelf.forEach((t, k) => this.plaque(t, page.x + 6 + (k % 2) * (PLAQUE.w + 2), y + Math.floor(k / 2) * row));
        y += Math.ceil(shelf.length / 2) * row;
      }
    }

    this.inkRule(g, x0, foot - 2, w);
    // The ribbon's end crosses the corner of the page.
    const name = this.ink(x0 + 13, foot + 1.5, '', 7.5, INK, { bold: true }), how = this.ink(x0 + 13, foot + 12, '', 6.5, INK_SOFT, { italic: true });
    const line = this.ink(x0 + w - 2, foot + 2, '', 6.5, INK_RED, { origin: [1, 0], bold: true });
    this.showTrophy = (i) => {
      this.trophyPick = i;
      const t = TROPHIES[i], { x, y } = this.plaques[i];
      frame.clear().lineStyle(1.5, INK_RED, 1).strokeRect(x - 0.75, y - 0.75, PLAQUE.w + 1.5, PLAQUE.h + 1.5);
      fit(name.setText(t.name), 100); fit(how.setText(t.how), w - 15); line.setText(trophyLine(state, t));
    };
    this.showTrophy(this.trophyPick);
  }

  private plaque(t: (typeof TROPHIES)[number], x: number, y: number): void {
    const i = this.plaques.length, won = isWon(state, t.id), room = PLAQUE.w - 22;
    this.plaques.push({ x, y });
    this.P(this.add.image(x, y, plaqueTexture(this, t.group, won, i)).setOrigin(0).setDepth(2));
    const name = fit(this.ink(x + 18, y + 1.5, t.name, 7, won ? 0x3c2406 : 0xf6e2bc, { bold: true }), room);
    const line = fit(this.ink(x + 18, y + 10.5, trophyLine(state, t), 6, won ? 0x4e3208 : 0xe6c898), room);
    if (!won) for (const o of [name, line]) o.setShadow(0, 1, '#3a2010', 0, false, true);
    const hit = this.P(this.add.zone(x, y, PLAQUE.w, PLAQUE.h).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(5));
    hit.on('pointerover', () => this.showTrophy(i));
    hit.on('pointerdown', () => this.showTrophy(i));
  }

  /** To the nearest plaque that way, across the spine too. */
  private moveTrophy(dir: readonly [number, number]): void {
    const i = nearest(this.plaques, this.trophyPick, dir);
    if (i < 0) return;
    audio.click();
    this.showTrophy(i);
  }

  /** The first press lands on the first medal. */
  private moveMedal(dir: readonly [number, number]): void {
    const i = this.medalPick < 0 ? 0 : nearest(this.medals, this.medalPick, dir);
    if (i < 0) return;
    audio.click();
    this.medalPick = i;
    this.medals[i].read();
    const { x, y } = this.medals[i];
    this.medalFrame?.clear().lineStyle(1.5, INK_RED, 1).strokeRoundedRect(x - 16, y - 18, 32, 32, 4);
  }

  private turnRecords(): void { this.showRegulars = !this.showRegulars; audio.click(); this.render(); }

  // ------------------------------------------------------------------ Album spread

  private albumSpread(): void {
    const g = this.P(this.add.graphics().setDepth(2));
    this.ink(LP.x + 8, LP.y + 5, 'Photo album', 10, INK, { bold: true });
    this.inkRule(g, LP.x + 8, LP.y + 20, LP.w - 16);
    this.inkRule(g, RP.x + 10, RP.y + 20, RP.w - 20);
    const count = this.ink(RP.x + RP.w - 10, RP.y + 8, '', 6.5, INK_RED, { origin: [1, 0], italic: true });
    this.album ??= new AlbumPage(this, state.oldBox, (text) => { if (!count.active) return; count.setText(text); this.showKeys(); });
  }

  // ------------------------------------------------------------------ book furniture

  private inkRule(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, color = SEPIA): void {
    g.fillStyle(color, 0.85).fillRect(x, y, w, 0.75);
    g.fillStyle(color, 0.45).fillRect(x, y + 1.75, w, 0.5);
  }

  /** An irregular wax seal with an embossed ring and a fish (or star) stamp. null = blank pressing. */
  private waxSeal(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, kind: keyof typeof SEAL_COLORS | null, seed: number): void {
    if (!kind) {
      // Faint ink circle where the seal will go.
      g.lineStyle(0.75, SEPIA, 0.6).strokeCircle(cx, cy, r - 1);
      for (let a = 0; a < 12; a++) { const t = (a / 12) * Math.PI * 2; g.fillStyle(SEPIA, 0.35).fillRect(cx + Math.cos(t) * (r - 3.5) - 0.25, cy + Math.sin(t) * (r - 3.5) - 0.25, 0.5, 0.5); }
      return;
    }
    const [base, dark, hi] = SEAL_COLORS[kind];
    // Blobby drips around the rim.
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 18; i++) {
      const t = (i / 18) * Math.PI * 2;
      const rr = r * (0.92 + hash(seed + i * 1.7) * 0.16);
      pts.push(new Phaser.Math.Vector2(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr));
    }
    g.fillStyle(0x000000, 0.25).fillPoints(pts.map((p) => new Phaser.Math.Vector2(p.x + 0.8, p.y + 1.2)), true);
    g.fillStyle(dark, 1).fillPoints(pts, true);
    g.fillStyle(base, 1).fillCircle(cx, cy, r * 0.78);
    g.lineStyle(1, dark, 0.9).strokeCircle(cx, cy, r * 0.62);
    g.lineStyle(0.5, hi, 0.7).strokeCircle(cx - 0.4, cy - 0.4, r * 0.62);
    // Stamp: a little fish in relief (a star for legendary).
    if (kind === 'legend') {
      const s = r * 0.42;
      const star: Phaser.Math.Vector2[] = [];
      for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + (i / 10) * Math.PI * 2; const rr = i % 2 ? s * 0.45 : s; star.push(new Phaser.Math.Vector2(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr)); }
      g.fillStyle(0xffd870, 1).fillPoints(star, true);
    } else {
      const s = r * 0.3;
      g.fillStyle(dark, 1).fillEllipse(cx - s * 0.2, cy, s * 2.4, s * 1.3);
      g.fillTriangle(cx + s * 0.9, cy, cx + s * 1.6, cy - s * 0.7, cx + s * 1.6, cy + s * 0.7);
      g.fillStyle(hi, 0.8).fillCircle(cx - s * 0.8, cy - s * 0.15, 0.6);
    }
    g.fillStyle(hi, 0.55).fillEllipse(cx - r * 0.35, cy - r * 0.45, r * 0.5, r * 0.25);
  }

  /** A brass plate to press, on the desk below the book. */
  private deskPlate({ x, w }: { x: number; w: number }, label: string, press: () => void): Phaser.GameObjects.Container {
    const g = this.add.graphics(), words = this.add.text(w / 2, PLATE.h / 2, label, this.font(8, INK, { bold: true })).setOrigin(0.5);
    this.brassPlate(g, 0, 0, w, PLATE.h);
    const zone = this.add.zone(w / 2, PLATE.h / 2, w, PLATE.h).setInteractive({ useHandCursor: true }).on('pointerdown', press);
    return asHud(this.add.container(x, PLATE.y, [g, words, zone]).setDepth(6));
  }

  private brassPlate(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 1, y + 1.5, w, h, 3);
    g.fillStyle(0x8a6a2a, 1).fillRoundedRect(x, y, w, h, 3);
    g.fillStyle(0xe8c070, 1).fillRoundedRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, 2.5);
    g.fillStyle(0xfff0c0, 0.6).fillRect(x + 2, y + 1.25, w - 4, 1);
  }

  /** Crimson ribbon bookmark draped from the top of the spine over the right page and off the bottom. */
  private drawRibbon(): void {
    const g = this.add.graphics().setDepth(5);
    const x = SPINE_X + 2; // lies in the gutter so it never covers the ink
    for (let y = BOOK.y - 2; y < BOOK.y + BOOK.h + 8; y++) {
      const sway = Math.round(Math.sin(y * 0.03) * 1.5 + (y > BOOK.y + BOOK.h - 30 ? (y - (BOOK.y + BOOK.h - 30)) * 0.35 : 0));
      g.fillStyle(0x8a1420, 0.92).fillRect(x + sway, y, 5, 1);
      g.fillStyle(0xc8323a, 0.9).fillRect(x + sway + 1, y, 2, 1);
    }
    const ey = BOOK.y + BOOK.h + 8, ex = x + Math.round(Math.sin(ey * 0.03) * 1.5 + 38 * 0.35);
    g.fillStyle(0x8a1420).fillTriangle(ex, ey, ex + 5, ey, ex, ey + 4).fillTriangle(ex + 5, ey, ex + 5, ey + 4, ex, ey);
  }

  /** Leather tabs sticking out of the right edge of the book; the open one is lifted and lighter. */
  private drawTabs(): void {
    this.tabObjs.forEach((o) => o.destroy());
    this.tabObjs = [];
    const g = this.add.graphics().setDepth(1);
    this.tabObjs.push(g);
    const leathers = [0x6a3a1e, 0x7a1e22, 0x3e4a2a, 0x2a3a5a, 0x8a5416, 0x2c5a56, 0x5c3a56];
    TABS.forEach(([t, label], i) => {
      const on = t === this.tab;
      const x = BOOK.x + BOOK.w - 2, y = BOOK.y + 7 + i * 33.5, w = on ? 26 : 22, h = 32.5;
      const c = leathers[i];
      g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 1, y + 1.5, w, h, { tl: 0, bl: 0, tr: 5, br: 5 });
      g.fillStyle(c, 1).fillRoundedRect(x, y, w, h, { tl: 0, bl: 0, tr: 5, br: 5 });
      g.fillStyle(0xffffff, on ? 0.18 : 0.08).fillRect(x, y + 1, w - 3, 2);
      // Stitching.
      for (let k = 3; k < h - 2; k += 3) g.fillStyle(0xe8c890, on ? 0.9 : 0.55).fillRect(x + w - 4, y + k, 0.75, 1.5);
      const txt = this.add.text(x + w / 2 - 1, y + h / 2, label, this.font(label.length > 9 ? 4.6 : label.length > 8 ? 5.2 : label.length > 7 ? 5.6 : 6.6, on ? 0xfff0d0 : 0xd8b890, { bold: on }))
        .setOrigin(0.5).setAngle(90).setDepth(2);
      this.tabObjs.push(txt);
      const z = this.add.zone(x + w / 2, y + h / 2, w, h).setInteractive({ useHandCursor: true }).setDepth(2);
      z.on('pointerdown', () => this.setTab(t));
      this.tabObjs.push(z);
    });
  }

  /** Desk + book are painted once per session into canvas textures (pixel-exact, dithered). */
  private ensureTextures(): void {
    if (!this.textures.exists('logbook-desk')) {
      const tex = this.textures.createCanvas('logbook-desk', GAME_WIDTH, GAME_HEIGHT)!;
      const ctx = tex.getContext();
      const img = ctx.createImageData(GAME_WIDTH, GAME_HEIGHT);
      // Dark walnut planks running across, with grain streaks, seams and a warm lamp pool top-left.
      for (let y = 0; y < GAME_HEIGHT; y++) {
        const plank = Math.floor(y / 34);
        for (let x = 0; x < GAME_WIDTH; x++) {
          const grain = Math.sin(x * 0.045 + plank * 7 + Math.sin(x * 0.011 + plank) * 4 + y * 0.32) * 0.5 + 0.5;
          const lamp = Math.max(0, 1 - Math.hypot(x - 70, y - 40) / 320);
          let v = 0.16 + grain * 0.07 + lamp * 0.22 + (hash(plank * 13.1) - 0.5) * 0.05;
          if (y % 34 === 0) v *= 0.45;
          v += (bayer(x, y) - 0.5) * 0.03;
          const k = (y * GAME_WIDTH + x) * 4;
          img.data[k] = Math.min(255, v * 330); img.data[k + 1] = Math.min(255, v * 210); img.data[k + 2] = Math.min(255, v * 130); img.data[k + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      tex.refresh();
    }
    if (this.textures.exists('logbook-book')) return;
    const tex = this.textures.createCanvas('logbook-book', GAME_WIDTH, GAME_HEIGHT)!;
    const ctx = tex.getContext();
    const B = BOOK;
    // Shadow under the book.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(B.x + 3, B.y + 4, B.w, B.h);
    // Leather cover with darker worn edges and a stitched border.
    const img = ctx.createImageData(B.w, B.h);
    for (let y = 0; y < B.h; y++) for (let x = 0; x < B.w; x++) {
      const edge = Math.min(x, y, B.w - 1 - x, B.h - 1 - y);
      const wear = edge < 6 ? (6 - edge) / 6 : 0;
      const n = hash(x * 3.1 + y * 7.7) * 0.12 + (bayer(x, y) - 0.5) * 0.06;
      const v = 0.62 - wear * 0.3 + n;
      const k = (y * B.w + x) * 4;
      img.data[k] = 120 * v + 20; img.data[k + 1] = 62 * v + 10; img.data[k + 2] = 34 * v + 8; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, B.x, B.y);
    ctx.fillStyle = 'rgba(232,200,144,0.55)';
    for (let x = B.x + 5; x < B.x + B.w - 5; x += 4) { ctx.fillRect(x, B.y + 3, 2, 1); ctx.fillRect(x, B.y + B.h - 4, 2, 1); }
    for (let y = B.y + 5; y < B.y + B.h - 5; y += 4) { ctx.fillRect(B.x + 3, y, 1, 2); ctx.fillRect(B.x + B.w - 4, y, 1, 2); }
    // Two parchment pages: aged color, fibers, foxing spots, darker worn edges, curl toward the spine.
    const page = (P: { x: number; y: number; w: number; h: number }, left: boolean) => {
      const pi = ctx.createImageData(P.w + 3, P.h);
      for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w + 3; x++) {
        const px = left ? x : x - 3;
        const toSpine = left ? (P.w + 3 - x) : x;
        const edgeDist = Math.min(left ? x : P.w + 3 - x, y, P.h - 1 - y);
        let v = 1;
        v -= Math.max(0, (8 - edgeDist) / 8) * 0.18; // worn outer edges
        v -= Math.max(0, (14 - toSpine) / 14) * 0.28; // gutter shadow
        v += (hash(px * 1.3 + y * 17.9) - 0.5) * 0.05; // fibers
        v += (bayer(x, y) - 0.5) * 0.04;
        const fox = hash(Math.floor(px / 9) * 7.3 + Math.floor(y / 9) * 3.1);
        if (fox > 0.965 && Math.hypot((px % 9) - 4, (y % 9) - 4) < 3) v -= 0.07;
        const r = 236 * v, gg = 220 * v, b = 176 * v;
        const k = (y * (P.w + 3) + x) * 4;
        pi.data[k] = r; pi.data[k + 1] = gg; pi.data[k + 2] = b; pi.data[k + 3] = 255;
      }
      ctx.putImageData(pi, left ? P.x - 3 : P.x, P.y);
      // Page stack lines on the outer edge.
      ctx.fillStyle = 'rgba(160,130,90,0.8)';
      const ex = left ? P.x - 5 : P.x + P.w + 3;
      for (let i = 0; i < 3; i++) ctx.fillRect(ex + (left ? -i : i), P.y + 2 + i, 1, P.h - 4 - i * 2);
    };
    page(LP, true);
    page(RP, false);
    // Stitched spine.
    ctx.fillStyle = 'rgba(70,40,20,0.55)'; ctx.fillRect(SPINE_X - 1, LP.y, 3, LP.h);
    ctx.fillStyle = 'rgba(120,80,40,0.9)';
    for (let y = LP.y + 4; y < LP.y + LP.h - 4; y += 6) ctx.fillRect(SPINE_X, y, 1, 3);
    // Faint compass-rose watermark under the right page text.
    const cx = RP.x + RP.w / 2 + 10, cy = RP.y + RP.h / 2 + 30, R = 58;
    ctx.fillStyle = 'rgba(120,90,50,0.08)';
    for (let a = 0; a < 360; a += 1.5) {
      const t = (a * Math.PI) / 180;
      ctx.fillRect(Math.round(cx + Math.cos(t) * R), Math.round(cy + Math.sin(t) * R), 1, 1);
      ctx.fillRect(Math.round(cx + Math.cos(t) * (R - 5)), Math.round(cy + Math.sin(t) * (R - 5)), 1, 1);
    }
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const len = i % 4 === 0 ? R : i % 2 === 0 ? R * 0.7 : R * 0.45;
      const wid = i % 4 === 0 ? 7 : 4;
      for (let s = 0; s < len; s++) {
        const half = Math.max(0, wid * (1 - s / len));
        for (let q = -half; q <= half; q += 1) {
          const nx = -Math.sin(t), ny = Math.cos(t);
          ctx.fillRect(Math.round(cx + Math.cos(t) * s + nx * q), Math.round(cy + Math.sin(t) * s + ny * q), 1, 1);
        }
      }
    }
    tex.refresh();
  }
}
