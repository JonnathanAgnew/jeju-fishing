// Spec 09, Part 1: Polaroid Photo Mode.
import Phaser from 'phaser';
import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mainSource from '../src/main.ts?raw';
import penSource from '../src/ui/dom/penFont.ts?raw';
import storeSource from '../src/state/PhotoStore.ts?raw';
import { ALBUM, CAPTION_MAX, ELSEWHERE, LOOKS, NO_PHOTOS, PICTURE, PLACE_NAMES, PRINT, SWING_MAX, ZOOMS } from '../src/config/photoData';
import { WindowCamera } from '../src/render3d/windowCamera';
import { pivotOf, swingCamera } from '../src/render3d/swing';
import { state, type OldBox } from '../src/state/GameState';
import { PhotoStore, type NewPhoto, type Photo, type PhotoShelf } from '../src/state/PhotoStore';
import { SaveSystem } from '../src/state/SaveSystem';
import { CatchMinigame } from '../src/systems/CatchMinigame';
import { DerbyRound } from '../src/systems/DerbyCast';
import { GrillMinigame } from '../src/systems/GrillMinigame';
import {
  albumFor, albumPage, albumPages, allowsPhotos, clampFrame, clampSwing, cutCaption, defaultCaption, frameSize, FULL_FRAME, groupFor, moveFrame, mustReplace, nthOfDay,
  photoFileName, zoomFrame, type AlbumEntry, type Frame,
} from '../src/systems/PhotoFrame';
import { photoCard } from '../src/ui/photo/polaroid';
import { applyLook } from '../src/ui/photo/picture';
import { onPhotosTaken, PhotoMode, REFUSED } from '../src/ui/photo/photoMode';
import { asHud, hideHud } from '../src/ui/hud';
import { device, initActions, isTyping, onAction, setSteps } from '../src/ui/actions';
import { PAD } from '../src/config/controlsData';
import { secretsIn, stringsIn } from './secretWords';

// ---------- a shelf that lives in memory ----------
class Shelf implements PhotoShelf {
  rows = new Map<number, unknown>();
  private next = 1;
  refuses = false;
  private check() { if (this.refuses) throw new DOMException('full', 'QuotaExceededError'); }
  async all() { this.check(); return [...this.rows.values()]; }
  async add(photo: NewPhoto, instead?: number) { this.check(); if (instead !== undefined) this.rows.delete(instead); const id = this.next++; this.rows.set(id, { ...photo, id }); return id; }
  async put(photo: Photo) { this.check(); this.rows.set(photo.id, photo); }
  async remove(id: number) { this.check(); this.rows.delete(id); }
}
const blob = () => new Blob(['x'], { type: 'image/png' });
const fill = async (store: PhotoStore, n: number, group: AlbumEntry['group'] = 1, day = 3) => { for (let i = 0; i < n; i++) await store.keep({ day, group, caption: `Photo ${i}`, picture: blob() }); };

