// Harbor > Pier Activities > Special Orders (v0.6): a weathered corkboard with three local bounties.
// Opened from the Harbor (read today's notes, hand in last night's raw leftovers) or on the way back in
// from fishing when the catch matches a note. Rules and payouts live in src/systems/PierActivities.ts,
// the orders in src/config/ordersData.ts, the art in src/ui/orders/boardArt.ts.
import Phaser from 'phaser';
import { COPY } from '../config/copy';
import { clientLine } from '../config/ordersData';
import { CRAVING_MULTIPLIER, fishTexture, speciesById } from '../config/fishData';
import { attachBackdrop, backdropModule, showArt } from '../render3d/backdrop';
import type { OrdersState } from '../render3d/MinigameBackdrops3D';
import { state, type SpecialOrder } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { audio } from '../systems/AudioManager';
import { deliverOrder, ensureOrders, matchCount, orderStock, type OrdersFrom } from '../systems/PierActivities';
import { silhouette } from '../ui/dye';
import { OrdersOverlay, type NoteView } from '../ui/dom/ordersOverlay';
import { ensureBoard, ensureNotes, ensureSky, ensureStamp, FISH_V, notePoint, NOTES, STAMP_INK, STAMP_V } from '../ui/orders/boardArt';
import { onAction, setSteps } from '../ui/actions';
import { goTo, money } from '../ui/widgets';

const SLAM_S = 0.15; // stamp fall
const SHAKE_S = 0.26;
const SHAKE_PX = 2.4;
const CHIME_AFTER_S = 0.13; // after the thump
const CASH_S = 1.25;
const FISH_BOX = { w: 82, h: 38, max: 3 }; // the fish is drawn at the largest whole scale that fits

interface Slam { img: Phaser.GameObjects.Image; t: number; note: number; cash: number; hit: boolean; chimed: boolean; }
interface Cash { t: number; x: number; y: number; el: ReturnType<OrdersOverlay['cash']>; }
interface Fleck { x: number; y: number; vx: number; vy: number; age: number; s: number; }

/** "3 Sardines", "2 Yellow Croaker": most fish names don't take an s. */
function asked(n: number, name: string): string {
  if (n > 1 && name === 'Sardine') return `${n} Sardines`;
  if (n > 1 && name === 'Anchovy') return `${n} Anchovies`;
  return `${n} ${name}`;
}

const ORDERS_3D = backdropModule<OrdersState>(() => import('../render3d/MinigameBackdrops3D').then((m) => m.OrdersBackdrop3D));

export class SpecialOrdersScene extends Phaser.Scene {
  private from: OrdersFrom = 'harbor';
  private orders: SpecialOrder[] = [];
  private ui!: OrdersOverlay;
  private board!: Phaser.GameObjects.Container;
  private ink!: Phaser.GameObjects.Graphics;
  private glints!: Phaser.GameObjects.Graphics;
  private fish: Phaser.GameObjects.Image[] = [];
  private hop: number[] = [];
  private slams: Slam[] = [];
  private cash: Cash[] = [];
  private flecks: Fleck[] = [];
  private shownMoney = 0; // the wallet counts up when the cash lands, not before
  private shakeT = 0;
  private glowT = 0;
  private t = 0;
  private calm = false; // prefers-reduced-motion

  constructor() { super('SpecialOrders'); }

