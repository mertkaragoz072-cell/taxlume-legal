import { Autopilot } from './core/bot';
import { Game } from './core/game';
import type { GameEvent } from './core/types';
import { AudioFx } from './audio/audio';
import { SwipeInput } from './input/swipe';
import { achName, missionText, t, type Lang, type StrKey } from './i18n';
import { haptic, isNative, onNativeCommand, post } from './platform/bridge';
import { NativeAds, SimulatedAds, type Ads } from './platform/ads';
import { insertScore } from './leaderboard';
import { loadProfile, saveProfile, type Profile } from './platform/storage';
import { CameraRig } from './render/camera';
import { Environment } from './render/environment';
import { Particles, Snowfall } from './render/particles';
import { PlayerView } from './render/player';
import { Stage } from './render/stage';
import { CoinView, prewarmTraffic, TrafficView } from './render/traffic';
import { StopsView } from './render/stops';
import { Atmosphere } from './render/atmosphere';
import { Tutorial, type TutorialStep } from './tutorial';
import { Ui, type HudState, type MissionsView } from './ui/ui';
import { PAL } from './render/palette';
import { CFG, laneX } from './core/config';
import { PowerupView } from './render/powerups';
import { POWER_COLORS } from './render/models/powerups';
import { SKINS } from './skins';
import { ACHIEVEMENTS, applyRun, dayKey, emptyState, missionById, missionValue, rollDay, type MissionState } from './missions';

export type Phase = 'loading' | 'menu' | 'playing' | 'paused' | 'dead';

export interface Stats {
  fps: number;
  drawCalls: number;
  triangles: number;
  quality: number;
}

/** Render quality ladder: the loop steps down (never back up) when frames take too long. */
const QUALITY = [
  { scale: 1, shadows: true },
  { scale: 0.85, shadows: true },
  { scale: 0.72, shadows: false },
  { scale: 0.6, shadows: false },
];

/** Wires the simulation to the 3D scene, UI, audio and input, and runs the frame loop. */
export class App {
  readonly stage: Stage;
  readonly game = new Game(Math.floor(Math.random() * 1e9));
  readonly env = new Environment();
  readonly traffic = new TrafficView();
  readonly stops = new StopsView();
  readonly powerups = new PowerupView();
  readonly coins = new CoinView();
  readonly player = new PlayerView();
  readonly fx = new Particles();
  readonly snow = new Snowfall();
  readonly cam: CameraRig;
  readonly atmosphere: Atmosphere;
  readonly audio = new AudioFx();
  readonly ui: Ui;
  readonly input: SwipeInput;
  /** Rewarded ads: the native SDK in the app, an on-screen test ad in a browser. */
  ads: Ads;
  profile: Profile = loadProfile();
  phase: Phase = 'loading';
  autopilot: Autopilot | null = null;
  time = 0;
  stats: Stats = { fps: 60, drawCalls: 0, triangles: 0, quality: 0 };
  manual = false;

  private quality = 0;
  private lockQuality = false;
  private slowFor = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private overTimer = 0;
  private uiTimer = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.stage = new Stage(canvas);
    this.cam = new CameraRig(this.stage.camera);
    this.atmosphere = new Atmosphere(this.stage, this.snow);
    this.stage.scene.add(this.env.group, this.traffic.group, this.stops.group, this.powerups.group, this.coins.mesh, this.player.root, this.fx.points, this.snow.points);

