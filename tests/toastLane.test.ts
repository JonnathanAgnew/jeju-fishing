// Spec 12, part 3: everything that pops up by itself shares one queue and one lane. Layout is made up here; the smoke run measures the real one.
import { readdirSync, readFileSync } from 'node:fs';
import Phaser from 'phaser';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANY_SCENE, LANES, TOAST } from '../src/config/toastData';
import { hushNote, laneNote, queueToast } from '../src/ui/dom/toastLane';
import { h, uiRoot } from '../src/ui/dom/UiOverlay';
import { FESTIVAL_HINT } from '../src/ui/festival/festivalNight';

interface Timer { at: number; every: number; fn: () => void; paused: boolean; dead: boolean; remove(): void }
/** A running scene with a clock the test turns by hand, in the lane's own steps. */
function stage(key = 'Sushi') {
  const events = new Phaser.Events.EventEmitter(), timers: Timer[] = [];
  const timer = (every: number, loop: boolean, fn: () => void): Timer => {
    const t: Timer = { at: every, every: loop ? every : 0, fn, paused: false, dead: false, remove() { t.dead = true; } };
    timers.push(t);
    return t;
  };
  const scene = {
    scene: { key }, events, sys: { settings: { status: Phaser.Scenes.RUNNING } },
    cameras: { main: { fadeEffect: { isRunning: false }, on() {}, off() {} } },
    time: { delayedCall: (ms: number, fn: () => void) => timer(ms, false, fn), addEvent: (o: { delay: number; callback: () => void }) => timer(o.delay, true, o.callback) },
  };
  const pass = (ms: number) => {
    for (let left = ms; left > 0; left -= 10) {
      for (const t of [...timers]) {
        if (t.dead || t.paused || (t.at -= 10) > 0) continue;
        if (t.every) t.at = t.every; else t.dead = true;
        t.fn();
      }
      events.emit(Phaser.Scenes.Events.POST_UPDATE);
    }
  };
  return { scene: scene as unknown as Phaser.Scene, raw: scene, pass, close: () => events.emit(Phaser.Scenes.Events.SHUTDOWN) };
}

const rect = (l: number, t: number, w: number, hh: number) => ({ left: l, top: t, right: l + w, bottom: t + hh, width: w, height: hh, x: l, y: t }) as DOMRect;
/** Something on the screen, in the canvas's 960x540 px. */
function thing(tag: 'button' | 'div', l: number, t: number, w: number, hh: number, cls = ''): HTMLElement {
  const el = h(tag, { class: cls });
  el.getBoundingClientRect = () => rect(l, t, w, hh);
  uiRoot().append(el);
  return el;
}
const up = () => [...document.querySelectorAll('.toast-lane .toast:not(.is-waiting)')].map((e) => e.textContent);
const say = (words: string, shown?: () => void) => ({ el: h('div', { class: 'toast' }, words), holdMs: 1000, shown });
const SIZE = { w: 100, h: 20 };

beforeAll(() => {
  Element.prototype.checkVisibility = function (o) { const el = this as HTMLElement; return !el.hidden && !(o?.opacityProperty && el.style.opacity === '0'); };
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => SIZE.w });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => SIZE.h });
  uiRoot().getBoundingClientRect = () => rect(0, 0, 960, 540);
});
beforeEach(() => { uiRoot().replaceChildren(); });

