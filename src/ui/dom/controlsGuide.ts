// The Controls guide: every step of controlsData.ts, a tab for each part of the game, drawn for the device in your hands.
import { bindingOf, GUIDE, keyName, STEPS, type ActionId, type Binding, type PadInput, type StepId } from '../../config/controlsData';
import { sailedHome } from '../../systems/GoldenRetirement';
import { audio } from '../../systems/AudioManager';
import { SaveSystem } from '../../state/SaveSystem';
import { state } from '../../state/GameState';
import { openSheet } from '../actions';
import { dpadGlyph, padGlyph } from './padGlyphs';
import { keyCap, prompt, swap } from './prompts';
import { glassButton, h } from './UiOverlay';
import './controlsGuide.css';

export interface GuideRow { label: string; keys: string[]; mouse: string[]; pad: PadInput[]; hold: boolean }
export interface GuidePage { name: string; steps: { id: StepId; title: string; rows: GuideRow[] }[] }

/** A number key's button is whatever walks to the same thing. */
const padOf = (step: StepId, b: Binding): readonly PadInput[] => b.pad ?? (b.alias ? bindingOf(step, b.alias as ActionId).pad ?? [] : []);
const plus = <T>(list: T[], more: readonly T[]) => { for (const m of more) if (!list.includes(m)) list.push(m); };

/** What the guide says. `sailed` adds what only a save that has been all the way knows about. */
export function guidePages(sailed: boolean): GuidePage[] {
  return GUIDE.filter((g) => sailed || !g.later).map((g) => ({
    name: g.name,
    steps: g.steps.filter((id) => sailed || !STEPS[id].later).map((id) => {
      const rows = new Map<string, GuideRow>();
      for (const b of STEPS[id].actions) {
        // Photo Mode is the same everywhere, so the guide says it once, at the bottom.
        if (b.id === 'photo' || (b.later && !sailed)) continue;
        const label = b.row ?? b.label, row = rows.get(label) ?? { label, keys: [], mouse: [], pad: [], hold: !!b.hold };
        rows.set(label, row);
        plus(row.keys, b.keyText ? [b.keyText] : [...new Set((b.keys ?? []).map(keyName))]);
        if (b.mouse) plus(row.mouse, [b.mouse]);
        plus(row.pad, padOf(id, b));
      }
      return { id, title: STEPS[id].title, rows: [...rows.values()] };
    }),
  }));
}

const ARROWS: readonly PadInput[] = ['Up', 'Down', 'Left', 'Right'];
/** The pictures for a row: one D-pad for all four directions, and words for a row that takes any button. */
function glyphs(pad: readonly PadInput[]): (Node | string)[] {
  if (pad.length > 6) return ['Any button'];
  if (!ARROWS.every((a) => pad.includes(a))) return pad.map(padGlyph);
  return [...pad.filter((b) => !ARROWS.includes(b)).map(padGlyph), dpadGlyph()];
}

/** Open it over `host`, on the page for `step`. */
export function openControlsGuide(host: HTMLElement, step: StepId | null): void {
  const sailed = sailedHome(state) || !!(SaveSystem.peek() && sailedHome(SaveSystem.peek()!));
  const pages = guidePages(sailed), first = Math.max(0, pages.findIndex((p) => p.steps.some((s) => s.id === step)));
  const cols = h('div', { class: 'cg-cols' }), body = h('div', { class: 'cg-body' }, cols);
  const tabs = pages.map((p, i) => glassButton(p.name, () => { audio.click(); show(i); }, { class: 'cg-tab' }));
  let at = first;
  const show = (i: number, scrollTo: StepId | null = null) => {
    at = (i + pages.length) % pages.length;
    tabs.forEach((t, k) => { t.setAttribute('aria-pressed', String(k === at)); });
    cols.replaceChildren(...pages[at].steps.map((s) => {
      const sec = h('section', { class: 'cg-step', 'data-focus': true, tabindex: '-1', 'aria-label': s.title }, h('h3', {}, s.title), h('dl', {}, ...s.rows.flatMap((r) => [
        h('dt', {}, r.label),
        h('dd', {}, swap(
          [...r.keys.map((k) => keyCap(k)), ...(r.mouse.length ? [h('span', { class: 'cg-mouse' }, r.mouse.join(', '))] : [])],
          [...(r.hold ? [h('small', { class: 'swap__hold' }, 'Hold')] : []), ...glyphs(r.pad)])),
      ])));
      sec.dataset.step = s.id;
      return sec;
    }));
    tabs[at].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    const here = body.querySelector<HTMLElement>(`[data-step="${scrollTo}"]`);
    if (here) { cols.prepend(here); here.classList.add('is-here'); }
    body.scrollTop = 0;
  };
  const sheet = h('div', { class: 'glass cg-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Controls' },
    h('header', { class: 'cg-head' }, h('h2', {}, 'Controls'), glassButton(['Back', prompt('guide.pages/back')], () => close(), { class: 'cg-back', ariaLabel: 'Back' })),
    h('nav', { class: 'cg-tabs', 'aria-label': 'Parts of the game' }, prompt('guide.pages/tabPrev'), h('div', { class: 'cg-tablist' }, ...tabs), prompt('guide.pages/tabNext')), body,
    h('p', { class: 'cg-foot' }, 'Photo Mode opens almost anywhere: ', prompt('fishing.sea/photo', { read: true })));
  const scrim = h('div', { class: 'cg-scrim ui-interactive' }, sheet);
  const under = [...host.children];
  for (const el of under) el.toggleAttribute('inert', true);
  host.append(scrim);
  const giveBack = openSheet({
    step: 'guide.pages', el: scrim,
    on: (e) => { if (!e.down) return; if (e.id === 'back') close(); else if (e.id === 'tabPrev' || e.id === 'tabNext') { audio.click(); show(at + (e.id === 'tabPrev' ? -1 : 1)); tabs[at].focus({ preventScroll: true }); } },
  });
  const close = () => { for (const el of under) el.toggleAttribute('inert', false); scrim.remove(); giveBack(); };
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
  show(first, step);
  tabs[at].focus({ preventScroll: true });
}