    this.audio.setMuted(this.profile.muted);
    this.ui = new Ui(
      uiRoot,
      {
        onPlay: () => this.startRun(),
        onPause: () => this.pause(),
        onResume: () => this.resume(),
        onRestart: () => this.startRun(),
        onHome: () => this.toMenu(),
        onToggleSound: () => {
          this.audio.unlock();
          this.profile.muted = !this.profile.muted;
          this.audio.setMuted(this.profile.muted);
          saveProfile(this.profile);
          this.audio.click();
          return !this.profile.muted;
        },
        onToggleLang: () => {
          const next: Lang = this.ui.lang === 'tr' ? 'en' : 'tr';
          this.profile.lang = next;
          saveProfile(this.profile);
          return next;
        },
        garage: () => ({
          wallet: this.wallet,
          owned: this.profile.owned,
          skin: this.profile.skin,
          skins: SKINS.map((k) => ({ price: k.price, colors: [k.bike, k.jacket, k.helmet] as [number, number, number] })),
        }),
        pickSkin: (i) => this.pickSkin(i),
        missions: () => this.missionsView(),
        onGarage: (open) => this.cam.setGarage(open),
        onSkipTutorial: () => this.endTutorial(),
        onDouble: () => this.doubleGold(),
        board: () => this.profile.board,
      },
      this.profile.lang ?? undefined,
    );
    const adMs = Number(new URLSearchParams(location.search).get('adms')) || 4000;
    this.ads = isNative() ? new NativeAds() : new SimulatedAds((ms) => this.ui.playTestAd(ms), adMs);
    this.ui.setSoundIcon(!this.profile.muted);
    this.player.setSkin(this.profile.skin);
    this.input = new SwipeInput(document.getElementById('app') as HTMLElement, (c) => {
      if (this.phase === 'playing') this.game.command(c);
    });
    this.input.enabled = false;

