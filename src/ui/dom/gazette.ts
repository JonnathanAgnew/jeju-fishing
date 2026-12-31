// The Jeju Harbor Gazette: the folded paper that opens each morning over the fishing HUD's scrim. It prints what it is
// handed; the scene handles its key and button.
import { glassButton, h } from './UiOverlay';
import { prompt } from './prompts';
import './gazette.css';

export interface GazetteView {
  day: number;
  forecast: { sea: string; color: string; seaText: string; weather: string };
  /** The briefing's own Taste of the Day block, printed as it is. */
  taste: HTMLElement[];
  trending: { name: string; icon: string; line: string } | null;
  regular: { portrait: string; rumor: string } | null;
  headline: string;
  buzz: string;
  news: string | null;
  /** Tonight's festival, or one that is coming. */
  festival: { badge: HTMLElement; text: string } | null;
  /** Today's or tomorrow's volleyball tournament. */
  cup: { badge: HTMLElement; text: string } | null;
}

const story = (kind: string, title: string | null, ...body: HTMLElement[]) =>
  h('section', { class: `gz-story gz-story--${kind}` }, title && h('h3', {}, title), ...body);

export function gazetteCard(v: GazetteView, onGo: () => void): HTMLElement {
  const dot = h('span', { class: 'gz-dot', 'aria-hidden': 'true' });
  dot.style.setProperty('--dot', v.forecast.color);
  const forecast = story('forecast', 'Forecast',
    h('p', { class: 'gz-sea' }, dot, h('b', {}, v.forecast.sea)),
    h('p', {}, v.forecast.seaText),
    h('p', { class: 'gz-weather' }, v.forecast.weather));
  // On most days the block brings its own heading.
  const titled = v.taste.some((el) => el.tagName === 'H3');
  const taste = v.taste.length ? story('taste', titled ? null : 'Taste of the Day', ...v.taste) : null;
  const trending = v.trending && story('trending', 'Trending fish',
    h('div', { class: 'gz-row' },
      h('span', { class: 'gz-plate' }, h('img', { src: v.trending.icon, alt: '' })),
      h('div', {},
        h('p', { class: 'gz-trend' }, h('b', {}, v.trending.name), h('span', { class: 'gz-pays' }, 'Pays 1.5×')),
        h('p', {}, v.trending.line))));
  const regular = v.regular && story('regular', 'Seen around the harbor',
    h('div', { class: 'gz-row' },
      h('img', { class: 'gz-portrait', src: v.regular.portrait, alt: '' }),
      h('p', {}, v.regular.rumor)));
  const news = v.news ? h('p', { class: 'gz-notice' }, v.news) : null;

  // The columns stay about level whichever stories run.
  const [left, right] = v.trending
    ? [[forecast, taste], [trending, regular, news]]
    : [[forecast, regular], [taste, news]];
  const go = glassButton(['Go fishing', prompt('fishing.paper/go', { class: 'gz-key' })], onGo, { variant: 'primary', class: 'gz-go' });
  requestAnimationFrame(() => go.focus({ preventScroll: true }));

  return h('div', { class: 'gazette', role: 'dialog', 'aria-label': `Jeju Harbor Gazette, day ${v.day}` },
    h('header', { class: 'gz-mast' },
      h('span', { class: 'gz-halftone', 'aria-hidden': 'true' }),
      h('h2', {}, 'Jeju Harbor Gazette'),
      h('span', { class: 'gz-day' }, `Day ${v.day}`)),
    h('div', { class: 'gz-lead' }, h('p', { class: 'gz-headline' }, v.headline), h('p', { class: 'gz-buzz' }, v.buzz)),
    (v.festival || v.cup) && h('div', { class: 'gz-dates' },
      v.festival && h('p', { class: 'gz-festival' }, v.festival.badge, v.festival.text),
      v.cup && h('p', { class: 'gz-festival gz-cup' }, v.cup.badge, v.cup.text)),
    h('div', { class: 'gz-cols' }, h('div', { class: 'gz-col' }, ...left), right.some(Boolean) && h('div', { class: 'gz-col' }, ...right)),
    h('footer', { class: 'gz-foot' }, go));
}