// ---------- a real Phaser game without a screen ----------
/** A fight, a grill with a flip coming up, and a derby round (the festival at the harbor), all running at once. */
class Busy extends Phaser.Scene {
  fight!: CatchMinigame;
  grill = new GrillMinigame(3);
  derby = new DerbyRound('practice', () => 0.5);
  boat = { x: 0 };
  fuse = 0;
  held = false;
  heard: string[] = [];
  constructor(key = 'Fishing') { super(key); }
  create() {
    this.fight = new CatchMinigame(this, 'red-tilefish', state.rod);
    this.grill.slots[0].fish = { id: 1, tier: 1, species: 'sardine' } as never;
    this.grill.slots[0].cook = 40;
    this.tweens.add({ targets: this.boat, x: 500, duration: 20_000 });
    this.time.delayedCall(60_000, () => undefined);
    setSteps(this, () => 'fishing.sea');
    onAction(this, (e) => {
      if (e.down) this.heard.push(e.id);
      if (e.id === 'drop') this.held = e.down;
    });
  }
  update(_t: number, ms: number) {
    const dt = ms / 1000;
    this.fuse += dt;
    this.fight.update(dt, { left: false, right: false, pointerX: null });
    this.grill.update(dt); this.derby.update(dt);
    state.money += 0.01;
  }
  snapshot(): string {
    const { scene: _a, root: _b, g: _c, fx: _d, callout: _e, prompt: _f, status: _g, lastBanner: _h, ...fight } = this.fight as unknown as Record<string, unknown>;
    const clock = (this.time as unknown as { _active: { elapsed: number }[] })._active.map((e) => e.elapsed);
    return JSON.stringify({ fight, grill: this.grill, ring: this.grill.flipRing(0), derby: this.derby, at: this.derby.rings.map((r) => r.at(this.derby.clock)), boat: this.boat, fuse: this.fuse, held: this.held, clock, save: state.toSave() });
  }
}
/** Keys a plain listener on the window got to hear. */
const leaked: string[] = [];
let game: Phaser.Game, shelf: Shelf, mode: PhotoMode, now = 0;
const busy = () => game.scene.getScene('Fishing') as Busy;
/** Run the game for `n` frames, as the browser would. */
const run = (n = 1) => { for (let i = 0; i < n; i++) { now = Math.max(now, Date.now()) + 16; vi.setSystemTime(now); game.headlessStep(now, 16); } };
const press = (code: string, key = code, init: KeyboardEventInit = {}, on: EventTarget = window) => on.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true, ...init }));
const release = (code: string) => window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((ok) => setTimeout(ok, 0)); };
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('.photo-ui button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const note = () => document.querySelector('.ph-note')?.textContent;
const openCamera = async () => { press('KeyC', 'c'); release('KeyC'); run(); await settle(); };
const isOpen = () => document.querySelector('.photo-ui') !== null;

beforeAll(async () => {
  Object.assign(document, { fonts: { load: async () => [], ready: Promise.resolve() } });
  // The handwriting's stylesheet is already there, so nothing is fetched.
  document.head.innerHTML = `<link href="${/https:[^']+/.exec(penSource)![0]}">`;
  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,iVBORw0KGgo=';
  Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined });
  mode = undefined as never;
  game = new Phaser.Game({ type: Phaser.HEADLESS, width: 960, height: 540, scene: [], audio: { noAudio: true }, banner: false });
  shelf = new Shelf();
  // One listener for good, as in the game: each test swaps what is behind it.
  mode = new PhotoMode(game, new PhotoStore(async () => shelf));
  initActions({ padLost: () => undefined, padPressed: () => undefined });
  for (const type of ['keydown', 'keyup'] as const) window.addEventListener(type, (e) => { leaked.push(e.code); });
  await vi.waitFor(() => { if (!game.isRunning) throw new Error('booting'); });
  game.loop.stop();
  vi.useFakeTimers({ toFake: ['Date'] });
  now = Date.now();
});
afterAll(() => { vi.useRealTimers(); game.destroy(true); });
beforeEach(() => {
  state.newGame(); state.day = 12;
  shelf = new Shelf();
  (mode as unknown as { store: PhotoStore }).store = new PhotoStore(async () => shelf);
  (mode as unknown as { loose: Map<number, number> }).loose.clear();
  game.scene.add('Fishing', Busy, true);
  run(5);
});
afterEach(async () => {
  for (let i = 0; i < 3 && isOpen(); i++) { press('Escape', 'Escape'); await settle(); }
  for (const s of game.scene.getScenes(false)) game.scene.remove(s.scene.key);
  run();
});

