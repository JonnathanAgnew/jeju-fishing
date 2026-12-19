// Game audio. Recorded cues (static .mp3 files in public/assets/audio/, made once with
// ElevenLabs and shipped with the game) are preloaded by BootScene and played through Web Audio.
// Every cue keeps its procedural synth version as an automatic fallback: if a file is missing or
// fails to decode, that one cue is synthesized instead. Nothing is fetched from ElevenLabs at runtime.
// SFX and ambience run on separate buses so each can be muted and leveled from the pause menu.

const PREFS_KEY = 'jeju-fishing-audio-v1';

/** Recorded cues, served from public/. Keys double as Phaser loader keys. */
export const SAMPLE_FILES = {
  'cast-splash': 'assets/audio/cast-splash.mp3',
  'fish-bite': 'assets/audio/fish-bite.mp3',
  'reel-click': 'assets/audio/reel-click.mp3',
  'line-snap': 'assets/audio/line-snap.mp3',
  'catch-land': 'assets/audio/catch-land.mp3',
  'grill-lid-open': 'assets/audio/grill-lid-open.mp3',
  'grill-lid-close': 'assets/audio/grill-lid-close.mp3',
  'grill-sizzle': 'assets/audio/grill-sizzle.mp3',
  'serve-perfect': 'assets/audio/serve-perfect.mp3',
  'ambience-day': 'assets/audio/ambience-day.mp3',
  'ambience-night': 'assets/audio/ambience-night.mp3',
} as const;
export type SampleKey = keyof typeof SAMPLE_FILES;

/** A decoded sample plus loop points that skip the near-silent MP3 padding at either end. */
interface Sample { buf: AudioBuffer; loopStart: number; loopEnd: number; }

