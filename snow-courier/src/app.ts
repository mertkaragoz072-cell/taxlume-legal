import { Autopilot } from './core/bot';
import { Game } from './core/game';
import { logOf, startReplay, stepReplay, type ReplayLog } from './core/replay';
import { COMPANIONS, UPGRADES, upgradeCost, maxLevel, type CompanionId, type GameOptions, type UpgradeId } from './core/progression';
import type { GameEvent } from './core/types';
import { AudioFx } from './audio/audio';
import { SwipeInput } from './input/swipe';
import { achName, detectLang, fill, missionText, t, type Lang, type StrKey } from './i18n';
import { haptic, isNative, onNativeCommand, post, setHapticsEnabled } from './platform/bridge';
import { NativeAds, SimulatedAds, type Ads } from './platform/ads';
import { insertScore } from './leaderboard';
import { loadProfile, saveProfile, type Profile } from './platform/storage';
import { RemoteBoard, type RemoteEntry } from './platform/remote';
import { cleanName, cleanSettings, type Settings } from './settings';
import { applyDailyRun, dailySeed, DAILY_TIERS, rollDaily } from './daily';
import { claimStreak, STREAK_REWARDS, streakStatus } from './streak';
import { MAX_GIFTS, rollGift, type GiftRoll } from './gifts';
import { activeEvent, daysLeft, daysToTarget, eventGoldBonus } from './events';
import { DroneView, CompanionView } from './render/creatures';
import { HazardSigns } from './render/hazards';
import { TrailView, type TrailKind } from './render/trail';
import { CameraRig } from './render/camera';
import { Environment } from './render/environment';
import { GroundDrift, Particles, Snowfall } from './render/particles';
import { PlayerView } from './render/player';
import type { FxMode } from './render/postfx';
import { Headlight } from './render/headlight';
import { Stage } from './render/stage';
import { CoinView, prewarmTraffic, TrafficView } from './render/traffic';
import { CUSTOMER_X, StopsView } from './render/stops';
import { Atmosphere } from './render/atmosphere';
import { Tutorial, type TutorialStep } from './tutorial';
import { Ui, type GameOverData, type HudState, type MissionsView, type UiHandlers } from './ui/ui';
import { PAL } from './render/palette';
import { CFG, laneX } from './core/config';
import { PowerupView } from './render/powerups';
import { POWER_COLORS } from './render/models/powerups';
import { SKINS } from './skins';
import { deliveryStars, starString } from './rating';
import { ACHIEVEMENTS, applyRun, dayKey, emptyState, fixTotals, missionById, missionValue, rollDay, type MissionState } from './missions';

export type Phase = 'loading' | 'menu' | 'playing' | 'paused' | 'dead' | 'replay';

export interface Stats {
  fps: number;
  drawCalls: number;
  triangles: number;
  quality: number;
}

/** Simulation steps of the crash slide shown at the end of a clip. */
const CRASH_TAIL = 80;

/** Render quality ladder: the loop steps down (never back up) when frames take too long. */
const QUALITY: { scale: number; shadows: boolean; shadowSize: number; fx: FxMode }[] = [
  { scale: 1, shadows: true, shadowSize: 2048, fx: 'full' },
  { scale: 0.92, shadows: true, shadowSize: 1024, fx: 'lite' },
  // the last rungs give up shadows and effects, never the sharpness of the picture: it never goes below 85 %
  { scale: 0.85, shadows: false, shadowSize: 1024, fx: 'off' },
  { scale: 0.85, shadows: false, shadowSize: 1024, fx: 'off' },
];

/** Wires the simulation to the 3D scene, UI, audio and input, and runs the frame loop. */
export class App {
  readonly stage: Stage;
  /** The simulation being shown: the live run, or the replay while a clip plays. */
  game = new Game(Math.floor(Math.random() * 1e9));
  readonly env = new Environment();
  readonly traffic = new TrafficView();
  readonly stops = new StopsView();
  /** The bike's headlight beam at night and in the tunnel. */
  readonly headlight = new Headlight();
  readonly powerups = new PowerupView();
  readonly coins = new CoinView();
  readonly player = new PlayerView();
  readonly drone = new DroneView();
  readonly companion = new CompanionView();
  readonly hazards = new HazardSigns();
  /** The marks the vehicle leaves in the snow. */
  readonly trail = new TrailView();
  /** The online boards, when a backend is configured at build time (see platform/remote.ts). */
  readonly remote: RemoteBoard | null = RemoteBoard.fromEnv();
  readonly fx = new Particles();
  readonly snow = new Snowfall();
  readonly drift = new GroundDrift();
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
  /** Settings: battery saver draws 30 frames per second. */
  private capFps = false;
  private slowFor = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private overTimer = 0;
  private uiTimer = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.stage = new Stage(canvas);
    this.stage.setShadows(true, QUALITY[0].shadowSize);
    this.stage.setFx(QUALITY[0].fx);
    this.cam = new CameraRig(this.stage.camera);
    this.env.camera = this.stage.camera;
    this.atmosphere = new Atmosphere(this.stage, this.snow, this.drift);
    this.stage.scene.add(this.headlight.group, this.env.group, this.traffic.group, this.stops.group, this.powerups.group, this.coins.mesh, this.trail.mesh, this.player.root, this.companion.root, this.drone.root, this.hazards.group, this.fx.points, this.snow.points, this.drift.points);

