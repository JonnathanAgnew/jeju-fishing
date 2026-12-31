// Spec 11, Part 1: the gamepad.
import type Phaser from 'phaser';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP_IDS, STEPS, type PadButton, type StepId } from '../src/config/controlsData';
import { MINIGAME } from '../src/config/fishData';
import { RODS } from '../src/config/upgradeData';
import { stepNeedle, type NeedleInput } from '../src/systems/FightNeedle';
import { PadReader, PadRouter, stickVec, type PadSnapshot } from '../src/systems/GamepadInput';
import { device, initActions, onAction, openSheet, pollPads, rumble, setSteps } from '../src/ui/actions';
import { glyphArt, PAD_INPUTS } from '../src/ui/dom/padGlyphs';
import { padLost, SoundLine } from '../src/ui/gamepad';
import { glyphSet, setGlyphSet, setRumble } from '../src/ui/padPrefs';

describe('the needle on a stick', () => {
  const LONG = 1e6; // a bar with no end in reach, so only the steering is measured
  const key = (dir: number): NeedleInput => ({ left: dir < 0, right: dir > 0, target: null });
  const stick = (s: number): NeedleInput => ({ left: false, right: false, target: null, stick: s });
  /** Speed after each frame, from the middle of the bar at speed `v`. */
  const speeds = (input: NeedleInput, rod: number, fps: number, v = 0, kick = 0) => {
    const n = { x: LONG / 2, v };
    return Array.from({ length: fps }, () => { stepNeedle(n, input, 1 / fps, rod, kick, LONG); return n.v; });
  };

  it.each(RODS.map((r) => [r.level, r.fightSpeed] as const))('at full tilt on rod Lv.%i equals a held key, at any frame rate and through a shake', (_, rod) => {
    for (const fps of [30, 60, 144]) for (const dir of [-1, 1]) for (const v of [0, 150, -150]) for (const kick of [0, 200]) {
      expect(speeds(stick(dir), rod, fps, v, kick)).toEqual(speeds(key(dir), rod, fps, v, kick));
    }
  });

  it.each(RODS.map((r) => [r.level, r.fightSpeed] as const))('never beats the keys\' top speed or acceleration on rod Lv.%i', (_, rod) => {
    const gain = (v: number[], from: number) => v.map((x, i) => x - (i ? v[i - 1] : from));
    for (const fps of [30, 60, 144]) {
      const keys = speeds(key(1), rod, fps), turn = gain(speeds(key(1), rod, fps, -MINIGAME.needleMaxSpeed), -MINIGAME.needleMaxSpeed);
      for (const s of [0.1, 0.4, 0.75, 1, 3]) {
        const run = speeds(stick(s), rod, fps);
        run.forEach((v, i) => expect(v).toBeLessThanOrEqual(keys[i] + 1e-9));
        expect(Math.max(...gain(run, 0))).toBeLessThanOrEqual(Math.max(...gain(keys, 0)) + 1e-9);
        // Turning around is the hardest pull there is.
        expect(gain(speeds(stick(s), rod, fps, -MINIGAME.needleMaxSpeed), -MINIGAME.needleMaxSpeed)[0]).toBeLessThanOrEqual(turn[0] + 1e-9);
      }
    }
  });

  it('a gentler push is a slower needle, and a resting stick leaves it to the mouse', () => {
    const top = [0.2, 0.5, 0.8, 1].map((s) => speeds(stick(s), 1, 60).at(-1)!);
    expect(top.every((v, i) => !i || v > top[i - 1])).toBe(true);
    const mouse: NeedleInput = { left: false, right: false, target: LONG };
    expect(speeds({ ...mouse, stick: 0 }, 1, 60)).toEqual(speeds(mouse, 1, 60));
  });
});

const buttons = (...down: number[]) => Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 }));
const pad = (o: Partial<PadSnapshot> = {}): PadSnapshot => ({ index: 0, buttons: buttons(), axes: [0, 0, 0, 0], ...o });
const A = 0, RT = 7, UP = 12, RIGHT = 15;

