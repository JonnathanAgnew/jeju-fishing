// Turns what a gamepad reports into presses, repeats and stick positions, then into the actions of controlsData.ts.
// Plain numbers in, actions out. This is the only file that asks the browser for gamepads.
import { PAD, PAD_BUTTONS, type ActionId, type Binding, type PadButton, type PadStick, type Step } from '../config/controlsData';

/** One gamepad as the browser reports it, in the standard layout. */
export interface PadSnapshot { index: number; buttons: readonly { pressed: boolean; value: number }[]; axes: readonly number[] }
export interface Vec { x: number; y: number }

/** Where each button sits in the browser's standard layout. */
const BUTTON_AT: Record<PadButton, number> = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, LS: 10, RS: 11, Up: 12, Down: 13, Left: 14, Right: 15 };
const ARROWS = ['Up', 'Down', 'Left', 'Right'] as const;
type Arrow = (typeof ARROWS)[number];
const isArrow = (b: PadButton): b is Arrow => (ARROWS as readonly string[]).includes(b);

/** Every gamepad connected now. */
export function readPads(): PadSnapshot[] {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
  return [...navigator.getGamepads()].flatMap((p) => (p?.connected ? [{ index: p.index, buttons: p.buttons, axes: p.axes }] : []));
}

/** Shake one gamepad, if it can. */
export function vibrate(index: number, effect: { duration: number; weakMagnitude: number; strongMagnitude: number }): void {
  const pad = navigator.getGamepads?.()[index];
  void pad?.vibrationActuator?.playEffect?.('dual-rumble', effect)?.catch(() => undefined);
}

/** A stick with its dead zone taken out: 0 at the edge of the zone, 1 at full tilt, in the direction it's pushed. */
export function stickVec(x = 0, y = 0): Vec {
  const m = Math.hypot(x, y);
  if (!(m > PAD.deadZone)) return { x: 0, y: 0 };
  const k = Math.min(1, (m - PAD.deadZone) / (1 - PAD.deadZone)) / m;
  return { x: x * k, y: y * k };
}

export interface PadEdge { button: PadButton; down: boolean; repeat: boolean; /** The left stick stood in for the D-pad. */ stick: boolean }
interface Held { stick: boolean; since: number; repeats: number }

/** Follows one gamepad from poll to poll. */
class PadTrack {
  readonly held = new Map<PadButton, Held>();
  sticks: Record<PadStick, Vec> = { L: { x: 0, y: 0 }, R: { x: 0, y: 0 } };
  triggers = { LT: 0, RT: 0 };

  poll(pad: PadSnapshot, now: number): PadEdge[] {
    const out: PadEdge[] = [];
    const [lx, ly, rx, ry] = pad.axes;
    this.sticks = { L: stickVec(lx, ly), R: stickVec(rx, ry) };
    for (const b of PAD_BUTTONS) {
      const raw = pad.buttons[BUTTON_AT[b]], was = this.held.get(b);
      let stick = false, down = !!raw?.pressed;
      if (b === 'LT' || b === 'RT') {
        this.triggers[b] = raw?.value ?? 0;
        down = this.triggers[b] >= PAD.trigger.press || (!!was && this.triggers[b] > PAD.trigger.release);
      } else if (isArrow(b) && !down) down = stick = this.flicked(b, !!was?.stick);
      if (down && !was) { this.held.set(b, { stick, since: now, repeats: 0 }); out.push({ button: b, down: true, repeat: false, stick }); }
      else if (!down && was) { this.held.delete(b); out.push({ button: b, down: false, repeat: false, stick: was.stick }); }
      else if (down && was) {
        const due = Math.floor((now - was.since - PAD.repeat.after) / PAD.repeat.every + 1 + 1e-6);
        for (; was.repeats < due; was.repeats++) out.push({ button: b, down: true, repeat: true, stick: was.stick });
      }
    }
    return out;
  }

  /** Is the left stick pushed mostly this way? */
  private flicked(b: Arrow, was: boolean): boolean {
    const { x, y } = this.sticks.L, along = b === 'Up' ? -y : b === 'Down' ? y : b === 'Left' ? -x : x, across = Math.abs(b === 'Up' || b === 'Down' ? x : y);
    return along >= (was ? PAD.flick.release : PAD.flick.press) && along >= across * (was ? 0.7 : 1);
  }
}

export interface PadFrame {
  edges: PadEdge[];
  /** The pad the player holds: whichever was touched last. Null before the first touch. */
  active: number | null;
  /** The active pad is gone. */
  lost: boolean;
  /** A button went down or a stick left its dead zone, so the prompts follow the pad. */
  touched: boolean;
}

/** All connected gamepads. Only the one touched last plays the game. */
export class PadReader {
  private readonly tracks = new Map<number, PadTrack>();
  active: number | null = null;

