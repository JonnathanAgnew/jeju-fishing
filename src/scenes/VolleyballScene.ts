// Beach volleyball (spec 09b): you and Nico against two locals, the day's match, friendlies and the tournament. A and D,
// the arrow keys or pointing at the sand to move; Space or a click to hit as the ring closes, holding toward the near or
// far court to aim. Rules: systems/Volleyball.ts and VolleyballCup.ts. Tuning: config/volleyballData.ts.
import Phaser from 'phaser';
import { GAME_WIDTH } from '../config/gameConfig';
import { BALLS, COURT, ROUND_NAMES, type TeamDef } from '../config/volleyballData';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import { state } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { beginPaidMatch, matchFor, paidMatchLeft, settleMatch, teamForDay, type Aim, type MatchEvent, type MatchMode, type VolleyMatch } from '../systems/Volleyball';
import { ballsOwned, boardFor, bracketToday, cupOpen, enterCup, isCupDay, nextCupDay, opponentsFor, recordCupMatch } from '../systems/VolleyballCup';
import { VolleyballOverlay, type ResultCard } from '../ui/dom/volleyballOverlay';
import { BallView } from '../ui/volleyball/ballArt';
import { VolleyBeach } from '../ui/volleyball/beach';
import { NET_X, toWorld, upTo } from '../ui/volleyball/court';
import { Players } from '../ui/volleyball/players';
import { onAction, rumble, setSteps } from '../ui/actions';
import { guardCard, LeaveCard, padCap } from '../ui/dom/pierPad';
import { Steering } from '../ui/steering';
import { goTo } from '../ui/widgets';

const BEACH_3D = backdropModule<void>(() => import('../render3d/screens/volley').then((m) => m.VolleySet));
const CARD_AFTER = 1.5; // seconds between the last point and the match card
const CARD_GUARD = 0.35; // seconds a new card ignores a press meant for the ball
const AIM_TILT = 0.25; // how far the stick leans before it aims

type Phase = 'menu' | 'play' | 'done' | 'result';

export class VolleyballScene extends Phaser.Scene {
  match!: VolleyMatch;
  phase: Phase = 'menu';
  private ui!: VolleyballOverlay;
  private beach!: VolleyBeach;
  private players!: Players;
  private ball!: BallView;
  private mode: MatchMode = 'friendly';
  private u = 0; // seconds in this phase
  private t = 0;
  private go = 0; // matches started on this visit
  private begun = false; // the match has had its first serve
  private settled = false;
  /** What the match card will show, from the moment the last point lands. */
  private card: ResultCard | null = null;
  private leaving = false;
  private still = false;
  private steering!: Steering;
  private leaveCard!: LeaveCard;
  /** Where the mouse or a finger points, in pixels from the net. Keys put it away until it moves again. */
  private point: number | null = null;

  constructor() { super('Volleyball'); }

  create(): void {
    this.input.enabled = true;
    this.t = 0; this.go = 0; this.leaving = false; this.steering = new Steering(this); this.leaveCard = new LeaveCard(this); this.point = null;
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.cameras.main.fadeIn(300, 255, 214, 190);
    audio.setAmbient('day');
    this.beach = new VolleyBeach(this, this.still);
    this.setMatch(this.opponent);
    this.players = new Players(this, this.match.team);
    this.ball = new BallView(this, state.volleyball.ball);
    attachBackdrop<void>(this, { module: BEACH_3D, state: () => undefined, on3d: (on) => showArt(this, this.beach.scenery, !on) });
    this.ui = new VolleyballOverlay(this, {
      onPlay: (m) => this.play(m), onLeave: () => this.leave(), onMain: () => this.main(), onAgain: () => { this.play('friendly'); }, onBall: (i) => this.pickBall(i),
    }, this.still);
    this.menu();
    this.bindInput();
  }

  /** The next pair across the net: today's round while a tournament is open to you, otherwise the day's pair. */
  private get opponent(): TeamDef { return cupOpen(state) ? opponentsFor(state.day)[bracketToday(state)?.won ?? 0] : teamForDay(state.day); }
  private setMatch(team: TeamDef): void {
    this.go += 1;
    this.match = matchFor(team, state.day, this.go + (bracketToday(state)?.won ?? 0) * 100);
    this.begun = this.settled = false;
    this.card = null;
  }

  // ------------------------------------------------------------------ cards

  private setPhase(p: Phase): void { this.phase = p; this.u = 0; }

  private menu(): void {
    this.setPhase('menu');
    const v = state.volleyball, bracket = bracketToday(state), cup = isCupDay(state.day) && (cupOpen(state) || bracket);
    const round = bracket?.won ?? 0;
    this.ui.showMenu({
      team: teamForDay(state.day), paid: paidMatchLeft(state) && !isCupDay(state.day), best: v.bestStars, titles: v.titles, ball: v.ball, nextCup: nextCupDay(state.day), day: state.day,
      cup: cup ? { board: boardFor(state.day, bracket), round, next: cupOpen(state) ? opponentsFor(state.day)[round] : null, bracket } : null,
    });
  }