describe('the toast lane', () => {
  it('shows toasts one at a time, in the order they came', () => {
    const { scene, pass } = stage();
    queueToast(scene, say('first')); queueToast(scene, say('second')); queueToast(scene, say('third'));
    expect(up()).toEqual(['first']);
    const seen: string[] = [];
    for (let i = 0; i < 60; i++) { pass(100); const now = up(); expect(now.length).toBeLessThanOrEqual(1); if (now[0] && now[0] !== seen.at(-1)) seen.push(now[0]); }
    expect(seen).toEqual(['first', 'second', 'third']);
    expect(up()).toEqual([]);
  });

  it('runs `shown` when a toast comes up, not when it is queued', () => {
    const { scene, pass } = stage(), shown = vi.fn();
    queueToast(scene, say('first')); queueToast(scene, say('second', shown));
    expect(shown).not.toHaveBeenCalled();
    pass(1500);
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('never takes the pointer', () => {
    const { scene } = stage();
    laneNote(scene, 'Saved');
    expect(document.querySelectorAll('.toast-lane button, .toast-lane [role="dialog"], .toast-lane .ui-interactive').length,
      'ROOT CAUSE: glass.css turns the pointer on for buttons, dialogs and .ui-interactive. FIX: keep all three out of toasts.').toBe(0);
    expect(readFileSync('src/ui/dom/toastLane.css', 'utf8')).toMatch(/\.toast-lane, \.toast-lane \* \{ pointer-events: none; \}/);
  });

  it('puts a plain note in place of the one still up, and ahead of what waits', () => {
    const { scene, pass } = stage();
    laneNote(scene, 'Saved'); laneNote(scene, 'Saved again');
    expect(up()).toEqual(['Saved again']);
    queueToast(scene, say('award')); laneNote(scene, 'Third');
    expect(up()).toEqual(['Third']);
    pass(2500);
    expect(up()).toEqual(['award']);
    laneNote(scene, 'Fourth');
    expect(up(), 'A note pushed an award off the screen.').toEqual(['award']);
    pass(1400);
    expect(up()).toEqual(['Fourth']);
  });

  it('waits while every place is taken, and comes up when one is free', () => {
    const { scene, pass } = stage(), shown = vi.fn(), wall = thing('button', 0, 0, 960, 540);
    queueToast(scene, say('award', shown));
    pass(20_000);
    expect([up(), shown.mock.calls.length]).toEqual([[], 0]);
    wall.hidden = true;
    pass(200);
    expect([up(), shown.mock.calls.length]).toEqual([['award'], 1]);
  });

  it('drops a plain note that is no longer news', () => {
    const { scene, pass } = stage(), wall = thing('button', 0, 0, 960, 540);
    laneNote(scene, 'Saved');
    pass(TOAST.noteStaleMs + 500);
    wall.hidden = true;
    pass(500);
    expect(up()).toEqual([]);
  });

  it('waits behind an open sheet, with its clock stopped', () => {
    const { scene, pass } = stage();
    queueToast(scene, say('award'));
    pass(500);
    const sheet = thing('div', 300, 100, 300, 300);
    sheet.setAttribute('role', 'dialog');
    pass(5000);
    expect(up()).toEqual([]);
    sheet.hidden = true;
    pass(200);
    expect(up()).toEqual(['award']);
    pass(1000);
    expect(up()).toEqual([]);
  });

  it('steps aside when something comes up where it stands', () => {
    const { scene, pass } = stage(), at = () => document.querySelector<HTMLElement>('.toast-lane')!.style.getPropertyValue('--x'), [first, second] = LANES.Sushi.bands;
    queueToast(scene, say('award'));
    expect(at()).toBe(first.x.toFixed(2));
    thing('div', first.x * 2 - 20, first.y * 2 - 10, 40, 20, 'sushi-tag');
    pass(200);
    expect([at(), up()]).toEqual([second.x.toFixed(2), ['award']]);
  });

  it('steps aside in the same frame', () => {
    const { scene, raw } = stage(), at = () => document.querySelector<HTMLElement>('.toast-lane')!.style.getPropertyValue('--x'), [first] = LANES.Sushi.bands;
    queueToast(scene, say('award'));
    thing('button', first.x * 2 - 20, first.y * 2 - 10, 40, 20);
    raw.events.emit(Phaser.Scenes.Events.POST_UPDATE);
    expect(at(), "ROOT CAUSE: the cat's button walks with him at the Harbor, so a toast that only looks now and then covers him. FIX: settle() on POST_UPDATE in toastLane.ts.").not.toBe(first.x.toFixed(2));
  });

  it("stands in a scene's own slot when it has one", () => {
    const { scene } = stage('UpgradeShop');
    thing('div', 400, 470, 240, 50, 'toast-slot');
    queueToast(scene, say('award'));
    const s = document.querySelector<HTMLElement>('.toast-lane')!.style;
    expect([s.getPropertyValue('--x'), s.getPropertyValue('--y'), s.getPropertyValue('--w')]).toEqual(['260.00', '247.50', '120.00']);
  });

  it('leaves nothing behind when the scene closes', () => {
    const { scene, pass, close } = stage(), shown = vi.fn();
    queueToast(scene, say('first')); queueToast(scene, say('second', shown));
    close();
    pass(5000);
    expect([document.querySelectorAll('.toast-lane').length, shown.mock.calls.length]).toEqual([0, 0]);
  });

  it('waits out the fade of a scene that is opening', () => {
    const { scene, raw, pass } = stage();
    raw.cameras.main.fadeEffect.isRunning = true;
    queueToast(scene, say('award'));
    pass(500);
    expect(up()).toEqual([]);
    raw.cameras.main.fadeEffect.isRunning = false;
    pass(200);
    expect(up()).toEqual(['award']);
  });

  it('has every band on the screen', () => {
    for (const { bands } of [...Object.values(LANES), ANY_SCENE]) {
      for (const b of bands) expect([b.x - b.w / 2 >= 0, b.x + b.w / 2 <= 480, b.y - b.h / 2 >= 0, b.y + b.h / 2 <= 270], JSON.stringify(b)).toEqual([true, true, true, true]);
    }
  });
});

describe('every message a kitchen shows', () => {
  it('goes through the lane, not a toast box of its own', () => {
    // The sea's callout stands at the hook, over open water.
    const mayOwn = ['fishingHud.ts'];
    const own = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && !mayOwn.some((m) => f.endsWith(m)) && /class: ['"`][^'"`]*\w-(toast|news)\b/.test(readFileSync(`src/${f}`, 'utf8')));
    expect(own, 'ROOT CAUSE: a box of its own doesn\'t know what it covers. FIX: laneNote() or queueToast() from ui/dom/toastLane.ts').toEqual([]);
  });

  it('waits for a sheet whose layer is still fading in', () => {
    const s = stage(), sheet = h('div', { role: 'dialog' });
    sheet.style.opacity = '0';
    uiRoot().append(sheet);
    laneNote(s.scene, 'Saved');
    s.pass(200);
    expect(up()).toEqual([]);
    sheet.remove();
    s.pass(200);
    expect(up()).toEqual(['Saved']);
  });

  it('at sea leaves only what happens on the hook to the callout', () => {
    const sea = readFileSync('src/scenes/FishingScene.ts', 'utf8');
    const calls = [...sea.matchAll(/this\.popup\((.*)\)/g)].map((m) => m[1]);
    expect(calls).toHaveLength(3);
    expect(calls.every((c) => /LEGENDARY|snapped/.test(c)), 'ROOT CAUSE: the callout stands over the middle of the water, rival and all. FIX: laneNote() for weather, rivals and wishes').toBe(true);
  });

  it('is taken down once it no longer holds, up or waiting', () => {
    const s = stage();
    queueToast(s.scene, say('a trophy'));
    laneNote(s.scene, 'Already cut there');
    hushNote(s.scene);
    s.pass(3000);
    expect(up()).toEqual([]);
    laneNote(s.scene, 'Already cut there');
    s.pass(100);
    expect(up()).toEqual(['Already cut there']);
    hushNote(s.scene);
    expect(up()).toEqual([]);
  });

  it('fits the lane at a readable size: at most 53 letters', () => {
    const lines = ['CookingScene', 'FoodTruckScene', 'SushiScene'].flatMap((f) => [...readFileSync(`src/scenes/${f}.ts`, 'utf8').matchAll(/this\.flash\(([^;]*);/g)].flatMap((m) => [...m[1].matchAll(/'([^']*)'/g)].map((w) => w[1])));
    expect(lines.length).toBeGreaterThan(20);
    expect([...lines, FESTIVAL_HINT].filter((l) => l.length > 53)).toEqual([]);
  });
});
