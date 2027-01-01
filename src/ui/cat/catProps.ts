// Small things that belong to the cat: the 8 shells, a treat, folded cash, his bowl, his yarn, hearts and paw prints. Each
// stands on `floor`, centered on x, painted with fillStyle and fillRect for a Graphics or a canvas.
import type { Pen } from '../shop/catStyle';

/** One character per half world unit: a letter into the sprite's colors, `.` for nothing. */
interface Sprite { rows: readonly string[]; colors: Record<string, number>; }
const INK = 0x2c1a34;

function paint(g: Pen, s: Sprite, left: number, top: number, alpha = 1): void {
  for (const [key, color] of Object.entries(s.colors)) {
    let set = false;
    s.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== key) continue;
        let n = 1;
        while (row[x + n] === key) n++;
        if (!set) { g.fillStyle(color, alpha); set = true; }
        g.fillRect(left + x / 2, top + y / 2, n / 2, 0.5);
        x += n - 1;
      }
    });
  }
}
const stand = (g: Pen, s: Sprite, x: number, floor: number, alpha = 1) => paint(g, s, x - s.rows[0].length / 4, floor - s.rows.length / 2, alpha);

/** In the order of SHELLS. o outline, d m l h dark to bright, i inside. */
const SHELL_ART: readonly Sprite[] = [
  { // Scallop
    rows: [
      '....oooooo....',
      '..ooldldldoo..',
      '.olhdlhdlhdlo.',
      '.ohldhldhldho.',
      'olhdlhdlhdlhlo',
      'omldmldmldmldo',
      '.omdmldmldmdo.',
      '.oomdmldmdmoo.',
      '...oodmddoo...',
      '..oldoddoldo..',
      '..oooooooooo..'],
    colors: { o: INK, d: 0xc85a5c, m: 0xe88478, l: 0xffb49c, h: 0xffe4d0 },
  },
  { // Moon snail
    rows: [
      '....ooooo.....',
      '..oolhhllo....',
      '.olhlllllmo...',
      '.ohloooolmmo..',
      'olloodmoolmoo.',
      'oloolhldommido',
      'olmolmooomiido',
      'ommdooommiiido',
      '.omdmmmmdiiido',
      '..oodddddiddo.',
      '....oooooooo..'],
    colors: { o: INK, d: 0x7a6488, m: 0xa890b4, l: 0xd4c0d8, h: 0xfaf0fa, i: 0x54385c },
  },
  { // Cowrie
    rows: [
      '...oooooooo...',
      '.oolhhhllmmoo.',
      'olhhdlldllmdmo',
      'ohldllllldlmmo',
      'olliiiiiiiimdo',
      'omiwiwiwiwiido',
      'ommdiiiiiidddo',
      '.oomdmmdmddoo.',
      '...oooooooo...'],
    colors: { o: INK, d: 0x8a4a24, m: 0xc47c3c, l: 0xeab468, h: 0xffeab4, i: 0x4a2418, w: 0xfff4e0 },
  },
  { // Top shell
    rows: [
      '......oo......',
      '.....ohlo.....',
      '.....olmo.....',
      '....odhldo....',
      '....ohlmdo....',
      '...odddddmo...',
      '...olhlmlmo...',
      '..olhllmmmdo..',
      '..oddpdddpdo..',
      '.olhlpllmpmmo.',
      'olhllpllmpmmdo',
      '.oooooooooooo.'],
    colors: { o: INK, d: 0x2e7468, m: 0x4aa890, l: 0x86d8b8, h: 0xdcfff0, p: 0xe88a9a },
  },
  { // Sand dollar
    rows: [
      '....oooooo....',
      '..oollhhlloo..',
      '.olhhhdhhhllo.',
      '.ohhhddhhhhlo.',
      'olhdhhdhhdhlmo',
      'ohhddhhhddhlmo',
      'olhhhhdhhhhlmo',
      'olhhddhddhllmo',
      '.olhdhhhdllmo.',
      '.ommllllllmmo.',
      '..oommmmmmoo..',
      '....oooooo....'],
    colors: { o: INK, d: 0x9a7a62, m: 0xc8a886, l: 0xe8d2b0, h: 0xfff6e2 },
  },
  { // Cone
    rows: [
      '...oooooo.....',
      '.oolhldlmoo...',
      'olhdlldlldmo..',
      'ohlldhlldlmdoo',
      'oldlhdlldlldmo',
      '.oldlldlldmdo.',
      '..oldlldmddo..',
      '...oomdmdoo...',
      '.....oooo.....'],
    colors: { o: INK, d: 0x9c3e2c, m: 0xd8925a, l: 0xf8d090, h: 0xfff6d8 },
  },
  { // Angel wing
    rows: [
      '........oooo..',
      '.....ooolhho..',
      '...oolhdhhlo..',
      '..olhdhhdhlo..',
      '.olhdhldhlmo..',
      '.ohdhldhldmo..',
      'olhdldhldmo...',
      'ohdhldldmo....',
      'olhdldmoo.....',
      '.olmdoo.......',
      '..ooo.........'],
    colors: { o: 0x3c3458, d: 0x98a8d0, m: 0xb4b8dc, l: 0xdce0f4, h: 0xffffff },
  },
  { // Baby conch
    rows: [
      '...........oo.',
      '........ooohlo',
      '.ooo...ohlomo.',
      'ohhlooohllmoo.',
      'olppllhllmmdo.',
      'opiipplllmmdo.',
      'opiiiipplmmdo.',
      '.opiiiiplmdo..',
      '.olppiiplmo...',
      '..oollplmo....',
      '....oooo......'],
    colors: { o: INK, d: 0xb86a30, m: 0xe49a4a, l: 0xffcc84, h: 0xfff0c8, p: 0xff9aa8, i: 0xc8506c },
  },
];
const TREAT_ART: Sprite = {
  rows: [
    'oo...ooooo..',
    'oloooohhlloo',
    'olmmohlllkmo',
    '.olmllmlllmo',
    'olmmdlmlmmdo',
    'omdoodmmddo.',
    'oo...ooooo..'],
  colors: { o: 0x4a2414, d: 0xa05c28, m: 0xc88440, l: 0xe8ac60, h: 0xffdca0, k: 0x3a1c10 },
};
const CASH_ART: Sprite = {
  rows: [
    '.oooooooooooooo.',
    'olhhhhhhhhhhhhlo',
    'ohldllmmmmlldlho',
    'ohllllmwwmllllho',
    'ohldllmmmmlldlho',
    'oddddddddddddddo',
    'ommmmmmmmmmmmmmo',
    '.oooooooooooooo.'],
  colors: { o: 0x1c3a2c, d: 0x3c7c50, m: 0x5ca468, l: 0x8ccc88, h: 0xd0f0b8, w: 0xf8ffe0 },
};
const BOWL_ART: Sprite = {
  rows: [
    '...oooooooooooooooooooo...',
    '.oohhlllllllllllllllllmoo.',
    'ohliiiiiiiiiiiiiiiiiiiimdo',
    'olmoooooooooooooooooooomdo',
    '.olhlmmmmmmmmmmmmmmmmmddo.',
    '.olhlmmmmmwmmwwmmmmmmmddo.',
    '..ohlmmmwwwwwwwwwmmmmddo..',
    '..olhmmmmwmmwwmmmmmmmddo..',
    '...olmmmmmmmmmmmmmmdddo...',
    '...oooooooooooooooooooo...'],
  colors: { o: INK, d: 0x2c5c88, m: 0x4488b4, l: 0x78bcdc, h: 0xd4f4ff, i: 0x1c3450, w: 0xfff4dc },
};
const PAW_ART: Sprite = {
  rows: [
    '...oo.oo...',
    '..ohlohlo..',
    'ooollolloo.',
    'ohlo.o.ohlo',
    'ollooooollo',
    '.ooohlloo..',
    '..ohlllmo..',
    '..olllmmo..',
    '...oo.oo...'],
  colors: { o: 0x6a3420, m: 0xf0a860, l: 0xffcc88, h: 0xfff2d0 },
};
const HEART_ART: Sprite = {
  rows: [
    '..ooo..ooo..',
    '.ollloolmmo.',
    'olhhlllmmmdo',
    'olhllllmmmdo',
    'ollllllmmmdo',
    '.ollllmmmdo.',
    '..olmmmmdo..',
    '...ommmdo...',
    '....omdo....',
    '.....oo.....'],
  colors: { o: 0x6a1630, d: 0xc42a54, m: 0xf04a74, l: 0xff86a0, h: 0xffecf2 },
};
const YARN_ART: Sprite = {
  rows: [
    '....ooooo....',
    '..oohlhlloo..',
    '.ohlhlhlddlo.',
    '.olhlhlddlmo.',
    'ohlhlhddlmlmo',
    'olhlhddlmlmdo',
    'ohllddlmlmdmo',
    'olddllmlmdmdo',
    'oddlmmlmdmddo',
    '.omlmlmdmddo.',
    '.oommmdmddoo.',
    '...ooddooo...',
    '....ooo......'],
  colors: { o: 0x16324c, d: 0x24648c, m: 0x3a90b8, l: 0x6cc4dc, h: 0xc8f4f8 },
};
/** The wool: where a thread trails from the ball, or wraps the cat. */
export const WOOL = { dark: 0x24648c, mid: 0x3a90b8, light: 0x6cc4dc };

