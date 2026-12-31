// Fishing HUD in HTML "Nautical Sea-Glass" (theme-nautical), drawn at native DPI over the canvas.
//
//   top      Day + clock, sea condition and any weather event (left) · Cravings with fish icons and gold T# ×2 chips
//            (center) · cooler fill (right). A CSS grid with a container query: when the three
//            don't fit on one row (big UI Scale, narrow canvas) the cravings drop to their own row.
//   middle   left: the depth-tier tag for where the hook is (or the view, when it's up).
//            right: the brass depth finder, five water bands and a live golden marker.
//   bottom   hint in the center, End day (early) on the right; the left is kept clear for
//            PauseMenu's round pause button.
//
// Plus the screen-fixed moments: the morning's Gazette, the Day 1 controls card, catch / snap
// toasts and the end-of-day card. Only real controls (End day, the morning card) take the
// pointer, so canvas fishing passes straight through everything else. The scene owns the logic;
// this file only shows what it is told, and touches the DOM only when a value changes.
import type Phaser from 'phaser';
import { CRAVING_MULTIPLIER, FISH, FISH_TIERS, fishTexture, speciesById, speciesOfTier, type FishTier } from '../../config/fishData';
import type { GazetteState } from '../../config/gazetteData';
import type { RegularId } from '../../config/regularsData';
import { CRAVINGS_UNLOCK_DAY, state } from '../../state/GameState';
import { longerDayNews } from '../../systems/DayClock';
import { festivalBadge } from '../festival/badge';
import { cupNews } from '../../systems/VolleyballCup';
import { ballIcon } from '../volleyball/ballArt';
import { festivalNews } from '../../systems/Festivals';
import { forecast, trendingLine } from '../../systems/Gazette';
import { portraitCanvas } from '../regulars/regularArt';
import { gazetteCard } from './gazette';
import { padTag, prompt, swap } from './prompts';
import { sheetFoot } from './sheetFoot';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './fishingHud.css';

/** What the bottom of the screen explains, or '' for nothing. */
export type FishingHint = 'ready' | 'full' | 'sinking' | 'reeling' | '';

export interface FishingHudFrame {
  /** Seconds left on the clock, or null on a day that has none. */
  timeLeft: number | null;
  caught: number;
  slots: number;
  capacity: number;
  /** Tier to name in the side tag (hook tier when underwater, otherwise the tier in view). */
  tier: FishTier;
  /** Hook depth in metres, or null when the hook is up. */
  depthM: number | null;
  /** Hook position down the five bands, 0..1, or null when the hook is up. */
  depthFrac: number | null;
  hint: FishingHint;
  endEnabled: boolean;
  endVisible: boolean;
  /** Weather on its way or under way, or null on a clear sky. */
  weather: { name: string; color: number; label: string } | null;
}

