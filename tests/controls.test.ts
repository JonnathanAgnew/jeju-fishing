// Spec 11, Part 1: the table of controls, the guide built from it, and the focus ring.
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindingOf, GUIDE, STEP_IDS, STEPS, type ActionId, type StepId } from '../src/config/controlsData';
import { allowsPhotos } from '../src/systems/PhotoFrame';
import { guidePages } from '../src/ui/dom/controlsGuide';
import { nextSpot, type Box, type Dir, type Spot } from '../src/ui/dom/focus';
import { device, openSheet } from '../src/ui/actions';
import { secretsIn, stringsIn } from './secretWords';

const all = STEP_IDS.flatMap((id) => STEPS[id].actions.map((a) => ({ id, a })));
const main = readFileSync('src/main.ts', 'utf8');
const SCENES = [...main.slice(main.indexOf('scene: ['), main.indexOf('],', main.indexOf('scene: ['))).matchAll(/(\w+)Scene\b/g)].map((m) => m[1]);
/** Class names whose Phaser key is different. */
const keyOf = (name: string): string => /super\('(\w+)'\)/.exec(readFileSync(`src/scenes/${name}Scene.ts`, 'utf8'))![1];

describe('the table', () => {
  it('every action has a key or mouse control, a pad control and a label', () => {
    for (const { id, a } of all) {
      expect(a.label, `${id}/${a.id}`).toBeTruthy();
      expect(!!(a.keys?.length || a.mouse || a.keyText), `${id}/${a.id} has no key or mouse control`).toBe(true);
      const pad = a.pad ?? (a.alias ? bindingOf(id, a.alias as ActionId).pad : undefined);
      expect(pad?.length, `${id}/${a.id} has no pad control`).toBeTruthy();
    }
  });

  it('no step gives one input two jobs, counting a tap and a hold apart', () => {
    for (const id of STEP_IDS) {
      const seen = new Map<string, string>();
      for (const a of STEPS[id].actions) for (const input of [...(a.keys ?? []), ...(a.pad ?? []).map((b) => `${a.hold ? 'hold' : 'press'} ${b}`)]) {
        expect(seen.get(input), `${id}: ${input} does ${seen.get(input)} and ${a.id}`).toBeUndefined();
        seen.set(input, a.id);
      }
      expect(new Set(STEPS[id].actions.map((a) => a.id)).size, id).toBe(STEPS[id].actions.length);
    }
  });

  it.each<[StepId, ActionId[]]>([
    ['truck.bake', ['bake', 'quickBake']], ['truck.window', ['guestPrev', 'guestNext', 'fill', 'sauce', 'garnish', 'serve', 'smoothies', 'wall', 'closeUp', 'petCat', 'rubCat', 'treat', 'laser', 'laserDot']],
    ['truck.smoothie', ['fruitPrev', 'fruitNext', 'fruit', 'blend', 'back']], ['grill.cook', ['guestPrev', 'guestNext', 'start', 'season', 'topping', 'lid', 'flip', 'fan', 'serve', 'garnish', 'juicer', 'wall', 'closeUp']],
    ['sushi.counter', ['guestPrev', 'guestNext', 'start', 'bar', 'wall', 'trophies', 'closeUp']], ['sushi.slice', ['stick', 'tilt', 'cut', 'wipe', 'done']], ['sushi.build', ['partPrev', 'partNext', 'part', 'finishPrev', 'finishNext', 'serve']],
    ['sushi.bar', ['pour', 'shake', 'stir', 'garnishPrev', 'garnishNext', 'hand', 'back']], ['wall.trophies', ['choose', 'back']],
    ['studio.paint', ['stick', 'paint', 'toolPrev', 'toolNext', 'swatchLeft', 'swatchRight', 'undo', 'clear', 'restore', 'hullOrFlag', 'leave']], ['replays.list', ['choose', 'back']], ['cutscene.play', ['skip']],
    ['fishing.paper', ['go', 'slowTide', 'postcards']], ['photo.frame', ['take', 'zoomIn', 'zoomOut', 'lookPrev', 'lookNext', 'swing']], ['photo.print', ['savePng', 'caption']],
    ['logbook.album', ['choose', 'savePng', 'caption', 'deletePhoto', 'back']], ['harbor.cat', ['petCat', 'rubCat', 'treat', 'yarn', 'laser', 'laserDot']],
    ['derby.cast', ['cast', 'ringPrev', 'ringNext', 'leave']], ['volley.play', ['stick', 'hit', 'leave']], ['far.crossing', ['skip', 'pause']], ['far.shore', ['stick', 'use', 'stand', 'pause']],
  ])('%s has its own pad buttons for everything the specs ask', (step, ids) => {
    for (const id of ids) expect(bindingOf(step, id).pad?.length, `${step}/${id}`).toBeTruthy();
  });

  it('sanding and the other tools are walked to with LB and RB', () => { expect(bindingOf('studio.paint', 'sand').alias).toBe('toolNext'); });

  it('Photo Mode is a hold of View in every scene that allows it', () => {
    for (const s of SCENES.map(keyOf).filter(allowsPhotos)) {
      const steps = STEP_IDS.filter((id) => STEPS[id].scenes !== 'any' && STEPS[id].scenes.includes(s));
      expect(steps.length, s).toBeGreaterThan(0);
      for (const id of steps) expect(bindingOf(id, 'photo'), id).toMatchObject({ pad: ['View'], hold: true });
    }
  });

  it('every prompt in the code names a control that exists', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    const refs = files.flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/'([a-z]+\.[a-z]+)\/([a-zA-Z]+)'/g)].map((m) => [f, m[1], m[2]]));
    expect(refs.length).toBeGreaterThan(20);
    for (const [f, step, id] of refs) expect(() => bindingOf(step as StepId, id as ActionId), `${f}: ${step}/${id}`).not.toThrow();
  });
});