  private play(mode: MatchMode): void {
    if (this.leaving || (this.phase !== 'menu' && this.phase !== 'result')) return;
    const real = mode === 'cup' ? cupOpen(state) : mode === 'friendly' || (paidMatchLeft(state) && !isCupDay(state.day));
    if (!real) return;
    audio.click();
    this.mode = mode;
    const team = mode === 'cup' ? this.opponent : teamForDay(state.day);
    this.setMatch(team);
    this.players.setTeam(team);
    this.setPhase('play');
    this.ui.start(team, mode, mode === 'cup' ? ROUND_NAMES[bracketToday(state)?.won ?? 0] : null);
    this.showScore();
    this.ui.message('Press Space or click to serve', 'hint', ['Press', padCap('volley.play/hit'), 'to serve']);
  }

  private pickBall(i: number): void {
    if (i < 0 || i >= ballsOwned(state.volleyball.titles)) return;
    audio.click();
    state.volleyball.ball = i;
    SaveSystem.save();
    this.ball.setDesign(i);
    this.menu();
  }

  private showScore(): void { const { score, server } = this.match; this.ui.score(score.us, score.them, server); this.beach.score(score.us, score.them); }

  /** Write the match down once, whichever way it ended. Leaving the day's match early counts as losing it. */
  private settle(): number {
    if (this.settled || !this.begun) return 0;
    this.settled = true;
    const over = this.match.phase === 'over';
    if (this.mode === 'cup' || (this.mode === 'friendly' && !over)) return 0;
    const cash = settleMatch(state, this.mode, over ? this.match.stars : 0);
    SaveSystem.save();
    return cash;
  }

  /** The last point has landed. The result is saved here, before its card opens, so leaving or closing the game can't undo it. */
  private finish(): void {
    const best = state.volleyball.bestStars;
    const m = this.match, { us, them } = m.score, cup = this.mode === 'cup' ? this.cupCard(us, them) : null, cash = cup ? 0 : this.settle();
    this.card = { mode: this.mode, team: m.team, us, them, stars: m.stars, perfects: m.perfects, cash, best, cup };
    this.setPhase('done');
  }

  private result(): void {
    if (!this.card) return;
    this.setPhase('result');
    const { cash, cup } = this.card;
    this.ball.setDesign(state.volleyball.ball);
    this.ui.showResult(this.card);
    if (cash || cup?.result.prize) audio.coin();
    if (this.match.winner === 'us') audio.chime();
  }

  private cupCard(us: number, them: number) {
    this.settled = true;
    const round = bracketToday(state)?.won ?? 0, owned = ballsOwned(state.volleyball.titles), result = recordCupMatch(state, us, them), v = state.volleyball, bracket = bracketToday(state);
    settleMatch(state, 'cup', this.match.stars);
    SaveSystem.save();
    const next = cupOpen(state) ? opponentsFor(state.day)[bracket!.won] : null;
    return { board: boardFor(state.day, bracket), round, next, result, newBall: ballsOwned(v.titles) > owned ? Math.min(BALLS.length, owned + 1) - 1 : null, titles: v.titles };
  }

  /** Home from the match card. An open bracket waits until you sleep. */
  private main(): void {
    if (this.leaving || this.phase !== 'result') return;
    this.exit();
  }

  /** Escape and the corner button. From a match they go back to the card first, and after the last point straight to its result. */
  private leave(): void {
    if (this.leaving) return;
    if (this.phase === 'done') { this.result(); return; }
    if (this.phase !== 'play') { this.exit(); return; }
    audio.click();
    this.settle();
    this.match.ball = null;
    this.setMatch(this.opponent);
    this.players.setTeam(this.match.team);
    this.beach.score(0, 0);
    this.menu();
  }

  private askLeave(): void {
    audio.click();
    const text = !this.begun ? 'The match has not started, so nothing is lost.'
      : { paid: "It counts as losing today's match.", cup: 'This match starts over when you come back.', friendly: 'It is only a friendly, so nothing is lost.' }[this.mode];
    this.leaveCard.ask({ title: 'Leave the match?', text, stay: 'Keep playing', leave: 'Leave match' }, () => this.leave());
  }

  private exit(): void {
    if (this.leaving) return;
    this.leaving = true;
    audio.click();
    this.cameras.main.resetFX(); // a fade-out is ignored while the opening fade-in still runs
    goTo(this, 'UpgradeShop', { pier: true });
  }

  // ------------------------------------------------------------------ input