describe('where Photo Mode opens', () => {
  const list = /scene: \[([^\]]+)\]/.exec(mainSource)![1].split(',').map((s) => s.trim()).filter(Boolean);
  const sources = import.meta.glob('../src/scenes/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const keys = list.map((name) => /super\('(\w+)'\)/.exec(sources[`../src/scenes/${name}.ts`])![1]);

  it('every scene in main.ts, except a short named list', () => {
    expect(keys.length).toBeGreaterThan(20);
    expect(NO_PHOTOS).toEqual(['Boot']);
    expect(keys.filter((k) => !allowsPhotos(k))).toEqual(['Boot']);
  });
  it('and every one of them has a name for the caption', () => {
    expect(keys.filter((k) => allowsPhotos(k) && !PLACE_NAMES[k]), 'ROOT CAUSE: a scene in main.ts has no caption. FIX: name the place in PLACE_NAMES (src/config/photoData.ts).').toEqual([]);
  });
  it('C opens it once for the whole game, and the pause menu has a button', async () => {
    expect(mainSource).toContain('initPhotoMode(game)');
    await openCamera();
    expect(isOpen()).toBe(true);
    press('KeyC', 'c'); await settle();
    expect(isOpen()).toBe(false);
  });
  it('not while typing, with Ctrl held, or on a held key', async () => {
    const box = document.body.appendChild(document.createElement('input'));
    expect(isTyping(box)).toBe(true);
    press('KeyC', 'c', {}, box); expect(isOpen() || busy().sys.isPaused()).toBe(false);
    press('KeyC', 'c', { ctrlKey: true }); expect(busy().sys.isPaused()).toBe(false);
    press('KeyC', 'c', { repeat: true }); expect(busy().sys.isPaused()).toBe(false);
    box.remove();
  });
  it('not while one scene is leaving for another', () => {
    busy().cameras.main.fadeOut(200);
    press('KeyC', 'c');
    expect(busy().sys.isPaused()).toBe(false);
  });
});

describe('framing', () => {
  const inside = (f: Frame) => { const { w, h } = frameSize(f.zoom); return f.x >= 0 && f.y >= 0 && f.x + w <= PICTURE.w && f.y + h <= PICTURE.h; };
  it.each(ZOOMS.map((z) => [z]))('never leaves the world at %ix', (zoom) => {
    for (const x of [-5000, -1, 0, 333.3, 700, 5000, NaN]) for (const y of [-5000, 0, 111.5, 400, 5000]) expect(inside(clampFrame({ x, y, zoom })), `${x},${y}`).toBe(true);
    let f: Frame = { x: 0, y: 0, zoom };
    for (let i = 0; i < 400; i++) { f = moveFrame(f, Math.sin(i * 1.7) * 400, Math.cos(i * 2.3) * 300); expect(inside(f)).toBe(true); }
  });
  it('zooms one step at a time from 1x to 3x, on the point under the pointer', () => {
    let f = FULL_FRAME;
    for (let i = 0; i < 5; i++) f = zoomFrame(f, 1, 1, 1);
    expect(f).toEqual({ x: 640, y: 360, zoom: 3 });
    for (let i = 0; i < 5; i++) f = zoomFrame(f, -1);
    expect(f).toEqual(FULL_FRAME);
    const mid = zoomFrame({ x: 0, y: 0, zoom: 1 }, 1, 0.25, 0.75);
    expect(Math.hypot(mid.x + 0.25 * 480 - 0.25 * 960, mid.y + 0.75 * 270 - 0.75 * 540)).toBeLessThanOrEqual(1);
  });
  it('the swing stops at 12 degrees', () => {
    expect([clampSwing(40), clampSwing(-40), clampSwing(7), clampSwing(NaN)]).toEqual([SWING_MAX, -SWING_MAX, 7, 0]);
    expect(SWING_MAX).toBe(12);
  });
  it.each([5, 12, 90])('in 3D, %i degrees keeps the sprites\' plane in place, and the camera goes back where it was', (asked) => {
    const cam = new WindowCamera(240, 135);
    cam.eye.set(0, 4, 26);
    cam.frame({ x: 0, y: 0, w: 480, h: 270, look: { x: 0, y: 0 }, reducedMotion: false });
    const at = ([x, y, z]: readonly number[]) => new THREE.Vector3(x, y, z).project(cam);
    const spots = [[-9, 5, 0], [0, 0, 0], [11, -6, 0]] as const, was = spots.map(at), far = at([0, 0, -40]), lens = cam.projectionMatrix.clone(), eye = cam.position.clone();
    const pivot = pivotOf(cam), back = swingCamera(cam, asked, pivot);
    expect(pivot).toBeCloseTo(26);
    expect((Math.atan2(cam.position.x - eye.x, pivot) * 180) / Math.PI).toBeCloseTo(Math.min(asked, 12));
    spots.forEach((s, i) => { expect(at(s).x).toBeCloseTo(was[i].x, 6); expect(at(s).y).toBeCloseTo(was[i].y, 6); });
    expect(Math.abs(at([0, 0, -40]).x - far.x)).toBeGreaterThan(0.02);
    back();
    expect(cam.position).toEqual(eye); expect(cam.projectionMatrix.elements).toEqual(lens.elements);
  });
});