/** A button inside a sentence that only shows with the pad in hand. */
const padKey = (p: Parameters<typeof prompt>[0]) => prompt(p, { key: '', read: true });
const HINTS: Record<Exclude<FishingHint, ''>, () => (Node | string)[]> = {
  full: () => ['The boat is full. Head in whenever you like.'],
  ready: () => [swap(['Hold Space or the mouse to drop the hook'], ['Hold ', padKey('fishing.sea/drop'), ' to drop the hook'])],
  sinking: () => [swap(['Steer with A/D or the mouse. Let go to reel up.'], ['Steer with ', padKey('fishing.sea/stick'), '. Let go to reel up.'])],
  reeling: () => ['Reeling up. Steer into a fish to snag it, or hold to drop again.'],
};

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export class FishingHud {
  private layer: HTMLElement;
  private icons = new Map<number, string>();
  private last: Record<string, string> = {};
  private els!: {
    clock: HTMLElement; dayPill: HTMLElement; cooler: HTMLElement; coolerPill: HTMLElement;
    weather: HTMLElement; weatherDot: HTMLElement; weatherName: HTMLElement; weatherTime: HTMLElement;
    tag: HTMLElement; tagName: HTMLElement; tagDepth: HTMLElement; tagCrave: HTMLElement;
    finder: HTMLElement; marker: HTMLElement; hint: HTMLElement; end: HTMLButtonElement; endLabel: HTMLElement;
  };
  private toastHost: HTMLElement;
  private briefing: HTMLElement | null = null;
  private day1: HTMLElement | null = null;

  constructor(private scene: Phaser.Scene, onEndDay: () => void) {
    this.layer = mountSceneUi(scene, 'nautical', 'fishing-hud');
    this.toastHost = h('div', { class: 'fh-toasts', 'aria-live': 'polite' });
    this.build(onEndDay);
  }

  /** Data URL of a fish texture so DOM icons show the real pixel art. */
  private fishIcon(tier: number): string {
    let url = this.icons.get(tier);
    if (!url) {
      url = this.scene.textures.getBase64(`fish-${tier}`) as string;
      this.icons.set(tier, url);
    }
    return url;
  }

  private build(onEndDay: () => void) {
    const sea = state.sea;
    const clock = h('span', { class: 'fh-clock' });
    const dayPill = h('div', { class: 'glass glass-pill fh-day' }, h('span', { class: 'fh-day__label' }, `Day ${state.day}`), h('span', { class: 'fh-sep', 'aria-hidden': 'true' }), clock);
    const seaDot = h('span', { class: 'fh-dot' });
    seaDot.style.setProperty('--dot', hex(sea.color));
    const seaPill = h('div', { class: 'glass glass-pill fh-sea', title: sea.blurb }, seaDot, sea.name);
    const weatherDot = h('span', { class: 'fh-dot' });
    const weatherName = h('span', { class: 'fh-weather__name' });
    const weatherTime = h('span', { class: 'fh-weather__time' });
    const weather = h('div', { class: 'glass glass-pill fh-sea fh-weather' }, weatherDot, weatherName, weatherTime);
    weather.hidden = true;

    const chips = state.cravings.map((tier) =>
      h('span', { class: 'fh-chip' }, h('img', { class: `fh-fish fh-fish--t${tier}`, src: this.fishIcon(tier), alt: '' }), `T${tier} ×${CRAVING_MULTIPLIER}`));
    // Days 1-5 have no Taste of the Day: the pill stays out of the top bar until Day 6 (v0.4).
    const cravings = state.cravings.length
      ? h('div', { class: 'glass glass-pill fh-cravings' }, h('span', { class: 'fh-cravings__label' }, 'Taste of the Day'), ...chips)
      : h('div', { class: 'fh-cravings fh-cravings--none', 'aria-hidden': 'true' });

    const cooler = h('span', {});
    const coolerPill = h('div', { class: 'glass glass-pill fh-cooler' }, coolerIcon(), cooler);

    // Side tag: zone and tier, depth in metres while the hook is down, gold ×2 when craved.
    const tagName = h('span', { class: 'fh-tag__name' });
    const tagDepth = h('span', { class: 'fh-tag__depth' });
    const tagCrave = h('span', { class: 'fh-tag__crave' }, `×${CRAVING_MULTIPLIER}`);
    const tag = h('div', { class: 'glass fh-tag' }, tagName, tagDepth, tagCrave);

    // Depth finder: brass bezel around five water bands; craved bands get a gold pip.
    const bands = FISH_TIERS.map((tier) => h('div', { class: `fh-band fh-band--t${tier}${state.isCraving(tier) ? ' is-craving' : ''}`, title: `${FISH[tier].zone} · Tier ${tier}` },
      h('span', { class: 'fh-band__num' }, String(tier))));
    const marker = h('div', { class: 'fh-marker' });
    const finder = h('div', { class: 'fh-finder', role: 'img', 'aria-label': 'Hook depth' }, h('div', { class: 'fh-finder__tube' }, ...bands, marker));

    const hint = h('div', { class: 'glass glass-pill fh-hint' });
    const endLabel = h('span', { class: 'fh-end__label' }, 'End day early');
    const end = glassButton([endLabel, padTag('fishing.sea/endDay')], onEndDay, { variant: 'glass', class: 'fh-end' });

    this.layer.append(
      h('div', { class: 'fh-top' },
        h('div', { class: 'fh-left' }, dayPill, seaPill, weather),
        cravings,
        h('div', { class: 'fh-right' }, coolerPill)),
      h('div', { class: 'fh-mid' }, tag, finder),
      h('div', { class: 'fh-bottom' }, h('div', { class: 'fh-hint-slot' }, hint), end),
      this.toastHost);
    this.els = { clock, dayPill, cooler, coolerPill, weather, weatherDot, weatherName, weatherTime, tag, tagName, tagDepth, tagCrave, finder, marker, hint, end, endLabel };
  }

  /** Set a value only when it changed. */
  private diff(key: string, value: string, apply: () => void) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    apply();
  }

  update(f: FishingHudFrame): void {
    const e = this.els;
    this.diff('open', String(f.timeLeft === null), () => {
      e.dayPill.classList.toggle('is-open', f.timeLeft === null);
      e.endLabel.textContent = f.timeLeft === null ? 'End day' : 'End day early';
    });
    const t = Math.max(0, Math.ceil(f.timeLeft ?? Infinity));
    const clock = f.timeLeft === null ? '' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    this.diff('clock', clock, () => { e.clock.textContent = clock; });
    this.diff('low', String(t <= 10), () => e.dayPill.classList.toggle('is-low', t <= 10));

    const cool = `${f.caught} fish · ${f.slots}/${f.capacity} slots`;
    this.diff('cooler', cool, () => { e.cooler.textContent = cool; });
    const over = f.slots > f.capacity;
    this.diff('over', String(over), () => e.coolerPill.classList.toggle('is-over', over));

    const zone = `${FISH[f.tier].zone} · Tier ${f.tier}`;
    this.diff('tag', zone, () => { e.tagName.textContent = zone; });
    const crave = state.isCraving(f.tier);
    this.diff('tagCrave', String(crave), () => e.tag.classList.toggle('is-craving', crave));
    const depth = f.depthM === null ? '' : `${f.depthM} m`;
    this.diff('depth', depth, () => { e.tagDepth.textContent = depth; e.tagDepth.hidden = !depth; });

    const down = f.depthFrac !== null;
    this.diff('down', String(down), () => e.finder.classList.toggle('is-down', down));
    const frac = (f.depthFrac ?? 0).toFixed(3);
    this.diff('frac', frac, () => e.marker.style.setProperty('--d', frac));

    const w = f.weather;
    this.diff('weather', w ? `${w.name}|${w.color}` : '', () => {
      e.weather.hidden = !w;
      if (!w) return;
      e.weatherName.textContent = w.name;
      e.weatherDot.style.setProperty('--dot', hex(w.color));
    });
    this.diff('weatherTime', w?.label ?? '', () => { e.weatherTime.textContent = w?.label ?? ''; });

    this.diff('hint', f.hint, () => { e.hint.replaceChildren(...(f.hint ? HINTS[f.hint]() : [])); e.hint.hidden = !f.hint; });
    this.diff('endOn', String(f.endEnabled), () => { e.end.disabled = !f.endEnabled; });
    this.diff('endVis', String(f.endVisible), () => { e.end.hidden = !f.endVisible; });
  }

  // ---------- briefing ----------
  /** The morning card: the Gazette, or How to Fish on Day 1. Its button (or the key, handled by the scene) heads out. */
  showBriefing(paper: GazetteState | null, rumor: { id: RegularId; text: string } | null, onGo: () => void): void {
    if (!paper) { this.showTutorial(onGo); return; }
    const rows = state.cravings.map((tier) => h('li', { class: 'fh-brief__crave' },
      h('span', { class: 'fh-brief__fishwell' }, h('img', { class: `fh-fish fh-fish--t${tier}`, src: this.fishIcon(tier), alt: '' })),
      h('span', { class: 'fh-brief__cravetext' },
        h('b', {}, `${FISH[tier].group} · Tier ${tier}`),
        h('span', {}, speciesOfTier(tier).map((sp) => sp.shortName).join(', '))),
      h('span', { class: 'fh-chip' }, `×${CRAVING_MULTIPLIER} pay`)));
    const { sea, seaText, weather } = forecast(state), hot = paper.trending ? speciesById(paper.trending) : null, fest = festivalNews(state.day), cup = cupNews(state.day);
    const scrim = h('div', { class: 'fh-scrim ui-interactive' }, gazetteCard({
      day: paper.day, headline: paper.headline, buzz: paper.buzz, news: longerDayNews(state.day),
      festival: fest && { badge: festivalBadge(fest.festival.def.id, fest.festival.season), text: fest.text },
      cup: cup === null ? null : { badge: ballIcon(0), text: cup },
      forecast: { sea: sea.name, color: hex(sea.color), seaText, weather },
      taste: this.tasteOfTheDay(rows),
      trending: hot && { name: hot.name, icon: this.scene.textures.getBase64(fishTexture(hot.id)), line: trendingLine(state).replace('{fish}', hot.name) },
      regular: rumor && { portrait: portraitCanvas(rumor.id).toDataURL(), rumor: rumor.text },
    }, onGo));
    this.layer.append(scrim);
    this.briefing = scrim;
  }

  /**
   * v0.5 Day 1 morning: a How to Fish card in place of the usual briefing. Only its button (or the key,
   * handled by the scene) heads out, so a stray click can't skip it before it's read.
   */
  private showTutorial(onGo: () => void): void {
    const sea = state.sea;
    const dot = h('span', { class: 'fh-dot' });
    dot.style.setProperty('--dot', hex(sea.color));
    type Shown = Parameters<typeof prompt>[0];
    const key = (p: Shown, k?: string) => prompt(p, { class: 'fh-key', read: true, key: k });
    // Whole sentences, so each version breaks its lines by itself.
    const either = (keys: (Node | string)[], pad: (Node | string)[]) => { const s = swap(keys, pad); s.classList.add('fh-tut__swap'); return s; };
    const step = (n: number, title: string, ...body: (string | HTMLElement)[]) => h('li', { class: 'fh-tut__step' },
      h('span', { class: 'fh-tut__num', 'aria-hidden': 'true' }, String(n)),
      h('div', { class: 'fh-tut__text' }, h('b', {}, title), h('p', {}, ...body)));
    const go = glassButton('Got it \u2014 Cast Out!', onGo, { variant: 'primary', class: 'fh-tut__go' });
    const card = h('div', { class: 'glass fh-brief fh-tut', role: 'dialog', 'aria-label': 'How to fish' },
      h('span', { class: 'fh-tut__eyebrow' }, dot, `Day 1 morning \u00b7 ${sea.name}`),
      h('h2', {}, 'How to Fish'),
      h('ol', { class: 'fh-tut__steps' },
        step(1, 'Drop the Line', either(
          ['Hold ', key('fishing.sea/drop'), ' or ', key('fishing.sea/drop', 'Left Click'), ' to sink your hook deeper. Bigger, rarer fish live deeper.'],
          ['Hold ', padKey('fishing.sea/drop'), ' to sink your hook deeper. Bigger, rarer fish live deeper.'])),
        step(2, 'Hook a Fish', either(
          ['Steer with ', key('fishing.sea/stick', 'Mouse'), ' or ', key('fishing.sea/left', 'A / D'), ', then release to reel up and snag a fish.'],
          ['Steer with ', padKey('fishing.sea/stick'), ', then release to reel up and snag a fish.'])),
        step(3, 'Reel & Tug', 'Keep the marker inside the green bar to pull the fish up. Pop glowing ', h('b', { class: 'fh-tut__bubble' }, 'Tug Bubbles'),
          ' as the ring tightens for huge ', h('b', { class: 'fh-tut__mult' }, '2\u00d7'), ', ', h('b', { class: 'fh-tut__mult' }, '2.5\u00d7'), ' and ', h('b', { class: 'fh-tut__mult' }, '3\u00d7'), ' pull boosts!')),
      h('p', { class: 'fh-brief__gear fh-tut__gear' }, `${state.boat.name} \u00b7 ${state.capacity}-slot ${state.boat.cooler} \u00b7 ${state.rod.name}`),
      sheetFoot(null, go));
    const scrim = h('div', { class: 'fh-scrim fh-scrim--tut ui-interactive' }, card);
    this.layer.append(scrim);
    this.briefing = scrim;
    requestAnimationFrame(() => go.focus({ preventScroll: true }));
  }

  /** The briefing's Taste of the Day block: a cozy countdown on Days 1-5, a celebration on Day 6. */
  private tasteOfTheDay(rows: HTMLElement[]): HTMLElement[] {
    const day = state.day;
    if (day < CRAVINGS_UNLOCK_DAY) {
      return [h('div', { class: 'fh-brief__newtown' },
        h('span', { class: 'fh-brief__newtown-icon', 'aria-hidden': 'true' }, '☕'),
        h('span', {}, h('b', {}, `New in town · Day ${day}/${CRAVINGS_UNLOCK_DAY - 1}`),
          ` — serve regulars to unlock Taste of the Day (${CRAVING_MULTIPLIER}×) on Day ${CRAVINGS_UNLOCK_DAY}!`))];
    }
    const out: HTMLElement[] = [];
    if (day === CRAVINGS_UNLOCK_DAY) {
      out.push(h('div', { class: 'fh-brief__unlock', role: 'status' },
        h('span', { class: 'fh-brief__unlock-icon', 'aria-hidden': 'true' }, '🎉'),
        h('span', {}, h('b', {}, 'Word is spreading!'), ` Regulars now request a Taste of the Day (${CRAVING_MULTIPLIER}× bonus)!`)));
    } else {
      // Not under the unlock banner, which already says what it pays: Day 6 has the longest card, and it has to fit at every UI Scale.
      out.push(h('h3', {}, `Taste of the Day pays ${CRAVING_MULTIPLIER}×`));
    }
    out.push(h('ul', { class: 'fh-brief__list' }, ...rows));
    return out;
  }

  /** The Gazette while it is up. */
  get paper(): HTMLElement | null { return this.briefing?.querySelector('.gazette') ?? null; }

  /** One more pill under the sea and the weather. */
  addPill(el: HTMLElement): void { this.layer.querySelector('.fh-left')?.append(el); }

  hideBriefing(): void {
    const b = this.briefing;
    if (!b) return;
    this.briefing = null;
    b.classList.add('is-leaving');
    window.setTimeout(() => b.remove(), 220);
  }

  // ---------- Day 1 controls card ----------
  showDay1Hint(): void {
    this.day1?.remove();
    // v0.4: one hint pill at a time. The Day 1 controls card takes the hint pill's place while it shows.
    this.day1 = h('div', { class: 'glass fh-day1' },
      h('span', {}, swap([h('b', {}, 'Hold Space'), ' or click to drop'], [h('b', {}, 'Hold'), padKey('fishing.sea/drop'), 'to drop'])),
      h('span', {}, swap([h('b', {}, 'Mouse'), ' or ', h('b', {}, 'A/D'), ' to steer'], [padKey('fishing.sea/stick'), 'to steer'])),
      h('span', {}, h('b', {}, 'Let go'), ' to reel and snag'));
    this.layer.querySelector('.fh-hint-slot')?.append(this.day1);
    this.els.hint.classList.add('is-covered');
  }

  hideDay1Hint(): void {
    const d = this.day1;
    if (!d) return;
    this.day1 = null;
    d.classList.add('is-leaving');
    window.setTimeout(() => { d.remove(); if (!this.day1) this.els.hint.classList.remove('is-covered'); }, 420);
  }

  // ---------- toasts + end card ----------
  /** Catch / snap callout under the top bar. */
  toast(msg: string, kind: 'catch' | 'craving' | 'snap'): void {
    const el = h('div', { class: `fh-toast fh-toast--${kind}${kind === 'catch' ? ' glass' : ''}` }, msg);
    this.toastHost.append(el);
    el.addEventListener('animationend', () => el.remove());
    while (this.toastHost.childElementCount > 3) this.toastHost.firstElementChild?.remove();
  }

  showEndCard(title: string, detail: string): void {
    this.layer.classList.add('is-over');
    this.layer.append(h('div', { class: 'glass fh-endcard', role: 'status' }, h('h2', {}, title), h('p', {}, detail)));
  }
}

function coolerIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'fh-cooler__icon');
  svg.setAttribute('aria-hidden', 'true');
  const body = document.createElementNS(ns, 'rect');
  Object.entries({ x: '3', y: '8', width: '18', height: '12', rx: '2.5', fill: 'currentColor', opacity: '0.9' }).forEach(([k, v]) => body.setAttribute(k, v));
  const lid = document.createElementNS(ns, 'rect');
  Object.entries({ x: '2', y: '5', width: '20', height: '4', rx: '1.6', fill: 'currentColor' }).forEach(([k, v]) => lid.setAttribute(k, v));
  const handle = document.createElementNS(ns, 'path');
  Object.entries({ d: 'M9 5V3.6h6V5', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }).forEach(([k, v]) => handle.setAttribute(k, v));
  svg.append(body, lid, handle);
  return svg;
}