describe('sticks and triggers', () => {
  it('a stick at 0.18 gives 0, at 1 gives 1, and rises smoothly between', () => {
    expect(stickVec(0.18, 0)).toEqual({ x: 0, y: 0 });
    expect(stickVec(1, 0).x).toBeCloseTo(1, 9);
    const run = Array.from({ length: 83 }, (_, i) => stickVec(0.18 + i / 100, 0).x);
    run.forEach((v, i) => { if (i) { expect(v).toBeGreaterThan(run[i - 1]); expect(v - run[i - 1]).toBeLessThan(0.02); } });
    expect(Math.hypot(stickVec(0.9, 0.9).x, stickVec(0.9, 0.9).y)).toBeCloseTo(1, 9);
  });

  it('a resting stick that wobbles by 0.1 never moves or swaps the prompts', () => {
    const r = new PadReader();
    for (let i = 0; i < 100; i++) {
      const f = r.poll([pad({ axes: [Math.sin(i) * 0.1, Math.cos(i) * 0.1, 0, Math.sin(i) * 0.1] })], i / 60);
      expect(f.touched).toBe(false); expect(f.edges).toEqual([]);
      expect(r.stick('L')).toEqual({ x: 0, y: 0 });
    }
  });

  it('a trigger wobbling between 0.4 and 0.45 after a press stays pressed, and lets go at 0.35', () => {
    const r = new PadReader(), pull = (v: number, t: number) => r.poll([pad({ buttons: buttons().map((b, i) => (i === RT ? { pressed: v > 0, value: v } : b)) })], t).edges.map((e) => `${e.button} ${e.down}`);
    expect(pull(0.45, 0)).toEqual([]);
    expect(pull(0.5, 0.1)).toEqual(['RT true']);
    for (let i = 0; i < 20; i++) expect(pull(i % 2 ? 0.4 : 0.45, 0.11 + i / 100)).toEqual([]);
    expect(pull(0.35, 0.35)).toEqual(['RT false']);
  });

  it('a press seen in a single poll at 30 fps fires exactly once', () => {
    const r = new PadReader(), router = new PadRouter(STEPS), fired: string[] = [];
    for (let i = 0; i < 6; i++) for (const e of r.poll([pad({ buttons: buttons(...(i === 2 ? [A] : [])) })], i / 30).edges) for (const a of router.edge(e, 'fishing.fight', i / 30)) if (a.down) fired.push(a.id);
    expect(fired).toEqual(['tug']);
  });

  it.each([30, 60, 144])('holding the D-pad for 0.95 s moves the focus 6 times at %i fps', (fps) => {
    const r = new PadReader(), router = new PadRouter(STEPS);
    let moves = 0;
    for (let i = 0; i / fps <= 0.95; i++) for (const e of r.poll([pad({ buttons: buttons(RIGHT) })], i / fps).edges) moves += router.edge(e, 'harbor.shop', i / fps).filter((a) => a.down && a.id === 'focusRight').length;
    expect(moves).toBe(6);
  });

  it('two buttons for one job: letting go of one keeps it going', () => {
    const router = new PadRouter(STEPS), e = (button: 'A' | 'RT', down: boolean) => router.edge({ button, down, repeat: false, stick: false }, 'fishing.sea', 0).map((a) => a.down);
    expect(e('RT', true)).toEqual([true]);
    e('A', true);
    expect(e('A', false)).toEqual([]);
    expect(e('RT', false)).toEqual([false]);
  });
});

describe('taps and holds', () => {
  /** Hold a button of a step for `sec`, and list what fired. */
  const hold = (button: PadButton, step: StepId, sec: number) => {
    const router = new PadRouter(STEPS), out: string[] = [];
    const log = (l: { id: string; down: boolean }[]) => { for (const a of l) if (a.down) out.push(a.id); };
    log(router.edge({ button, down: true, repeat: false, stick: false }, step, 0));
    for (let t = 0; t < sec; t += 1 / 60) log(router.tick(step, t));
    log(router.edge({ button, down: false, repeat: false, stick: false }, step, sec));
    return out;
  };
  it('a tap fires when let go, a hold after half a second, never both', () => {
    for (const id of STEP_IDS) for (const h of STEPS[id].actions.filter((a) => a.hold)) for (const b of h.pad as PadButton[]) {
      const tap = STEPS[id].actions.find((a) => !a.hold && a.pad?.includes(b));
      expect(hold(b, id, 0.3), `${id} ${b}`).toEqual(tap ? [tap.id] : []);
      expect(hold(b, id, 0.7), `${id} ${b}`).toEqual([h.id]);
    }
  });
});