describe('the frozen moment', () => {
  it('opening, taking a photo and leaving during a fight, a flip and a derby changes no timer, position, money or save field but the photo count', async () => {
    const before = busy().snapshot(), again = JSON.parse(before) as { fuse: number };
    await openCamera();
    leaked.length = 0;
    run(200);
    press('Digit3', '3'); press('Equal', '+'); press('ArrowRight', 'ArrowRight');
    press('Space', ' '); release('Space'); await settle();
    expect(shelf.rows.size).toBe(1);
    run(200); await settle();
    press('Escape', 'Escape'); await settle();
    expect(isOpen()).toBe(false);
    // The one thing a photo adds to a run is the count behind the "Say cheese" trophy.
    expect(state.trophyCounts.photos).toBe(1);
    state.trophyCounts.photos = 0;
    expect(busy().snapshot()).toBe(before);
    expect(busy().heard).toEqual([]);
    expect(leaked, 'ROOT CAUSE: a key pressed in Photo Mode reached the game. FIX: open its sheet with exclusive: true.').toEqual([]);
    // One frame later exactly one frame has passed, tweens included.
    const x = busy().boat.x;
    run();
    expect(busy().fuse).toBeCloseTo(again.fuse + 0.016, 5);
    expect(busy().boat.x - x).toBeCloseTo((500 * 16) / 20_000, 3);
  });
  it('a hook held down with Space lets go afterwards if Space came up meanwhile, and stays down if it did not', async () => {
    press('Space', ' '); expect(busy().held).toBe(true);
    await openCamera();
    release('Space'); expect(busy().held).toBe(true);
    press('Escape', 'Escape'); await settle();
    expect(busy().held).toBe(false);
    press('Space', ' '); await openCamera(); press('Escape', 'Escape'); await settle();
    expect(busy().held).toBe(true);
  });
  it('over a paused scene, only what was running starts again', async () => {
    class Book extends Phaser.Scene { constructor() { super('FishJournal'); } create() { setSteps(this, () => 'logbook.pages'); } }
    busy().scene.pause();
    game.scene.add('FishJournal', Book, true); run(2);
    await openCamera();
    press('Escape', 'Escape'); await settle();
    expect([busy().sys.isPaused(), game.scene.isActive('FishJournal')]).toEqual([true, true]);
  });
  it('HUD drawn in Phaser is left out, inside containers too, and comes back as it was', () => {
    const s = busy(), world = s.add.graphics(), group = s.add.container(0, 0), mark = asHud(s.add.graphics()), plain = s.add.graphics();
    group.add([mark, plain]); mark.cameraFilter = 6;
    const cam = s.cameras.main, meter = (s.fight as unknown as { root: Phaser.GameObjects.Container }).root;
    const back = hideHud([s]);
    expect([world, plain, group].every((o) => o.willRender(cam))).toBe(true);
    expect([mark, meter].some((o) => o.willRender(cam))).toBe(false);
    back();
    expect([mark.cameraFilter, meter.cameraFilter, meter.willRender(cam)]).toEqual([6, 0, true]);
  });
});