/** Volume steps offered by the pause menu. */
export const VOLUME_STEP = 0.1;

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
  sfxVolume = 1;
  musicVolume = 0.8;
  private samples = new Map<SampleKey, Sample>();
  private reel: { src: AudioBufferSourceNode; gain: GainNode; lastCall: number; watch: number } | null = null;

  private wantAmbient: Ambient = null;
  private ambient: Loop | null = null;
  private ambientKind: Ambient = null;
  private tension: { gain: GainNode; osc: OscillatorNode; lfo: OscillatorNode; filter: BiquadFilterNode } | null = null;
  private sizzle: { gain: GainNode; lp: BiquadFilterNode; src: AudioBufferSourceNode; crackle: number; sampled: boolean } | null = null;
  private lastRatchet = 0;

  constructor() {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as { sfx?: boolean; music?: boolean; sfxVol?: number; musicVol?: number };
      this.sfxMuted = !!p.sfx;
      this.musicMuted = !!p.music;
      if (typeof p.sfxVol === 'number' && Number.isFinite(p.sfxVol)) this.sfxVolume = clamp01(p.sfxVol);
      if (typeof p.musicVol === 'number' && Number.isFinite(p.musicVol)) this.musicVolume = clamp01(p.musicVol);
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
    this.sfxBus.gain.value = this.sfxLevel();
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicLevel();
    this.musicBus.connect(this.master);
    // 2 s of white noise, reused by every noisy sound.
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // The context may only reach 'running' a moment after the unlocking gesture: start the
    // wanted ambience as soon as it does (and again if the browser suspends and resumes it).
    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'running' && this.wantAmbient && !this.ambient) this.startAmbient(this.wantAmbient);
    });
    if (this.wantAmbient) this.startAmbient(this.wantAmbient);
    return ctx;
  }

  private ready(): AudioContext | null {
    return this.ctx && this.ctx.state === 'running' ? this.ctx : null;
  }

  private savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        sfx: this.sfxMuted, music: this.musicMuted, sfxVol: this.sfxVolume, musicVol: this.musicVolume,
      }));
    } catch { /* ignore */ }
  }

  private sfxLevel(): number { return this.sfxMuted ? 0 : this.sfxVolume; }
  private musicLevel(): number { return this.musicMuted ? 0 : this.musicVolume; }
  private applyLevels(): void {
    if (!this.ctx) return;
    this.sfxBus.gain.setTargetAtTime(this.sfxLevel(), this.ctx.currentTime, 0.02);
    this.musicBus.gain.setTargetAtTime(this.musicLevel(), this.ctx.currentTime, 0.05);
  }

  setSfxMuted(v: boolean): void { this.sfxMuted = v; this.applyLevels(); this.savePrefs(); }
  setMusicMuted(v: boolean): void { this.musicMuted = v; this.applyLevels(); this.savePrefs(); }
  setSfxVolume(v: number): void { this.sfxVolume = clamp01(Math.round(v * 10) / 10); this.applyLevels(); this.savePrefs(); }
  setMusicVolume(v: number): void { this.musicVolume = clamp01(Math.round(v * 10) / 10); this.applyLevels(); this.savePrefs(); }

  // ---------- recorded samples ----------
  /**
   * Hand over a preloaded file's bytes. Decoding uses an OfflineAudioContext so it can happen at
   * boot, before the first click unlocks the real context (an AudioBuffer plays in any context).
   * A file that fails to decode (or a dev server answering with HTML) just leaves the synth in charge.
   */
  registerSample(key: SampleKey, data: ArrayBuffer): Promise<boolean> {
    const Offline = window.OfflineAudioContext
      ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!Offline || !data || data.byteLength < 64) return Promise.resolve(false);
    let decoder: OfflineAudioContext;
    try { decoder = new Offline(2, 1, 44100); } catch { return Promise.resolve(false); }
    return new Promise<AudioBuffer>((resolve, reject) => {
      // Copy: decoding detaches the buffer, and Phaser's cache keeps the original.
      const p = decoder.decodeAudioData(data.slice(0), resolve, reject);
      if (p) p.catch(reject);
    }).then((buf) => {
      this.samples.set(key, { buf, ...loopPoints(buf) });
      // If the synth ambience for this scene is already playing, swap in the recording.
      const kind = key === 'ambience-day' ? 'day' : key === 'ambience-night' ? 'night' : null;
      if (kind && this.ambientKind === kind) { this.stopAmbient(); this.startAmbient(kind); }
      return true;
    }).catch(() => {
      console.warn(`[audio] ${key} could not be decoded; using the synth version.`);
      return false;
    });
  }

  hasSample(key: SampleKey): boolean { return this.samples.has(key); }

  /**
   * One-shot sample on the SFX bus. Returns false when the file isn't available, so the caller
   * plays its synth version. Returns true (silently) while audio is still locked.
   */
  private play(key: SampleKey, vol = 1, rate = 1): boolean {
    const sm = this.samples.get(key);
    if (!sm) return false;
    const ctx = this.ready();
    if (!ctx) return true;
    const src = ctx.createBufferSource();
    src.buffer = sm.buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.sfxBus);
    src.onended = () => g.disconnect();
    src.start();
    return true;
  }

  /** A looping sample source (not started), using the trimmed loop points. */
  private loopSource(ctx: AudioContext, sm: Sample): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = sm.buf;
    src.loop = true;
    src.loopStart = sm.loopStart;
    src.loopEnd = sm.loopEnd;
    return src;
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
    if (this.play('cast-splash', 0.85)) return;
    this.noise(0.25, 0.18, 'bandpass', 2400, { to: 500, q: 2 });
    this.tone(320, 0.18, 'sine', 0.25, { to: 70, delay: 0.16 });
    this.noise(0.3, 0.2, 'lowpass', 1800, { to: 300, delay: 0.16 });
  }

  /** Reel clicks; call every frame while reeling, it rate-limits itself (faster = higher pitch). */
  ratchet(speed01: number): void {
    const ctx = this.ready(); if (!ctx) return;
    const sm = this.samples.get('reel-click');
    if (sm) { this.reelLoop(ctx, sm, speed01); return; }
    const gap = 0.09 - speed01 * 0.05;
    if (ctx.currentTime - this.lastRatchet < gap) return;
    this.lastRatchet = ctx.currentTime;
    this.noise(0.018, 0.07, 'highpass', 3500);
    this.tone(1500 + speed01 * 700, 0.012, 'square', 0.025);
  }

  /**
   * Recorded ratchet: a loop that keeps running while ratchet() is called every frame and fades out
   * shortly after the calls stop. Faster reeling plays it faster (and a touch brighter).
   */
  private reelLoop(ctx: AudioContext, sm: Sample, speed01: number) {
    const now = performance.now();
    if (!this.reel) {
      const src = this.loopSource(ctx, sm);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.sfxBus);
      src.start(0, sm.loopStart);
      const watch = window.setInterval(() => {
        if (this.reel && performance.now() - this.reel.lastCall > 140) this.stopReel();
      }, 60);
      this.reel = { src, gain, lastCall: now, watch };
    }
    this.reel.lastCall = now;
    const t = ctx.currentTime;
    this.reel.src.playbackRate.setTargetAtTime(0.85 + speed01 * 0.45, t, 0.05);
    this.reel.gain.gain.setTargetAtTime(0.35 + speed01 * 0.2, t, 0.03);
  }

  private stopReel() {
    const r = this.reel;
    if (!r) return;
    this.reel = null;
    clearInterval(r.watch);
    if (this.ctx) r.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    setTimeout(() => { try { r.src.stop(); } catch { /* stopped */ } r.gain.disconnect(); }, 200);
  }

  bite(): void {
    if (this.play('fish-bite', 0.9)) return;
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
    this.stopReel();
    if (this.play('line-snap', 0.9)) return;
    this.noise(0.12, 0.4, 'highpass', 2500);
    this.tone(1300, 0.35, 'square', 0.12, { to: 90 });
    this.tone(2600, 0.08, 'triangle', 0.1, { to: 600 });
  }

  land(): void {
    this.setTension(0);
    this.stopReel();
    if (this.play('catch-land', 0.75)) return;
    this.noise(0.45, 0.35, 'lowpass', 3000, { to: 350 });
    [0, 0.07, 0.15, 0.22].forEach((d, i) => this.tone(500 + i * 180, 0.07, 'sine', 0.12, { to: 900 + i * 200, delay: 0.1 + d }));
  }

  // ---------- grill ----------
  lid(open: boolean): void {
    if (this.play(open ? 'grill-lid-open' : 'grill-lid-close', 0.8)) return;
    const base = open ? 1 : 0.85;
    [330, 523, 817, 1290].forEach((f, i) => this.tone(f * base, 0.25 - i * 0.04, i % 2 ? 'square' : 'triangle', 0.09 - i * 0.015));
    this.noise(0.08, 0.25, 'bandpass', 1800, { q: 3 });
    if (open) this.noise(0.4, 0.06, 'highpass', 4000, { delay: 0.05 }); // a puff of hiss escaping
  }

  /**
   * Grill sizzle loop: level 0-1 follows grill temperature and how many fish are on; muffled under
   * the lid. Uses grill-sizzle.mp3 when it loaded (gain and brightness rise with heat), otherwise
   * synthesized hiss with random fat pops.
   */
  setSizzle(level: number, muffled: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    if (level <= 0.001) {
      if (this.sizzle) {
        const sz = this.sizzle;
        sz.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        clearInterval(sz.crackle);
        setTimeout(() => { try { sz.src.stop(); } catch { /* stopped */ } sz.gain.disconnect(); }, 300);
        this.sizzle = null;
      }
      return;
    }
    const sample = this.samples.get('grill-sizzle');
    if (!this.sizzle) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 9000;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      lp.connect(gain).connect(this.sfxBus);
      let src: AudioBufferSourceNode;
      let crackle = 0;
      if (sample) {
        src = this.loopSource(ctx, sample);
        src.connect(lp);
        // Start at a random point so every night's sizzle doesn't begin identically.
        src.start(0, sample.loopStart + Math.random() * (sample.loopEnd - sample.loopStart));
      } else {
        src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        src.loop = true;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 2800;
        src.connect(hp).connect(lp);
        src.start();
        // Random fat pops on top of the hiss.
        crackle = window.setInterval(() => {
          if (this.sizzle && Math.random() < this.sizzleLevel) this.noise(0.03, 0.05 + this.sizzleLevel * 0.08, 'bandpass', 2000 + Math.random() * 3000, { q: 4 });
        }, 70);
      }
      this.sizzle = { gain, lp, src, crackle, sampled: !!sample };
    }
    this.sizzleLevel = Math.min(1, level);
    const t = ctx.currentTime;
    const l = this.sizzleLevel;
    if (this.sizzle.sampled) {
      // Hotter grill: louder, slightly faster and brighter sizzle.
      this.sizzle.gain.gain.setTargetAtTime(0.08 + l * l * 0.8, t, 0.15);
      this.sizzle.src.playbackRate.setTargetAtTime(0.92 + l * 0.16, t, 0.2);
      this.sizzle.lp.frequency.setTargetAtTime(muffled ? 1400 : 4000 + l * 12000, t, 0.08);
    } else {
      this.sizzle.gain.gain.setTargetAtTime(0.015 + l * 0.075, t, 0.15);
      this.sizzle.lp.frequency.setTargetAtTime(muffled ? 1600 : 9000, t, 0.08);
    }
  }
  private sizzleLevel = 0;

  coin(): void {
    this.tone(988, 0.08, 'square', 0.08);
    this.tone(1319, 0.28, 'square', 0.08, { delay: 0.07 });
  }

  /** Perfect plate (and big milestone popups): plate clink + register chime. */
  perfect(): void {
    if (this.play('serve-perfect', 0.85)) return;
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'square', 0.07, { delay: i * 0.07 }));
    this.tone(1568, 0.4, 'triangle', 0.06, { delay: 0.3 });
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
    this.ambient = loop;
    this.ambientKind = kind;

    const sample = this.samples.get(kind === 'day' ? 'ambience-day' : 'ambience-night');
    if (sample) {
      const src = this.loopSource(ctx, sample);
      src.connect(gain);
      src.start(0, sample.loopStart + Math.random() * (sample.loopEnd - sample.loopStart));
      loop.sources.push(src);
      return;
    }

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
    this.stopReel();
    this.setTension(0);
    this.setSizzle(0, false);
  }
}

function clamp01(v: number): number { return Math.max(0, Math.min(1, v)); }

/** Loop points inside the near-silent padding MP3 encoders add at the start and end. */
function loopPoints(buf: AudioBuffer): { loopStart: number; loopEnd: number } {
  const d = buf.getChannelData(0);
  const limit = Math.min(d.length >> 2, Math.floor(buf.sampleRate * 0.08));
  const quiet = 0.0015;
  let a = 0;
  while (a < limit && Math.abs(d[a]) < quiet) a++;
  let b = d.length - 1;
  while (d.length - 1 - b < limit && Math.abs(d[b]) < quiet) b--;
  return { loopStart: a / buf.sampleRate, loopEnd: (b + 1) / buf.sampleRate };
}

export const audio = new AudioManager();
