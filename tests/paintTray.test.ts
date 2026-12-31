// The studios' tools are pictures, so each one needs a name you can read and hear.
import { afterEach, describe, expect, it } from 'vitest';
import { BRUSHES, PAINTS, PATTERNS } from '../src/config/surfboardData';
import { device } from '../src/ui/actions';
import { PaintTray, type TrayOptions } from '../src/ui/dom/paintTray';
import { Tip } from '../src/ui/dom/tip';

const none = (): void => undefined;
const art = (): HTMLElement => document.createElement('canvas');
const hooks = { onPaint: none, onBrush: none, onEraser: none, onOpacity: none, onPattern: none, onStamp: none, onUndo: none, onClear: none };
const stamps = [{ id: 'star', name: 'Star', art: art() }];
const TRAYS: [string, Partial<TrayOptions<string>>][] = [
  ['surfboard', {}],
  ['truck', { sanding: { onSand: none, onRestore: none } }],
  ['boat', { match: { sources: [{ name: 'Your truck', art: art() }], none: '', onSource: none, onMatch: none } }],
];
const tray = (o: Partial<TrayOptions<string>>): PaintTray<string> => new PaintTray<string>({ patterns: 'Patterns', stamps, stampTitle: 'Stamps', opacity: 100, ...o }, hooks);

describe('names on the paint tray', () => {
  it.each(TRAYS)('every tool in the %s studio has a name to hear and a tip to read', (_, o) => {
    const t = tray(o), tools = [...t.root.querySelectorAll('button'), ...t.wholes];
    expect(tools.length).toBeGreaterThanOrEqual(PAINTS.length + BRUSHES.length + PATTERNS.length + stamps.length + 3);
    for (const b of tools) {
      const words = b.getAttribute('aria-label') ?? b.textContent;
      expect(words?.trim() && b.dataset.tip, `A paint tray button (${b.outerHTML.slice(0, 80)}) has no name or no tip. ROOT CAUSE: it was made without trayOption() or tipped(). FIX: make it with one of them.`).toBeTruthy();
    }
    const names = tools.map((b) => b.getAttribute('aria-label')).filter(Boolean);
    expect(new Set(names).size, `Two tools share a name: ${names.join(', ')}`).toBe(names.length);
  });
});

describe('the tip', () => {
  let tip: Tip | undefined;
  afterEach(() => { tip?.stop(); document.body.replaceChildren(); });
  const setUp = (): { tag: HTMLElement; tools: HTMLElement[] } => {
    const t = tray({}), layer = document.createElement('div');
    layer.append(t.root);
    document.body.append(layer);
    tip = new Tip(layer, t.root);
    return { tag: layer.querySelector('.tip')!, tools: [...t.root.querySelectorAll<HTMLElement>('[data-tip]')] };
  };

  it('shows under the mouse and goes with it', () => {
    const { tag, tools } = setUp();
    expect(tag.hidden).toBe(true);
    tools[2].dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    expect(tag.hidden).toBe(false);
    expect(tag.textContent).toContain(tools[2].dataset.tip);
    tools[2].closest('.sf-tray')!.dispatchEvent(new PointerEvent('pointerleave'));
    expect(tag.hidden).toBe(true);
  });

  it('shows on keyboard focus', () => {
    const { tag, tools } = setUp();
    tools[3].focus();
    expect(tag.textContent).toContain(tools[3].dataset.tip);
    expect(tag.hidden).toBe(false);
  });

  it('shows on the gamepad\'s highlight, and only while a gamepad is in hand', () => {
    const { tag, tools } = setUp();
    tip!.light(tools[4]);
    expect(tag.hidden).toBe(true);
    const was = device.now;
    device.now = 'pad';
    try { tip!.light(tools[4]); expect(tag.hidden).toBe(false); expect(tag.textContent).toContain(tools[4].dataset.tip); } finally { device.now = was; }
  });
});