describe('with a gamepad', () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), pad = { index: 0, connected: true, buttons, axes: [0, 0, 0, 0] };
  const VIEW = 8, A = 0, B = 1, RT = 7, X = 2;
  const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const hold = async (b: number, ms: number) => { buttons[b] = { pressed: true, value: 1 }; await wait(ms); buttons[b] = { pressed: false, value: 0 }; await wait(60); if (busy().sys.isPaused()) run(); await settle(); };
  const frame = () => (document.querySelector('.ph-zoom__at')!.textContent);
  beforeEach(() => { Object.assign(navigator, { getGamepads: () => [pad] }); });
  afterEach(async () => { pad.axes = [0, 0, 0, 0]; device.key(); await wait(40); });

  it('View opens it when held, never when tapped, and the way out leaves the game untouched', async () => {
    await hold(VIEW, 120);
    expect(isOpen()).toBe(false);
    const before = busy().snapshot();
    await hold(VIEW, PAD.holdSec * 1000 + 150);
    expect(isOpen()).toBe(true);
    await hold(RT, 60);
    expect(frame()).toBe('2x');
    await hold(B, 60);
    expect([isOpen(), busy().heard]).toEqual([false, []]);
    expect(busy().snapshot()).toBe(before);
  });
  it('A takes the photo, X saves it and B puts it in the album', async () => {
    const names: string[] = [], click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
    await hold(VIEW, PAD.holdSec * 1000 + 150);
    await hold(A, 60);
    expect([shelf.rows.size, note()]).toEqual([1, 'Photo taken. Y changes the words.']);
    await hold(X, 60);
    await vi.waitFor(() => expect(names).toEqual(['jeju-day-12.png']));
    await hold(B, 60);
    expect([isOpen(), busy().heard]).toEqual([false, []]);
    click.mockRestore();
  });
  it('a button held when it opened and let go inside is let go for the game afterwards', async () => {
    buttons[A] = { pressed: true, value: 1 }; await wait(60);
    expect(busy().held).toBe(true);
    await hold(VIEW, PAD.holdSec * 1000 + 150);
    buttons[A] = { pressed: false, value: 0 }; await wait(60);
    expect([isOpen(), busy().held]).toEqual([true, true]);
    await hold(B, 60);
    expect(busy().held).toBe(false);
  });
});

describe('the words and the file', () => {
  it('a caption is cut at 40 characters', async () => {
    expect(CAPTION_MAX).toBe(40);
    expect(cutCaption('x'.repeat(41))).toBe('x'.repeat(40));
    expect([...cutCaption('🐟'.repeat(50))]).toHaveLength(40);
    expect(cutCaption(' a\n b')).toBe('a b');
    const store = new PhotoStore(async () => shelf), kept = await store.keep({ day: 1, group: 1, caption: 'y'.repeat(99), picture: blob() });
    expect(kept!.caption).toHaveLength(40);
    await store.reword(kept!, 'z'.repeat(99));
    expect((await store.list())![0].caption).toBe('z'.repeat(40));
    for (const k of [...Object.keys(PLACE_NAMES), 'Nowhere']) expect([...`${PLACE_NAMES[k] ?? ELSEWHERE}, Day 9999`].length, k).toBeLessThanOrEqual(40);
  });
  it('is shown as plain text even if it holds HTML', () => {
    const html = '<img src=x onerror=alert(1)><b>hi</b>', { el } = photoCard({ id: 1, day: 1, group: 1, caption: html, picture: blob() });
    expect(el.querySelector('b')).toBeNull();
    expect(el.querySelectorAll('img')).toHaveLength(1);
    expect(el.querySelector('figcaption')!.textContent).toBe(html);
  });
  it('starts as the place and the day', () => { expect(defaultCaption('UpgradeShop', 12)).toBe('Harbor, Day 12'); });
  it('is jeju-day-12.png, and the second that day jeju-day-12-2.png', async () => {
    expect([photoFileName(12, 1), photoFileName(12, 2)]).toEqual(['jeju-day-12.png', 'jeju-day-12-2.png']);
    const shown = [{ id: 9, day: 12, group: 1 }, { id: 7, day: 11, group: 1 }, { id: 4, day: 12, group: 1 }] as AlbumEntry[];
    expect([nthOfDay(shown, shown[2]), nthOfDay(shown, shown[0]), nthOfDay(shown, shown[1])]).toEqual([1, 2, 1]);
    const names: string[] = [], click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
    await openCamera();
    for (let i = 0; i < 2; i++) {
      press('Space', ' '); release('Space'); await settle();
      button('Save as PNG').click(); await vi.waitFor(() => expect(names).toHaveLength(i + 1));
      button('Take another').click();
    }
    expect(names).toEqual(['jeju-day-12.png', 'jeju-day-12-2.png']);
    click.mockRestore();
  });
  it('the print is 1040 x 700 round a 960 x 540 picture', () => {
    expect(PRINT).toMatchObject({ w: 1040, h: 700, edge: 40 });
    expect([PRINT.w - PICTURE.w, PICTURE.h]).toEqual([80, 540]);
  });
  it('Plain changes nothing, and the other three each look different', () => {
    expect(LOOKS.map((l) => l.name)).toEqual(['Plain', 'Warm', 'Faded', 'Moonlight']);
    const worn = LOOKS.map((l) => { const d = new Uint8ClampedArray([200, 120, 60, 255]); applyLook(d, 1, 1, l); return [...d].join(); });
    expect(worn[0]).toBe('200,120,60,255');
    expect(new Set(worn).size).toBe(4);
  });
});

