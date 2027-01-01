// The night receipt shows its longest lines whole, words apart and amounts in one column, at every UI Scale and in a wide font.
import { ALL_THEN_NORMAL } from './scales.mjs';

const LONGEST = ['1× Spanish Mackerel sushi', 'Perfect Spanish Mackerel (×12)', 'Missed order details (12 plates)', 'Perfect plates, 12 kinds (×24)', 'Trending Spanish Mackerel (×12)', 'Tip from Captain Moon', 'New species: Spanish Mackerel'];
/** Every computer has this one, and the spacing makes it as wide as Plus Jakarta Sans, the game's own. */
const USUAL = ".night-ui * { font-family: 'Liberation Sans', Arial, sans-serif !important; letter-spacing: 0.027em; }";
const WIDE = ".night-ui * { font-family: 'DejaVu Sans', sans-serif !important; letter-spacing: 0.04em; }";
/** The narrowest gap that still reads as a space, in em. */
const SPACE = 0.2;

export async function receiptFits(page) {
  await page.evaluate((labels) => {
    const list = document.querySelector('.nt-rows'), line = list.querySelector('.nt-line');
    for (const label of labels) {
      const row = line.cloneNode(true);
      row.dataset.extra = '';
      row.querySelector('span').textContent = label;
      row.querySelector('b').textContent = '+$12,345';
      list.append(row);
    }
    const [counts, rating, facts] = document.querySelectorAll('.nt-score > div');
    document.querySelector('.nt-reviews blockquote').lastChild.data = '“Came for the fish, stayed for the bread. Still warm. Still thinking about it.”';
    document.querySelector('.nt-unserved')?.remove();
    facts.hidden = true; // the longest set stands in for tonight's own
    const full = facts.cloneNode();
    full.hidden = false;
    facts.after(full);
    for (const [box, words] of [[full, '100% of served guests happy'], [full, 'Captain Moon waved and will be back'], [full, "Wish granted. Ha-neul's card is in your album."], [rating, '12 guests left unserved'], [counts, 'Best streak 12']]) box.append(Object.assign(document.createElement('p'), { textContent: words, className: 'nt-extra' }));
  }, LONGEST);
  const font = await page.addStyleTag({ content: '/* the wide font goes here */' }), bad = [];
  for (const wide of [false, true]) {
    await font.evaluate((tag, css) => { tag.textContent = css; }, wide ? WIDE : USUAL);
    for (const scale of ALL_THEN_NORMAL) {
      await page.evaluate((i) => globalThis.__ui.setScale(i), scale);
      bad.push(...(await page.evaluate(([space, wide]) => {
        const cut = (el) => el.scrollWidth > el.clientWidth + 1 || getComputedStyle(el).textOverflow === 'ellipsis', out = [], ends = new Set();
        for (const l of document.querySelectorAll('.nt-line')) {
          const label = l.querySelector('span'), amount = l.querySelector('b'), words = label.firstChild, a = amount.getBoundingClientRect(), b = label.getBoundingClientRect();
          if (cut(label) || cut(l) || b.bottom > l.getBoundingClientRect().bottom + 1) out.push(`"${words.data}" is cut off`);
          if (amount.offsetHeight > 2 * parseFloat(getComputedStyle(amount).fontSize) || a.left < b.right) out.push(`the amount of "${words.data}" wraps or runs into its words`);
          ends.add(Math.round(a.right));
          const at = words.data.indexOf(' '), range = document.createRange();
          if (at < 0) continue;
          range.setStart(words, at); range.setEnd(words, at + 1);
          const gap = range.getBoundingClientRect().width / parseFloat(getComputedStyle(label).fontSize);
          if (gap && gap < space) out.push(`the first space of "${words.data}" is ${gap.toFixed(2)}em`);
        }
        if (ends.size > 1) out.push(`the amounts end at ${[...ends]} px`);
        const score = document.querySelector('.nt-score').getBoundingClientRect();
        for (const p of document.querySelectorAll('.nt-score p')) if (cut(p) || p.getBoundingClientRect().right > score.right || p.getBoundingClientRect().bottom > score.bottom) out.push(`"${p.textContent}" is cut off`);
        const said = document.querySelector('.nt-reviews blockquote'), room = document.querySelector('.nt-reviews__list');
        // In a stand-in font as wide as this the reviews scroll.
        if (wide && !/auto|scroll/.test(getComputedStyle(room).overflowY)) out.push('the reviews do not scroll');
        if (!wide && said.getBoundingClientRect().bottom > room.getBoundingClientRect().bottom + 1) out.push(`the first review is cut off by ${Math.round(said.getBoundingClientRect().bottom - room.getBoundingClientRect().bottom)}px, as the score card takes its room`);
        return out;
      }, [SPACE, wide])).map((s) => `${s} at UI Scale step ${scale}${wide ? ' in a wide font' : ''}`));
    }
  }
  await font.evaluate((tag) => tag.remove());
  await page.evaluate(() => { globalThis.__ui.setScale(1); document.querySelectorAll('.nt-line[data-extra], .nt-extra, .nt-facts:not([hidden])').forEach((el) => el.remove()); document.querySelector('.nt-facts').hidden = false; });
  if (bad.length) throw new Error(`On the night receipt ${bad.join('; ')}. ROOT CAUSE: a label can't wrap, its amount does, or the font's own narrow space is showing. FIX: in night.css, let .nt-line span wrap, keep .nt-line b on one line and keep the word-spacing.`);
}