describe('the pad in the player’s hands', () => {
  let pads: PadSnapshot[] = [], now = 1000;
  const shakes: unknown[] = [], lost = vi.fn();
  const poll = (ms = 16) => { now += ms; pollPads(now, pads); };
  const heard: string[] = [];
  const events = { once: () => undefined };
  const scene = { events, sys: { isActive: () => true } } as unknown as Phaser.Scene;
  beforeAll(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [{ connected: true, vibrationActuator: { playEffect: async (...a: unknown[]) => { shakes.push(a); } } }] });
    initActions({ padLost: lost, padPressed: () => undefined });
    setSteps(scene, () => 'fishing.sea');
    onAction(scene, (e) => heard.push(`${e.id} ${e.down}`));
  });
  beforeEach(() => { pads = [pad(), pad({ index: 1 })]; poll(); heard.length = 0; lost.mockClear(); });

  it('unplugging the active pad mid-hold lets go of everything and pauses; an idle one does neither', () => {
    pads = [pad({ buttons: buttons(RT) }), pad({ index: 1 })]; poll();
    expect(heard).toEqual(['drop true']);
    pads = [pads[0]]; poll();
    expect(heard).toEqual(['drop true']); expect(lost).not.toHaveBeenCalled();
    pads = []; poll();
    expect(heard).toEqual(['drop true', 'drop false']);
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('after that pause, any button on any pad resumes', () => {
    for (const b of [A, 1, 3, RT, 9, UP]) {
      const thaw = vi.fn();
      padLost(() => thaw);
      expect(document.querySelector('.pad-lost')).not.toBeNull();
      pads = [pad({ index: 3 })]; poll();
      expect(thaw).not.toHaveBeenCalled();
      pads = [pad({ index: 3, buttons: buttons(b) })]; poll();
      expect(thaw).toHaveBeenCalledTimes(1);
      expect(document.querySelector('.pad-lost')).toBeNull();
      pads = [pad({ index: 3 })]; poll();
    }
  });

  it('a key that carries on after an unplug also brings the keyboard prompts back', () => {
    pads = [pad({ buttons: buttons(A) })]; poll();
    const thaw = vi.fn();
    padLost(() => thaw);
    expect(device.now).toBe('pad');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', key: 'Shift' }));
    expect(thaw).toHaveBeenCalledTimes(1);
    expect(device.now).toBe('keys');
  });

  it('Photo Mode zooms with plus and minus wherever the keyboard has them', () => {
    const close = openSheet({ step: 'photo.frame', el: document.body, on: (e) => heard.push(`${e.id} ${e.down}`) });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'BracketRight', key: '+' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'BracketRight', key: '+' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Slash', key: '-' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Slash', key: '-' }));
    close();
    expect(heard).toEqual(['zoomIn true', 'zoomIn false', 'zoomOut true', 'zoomOut false']);
  });

  it('with rumble off, nothing asks the pad to vibrate', () => {
    pads = [pad({ buttons: buttons(A) })]; poll();
    shakes.length = 0;
    setRumble(false);
    for (const k of ['bite', 'perfect', 'growl'] as const) rumble(k);
    expect(shakes).toEqual([]);
    setRumble(true);
    rumble('bite');
    expect(shakes).toHaveLength(1);
  });

  it('prompts swap on a pad press, back on a key or 7 px of mouse, and ignore 5 px', () => {
    const press = () => { pads = [pad()]; poll(); pads = [pad({ buttons: buttons(A) })]; poll(); }, mouse = (x: number) => { device.mouse(x, 0); };
    press(); expect(device.now).toBe('pad');
    mouse(5); expect(device.now).toBe('pad');
    press(); mouse(5); expect(device.now).toBe('pad');
    mouse(7); expect(device.now).toBe('keys');
    press(); expect(device.now).toBe('pad');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' })); expect(device.now).toBe('keys');
  });
});

describe('glyphs', () => {
  it('every button has its own picture in both sets', () => {
    for (const set of ['xbox', 'playstation'] as const) {
      const art = PAD_INPUTS.map((b) => glyphArt(b, set));
      for (const g of art) { expect(g).toHaveLength(16); expect(g.every((r) => r.length === 16)).toBe(true); expect(g.flat().filter(Boolean).length).toBeGreaterThan(60); }
      expect(new Set(art.map((g) => JSON.stringify(g))).size).toBe(PAD_INPUTS.length);
    }
  });
  it('the choice survives a reload', async () => {
    expect(glyphSet()).toBe('xbox');
    setGlyphSet('playstation');
    vi.resetModules();
    const again = await import('../src/ui/padPrefs');
    expect(again.glyphSet()).toBe('playstation');
    again.setGlyphSet('xbox');
  });
});

describe('sound from a pad press', () => {
  it('when the browser refuses, one line shows once, goes away on a tap, and never takes a press', async () => {
    const line = new SoundLine(async () => false), shown = () => document.querySelectorAll<HTMLElement>('.sound-line');
    await line.press(); await line.press();
    expect(shown()).toHaveLength(1);
    expect(shown()[0].textContent).toBe('Tap the screen once for sound');
    expect(shown()[0].closest('.ui-interactive, [role="dialog"], button')).toBeNull();
    window.dispatchEvent(new Event('pointerdown'));
    expect(shown()).toHaveLength(0);
    await line.press();
    expect(shown()).toHaveLength(0);
  });
  it('says nothing when the sound starts', async () => {
    await new SoundLine(async () => true).press();
    expect(document.querySelector('.sound-line')).toBeNull();
  });
});