  /** `now` is in seconds. */
  poll(pads: readonly PadSnapshot[], now: number): PadFrame {
    const lost = this.active !== null && !pads.some((p) => p.index === this.active);
    for (const i of this.tracks.keys()) if (!pads.some((p) => p.index === i)) this.tracks.delete(i);
    if (lost) this.active = null;
    let edges: PadEdge[] = [], touched = false;
    for (const pad of pads) {
      let t = this.tracks.get(pad.index);
      if (!t) this.tracks.set(pad.index, (t = new PadTrack()));
      const wasActive = this.active === pad.index, held = [...t.held.keys()], own = t.poll(pad, now);
      const moved = [t.sticks.L, t.sticks.R].some((s) => s.x || s.y);
      if (own.some((e) => e.down && !e.repeat) || moved) {
        // The pad put down lets go of everything it held.
        if (!wasActive && this.active !== null) edges = [...edges, ...this.letGo(this.active)];
        if (!wasActive) for (const b of held) own.unshift({ button: b, down: true, repeat: false, stick: false });
        this.active = pad.index;
        touched = true;
      }
      if (this.active === pad.index) edges = [...edges, ...own];
    }
    return { edges, active: this.active, lost, touched };
  }

  private letGo(index: number): PadEdge[] {
    const t = this.tracks.get(index);
    return t ? [...t.held].map(([button, h]) => ({ button, down: false, repeat: false, stick: h.stick })) : [];
  }

  stick(s: PadStick): Vec { return (this.active !== null && this.tracks.get(this.active)?.sticks[s]) || { x: 0, y: 0 }; }
  /** How far a trigger is pulled, 0 to 1. */
  trigger(t: 'LT' | 'RT'): number { return (this.active !== null && this.tracks.get(this.active)?.triggers[t]) || 0; }
}

export interface PadAction { id: ActionId; down: boolean; repeat: boolean }

/** Decides which action of the current step a button means, telling taps from holds. */
export class PadRouter<S extends string> {
  private readonly held = new Map<PadButton, { id: ActionId; step: S }>();
  /** Buttons with two jobs, waiting to see which one it is. */
  private readonly waiting = new Map<PadButton, { step: S; tap: Binding | null; hold: Binding; at: number }>();

  constructor(private readonly steps: Readonly<Record<S, Step>>) {}

  /** `now` is in seconds. Each action goes with the step it was pressed in. */
  edge(e: PadEdge, step: S, now: number): (PadAction & { step: S })[] {
    const b = e.button;
    if (!e.down) {
      const wait = this.waiting.get(b), held = this.held.get(b);
      this.waiting.delete(b); this.held.delete(b);
      // Another button for the same thing is still down.
      if (held) return [...this.held.values()].some((o) => o.id === held.id && o.step === held.step) ? [] : [{ ...held, down: false, repeat: false }];
      if (!wait || wait.step !== step) return [];
      if (now - wait.at >= PAD.holdSec) return this.pair(wait.hold, step);
      return wait.tap ? this.pair(wait.tap, step) : [];
    }
    const on = this.steps[step].actions.filter((a) => a.pad?.includes(b)), tap = on.find((a) => !a.hold) ?? null, hold = on.find((a) => a.hold);
    // A step that reads the left stick itself doesn't also want it as a D-pad.
    if (e.stick && this.steps[step].actions.some((a) => a.pad?.includes('L'))) return [];
    if (e.repeat) return tap?.repeat && this.held.get(b)?.id === tap.id ? [{ id: tap.id as ActionId, step, down: true, repeat: true }] : [];
    if (hold) { this.waiting.set(b, { step, tap, hold, at: now }); return []; }
    if (!tap) return [];
    this.held.set(b, { id: tap.id as ActionId, step });
    return [{ id: tap.id as ActionId, step, down: true, repeat: false }];
  }

  /** Call every poll: fires the holds that are due. */
  tick(step: S, now: number): (PadAction & { step: S })[] {
    const out: (PadAction & { step: S })[] = [];
    for (const [b, w] of this.waiting) {
      if (w.step !== step) { this.waiting.delete(b); continue; }
      if (now - w.at < PAD.holdSec) continue;
      this.waiting.delete(b);
      const id = w.hold.id as ActionId;
      this.held.set(b, { id, step });
      out.push({ id, step, down: true, repeat: false });
    }
    return out;
  }

  /** Let go of everything at once, as when the pad is unplugged. */
  releaseAll(): (PadAction & { step: S })[] {
    const out = [...this.held.values()].map((h) => ({ ...h, down: false, repeat: false }));
    this.held.clear(); this.waiting.clear();
    return out;
  }

  private pair(b: Binding, step: S): (PadAction & { step: S })[] {
    const id = b.id as ActionId;
    return [{ id, step, down: true, repeat: false }, { id, step, down: false, repeat: false }];
  }
}
