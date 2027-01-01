// Saves as files, through the real buttons: export, import a broken file, back out of a good one, take it, and bring the first game back.
import { readFileSync } from 'node:fs';

const KEY = 'jeju-fishing-save-v1';
function check(ok, message) { if (!ok) throw new Error(message); }

/** Call it with a sheet open that holds the rows of saveRows(). `reopen` opens one again from the title. Leaves the first game at the title. */
export async function saveFileWorks(page, reopen) {
  const stored = () => page.evaluate((k) => localStorage.getItem(k), KEY), line = page.locator('.save-line');
  const pick = async (name, text) => {
    const asked = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import save' }).click();
    await (await asked).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
  };

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export save' }).click()]);
  const out = JSON.parse(readFileSync(await download.path(), 'utf8')), kept = await stored();
  check(download.suggestedFilename() === `jeju-fishing-day-${out.save.day}.json`, `The export is called ${download.suggestedFilename()}.`);
  check(JSON.stringify(out.save) === kept, 'The exported save differs from the stored one. ROOT CAUSE: exportFile() changed it on the way out. FIX: write what storage holds.');

  await pick('notes.json', '["not a save"]');
  await line.getByText('not a Jeju Fishing save').waitFor();
  check(await stored() === kept, 'A file that is not a save changed the game.');

  const other = JSON.stringify({ ...out, save: { ...out.save, day: out.save.day + 7, money: 4321 } }), day = out.save.day + 7;
  const card = page.getByRole('alertdialog');
  await pick('other.json', other);
  await card.waitFor();
  check((await card.innerText()).includes(`Day ${day}, $4,321`), `The card does not say what is coming: ${await card.innerText()}`);
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'detached' });
  check(await stored() === kept, 'Keep this game changed the game.');

  await pick('other.json', other);
  await card.getByRole('button', { name: 'Replace' }).click();
  await page.getByText(`Day ${day} · $4,321 in the jar`).waitFor();
  const now = JSON.parse(await stored());
  check(now.day === day && now.money === 4321, `The import did not last to the title: day ${now.day}, $${now.money}. ROOT CAUSE: the scene it was made from saved itself on the way out. FIX: replaceWith() holds saving until that scene is gone.`);

  await reopen();
  await page.getByRole('button', { name: /^Bring back Day/ }).click();
  await card.getByRole('button', { name: 'Replace' }).click();
  await page.getByText(`Day ${out.save.day} · `).waitFor();
}
