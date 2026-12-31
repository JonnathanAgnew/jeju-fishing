// The beach round the court: the opening scene's sunset in 2D Lite, and the things that stay Phaser's in both modes: the
// court's ropes, the net, a few onlookers, and the player's cat keeping score on the lifeguard's roof.
import Phaser from 'phaser';
import { COURT } from '../../config/volleyballData';
import { state } from '../../state/GameState';
import { catLookOf } from '../../systems/CatCare';
import { restCat, drawCatPose } from '../shop/harborArt';
import { beachgoerSheet, type Look } from '../detector/people';
import { StoryStage } from '../story/storyStage';
import { addHiResTexture } from '../hires';
import { type Ctx, D, hash } from '../paint/pixels';
import { beachStage, GROUND, NET_TOP, NET_X, ROOF } from './court';

/** The near and far edges of the court on screen, and how far the far one is drawn in. */
const NEAR = GROUND + 20, FAR = GROUND - 14, NARROW = 10;
const POST = { near: { x: NET_X - 4, foot: NEAR + 2 }, far: { x: NET_X + 3, foot: FAR - 1 } };
/** The far post is a little farther off, so a little shorter. */
const FAR_TOP = FAR - 1 - NET_TOP + 6, NEAR_TOP = GROUND - NET_TOP;
const MESH = 34;

const brush = (ctx: Ctx) => (c: string, x: number, y: number, w = 1, h = 1): void => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

function paintCourt(ctx: Ctx): void {
  const px = brush(ctx), left = NET_X - COURT.half - 6, right = NET_X + COURT.half + 6;
  // Raked and trodden sand inside the ropes.
  for (let y = FAR; y < NEAR; y++) for (let i = 0; i < 26; i++) {
    const x = left + hash(i, y, 3) * (right - left), light = hash(i, y, 5) > 0.5;
    px(light ? 'rgba(255,232,200,0.55)' : 'rgba(160,84,96,0.28)', x * D, y * D, 3 + Math.floor(hash(i, y, 7) * 6), 1);
  }
  const rope = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * D);
    for (const [dy, c] of [[w, 'rgba(110,52,84,0.45)'], [0, '#3f8fb8']] as const) for (let i = 0; i <= n; i++) px(c, (x0 + ((x1 - x0) * i) / n) * D, (y0 + ((y1 - y0) * i) / n) * D + dy, x0 === x1 ? w : 1, w);
    for (let i = 0; i <= n; i += 2) px('#bdeaf0', (x0 + ((x1 - x0) * i) / n) * D, (y0 + ((y1 - y0) * i) / n) * D, 1, 1);
  };
  rope(left + NARROW, FAR, right - NARROW, FAR, 2);
  rope(left + NARROW, FAR, left, NEAR, 2);
  rope(right - NARROW, FAR, right, NEAR, 2);
  rope(left, NEAR, right, NEAR, 3);
}

/** A padded post from its foot up, lit from the sea side. */
function paintPost(ctx: Ctx, x: number, top: number, foot: number, w: number): void {
  const px = brush(ctx), X = x * D, W = w * D;
  px('rgba(100,46,80,0.4)', X - W, foot * D - 3, W * 3, 4);
  px('#2c1c3c', X - W / 2 - 1, top * D - 3, W + 2, (foot - top) * D + 3);
  px('#e8dcc8', X - W / 2, top * D - 2, W, (foot - top) * D + 1);
  px('#fff6e0', X + W / 2 - 2, top * D - 2, 1, (foot - top) * D + 1);
  px('#a88a94', X - W / 2, top * D - 2, 1, (foot - top) * D + 1);
  const pad = Math.round((foot - top) * 0.52) * D;
  px('#2c1c3c', X - W / 2 - 2, foot * D - pad, W + 4, pad - 2);
  for (let y = 0; y < pad - 4; y++) px(Math.floor((y + 3) / 9) % 2 ? '#fff0dc' : '#f0607a', X - W / 2 - 1, foot * D - pad + 1 + y, W + 2, 1);
  px('rgba(60,20,60,0.3)', X - W / 2 - 1, foot * D - pad + 1, 2, pad - 4);
}