  init(data: { from?: OrdersFrom }): void {
    this.from = data?.from === 'day' ? 'day' : 'harbor';
    this.slams = []; this.cash = []; this.flecks = []; this.fish = [];
    this.shakeT = 0; this.glowT = 0; this.t = 0;
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  create(): void {
    this.input.enabled = true;
    this.cameras.main.fadeIn(250, 23, 20, 28);
    audio.setAmbient('day');
    this.orders = ensureOrders();
    SaveSystem.save(); // a fresh board is today's board: reloading can't re-roll it
    this.shownMoney = state.money;
    this.hop = this.orders.map(() => 0);

    const sky = this.add.image(0, 0, ensureSky(this)).setOrigin(0);
    this.glints = this.add.graphics();
    const flat = this.add.image(0, 0, ensureBoard(this)).setOrigin(0), notes = this.add.image(0, 0, ensureNotes(this)).setOrigin(0).setVisible(false);
    this.board = this.add.container(0, 0, [flat, notes]);
    attachBackdrop<OrdersState>(this, {
      module: ORDERS_3D, state: () => ({ jolt: () => this.board }),
      on3d: (on) => { showArt(this, [sky, this.glints], !on); flat.setVisible(!on); notes.setVisible(on); },
    });
    this.orders.forEach((o, i) => {
      const key = fishTexture(o.speciesId);
      const { width: w, height: h } = this.textures.getFrame(key);
      const s = Phaser.Math.Clamp(Math.floor(Math.min(FISH_BOX.w / w, FISH_BOX.h / h)), 1, FISH_BOX.max);
      const at = notePoint(NOTES[i], NOTES[i].w / 2, FISH_V);
      const x = Math.round(at.x - (w * s) / 2), y = Math.round(at.y - (h * s) / 2);
      const shade = this.add.image(x + 2, y + 2, silhouette(this, key, 0x2c5a68)).setOrigin(0).setScale(s).setAlpha(0.35);
      const fish = this.add.image(x, y, key).setOrigin(0).setScale(s).setData('y', y);
      this.board.add([shade, fish]);
      this.fish.push(fish);
      if (o.completed) this.board.add(this.stampImage(i));
    });
    this.ink = this.add.graphics();
    this.board.add(this.ink);

    this.ui = new OrdersOverlay(this, NOTES.slice(0, this.orders.length), this.from === 'day', {
      hand: (i) => this.handIn(i),
      leave: () => this.leave(),
    });
    setSteps(this, () => (this.input.enabled ? 'orders.board' : null));
    onAction(this, (e) => {
      if (!e.down) return;
      if (e.id === 'leave') this.leave();
      // The top row's 1 to 3 come first, then the number pad's.
      else if (e.id === 'order') this.handIn(e.index % 3);
    });
    this.refresh();
  }

  // ------------------------------------------------------------------ rules (all payouts in PierActivities)

  private handIn(i: number): void {
    const o = this.orders[i];
    if (!o || !this.input.enabled || !matchCount(o, this.from)) return;
    const { cash, completed } = deliverOrder(o, this.from);
    audio.click();
    this.hop[i] = 0.35;
    if (completed) {
      const img = this.stampImage(i).setAlpha(0);
      this.board.addAt(img, this.board.getIndex(this.ink));
      this.slams.push({ img, t: 0, note: i, cash, hit: false, chimed: false });
    } else {
      audio.coin();
      this.payOut(i, cash);
    }
    this.refresh();
  }

  /** Money lands: count the wallet up and float the amount off the note. */
  private payOut(i: number, cash: number): void {
    this.shownMoney += cash;
    this.ui.setMoney(this.shownMoney);
    this.glowT = 0.6;
    const at = notePoint(NOTES[i], NOTES[i].w / 2, FISH_V + 6);
    const c: Cash = { t: 0, x: at.x, y: at.y, el: this.ui.cash(cash) };
    c.el.place(c.x, c.y, 0, 1);
    this.cash.push(c);
  }

  private leave(): void {
    if (!this.input.enabled) return;
    audio.click();
    SaveSystem.save();
    if (this.from === 'harbor') goTo(this, 'UpgradeShop');
    else if (state.caught.length) goTo(this, 'CoolerSelect');
    else { state.cooler = []; goTo(this, 'Transition', { kind: 'evening', next: state.nightScene }); }
  }

  // ------------------------------------------------------------------ view

  private refresh(): void {
    const left = this.orders.filter((o) => !o.completed).length;
    const earned = this.orders.reduce((n, o) => n + Math.round((o.reward * o.delivered) / o.needed), 0);
    const match = this.orders.some((o) => matchCount(o, this.from) > 0);
    const day = this.from === 'day';
    const message = !left ? `All three filled for ${money(earned)}. New notes go up tomorrow.`
      : day ? (match ? 'Some of today\'s catch is on the board. Hand it in, or keep it for the grill.' : 'Nothing else here matches your catch.')
        : match ? 'You have leftovers they want. Catch the rest today and drop it off on the way in.'
          : 'Catch these today, then drop them off here on the way back in.';
    this.ui.render({
      money: this.shownMoney, message, cleared: !left,
      leave: !day ? COPY.toHarbor : state.caught.length ? 'Pack the cooler' : 'To the Beach Grill',
      notes: this.orders.map((o) => this.noteView(o)),
    });
  }

  private noteView(o: SpecialOrder): NoteView {
    const sp = speciesById(o.speciesId);
    const day = this.from === 'day';
    // Cravings are announced in the morning briefing, so the Harbor shows the plain list price.
    const hot = day && state.isCraving(sp.tier);
    const grill = money(sp.price * (hot ? CRAVING_MULTIPLIER : 1));
    const have = orderStock(this.from).filter((f) => f.species === o.speciesId).length;
    const count = matchCount(o, this.from);
    const share = (n: number) => Math.round((o.reward * n) / o.needed);
    const more = o.needed - o.delivered;
    return {
      client: o.client, line: clientLine(o.client), ask: asked(o.needed, sp.name), done: o.completed,
      reward: `${o.completed ? 'Paid' : 'Pays'} ${money(o.reward)}`,
      compare: o.needed === 1 ? `Grill price ${grill}${hot ? ' tonight' : ''}`
        : hot ? `${money(share(1))} each, grill ${grill} tonight` : `${money(share(1))} each. Grill price ${grill}`,
      grillHot: hot,
      progress: `${o.delivered} of ${o.needed} delivered`,
      have: have ? `You have ${have}` : '',
      hand: count ? { count, cash: share(o.delivered + count) - share(o.delivered) } : null,
      missing: day ? (o.delivered ? 'No more in today\'s catch' : 'None in today\'s catch') : `Catch ${more}${o.delivered ? ' more' : ''} today`,
    };
  }

  private stampImage(i: number): Phaser.GameObjects.Image {
    const at = notePoint(NOTES[i], NOTES[i].w / 2 + (i - 1) * 2, STAMP_V);
    return this.add.image(Math.round(at.x), Math.round(at.y), ensureStamp(this, i));
  }

  // ------------------------------------------------------------------ loop

  update(_t: number, dms: number): void {
    const dt = Math.min(dms, 100) / 1000;
    this.t += dt;

    for (const s of this.slams) {
      s.t += dt;
      if (!s.hit) {
        const k = this.calm ? 1 : Math.min(1, s.t / SLAM_S);
        s.img.setAlpha(0.35 + 0.65 * k).setScale(1 + 1.7 * (1 - k * k)).setAngle(14 * (1 - k));
        if (k >= 1) { s.hit = true; s.t = 0; this.impact(s); }
      } else if (!s.chimed && s.t >= CHIME_AFTER_S) {
        s.chimed = true;
        audio.chime();
        audio.coin();
        this.payOut(s.note, s.cash);
      }
    }
    this.slams = this.slams.filter((s) => !s.chimed);

    // Board shake: the whole board and its words jolt together, dying off quickly.
    this.shakeT = Math.max(0, this.shakeT - dt);
    const amp = SHAKE_PX * (this.shakeT / SHAKE_S) ** 2;
    const sx = amp ? Math.round(Math.sin(this.t * 95) * amp * 2) / 2 : 0, sy = amp ? Math.round(Math.cos(this.t * 78) * amp * 2) / 2 : 0;
    this.board.setPosition(sx, sy);
    this.ui.shake(sx, sy);

    this.fish.forEach((f, i) => {
      if (!this.hop[i]) return;
      this.hop[i] = Math.max(0, this.hop[i] - dt);
      f.y = (f.getData('y') as number) - (this.calm ? 0 : Math.round(Math.sin((this.hop[i] / 0.35) * Math.PI) * 5));
    });

    for (const c of this.cash) {
      c.t += dt;
      const k = c.t / CASH_S;
      c.el.place(c.x, c.y - (this.calm ? 0 : 26 * (1 - (1 - k) ** 3)), k < 0.65 ? 1 : Math.max(0, 1 - (k - 0.65) / 0.35), this.calm ? 1 : 1 + 0.3 * Math.max(0, 1 - c.t / 0.16));
      if (k >= 1) c.el.remove();
    }
    this.cash = this.cash.filter((c) => c.t < CASH_S);
    if (this.glowT > 0) { this.glowT = Math.max(0, this.glowT - dt); this.ui.glow(this.glowT / 0.6); }

    // Ink flecks thrown out by the stamp.
    this.ink.clear();
    for (const f of this.flecks) {
      f.age += dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - 5 * dt; f.vy *= 1 - 5 * dt;
      this.ink.fillStyle(STAMP_INK, Math.max(0, 1 - f.age / 0.5)).fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
    }
    this.flecks = this.flecks.filter((f) => f.age < 0.5);

    // Sun on the water either side of the board.
    const g = this.glints.clear();
    for (let i = 0; i < 16; i++) {
      const y = 154 + ((i * 11) % 90), right = i % 2 === 1;
      const x = right ? 456 + ((i * 7 + this.t * 3) % 24) : (i * 9 + this.t * 4) % 26;
      g.fillStyle(0xffe9b4, 0.35 + 0.35 * Math.sin(this.t * 1.8 + i * 1.7)).fillRect(Math.round(x), y, 2 + (i % 3), 1);
    }
  }

  private impact(s: Slam): void {
    audio.stamp();
    s.img.setAlpha(1).setScale(1).setAngle(0);
    if (this.calm) return;
    this.shakeT = SHAKE_S;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), v = 40 + Math.random() * 70;
      this.flecks.push({ x: s.img.x + c * 50, y: s.img.y + d * 18, vx: c * v, vy: d * v, age: 0, s: 1 + (i % 2) });
    }
  }
}