/** `shell` is an index into SHELLS. */
export function paintShell(g: Pen, shell: number, x: number, floor: number): void { stand(g, SHELL_ART[shell] ?? SHELL_ART[0], x, floor); }
export function paintTreat(g: Pen, x: number, floor: number): void { stand(g, TREAT_ART, x, floor); }
export function paintCash(g: Pen, x: number, floor: number): void { stand(g, CASH_ART, x, floor); }
export function paintBowl(g: Pen, x: number, floor: number): void { stand(g, BOWL_ART, x, floor); }
/** An admirer's paw print, centered on (x, y). */
export function paintPaw(g: Pen, x: number, y: number, alpha = 1): void { stand(g, PAW_ART, x, y + PAW_ART.rows.length / 4, alpha); }
/** A heart, centered on (x, y). */
export function paintHeart(g: Pen, x: number, y: number, alpha = 1): void { stand(g, HEART_ART, x, y + HEART_ART.rows.length / 4, alpha); }

/** The ball after each quarter turn: what was on top rolls forward and down. */
const YARN_TURNS: readonly Sprite[] = [0, 1, 2, 3].reduce<Sprite[]>((all) => {
  const last = all.at(-1);
  return [...all, last ? { ...last, rows: last.rows.map((_, y) => [...last.rows].reverse().map((row) => row[y]).join('')) } : YARN_ART];
}, []);
/** `turn` is how far it has rolled to the right, in radians. */
export function paintYarn(g: Pen, x: number, floor: number, turn = 0): void {
  const quarter = Math.round(turn / (Math.PI / 2));
  stand(g, YARN_TURNS[((quarter % 4) + 4) % 4], x, floor);
}