/** The mesh runs away from us between the posts, so it shows as a narrow slanting strip. */
function paintMesh(ctx: Ctx): void {
  const px = brush(ctx), x0 = POST.near.x * D, x1 = POST.far.x * D, n = x1 - x0;
  for (let i = 0; i <= n; i++) {
    const top = (NEAR_TOP + ((FAR_TOP - NEAR_TOP) * i) / n) * D, h = MESH * D;
    for (let y = 0; y < h; y++) if (y % 6 === 0 || (i + (y >> 1)) % 5 === 0) px(y % 6 === 0 ? 'rgba(255,240,224,0.85)' : 'rgba(72,36,84,0.7)', x0 + i, top + y);
    px('#fff8e8', x0 + i, top - 2, 1, 6); px('#ffb347', x0 + i, top + 3, 1, 1);
    px('#fff0dc', x0 + i, top + h, 1, 2);
  }
}

const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
const BOARD = { w: 38, h: 17 };
const BOARD_KEY = 'volley-board';

/** The flip board on the tower. `turn` 0..1 is how far the cards have come down over the old numbers. */
function paintBoard(ctx: Ctx, now: [number, number], was: [number, number], turn: number): void {
  const px = brush(ctx), W = BOARD.w * D, H = BOARD.h * D;
  ctx.clearRect(0, 0, W, H);
  px('#2c1c3c', 0, 0, W, H); px('#b86a4c', 1, 1, W - 2, H - 2); px('#f0a878', 1, 1, W - 2, 1); px('#8a4a44', 1, H - 2, W - 2, 1);
  [0, 1].forEach((i) => {
    const x = 5 + i * 35, w = 31, h = 27, y = 4, ink = i ? '#33508a' : '#d8405a', cut = turn * h;
    px('#2c1c3c', x - 1, y - 1, w + 2, h + 1); px('#fff6e4', x, y, w, h - 1);
    const digit = (n: number, y0: number, y1: number) => {
      const s = DIGITS[Math.min(9, n)];
      for (let c = 0; c < 15; c++) if (s[c] === '1') for (let r = 0; r < 4; r++) { const at = y + 3 + Math.floor(c / 3) * 4 + r; if (at - y >= y0 && at - y < y1) px(ink, x + 8 + (c % 3) * 5, at, 5, 1); }
    };
    if (now[i] === was[i] || turn >= 1) digit(now[i], 0, h); else { digit(now[i], 0, cut); digit(was[i], cut, h); px('#c8a898', x, y + cut, w, 2); }
    px('rgba(60,20,60,0.35)', x, y + 13, w, 1); px('#2c1c3c', x + 6, y - 3, 2, 4); px('#2c1c3c', x + w - 8, y - 3, 2, 4);
  });
}

type Fan = [x: number, foot: number, back: boolean, look: Look];
const fan = (body: 'male' | 'female', hair: number, hairColor: number, skin: number, top: number, bottom: number, suit: Look['suit'], hat?: Look['hat']): Look => ({ body, hair, hairColor, skin, outfit: 0, top, bottom, suit, hat });
/** Two behind the serving line, and heads along the bottom corners. */
const FANS: Fan[] = [
  [8, 208, false, fan('female', 2, 3, 5, 1, 2, 'onepiece')],
  [50, 201, false, fan('male', 8, 0, 6, 0, 4, 'trunks')],
  [470, 212, false, fan('female', 6, 1, 2, 3, 9, 'tee', { kind: 'sun', color: 0xffd98a })],
  [30, 298, true, fan('male', 4, 2, 2, 9, 4, 'tee')],
  [72, 302, true, fan('female', 5, 0, 4, 0, 4, 'bikini')],
  [412, 302, true, fan('male', 1, 4, 1, 1, 4, 'tee', { kind: 'cap', color: 0x3fc6c0 })],
  [452, 297, true, fan('female', 3, 0, 7, 2, 4, 'tee')],
];
const FAN_SCALE = 2;

export class VolleyBeach {
  /** What the 3D set draws instead. */
  readonly scenery: Phaser.GameObjects.GameObject[];
  private stage: StoryStage;
  private cat: Phaser.GameObjects.Graphics;
  private board: Phaser.Textures.CanvasTexture;
  private fans: { s: Phaser.GameObjects.Sprite; key: string; foot: number; back: boolean; up: number }[];
  private now: [number, number] = [0, 0];
  private was: [number, number] = [0, 0];
  private turn = 1;
  private joy = 0;
  private catHappy = 0;