    this.audio.setMuted(this.profile.muted);
    const lang: Lang = this.profile.lang ?? detectLang();
    this.ui = new Ui(
      uiRoot,
      {
        onPlay: () => this.startRun(),
        onPrivacyOptions: () => post('privacyOptions'),
        onPause: () => this.pause(),
        onResume: () => this.resume(),
        onRestart: () => this.startRun(this.mode === 'daily'),
        onHome: () => this.toMenu(),
        onToggleSound: () => {
          this.audio.unlock();
          this.profile.muted = !this.profile.muted;
          this.audio.setMuted(this.profile.muted);
          saveProfile(this.profile);
          this.audio.click();
          return !this.profile.muted;
        },
        settings: () => this.profile.settings,
        setSettings: (patch) => this.setSettings(patch),
        onLang: (l) => {
          this.profile.lang = l;
          saveProfile(this.profile);
          this.refreshMenu();
        },
        garage: () => this.garageView(),
        pickSkin: (i) => this.pickSkin(i),
        pickCompanion: (id) => this.pickCompanion(id),
        buyUpgrade: (id) => this.buyUpgrade(id),
        daily: () => this.dailyView(),
        onDailyPlay: () => this.startRun(true),
        worldBoard: (mode) => this.worldBoard(mode),
        streak: () => this.streakView(),
        claimStreak: () => this.claimDaily(),
        giftCount: () => this.profile.gifts,
        openGift: () => this.openGift(),
        onShare: () => this.share(),
        onClipShare: () => void this.shareClip(),
        onClipClose: () => this.closeClip(),
        missions: () => this.missionsView(),
        onGarage: (open) => this.cam.setGarage(open),
        onSkipTutorial: () => this.endTutorial(),
        onDouble: () => this.doubleGold(),
        board: () => this.profile.board,
      },
      lang,
    );
    this.applySettings();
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
      else if (c.type === 'privacyOptions') this.ui.setPrivacyOptions(c.required);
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
      else if (e.key === 'Enter' && this.phase === 'dead' && this.overTimer <= 0 && !this.deadBusy && !onButton) this.startRun(this.mode === 'daily');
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
    p.missions = fixTotals(rollDay(p.missions ?? emptyState(today), today));
    return p.missions;
  }

  private missionsView(): MissionsView {
    const st = this.missionState();
    const lang = this.ui.lang;
    const ctx = this.achievementCtx();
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

  /** Wardrobe progress counts the outfits that are always on sale, not the seasonal ones. */
  private achievementCtx(): { ownedSkins: number; totalSkins: number } {
    const regular = SKINS.map((k, i) => ({ k, i })).filter((x) => !x.k.event);
    return { ownedSkins: regular.filter((x) => this.profile.owned.includes(x.i)).length, totalSkins: regular.length };
  }

  /** Is this outfit on sale right now? Regular ones always; seasonal ones while their event is on. */
  private skinOnSale(i: number): boolean {
    const e = SKINS[i]?.event;
    return !e || activeEvent()?.id === e;
  }

  private garageView(): ReturnType<UiHandlers['garage']> {
    const p = this.profile;
    const ev = activeEvent();
    return {
      wallet: this.wallet,
      owned: p.owned,
      skin: p.skin,
      skins: SKINS.map((k) => ({
        price: k.price,
        colors: [k.bike, k.jacket, k.helmet] as [number, number, number],
        season: k.event ? { open: ev?.id === k.event, daysLeft: ev?.id === k.event ? daysLeft(ev) : 0 } : undefined,
      })),
      companions: COMPANIONS.map((c, index) => ({ id: c.id, index, price: c.price, owned: p.companions.includes(c.id) })),
      companion: p.companion,
      upgrades: UPGRADES.map((u) => ({ id: u.id, level: p.upgrades[u.id], max: maxLevel(u.id), cost: upgradeCost(u.id, p.upgrades[u.id]) })),
    };
  }

  private pickSkin(i: number): 'equipped' | 'bought' | 'poor' | 'season' {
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
    if (!this.skinOnSale(i)) {
      this.audio.bump();
      return 'season';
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

  private pickCompanion(id: CompanionId | null): 'equipped' | 'bought' | 'poor' {
    const p = this.profile;
    this.audio.unlock();
    if (id === null || p.companions.includes(id)) {
      p.companion = id;
      this.companion.setCompanion(id);
      this.audio.click();
      saveProfile(p);
      return 'equipped';
    }
    const def = COMPANIONS.find((c) => c.id === id);
    if (!def || this.wallet < def.price) {
      this.audio.bump();
      return 'poor';
    }
    p.spent += def.price;
    p.companions.push(id);
    p.companion = id;
    this.companion.setCompanion(id);
    this.audio.buy();
    haptic('success');
    saveProfile(p);
    this.ui.setWallet(this.wallet);
    return 'bought';
  }

  private buyUpgrade(id: UpgradeId): 'bought' | 'poor' | 'max' {
    const p = this.profile;
    this.audio.unlock();
    const cost = upgradeCost(id, p.upgrades[id]);
    if (cost === null) return 'max';
    if (this.wallet < cost) {
      this.audio.bump();
      return 'poor';
    }
    p.spent += cost;
    p.upgrades = { ...p.upgrades, [id]: p.upgrades[id] + 1 };
    this.audio.buy();
    haptic('success');
    saveProfile(p);
    this.ui.setWallet(this.wallet);
    return 'bought';
  }

  // --- settings --------------------------------------------------------------------------

  private setSettings(patch: Partial<Settings>): Settings {
    const next = cleanSettings({ ...this.profile.settings, ...patch });
    this.profile.settings = next;
    saveProfile(this.profile);
    this.applySettings();
    return next;
  }

  /** Pushes the settings into audio, haptics, the camera, the HUD layout and the quality ladder. */
  private applySettings(): void {
    const s = this.profile.settings;
    this.audio.setMusicEnabled(s.music);
    this.audio.setSfxEnabled(s.sfx);
    setHapticsEnabled(s.haptics);
    this.cam.reduceMotion = s.reduceMotion;
    this.atmosphere.calm = s.reduceMotion;
    this.hazards.enabled = s.colorAssist;
    this.ui.setLayout(s);
    this.capFps = s.quality === 'saver';
    if (s.quality === 'auto') this.setQualityLock(null);
    else this.setQualityLock(s.quality === 'high' ? 0 : 2);
  }

  // --- the daily challenge, daily bonus, gifts, events --------------------------------------------

  private dailyView(): ReturnType<UiHandlers['daily']> {
    const d = (this.profile.daily = rollDaily(this.profile.daily));
    return {
      date: d.day,
      tiers: DAILY_TIERS.map((t2, i) => ({ id: t2.id, distance: t2.distance, reward: t2.reward, reached: i < d.tiers })),
      best: d.best,
      bestDistance: d.bestDistance,
      tries: d.tries,
    };
  }

  /** A readable name for the online boards: the chosen one, or "Courier" plus four digits from this install's id. */
  private boardName(): string {
    const n = cleanName(this.profile.settings.name);
    if (n) return n;
    let h = 0;
    for (const ch of this.profile.player) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `${t(this.ui.lang, 'namePlaceholder')}${String(h % 10000).padStart(4, '0')}`.slice(0, 14);
  }

  private async worldBoard(mode: 'daily' | 'endless'): Promise<RemoteEntry[] | null | 'off'> {
    if (!this.remote) return 'off';
    return this.remote.top(mode, mode === 'daily' ? dayKey() : 'all');
  }

  private streakView(): ReturnType<UiHandlers['streak']> {
    const st = streakStatus(this.profile.streak);
    return {
      canClaim: st.canClaim,
      days: STREAK_REWARDS.map((reward, i) => ({
        reward,
        gift: i === STREAK_REWARDS.length - 1,
        state: i + 1 < st.day ? 'done' : i + 1 === st.day ? 'today' : 'later',
      })),
    };
  }

  private claimDaily(): { gold: number; gift: boolean } | null {
    const c = claimStreak(this.profile.streak);
    if (!c) return null;
    const p = this.profile;
    p.streak = c.streak;
    p.totalCoins += c.gold;
    if (c.gift) this.addGift();
    saveProfile(p);
    this.audio.unlock();
    this.audio.buy();
    haptic('success');
    this.ui.setWallet(this.wallet);
    this.refreshMenu();
    return { gold: c.gold, gift: c.gift };
  }

  private addGift(): void {
    this.profile.gifts = Math.min(MAX_GIFTS, this.profile.gifts + 1);
  }

  private openGift(): GiftRoll | null {
    const p = this.profile;
    if (p.gifts <= 0) return null;
    const prize = rollGift();
    p.gifts -= 1;
    p.totalCoins += prize.gold;
    saveProfile(p);
    this.audio.unlock();
    this.audio.gift(prize.jackpot);
    haptic('success');
    this.ui.setWallet(this.wallet);
    this.refreshMenu();
    return prize;
  }

  /** The menu's live bits: the seasonal banner, the gift box, the daily-challenge dot. */
  private refreshMenu(): void {
    const lang = this.ui.lang;
    const ev = activeEvent();
    if (ev) {
      const n = daysToTarget(ev);
      const key: StrKey =
        ev.id === 'christmas' ? (n > 1 ? 'eventChristmas' : n === 1 ? 'eventChristmasEve' : 'eventChristmasDay') : n >= 1 ? 'eventNewyear' : 'eventNewyearDay';
      this.ui.setEvent(fill(t(lang, key), { n }), fill(t(lang, 'eventBonus'), { n: Math.round(ev.goldBonus * 100) }));
    } else this.ui.setEvent(null);
    this.ui.setGifts(this.profile.gifts);
    this.ui.setDots({ daily: rollDaily(this.profile.daily).tries === 0 });
  }

  // --- lifecycle ---------------------------------------------------------------

  async load(): Promise<void> {
    await this.env.prepare((p) => this.ui.setLoading(p * 0.92));
    prewarmTraffic();
    this.stops.prewarm();
    this.stops.onReach = (side) => this.player.reach(side);
    // A shop or a customer stands in the parking strip next to the edge lane: keep that stretch of kerb clear of parked cars.
    this.env.kerbAt = (k) => {
      let mask = 0;
      const lo = k * CFG.track.chunkLength - 5;
      const hi = (k + 1) * CFG.track.chunkLength + 5;
      for (const s of this.game.stops) if (s.s >= lo && s.s < hi) mask |= s.side < 0 ? 1 : 2;
      return mask;
    };
    this.powerups.prewarm();
    this.ui.setLoading(1);
    this.resize();
    // Compile shaders now (not on the first gameplay frame).
    this.env.update(0);
    this.stage.renderer.compile(this.stage.scene, this.stage.camera);
    this.stage.render();
    this.ui.hideLoader();
    this.toMenu();
    this.companion.setCompanion(this.profile.companion);
    // The daily-bonus calendar pops up once per visit, when there is something to claim.
    if (!this.profile.tutorial && this.profile.runs === 0) return;
    if (streakStatus(this.profile.streak).canClaim) this.ui.openStreak();
  }

  setQualityLock(level: number | null): void {
    this.lockQuality = level !== null;
    if (level !== null) this.applyQuality(level);
  }

  private applyQuality(level: number): void {
    this.quality = Math.max(0, Math.min(QUALITY.length - 1, level));
    this.stage.setShadows(QUALITY[this.quality].shadows, QUALITY[this.quality].shadowSize);
    this.stage.setFx(QUALITY[this.quality].fx);
    this.atmosphere.detail = [1, 1, 0.6, 0.45][this.quality] ?? 1;
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * QUALITY[this.quality].scale;
    this.stage.resize(w, h, dpr);
    this.fx.setScale(h * dpr, this.stage.camera.fov);
    this.snow.setScale(h * dpr, this.stage.camera.fov);
    this.drift.setScale(h * dpr, this.stage.camera.fov);
  }

  start(): void {
    let last = -1;
    const frame = (now: number): void => {
      // The first rAF timestamp can precede performance.now(): never run backwards.
      requestAnimationFrame(frame); // re-arm first: an exception in one frame must not freeze the game
      // Battery saver: draw every other frame on a 60 Hz screen (the time between them is simulated all the same).
      if (this.capFps && last >= 0 && now - last < 1000 / 30 - 3) return;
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

  /** What this run is: the endless road (upgrades and companion on) or today's fixed daily challenge (everything off). */
  mode: 'endless' | 'daily' = 'endless';

  startRun(daily = false): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.click();
    this.audio.startMusic();
    const g = this.game;
    this.mode = daily ? 'daily' : 'endless';
    this.runDay = dayKey();
    this.deadBusy = false;
    const opts: GameOptions = daily ? {} : { upgrades: this.profile.upgrades, companion: this.profile.companion };
    this.companion.setCompanion(daily ? null : this.profile.companion);
    g.reset(daily ? dailySeed(this.runDay) : Math.floor(Math.random() * 1e9), opts);
    this.player.reset();
    this.trail.reset();
    this.fx.clear();
    this.cam.setMode('follow');
    this.phase = 'playing';
    this.input.enabled = true;
    this.overTimer = 0;
    this.revived = false;
    this.doubled = false;
    this.popped.clear();
    this.heard.clear();
    this.samples = [];
    this.lastTheme = '';
    this.wasTunnel = false;
    g.start();
    this.ui.showHud();
    this.ui.hideHint();
    this.ui.clearToast();
    this.ui.setDailyTag(daily);
    this.tutorial = null;
    this.tutShown = null;
    this.ui.setTutorial(null);
    this.replayable = true;
    if (!daily && !this.profile.tutorial && this.profile.runs === 0) {
      // First ever run: a guided one (hand-built, so it cannot be replayed).
      this.tutorial = new Tutorial(g);
      this.tutorial.start();
      this.replayable = false;
    } else if (this.profile.runs < 3) {
      this.ui.showHint();
    }
    this.ui.updateHud(this.hudState());
    post('runStart', { daily });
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
    this.trail.reset();
    this.fx.clear();
    this.cam.reset();
    this.phase = 'menu';
    this.input.enabled = false;
    this.ui.showMenu(this.profile.best, this.wallet);
    this.ui.setDailyTag(false);
    this.companion.setCompanion(this.profile.companion);
    this.refreshMenu();
    this.ui.setSpeedFx(0);
    this.audio.setPaused(false);
    this.audio.setEngine(0, false);
  }

  private onCrash(): void {
    const g = this.game;
    this.phase = 'dead';
    this.input.enabled = false;
    this.overTimer = CFG.death.panelDelay;
    this.crashFx();
    this.audio.setEngine(0, false);
    this.ui.setSpeedFx(0);
    post('crash', { score: g.score, distance: Math.floor(g.distance), coins: g.coins });
  }

  /** The crash itself (tumbling bike, snow puff, thud): also played in a replay. */
  private crashFx(): void {
    const g = this.game;
    this.player.crash(g);
    this.cam.addShake(1);
    this.audio.crash();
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
  }

  /** After a crash: offer a second chance for a rewarded ad (once per run), otherwise show the result. */
  private async afterCrash(): Promise<void> {
    const g = this.game;
    this.deadBusy = true; // the offer and the ad are up: Enter must not start a new run underneath them
    try {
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
    } finally {
      this.deadBusy = false;
    }
  }
  private deadBusy = false;
  /** The day a run began (the daily seed and the board day follow it, even if the run ends after midnight). */
  private runDay = dayKey();

  private doRevive(): void {
    this.revived = true;
    this.game.revive();
    this.player.reset();
    this.trail.reset();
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
    if (this.doubled || this.payout <= 0) return 0;
    post('adRequest', { placement: 'double' });
    const res = await this.ads.show('double');
    if (res !== 'rewarded') return 0;
    this.doubled = true;
    const extra = this.payout;
    this.profile.totalCoins += extra;
    saveProfile(this.profile);
    this.ui.setWallet(this.wallet);
    this.audio.buy();
    haptic('success');
    return extra;
  }

  /** Gold actually paid for this run's coins (after the purse upgrade and the event bonus). */
  private payout = 0;
  /** What the game-over card showed, a replay of the run, and the stretch of it worth sharing. */
  private lastOver: GameOverData | null = null;
  private lastLog: ReplayLog | null = null;
  private lastClip: [number, number] | null = null;
  private replayable = true;
  /** [step, score] every half second: finds the best moment of the run for the clip. */
  private samples: [number, number][] = [];
  private lastTheme = '';
  private wasTunnel = false;

  private finishRun(): void {
    const g = this.game;
    const daily = this.mode === 'daily';
    const p = this.profile;
    const lang = this.ui.lang;
    const record = !daily && g.score > p.best;
    const before = this.missionState();
    const judged = applyRun(before, g.runStats(), this.achievementCtx(), dayKey(), daily);
    p.missions = judged.state;
    const lines = [
      ...judged.result.missions.map((m) => `✓ ${missionText(lang, m.metric, m.scope, m.target)}  +${m.reward}`),
      ...judged.result.achievements.map((a) => `★ ${achName(lang, a.id)}  +${a.reward}`),
    ];
    // Finishing all three daily missions earns a gift box.
    if (before.done.length < before.ids.length && judged.state.done.length >= judged.state.ids.length) {
      this.addGift();
      lines.push(`🎁 ${t(lang, 'giftEarned')}`);
    }
    let gold = judged.result.gold;
    // Gold from the run: purse upgrade and season bonus (the daily challenge is the same for everyone: no purse).
    const mul = (daily ? 1 : g.tune.goldMul) * (1 + eventGoldBonus());
    this.payout = Math.round(g.coins * mul);
    if (mul > 1.001) lines.push(`★ ${fill(t(lang, 'eventBonus'), { n: Math.round((mul - 1) * 100) })}`);
    let rank: number | null = null;
    if (daily) {
      const out = applyDailyRun(rollDaily(p.daily, this.runDay), { score: g.score, distance: g.distance });
      p.daily = out.state;
      gold += out.gold;
      p.gifts = Math.min(MAX_GIFTS, p.gifts + (out.newTiers.some((x) => x.id === 'gold') ? 1 : 0));
      for (const tier of out.newTiers) lines.push(`🏅 ${t(lang, tier.id === 'bronze' ? 'tierBronze' : tier.id === 'silver' ? 'tierSilver' : 'tierGold')}  +${tier.reward}`);
    } else {
      const entry = { score: g.score, distance: Math.floor(g.distance), deliveries: g.deliveries, day: dayKey() };
      const placed = insertScore(p.board, entry);
      p.board = placed.board;
      rank = placed.rank;
      post('leaderboard', entry);
      p.best = Math.max(p.best, g.score);
    }
    p.totalCoins += gold + this.payout;
    p.bestDistance = Math.max(p.bestDistance, Math.floor(g.distance));
    p.bestDeliveries = Math.max(p.bestDeliveries, g.deliveries);
    p.totalDeliveries += g.deliveries;
    p.runs += 1;
    p.tutorial = true;
    saveProfile(p);

    // The replay: kept for the highlight clip and sent to the online board (the server re-plays it to check the score).
    this.lastLog = this.replayable ? logOf(g) : null;
    this.lastClip = this.lastLog ? this.pickClip(g.steps) : null;
    if (this.lastLog && this.remote && (daily || g.score >= 300)) void this.submitRemote(this.lastLog, g.score, daily);

    const share: GameOverData['share'] = this.lastClip && this.clipSupported() ? 'clip' : 'card';
    this.lastOver = {
      distance: g.distance,
      coins: this.payout,
      deliveries: g.deliveries,
      score: g.score,
      best: p.best,
      record,
      rank,
      canDouble: this.ads.available() && this.payout > 0,
      share,
      rewards: { lines, gold },
    };
    this.ui.showGameOver(this.lastOver);
    if (record) {
      this.audio.record();
      haptic('success');
    }
  }

  private async submitRemote(log: ReplayLog, score: number, daily: boolean): Promise<void> {
    if (!this.remote) return;
    const res = await this.remote.submit({
      player: this.profile.player,
      name: this.boardName(),
      mode: daily ? 'daily' : 'endless',
      day: daily ? this.runDay : 'all',
      score,
      log,
    });
    if (res.ok && res.rank && this.phase === 'dead') this.ui.setOnlineRank(res.rank);
  }

  // --- sharing: a highlight clip of the run, or a picture card ----------------------------------------------

  private clipSupported(): boolean {
    try {
      return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
    } catch {
      return false;
    }
  }

  /** Picks the stretch (in simulation steps) to share: the end of the run if it was lively, otherwise the best 9 seconds. */
  private pickClip(total: number): [number, number] | null {
    const win = 120 * 9;
    if (total < 120 * 3) return null;
    const at = (step: number): number => {
      let score = 0;
      for (const [st, sc] of this.samples) {
        if (st > step) break;
        score = sc;
      }
      return score;
    };
    let best = { gain: -1, end: total };
    for (const [st] of this.samples) {
      if (st < 120 * 3) continue;
      const gain = at(st) - at(st - win);
      if (gain > best.gain) best = { gain, end: st };
    }
    const finalGain = this.game.score - at(total - win);
    const end = finalGain >= best.gain * 0.7 ? total : Math.min(total, best.end + 90);
    return [Math.max(0, end - win), end];
  }

  private replay: {
    log: ReplayLog;
    game: Game;
    saved: Game;
    cursor: { i: number };
    from: number;
    to: number;
    acc: number;
    finished: boolean;
    /** Steps of the crash slide already shown after the log ended. */
    tail: number;
    recorder: MediaRecorder | null;
    chunks: Blob[];
    blob: Blob | null;
    mime: string;
  } | null = null;

  /** The game-over "share" button: a clip where the browser can record one, otherwise a picture. */
  private share(): void {
    if (this.lastOver?.share === 'clip' && this.lastLog && this.lastClip) this.startClip(this.lastLog, this.lastClip);
    else void this.shareCard();
  }

  private startClip(log: ReplayLog, range: [number, number]): void {
    this.audio.unlock();
    const saved = this.game;
    const g = startReplay(log);
    const cursor = { i: 0 };
    while (g.steps < range[0] && stepReplay(g, log, cursor)) g.drainEvents();
    g.drainEvents();
    this.replay = { log, game: g, saved, cursor, from: g.steps, to: range[1], acc: 0, finished: false, tail: 0, recorder: null, chunks: [], blob: null, mime: '' };
    this.game = g;
    this.phase = 'replay';
    this.input.enabled = false;
    this.player.reset();
    this.trail.reset();
    this.fx.clear();
    this.cam.reset();
    this.cam.setMode('follow');
    this.companion.setCompanion(log.companion);
    this.ui.showReplay(true);
    this.startRecording();
  }

  private startRecording(): void {
    const r = this.replay;
    if (!r) return;
    try {
      const canvas = this.stage.renderer.domElement;
      const stream = canvas.captureStream(30);
      const sound = this.audio.captureStream();
      if (sound) for (const track of sound.getAudioTracks()) stream.addTrack(track);
      const mime = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
      if (!mime) return;
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_000_000 });
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) r.chunks.push(e.data);
      };
      rec.onstop = () => {
        r.blob = r.chunks.length ? new Blob(r.chunks, { type: mime.split(';')[0] }) : null;
        r.mime = mime.split(';')[0];
        if (this.replay === r) this.ui.replayDone(r.blob !== null);
      };
      rec.start(250);
      r.recorder = rec;
    } catch {
      r.recorder = null;
    }
  }

  /** One frame of the replay: runs the simulation at real-time speed (the slide after a crash in slow motion). */
  private stepClip(dt: number): void {
    const r = this.replay;
    if (!r) return;
    const g = this.game;
    r.acc += dt * (g.state === 'dead' ? 54 : 120);
    let n = Math.min(30, Math.floor(r.acc));
    r.acc -= Math.floor(r.acc);
    while (n-- > 0) {
      if (g.steps < r.to && stepReplay(g, r.log, r.cursor)) continue;
      // The log ends at the crash: play the slide that follows it (in slow motion), so the clip does not cut off there.
      if (g.state === 'dead' && r.tail < CRASH_TAIL) {
        g.update(1 / 120);
        r.tail++;
        continue;
      }
      break;
    }
    this.handleEvents();
    this.ui.setReplayProgress((g.steps - r.from) / Math.max(1, r.to - r.from));
    this.audio.setEngine(g.speed, g.state === 'playing');
    const over = g.state === 'dead' ? r.tail >= CRASH_TAIL : g.steps >= r.to;
    if (over && !r.finished) {
      r.finished = true;
      if (r.recorder && r.recorder.state !== 'inactive') r.recorder.stop();
      else this.ui.replayDone(false);
    }
  }

  private closeClip(): void {
    const r = this.replay;
    if (!r) return;
    try {
      if (r.recorder && r.recorder.state !== 'inactive') {
        r.recorder.onstop = null;
        r.recorder.stop();
      }
    } catch {
      /* already stopped */
    }
    this.replay = null;
    this.game = r.saved;
    this.phase = 'dead';
    this.player.reset();
    this.trail.reset();
    this.fx.clear();
    this.player.crash(this.game);
    this.companion.setCompanion(this.mode === 'daily' ? null : this.profile.companion);
    this.audio.setEngine(0, false);
    this.ui.showReplay(false);
    this.ui.reshowGameOver();
  }

  private shareText(): string {
    return fill(t(this.ui.lang, 'shareText'), { score: this.lastOver ? Math.floor(this.lastOver.score).toLocaleString('en-US').replace(/,/g, ' ') : '' });
  }

  /** Hands a file to the system share sheet (or the app shell), or downloads it where there is none. */
  private async deliver(blob: Blob, name: string): Promise<void> {
    const text = this.shareText();
    if (isNative()) {
      const data = await new Promise<string>((resolve) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '');
        fr.onerror = () => resolve('');
        fr.readAsDataURL(blob);
      });
      if (data) post('shareFile', { name, mime: blob.type, data, text });
      return;
    }
    const file = new File([blob], name, { type: blob.type });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return;
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  private async shareClip(): Promise<void> {
    const r = this.replay;
    if (!r?.blob) return;
    await this.deliver(r.blob, `snow-courier.${r.mime.includes('mp4') ? 'mp4' : 'webm'}`);
  }

  /** A picture to share: the last frame of the run with the numbers on top. */
  private async shareCard(): Promise<void> {
    const o = this.lastOver;
    if (!o) return;
    this.stage.render();
    const src = this.stage.renderer.domElement;
    // A 9:16 "story" picture: the last frame fills it, the numbers sit on soft shadows at the top and bottom.
    const W = 1080;
    const H = 1920;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    if (!g) return;
    const scale = Math.max(W / src.width, H / src.height);
    g.drawImage(src, (W - src.width * scale) / 2, (H - src.height * scale) / 2, src.width * scale, src.height * scale);
    const shade = (y0: number, y1: number, a0: number, a1: number): void => {
      const grad = g.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, `rgba(10, 30, 80, ${a0})`);
      grad.addColorStop(1, `rgba(10, 30, 80, ${a1})`);
      g.fillStyle = grad;
      g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
    };
    shade(0, 420, 0.55, 0);
    shade(H - 760, H, 0, 0.7);
    g.textAlign = 'center';
    g.lineJoin = 'round';
    const text = (str: string, x: number, y: number, size: number, fillStyle: string): void => {
      g.font = `900 ${size}px "Baloo 2", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif`;
      g.lineWidth = size * 0.16;
      g.strokeStyle = '#17407f';
      g.strokeText(str, x, y);
      g.fillStyle = fillStyle;
      g.fillText(str, x, y);
    };
    text(`${t(this.ui.lang, 'title1')} ${t(this.ui.lang, 'title2')}`, W / 2, 190, 120, '#ffffff');
    text(Math.floor(o.score).toLocaleString('en-US').replace(/,/g, ' '), W / 2, H - 430, 210, '#ffd54d');
    text(`${Math.floor(o.distance)} ${t(this.ui.lang, 'meters')}  ·  ${o.deliveries} ${t(this.ui.lang, 'deliveries')}`, W / 2, H - 300, 64, '#ffffff');
    text(t(this.ui.lang, 'studio'), W / 2, H - 130, 48, '#ffffff');
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'));
    if (blob) await this.deliver(blob, 'snow-courier.png');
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
      // a score sample every half second finds the best moment of the run for a clip
      if (g.steps - (this.samples[this.samples.length - 1]?.[0] ?? 0) >= 60) this.samples.push([g.steps, g.score]);
    } else if (this.phase === 'replay') {
      this.stepClip(dt);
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
    this.drone.update(g, this.phase === 'paused' ? 0 : dt, this.time);
    this.companion.update(g, this.phase === 'paused' ? 0 : dt, this.time, this.phase === 'playing' || this.phase === 'replay');
    this.hazards.sync(g, this.time);
    this.player.update(g, this.phase === 'paused' ? 0 : dt, this.time, this.fx);
    this.updateTrail(g);
    this.cam.biasTarget = this.kerbLean(g);
    this.cam.update(g, this.phase === 'paused' ? 0 : dt, this.stage.baseFov, this.player.anchor.position);
    this.atmosphere.update(g.p.s);
    this.headlight.update(this.player.anchor, Math.max(this.atmosphere.night * 0.95, this.atmosphere.tunnel * 0.9) * (this.phase === 'menu' ? 0 : 1));
    this.stage.followSun(g.p.x * 0.5, -6);
    this.stage.sky.update(this.phase === 'paused' ? 0 : dt, this.stage.camera.position);
    this.snow.update(this.time, g.p.s);
    this.drift.update(this.time, g.p.s);
    this.sceneTimer -= dt;
    if (this.sceneTimer <= 0) {
      this.sceneTimer = 0.25;
      this.announceZone(g.p.s);
      const place = this.env.themeAt(Math.floor(g.p.s / CFG.track.chunkLength));
      this.audio.setScene({
        night: this.atmosphere.night,
        downtown: place === 'downtown',
        place,
        tunnel: this.atmosphere.tunnel,
        storm: this.atmosphere.storm,
        speed: g.speed,
        intensity: Math.min(1, Math.max(0, (g.mult - 1) / 3) + (g.power.turbo > 0 ? 0.6 : 0)),
        playing: this.phase === 'playing',
      });
      if (this.phase === 'playing') this.announceObstacles(g);
    }

    if (this.phase === 'playing') {
      this.audio.setEngine(g.speed, true, g.p.grounded, g.onIce);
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

    if (render) {
      const f = this.stage.frame;
      f.time = this.time;
      f.speed = this.phase === 'playing' || this.phase === 'replay' ? Math.max(0, Math.min(1, (g.speed - 22) / 18)) : 0;
      f.calm = this.profile.settings.reduceMotion;
      this.stage.render();
    }
    this.measure(dt);
  }

  /** The shot leans towards the kerb when the shop (empty-handed) or the customer (carrying) is close, so the hand-over is in view. */
  private kerbLean(g: Game): number {
    for (const s of g.stops) {
      if (s.done) continue;
      if (s.kind === 'shop' ? g.order : !g.order) continue;
      const dz = s.s - g.p.s;
      if (dz > -6 && dz < 26) return s.side * 1.5;
    }
    return 0;
  }

  /** The marks in the snow: what the road is made of decides how they look, the scene's light how bright. */
  private updateTrail(g: Game): void {
    const theme = this.env.themeAt(Math.floor(g.p.s / CFG.track.chunkLength));
    const kind: TrailKind = this.atmosphere.tunnel > 0.5 ? 'dry' : g.onIce ? 'ice' : theme === 'village' || theme === 'lake' ? 'snow' : 'slush';
    this.trail.setVehicle(SKINS[this.profile.skin]?.vehicle ?? 'scooter');
    this.trail.update(g, kind, 1 - 0.5 * this.atmosphere.night - 0.35 * this.atmosphere.tunnel);
  }

  /** Names a new scenery zone (frozen lake, harbour) and the mountain tunnel as the rider reaches them. */
  private announceZone(s: number): void {
    if (this.phase !== 'playing') return;
    const theme = this.env.themeAt(Math.floor(s / CFG.track.chunkLength));
    if (theme !== this.lastTheme) {
      if (this.lastTheme !== '' && (theme === 'lake' || theme === 'harbor')) this.ui.pop(theme === 'lake' ? 'zoneLake' : 'zoneHarbor', '', 'blue');
      this.lastTheme = theme;
    }
    const inTunnel = this.atmosphere.tunnel > 0.5;
    if (inTunnel && !this.wasTunnel) this.ui.pop('zoneTunnel', '', 'orange');
    this.wasTunnel = inTunnel;
  }

  /** Obstacles that make a noise as you come up to them (a dog barks, a car honks, the plough rumbles): once each, panned to their side. */
  private heard = new Set<number>();
  private announceObstacles(g: Game): void {
    for (const o of g.obstacles) {
      if (o.smashed !== undefined) continue;
      const ahead = o.s - g.p.s;
      if (ahead < 14 || this.heard.has(o.id)) continue;
      const range = o.kind === 'plow' ? 80 : o.kind === 'crosscar' ? 58 : o.kind === 'dog' ? 52 : 0;
      if (!range || ahead > range) continue;
      this.heard.add(o.id);
      const pan = (o.nx ?? o.x) / 6;
      if (o.kind === 'dog') this.audio.dogBark(pan);
      else if (o.kind === 'crosscar') this.audio.carHorn(pan);
      else this.audio.plowHorn(pan);
    }
    if (this.heard.size > 60) for (const id of this.heard) if (!g.obstacles.some((o) => o.id === id)) this.heard.delete(id);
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
          this.cam.addShake(e.big ? 0.8 : 0.4);
          this.puff(g.p.x, e.big ? 40 : 22);
          haptic(e.big ? 'heavy' : 'medium');
          if (e.big) this.ui.pop('popMega', '', 'gold');
          break;
        case 'pickup':
          this.audio.pickup();
          this.ui.toast('orderTaken', e.order.kind === 'normal' ? t(this.ui.lang, `item${e.order.item}` as StrKey) : t(this.ui.lang, e.order.kind === 'fragile' ? 'hintFragile' : e.order.kind === 'hot' ? 'hintHot' : 'hintBundle'));
          haptic('medium');
          this.cam.addShake(0.15);
          this.stops.pickupFlight(e.stop, g, this.time);
          this.burst(laneX(e.stop.lane), 0.9, -(e.stop.s - g.p.s), 0xffd54d, 20, 5);
          break;
        case 'deliver':
          this.audio.deliver();
          this.ui.toast(e.kind === 'hot' && e.late ? 'popCold' : 'delivered', [starString(deliveryStars(e)), `+${e.reward}`, e.tip > 0 ? `+${e.tip} ${t(this.ui.lang, 'tip')}` : '', e.extra > 0 ? `+${e.extra} ${t(this.ui.lang, 'careful')}` : ''].filter(Boolean).join('  ·  '));
          haptic('success');
          this.confetti(e.stop.side * CUSTOMER_X, 2.2, -(e.stop.s - g.p.s));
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
          this.ui.pop(e.left > 0 ? 'popShieldHit' : 'popShield', e.left > 0 ? `×${e.left}` : '', 'blue');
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
          if (this.phase === 'replay') this.crashFx();
          else this.onCrash();
          break;
        case 'revive':
          if (this.phase === 'replay') {
            this.player.reset();
    this.trail.reset();
            this.fx.clear();
            this.audio.power();
          }
          break;
        case 'jostle':
          this.audio.jostle();
          haptic('light');
          this.ui.pop('popJostle', '♥'.repeat(Math.max(0, e.hearts)), 'blue');
          break;
        case 'droneIn':
          this.audio.droneIn();
          this.ui.pop('popDrone', '', 'orange');
          break;
        case 'droneWarn':
          this.audio.droneWarn();
          haptic('light');
          break;
        case 'droneStrike': {
          const x = laneX(e.lane);
          this.audio.droneBomb(e.hit);
          this.burst(x, 0.5, -2.4, e.hit ? 0xff5a3a : 0xffd54d, e.hit ? 36 : 22, e.hit ? 8 : 6);
          if (e.hit) {
            this.cam.addShake(0.7);
            haptic('heavy');
            this.ui.pop('popDroneHit', '', 'orange');
          } else if (!e.absorbed) this.ui.pop('popDroneDodge', '', 'green');
          break;
        }
        case 'droneEnd':
          this.audio.droneEnd(e.escaped);
          if (e.escaped) {
            this.ui.pop('popDroneWin', `+${e.points}  +${e.coins}`, 'green');
            haptic('success');
            if (this.phase === 'playing') {
              this.addGift();
              saveProfile(this.profile);
              this.ui.pop('giftEarned', '', 'gold');
            }
          }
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
      order: g.order ? { item: g.order.item, kind: g.order.kind, hearts: g.order.hearts, left: g.order.left } : null,
      shieldCharges: g.power.shield > 0 ? g.shieldCharges : 0,
      droneWarn: g.drone?.phase === 'warn',
      goalDist: g.goalDistance,
      shopSide: !g.order && shop ? shop.side : 0,
      orderTime: g.orderTimeLeft,
      power: {
        magnet: g.power.magnet / g.tune.magnetTime,
        shield: g.power.shield / CFG.power.shieldMax,
        turbo: g.power.turbo / g.tune.turboTime,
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
    this.stats.drawCalls = this.stage.drawCalls;
    this.stats.triangles = this.stage.triangles;
    this.stats.quality = this.quality;
  }

  /** Localised string helper for tests / debug overlays. */
  text(key: Parameters<typeof t>[1]): string {
    return t(this.ui.lang, key);
  }
}