describe('a full album', () => {
  const take = async () => { await openCamera(); press('Space', ' '); release('Space'); await settle(); };
  it('shows 6 a page, newest first', () => {
    const shown = albumFor(Array.from({ length: 13 }, (_, i) => ({ id: i + 1, day: 1, group: 1 as const })), 'shut');
    expect(ALBUM).toEqual({ max: 60, perPage: 6 });
    expect([albumPages(0), albumPages(13), albumPage(shown, 0).map((p) => p.id), albumPage(shown, 2)]).toEqual([1, 3, [13, 12, 11, 10, 9, 8], [shown[12]]]);
  });
  it('the 61st photo asks which to replace, and cancelling keeps all 60', async () => {
    const store = new PhotoStore(async () => shelf);
    await fill(store, 59);
    await take();
    expect([document.querySelector('.ph-replace'), shelf.rows.size]).toEqual([null, 60]);
    press('Escape', 'Escape');
    const before = JSON.stringify([...shelf.rows.keys()]);
    await take();
    expect(document.querySelectorAll('.ph-pick')).toHaveLength(60);
    expect(shelf.rows.size).toBe(60);
    button('Keep all 60').click(); await settle();
    expect(document.querySelector('.ph-replace')).toBeNull();
    expect(JSON.stringify([...shelf.rows.keys()])).toBe(before);
    expect(button('Save as PNG')).toBeTruthy();
  });
  it.each([['Escape', () => press('Escape', 'Escape')], ['Done', () => button('Done').click()], ['Take another', () => button('Take another').click()]])('%s pressed before the album has answered still gets the question', async (_, hurry) => {
    await fill(new PhotoStore(async () => shelf), 60);
    let answer = () => {};
    const all = shelf.all.bind(shelf), slow = new Promise<void>((ok) => { answer = ok; });
    shelf.all = async () => { await slow; return all(); };
    await take(); hurry(); await settle();
    expect(document.querySelector('.is-developed'), 'ROOT CAUSE: the photo left the screen before anyone knew the album was full, so it was lost without a word. FIX: go() in photoMode.ts waits for the answer.').not.toBeNull();
    answer(); await settle();
    expect(document.querySelectorAll('.ph-pick')).toHaveLength(60);
    button('Keep all 60').click(); await settle();
    expect([shelf.rows.size, note()!.includes('Save as PNG')]).toEqual([60, true]);
  });
  it('with room in the album, a quick way out is taken as soon as it answers', async () => {
    let answer = () => {};
    const all = shelf.all.bind(shelf), slow = new Promise<void>((ok) => { answer = ok; });
    shelf.all = async () => { await slow; return all(); };
    await take(); press('Escape', 'Escape'); answer(); await settle();
    expect([isOpen(), shelf.rows.size]).toEqual([false, 1]);
  });
  it('Escape keeps them all too, and picking one swaps just that one', async () => {
    await fill(new PhotoStore(async () => shelf), 60);
    await take(); press('Escape', 'Escape'); await settle();
    expect([shelf.rows.size, isOpen()]).toEqual([60, true]);
    button('Take another').click(); press('Space', ' '); release('Space'); await settle();
    const swap = button('Replace this photo');
    expect(swap.disabled).toBe(true);
    document.querySelectorAll<HTMLButtonElement>('.ph-pick')[59].click(); swap.click(); await settle();
    expect([shelf.rows.size, shelf.rows.has(1), shelf.rows.has(61)]).toEqual([60, false, true]);
  });
});

describe('a browser that refuses to store photos', () => {
  it.each([['at once', () => { shelf.refuses = true; }], ['when it is asked to open', () => { (mode as unknown as { store: PhotoStore }).store = new PhotoStore(async () => { throw new Error('SecurityError'); }); }]])('%s: one clear message, and the PNG still saves', async (_, refuse) => {
    refuse();
    const names: string[] = [], click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
    await openCamera();
    press('Space', ' '); release('Space'); await settle();
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(note()).toBe(REFUSED);
    button('Save as PNG').click();
    await vi.waitFor(() => expect(names).toEqual(['jeju-day-12.png']));
    button('Take another').click(); press('Space', ' '); release('Space'); await settle();
    button('Save as PNG').click();
    await vi.waitFor(() => expect(names).toEqual(['jeju-day-12.png', 'jeju-day-12-2.png']));
    click.mockRestore();
  });
});

