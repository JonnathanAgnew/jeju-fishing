// What scripts/verify-parity.mjs looks at on one frozen screen. audit() and walk() run inside the page, so each holds everything it needs.

/**
 * Pairs that belong on top of each other, as CSS selectors: [one, other, why]. Everything else that meets is a bug.
 */
export const ALLOWED = [
  ['.world-spot', '.world-spot, .glass', 'these outline things in the picture, which stand in front of each other. The mouse goes through them to the game'],
  ['.title-ui .settings', '.title-ui .foot, .title-ui .title-head, .title-ui .menu', 'the settings open over the title like a sheet, and a click outside closes them'],
];
/** Cards that cover the whole scene without saying so to a screen reader, so what is behind them is out of play. */
export const COVERS = ['.fh-scrim'];
/** Boxes whose words roll in from past the edge. */
export const ROLLS = ['.cove-roll'];
/** Words and buttons that may differ between the two modes. */
export const MAY_DIFFER = [
  [/^(2D Lite|3D HD-2D)$/, 'the Graphics setting names the mode it is in'],
  [/^(Camera swing|Swing|Drag to move the frame.*)$/, 'only a 3D set can be photographed from the side'],
  [/^\d:\d\d$/, 'a clock that is running'],
  [/^1×$/, 'the caption of a small second figure in the Lite picture of Your Fisher'],
];

