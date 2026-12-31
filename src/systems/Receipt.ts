// The Night Summary in words: the itemized receipt, and how the night's guests fared.
import { speciesById } from '../config/fishData';
import { regularById } from '../config/regularsData';
import { SMALL_PLATE } from '../config/sushiData';
import type { GameState } from '../state/GameState';
import { money } from '../ui/widgets';

export type ReceiptRow = { kind: 'head'; label: string } | { kind: 'line'; label: string; amount: string; tone?: string };

/**
 * Every dollar tonight, line by line: fish sold at list price, the accuracy adjustment for missed order details, cooking tips
 * and streaks, the Fresh-Packed tip and any bounties. Long hauls fold the extra lines into "+N more".
 */
export function receiptRows(s: Pick<GameState, 'ledger' | 'gazette' | 'regularTonight'>): ReceiptRow[] {
  const L = s.ledger;
  const head = (label: string): ReceiptRow => ({ kind: 'head', label });
  const signed = (n: number) => `${n < 0 ? '−' : '+'}${money(Math.abs(n))}`;
  const line = (label: string, amount: number, tone?: string, note?: string, plain = false): ReceiptRow => ({ kind: 'line', label, tone, amount: note ?? (plain ? money(amount) : signed(amount)) });

  // Budget: when a big night won't fit, fold lines in this order: per-species perfect tips into one
  // line, then bounties down to two lines, then fish sold down to two ("+N more").
  const MAX_ROWS = 16;
  let perfectCap = L.perfectTips.length, bountyCap = L.milestoneBounties.length, fishCap = L.fishSold.length;
  const flatTips = [L.flipTips, L.reefGarnish, L.juiceTips, L.smoothieTips, L.breadTips, L.drinkTips, L.fogTips, L.catTips, L.platters, L.trendingTips, L.regularTips].filter((t) => t.count).length;
  const tipLines = () => (L.cravingBonus ? 1 : 0) + perfectCap + flatTips;
  const count = () => {
    const tips = tipLines();
    return 1 + Math.max(1, fishCap) + (L.accuracyAdjust ? 1 : 0) + (tips ? 1 + tips : 0) + (L.tightPackBonus ? 2 : 0)
      + (bountyCap ? 1 + bountyCap : 0);
  };
  while (count() > MAX_ROWS) {
    if (perfectCap > 1) perfectCap = 1;
    else if (bountyCap > 2) bountyCap--;
    else if (fishCap > 2) fishCap--;
    else break;
  }
  const tipRows = tipLines();
  const fold = <T,>(items: T[], cap: number) => (items.length > cap ? { shown: items.slice(0, cap - 1), rest: items.slice(cap - 1) } : { shown: items, rest: [] as T[] });

  const rows: ReceiptRow[] = [];
  const sold = (is: (name: string) => boolean) => L.fishSold.some((f) => is(f.name));
  rows.push(head(sold((n) => n.endsWith("Po'Boy")) ? "Po'Boys sold" : sold((n) => n.endsWith(' sushi') || n === SMALL_PLATE.name) ? 'Sushi sold' : 'Fish sold'));
  if (!L.fishSold.length) rows.push(line('Nothing served tonight', 0, 'soft', '$0'));
  const fish = fold([...L.fishSold].sort((a, b) => b.baseEarned - a.baseEarned), fishCap);
  for (const f of fish.shown) rows.push(line(`${f.count}× ${f.name}`, f.baseEarned, undefined, undefined, true));
  if (fish.rest.length) rows.push(line(`+${fish.rest.length} more species`, fish.rest.reduce((a, f) => a + f.baseEarned, 0), undefined, undefined, true));
  if (L.accuracyAdjust) rows.push(line(`Missed order details (${L.missedPlates} plate${L.missedPlates === 1 ? '' : 's'})`, L.accuracyAdjust, 'rose'));
  if (tipRows) {
    rows.push(head('Cooking tips & streaks'));
    if (L.cravingBonus) rows.push(line('Taste of the Day 2×', L.cravingBonus, 'amber'));
    if (perfectCap < L.perfectTips.length) {
      const n = L.perfectTips.reduce((a, t) => a + t.count, 0), tip = L.perfectTips.reduce((a, t) => a + t.tipEarned, 0);
      rows.push(line(`Perfect plates, ${L.perfectTips.length} kinds (×${n})`, tip, 'mint', tip ? undefined : 'full price'));
    } else for (const t of L.perfectTips) rows.push(line(`Perfect ${t.name.replace(/ sushi$/, '')} (×${t.count})`, t.tipEarned, 'mint', t.tipEarned ? undefined : 'full price'));
    if (L.flipTips.count) rows.push(line(`Crispy flips (×${L.flipTips.count})`, L.flipTips.tipEarned, 'mint'));
    if (L.reefGarnish.count) rows.push(line(`Luxury Reef Garnish (×${L.reefGarnish.count})`, L.reefGarnish.tipEarned, 'coral'));
    if (L.juiceTips.count) rows.push(line(`Fresh Juice Tips (×${L.juiceTips.count})`, L.juiceTips.tipEarned, 'juice'));
    if (L.smoothieTips.count) rows.push(line(`Smoothie Tips (×${L.smoothieTips.count})`, L.smoothieTips.tipEarned, 'smoothie'));
    if (L.breadTips.count) rows.push(line(`Fresh bread tips (×${L.breadTips.count})`, L.breadTips.tipEarned, 'bread'));
    if (L.drinkTips.count) rows.push(line(`Drink tips (×${L.drinkTips.count})`, L.drinkTips.tipEarned, 'drink'));
    if (L.platters.count) rows.push(line(`Festival platters (×${L.platters.count})`, L.platters.tipEarned, 'amber'));
    if (L.fogTips.count) rows.push(line(`Sea fog catches (×${L.fogTips.count})`, L.fogTips.tipEarned, 'fog'));
    if (L.catTips.count) rows.push(line(`Cat Charm (×${L.catTips.count})`, L.catTips.tipEarned, 'amber'));
    if (L.trendingTips.count) rows.push(line(`Trending ${speciesById(s.gazette.trending!).shortName} (×${L.trendingTips.count})`, L.trendingTips.tipEarned, 'amber'));
    if (L.regularTips.count) rows.push(line(`Tip from ${regularById(s.regularTonight!.id).name}`, L.regularTips.tipEarned, 'mint'));
  }
  if (L.tightPackBonus) { rows.push(head('Tight-Pack freshness')); rows.push(line('Fresh-Packed tips (+10%)', L.tightPackBonus, 'teal')); }
  if (L.milestoneBounties.length) {
    rows.push(head('Bounties & milestones'));
    const b = fold(L.milestoneBounties, bountyCap);
    for (const m of b.shown) rows.push(line(m.title, m.cash, 'amber'));
    if (b.rest.length) rows.push(line(`+${b.rest.length} more bounties`, b.rest.reduce((a, m) => a + m.cash, 0), 'amber'));
  }

  return rows;
}

/** Guests still in line when the night closed. Nobody left angry: there was no fish, or no time, for them. */
export const unservedLine = (n: number): string | null => (n > 0 ? `${n} guest${n === 1 ? '' : 's'} left unserved` : null);

/** How the guests who ate liked it. Says whom it counts, since others may have gone without. */
export const happyLine = (served: number, satisfaction: number): string | null => (served > 0 ? `${Math.round(satisfaction * 100)}% of served guests happy` : null);
