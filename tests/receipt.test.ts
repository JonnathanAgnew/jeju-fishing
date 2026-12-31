// Spec 12, part 5: the words on the Night Summary.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../src/config/fishData';
import { GameState } from '../src/state/GameState';
import { happyLine, receiptRows, unservedLine, type ReceiptRow } from '../src/systems/Receipt';
import { openWords, WORD_SPACE } from '../src/ui/screens/shine';

const plate = (species: string, over: Partial<Parameters<GameState['ledgerPlate']>[0]> = {}) => ({ species, listPrice: 30, accuracyAdjust: 0, craving: 0, streak: 0, flip: 0, tight: 0, perfect: false, missed: false, ...over });
const words = (rows: ReceiptRow[]) => rows.map((r) => r.label);

describe('the receipt', () => {
  it('says how many of each, with a space after the ×', () => {
    const s = new GameState();
    s.ledgerPlate(plate('spanish-mackerel', { name: 'Spanish Mackerel sushi' }));
    expect(words(receiptRows(s)).slice(0, 2)).toEqual(['Sushi sold', '1× Spanish Mackerel sushi']);
    for (const l of words(receiptRows(s))) expect(l).not.toMatch(/×[^\s\d)]/);
  });

  it('has the name of every species whole, however long', () => {
    for (const f of SPECIES) {
      const s = new GameState();
      s.ledgerPlate(plate(f.id, { name: `${f.name} sushi`, perfect: true, streak: 5 }));
      expect(words(receiptRows(s))).toEqual(['Sushi sold', `1× ${f.name} sushi`, 'Cooking tips & streaks', `Perfect ${f.name} (×1)`]);
    }
  });

  it('folds a big night into 16 lines and still adds up', () => {
    const s = new GameState();
    SPECIES.forEach((f, i) => s.ledgerPlate(plate(f.id, { perfect: true, streak: 10, listPrice: 10 + i, flip: 1, tight: 2, craving: 3, accuracyAdjust: -4, missed: true })));
    const rows = receiptRows(s), sum = rows.reduce((n, r) => n + (r.kind === 'line' ? Number(r.amount.replace('−', '-').replace(/[+$,]/g, '')) : 0), 0);
    const n = SPECIES.length, list = SPECIES.reduce((t, _, i) => t + 10 + i, 0);
    expect(rows.length).toBeLessThanOrEqual(16);
    expect(sum).toBe(list + n * (10 + 1 + 2 + 3 - 4));
  });

  it('keeps its words apart in a font with a narrow space', () => {
    expect(readFileSync('src/ui/screens/night.css', 'utf8'),
      'ROOT CAUSE: the space in Plus Jakarta Sans is 0.175em, so "1× Spanish Mackerel" reads as one word. FIX: keep the word-spacing on .night-ui * in night.css.').toMatch(/\.night-ui \* \{ word-spacing: 0\.0[7-9]em; \}/);
  });
});

describe('guests nobody got to', () => {
  it('are counted without blame', () => {
    expect([0, 1, 3].map(unservedLine)).toEqual([null, '1 guest left unserved', '3 guests left unserved']);
  });
  it("don't contradict the happy ones", () => {
    expect([happyLine(4, 1), happyLine(2, 0.876), happyLine(0, 0)]).toEqual(['100% of served guests happy', '88% of served guests happy', null]);
  });
});

describe('words Phaser draws', () => {
  const context = (space: number, px: number) => {
    const c = { wordSpacing: '9px', measureText: () => ({ width: space * px + parseFloat(c.wordSpacing) }) };
    return c as unknown as CanvasRenderingContext2D;
  };
  it('stand apart, whatever the font', () => {
    for (const [space, px] of [[0.175, 8.4], [0.175, 7.2], [0.25, 16], [0.348, 8]]) {
      const c = context(space, px);
      openWords(c, px);
      openWords(c, px); // every redraw asks again
      expect(c.measureText(' ').width / px, `A ${space}em space at ${px} px. FIX: openWords() in shine.ts.`).toBeCloseTo(Math.max(WORD_SPACE, space), 3);
    }
  });
});