describe('leaving before the photo is stored', () => {
  const ways: [string, () => void][] = [['Escape', () => press('Escape', 'Escape')], ['Done', () => button('Done').click()], ['Take another', () => button('Take another').click()]];
  const slowly = (end: () => Promise<unknown>) => {
    let land = () => {};
    const add = shelf.add.bind(shelf), wait = new Promise<void>((ok) => { land = ok; });
    shelf.add = async (photo, instead) => { await wait; await end(); return add(photo, instead); };
    return () => land();
  };
  const full = async () => { throw new DOMException('full', 'QuotaExceededError'); };
  const LOST = 'ROOT CAUSE: the photo left the screen before the browser had stored it, so a refusal reached nobody. FIX: go() in photoMode.ts waits for store.keep().';
  it.each(ways)('%s, and the write is refused: the photo stays, with the message', async (_, hurry) => {
    const land = slowly(full);
    await openCamera(); press('Space', ' '); release('Space'); await settle();
    hurry(); await settle();
    expect(document.querySelector('.is-developed'), LOST).not.toBeNull();
    land(); await settle();
    expect([note(), shelf.rows.size, isOpen()], LOST).toEqual([REFUSED, 0, true]);
    hurry(); await settle();
    expect(document.querySelector('.is-developed')).toBeNull();
  });
  it.each(ways)('%s, and the write goes through: it leaves then, with the photo kept', async (_, hurry) => {
    const land = slowly(async () => undefined);
    await openCamera(); press('Space', ' '); release('Space'); await settle();
    hurry(); land(); await settle();
    expect([document.querySelector('.is-developed'), shelf.rows.size]).toEqual([null, 1]);
  });
  it('a refused swap in a full album keeps the old photo and says so', async () => {
    await fill(new PhotoStore(async () => shelf), 60);
    const land = slowly(full);
    await openCamera(); press('Space', ' '); release('Space'); await settle();
    document.querySelectorAll<HTMLButtonElement>('.ph-pick')[59].click(); button('Replace this photo').click(); await settle();
    press('Escape', 'Escape'); land(); await settle();
    expect([note(), shelf.rows.size, shelf.rows.has(1), isOpen()], LOST).toEqual([REFUSED, 60, true, true]);
  });
});

