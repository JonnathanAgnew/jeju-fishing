// Procedural retro Web Audio: every sound is synthesized at runtime, no audio files needed.
// SFX and ambience run on separate buses so each can be muted from the pause menu.

import { readPref, writePref } from '../state/SaveSystem';

const PREFS_KEY = 'jeju-fishing-audio-v1';

/** 'sea' is the waves alone. */
type Ambient = 'day' | 'night' | 'sea' | null;

/** Harbor cat voices: the orange tom and his black-cat girlfriend. */
export type CatVoice = 'tom' | 'queen';

interface Loop { nodes: AudioNode[]; sources: AudioScheduledSourceNode[]; gain: GainNode; timers: number[]; }

class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  sfxMuted = false;
  musicMuted = false;

  private wantAmbient: Ambient = null;
  private ambient: Loop | null = null;
  private ambientKind: Ambient = null;
  private tension: { gain: GainNode; osc: OscillatorNode; lfo: OscillatorNode; filter: BiquadFilterNode } | null = null;
  private sizzle: { gain: GainNode; lp: BiquadFilterNode; src: AudioBufferSourceNode; crackle: number } | null = null;
  private lastRatchet = 0;
  private held = false;

  constructor() {
    try {
      const p = JSON.parse(readPref(PREFS_KEY) ?? '{}') as { sfx?: boolean; music?: boolean };
      this.sfxMuted = !!p.sfx;
      this.musicMuted = !!p.music;
    } catch { /* defaults */ }
  }

  /** Browsers only allow audio after a gesture: start the context on the first click or key. */
  init(): void {
    const unlock = () => { void this.unlock(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  /** Start the sound if the browser lets us now. False when it wants a tap or a key first, true when there is nothing to start. */
  async unlock(): Promise<boolean> {
    const ctx = this.ensure();
    if (ctx?.state !== 'suspended') return true;
    // A refused resume() may never settle, so it gets a moment and no more.
    await Promise.race([ctx.resume().catch(() => undefined), new Promise((r) => { setTimeout(r, 400); })]);
    return (ctx.state as AudioContextState) === 'running';
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxMuted || this.held ? 0 : 1;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicMuted ? 0 : 1;
    this.musicBus.connect(this.master);
    // 2 s of white noise, reused by every noisy sound.
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (this.wantAmbient) this.startAmbient(this.wantAmbient);
    return ctx;
  }

  private ready(): AudioContext | null {
    return this.ctx && this.ctx.state === 'running' ? this.ctx : null;
  }

  private savePrefs() {
    writePref(PREFS_KEY, JSON.stringify({ sfx: this.sfxMuted, music: this.musicMuted }));
  }

  setSfxMuted(v: boolean): void {
    this.sfxMuted = v;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(v || this.held ? 0 : 1, this.ctx.currentTime, 0.02);
    this.savePrefs();
  }

  /** Hush the game's sounds while it is frozen for a photo. Loops keep running underneath, so they carry on as they were. */
  hold(on: boolean): void {
    this.held = on;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(on || this.sfxMuted ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  /** The camera: two clicks of the shutter, then the motor pushing the photo out. Heard even while the game is held. */
  shutter(): void {
    if (!this.ready() || this.sfxMuted) return;
    this.noise(0.03, 0.5, 'highpass', 2600, { bus: this.master });
    this.noise(0.05, 0.36, 'bandpass', 1500, { delay: 0.07, bus: this.master });
    this.noise(0.7, 0.09, 'bandpass', 420, { delay: 0.2, attack: 0.08, q: 3, to: 300, bus: this.master });
  }

  setMusicMuted(v: boolean): void {
    this.musicMuted = v;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(v ? 0 : 1, this.ctx.currentTime, 0.05);
    this.savePrefs();
  }

  // ---------- building blocks ----------
  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, opts: { to?: number; delay?: number; attack?: number } = {}) {
    const ctx = this.ready(); if (!ctx) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    this.env(g, t, vol, opts.attack ?? 0.004, dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** One soft guitar string, on the music bus. */
  pluck(freq: number): void {
    const ctx = this.ready(); if (!ctx) return;
    const t = ctx.currentTime, lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 6, t);
    lp.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 0.5);
    lp.connect(this.musicBus);
    for (const [type, ratio, vol] of [['triangle', 1, 0.07], ['sawtooth', 1.002, 0.016]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq * ratio;
      this.env(g, t, vol, 0.006, 1.5);
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + 1.6);
    }
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, freq: number, opts: { to?: number; q?: number; delay?: number; attack?: number; bus?: GainNode } = {}) {
    const ctx = this.ready(); if (!ctx) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    this.env(g, t, vol, opts.attack ?? 0.005, dur);
    src.connect(f).connect(g).connect(opts.bus ?? this.sfxBus);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  // ---------- fishing ----------
  cast(): void {
    this.noise(0.25, 0.18, 'bandpass', 2400, { to: 500, q: 2 });
    this.tone(320, 0.18, 'sine', 0.25, { to: 70, delay: 0.16 });
    this.noise(0.3, 0.2, 'lowpass', 1800, { to: 300, delay: 0.16 });
  }

  /** Reel clicks; call every frame while reeling, it rate-limits itself (faster = higher pitch). */
  ratchet(speed01: number): void {
    const ctx = this.ready(); if (!ctx) return;
    const gap = 0.09 - speed01 * 0.05;
    if (ctx.currentTime - this.lastRatchet < gap) return;
    this.lastRatchet = ctx.currentTime;
    this.noise(0.018, 0.07, 'highpass', 3500);
    this.tone(1500 + speed01 * 700, 0.012, 'square', 0.025);
  }

  bite(): void {
    this.noise(0.35, 0.32, 'lowpass', 2600, { to: 400 });
    this.tone(140, 0.2, 'sine', 0.35, { to: 50 });
    this.tone(900, 0.06, 'square', 0.06, { to: 1400, delay: 0.02 });
  }

  /** Continuous line creak; 0 silences it. Pitch and grit rise with danger. */
  setTension(level: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    if (level <= 0.001) {
      if (this.tension) {
        const tn = this.tension;
        tn.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        setTimeout(() => { tn.osc.stop(); tn.lfo.stop(); tn.gain.disconnect(); }, 200);
        this.tension = null;
      }
      return;
    }
    if (!this.tension) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 6;
      const am = ctx.createGain();
      am.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.value = 0.5;
      lfo.connect(lfoAmt).connect(am.gain);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filter).connect(am).connect(gain).connect(this.sfxBus);
      osc.start(); lfo.start();
      this.tension = { gain, osc, lfo, filter };
    }
    const t = ctx.currentTime;
    const l = Math.min(1, level);
    this.tension.osc.frequency.setTargetAtTime(70 + l * 110, t, 0.05);
    this.tension.filter.frequency.setTargetAtTime(500 + l * 1400, t, 0.05);
    this.tension.lfo.frequency.setTargetAtTime(9 + l * 22, t, 0.05);
    this.tension.gain.gain.setTargetAtTime(0.02 + l * l * 0.16, t, 0.05);
  }

  snap(): void {
    this.setTension(0);
    this.noise(0.12, 0.4, 'highpass', 2500);
    this.tone(1300, 0.35, 'square', 0.12, { to: 90 });
    this.tone(2600, 0.08, 'triangle', 0.1, { to: 600 });
  }

  land(): void {
    this.setTension(0);
    this.noise(0.45, 0.35, 'lowpass', 3000, { to: 350 });
    [0, 0.07, 0.15, 0.22].forEach((d, i) => this.tone(500 + i * 180, 0.07, 'sine', 0.12, { to: 900 + i * 200, delay: 0.1 + d }));
  }

  // ---------- grill ----------
  lid(open: boolean): void {
    const base = open ? 1 : 0.85;
    [330, 523, 817, 1290].forEach((f, i) => this.tone(f * base, 0.25 - i * 0.04, i % 2 ? 'square' : 'triangle', 0.09 - i * 0.015));
    this.noise(0.08, 0.25, 'bandpass', 1800, { q: 3 });
    if (open) this.noise(0.4, 0.06, 'highpass', 4000, { delay: 0.05 }); // a puff of hiss escaping
  }

  /** Something loose knocking about inside a rusted tin. */
  rattle(): void {
    [0, 0.09, 0.2, 0.28].forEach((delay, i) => {
      this.noise(0.05, 0.14 - i * 0.025, 'bandpass', 1500 + (i % 2) * 700, { q: 5, delay });
      this.tone(520 + (i % 2) * 210, 0.05, 'triangle', 0.05 - i * 0.008, { delay });
    });
  }

  /** An old hinge: opening rises, closing falls. */
  hinge(open: boolean): void {
    this.tone(open ? 190 : 300, 0.5, 'sawtooth', 0.018, { to: open ? 330 : 170, attack: 0.12 });
    this.noise(0.45, 0.05, 'bandpass', open ? 900 : 1300, { to: open ? 1500 : 700, q: 8, attack: 0.1 });
    if (!open) this.noise(0.08, 0.16, 'lowpass', 600, { delay: 0.45 });
  }

  /** Grill sizzle loop: level 0-1 follows heat and how many fish are on; muffled under the lid. */
  setSizzle(level: number, muffled: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    if (level <= 0.001) {
      if (this.sizzle) {
        const sz = this.sizzle;
        sz.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        clearInterval(sz.crackle);
        setTimeout(() => { sz.src.stop(); sz.gain.disconnect(); }, 300);
        this.sizzle = null;
      }
      return;
    }
    if (!this.sizzle) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 2800;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 9000;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(hp).connect(lp).connect(gain).connect(this.sfxBus);
      src.start();
      // Random fat pops on top of the hiss.
      const crackle = window.setInterval(() => {
        if (this.sizzle && Math.random() < this.sizzleLevel) this.noise(0.03, 0.05 + this.sizzleLevel * 0.08, 'bandpass', 2000 + Math.random() * 3000, { q: 4 });
      }, 70);
      this.sizzle = { gain, lp, src, crackle };
    }
    this.sizzleLevel = Math.min(1, level);
    const t = ctx.currentTime;
    this.sizzle.gain.gain.setTargetAtTime(0.015 + this.sizzleLevel * 0.075, t, 0.15);
    this.sizzle.lp.frequency.setTargetAtTime(muffled ? 1600 : 9000, t, 0.08);
  }
  private sizzleLevel = 0;

  coin(): void {
    this.tone(988, 0.08, 'square', 0.08);
    this.tone(1319, 0.28, 'square', 0.08, { delay: 0.07 });
  }

  perfect(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'square', 0.07, { delay: i * 0.07 }));
    this.tone(1568, 0.4, 'triangle', 0.06, { delay: 0.3 });
  }

  /** v0.4 Tug Bubble: a soft rising blip when one appears. */
  tugBubble(): void { this.tone(660, 0.1, 'sine', 0.06, { to: 990 }); }

  /**
   * Tug Bubble pop, scaled to the grade (v0.5):
   *   Good    = water splash + a clean pop chime.
   *   Great   = brighter splash, a low thump, and a rising two-tone chime.
   *   Perfect = big splash + sub thump + a rich harmonic chord with a shimmering top note.
   */
  tugPop(grade: 'good' | 'great' | 'perfect'): void {
    if (grade === 'good') {
      this.noise(0.16, 0.16, 'bandpass', 2600, { to: 900, q: 1.5 });
      this.tone(1046, 0.09, 'sine', 0.09, { to: 1568 });
      this.tone(1568, 0.14, 'triangle', 0.05, { delay: 0.04 });
      return;
    }
    if (grade === 'great') {
      this.noise(0.26, 0.2, 'bandpass', 3200, { to: 600, q: 1.2 });
      this.tone(140, 0.16, 'sine', 0.16, { to: 60 });
      this.tone(880, 0.12, 'triangle', 0.09, { to: 990 });
      this.tone(1318, 0.24, 'triangle', 0.08, { delay: 0.07 });
      this.tone(2637, 0.2, 'sine', 0.025, { delay: 0.07 });
      return;
    }
    this.noise(0.42, 0.26, 'lowpass', 4200, { to: 400 });
    this.noise(0.14, 0.14, 'highpass', 5000, { delay: 0.02 });
    this.tone(110, 0.3, 'sine', 0.22, { to: 45 });
    // C major add-9 chord, staggered like a strum, then a shimmer on top.
    [523, 659, 784, 1175, 1568].forEach((f, i) => {
      this.tone(f, 0.55 - i * 0.05, 'triangle', 0.06, { delay: 0.03 + i * 0.03 });
      this.tone(f * 2, 0.35, 'sine', 0.018, { delay: 0.03 + i * 0.03 });
    });
    this.tone(3136, 0.5, 'sine', 0.03, { delay: 0.22, to: 3520 });
  }

  // ---------- v0.5 hands-on grill ----------

  /** Spice shaker: a quick run of dry rattles. */
  // ---- v0.5 Pass 2: Legendary Abyss fish ----

  /** Faint deep sonar ping: a soft sine blip with a long, low echo. */
  sonar(volume = 1): void {
    const v = Math.max(0.15, Math.min(1, volume));
    this.tone(1180, 0.5, 'sine', 0.05 * v, { to: 1100, attack: 0.005 });
    this.tone(1180, 0.6, 'sine', 0.018 * v, { delay: 0.32, to: 1080 });
    this.tone(1180, 0.7, 'sine', 0.008 * v, { delay: 0.64, to: 1060 });
  }

  /** Legendary on the hook: an ominous low swell under the bite. */
  legendHook(): void {
    this.tone(55, 1.1, 'sawtooth', 0.07, { to: 41, attack: 0.08 });
    this.tone(110, 0.9, 'triangle', 0.05, { to: 82, attack: 0.05 });
    this.noise(0.8, 0.12, 'lowpass', 400, { to: 120, attack: 0.05 });
  }

  /** The fish dives: a falling whoosh. */
  dive(): void {
    this.noise(0.55, 0.16, 'bandpass', 1400, { to: 250, q: 0.9 });
    this.tone(330, 0.45, 'square', 0.03, { to: 110 });
  }

  /** Reeling against a dive: a harsh, short strain buzz (rate-limited by the caller). */
  strain(): void {
    this.tone(196, 0.12, 'sawtooth', 0.05, { to: 180 });
    this.noise(0.08, 0.08, 'highpass', 3000);
  }

  /** A rhythm bubble appears during a dive. */
  rhythmCue(): void { this.tone(520, 0.08, 'triangle', 0.05, { to: 780 }); }

  /** The fish is tired: a rising, hopeful arpeggio. */
  tired(): void {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.07, { delay: i * 0.07 }));
  }

  /** A legendary landed: big thump plus a triumphant chord. */
  legendLand(): void {
    this.tone(65, 0.5, 'sine', 0.16, { to: 40 });
    this.noise(0.6, 0.22, 'bandpass', 1800, { to: 500, q: 0.8 });
    [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 0.9, i % 2 ? 'triangle' : 'sine', 0.06, { delay: 0.05 + i * 0.05 }));
  }

  shaker(): void {
    for (let i = 0; i < 6; i++) this.noise(0.045, 0.07, 'bandpass', 5200 + Math.random() * 2000, { q: 3, delay: i * 0.075 });
  }

  /** Sauce drizzle: a soft wet squeeze sliding down in pitch. */
  drizzle(): void {
    this.noise(0.42, 0.07, 'bandpass', 900, { to: 420, q: 4 });
    this.tone(300, 0.3, 'sine', 0.03, { to: 180, delay: 0.04 });
  }

  /** Spatula flip: a whoosh up, then a sizzle slap on landing (crispy = louder, brighter). */
  flip(crispy: boolean): void {
    this.noise(0.16, 0.08, 'bandpass', 900, { to: 2600, q: 1.5 });
    this.noise(0.5, crispy ? 0.22 : 0.15, 'highpass', 3200, { delay: 0.3 });
    this.tone(180, 0.1, 'sine', 0.12, { to: 70, delay: 0.3 });
    if (crispy) [1175, 1568].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.05, { delay: 0.34 + i * 0.06 }));
  }

  /** Bamboo fan: an airy whoosh and a crackle as the coals flare. */
  fan(): void {
    this.noise(0.28, 0.12, 'bandpass', 600, { to: 1800, q: 0.8 });
    for (let i = 0; i < 4; i++) this.noise(0.03, 0.06, 'bandpass', 2400 + Math.random() * 2500, { q: 4, delay: 0.12 + i * 0.06 });
  }

  /** Knife chop on the cutting board. */
  chop(): void {
    this.noise(0.05, 0.3, 'bandpass', 3400, { q: 2 });
    this.tone(220, 0.08, 'triangle', 0.14, { to: 90 });
  }

  // ---------- v0.6 pier activities ----------

  /** Rubber stamp hitting a pinned note: a woody thump with a papery slap. */
  stamp(): void {
    this.tone(150, 0.14, 'sine', 0.3, { to: 55 });
    this.noise(0.06, 0.26, 'bandpass', 1500, { q: 1.2 });
    this.noise(0.1, 0.06, 'highpass', 4200, { delay: 0.05 });
  }

  /** Crisp two-note shop-bell chime (order filled). */
  chime(): void {
    [1319, 1976].forEach((f, i) => {
      this.tone(f, 0.6, 'triangle', 0.08, { delay: i * 0.09 });
      this.tone(f * 2.01, 0.4, 'sine', 0.025, { delay: i * 0.09 });
    });
  }

  /** Splash of something breaking the surface; size 0-1. */
  splash(size = 0.5): void {
    this.noise(0.25 + size * 0.3, 0.14 + size * 0.16, 'lowpass', 3200, { to: 350 });
    this.tone(200 - size * 70, 0.18, 'sine', 0.1 + size * 0.1, { to: 60 });
  }

  /** Metal pot clanking onto the planks. */
  clank(): void {
    [410, 653, 1120].forEach((f, i) => this.tone(f, 0.16 - i * 0.03, 'square', 0.05 - i * 0.012));
    this.noise(0.07, 0.2, 'bandpass', 2100, { q: 3 });
  }

  private lastBeep = 0;
  /** Metal detector: call every frame with signal 0-1. Beeps come faster and higher as it climbs; silent near 0. */
  detectorBeep(signal: number): void {
    const ctx = this.ready(); if (!ctx || signal < 0.04) return;
    const s = Math.min(1, signal);
    if (ctx.currentTime - this.lastBeep < 0.75 - 0.67 * Math.sqrt(s)) return;
    this.lastBeep = ctx.currentTime;
    this.tone(420 + s * 1100, 0.05 + (1 - s) * 0.03, 'square', 0.03 + s * 0.03);
    this.tone((420 + s * 1100) * 2, 0.04, 'sine', 0.015);
  }

  /** Scoop biting into wet sand. */
  dig(): void {
    this.noise(0.22, 0.24, 'bandpass', 1100, { to: 380, q: 0.9 });
    this.noise(0.18, 0.1, 'highpass', 3000, { delay: 0.12 });
  }

  /** Knife through citrus: a quick swish and a juicy snick. */
  slice(): void {
    this.noise(0.09, 0.14, 'highpass', 2600, { to: 6000 });
    this.noise(0.12, 0.2, 'bandpass', 1300, { to: 500, q: 1.4, delay: 0.05 });
  }

  /** Juicer pump, strength 0-1: a wet squelch. */
  squish(strength = 0.5): void {
    this.noise(0.16, 0.12 + strength * 0.12, 'bandpass', 700, { to: 260, q: 2.5 });
    this.tone(260 + strength * 80, 0.14, 'sine', 0.1, { to: 120 });
  }

  /** Juice filling a glass; fill 0-1 raises the pitch. */
  pour(fill = 0.5): void {
    this.noise(0.3, 0.06, 'bandpass', 1200 + fill * 1200, { q: 3 });
    this.tone(420 + fill * 420, 0.28, 'sine', 0.04, { to: 560 + fill * 520 });
  }

  /** Two glasses touching. */
  clink(): void {
    [2350, 3520, 5010].forEach((f, i) => this.tone(f, 0.35 - i * 0.08, 'sine', 0.05 - i * 0.012));
  }

  private lastRub = 0;
  /** Rubbing loop, call every frame while moving (rate-limits itself). speed 0-1. */
  rub(kind: 'sand' | 'brush' | 'polish', speed: number): void {
    const ctx = this.ready(); if (!ctx || speed <= 0.02) return;
    const s = Math.min(1, speed);
    if (ctx.currentTime - this.lastRub < 0.1 - s * 0.04) return;
    this.lastRub = ctx.currentTime;
    if (kind === 'sand') this.noise(0.09, 0.05 + s * 0.07, 'bandpass', 3000 + s * 1500, { q: 0.8 });
    else if (kind === 'brush') this.noise(0.11, 0.04 + s * 0.05, 'bandpass', 900 + s * 400, { q: 1.2 });
    else { this.noise(0.07, 0.03 + s * 0.03, 'bandpass', 1800, { q: 3 }); this.tone(1300 + s * 900 + Math.random() * 120, 0.05, 'sine', 0.012 + s * 0.012); }
  }

  /** Underwater stroke: a soft low swish. */
  swim(): void { this.noise(0.28, 0.07, 'lowpass', 520, { to: 180, attack: 0.05 }); }

  /** Bubbles rising. */
  bubbles(n = 4): void {
    for (let i = 0; i < n; i++) this.tone(380 + Math.random() * 500, 0.07, 'sine', 0.035, { to: 900 + Math.random() * 500, delay: i * 0.06 });
  }

  /** Pry tool levering shell off rock; done = it pops free. */
  pry(done: boolean): void {
    this.noise(0.07, 0.14, 'bandpass', 1700, { q: 4 });
    if (done) { this.tone(240, 0.12, 'triangle', 0.16, { to: 620 }); this.noise(0.1, 0.14, 'highpass', 2400, { delay: 0.03 }); }
  }

  /** Jellyfish sting. */
  zap(): void {
    this.tone(1500, 0.22, 'sawtooth', 0.06, { to: 180 });
    this.noise(0.2, 0.12, 'highpass', 3800);
    this.tone(90, 0.25, 'sine', 0.18, { to: 50 });
  }

  /** Low-air heartbeat: two soft thumps. */
  heartbeat(): void {
    this.tone(62, 0.12, 'sine', 0.24, { to: 44 });
    this.tone(56, 0.14, 'sine', 0.18, { to: 40, delay: 0.17 });
  }

  /** Sumbisori: the haenyeo's whistling breath as she breaks the surface. */
  sumbisori(): void {
    this.noise(0.5, 0.1, 'bandpass', 2300, { to: 3100, q: 9, attack: 0.08 });
    this.tone(2100, 0.55, 'sine', 0.05, { to: 2700, attack: 0.1 });
  }

  /** Rod whipping forward, power 0-1. */
  whoosh(power = 0.5): void { this.noise(0.22 + power * 0.18, 0.12 + power * 0.1, 'bandpass', 700, { to: 2600 + power * 1600, q: 1.2 }); }

  /** A palm on a volleyball, or the ball on sand. */
  thump(power = 0.5): void {
    this.tone(190, 0.07 + power * 0.04, 'sine', 0.1 + power * 0.1, { to: 80 });
    this.noise(0.05, 0.05 + power * 0.08, 'bandpass', 900, { q: 1 });
  }

  /** Pier crowd cheering, size 0-1. */
  cheer(size = 0.5): void {
    this.noise(0.9 + size * 0.7, 0.06 + size * 0.08, 'bandpass', 1100, { to: 1500, q: 0.7, attack: 0.18 });
    for (let i = 0; i < 3 + size * 6; i++) this.tone(480 + Math.random() * 420, 0.25, 'triangle', 0.018, { to: 700 + Math.random() * 500, delay: Math.random() * 0.5, attack: 0.05 });
  }

  click(): void { this.tone(880, 0.03, 'square', 0.04, { to: 1200 }); }

  // ---------- harbor cats (v0.4) ----------
  // Both cat sounds go through sfxBus (so the Sound Off toggle silences them) and are skipped
  // entirely while SFX are muted, so a muted shop builds no audio nodes at all.

  /** A warm purr for petting: a low rumble amplitude-modulated at ~25 Hz, in two breaths. */
  purr(kind: CatVoice = 'tom'): void {
    if (this.sfxMuted) return;
    const ctx = this.ready(); if (!ctx) return;
    const tom = kind === 'tom';
    const t = ctx.currentTime;
    const dur = tom ? 1.45 : 1.2;
    const end = t + dur + 0.1;

    // Voiced rumble: a low sawtooth softened by a lowpass.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(tom ? 46 : 60, t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = tom ? 300 : 420; lp.Q.value = 0.7;
    // Breathy layer: noise through a low bandpass.
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = tom ? 190 : 260; bp.Q.value = 0.9;
    const breath = ctx.createGain();
    breath.gain.value = 0.7;
    // The purr flutter: an LFO swings the amplitude between ~0 and 1.
    const am = ctx.createGain();
    am.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'triangle';
    const rate = tom ? 23 : 27;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 0.5;
    lfo.connect(lfoAmt).connect(am.gain);
    // Two breaths: a quieter, slightly faster inhale, then a fuller exhale.
    const out = ctx.createGain();
    const split = t + dur * 0.42;
    const vol = tom ? 0.24 : 0.2;
    lfo.frequency.setValueAtTime(rate + 3, t);
    lfo.frequency.setValueAtTime(rate, split);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(vol * 0.65, t + 0.12);
    out.gain.linearRampToValueAtTime(vol * 0.55, split - 0.08);
    out.gain.linearRampToValueAtTime(vol * 0.15, split);
    out.gain.linearRampToValueAtTime(vol, split + 0.12);
    out.gain.linearRampToValueAtTime(vol * 0.8, t + dur - 0.2);
    out.gain.linearRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp).connect(am);
    src.connect(bp).connect(breath).connect(am);
    am.connect(out).connect(this.sfxBus);
    osc.start(t); lfo.start(t); src.start(t, Math.random() * 0.5);
    osc.stop(end); lfo.stop(end); src.stop(end);
  }

  /** Small teeth on something crisp. */
  crunch(): void { [0, 0.16, 0.3].forEach((delay, i) => this.noise(0.05, 0.13 - i * 0.03, 'bandpass', 2300 - i * 400, { q: 2, delay })); }

  /** A soft pixel meow: "mi-aa-ow" pitch and formant glide. The tom is warmer and lower, the queen sleek and higher. */
  meow(kind: CatVoice = 'tom', volume = 1): void {
    if (this.sfxMuted) return;
    const ctx = this.ready(); if (!ctx) return;
    const tom = kind === 'tom';
    const p = tom
      ? { f0: 330, peak: 470, end: 255, dur: 0.62, fA: 750, fB: 1350, fC: 560, vol: 0.075 }
      : { f0: 560, peak: 840, end: 500, dur: 0.48, fA: 1200, fB: 2100, fC: 950, vol: 0.06 };
    const t = ctx.currentTime;
    const end = t + p.dur + 0.06;

    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    const sq = ctx.createOscillator(); // a quiet square an octave up: the chiptune "pixel" edge
    sq.type = 'square';
    for (const [osc, mul] of [[o, 1], [sq, 2]] as const) {
      osc.frequency.setValueAtTime(p.f0 * mul, t);
      osc.frequency.exponentialRampToValueAtTime(p.peak * mul, t + p.dur * 0.32);
      osc.frequency.exponentialRampToValueAtTime(p.end * mul, t + p.dur);
    }
    const vib = ctx.createOscillator();
    vib.frequency.value = tom ? 5.5 : 7;
    const vibAmt = ctx.createGain();
    vibAmt.gain.value = tom ? 7 : 10;
    vib.connect(vibAmt).connect(o.frequency);

    // Mouth: a bandpass formant that opens ("aa") then closes ("ow"), plus a little soft body.
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.4;
    bp.frequency.setValueAtTime(p.fA, t);
    bp.frequency.exponentialRampToValueAtTime(p.fB, t + p.dur * 0.35);
    bp.frequency.exponentialRampToValueAtTime(p.fC, t + p.dur);
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass'; body.frequency.value = tom ? 900 : 1400;
    const bodyAmt = ctx.createGain();
    bodyAmt.gain.value = 0.28;
    const sqAmt = ctx.createGain();
    sqAmt.gain.value = 0.12;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass'; soft.frequency.value = 3200;

    const g = ctx.createGain();
    const v = p.vol * Math.max(0, volume);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.06);
    g.gain.linearRampToValueAtTime(v * 0.85, t + p.dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);

    o.connect(bp).connect(g);
    o.connect(body).connect(bodyAmt).connect(g);
    sq.connect(sqAmt).connect(bp);
    g.connect(soft).connect(this.sfxBus);
    o.start(t); sq.start(t); vib.start(t);
    o.stop(end); sq.stop(end); vib.stop(end);
  }

  // ---------- ambience (the "music" bus) ----------
  /** What was asked for last, for a scene that borrows the sound and gives it back. */
  get ambientNow(): Ambient { return this.wantAmbient; }
  setAmbient(kind: Ambient): void {
    this.wantAmbient = kind;
    if (kind === this.ambientKind) return;
    this.stopAmbient();
    if (kind && this.ready()) this.startAmbient(kind);
  }

  private stopAmbient() {
    const a = this.ambient;
    if (!a || !this.ctx) { this.ambient = null; this.ambientKind = null; return; }
    a.timers.forEach((id) => clearInterval(id));
    a.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    setTimeout(() => { a.sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } }); a.gain.disconnect(); }, 2000);
    this.ambient = null;
    this.ambientKind = null;
  }

  private startAmbient(kind: NonNullable<Ambient>) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    gain.connect(this.musicBus);
    const loop: Loop = { nodes: [], sources: [], gain, timers: [] };

    // Waves: looped noise through a lowpass whose cutoff and level swell slowly.
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = kind === 'night' ? 420 : 650;
    const swell = ctx.createGain();
    swell.gain.value = kind === 'night' ? 0.035 : 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = kind === 'day' ? 0.13 : 0.09;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = kind === 'night' ? 0.025 : 0.035;
    lfo.connect(lfoAmt).connect(swell.gain);
    const lfoF = ctx.createGain();
    lfoF.gain.value = 250;
    lfo.connect(lfoF).connect(lp.frequency);
    src.connect(lp).connect(swell).connect(gain);
    src.start(); lfo.start();
    loop.sources.push(src, lfo);

    if (kind === 'day') {
      // Distant gulls now and then.
      loop.timers.push(window.setInterval(() => {
        if (Math.random() < 0.25) this.gull(gain);
      }, 3000));
    } else if (kind === 'night') {
      // Campfire crackle and crickets.
      loop.timers.push(window.setInterval(() => {
        if (Math.random() < 0.5) this.noise(0.02, 0.04, 'bandpass', 900 + Math.random() * 1600, { q: 3, bus: gain });
      }, 160));
      loop.timers.push(window.setInterval(() => {
        if (Math.random() < 0.6) this.cricket(gain);
      }, 1400));
    }
    this.ambient = loop;
    this.ambientKind = kind;
  }

  private gull(bus: GainNode) {
    const ctx = this.ready(); if (!ctx) return;
    const t0 = ctx.currentTime;
    for (let k = 0; k < 2; k++) {
      const t = t0 + k * 0.28;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1400, t);
      o.frequency.exponentialRampToValueAtTime(900, t + 0.22);
      const g = ctx.createGain();
      this.env(g, t, 0.015, 0.03, 0.2);
      o.connect(g).connect(bus);
      o.start(t); o.stop(t + 0.3);
    }
  }

  private cricket(bus: GainNode) {
    const ctx = this.ready(); if (!ctx) return;
    const t0 = ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const t = t0 + k * 0.07;
      const o = ctx.createOscillator();
      o.frequency.value = 4400;
      const g = ctx.createGain();
      this.env(g, t, 0.008, 0.005, 0.04);
      o.connect(g).connect(bus);
      o.start(t); o.stop(t + 0.06);
    }
  }

  /** Silence the continuous SFX (used on pause and scene changes). */
  stopLoops(): void {
    this.setTension(0);
    this.setSizzle(0, false);
  }
}

export const audio = new AudioManager();