/** Problems on screen now, and every word and button on it. */
export function audit({ min, allowed, covers, rolls }) {
  const root = document.getElementById('ui-root'), frame = root.getBoundingClientRect(), problems = [];
  const say = (kind, text) => problems.push({ kind, text });
  const { CONTROLS, controlsIn, nextSpot } = globalThis.__ring;
  const memo = (fn) => { const m = new Map(); return (el) => { if (!m.has(el)) m.set(el, fn(el)); return m.get(el); }; };
  const style = memo((el) => getComputedStyle(el));
  const opacity = memo((el) => (el && el !== root ? Number(style(el).opacity) * opacity(el.parentElement) : 1));
  const shown = memo((el) => el.checkVisibility({ visibilityProperty: true }) && opacity(el) > 0.05 && !el.closest('.is-hidden, .is-out'));
  /** How much CSS transforms grow what is inside an element. */
  const grown = memo((el) => {
    if (!el || el === root) return 1;
    if (el.ownerSVGElement) return el.getScreenCTM().d;
    const { transform, scale } = style(el), m = transform === 'none' ? null : new DOMMatrix(transform);
    return (m ? Math.hypot(m.c, m.d) : 1) * (scale === 'none' ? 1 : Number(scale.split(' ').at(-1))) * grown(el.parentElement);
  });
  const box = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  const meet = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const empty = (b) => b.right - b.left < 2 || b.bottom - b.top < 2;
  /** The part of the page an element may draw on, and whether scrolling moves it. */
  const window_ = memo((el) => {
    let area = { left: -1e6, top: -1e6, right: 1e6, bottom: 1e6 }, scrolls = false;
    for (let p = el; p && p !== root; p = p.parentElement) {
      const s = style(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      area = meet(area, box(p.getBoundingClientRect()));
      scrolls ||= /auto|scroll/.test(s.overflowX + s.overflowY) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1);
    }
    return { area, scrolls };
  });
  const name = (el) => {
    if (el.matches('.pad-glyph')) return `the pad glyph of ${el.closest('[data-action]')?.dataset.action ?? 'nothing'}`;
    const id = [...el.classList].filter((c) => !/^(g-btn|is-|ui-interactive)/.test(c)).slice(0, 2).join('.') || el.tagName.toLowerCase();
    const words = (el.getAttribute('aria-label') ?? el.textContent).replace(/\s+/g, ' ').trim().slice(0, 40);
    return `${id}${words ? ` "${words}"` : ''}`;
  };

  // An open sheet is all there is: what it covers is out of play until it closes.
  const up = (selector) => [...root.querySelectorAll(selector)].filter((s) => shown(s) && !s.closest('[inert]'));
  const scope = up(['[aria-modal="true"]', ...covers].join()).at(-1) ?? root, asks = up('[role="dialog"], [role="alertdialog"]').length > 0;
  /** Set aside by the game while a card asks something, or dimmed for the player to see. Any other dead button is a mistake. */
  const aside = (el) => el.closest('[inert]') && (asks || opacity(el) < 0.5);

  const words = [], things = [];
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement, said = n.data.replace(/\s+/g, ' ').trim();
    if (!said || !shown(el) || aside(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const b = box(range.getBoundingClientRect());
    if (empty(b)) continue;
    const { area, scrolls } = window_(el), seen = meet(b, area), h = b.bottom - b.top;
    if (empty(area)) continue; // words for screen readers only
    words.push(said);
    if (el.closest(rolls.join())) continue;
    if (scrolls && (empty(seen) || seen.bottom - seen.top < h * 0.9)) continue;
    const px = parseFloat(style(el).fontSize) * grown(el);
    if (px < min - 0.05) say('small', `"${said.slice(0, 40)}" in ${name(el.closest('[class]') ?? el).split(' "')[0]} is ${px.toFixed(1)} px, under ${min}`);
    if (!scrolls && (b.left < area.left - 1.5 || b.right > area.right + 1.5 || b.top < area.top - h * 0.25 || b.bottom > area.bottom + h * 0.25)) say('cut', `"${said.slice(0, 40)}" is cut off by its box`);
    if (seen.left < frame.left - 1 || seen.right > frame.right + 1 || seen.top < frame.top - h * 0.15 || seen.bottom > frame.bottom + h * 0.15) say('screen', `"${said.slice(0, 40)}" leaves the screen`);
    // The line box is taller than the letters in it.
    things.push({ el, text: true, box: { left: seen.left + 1, right: seen.right - 1, top: seen.top + h * 0.2, bottom: seen.bottom - h * 0.2 } });
  }

  const buttons = [];
  for (const el of scope.querySelectorAll(CONTROLS)) {
    if (!shown(el) || aside(el)) continue;
    const b = box(el.getBoundingClientRect()), { area, scrolls } = window_(el.parentElement), seen = meet(b, area);
    if (empty(b) || empty(area)) continue;
    buttons.push(`${el.getAttribute('aria-label') ?? el.textContent.replace(/\s+/g, ' ').trim()}${el.matches(':disabled') ? ' (off)' : ''}`);
    if (scrolls && (empty(seen) || seen.bottom - seen.top < (b.bottom - b.top) * 0.9 || seen.right - seen.left < (b.right - b.left) * 0.9)) continue;
    if (b.left < frame.left - 1 || b.right > frame.right + 1 || b.top < frame.top - 1 || b.bottom > frame.bottom + 1) say('screen', `button ${name(el)} leaves the screen`);
    if (el.matches(':disabled, [aria-disabled="true"], [data-no-focus]')) continue;
    if (el.closest('[inert]')) { say('reach', `button ${name(el)} is on screen but inert`); continue; }
    // A see-through button over something in the picture lets the mouse through to the game.
    if (el.matches('.world-spot')) continue;
    const top = document.elementFromPoint((seen.left + seen.right) / 2, (seen.top + seen.bottom) / 2);
    if (!top || !(el.contains(top) || top.contains(el))) say('reach', `button ${name(el)} is under ${top ? name(top) : 'nothing'}`);
  }

  for (const el of scope.querySelectorAll(`.glass, .rb-card, .pad-glyph, ${CONTROLS}`)) {
    if (!shown(el) || aside(el)) continue;
    const seen = meet(box(el.getBoundingClientRect()), window_(el.parentElement).area);
    if (empty(seen)) continue;
    const glyph = el.matches('.pad-glyph');
    if (glyph && !window_(el.parentElement).scrolls && (seen.left < frame.left - 1 || seen.right > frame.right + 1 || seen.top < frame.top - 1 || seen.bottom > frame.bottom + 1)) say('screen', `${name(el)} leaves the screen`);
    things.push({ el, glyph, box: seen });
  }
  /** Two cards that meet are told once, not again for every word on them. */
  const meets = (a, b) => { const m = meet(a.box, b.box); return m.right - m.left > 2 && m.bottom - m.top > 2; };
  const within = (a, b) => things.some((o) => (o.el !== a.el && o.el.contains(a.el) && !o.el.contains(b.el) && meets(o, b)));
  /** A badge hangs over the corner of its button, and may reach the edge of the next one. It may not cover words, another glyph or a card. */
  const hangs = (a, b) => a.glyph && a.el.closest('.pad-badge, .side-badge, .pad-tag, .sf-badge, .cat-btn .prompt') && !b.glyph && !b.text && b.el.matches(`button, ${CONTROLS}`);
  const fine = (a, b) => hangs(a, b) || hangs(b, a) || allowed.some(([x, y]) => (a.el.closest(x) && b.el.closest(y)) || (a.el.closest(y) && b.el.closest(x)));
  things.forEach((a, i) => {
    for (const b of things.slice(i + 1)) {
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (!meets(a, b) || fine(a, b) || within(a, b) || within(b, a)) continue;
      say('overlap', `${[name(a.el), name(b.el)].sort().join(' and ')} overlap`);
    }
  });

  // What Phaser draws itself: its size on the page, and whether it is all on screen.
  const canvas = globalThis.__game.canvas.getBoundingClientRect(), k = canvas.width / globalThis.__game.canvas.width;
  const drawn = (o, cam, alpha) => {
    if (!o.visible || (o.cameraFilter & cam.id) || (alpha *= o.alpha ?? 1) < 0.05) return;
    if (o.list) { for (const c of o.list) drawn(c, cam, alpha); return; }
    if (o.type !== 'Text' || !o.text.trim()) return;
    const m = o.getWorldTransformMatrix(), grow = Math.hypot(m.c, m.d) * cam.zoom * k, b = o.getBounds();
    const left = (b.x - cam.scrollX * o.scrollFactorX) * cam.zoom, top = (b.y - cam.scrollY * o.scrollFactorY) * cam.zoom, right = left + b.width * cam.zoom, bottom = top + b.height * cam.zoom;
    if (right <= 0 || bottom <= 0 || left >= cam.width || top >= cam.height) return;
    const said = o.text.replace(/\s+/g, ' ').trim(), px = parseFloat(o.style.fontSize) * grow;
    words.push(said);
    if (px < min - 0.05) say('small', `"${said.slice(0, 40)}", drawn on the canvas, is ${px.toFixed(1)} px, under ${min}`);
    if (left < -2 || top < -4 || right > cam.width + 2 || bottom > cam.height + 4) say('screen', `"${said.slice(0, 40)}", drawn on the canvas, leaves the screen`);
  };
  if (scope === root) for (const s of globalThis.__game.scene.getScenes(true)) for (const o of s.children.list) drawn(o, s.cameras.main, 1);

  // Where the D-pad goes, in the steps where it moves the ring.
  const now = globalThis.__ui.controlsNow();
  if (now?.within && now.ring) {
    const all = controlsIn(now.within);
    for (const el of scope.querySelectorAll(CONTROLS)) {
      if (all.includes(el) || !shown(el) || el.matches(':disabled, [aria-disabled="true"], [data-no-focus]') || empty(el.getBoundingClientRect()) || !now.within.contains(el)) continue;
      say('ring', `the ring can't stand on ${name(el)}`);
    }
    if (all.length) {
      const spots = all.map((el) => ({ box: box(el.getBoundingClientRect()), layer: 0 })), first = Math.max(0, all.findIndex((el) => el.matches('[data-focus-first]')), all.findIndex((el) => el.matches('.g-btn--primary')));
      const got = new Set([first]), next = [first];
      while (next.length) {
        const from = next.pop(), others = spots.map((s, i) => ({ s, i })).filter(({ i }) => i !== from);
        for (const dir of ['up', 'down', 'left', 'right']) {
          const to = others[nextSpot(spots[from].box, others.map(({ s }) => s), dir)]?.i;
          if (to !== undefined && !got.has(to)) { got.add(to); next.push(to); }
        }
      }
      all.forEach((el, i) => { if (!got.has(i)) say('ring', `the ring never gets to ${name(el)} from ${name(all[first])}`); });
    }
  }
  return { problems, words: words.sort(), buttons: buttons.sort() };
}

/** The presses that take the ring to the control furthest away, by its own rules. Null where the pad moves no ring. */
export function walk() {
  const now = globalThis.__ui.controlsNow(), { controlsIn, nextSpot } = globalThis.__ring;
  if (!now?.within || !now.ring) return null;
  const all = controlsIn(now.within);
  // Moving the ring scrolls a list, and then everything is somewhere else.
  const still = all.filter((el) => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return false; return true; });
  if (still.length !== all.length || all.length < 2) return null;
  const spots = all.map((el) => ({ box: el.getBoundingClientRect(), layer: 0 })), start = 0, ways = new Map([[start, []]]), next = [start];
  while (next.length) {
    const from = next.shift(), others = spots.map((s, i) => ({ s, i })).filter(({ i }) => i !== from);
    for (const dir of ['up', 'down', 'left', 'right']) {
      const to = others[nextSpot(spots[from].box, others.map(({ s }) => s), dir)]?.i;
      if (to !== undefined && !ways.has(to)) { ways.set(to, [...ways.get(from), dir]); next.push(to); }
    }
  }
  const [goal, dirs] = [...ways].at(-1);
  all[start].focus({ preventScroll: true });
  globalThis.__goal = all[goal];
  return { goal: (all[goal].getAttribute('aria-label') ?? all[goal].textContent).slice(0, 50), dirs: dirs.map((d) => d[0].toUpperCase() + d.slice(1)) };
}
