// The same place and the same book have one name on every screen: src/config/copy.ts.
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { COPY } from '../src/config/copy';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !/^demo[\\/]/.test(f)).map((f) => `src/${f}`);

/** Every piece of text the code holds, without comments, imports or property names. */
function texts(file: string): { text: string; at: string }[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true), out: { text: string; at: string }[] = [];
  const walk = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return;
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) out.push({ text: n.text, at: `${file}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1}` });
    ts.forEachChild(n, walk);
  };
  walk(source);
  return out;
}
const all = files.flatMap(texts);
const found = (wrong: RegExp): string[] => all.filter((t) => wrong.test(t.text)).map((t) => `${t.at} "${t.text}"`);

describe('one name for one thing', () => {
  it('every way home reads the same', () => {
    expect(COPY.toHarbor).toBe('Back to harbor');
    expect(found(/back to (the|your) harbou?r|return to (the )?harbou?r|back to Harbor/i).filter((t) => !t.endsWith(`"${COPY.toHarbor}"`)),
      'A way home is worded its own way. ROOT CAUSE: the words were typed on the screen that shows them. FIX: COPY.toHarbor from src/config/copy.ts.').toEqual([]);
  });

  it('the book has one name', () => {
    // Ids are lower case or run together ('logbook.album', 'FishJournal'), so a capital L or a separate word is text to read.
    expect(found(/\bLogbook\b|[Nn]avigator['’]s|(?<!Fish )\bJournal\b|\b(the|your|a) (logbook|journal)\b/),
      'The Fish Journal goes by another name. ROOT CAUSE: the words were typed on the screen that shows them. FIX: COPY.journal from src/config/copy.ts, or "Fish Journal" inside a sentence.').toEqual([]);
  });
});