  constructor(private scene: Phaser.Scene, private still: boolean) {
    this.stage = new StoryStage(scene, 'intro', { avatar: state.avatar, cat: catLookOf(state), truck: null });
    this.stage.root.setScale(2).setDepth(0);
    this.stage.show(beachStage(0));
    this.scenery = [this.stage.root];
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.stage.destroy());

    this.paint('volley-court', 480, 270, paintCourt, 1);
    this.paint('volley-post-far', 480, 270, (c) => { paintPost(c, POST.far.x, FAR_TOP, POST.far.foot, 3); paintMesh(c); }, 5);
    this.paint('volley-post-near', 480, 270, (c) => paintPost(c, POST.near.x, NEAR_TOP, POST.near.foot, 4), 20);

    const el = document.createElement('canvas'); el.width = BOARD.w * D; el.height = BOARD.h * D;
    this.board = addHiResTexture(scene, BOARD_KEY, el);
    this.flip();
    scene.add.image(ROOF.x, ROOF.y + 5, BOARD_KEY).setOrigin(0.5, 0).setDepth(2.1);
    this.cat = scene.add.graphics().setDepth(2.2);

    this.fans = FANS.map(([x, foot, back, look], i) => {
      const key = beachgoerSheet(scene, look), s = scene.add.sprite(x, foot, key, 0).setOrigin(0.5, 1).setScale(FAN_SCALE).setDepth(back ? 30 : 2).setFlipX(x > NET_X);
      s.play({ key: `${key}-${back ? 'back' : 'front'}-idle`, startFrame: i % 4 });
      if (!back) {
        const g = scene.add.graphics().setDepth(1.9).fillStyle(0x3a1444, 0.36);
        for (let j = -3; j <= 3; j++) {
          const r = Math.round(17 * Math.sqrt(1 - (j / 3.6) ** 2));
          g.fillRect(x - r, foot + j, r * 2, 1);
        }
      }
      return { s, key, foot, back, up: 0 };
    });
  }

  private paint(key: string, w: number, h: number, draw: (c: Ctx) => void, depth: number): void {
    if (!this.scene.textures.exists(key)) {
      const c = document.createElement('canvas'); c.width = w * D; c.height = h * D;
      draw(c.getContext('2d')!);
      addHiResTexture(this.scene, key, c);
    }
    this.scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
  }

  private flip(): void { paintBoard(this.board.getContext(), this.now, this.was, this.turn); this.board.refresh(); }

  /** Put a new score on the board. */
  score(us: number, them: number): void {
    if (us === this.now[0] && them === this.now[1]) return;
    this.was = this.now; this.now = [us, them];
    this.turn = this.still ? 1 : 0;
    this.catHappy = 1.6;
    this.flip();
  }

  /** The onlookers throw their hands up, for longer the bigger `k` is (0..1). */
  cheer(k: number): void { this.joy = Math.max(this.joy, 0.5 + k * 1.3); this.catHappy = Math.max(this.catHappy, this.joy); }

  update(t: number, dt: number): void {
    if (this.stage.root.cameraFilter === 0) this.stage.show(beachStage(this.still ? 0 : t));
    if (this.turn < 1) { this.turn = Math.min(1, this.turn + dt * 4); this.flip(); }
    const was = this.joy > 0;
    this.joy = Math.max(0, this.joy - dt); this.catHappy = Math.max(0, this.catHappy - dt);
    this.fans.forEach((f, i) => {
      const up = this.joy > 0;
      if (up !== was || (up && !f.s.anims.getName().endsWith('reach'))) f.s.play(`${f.key}-${f.back ? 'back' : 'front'}-${up ? 'reach' : 'idle'}`, true);
      f.s.y = f.foot - (up && !this.still ? Math.round(Math.abs(Math.sin(t * 9 + i * 1.3)) * 5) : 0);
    });
    const look = catLookOf(state), r = restCat(look, 'sit');
    drawCatPose(this.cat.clear(), look, ROOF.x - 14 - r.w / 2, ROOF.y + 1, { pose: 'sit', blink: t % 3.9 < 0.13, happy: this.catHappy > 0, mouth: false, step: false, t: this.still ? 0 : t });
  }
}