    // Pause automatically when the tab / app goes to the background.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.pause();
        this.audio.suspend();
      } else {
        this.audio.wake();
      }
    });
    window.addEventListener('blur', () => this.pause());
    onNativeCommand((c) => {
      if (c.type === 'pause') this.pause();
      else if (c.type === 'mute') {
        this.profile.muted = c.value;
        this.audio.setMuted(c.value);
        this.ui.setSoundIcon(!c.value);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return; // holding Esc must not flicker pause on and off
      // A focused button already turns Enter / Space into a click: do not start twice.
      const onButton = (e.target as HTMLElement | null)?.closest?.('button') != null;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (this.phase === 'playing') this.pause();
        else if (this.phase === 'paused') this.resume();
      } else if ((e.key === 'Enter' || e.key === ' ') && this.phase === 'menu' && !onButton) this.startRun();
      else if (e.key === 'Enter' && this.phase === 'dead' && this.overTimer <= 0 && !onButton) this.startRun();
    });
  }

  private tutorialKey(step: TutorialStep): StrKey {
    return { lane: 'tutLane', jump: 'tutJump', duck: 'tutDuck', shop: 'tutShop', deliver: 'tutDeliver', done: 'tutDone' }[step] as StrKey;
  }

  /** Leaves the guided run (finished or skipped): the real game starts, and it never shows again. */
  private endTutorial(): void {
    if (!this.tutorial) return;
    this.tutorial.finish();
    this.tutorial = null;
    this.tutShown = null;
    this.ui.setTutorial(null);
    this.profile.tutorial = true;
    saveProfile(this.profile);
  }

  /** Today's missions, rolled over if the date changed. */
  private missionState(): MissionState {
    const today = dayKey();
    const p = this.profile;
    p.missions = rollDay(p.missions ?? emptyState(today), today);
    return p.missions;
  }

  private missionsView(): MissionsView {
    const st = this.missionState();
    const lang = this.ui.lang;
    const ctx = { ownedSkins: this.profile.owned.length, totalSkins: SKINS.length };
    return {
      daily: st.ids.flatMap((id) => {
        const m = missionById(id);
        if (!m) return [];
        const done = st.done.includes(id);
        return [{ text: missionText(lang, m.metric, m.scope, m.target), value: done ? m.target : (st.progress[id] ?? 0), target: m.target, reward: m.reward, done }];
      }),
      ach: ACHIEVEMENTS.map((a) => {
        const [cur, target] = a.progress(st.totals, ctx);
        return { name: achName(lang, a.id), cur, target, reward: a.reward, unlocked: st.ach.includes(a.id) };
      }),
    };
  }

  /** During a run: announce single-run missions the moment they are reached (they are paid when the run ends). */
  private checkMissions(): void {
    const st = this.missionState();
    const run = this.game.runStats();
    for (const id of st.ids) {
      const m = missionById(id);
      if (!m || m.scope !== 'run' || st.done.includes(id) || this.popped.has(id)) continue;
      if (missionValue(m, st, run) >= m.target) {
        this.popped.add(id);
        this.ui.pop('missionDone', `+${m.reward}`, 'green');
        this.audio.mission();
        haptic('success');
      }
    }
  }

  private revived = false;
  private doubled = false;
  private tutorial: Tutorial | null = null;
  private tutShown: TutorialStep | null = null;
  private sceneTimer = 0;
  private popped = new Set<string>();
  private missionTimer = 0;

  /** Gold available to spend in the garage. */
  get wallet(): number {
    return Math.max(0, this.profile.totalCoins - this.profile.spent);
  }

  private pickSkin(i: number): 'equipped' | 'bought' | 'poor' {
    const p = this.profile;
    const skin = SKINS[i];
    if (!skin) return 'poor';
    this.audio.unlock();
    if (p.owned.includes(i)) {
      p.skin = i;
      this.player.setSkin(i);
      this.audio.click();
      saveProfile(p);
      return 'equipped';
    }
    if (this.wallet < skin.price) {
      this.audio.bump();
      return 'poor';
    }
    p.spent += skin.price;
    p.owned.push(i);
    p.skin = i;
    this.player.setSkin(i);
    this.audio.buy();
    haptic('success');
    saveProfile(p);
    this.ui.setWallet(this.wallet);
    return 'bought';
  }

  // --- lifecycle ---------------------------------------------------------------

  async load(): Promise<void> {
    await this.env.prepare((p) => this.ui.setLoading(p * 0.92));
    prewarmTraffic();
    this.stops.prewarm();
    this.powerups.prewarm();
    this.ui.setLoading(1);
    this.resize();
    // Compile shaders now (not on the first gameplay frame).
    this.env.update(0);
    this.stage.renderer.compile(this.stage.scene, this.stage.camera);
    this.stage.render();
    this.ui.hideLoader();
    this.toMenu();
  }

  setQualityLock(level: number | null): void {
    this.lockQuality = level !== null;
    if (level !== null) this.applyQuality(level);
  }

  private applyQuality(level: number): void {
    this.quality = Math.max(0, Math.min(QUALITY.length - 1, level));
    this.stage.setShadows(QUALITY[this.quality].shadows);
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * QUALITY[this.quality].scale;
    this.stage.resize(w, h, dpr);
    this.fx.setScale(h * dpr, this.stage.camera.fov);
    this.snow.setScale(h * dpr, this.stage.camera.fov);
  }

  start(): void {
    let last = -1;
    const frame = (now: number): void => {
      // The first rAF timestamp can precede performance.now(): never run backwards.
      requestAnimationFrame(frame); // re-arm first: an exception in one frame must not freeze the game
      const dt = last < 0 ? 0 : Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      if (this.manual) return;
      try {
        this.tick(dt);
      } catch (err) {
        console.error('frame error', err);
      }
    };
    requestAnimationFrame(frame);
  }

  /** Test hook: advance simulation + render by `seconds` in fixed steps, without rAF. */
  advance(seconds: number, step = 1 / 30): void {
    this.manual = true;
    const n = Math.ceil(seconds / step - 1e-9);
    for (let i = 0; i < n; i++) {
      // Only the final frame is drawn: software GL in CI is slow, the simulation is not.
      this.tick(Math.min(step, seconds - i * step), i === n - 1);
    }
  }

  // --- state transitions -------------------------------------------------------------

  startRun(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.click();
    this.audio.startMusic();
    const g = this.game;
    g.reset(Math.floor(Math.random() * 1e9));
    this.player.reset();
    this.fx.clear();
    this.cam.setMode('follow');
    this.phase = 'playing';
    this.input.enabled = true;
    this.overTimer = 0;
    this.revived = false;
    this.doubled = false;
    this.popped.clear();
    g.start();
    this.ui.showHud();
    this.ui.hideHint();
    this.ui.clearToast();
    this.tutorial = null;
    this.tutShown = null;
    this.ui.setTutorial(null);
    if (!this.profile.tutorial && this.profile.runs === 0) {
      // First ever run: a guided one.
      this.tutorial = new Tutorial(g);
      this.tutorial.start();
    } else if (this.profile.runs < 3) {
      this.ui.showHint();
    }
    this.ui.updateHud(this.hudState());
    post('runStart');
  }

  pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.input.enabled = false;
    this.ui.showPause(true);
    this.audio.click();
    this.audio.setPaused(true);
    post('pause');
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.input.enabled = true;
    this.ui.showPause(false);
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.click();
    post('resume');
  }

  toMenu(): void {
    this.audio.unlock();
    this.game.reset();
    this.player.reset();
    this.fx.clear();
    this.cam.reset();
    this.phase = 'menu';
    this.input.enabled = false;
    this.ui.showMenu(this.profile.best, this.wallet);
    this.ui.setSpeedFx(0);
    this.audio.setPaused(false);
    this.audio.setEngine(0, false);
  }

  private onCrash(): void {
    const g = this.game;
    this.phase = 'dead';
    this.input.enabled = false;
    this.overTimer = CFG.death.panelDelay;
    this.player.crash(g);
    this.cam.addShake(1);
    this.audio.crash();
    this.audio.setEngine(0, false);
    haptic('heavy');
    // Big puff of snow where the bike went down
    const x = g.p.x;
    for (let i = 0; i < 46; i++) {
      this.fx.emit({
        x: x + (Math.random() - 0.5) * 1.2,
        y: 0.3 + Math.random() * 0.8,
        z: -0.3,
        vx: (Math.random() - 0.5) * 9,
        vy: 2 + Math.random() * 6,
        vz: -Math.random() * 6 - 1,
        max: 0.8 + Math.random() * 0.7,
        size: 0.5 + Math.random() * 0.7,
        grow: 1.5,
        gravity: 7,
        drag: 1.4,
        color: i % 13 === 0 ? 0xffd54d : 0xf4faff,
      });
    }
    this.ui.setSpeedFx(0);
    post('crash', { score: g.score, distance: Math.floor(g.distance), coins: g.coins });
  }

  /** After a crash: offer a second chance for a rewarded ad (once per run), otherwise show the result. */
  private async afterCrash(): Promise<void> {
    const g = this.game;
    if (!this.revived && !this.tutorial && g.distance > 80 && this.ads.available()) {
      const accept = await this.ui.reviveOffer(5);
      if (accept) {
        post('adRequest', { placement: 'revive' });
        const res = await this.ads.show('revive');
        if (res === 'rewarded') {
          this.doRevive();
          return;
        }
      }
    }
    this.finishRun();
  }

  private doRevive(): void {
    this.revived = true;
    this.game.revive();
    this.player.reset();
    this.fx.clear();
    this.phase = 'playing';
    this.input.enabled = true;
    this.ui.showHud();
    this.audio.setPaused(false);
    this.audio.power();
    haptic('success');
    this.ui.pop('popRevive', '', 'green');
    post('revive');
  }

  /** "Double the gold" for a rewarded ad: pays the run's gold a second time. */
  private async doubleGold(): Promise<number> {
    if (this.doubled || this.game.coins <= 0) return 0;
    post('adRequest', { placement: 'double' });
    const res = await this.ads.show('double');
    if (res !== 'rewarded') return 0;
    this.doubled = true;
    const extra = this.game.coins;
    this.profile.totalCoins += extra;
    saveProfile(this.profile);
    this.ui.setWallet(this.wallet);
    this.audio.buy();
    haptic('success');
    return extra;
  }

  private finishRun(): void {
    const g = this.game;
    const record = g.score > this.profile.best;
    const p = this.profile;
    const lang = this.ui.lang;
    const judged = applyRun(
      this.missionState(),
      g.runStats(),
      { ownedSkins: p.owned.length, totalSkins: SKINS.length },
      dayKey(),
    );
    p.missions = judged.state;
    const entry = { score: g.score, distance: Math.floor(g.distance), deliveries: g.deliveries, day: dayKey() };
    const placed = insertScore(p.board, entry);
    p.board = placed.board;
    post('leaderboard', entry);
    const lines = [
      ...judged.result.missions.map((m) => `✓ ${missionText(lang, m.metric, m.scope, m.target)}  +${m.reward}`),
      ...judged.result.achievements.map((a) => `★ ${achName(lang, a.id)}  +${a.reward}`),
    ];
    p.totalCoins += judged.result.gold;
    p.best = Math.max(p.best, g.score);
    p.bestDistance = Math.max(p.bestDistance, Math.floor(g.distance));
    p.totalCoins += g.coins;
    p.bestDeliveries = Math.max(p.bestDeliveries, g.deliveries);
    p.totalDeliveries += g.deliveries;
    p.runs += 1;
    p.tutorial = true;
    saveProfile(p);
    this.ui.showGameOver({
      distance: g.distance,
      coins: g.coins,
      deliveries: g.deliveries,
      score: g.score,
      best: p.best,
      record,
      rank: placed.rank,
      canDouble: this.ads.available() && g.coins > 0,
      rewards: { lines, gold: judged.result.gold },
    });
    if (record) {
      this.audio.record();
      haptic('success');
    }
  }

  // --- frame ---------------------------------------------------------------------------

  tick(dt: number, render = true): void {
    if (this.phase === 'loading') return;
    const g = this.game;
    this.time += dt;
    const before = g.p.s;

    if (this.phase === 'playing') {
      if (this.autopilot && g.state === 'playing') for (const c of this.autopilot.think(g)) g.command(c);
      g.update(dt);
      this.handleEvents();
    } else if (this.phase === 'dead') {
      g.update(dt * 0.45); // slow-motion crash
      this.handleEvents();
      if (this.overTimer > 0) {
        this.overTimer -= dt;
        if (this.overTimer <= 0) void this.afterCrash();
      }
    }

    const scroll = g.p.s - before;
    if (this.tutorial && this.phase === 'playing') {
      this.tutorial.update(dt);
      if (this.tutorial.finished) this.endTutorial();
      else if (this.tutorial.step !== this.tutShown) {
        this.tutShown = this.tutorial.step;
        this.ui.setTutorial(this.tutorialKey(this.tutorial.step));
      }
    }
    this.fx.update(this.phase === 'paused' ? 0 : dt, scroll);
    this.env.update(g.p.s);
    this.traffic.sync(g, this.time);
    this.stops.sync(g, this.time);
    this.powerups.sync(g, this.time);
    this.coins.sync(g.pickups, g.p.s, this.time);
    this.player.update(g, this.phase === 'paused' ? 0 : dt, this.time, this.fx);
    this.cam.update(g, this.phase === 'paused' ? 0 : dt, this.stage.baseFov, this.player.anchor.position);
    this.atmosphere.update(g.p.s);
    this.stage.followSun(g.p.x * 0.5, -6);
    this.stage.sky.update(this.phase === 'paused' ? 0 : dt, this.stage.camera.position);
    this.snow.update(this.time, g.p.s);
    this.sceneTimer -= dt;
    if (this.sceneTimer <= 0) {
      this.sceneTimer = 0.25;
      this.audio.setScene({
        night: this.atmosphere.night,
        downtown: this.env.themeAt(Math.floor(g.p.s / CFG.track.chunkLength)) === 'downtown',
        storm: this.atmosphere.storm,
        speed: g.speed,
        intensity: Math.min(1, Math.max(0, (g.mult - 1) / 3) + (g.power.turbo > 0 ? 0.6 : 0)),
        playing: this.phase === 'playing',
      });
    }

    if (this.phase === 'playing') {
      this.audio.setEngine(g.speed, true);
      this.uiTimer -= dt;
      if (this.uiTimer <= 0) {
        this.uiTimer = 0.06;
        this.ui.updateHud(this.hudState());
        this.missionTimer -= 0.06;
        if (this.missionTimer <= 0) {
          this.missionTimer = 0.5;
          this.checkMissions();
        }
        this.ui.setSpeedFx((g.speed - 24) / 16);
      }
    }

    if (render) this.stage.render();
    this.measure(dt);
  }

  private handleEvents(): void {
    const g = this.game;
    for (const e of g.drainEvents() as GameEvent[]) {
      this.tutorial?.onEvent(e);
      switch (e.type) {
        case 'coin': {
          this.audio.coin();
          haptic('light');
          this.sparkle(e.pickup.x, e.pickup.y, -(e.pickup.s - g.p.s));
          break;
        }
        case 'jump':
          this.audio.jump();
          this.puff(g.p.x, 6);
          break;
        case 'land':
          this.audio.land(e.hard);
          if (e.hard) {
            this.puff(g.p.x, 16);
            this.cam.addShake(0.35);
            haptic('medium');
          }
          break;
        case 'lane':
          this.audio.lane();
          haptic('light');
          break;
        case 'bump':
          this.audio.bump();
          this.cam.addShake(0.2);
          break;
        case 'duck':
          this.audio.duck();
          break;
        case 'launch':
          this.audio.launch();
          this.cam.addShake(0.4);
          this.puff(g.p.x, 22);
          haptic('medium');
          break;
        case 'pickup':
          this.audio.pickup();
          this.ui.toast('orderTaken', t(this.ui.lang, `item${e.order.item}` as StrKey));
          haptic('medium');
          this.cam.addShake(0.15);
          this.burst(laneX(e.stop.lane), 0.9, -(e.stop.s - g.p.s), 0xffd54d, 20, 5);
          break;
        case 'deliver':
          this.audio.deliver();
          this.ui.toast('delivered', e.tip > 0 ? `+${e.reward}  ·  +${e.tip} ${t(this.ui.lang, 'tip')}` : `+${e.reward}`);
          haptic('success');
          this.confetti(e.stop.side * 8.9, 2.2, -(e.stop.s - g.p.s));
          break;
        case 'missed':
          this.ui.toast('missed');
          this.audio.bump();
          break;
        case 'power': {
          this.audio.power();
          haptic('medium');
          this.ui.pop(e.power === 'magnet' ? 'powerMagnet' : e.power === 'shield' ? 'powerShield' : 'powerTurbo', '', 'blue');
          this.burst(g.p.x, 1.1, 0.3, POWER_COLORS[e.power], 26, 5);
          if (e.power === 'turbo') this.cam.addShake(0.5);
          break;
        }
        case 'zone':
          if (e.on) {
            this.ui.pop(e.zone === 'ice' ? 'popIce' : 'popStorm', '', e.zone === 'ice' ? 'blue' : 'orange');
            haptic('medium');
          }
          break;
        case 'powerEnd':
          this.audio.powerEnd();
          break;
        case 'shieldBreak':
          this.audio.shieldBreak();
          haptic('heavy');
          this.ui.pop('popShield', '', 'blue');
          this.burst(g.p.x, 1.1, 0.3, 0x74c0ff, 40, 7);
          this.cam.addShake(0.6);
          break;
        case 'smash': {
          this.audio.smash();
          haptic('medium');
          this.ui.pop('popSmash', `+${e.points}`, 'orange');
          this.cam.addShake(0.45);
          this.debris(e.by.x, -(e.by.s - g.p.s), PAL.carBodies[e.by.variant % PAL.carBodies.length]);
          break;
        }
        case 'nearMiss':
          this.audio.nearMiss();
          haptic('light');
          this.ui.pop('popNear', `+${e.points}`, 'gold');
          break;
        case 'trick':
          this.audio.trick();
          this.player.trick(e.dir);
          haptic('light');
          break;
        case 'trickLand':
          this.audio.trickLand(e.count);
          haptic('success');
          this.ui.pop('popTrick', `×${e.count}  +${e.points}`, 'green');
          this.burst(g.p.x, 0.6, 0.2, 0x7af0a8, 24, 5);
          break;
        case 'combo':
          this.audio.comboUp(e.mult);
          this.ui.pop('popCombo', `×${e.mult}`, 'orange');
          break;
        case 'crash':
          this.onCrash();
          break;
      }
    }
  }

  private hudState(): HudState {
    const g = this.game;
    const shop = g.nextShop;
    return {
      score: g.score,
      distance: g.distance,
      coins: g.coins,
      progress: g.legProgress,
      order: g.order ? { item: g.order.item } : null,
      goalDist: g.goalDistance,
      shopSide: !g.order && shop ? shop.side : 0,
      orderTime: g.orderTimeLeft,
      power: {
        magnet: g.power.magnet / CFG.power.magnetTime,
        shield: g.power.shield / CFG.power.shieldMax,
        turbo: g.power.turbo / CFG.power.turboTime,
      },
      combo: {
        count: Math.floor(g.combo),
        mult: g.mult,
        frac: g.mult >= CFG.combo.maxMult ? 1 : (g.combo % CFG.combo.perMult) / CFG.combo.perMult,
      },
    };
  }

  /** A round burst of glittering particles (shop bell). */
  private burst(x: number, y: number, z: number, color: number, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.fx.emit({
        x,
        y,
        z,
        vx: Math.cos(a) * speed * (0.6 + Math.random() * 0.6),
        vy: 2 + Math.random() * speed,
        vz: Math.sin(a) * speed * 0.6,
        max: 0.7 + Math.random() * 0.4,
        size: 0.3,
        gravity: 5,
        color: i % 3 ? color : 0xffffff,
      });
    }
  }

  /** Celebration for a delivery: coloured paper in the air above the customer. */
  private confetti(x: number, y: number, z: number): void {
    for (let i = 0; i < 46; i++) {
      this.fx.emit({
        x: x + (Math.random() - 0.5) * 1.5,
        y: y + Math.random() * 1.2,
        z,
        vx: (Math.random() - 0.5) * 7 - Math.sign(x) * 1.5,
        vy: 3 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 6,
        max: 1.1 + Math.random() * 0.8,
        size: 0.26,
        gravity: 6,
        drag: 0.6,
        color: PAL.lights[i % PAL.lights.length],
      });
    }
  }

  /** Chunks flying off a smashed obstacle. */
  private debris(x: number, z: number, color: number): void {
    for (let i = 0; i < 34; i++) {
      this.fx.emit({
        x: x + (Math.random() - 0.5) * 1.5,
        y: 0.6 + Math.random() * 1.2,
        z,
        vx: (Math.random() - 0.5) * 12,
        vy: 2 + Math.random() * 7,
        vz: -Math.random() * 8,
        max: 0.8 + Math.random() * 0.6,
        size: 0.32 + Math.random() * 0.3,
        grow: 0.4,
        gravity: 14,
        color: i % 3 === 0 ? 0xf4faff : i % 3 === 1 ? color : 0x3a4050,
      });
    }
  }

  private sparkle(x: number, y: number, z: number): void {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      this.fx.emit({
        x,
        y,
        z,
        vx: Math.cos(a) * 2.6,
        vy: Math.sin(a) * 2.6 + 1.5,
        vz: 1,
        max: 0.45,
        size: 0.22,
        gravity: 3,
        color: i % 2 ? 0xffe27a : 0xffffff,
      });
    }
  }

  private puff(x: number, n: number): void {
    for (let i = 0; i < n; i++) {
      this.fx.emit({
        x: x + (Math.random() - 0.5) * 0.8,
        y: 0.1,
        z: 0.3 + Math.random() * 0.4,
        vx: (Math.random() - 0.5) * 5,
        vy: 0.8 + Math.random() * 1.8,
        vz: 1 + Math.random() * 3,
        max: 0.5 + Math.random() * 0.4,
        size: 0.35 + Math.random() * 0.35,
        grow: 1.4,
        gravity: 2,
        drag: 1.5,
        color: 0xf4faff,
      });
    }
  }

  /** Frame-time watchdog: trade resolution (then shadows) for steady frame rate on weak phones. */
  private measure(dt: number): void {
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc >= 0.5) {
      const fps = this.fpsFrames / this.fpsAcc;
      this.stats.fps = fps;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      // Only judge real gameplay, after the first seconds (shader warm-up, camera swing). The ladder
      // only ever steps DOWN: stepping back up would just bring the slowdown back, and toggling
      // shadows recompiles every shader, so flip-flopping would stutter forever.
      if (!this.lockQuality && !this.manual && this.phase === 'playing' && this.game.time > 3) {
        this.slowFor = fps < 46 ? this.slowFor + 0.5 : 0;
        if (this.slowFor >= 2 && this.quality < QUALITY.length - 1) {
          this.applyQuality(this.quality + 1);
          this.slowFor = 0;
        }
      }
    }
    const info = this.stage.renderer.info.render;
    this.stats.drawCalls = info.calls;
    this.stats.triangles = info.triangles;
    this.stats.quality = this.quality;
  }

  /** Localised string helper for tests / debug overlays. */
  text(key: Parameters<typeof t>[1]): string {
    return t(this.ui.lang, key);
  }
}
