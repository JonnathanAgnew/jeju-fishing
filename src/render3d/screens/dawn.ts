// The morning vignette: sunrise at the pier, your fisher walks out past the cat, hops aboard and heads out to sea.
import * as THREE from 'three';
import type { AvatarSettings } from '../../state/GameState';
import type { BoatLook } from '../../ui/boatArt';
import { fisherClock, type Morning, paintMorning, WALK } from '../../ui/cat/morningCat';
import { CAT_DENSITY } from '../../ui/cat/catCanvas';
import type { Pen } from '../../ui/shop/catStyle';
import { makeCanvas } from '../art/sprites';
import type { PhaserView } from '../backdrop';
import { columns, contactShadow, deck, hexGrid, lightRig, RIGS, piling, pixTex, rigWater, U } from '../kit3d';
import { Boat, Dusk, type Fisher, ScreenSet } from './base';

export interface DawnState { boat: BoatLook; avatar: AvatarSettings; morning: Morning; /** Paper lanterns along the pier. */ lanterns?: boolean }

const DY = 1.15, END = -1.2; // the pier's far end
/** The fisher's walk along x, and the card the cat is painted on, in its own px from where that walk starts. */
const STEPS = { from: -7, to: END - 0.45 }, STAGE = { x: -30, w: 122, h: 40, floor: 38, k: U * 1.12 };
/** From the 2D dock to the card: this pier's walk is longer, and the cat is no bigger for it. */
const onCard = (x: number) => ((x - WALK.x0) / (WALK.x1 - WALK.x0)) * ((STEPS.to - STEPS.from) / STAGE.k);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export class DawnSet extends ScreenSet<DawnState> {
  /** The scene's own clock, in seconds. */
  clock = 0;
  private me!: Fisher;
  private shade!: THREE.Mesh;
  private boat!: Boat;
  private dock = 0;
  private landed = false;
  private wake = 0;
  private light!: Dusk;
  private birds: THREE.Group[] = [];
  private morning!: Morning;
  private catCtx!: CanvasRenderingContext2D;
  private catTex!: THREE.CanvasTexture;
  private catStep = -1;

  constructor() { super('sunset'); }

  mount(s: DawnState): void {
    this.shot = { at: new THREE.Vector3(-0.6, 0.5, 0), px: [232, 192], scale: 30, pitch: 0.15, yaw: 0.02, sway: 0.03 };
    this.grade.focus = 0.36; this.grade.blur = 0.75;
    this.rig = lightRig(this.scene, 'sunset', { area: 14, at: new THREE.Vector3(-1, 0, 0) });
    const piles: [number, number][] = [-1.5, -4.7, -7.9, -11.1].flatMap((x): [number, number][] => [[x, 1.35], [x, -1.35]]);
    this.water = this.add(rigWater('sunset', { w: 300, d: 230, z: -70, posts: piles.map(([x, z]) => [x, z, 0.24]) }));
    this.bed(); this.peaks({ hallasan: [-26, -88], seongsan: [17, -58, 1.05], tint: 0x9a7c9c, near: 0x74587c });
    this.light = new Dusk(this.rig, this.water, this.grade, this.scene.fog as THREE.Fog, RIGS.sunset, RIGS.morning);
    this.scene.add(deck(-15, END, -1.3, 1.3, DY, 7));
    // The post in front of the cat stops at the deck.
    for (const [x, z] of piles) this.scene.add(piling(x, z, DY + (z < 0 ? 0.3 : x === -4.7 ? 0.05 : 0.6)));
    this.lampPost(-5.2, DY, -1.05, 3.1, 8, 0.6);
    if (s.lanterns) { this.pole(-14.4, -1.15, 3.1); this.pole(-1.6, -1.15, 2.7); this.paper([-14.4, DY + 3.1, -1.15], [-5.2, DY + 3.05, -1.05], 8, 0.55, 0.8); this.paper([-5.2, DY + 3.05, -1.05], [-1.6, DY + 2.7, -1.15], 4, 0.3, 0.8); }
    this.crate(-6.9, DY, -0.7, 0.9, 0.1); this.crate(-7.8, DY, -0.8, 0.8, 0.3); this.float(-2.3, DY, -0.95, 0xf39a2b); this.float(-2.8, DY, -0.85, 0xe0402a, 0.26); this.ropeCoil(-1.9, DY, 0.85);
    this.gull(-1.5, DY + 0.6, 1.35, 1);
    // Sea stacks between the pier and Seongsan.
    this.scene.add(columns(hexGrid(9, 17, -25, -18, (x, z) => { const d = Math.hypot((x - 13) / 3.6, (z + 21.5) / 3); return d > 1 ? null : { top: 0.3 + (1 - d) * 3.2 + Math.sin(x * 5 + z * 9) * 0.4, bottom: -2.5, tint: 0xe8e4f0 }; }, 0.7)));
    // Two gulls crossing the sun: bent wings that beat.
    const white = new THREE.MeshBasicMaterial({ color: 0x4a5870, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      for (const side of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.16).translate(0.31, 0, 0), white); w.scale.x = side; g.add(w); }
      this.birds.push(this.add(g));
    }
    this.boat = new Boat(s.boat); this.add(this.boat);
    this.dock = END + (this.boat.art.w * U) / 2 + 0.25;
    this.me = this.fisher(s.avatar, STEPS.from, DY, 0.35, 1.1);
    this.shade = this.add(contactShadow(1.4, 0.6, 0, DY + 0.02, 0.38, 0.5));
    this.morning = s.morning;
    this.buildCat();
    this.ember(26, { x: [-8, 10], y: [0.2, 5], z: [-8, 4] }, [0xfff0c0, 0xffe0a0], 0.03, 0.05);
  }

  /** The cat and his gift on one upright card along the pier, by the 2D vignette's own painter. */
  private buildCat(): void {
    const c = makeCanvas(STAGE.w * CAT_DENSITY, STAGE.h * CAT_DENSITY);
    this.catCtx = c.getContext('2d')!;
    this.catCtx.scale(CAT_DENSITY, CAT_DENSITY);
    this.catTex = pixTex(c);
    const { k } = STAGE, g = new THREE.PlaneGeometry(STAGE.w * k, STAGE.h * k);
    const card = this.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.catTex, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: this.catTex, emissiveIntensity: 0.4 })));
    card.position.set(STEPS.from + (STAGE.x + STAGE.w / 2) * k, DY + (STAGE.floor - STAGE.h / 2) * k + 0.02, 0.72);
    card.castShadow = true;
  }
  private paintCat(now: number, walked: number): void {
    const step = Math.floor(now * 30), ctx = this.catCtx;
    if (step === this.catStep) return;
    this.catStep = step;
    ctx.clearRect(0, 0, STAGE.w, STAGE.h);
    const pen = {
      fillStyle(c: number, a = 1) { ctx.fillStyle = `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`; return pen; },
      fillRect(x: number, y: number, w: number, h: number) { ctx.fillRect(x - STAGE.x, y, w, h); return pen; },
    };
    paintMorning(pen as unknown as Pen, this.morning, now, lerp(WALK.x0, WALK.x1, seg(walked, 0, WALK.sec)), STAGE.floor, onCard);
    this.catTex.needsUpdate = true;
  }

  /** Same beats as the 2D vignette: the gift, if any, then walk (0.85 s), hop (1.12), cast off (1.22). */
  protected tick(dt: number, _t: number, v: PhaserView): void {
    const now = this.clock, t = fisherClock(this.morning.gift, now), b = this.boat, me = this.me;
    this.paintCat(now, t);
    // Sunrise: the disc clears the horizon while the light warms up.
    const up = 1 - Math.pow(1 - clamp01(now / 2.4), 3), sun = (this.rig.sky!.material as THREE.ShaderMaterial).uniforms.uSun.value as THREE.Vector3;
    sun.set(12, lerp(-1, 8.5, up), -60).normalize(); ((this.water!.material as THREE.ShaderMaterial).uniforms.uSun.value as THREE.Vector3).copy(sun);
    this.light.set(0.1 + up * 0.42); this.grade.bloom = 0.2; this.grade.exposure = lerp(0.8, 0.96, up); this.rig.key.intensity = lerp(1.7, 3.2, up);

    const go = Math.max(0, t - 1.22), acc = 15, vx = acc * go;
    b.position.set(this.dock + 0.5 * acc * go * go * 0.55, Math.sin(now * 2.3) * 0.05 - (this.landed ? Math.sin(seg(t, 1.12, 1.5) * Math.PI) * 0.12 : 0), 0);
    b.rotation.set(Math.sin(now * 1.7) * 0.03, 0, Math.min(0.1, vx * 0.008) + Math.sin(now * 1.4) * 0.015);
    b.updateMatrixWorld();
    const seat = b.localToWorld(b.seat);
    if (t < WALK.sec) { me.pose = t > 0 ? 'walk' : 'idle'; me.position.set(lerp(STEPS.from, STEPS.to, t / WALK.sec), DY, 0.35); }
    else if (t < 1.12) { const h = seg(t, 0.85, 1.12); me.pose = 'idle'; me.position.set(lerp(STEPS.to, seat.x, h), lerp(DY, seat.y, h) + Math.sin(h * Math.PI) * 0.85, lerp(0.35, seat.z, h)); }
    else { me.pose = 'sit'; me.position.copy(seat); if (!this.landed) { this.landed = true; this.splash(b.position.x, 0.4, b.art.w * U, 26, 0.6); } }
    this.shade.position.set(me.position.x, DY + 0.02, 0.38); (this.shade.material as THREE.MeshBasicMaterial).opacity = t < 0.85 ? 0.5 : 0;

    this.wake += dt * vx * 4;
    while (this.wake > 1) { this.wake--; const side = Math.random() < 0.5 ? -1 : 1; this.bits.emit(b.position.x - (b.art.w * U) / 2 + Math.random() * 0.8, 0.06, side * 0.45, -1.2, 0.8 + Math.random() * 1.2, side * (1 + Math.random()), { g: 4, life: 0.75, size: 1.2 + Math.random(), color: 0xffffff, power: 1.05 }); }
    this.birds.forEach((g, i) => {
      g.position.set(-7 + i * 1.7 + now * (3 + i * 0.4), 6.2 + i * 0.7 + Math.sin(now * 2 + i) * 0.2, -9 - i * 2);
      const f = Math.sin(now * 11 + i * 2) * 0.55 + 0.15; g.children[0].rotation.z = -f; g.children[1].rotation.z = f;
    });
    const pan = -(Math.cos(Math.PI * clamp01(go / 1.3)) - 1) / 2;
    if (!v.reducedMotion) { this.shot.at.x = lerp(-0.6, 3.4, pan); this.shot.yaw = lerp(0.1, -0.06, clamp01(now / 2.5)); }
  }
}
