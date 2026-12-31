// Beach volleyball in HTML glass (theme-nautical): the start card, the scoreboard, a word where each of your hits lands,
// the match card with its stars, and the tournament board on both cards. The scene owns every rule and number.
import type Phaser from 'phaser';
import { BALLS, CUP_FINISH, CUP_PRIZES, MATCH_PAY, OUR_TEAM, ROUND_NAMES, SKILLS, STAR_RULES, teamById, type Stars, type TeamDef } from '../../config/volleyballData';
import type { Grade, MatchMode, Side } from '../../systems/Volleyball';
import { ballsOwned, type BoardMatch, type Bracket, type CupResult, type Entry } from '../../systems/VolleyballCup';
import { ballIcon, trophyCanvas } from '../volleyball/ballArt';
import { money } from '../widgets';
import { badgedButton, howTo, keyCap, padCap, sayIn, type Words } from './pierPad';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './volleyballOverlay.css';

/** `onMain` leaves for the Harbor from the match card, and `onAgain` plays another friendly. Everything else to play goes through `onPlay`. */
export interface VolleyHooks { onPlay(mode: MatchMode): void; onLeave(): void; onMain(): void; onAgain(): void; onBall(i: number): void }

export interface MenuCard {
  team: TeamDef;
  /** The day's paid match is still to play. */
  paid: boolean;
  best: Stars;
  titles: number;
  ball: number;
  /** `round` is the one to play next. */
  cup: { board: BoardMatch[][]; round: number; next: TeamDef | null; bracket: Bracket | null } | null;
  nextCup: number;
  day: number;
}
export interface ResultCard {
  mode: MatchMode;
  team: TeamDef;
  us: number;
  them: number;
  stars: Stars;
  perfects: number;
  cash: number;
  /** Your best stars before this match. */
  best: Stars;
  /** `round` is the one just played, and `next` who waits in the one after it. */
  cup: { board: BoardMatch[][]; round: number; next: TeamDef | null; result: CupResult; newBall: number | null; titles: number } | null;
}

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const POPS: Record<Grade, string> = { perfect: 'Perfect!', good: 'Good', loose: 'Loose', miss: 'Missed' };
const COLUMNS = ['Quarter-finals', 'Semi-finals', 'Final'];
const roundName = (r: number): string => ROUND_NAMES[r].toLowerCase();
const POP_MS = 1100;

function starRow(n: Stars, label = `${n} of 3 stars`): HTMLElement {
  return h('span', { class: 'vb-stars', role: 'img', 'aria-label': label }, ...[1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '' }, '★')));
}

/** A team's line in one match of the board. */
function boardLine(e: Entry | null, m: BoardMatch, i: 0 | 1, first: boolean): HTMLElement {
  if (!e) return h('div', { class: 'vb-team is-open' }, h('span', { class: 'vb-name' }, 'To be played'));
  const team = e === 'us' ? OUR_TEAM : teamById(e), skill = e === 'us' ? '' : SKILLS[teamById(e).skill].name;
  const el = h('div', { class: `vb-team${e === 'us' ? ' is-us' : ''}${m.winner ? (m.winner === e ? ' is-winner' : ' is-out') : ''}` },
    h('i', { class: 'vb-flag' }), h('span', { class: 'vb-name' }, team.short), first && skill && h('small', {}, skill), h('b', {}, m.score ? String(m.score[i]) : ''));
  el.style.setProperty('--c', hex(team.color));
  return el;
}
function boardEl(rounds: BoardMatch[][]): HTMLElement {
  return h('div', { class: 'vb-board', role: 'group', 'aria-label': 'Tournament board' }, ...rounds.map((round, r) =>
    h('div', { class: 'vb-round' }, h('h3', {}, COLUMNS[r]), h('div', { class: 'vb-matches' }, ...round.map((m) =>
      h('div', { class: 'vb-match' }, boardLine(m.a, m, 0, r === 0), boardLine(m.b, m, 1, r === 0)))))));
}

