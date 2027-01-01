// The UI Scale setting: three sizes, and what becomes of a choice made under an older list of them.
import { describe, expect, it } from 'vitest';
import { savedScale, UI_SCALES } from '../src/ui/uiScale';

const from = (kept: Record<string, string>) => UI_SCALES[savedScale((key) => kept[key] ?? null)];
const V2 = 'jeju-fishing-ui-scale-v2', V3 = 'jeju-fishing-ui-scale-v3', V4 = 'jeju-fishing-ui-scale-v4';

describe('the sizes', () => {
  it('are 50%, a 100% at three quarters of the old one, and the old 100% as Large', () => {
    expect(UI_SCALES.map((s) => [s.label, s.value])).toEqual([['Mini 50%', 0.425], ['Normal 100%', 0.85 * 0.75], ['Large', 0.85]]);
    expect(UI_SCALES[1].value).toBeCloseTo((UI_SCALES[0].value + UI_SCALES[2].value) / 2);
  });
});

describe('the size a device starts with', () => {
  it('is the new 100% for anyone who never chose one', () => { expect(from({}).label).toBe('Normal 100%'); });

  it.each([['0', 'Mini 50%'], ['1', 'Large'], ['2', 'Large'], ['3', 'Large']])('keeps the look of choice %s under the four sizes before, or the nearest', (i, label) => { expect(from({ [V3]: i }).label).toBe(label); });

  it('reads the newest choice first, and the oldest still counts', () => {
    expect(from({ [V4]: '1', [V3]: '0', [V2]: '3' }).label).toBe('Normal 100%');
    expect(from({ [V3]: '0', [V2]: '3' }).label).toBe('Mini 50%');
    for (const i of ['0', '1', '2', '3']) expect(from({ [V2]: i }).label).toBe('Large');
  });

  it('survives nonsense', () => { for (const v of ['9', '-1', 'x', '', '1.5']) for (const key of [V2, V3, V4]) expect(UI_SCALES).toContain(from({ [key]: v })); });
});
