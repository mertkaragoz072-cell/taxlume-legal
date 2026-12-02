/**
 * All sound is synthesised with the Web Audio API: zero asset downloads, instant
 * start and a tiny bundle. Engine, effects and a festive sleigh-bell tune.
 */
type Ctx = AudioContext;

const MELODY: [number, number][] = [
  // "Jingle Bells" (public domain), E4 = 64. [midi, beats]
  [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
  [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2],
  [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
  [67, 1], [67, 1], [65, 1], [62, 1], [60, 4],
];

const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export class AudioFx {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode[] = [];
  private engineFilter: BiquadFilterNode | null = null;
  private lfo: OscillatorNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private paused = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicNext = 0;
  private musicOn = false;
  private coinStreak = 0;
  private lastCoin = 0;

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  /** Must be called from a user gesture (browsers keep audio locked until then). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 0.8;
      this.sfxBus.connect(this.master);
      this.musicBus = c.createGain();
      this.musicBus.gain.value = 0.16;
      this.musicBus.connect(this.master);
      // 1 s of white noise reused by every whoosh / thud
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.buildEngine();
    }
    // iOS can also leave the context 'interrupted' (phone call, Siri): resume anything that is not running.
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  /** Silences everything while the game is paused (the music fades, the engine is cut). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx || !this.musicBus) return;
    this.musicBus.gain.setTargetAtTime(paused ? 0 : 0.16, this.ctx.currentTime, 0.05);
    if (paused) this.setEngine(0, false);
  }

  /** App went to the background: stop the clock so nothing plays or piles up. */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  wake(): void {
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
  }

  private buildEngine(): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = c.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;
    this.engineFilter.Q.value = 2;
    const tremolo = c.createGain();
    tremolo.gain.value = 0.7;
    this.lfo = c.createOscillator();
    this.lfo.frequency.value = 20;
    const lfoDepth = c.createGain();
    lfoDepth.gain.value = 0.3;
    this.lfo.connect(lfoDepth).connect(tremolo.gain);
    for (const [type, mult] of [['sawtooth', 1], ['square', 0.5]] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = 60 * mult;
      const g = c.createGain();
      g.gain.value = type === 'sawtooth' ? 0.22 : 0.16;
      o.connect(g).connect(this.engineFilter);
      o.start();
      this.engineOsc.push(o);
    }
    this.engineFilter.connect(tremolo).connect(this.engineGain).connect(this.sfxBus);
    this.lfo.start();
  }

  /** Engine note follows speed (0..40 m/s). `on=false` fades it out. */
  setEngine(speed: number, on: boolean): void {
    const c = this.ctx;
    if (!c || !this.engineGain || !this.engineFilter || !this.lfo) return;
    const t = c.currentTime;
    const active = on && !this.paused;
    this.engineGain.gain.setTargetAtTime(active ? 0.1 + Math.min(0.1, speed * 0.003) : 0, t, 0.1);
    const f = 48 + speed * 2.6;
    this.engineOsc[0].frequency.setTargetAtTime(f, t, 0.08);
    this.engineOsc[1].frequency.setTargetAtTime(f * 0.5, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(260 + speed * 22, t, 0.1);
    this.lfo.frequency.setTargetAtTime(14 + speed * 0.9, t, 0.1);
  }

  // --- helpers ---------------------------------------------------------------

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, gain: number, kind: BiquadFilterType, f0: number, f1: number, when = 0): void {
    const c = this.ctx;
    if (!c || !this.sfxBus || !this.noiseBuf) return;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = kind;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // --- effects -----------------------------------------------------------------

  coin(): void {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    this.coinStreak = now - this.lastCoin < 0.9 ? Math.min(this.coinStreak + 1, 9) : 0;
    this.lastCoin = now;
    const base = 1046 * Math.pow(2, (this.coinStreak * 2) / 12);
    this.tone(base, 0.09, 'triangle', 0.22);
    this.tone(base * 1.5, 0.2, 'sine', 0.2, 0.06);
  }
  jump(): void {
    this.tone(260, 0.2, 'sine', 0.2, 0, 640);
    this.noise(0.16, 0.12, 'bandpass', 900, 2200);
  }
  land(hard: boolean): void {
    this.noise(hard ? 0.18 : 0.1, hard ? 0.35 : 0.18, 'lowpass', 900, 120);
    if (hard) this.tone(90, 0.16, 'sine', 0.3, 0, 45);
  }
  lane(): void {
    this.noise(0.13, 0.1, 'bandpass', 1800, 500);
  }
  duck(): void {
    this.tone(520, 0.14, 'sine', 0.14, 0, 240);
    this.noise(0.12, 0.08, 'bandpass', 1400, 400);
  }
  bump(): void {
    this.tone(150, 0.08, 'square', 0.12, 0, 90);
  }
  launch(): void {
    this.tone(300, 0.5, 'sawtooth', 0.12, 0, 1100);
    this.noise(0.5, 0.14, 'bandpass', 600, 3000);
    this.tone(1320, 0.3, 'sine', 0.12, 0.15);
  }
  crash(): void {
    this.noise(0.7, 0.55, 'lowpass', 2400, 90);
    this.tone(120, 0.45, 'sine', 0.5, 0, 38);
    this.tone(60, 0.5, 'square', 0.15, 0.02, 30);
  }
  /** Power-up collected: a bright upward sweep and sparkle. */
  power(): void {
    this.tone(520, 0.3, 'triangle', 0.18, 0, 1560);
    [1568, 1976, 2349].forEach((f, i) => this.tone(f, 0.18, 'sine', 0.12, 0.12 + i * 0.07));
  }
  powerEnd(): void {
    this.tone(660, 0.22, 'triangle', 0.1, 0, 330);
  }
  shieldBreak(): void {
    this.noise(0.35, 0.3, 'highpass', 3000, 800);
    this.tone(1200, 0.3, 'sine', 0.18, 0, 300);
  }
  /** Something big knocked away: a crunch and a thump. */
  smash(): void {
    this.noise(0.28, 0.4, 'lowpass', 2600, 160);
    this.tone(140, 0.2, 'square', 0.18, 0, 60);
  }
  nearMiss(): void {
    this.noise(0.2, 0.16, 'bandpass', 2400, 600);
    this.tone(880, 0.12, 'triangle', 0.12, 0.04, 1320);
  }
  trick(): void {
    this.noise(0.18, 0.12, 'bandpass', 1200, 3200);
    this.tone(700, 0.18, 'triangle', 0.12, 0, 1100);
  }
  trickLand(count: number): void {
    for (let i = 0; i < Math.min(4, count + 1); i++) this.tone(880 * Math.pow(1.26, i), 0.16, 'triangle', 0.16, i * 0.07);
  }
  comboUp(mult: number): void {
    const f = 660 * Math.pow(1.122, mult * 2);
    this.tone(f, 0.12, 'square', 0.1);
    this.tone(f * 1.5, 0.2, 'triangle', 0.12, 0.08);
  }
  buy(): void {
    this.tone(988, 0.1, 'triangle', 0.2);
    this.tone(1319, 0.28, 'triangle', 0.2, 0.09);
  }
  /** A mission is done: four bright rising notes. */
  mission(): void {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.2, i * 0.09));
  }
  /** Shop bell: a bright double ding. */
  pickup(): void {
    this.tone(1568, 0.22, 'triangle', 0.22);
    this.tone(2093, 0.4, 'sine', 0.2, 0.09);
    this.tone(784, 0.3, 'triangle', 0.12, 0.02);
  }
  /** Order delivered: rising arpeggio and a shower of coins. */
  deliver(): void {
    [659, 784, 988, 1319, 1568].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.2, i * 0.08));
    for (let i = 0; i < 6; i++) this.tone(1760 + (i % 3) * 330, 0.1, 'sine', 0.1, 0.45 + i * 0.06);
  }
  click(): void {
    this.tone(660, 0.07, 'triangle', 0.16);
  }
  record(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.18, i * 0.1));
  }

  // --- music -------------------------------------------------------------------

  startMusic(): void {
    const c = this.ctx;
    if (!c || this.musicOn) return;
    this.musicOn = true;
    this.musicStep = 0;
    this.musicNext = c.currentTime + 0.1;
    const pump = (): void => {
      if (!this.ctx || !this.musicOn) return;
      while (this.musicNext < this.ctx.currentTime + 0.4) this.scheduleNote();
    };
    pump();
    this.musicTimer = window.setInterval(pump, 120);
  }

  stopMusic(): void {
    this.musicOn = false;
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private scheduleNote(): void {
    const c = this.ctx;
    if (!c || !this.musicBus) return;
    const beat = 0.34;
    const [midi, beats] = MELODY[this.musicStep % MELODY.length];
    const t = this.musicNext;
    const f = midiToHz(midi + 12);
    for (const [mult, vol] of [[1, 0.5], [2, 0.18], [3.01, 0.08]] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mult;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.9, beats * beat * 1.6));
      o.connect(g).connect(this.musicBus);
      o.start(t);
      o.stop(t + 1);
    }
    // sleigh-bell shaker on every beat
    if (this.noiseBuf) {
      for (let b = 0; b < Math.max(1, Math.round(beats)); b++) {
        const s = c.createBufferSource();
        s.buffer = this.noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const g = c.createGain();
        const tb = t + b * beat;
        g.gain.setValueAtTime(0.0001, tb);
        g.gain.exponentialRampToValueAtTime(0.22, tb + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, tb + 0.06);
        s.connect(hp).connect(g).connect(this.musicBus);
        s.start(tb);
        s.stop(tb + 0.08);
      }
    }
    this.musicNext += beats * beat;
    this.musicStep++;
  }
}