export class VolleyballOverlay {
  private layer: HTMLElement;
  private hud: HTMLElement;
  private boardBar = h('div', { class: 'glass vb-scores', role: 'group', 'aria-label': 'Score' });
  private sides!: Record<Side, HTMLElement>;
  private msg = h('p', { class: 'glass vb-msg', role: 'status', hidden: true });
  private leaveBtn: HTMLButtonElement;
  private leaveWords: ReturnType<typeof badgedButton>;
  private leaveNote = h('span', { class: 'vb-note' });
  /** Where the leave button sits during a match. On the start card it is in the card's own corner. */
  private corner: HTMLElement;
  private card: HTMLElement | null = null;

  constructor(scene: Phaser.Scene, private hooks: VolleyHooks, still: boolean) {
    this.layer = mountSceneUi(scene, 'nautical', `volley-ui${still ? ' is-still' : ''}`);
    this.leaveBtn = glassButton('Leave match', () => hooks.onLeave(), { class: 'vb-leave' });
    this.leaveWords = badgedButton(this.leaveBtn, 'volley.play/leave', 'left');
    this.hud = h('div', { class: 'vb-hud' }, this.boardBar, this.msg);
    this.corner = h('div', { class: 'vb-corner' }, this.leaveBtn, this.leaveNote);
    this.layer.append(this.hud, this.corner);
  }

  get cardOpen(): boolean { return this.card !== null; }

  /** The start card: a tournament on its day, otherwise the day's match, and a friendly either way. */
  showMenu(c: MenuCard): void {
    const cup = c.cup, playing = cup && cup.next && !cup.bracket?.out ? cup.next : null;
    const main = playing ? this.choice('cup', `Play the ${roundName(cup!.round)}`, `Against ${playing.name}`, true)
      : c.paid && !cup ? this.choice('paid', "Play today's match", `Pays ${money(MATCH_PAY[0])} to ${money(MATCH_PAY[3])}`, true) : null;
    const friendly = this.choice('friendly', 'Friendly match', main ? 'Just for fun, no pay' : `Against ${c.team.name}. No pay`, !main);
    const title = !cup ? 'Beach volleyball' : playing ? 'Tournament day' : cup.bracket?.won === CUP_PRIZES.length - 1 ? 'You are the champions!' : 'Tournament over';
    const tomorrow = c.nextCup === c.day + 1;
    const line = !cup ? `You and Nico against ${c.team.name}. First to 7, two clear. ${tomorrow ? 'There is a tournament tomorrow.' : `The next tournament is on day ${c.nextCup}.`}`
      : playing ? `Eight teams, three rounds, and ${money(CUP_PRIZES[3])} for the champions. The board waits for you until you sleep.`
        : `You finished as ${CUP_FINISH[cup.bracket?.won ?? 0].toLowerCase()}. The next tournament is on day ${c.nextCup}.`;
    this.leaveWords.say('Back to the harbor');
    this.setCard(h('section', { class: `glass vb-card vb-menu${cup ? ' has-board' : ''}`, role: 'dialog', 'aria-label': 'Beach volleyball' },
      h('header', { class: 'vb-head' }, h('h2', {}, title), this.leaveBtn),
      h('div', { class: 'vb-about' }, h('p', { class: 'vb-line' }, line), c.best > 0 && h('span', { class: 'vb-best' }, 'Your best', starRow(c.best, `Your best is ${c.best} of 3 stars`))),
      cup && boardEl(cup.board),
      this.howTo(),
      ballsOwned(c.titles) > 1 && this.ballPicker(c),
      h('div', { class: 'vb-buttons' }, main, friendly)));
  }

  private choice(mode: MatchMode, name: string, note: string, main: boolean): HTMLButtonElement {
    const cls = [main && 'vb-main', mode === 'friendly' && 'vb-friendly'].filter(Boolean).join(' ');
    const b = glassButton('', () => this.hooks.onPlay(mode), { variant: main ? 'primary' : 'glass', class: `vb-choice ${cls}` });
    b.append(h('b', {}, name), h('span', {}, note));
    return b;
  }