describe('a new game, and photos that wait', () => {
  it('leaves the album as it was', async () => {
    const store = new PhotoStore(async () => shelf);
    await fill(store, 8); await fill(store, 2, 2);
    const before = [...shelf.rows.keys()];
    state.newGame(); SaveSystem.save(); SaveSystem.clear();
    expect([...shelf.rows.keys()]).toEqual(before);
    expect(albumFor((await store.list())!, state.oldBox)).toHaveLength(8);
  });
  it.each([
    ['with the box open', 'open', 'UpgradeShop'], ['on the voyage', 'open', 'Voyage'], ['in the cove', 'sailed', 'Cove'], ['on a save that has sailed', 'sailed', 'Fishing'],
  ] as [string, OldBox, string][])('one taken %s is hidden and uncounted until this save sails', async (_, box, where) => {
    await fill(new PhotoStore(async () => shelf), 2);
    if (where !== 'Fishing') { game.scene.remove('Fishing'); game.scene.add(where, new Busy(where), true); run(3); }
    state.oldBox = box;
    await openCamera(); press('Space', ' '); release('Space'); await settle();
    const all = (await new PhotoStore(async () => shelf).list())!, mine = all[2];
    expect(all).toHaveLength(3);
    for (const early of ['shut', 'open'] as const) expect(albumFor(all, early).map((p) => p.id)).toEqual([2, 1]);
    expect(albumFor(all, 'sailed').map((p) => p.id)).toEqual([3, 2, 1]);
    // Nothing in the row, or on screen, says why.
    expect(secretsIn(JSON.stringify({ ...mine, picture: null }))).toEqual([]);
    expect(mine.caption).toBe(`${PLACE_NAMES[where] ?? ELSEWHERE}, Day 12`);
    expect(Object.keys(mine).sort()).toEqual(['caption', 'day', 'group', 'id', 'picture']);
    expect(note()).toBe('Photo taken. Click the words to change them.');
  });
  it('60 visible and 5 hidden become 65 after sailing, and the next one asks which to replace', async () => {
    const store = new PhotoStore(async () => shelf);
    await fill(store, 60);
    state.oldBox = 'open';
    for (let i = 0; i < 5; i++) {
      expect(mustReplace((await store.list())!, 'open')).toBe(false);
      await openCamera(); press('Space', ' '); release('Space'); await settle();
      expect(document.querySelector('.ph-replace')).toBeNull();
      press('Escape', 'Escape'); await settle();
    }
    const all = (await store.list())!;
    expect([all.length, albumFor(all, 'shut').length, albumFor(all, 'sailed').length]).toEqual([65, 60, 65]);
    state.oldBox = 'sailed';
    await openCamera(); press('Space', ' '); release('Space'); await settle();
    expect(document.querySelectorAll('.ph-pick')).toHaveLength(65);
    button('Keep all 65').click(); await settle();
    expect(shelf.rows.size).toBe(65);
  });
  it('a browser that never answers lets go after 4 seconds with the message, and a photo that lands later still tells an open album', async () => {
    let land = () => {}, giveUp = () => {}, heard = 0;
    const add = shelf.add.bind(shelf), off = onPhotosTaken(() => { heard = shelf.rows.size; });
    shelf.add = async (photo) => { await new Promise<void>((ok) => { land = ok; }); return add(photo); };
    const later = setTimeout, clock = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms: number) => { if (ms === 4000) { giveUp = fn; return 0; } return later(fn, ms); }) as never);
    await openCamera();
    press('Space', ' '); await settle();
    press('Escape', 'Escape'); await settle();
    expect([isOpen(), note()]).toEqual([true, 'Putting it in your album...']);
    giveUp();
    expect([isOpen(), note()]).toEqual([true, REFUSED]);
    press('Escape', 'Escape'); await settle();
    expect([isOpen(), heard]).toEqual([false, 0]);
    land(); await settle(); off(); clock.mockRestore();
    expect(heard, 'ROOT CAUSE: the album is told only when Photo Mode closes, before a slow browser has stored the photo. FIX: tell it when the photo is stored.').toBe(1);
  });
  it("the night's receipt carries the day that just ended", async () => {
    if (!game.scene.getScene('NightSummary')) { game.scene.add('NightSummary', new Busy('NightSummary'), true); run(3); }
    await openCamera();
    press('Space', ' '); await settle();
    expect([...shelf.rows.values()]).toMatchObject([{ day: 11, caption: 'After closing, Day 11' }]);
    press('Escape', 'Escape'); game.scene.remove('NightSummary');
  });
  it('photos never touch the save, and nothing written for them gives the ending away', () => {
    // How many were taken is a trophy's count. The pictures and their words stay out.
    const { photos, ...counts } = state.trophyCounts;
    expect(photos).toBeTypeOf('number');
    expect(JSON.stringify({ ...state.toSave(), trophyCounts: counts })).not.toMatch(/photo/i);
    expect([groupFor('shut'), groupFor('open'), groupFor('sailed')]).toEqual([1, 2, 2]);
    expect(stringsIn([PLACE_NAMES, ELSEWHERE, LOOKS]).flatMap(secretsIn)).toEqual([]);
    expect(Object.keys(PLACE_NAMES).join()).not.toMatch(/voyage|cove/i);
    expect(storeSource).not.toMatch(/ending|voyage|cove|secret|hidden|sail/i);
  });
  it('a broken row is skipped, not shown', async () => {
    shelf.rows.set(1, { id: 1, day: 'x', caption: 5, group: 1, picture: blob() }); shelf.rows.set(2, { id: 2 }); shelf.rows.set(3, null);
    expect(await new PhotoStore(async () => shelf).list()).toEqual([{ id: 1, day: 1, caption: '5', group: 1, picture: expect.any(Blob) }]);
  });
});
