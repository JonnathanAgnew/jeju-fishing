// What no text may give away before the player has sailed. Later specs test their own text against this list.
export const SECRET_WORDS: RegExp[] = [/palawan/i, /tackle/i, /retirement/i, /20 feb 2020/i, /\bretire\b/i];

/** The secret words in a piece of text. */
export const secretsIn = (text: string): string[] => SECRET_WORDS.flatMap((w) => w.exec(text)?.[0] ?? []);

/** Every string inside a value: its keys and everything they hold. */
export function stringsIn(value: unknown, seen = new Set<unknown>()): string[] {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object' || seen.has(value)) return [];
  seen.add(value);
  const entries = value instanceof Map ? [...value.entries()] : Object.entries(value);
  return entries.flatMap(([k, v]) => [String(k), ...stringsIn(v, seen)]);
}