describe('the Controls guide', () => {
  const listed = (sailed: boolean) => guidePages(sailed).flatMap((p) => p.steps.map((s) => s.id));

  it('lists every step, so every scene in main.ts', () => {
    expect([...GUIDE.flatMap((g) => g.steps)].sort()).toEqual([...STEP_IDS].sort());
    const scenes = new Set(listed(false).flatMap((id) => (STEPS[id].scenes === 'any' ? [] : [...STEPS[id].scenes])));
    // Boot is only the moment before the first picture.
    for (const s of SCENES.filter((n) => n !== 'Boot').map(keyOf)) expect(scenes.has(s), s).toBe(true);
  });

  it('keeps what comes later out, with no gap or hint, until the save has sailed', () => {
    const before = guidePages(false), words = stringsIn(before);
    expect(words.flatMap(secretsIn)).toEqual([]);
    expect(words.filter((w) => /shore|crossing|voyage|cove|ending|slow tide|postcard|far\./i.test(w))).toEqual([]);
    expect(before.every((p) => p.steps.length && p.steps.every((s) => s.rows.length))).toBe(true);
    expect(listed(true)).toEqual(expect.arrayContaining(['far.crossing', 'far.shore']));
  });
});

describe('the focus ring', () => {
  const box = (left: number, top: number, w = 80, h = 30): Box => ({ left, top, right: left + w, bottom: top + h });
  /** Three columns of cards, the last one shorter, with a wide button under them. */
  const page: Spot[] = [box(0, 0), box(100, 0), box(200, 0), box(0, 50), box(100, 50), box(200, 50), box(0, 100), box(100, 100), box(0, 150, 280)].map((b) => ({ box: b, layer: 0 }));

  it('each direction moves to the nearest control', () => {
    const from = (i: number, d: Dir) => nextSpot(page[i].box, page, d);
    expect([from(4, 'up'), from(4, 'down'), from(4, 'left'), from(4, 'right')]).toEqual([1, 7, 3, 5]);
    expect([from(0, 'up'), from(0, 'left')]).toEqual([-1, -1]);
    // A shorter last row: the nearest card in it comes before the wide button further down.
    expect(from(5, 'down')).toBe(7);
    expect(from(7, 'down')).toBe(8);
    expect(from(8, 'up')).toBe(7);
  });

  it('every control can be reached from every other', () => {
    for (let s = 0; s < page.length; s++) {
      const seen = new Set([s]), todo = [s];
      while (todo.length) for (const d of ['up', 'down', 'left', 'right'] as const) { const n = nextSpot(page[todo[0]].box, page, d); if (n >= 0 && !seen.has(n)) { seen.add(n); todo.push(n); } if (d === 'right') todo.shift(); }
      expect(seen.size, `from ${s}`).toBe(page.length);
    }
  });

  it('never lands under an open sheet', () => {
    const sheet = { box: box(90, -10, 200, 100), layer: 1 }, button = { box: box(120, 10), layer: 1 };
    const spots = [...page, button];
    for (const from of [0, 3, 6, 8]) for (const d of ['up', 'down', 'left', 'right'] as const) {
      expect([1, 2, 4, 5]).not.toContain(nextSpot(page[from].box, spots, d, [sheet]));
    }
    expect(nextSpot(page[0].box, spots, 'right', [sheet])).toBe(9);
  });

  afterEach(() => { device.key(); document.body.replaceChildren(); });
  it('closing a sheet puts the focus back where it was', () => {
    device.pad();
    const [from, inside] = ['Upgrade', 'Close'].map((t) => { const b = document.createElement('button'); b.textContent = t; document.body.append(b); return b; });
    from.focus();
    const close = openSheet({ step: 'sheet.open', el: inside, on: vi.fn() });
    inside.focus();
    inside.remove();
    close();
    expect(document.activeElement).toBe(from);
  });
});
