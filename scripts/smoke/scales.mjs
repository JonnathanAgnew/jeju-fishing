// The UI Scale steps, in the order of UI_SCALES in src/ui/uiScale.ts.
export const FACTORS = [0.425, 0.6375, 0.85];
export const UI_SCALES = FACTORS.length;
export const NORMAL = 1;
/** Every step, ending on Normal. */
export const ALL_THEN_NORMAL = [0, 2, NORMAL];

/** The step the page is on now. */
export async function scaleNow(page) {
  const was = Number(await page.evaluate(() => document.getElementById('ui-root').style.getPropertyValue('--ui-scale'))), i = FACTORS.indexOf(was);
  if (i < 0) throw new Error(`The UI Scale is ${was}, which the checks don't know. FIX: list the factors of UI_SCALES in src/ui/uiScale.ts in scripts/smoke/scales.mjs.`);
  return i;
}
