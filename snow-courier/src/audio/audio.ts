/**
 * All sound is synthesised with the Web Audio API: zero asset downloads, instant
 * start and a tiny bundle. Engine, effects and a festive sleigh-bell tune, plus the places themselves: snow
 * crunching under the tyres, wind that gusts in a blizzard, the city's hum, the harbour's water and fog horn,
 * singing lake ice, and a tunnel that makes everything echo.
 */
type Ctx = AudioContext;

export type Place = 'village' | 'downtown' | 'lake' | 'harbor';

/** Public-domain carols as [midi note, beats]. Village: Jingle Bells · downtown: We Wish You a Merry Christmas · night: Silent Night. */
export type SongId = 'jingle' | 'wish' | 'silent';

const SONGS: Record<SongId, [number, number][]> = {
  jingle: [
    [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
    [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
    [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
    [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2],
    [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
    [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
    [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
    [67, 1], [67, 1], [65, 1], [62, 1], [60, 4],
  ],
  wish: [
    [62, 1], [67, 1], [67, 0.5], [69, 0.5], [67, 0.5], [66, 0.5], [64, 1], [64, 1], [64, 1],
    [69, 1], [69, 0.5], [71, 0.5], [69, 0.5], [67, 0.5], [66, 1], [62, 1], [62, 1],
    [71, 1], [71, 0.5], [72, 0.5], [71, 0.5], [69, 0.5], [67, 1], [64, 1], [62, 0.5], [62, 0.5],
    [64, 1], [69, 1], [66, 1], [67, 2], [62, 1],
  ],
  silent: [
    [67, 1.5], [69, 0.5], [67, 1], [64, 3], [67, 1.5], [69, 0.5], [67, 1], [64, 3],
    [74, 2], [74, 1], [71, 3], [72, 2], [72, 1], [67, 3],
    [69, 2], [69, 1], [72, 1.5], [71, 0.5], [69, 1], [67, 1.5], [69, 0.5], [67, 1], [64, 3],
    [69, 2], [69, 1], [72, 1.5], [71, 0.5], [69, 1], [67, 1.5], [69, 0.5], [67, 1], [64, 3],
    [74, 2], [74, 1], [77, 1.5], [74, 0.5], [71, 1], [72, 3], [76, 3],
    [72, 1], [67, 1], [64, 1], [67, 1.5], [65, 0.5], [62, 1], [60, 6],
  ],
};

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
  /** Settings: music and effects can be switched off on their own (the speaker button mutes everything). */
  private musicLevel = 0.16;
  private sfxLevel = 0.8;
  private recorder: MediaStreamAudioDestinationNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private song: SongId = 'jingle';
  private pendingSong: SongId = 'jingle';
  private speed = 0;
  private intensity = 0;
  private wind: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private musicNext = 0;
  private musicOn = false;
  private coinStreak = 0;
  private lastCoin = 0;
  /** Snow under the tyres: a looped bed of tiny crunches whose rate follows the speed. */
  private crunchSrc: AudioBufferSourceNode | null = null;
  private crunchFilter: BiquadFilterNode | null = null;
  private crunch: GainNode | null = null;
  /** Gusts: two slow oscillators that push the wind's loudness and pitch about in a blizzard. */
  private gustDepth: GainNode | null = null;
  private gustPitch: GainNode | null = null;
  /** The city's hum and the harbour's water. */
  private city: GainNode | null = null;
  private water: GainNode | null = null;
  /** Echo for tunnels: a convolver fed from the effects bus. */
  private reverbSend: GainNode | null = null;
  /** Set while a positioned sound is being built (where the effects helpers send their output). */
  private route: AudioNode | null = null;
  private nextAmbient = 0;
  private meter: AnalyserNode | null = null;

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  setMusicEnabled(on: boolean): void {
    this.musicLevel = on ? 0.16 : 0;
    if (this.musicBus && this.ctx && !this.paused) this.musicBus.gain.setTargetAtTime(this.musicLevel, this.ctx.currentTime, 0.05);
  }

  setSfxEnabled(on: boolean): void {
    this.sfxLevel = on ? 0.8 : 0;
    if (this.sfxBus && this.ctx) this.sfxBus.gain.setTargetAtTime(this.sfxLevel, this.ctx.currentTime, 0.03);
  }

  /** The game's sound as a media stream, to put on a recorded clip (null where the browser cannot). */
  captureStream(): MediaStream | null {
    if (!this.ctx || !this.master) return null;
    try {
      if (!this.recorder) {
        this.recorder = this.ctx.createMediaStreamDestination();
        this.master.connect(this.recorder);
      }
      return this.recorder.stream;
    } catch {
      return null;
    }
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
      this.sfxBus.gain.value = this.sfxLevel;
      this.sfxBus.connect(this.master);
      this.musicBus = c.createGain();
      this.musicBus.gain.value = this.musicLevel;
      this.musicBus.connect(this.master);
      // 1 s of white noise reused by every whoosh / thud
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.buildEngine();
      this.buildWind();
      this.buildCrunch();
      this.buildAmbience();
      this.buildReverb();
    }
    // iOS can also leave the context 'interrupted' (phone call, Siri): resume anything that is not running.
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  /** Silences everything while the game is paused (the music fades, the engine is cut). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx || !this.musicBus) return;
    this.musicBus.gain.setTargetAtTime(paused ? 0 : this.musicLevel, this.ctx.currentTime, 0.05);
    if (paused) this.setEngine(0, false);
  }

  /** App went to the background: stop the clock so nothing plays or piles up. */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  wake(): void {
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
  }

  /** A bed of filtered noise: a whisper of wind that swells in a blizzard and with speed, and gusts when it blows hard. */
  private buildWind(): void {
    const c = this.ctx;
    if (!c || !this.noiseBuf || !this.sfxBus) return;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    this.windFilter = c.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500;
    this.windFilter.Q.value = 0.7;
    this.wind = c.createGain();
    this.wind.gain.value = 0;
    src.connect(this.windFilter).connect(this.wind).connect(this.sfxBus);
    src.start();
    // two slow, unrelated oscillators: one swells the loudness, the other sweeps the pitch (depth 0 on a calm day)
    this.gustDepth = c.createGain();
    this.gustDepth.gain.value = 0;
    this.gustPitch = c.createGain();
    this.gustPitch.gain.value = 0;
    for (const [rate, depth, param] of [
      [0.23, this.gustDepth, this.wind.gain],
      [0.41, this.gustPitch, this.windFilter.frequency],
    ] as const) {
      const lfo = c.createOscillator();
      lfo.frequency.value = rate;
      lfo.connect(depth).connect(param);
      lfo.start();
    }
  }

  /**
   * Snow under the tyres. One short buffer of tiny crunches (each a few milliseconds of noise with a quick decay,
   * at random intervals) is looped; the playback rate follows the speed, so the crunches come faster as you go faster.
   */
  private buildCrunch(): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let i = 0;
    while (i < len) {
      i += Math.floor(c.sampleRate * (0.002 + -Math.log(1 - Math.random()) * 0.007));
      const n = Math.floor(c.sampleRate * (0.003 + Math.random() * 0.009));
      const a = 0.25 + Math.random() * 0.75;
      for (let k = 0; k < n && i + k < len; k++) d[i + k] += (Math.random() * 2 - 1) * a * Math.pow(1 - k / n, 2.2);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = 0.6;
    this.crunchFilter = c.createBiquadFilter();
    this.crunchFilter.type = 'bandpass';
    this.crunchFilter.frequency.value = 2200;
    this.crunchFilter.Q.value = 0.8;
    this.crunch = c.createGain();
    this.crunch.gain.value = 0;
    src.connect(this.crunchFilter).connect(this.crunch).connect(this.sfxBus);
    src.start();
    this.crunchSrc = src;
  }

  /** The hum of a town (traffic, a transformer, something far away) and the slap of water against the quay. */
  private buildAmbience(): void {
    const c = this.ctx;
    if (!c || !this.noiseBuf || !this.sfxBus) return;
    this.city = c.createGain();
    this.city.gain.value = 0;
    this.city.connect(this.sfxBus);
    const traffic = c.createBufferSource();
    traffic.buffer = this.noiseBuf;
    traffic.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    const swell = c.createGain();
    swell.gain.value = 0.7;
    const swellLfo = c.createOscillator();
    swellLfo.frequency.value = 0.13; // cars passing in the next street
    const swellDepth = c.createGain();
    swellDepth.gain.value = 0.3;
    swellLfo.connect(swellDepth).connect(swell.gain);
    traffic.connect(lp).connect(swell).connect(this.city);
    traffic.start();
    swellLfo.start();
    for (const f of [55, 82.7, 110.3]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.value = f < 60 ? 0.35 : 0.14;
      o.connect(g).connect(this.city);
      o.start();
    }
    // water: low-passed noise that rises and falls like small waves
    this.water = c.createGain();
    this.water.gain.value = 0;
    this.water.connect(this.sfxBus);
    const sea = c.createBufferSource();
    sea.buffer = this.noiseBuf;
    sea.loop = true;
    sea.playbackRate.value = 0.7;
    const seaLp = c.createBiquadFilter();
    seaLp.type = 'lowpass';
    seaLp.frequency.value = 650;
    const wave = c.createGain();
    wave.gain.value = 0.6;
    const waveLfo = c.createOscillator();
    waveLfo.frequency.value = 0.31;
    const waveDepth = c.createGain();
    waveDepth.gain.value = 0.4;
    waveLfo.connect(waveDepth).connect(wave.gain);
    sea.connect(seaLp).connect(wave).connect(this.water);
    sea.start();
    waveLfo.start();
  }

  /** A tunnel echoes: a second of decaying noise as an impulse response, mixed in only while inside. */
  private buildReverb(): void {
    const c = this.ctx;
    if (!c || !this.sfxBus || !this.master || typeof c.createConvolver !== 'function') return;
    const len = Math.floor(c.sampleRate * 1.7);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.3) * (i < 900 ? i / 900 : 1);
    }
    const conv = c.createConvolver();
    conv.buffer = ir;
    this.reverbSend = c.createGain();
    this.reverbSend.gain.value = 0;
    this.sfxBus.connect(this.reverbSend).connect(conv).connect(this.master);
  }

  /**
   * Called a few times a second: picks the carol for the place (night / downtown / village), the tempo
   * for the speed, how busy the arrangement is for the combo, and how loud the wind, the town and the tunnel are.
   */
  setScene(s: { night: number; downtown: boolean; storm: number; speed: number; intensity: number; playing: boolean; place?: Place; tunnel?: number }): void {
    this.pendingSong = s.night > 0.55 ? 'silent' : s.downtown ? 'wish' : 'jingle';
    this.speed = s.speed;
    this.intensity = s.intensity;
    const c = this.ctx;
    if (!c || !this.wind || !this.windFilter) return;
    const t = c.currentTime;
    const live = s.playing && !this.paused;
    const place: Place = s.place ?? (s.downtown ? 'downtown' : 'village');
    const level = live ? 0.012 + Math.min(1, s.speed / 40) * 0.04 + s.storm * 0.16 : 0;
    this.wind.gain.setTargetAtTime(level, t, 0.4);
    this.windFilter.frequency.setTargetAtTime(380 + s.storm * 700 + s.speed * 6, t, 0.5);
    this.gustDepth?.gain.setTargetAtTime(live ? s.storm * 0.07 : 0, t, 0.6);
    this.gustPitch?.gain.setTargetAtTime(s.storm * 260, t, 0.6);
    this.city?.gain.setTargetAtTime(live ? (place === 'downtown' ? 0.07 : place === 'harbor' ? 0.025 : 0) : 0, t, 0.8);
    this.water?.gain.setTargetAtTime(live ? (place === 'harbor' ? 0.09 : place === 'lake' ? 0.012 : 0) : 0, t, 0.8);
    this.reverbSend?.gain.setTargetAtTime(live ? (s.tunnel ?? 0) * 0.8 : 0, t, 0.25);
    // now and then something from the place itself: a fog horn out at sea, the lake ice singing
    if (live && t >= this.nextAmbient) {
      if (this.nextAmbient > 0) {
        if (place === 'harbor') this.foghorn();
        else if (place === 'lake') this.iceSing();
      }
      this.nextAmbient = t + (place === 'harbor' ? 22 + Math.random() * 18 : 7 + Math.random() * 8);
    }
  }

  /** Briefly lowers the music so a big sound effect is heard. */
  duckMusic(amount = 0.35, seconds = 0.8): void {
    const c = this.ctx;
    if (!c || !this.musicBus || this.paused) return;
    const t = c.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(this.musicLevel * amount, t, 0.03);
    this.musicBus.gain.setTargetAtTime(this.musicLevel, t + seconds, 0.25);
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
    for (const [type, mult] of [['sawtooth', 1], ['square', 0.5], ['triangle', 2.01]] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = 60 * mult;
      const g = c.createGain();
      g.gain.value = type === 'sawtooth' ? 0.22 : type === 'square' ? 0.16 : 0.06;
      o.connect(g).connect(this.engineFilter);
      o.start();
      this.engineOsc.push(o);
    }
    this.engineFilter.connect(tremolo).connect(this.engineGain).connect(this.sfxBus);
    this.lfo.start();
  }

  /**
   * Engine note follows speed (0..40 m/s). `on=false` fades it out. In the air the wheel spins free, so the engine
   * revs up and thins out; on the ground the tyres crunch the snow (thin and hissing on ice).
   */
  setEngine(speed: number, on: boolean, grounded = true, ice = false): void {
    const c = this.ctx;
    if (!c || !this.engineGain || !this.engineFilter || !this.lfo) return;
    const t = c.currentTime;
    const active = on && !this.paused;
    const rev = grounded ? 1 : 1.16;
    this.engineGain.gain.setTargetAtTime(active ? (0.1 + Math.min(0.1, speed * 0.003)) * (grounded ? 1 : 0.7) : 0, t, 0.1);
    const f = (48 + speed * 2.6) * rev;
    this.engineOsc[0].frequency.setTargetAtTime(f, t, 0.08);
    this.engineOsc[1].frequency.setTargetAtTime(f * 0.5, t, 0.08);
    this.engineOsc[2]?.frequency.setTargetAtTime(f * 2.01, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime((260 + speed * 22) * rev, t, 0.1);
    this.lfo.frequency.setTargetAtTime(14 + speed * 0.9, t, 0.1);
    if (this.crunch && this.crunchSrc && this.crunchFilter) {
      const roll = active && grounded ? Math.min(1, speed / 32) : 0;
      this.crunch.gain.setTargetAtTime(roll * (ice ? 0.05 : 0.13), t, 0.06);
      this.crunchSrc.playbackRate.setTargetAtTime(0.45 + speed / 24, t, 0.1);
      this.crunchFilter.frequency.setTargetAtTime(ice ? 4200 : 2200, t, 0.2);
    }
  }

  // --- helpers ---------------------------------------------------------------

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    const out = this.route ?? this.sfxBus;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, gain: number, kind: BiquadFilterType, f0: number, f1: number, when = 0): void {
    const c = this.ctx;
    if (!c || !this.sfxBus || !this.noiseBuf) return;
    const out = this.route ?? this.sfxBus;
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
    src.connect(flt).connect(g).connect(out);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  /** A voice with a filter and a soft attack and release (horns, barks, ice): `shape` is [type, cutoff Hz, Q]. */
  private voice(freq: number, dur: number, type: OscillatorType, gain: number, shape: [BiquadFilterType, number, number], when = 0, slideTo?: number, attack = 0.015): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    const out = this.route ?? this.sfxBus;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const f = c.createBiquadFilter();
    f.type = shape[0];
    f.frequency.value = shape[1];
    f.Q.value = shape[2];
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, dur * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Builds a sound that comes from one side: `pan` -1 (left) .. 1 (right). */
  private panned(pan: number, build: () => void): void {
    const c = this.ctx;
    if (!c || !this.sfxBus) return;
    let node: AudioNode = this.sfxBus;
    if (typeof c.createStereoPanner === 'function') {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.sfxBus);
      node = p;
    }
    this.route = node;
    try {
      build();
    } finally {
      this.route = null;
    }
  }

  /** Current output level (RMS 0..1) of everything: for tests and diagnostics. */
  level(): number {
    if (!this.ctx || !this.master) return 0;
    if (!this.meter) {
      this.meter = this.ctx.createAnalyser();
      this.meter.fftSize = 2048;
      this.master.connect(this.meter);
    }
    const buf = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    return Math.sqrt(sum / buf.length);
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
    this.duckMusic(0.2, 1.4);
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
  /** The drone's warning: two quick, rising alarm beeps. */
  droneWarn(): void {
    this.tone(880, 0.1, 'square', 0.09);
    this.tone(1175, 0.12, 'square', 0.09, 0.14);
  }
  /** The bomb lands. */
  droneBomb(hit: boolean): void {
    this.noise(0.35, hit ? 0.5 : 0.3, 'lowpass', 900, 120);
    this.tone(hit ? 90 : 140, 0.3, 'sine', hit ? 0.4 : 0.22, 0, 45);
  }
  /** The drone buzzes in, or gives up and flies off with a sad slide. */
  droneIn(): void {
    this.tone(240, 0.5, 'sawtooth', 0.07, 0, 460);
  }
  droneEnd(escaped: boolean): void {
    if (escaped) [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.16, i * 0.08));
    else this.tone(320, 0.5, 'sawtooth', 0.07, 0, 110);
  }
  /** A fragile order is rattled: a glassy clink. */
  jostle(): void {
    this.tone(1760, 0.12, 'triangle', 0.1);
    this.tone(2349, 0.16, 'sine', 0.07, 0.04);
  }
  /** A gift box opens. */
  gift(jackpot: boolean): void {
    const notes = jackpot ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.17, i * 0.09));
    this.duckMusic(0.25, 1.3);
  }
  buy(): void {
    this.tone(988, 0.1, 'triangle', 0.2);
    this.tone(1319, 0.28, 'triangle', 0.2, 0.09);
  }
  /** A mission is done: four bright rising notes. */
  mission(): void {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.2, i * 0.09));
  }
  /** One strike of a small brass bell: a bright fundamental with inharmonic overtones that die away at different speeds. */
  private bell(freq: number, gain: number, when = 0): void {
    [[1, 1, 0.9], [2.76, 0.55, 0.55], [5.4, 0.3, 0.3], [8.93, 0.14, 0.18]].forEach(([m, v, d]) => this.tone(freq * m, d, 'sine', gain * v, when));
  }
  /** The shop door: a "tick" of the latch and the little bell over it ringing twice. */
  pickup(): void {
    this.noise(0.04, 0.16, 'highpass', 2500, 1200);
    this.bell(1760, 0.2, 0.02);
    this.bell(2093, 0.17, 0.13);
    // the parcel lands in the rider's hands
    this.noise(0.1, 0.2, 'lowpass', 500, 120, 0.1);
    this.tone(120, 0.1, 'sine', 0.22, 0.1, 70);
  }
  /** A parcel thrown across the pavement: a quick rush of air, then a soft thud in the snow by the door. */
  throwWhoosh(): void {
    this.noise(0.2, 0.2, 'bandpass', 500, 3200);
    this.tone(220, 0.16, 'sine', 0.08, 0, 520);
    this.noise(0.14, 0.22, 'lowpass', 600, 90, 0.2);
    this.tone(100, 0.14, 'sine', 0.2, 0.2, 55);
  }
  /** Order delivered: the throw, then a rising arpeggio and a shower of coins. */
  deliver(): void {
    this.throwWhoosh();
    const d = 0.24;
    [659, 784, 988, 1319, 1568].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.2, d + i * 0.08));
    for (let i = 0; i < 6; i++) this.tone(1760 + (i % 3) * 330, 0.1, 'sine', 0.1, d + 0.45 + i * 0.06);
  }

  // --- the roadside ---------------------------------------------------------

  /** A dog, close by on the left or right: two or three rough barks. */
  dogBark(pan = 0): void {
    this.panned(pan, () => {
      const n = 2 + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const w = i * 0.19;
        const pitch = 330 + Math.random() * 90;
        this.voice(pitch, 0.13, 'sawtooth', 0.22, ['bandpass', 1050, 1.6], w, pitch * 0.55, 0.01);
        this.voice(pitch * 2.1, 0.09, 'square', 0.05, ['bandpass', 2300, 2], w, pitch, 0.008);
        this.noise(0.1, 0.12, 'bandpass', 1500, 700, w);
      }
    });
  }
  /** A car pulling out leans on its horn: a short blip and a long one, two notes a major third apart. */
  carHorn(pan = 0): void {
    this.panned(pan, () => {
      for (const [when, dur] of [[0, 0.14], [0.2, 0.42]] as const) {
        this.voice(392, dur, 'square', 0.1, ['lowpass', 1500, 0.8], when, undefined, 0.01);
        this.voice(494, dur, 'square', 0.09, ['lowpass', 1500, 0.8], when, undefined, 0.01);
      }
    });
  }
  /** The snowplough: a deep air horn over the rumble of a big diesel and the scrape of the blade. */
  plowHorn(pan = 0): void {
    this.panned(pan, () => {
      this.voice(110, 0.95, 'sawtooth', 0.16, ['lowpass', 620, 1], 0, undefined, 0.06);
      this.voice(139, 0.95, 'sawtooth', 0.13, ['lowpass', 620, 1], 0, undefined, 0.06);
      this.noise(1.6, 0.2, 'lowpass', 160, 260);
      this.voice(46, 1.7, 'sine', 0.3, ['lowpass', 120, 0.7], 0, 40, 0.5);
      this.noise(0.9, 0.06, 'bandpass', 2600, 1200, 0.3);
    });
  }
  /** A ship's fog horn far out on the water: one long, low note and a short one. */
  foghorn(): void {
    this.voice(87, 2.4, 'sawtooth', 0.07, ['lowpass', 300, 1.2], 0, undefined, 0.35);
    this.voice(131, 2.4, 'sawtooth', 0.04, ['lowpass', 300, 1.2], 0, undefined, 0.35);
    this.voice(87, 0.9, 'sawtooth', 0.06, ['lowpass', 300, 1.2], 3, undefined, 0.2);
  }
  /** Lake ice "sings": a falling, ringing whistle as the sheet flexes, with an echo. */
  iceSing(): void {
    for (const [when, g] of [[0, 0.05], [0.14, 0.025]] as const) {
      this.voice(2400, 0.7, 'sine', g, ['bandpass', 1200, 4], when, 260, 0.01);
      this.voice(3100, 0.5, 'sine', g * 0.5, ['bandpass', 1500, 4], when + 0.03, 380, 0.01);
    }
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
    if (this.pendingSong !== this.song && this.musicStep > 0) {
      // Change carol on a phrase boundary: start the new one from its beginning.
      this.song = this.pendingSong;
      this.musicStep = 0;
    }
    const melody = SONGS[this.song];
    // Quicker as you speed up; Silent Night stays unhurried.
    const base = Math.min(0.4, Math.max(0.26, 0.4 - (this.speed - 17) * 0.0062));
    const beat = this.song === 'silent' ? 0.36 + (base - 0.26) * 0.3 : base;
    const [midi, beats] = melody[this.musicStep % melody.length];
    const t = this.musicNext;
    const f = midiToHz(midi + 12);
    const bell = (freq: number, gain: number): void => {
      for (const [mult, vol] of [[1, 0.5], [2, 0.18], [3.01, 0.08]] as const) {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq * mult;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * gain, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.1, beats * beat * 1.6));
        o.connect(g).connect(this.musicBus!);
        o.start(t);
        o.stop(t + 1.2);
      }
    };
    bell(f, 1);
    // Busier arrangement when the combo is up: the tune doubled an octave higher.
    if (this.intensity > 0.6) bell(f * 2, 0.45);
    // A soft bass note under longer notes
    if (beats >= 1) {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = midiToHz(midi - 12);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(this.song === 'silent' ? 0.22 : 0.3, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.4, beats * beat * 1.1));
      o.connect(g).connect(this.musicBus);
      o.start(t);
      o.stop(t + 1.5);
    }
    // sleigh-bell shaker on every beat (and on the half beats when it is busy), none for Silent Night
    if (this.noiseBuf && this.song !== 'silent') {
      const step = this.intensity > 0.3 ? 0.5 : 1;
      for (let b = 0; b < Math.max(1, Math.round(beats / step)); b++) {
        const sh = c.createBufferSource();
        sh.buffer = this.noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const g = c.createGain();
        const tb = t + b * beat * step;
        g.gain.setValueAtTime(0.0001, tb);
        g.gain.exponentialRampToValueAtTime(b % 2 && step < 1 ? 0.12 : 0.22, tb + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, tb + 0.06);
        sh.connect(hp).connect(g).connect(this.musicBus);
        sh.start(tb);
        sh.stop(tb + 0.08);
      }
    }
    this.musicNext += beats * beat;
    this.musicStep++;
  }
}