  private howTo(): HTMLElement {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const move = touch ? ['Touch the sand'] : [keyCap('volley.play/left', 'A'), ' ', keyCap('volley.play/right', 'D'), ' or point'];
    const hit = touch ? ['Tap'] : [keyCap('volley.play/hit'), ' or click'];
    return h('dl', { class: 'vb-how' },
      h('dt', {}, 'Move'), h('dd', {}, howTo([...move, ' to get into the shadow'], [padCap('volley.play/stick'), 'to get into the shadow'])),
      h('dt', {}, 'Hit'), h('dd', {}, howTo([...hit, ' as the ring closes'], ['Press', padCap('volley.play/hit'), 'as the ring closes'])),
      h('dt', {}, 'Aim'), h('dd', {}, 'Hold toward the near or far court as you hit'));
  }

  private ballPicker(c: MenuCard): HTMLElement {
    const pick = h('div', { class: 'vb-balls', role: 'group', 'aria-label': 'Your ball' }, h('span', { class: 'vb-label' }, 'Your ball'));
    const buttons = BALLS.slice(0, ballsOwned(c.titles)).map((b, i) => {
      const el = glassButton(ballIcon(i), () => { this.hooks.onBall(i); paint(i); }, { variant: 'icon', class: 'vb-ball', ariaLabel: b.name });
      el.title = b.name;
      return el;
    });
    const paint = (on: number) => buttons.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === on)); });
    paint(c.ball);
    pick.append(...buttons);
    return pick;
  }

  /** The cards go and the scoreboard starts from 0-0. */
  start(team: TeamDef, mode: MatchMode, round: string | null): void {
    this.corner.prepend(this.leaveBtn);
    this.card?.remove(); this.card = null;
    this.layer.querySelectorAll('.vb-pop').forEach((p) => p.remove());
    this.layer.classList.remove('is-card');
    const side = (t: { short: string; color: number }) => {
      const el = h('div', { class: 'vb-side' }, h('i', { class: 'vb-serve' }), h('i', { class: 'vb-flag' }), h('span', { class: 'vb-name' }, t.short), h('b', {}, '0'));
      el.style.setProperty('--c', hex(t.color));
      return el;
    };
    this.sides = { us: side(OUR_TEAM), them: side(team) };
    this.boardBar.replaceChildren(this.sides.us, h('span', { class: 'vb-kind' }, round ?? (mode === 'friendly' ? 'Friendly' : 'First to 7')), this.sides.them);
    this.message('');
    this.leaveWords.say('Leave match');
    this.leaveNote.textContent = mode === 'cup' ? 'This match will start over' : mode === 'paid' ? 'Counts as a loss' : '';
  }

  score(us: number, them: number, server: Side): void {
    for (const [side, n] of [['us', us], ['them', them]] as const) {
      const el = this.sides[side], b = el.querySelector('b')!, grew = Number(b.textContent) < n;
      b.textContent = String(n);
      el.classList.toggle('is-serving', side === server);
      el.setAttribute('aria-label', `${el.querySelector('.vb-name')!.textContent}, ${n}${side === server ? ', serving' : ''}`);
      b.classList.remove('is-new');
      if (!grew) continue;
      void b.offsetWidth; // restarts the bounce
      b.classList.add('is-new');
    }
  }

  /** `pad` is the same hint for a gamepad. */
  message(text: string, tone: 'hint' | 'good' | 'warn' = 'hint', pad?: Words): void {
    sayIn(this.msg, text, pad);
    this.msg.dataset.tone = tone;
    this.msg.hidden = !text;
  }

  /** How well you hit it, over a spot in world px. */
  pop(x: number, y: number, grade: Grade): void {
    const el = h('div', { class: `vb-pop is-${grade}`, role: 'status' }, POPS[grade]);
    el.style.left = `${(Math.max(50, Math.min(430, x)) / 480) * 100}%`;
    el.style.top = `${(y / 270) * 100}%`;
    this.layer.append(el);
    setTimeout(() => el.remove(), POP_MS);
  }

  showResult(c: ResultCard): void {
    const won = c.us > c.them, cup = c.cup, on = cup?.result.finish === null ? cup.next : null, title = cup?.result.title ?? false;
    const head = title ? 'You are the champions!' : cup ? (on ? `Through to the ${roundName(cup.round + 1)}!` : cup.round === ROUND_NAMES.length - 1 ? 'Runners-up' : `Out in the ${roundName(cup.round)}`)
      : won ? 'You win!' : 'They win this one';
    const score = h('div', { class: 'vb-final', role: 'img', 'aria-label': `You ${c.us}, ${c.team.short} ${c.them}` },
      h('span', {}, OUR_TEAM.short), h('b', { class: won ? 'is-winner' : '' }, String(c.us)), h('i', {}, '–'), h('b', { class: won ? '' : 'is-winner' }, String(c.them)), h('span', {}, c.team.short));
    const tip = !won || c.stars === 3 ? '' : c.stars === 2 ? `${STAR_RULES.perfects} Perfect hits earn the third star` : `Win by ${STAR_RULES.clear} for the second star`;
    const stars = h('div', { class: 'vb-starline' }, starRow(c.stars), c.stars > c.best && h('span', { class: 'vb-newbest' }, 'New best'),
      h('span', { class: 'vb-soft' }, `${c.perfects} Perfect ${c.perfects === 1 ? 'hit' : 'hits'}${tip ? `. ${tip}` : ''}`));
    this.setCard(h('section', { class: `glass vb-card vb-result${cup ? ' has-board' : ''}${title ? ' is-title' : ''}`, role: 'dialog', 'aria-label': 'Match results' },
      h('header', { class: 'vb-head' }, h('h2', {}, head), cup && h('span', { class: 'vb-best' }, ROUND_NAMES[cup.round])),
      score, stars, cup && boardEl(cup.board), this.reward(c, on), this.resultButtons(c, on)));
  }

  /** What the match brought: its cash, or the tournament's prize, trophy and ball. */
  private reward(c: ResultCard, on: TeamDef | null): HTMLElement {
    const line = (name: string, note: string, cash: number | null) => h('div', { class: 'vb-pay' }, h('span', { class: 'vb-payname' }, name, note && h('small', {}, note)), cash !== null && h('b', {}, money(cash)));
    if (!c.cup) return c.mode === 'friendly' ? line('Friendly match, no pay', '', null) : line("Today's match", 'Friendly matches are open all day', c.cash);
    if (on) return line(`Next up: ${on.name}`, 'Take a break if you like. The board waits until you sleep', null);
    const { result, newBall, titles } = c.cup, finish = CUP_FINISH[result.finish ?? 0];
    const el = line(finish, result.title ? `Title number ${titles}. The trophy is on the Harbor counter` : 'Well played. There is always another tournament', result.prize);
    if (result.title) el.prepend(h('span', { class: 'vb-trophy' }, trophyCanvas(titles)));
    if (newBall !== null) el.append(h('span', { class: 'vb-newball' }, ballIcon(newBall), `New ball: ${BALLS[newBall].name}`));
    return el;
  }

  private resultButtons(c: ResultCard, on: TeamDef | null): HTMLElement {
    const home = (label: string, main: boolean) => glassButton(label, () => this.hooks.onMain(), { variant: main ? 'primary' : 'glass', class: main ? 'vb-main' : 'vb-home' });
    if (on) return h('div', { class: 'vb-buttons' }, glassButton(`Play the ${roundName(c.cup!.round + 1)}`, () => this.hooks.onPlay('cup'), { variant: 'primary', class: 'vb-main' }), home('Take a break', false));
    return h('div', { class: 'vb-buttons' }, home('Back to the harbor', true), glassButton(c.mode === 'friendly' ? 'Play again' : 'Play a friendly', () => this.hooks.onAgain(), { class: 'vb-friendly' }));
  }

  private setCard(card: HTMLElement): void {
    this.layer.querySelectorAll('.vb-pop').forEach((p) => p.remove());
    this.card?.remove();
    this.card = card;
    this.layer.classList.add('is-card');
    this.layer.append(card);
    card.querySelector<HTMLButtonElement>('.vb-main')?.focus({ preventScroll: true });
  }

  /** Space on a card presses the focused button, or the main one. */
  pressMain(): void {
    const f = document.activeElement;
    if (f instanceof HTMLButtonElement && this.card?.contains(f)) f.click(); else this.card?.querySelector<HTMLButtonElement>('.vb-main')?.click();
  }
}
