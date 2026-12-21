// Procedural retro Web Audio: every sound is synthesized at runtime, no audio files needed.
// SFX and ambience run on separate buses so each can be muted from the pause menu.

const PREFS_KEY = 'jeju-fishing-audio-v1';

type Ambient = 'day' | 'night' | null;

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

  constructor() {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as { sfx?: boolean; music?: boolean };
      this.sfxMuted = !!p.sfx;
      this.musicMuted = !!p.music;
    } catch { /* defaults */ }
  }

  /** Browsers only allow audio after a gesture: start the context on the first click or key. */
  init(): void {
    const unlock = () => {
      this.ensure();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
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
    this.sfxBus.gain.value = this.sfxMuted ? 0 : 1;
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
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ sfx: this.sfxMuted, music: this.musicMuted })); } catch { /* ignore */ }
  }

  setSfxMuted(v: boolean): void {
    this.sfxMuted = v;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(v ? 0 : 1, this.ctx.currentTime, 0.02);
    this.savePrefs();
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

  /** Tug Bubble pop: Good = splash, Great = brighter splash + ripple tone, Perfect = crisp chime. */
  tugPop(grade: 'good' | 'great' | 'perfect'): void {
    this.noise(0.18, 0.16, 'bandpass', 2600, { to: 700, q: 1.5 });
    if (grade === 'good') { this.tone(740, 0.1, 'sine', 0.08, { to: 520 }); return; }
    if (grade === 'great') { this.tone(880, 0.14, 'triangle', 0.08); this.tone(1175, 0.2, 'triangle', 0.07, { delay: 0.06 }); return; }
    [1319, 1760, 2637].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.07, { delay: i * 0.045 }));
  }

  click(): void { this.tone(880, 0.03, 'square', 0.04, { to: 1200 }); }

  // ---------- ambience (the "music" bus) ----------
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

  private startAmbient(kind: 'day' | 'night') {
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
    lp.type = 'lowpass'; lp.frequency.value = kind === 'day' ? 650 : 420;
    const swell = ctx.createGain();
    swell.gain.value = kind === 'day' ? 0.05 : 0.035;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = kind === 'day' ? 0.13 : 0.09;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = kind === 'day' ? 0.035 : 0.025;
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
    } else {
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