  private bindInput(): void {
    const cv = this.game.canvas;
    const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * GAME_WIDTH - NET_X; };
    const move = (e: PointerEvent) => { if (e.target === cv && (e.pointerType !== 'mouse' || e.movementX || e.movementY)) this.point = at(e); };
    const down = (e: PointerEvent) => {
      if (e.target !== cv || !this.sys.isActive() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      this.point = at(e);
      // A finger moves and hits with the same touch, so one that can't hit yet only moves.
      if (e.pointerType === 'mouse' || this.match.phase === 'serve' || this.match.inTime) this.press();
    };
    const release = () => { this.steering.clear(); this.point = null; };
    const pageHide = (e: PageTransitionEvent) => { if (!e.persisted) this.settle(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', down);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    window.addEventListener('pagehide', pageHide);
    setSteps(this, () => (this.leaving ? null : this.ui.cardOpen ? 'pier.card' : 'volley.play'));
    guardCard(this, () => this.ui.cardOpen && this.u <= CARD_GUARD);
    onAction(this, (e) => {
      if (this.steering.hear(e)) { if (e.down) { e.prevent(); this.point = null; } return; }
      if (!e.down) { if (e.id === 'hit' && this.phase === 'play') e.prevent(); return; } // the press was handled; don't also click a focused button
      if (e.id === 'hit') this.press();
      else if (e.id === 'main') this.ui.pressMain();
      else if (e.id === 'leave') { if (e.device === 'pad' && this.phase === 'play') this.askLeave(); else this.leave(); }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
      window.removeEventListener('pagehide', pageHide);
      audio.stopLoops();
      this.settle();
    });
  }

  /** Toward the far court or the near one: the held key or stick, or which part of their half you point at. */
  private get aim(): Aim {
    const { x } = this.steering.push;
    if (Math.abs(x) >= AIM_TILT) return x > 0 ? 'far' : 'near';
    if (this.point === null || this.point < COURT.walk.near) return null;
    return this.point > (COURT.land.near + COURT.land.far) / 2 ? 'far' : 'near';
  }

  private press(): void {
    if (this.leaving || this.phase !== 'play') return;
    const first = !this.begun && this.match.phase === 'serve';
    if (first) {
      this.begun = true;
      if (this.mode === 'paid') beginPaidMatch(state);
      if (this.mode === 'cup') enterCup(state);
      if (this.mode !== 'friendly') SaveSystem.save();
    }
    this.tell(this.match.hit(this.aim));
  }

  // ------------------------------------------------------------------ loop

  update(_t: number, ms: number): void {
    if (!this.match || !this.ui || !this.players || this.leaveCard.open) return;
    const dt = Math.min(ms / 1000, 0.05);
    this.t += dt;
    this.u += dt;
    if (this.phase === 'play') {
      const { x } = this.steering.push;
      if (x) this.point = null;
      this.match.steer(x);
      if (!x) this.match.walkTo(this.point);
      this.tell(this.match.update(dt));
    } else if (this.phase === 'done' && this.u > CARD_AFTER) this.result();
    this.beach.update(this.t, dt);
    this.players.update(this.match, this.t, dt);
    this.ball.update(this.match, this.t, dt);
  }

  private tell(events: MatchEvent[]): void {
    for (const e of events) {
      if (e.kind === 'hit') this.onHit(e);
      else if (e.kind === 'point') this.onPoint(e);
      else if (e.kind === 'serve') this.ui.message(e.side === 'us' ? 'Your serve. Take your time.' : 'Press when you are ready for their serve');
      else { this.finish(); this.ui.message(e.winner === 'us' ? 'That is the match!' : 'They take the match', e.winner === 'us' ? 'good' : 'hint'); }
    }
  }

  private onHit(e: Extract<MatchEvent, { kind: 'hit' }>): void {
    this.players.hit(e.who, e.shot);
    if (e.shot !== 'serve') this.ball.burst(e.x, e.up, e.grade);
    if (e.shot === 'spike') audio.whoosh(0.9);
    audio.thump(e.shot === 'spike' ? 1 : 0.5);
    if (e.who === 'you' && e.shot !== 'serve') {
      this.ui.pop(toWorld(e.x), upTo(e.up) - 14, e.grade);
      if (e.grade === 'perfect') { audio.perfect(); rumble('perfect'); }
    }
    const next = this.match.ball?.next;
    this.ui.message(next?.who === 'you' ? { dig: 'Yours! Get to the shadow', set: 'Set it up for Nico', spike: 'Spike it! Hold near or far to aim', serve: '' }[next.shot]
      : next?.who === 'nico' && next.shot === 'dig' ? 'Nico has it' : '');
  }

  private onPoint(e: Extract<MatchEvent, { kind: 'point' }>): void {
    const ours = e.to === 'us', b = this.match.ball!;
    this.ball.sand(b.to.x);
    audio.thump(0.7);
    if (e.why === 'missed') { this.ui.pop(toWorld(this.match.players.you.x), 130, 'miss'); this.players.dive('you'); }
    if (e.why === 'landed' && ours) this.players.dive(b.to.x < COURT.front ? 'front' : 'back');
    this.players.celebrate(e.to);
    this.beach.cheer(ours ? 1 : 0.4);
    if (ours) audio.cheer(0.5);
    this.ui.message(ours ? 'Point to you!' : e.why === 'flew' ? b.by === 'nico' ? 'It flew off Nico’s arms' : 'It flew off your arms' : 'Point to them', ours ? 'good' : 'hint');
    this.showScore();
  }
}
