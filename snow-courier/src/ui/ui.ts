import { detectLang, t, type Lang, type StrKey } from '../i18n';
import { COIN_ICON, itemIcon, powerIcon, SHOP_ICON, TROPHY_ICON } from './icons';
import type { BoardEntry } from '../leaderboard';

export interface UiHandlers {
  onPlay(): void;
  onPause(): void;
  onResume(): void;
  onRestart(): void;
  onHome(): void;
  onToggleSound(): boolean;
  onToggleLang(): Lang;
  /** Garage: what is for sale and what the player has, and a tap on an outfit. */
  garage(): GarageState;
  missions(): MissionsView;
  pickSkin(i: number): 'equipped' | 'bought' | 'poor';
  /** The garage sheet opened or closed (the 3D rider moves up to stay visible). */
  onGarage(open: boolean): void;
  onSkipTutorial(): void;
  /** Watch an ad to double this run's gold: resolves with the extra gold (0 if the ad was not completed). */
  onDouble(): Promise<number>;
  board(): BoardEntry[];
}

export interface MissionsView {
  daily: { text: string; value: number; target: number; reward: number; done: boolean }[];
  ach: { name: string; cur: number; target: number; reward: number; unlocked: boolean }[];
}

export interface GarageState {
  wallet: number;
  owned: number[];
  skin: number;
  skins: { price: number; colors: [number, number, number] }[];
}

export interface GameOverData {
  distance: number;
  coins: number;
  deliveries: number;
  score: number;
  best: number;
  record: boolean;
  /** Place on the local board (0 = best), if it made the top ten. */
  rank: number | null;
  /** Offer "double the gold" (a rewarded ad)? */
  canDouble: boolean;
  /** Missions completed and achievements unlocked by this run, and the gold they paid. */
  rewards: { lines: string[]; gold: number };
}

export interface HudState {
  score: number;
  distance: number;
  coins: number;
  /** 0..1 along the current leg (to the next shop, or to the customer). */
  progress: number;
  /** The order being carried, if any. */
  order: { item: number } | null;
  /** Metres to the next goal (customer or shop). */
  goalDist: number;
  /** Side of the next shop when known: -1 left, 1 right, 0 unknown. */
  shopSide: number;
  /** Tip time left (1 → 0) while carrying an order. */
  orderTime: number;
  /** Remaining fraction (0..1, 0 = inactive) of each power-up. */
  power: { magnet: number; shield: number; turbo: number };
  /** Combo count, multiplier and the fraction of the combo window left. */
  combo: { count: number; mult: number; frac: number };
}

const COIN_SVG = `<span class="coin-ico" aria-hidden="true"><i></i></span>`;

const fmt = (n: number): string => Math.floor(n).toLocaleString('en-US').replace(/,/g, ' ');

/** All DOM overlays: loader, menu, HUD, pause, game over. Pure DOM + CSS, no framework. */
export class Ui {
  lang: Lang;
  private root: HTMLElement;
  private el: Record<string, HTMLElement> = {};
  private toastTimer = 0;
  private hintTimer = 0;
  private lastCoins = -1;

  constructor(root: HTMLElement, private h: UiHandlers, lang?: Lang) {
    this.root = root;
    this.lang = lang ?? detectLang();
    root.innerHTML = this.template();
    root.querySelectorAll<HTMLElement>('[id]').forEach((e) => (this.el[e.id] = e));
    this.bind();
    this.applyLang();
  }

  private template(): string {
    return `
<div id="loader" class="screen show">
  <div class="logo"><span class="l1" data-t="title1"></span><span class="l2" data-t="title2"></span></div>
  <div class="loadbar"><div id="loadfill"></div></div>
  <div class="small" data-t="loading"></div>
</div>

<div id="menu" class="screen">
  <div class="menu-top">
    <button id="btnSound" class="btn round" aria-label="sound"><span class="ico ico-sound"></span></button>
    <button id="btnBoard" class="btn round" aria-label="leaderboard"><span class="wico big">${TROPHY_ICON}</span></button>
    <button id="btnLang" class="btn round txt" aria-label="language">TR</button>
  </div>
  <div class="logo big"><span class="l1" data-t="title1"></span><span class="l2" data-t="title2"></span></div>
  <div class="tagline" data-t="tagline"></div>
  <div class="menu-bottom">
    <button id="btnPlay" class="btn primary huge"><span data-t="play"></span></button>
    <div class="row2"><button id="btnMissions" class="btn secondary"><span data-t="missions"></span></button><button id="btnGarage" class="btn secondary"><span data-t="garage"></span></button></div>
    <div class="pills"><div class="bestpill"><span data-t="best"></span> <b id="menuBest">0</b></div><div class="bestpill"><span class="wico">${COIN_ICON}</span> <b id="menuWallet">0</b></div></div>
    <div class="studio" data-t="studio"></div>
  </div>
</div>

<div id="hud" class="screen hud">
  <div class="hud-top">
    <button id="btnPause" class="btn pause" aria-label="pause"><i></i><i></i></button>
    <div class="progress"><div class="track"><div id="progFill" class="fill"></div><div id="progMarker" class="marker"></div></div><div id="flagFinish" class="flag"></div><div id="flagShop" class="flag shopflag">${SHOP_ICON}</div></div>
    <div id="coinPill" class="pill">${COIN_SVG}<b id="hudCoins">0</b></div>
  </div>
  <div class="hud-score"><div id="hudScore" class="score">0</div><div id="hudDist" class="dist">0 m</div></div>
  <div id="powers" class="powers">
    <div class="power" data-k="turbo"><span class="pico">${powerIcon('turbo')}</span></div>
    <div class="power" data-k="shield"><span class="pico">${powerIcon('shield')}</span></div>
    <div class="power" data-k="magnet"><span class="pico">${powerIcon('magnet')}</span></div>
  </div>
  <div id="combo" class="combo"><b id="comboMult">×2</b><span data-t="popCombo"></span><i><u id="comboBar"></u></i></div>
  <div id="pops" class="pops"></div>
  <div id="order" class="order"><span id="orderIcon" class="oicon"></span><span id="orderText"></span><b id="orderDist"></b><i class="obar"><u id="orderBar"></u></i></div>
  <div id="tutorial" class="tutorial"><span id="tutText"></span><button id="btnSkipTut" class="btn tiny"><span data-t="skip"></span></button></div>
  <div id="toast" class="toast"></div>
  <div id="hint" class="hint">
    <div class="hint-row"><span class="arrow">⇄</span><span data-t="hintMove"></span></div>
    <div class="hint-row"><span class="arrow">⇡</span><span data-t="hintJump"></span></div>
    <div class="hint-row"><span class="arrow">⇣</span><span data-t="hintDuck"></span></div>
    <div class="hint-row shop"><span class="arrow shopic">${SHOP_ICON}</span><span data-t="hintOrder"></span></div>
  </div>
</div>

<div id="garage" class="screen modal sheetwrap">
  <div class="card sheet">
    <div class="sheet-head"><h2 data-t="garage"></h2><div class="wallet"><span class="wico">${COIN_ICON}</span><b id="walletAmt">0</b></div></div>
    <div id="skinGrid" class="skins"></div>
    <button id="btnGarageClose" class="btn ghost wide"><span data-t="close"></span></button>
  </div>
</div>

<div id="missionsSheet" class="screen modal sheetwrap">
  <div class="card sheet tall">
    <div class="sheet-head"><h2 data-t="missions"></h2></div>
    <div id="missionList" class="mlist"></div>
    <button id="btnMissionsClose" class="btn ghost wide"><span data-t="close"></span></button>
  </div>
</div>

<div id="boardSheet" class="screen modal sheetwrap">
  <div class="card sheet tall">
    <div class="sheet-head"><h2 data-t="board"></h2></div>
    <div id="boardList" class="mlist"></div>
    <button id="btnBoardClose" class="btn ghost wide"><span data-t="close"></span></button>
  </div>
</div>

<div id="revive" class="screen modal">
  <div class="card revive">
    <h2 data-t="reviveTitle"></h2>
    <div id="reviveRing" class="ring"><b id="reviveCount">5</b></div>
    <button id="btnRevive" class="btn primary wide ad"><span class="adplay">▶</span> <span data-t="reviveWatch"></span></button>
    <button id="btnNoRevive" class="btn ghost wide"><span data-t="reviveNo"></span></button>
  </div>
</div>

<div id="adOverlay" class="screen modal adscreen">
  <div class="card adcard">
    <div class="adtag" data-t="adLabel"></div>
    <div class="adart"><span>🎁</span></div>
    <div id="adCount" class="adcount">4</div>
    <div class="adbar"><u id="adBar"></u></div>
    <button id="btnAdClaim" class="btn primary wide" style="display:none"><span data-t="claim"></span></button>
    <button id="btnAdClose" class="btn tiny">✕</button>
  </div>
</div>

<div id="pause" class="screen modal">
  <div class="card">
    <h2 data-t="paused"></h2>
    <button id="btnResume" class="btn primary wide"><span data-t="resume"></span></button>
    <button id="btnRestart" class="btn secondary wide"><span data-t="restart"></span></button>
    <button id="btnHomeP" class="btn ghost wide"><span data-t="home"></span></button>
  </div>
</div>

<div id="over" class="screen modal">
  <div class="card over">
    <h2 data-t="gameOver"></h2>
    <div id="newBest" class="newbest"><span data-t="newBest"></span></div>
    <div id="oRank" class="rankline"></div>
    <div id="oRewards" class="rewards"></div>
    <div class="stats">
      <div class="stat"><span data-t="distance"></span><b id="oDist">0</b></div>
      <div class="stat"><span data-t="coins"></span><b id="oCoins">0</b></div>
      <div class="stat"><span data-t="deliveries"></span><b id="oDeliv">0</b></div>
      <div class="stat total"><span data-t="score"></span><b id="oScore">0</b></div>
      <div class="stat sub"><span data-t="best"></span><b id="oBest">0</b></div>
    </div>
    <button id="btnDouble" class="btn secondary wide ad"><span class="adplay">▶</span> <span data-t="double"></span> <b id="doubleAmt"></b></button>
    <button id="btnRetry" class="btn primary wide"><span data-t="retry"></span></button>
    <button id="btnHomeO" class="btn ghost wide"><span data-t="home"></span></button>
  </div>
</div>
<div id="vignette"></div>
<div id="speedfx"></div>`;
  }

  private bind(): void {
    const tap = (id: string, fn: () => void): void => {
      this.el[id].addEventListener('click', (e) => {
        e.stopPropagation();
        (document.activeElement as HTMLElement | null)?.blur?.(); // Space / Enter belong to the game, not a focused button
        fn();
      });
      // stop swipe detection and the page scroll rubber band from seeing UI taps
      this.el[id].addEventListener('pointerdown', (e) => e.stopPropagation());
    };
    tap('btnPlay', () => this.h.onPlay());
    tap('btnGarage', () => this.openGarage());
    tap('btnMissions', () => this.openMissions());
    tap('btnBoard', () => this.openBoard());
    tap('btnBoardClose', () => this.show('boardSheet', false));
    tap('btnDouble', () => void this.doDouble());
    tap('btnSkipTut', () => this.h.onSkipTutorial());
    tap('btnMissionsClose', () => this.show('missionsSheet', false));
    tap('btnGarageClose', () => this.closeGarage());
    tap('btnPause', () => this.h.onPause());
    tap('btnResume', () => this.h.onResume());
    tap('btnRestart', () => this.h.onRestart());
    tap('btnRetry', () => this.h.onRestart());
    tap('btnHomeP', () => this.h.onHome());
    tap('btnHomeO', () => this.h.onHome());
    tap('btnSound', () => this.setSoundIcon(this.h.onToggleSound()));
    tap('btnLang', () => {
      this.lang = this.h.onToggleLang();
      this.applyLang();
    });
  }

  applyLang(): void {
    this.root.querySelectorAll<HTMLElement>('[data-t]').forEach((n) => {
      n.textContent = t(this.lang, n.dataset.t as StrKey);
    });
    this.el.btnLang.textContent = this.lang.toUpperCase();
    document.documentElement.lang = this.lang;
  }

  setSoundIcon(on: boolean): void {
    this.el.btnSound.classList.toggle('off', !on);
  }

  setLoading(p: number): void {
    this.el.loadfill.style.width = `${Math.round(p * 100)}%`;
  }

  show(id: string, on: boolean): void {
    this.el[id].classList.toggle('show', on);
  }

  hideLoader(): void {
    this.show('loader', false);
  }

  setWallet(n: number): void {
    this.el.menuWallet.textContent = fmt(n);
    this.el.walletAmt.textContent = fmt(n);
  }

  showMenu(best: number, wallet = 0): void {
    this.el.menuBest.textContent = fmt(best);
    this.setWallet(wallet);
    this.show('menu', true);
    this.show('hud', false);
    this.show('pause', false);
    this.show('over', false);
  }

  showHud(): void {
    this.show('menu', false);
    this.show('over', false);
    this.show('pause', false);
    this.show('hud', true);
    this.lastCoins = -1;
  }

  showPause(on: boolean): void {
    this.show('pause', on);
  }

  showGameOver(d: GameOverData): void {
    this.el.oDist.textContent = `${fmt(d.distance)} ${t(this.lang, 'meters')}`;
    this.el.oCoins.textContent = fmt(d.coins);
    this.el.oDeliv.textContent = fmt(d.deliveries);
    this.el.oScore.textContent = fmt(d.score);
    this.el.oBest.textContent = fmt(d.best);
    this.el.newBest.classList.toggle('on', d.record);
    this.el.btnDouble.style.display = d.canDouble && d.coins > 0 ? '' : 'none';
    this.el.btnDouble.classList.remove('used');
    this.el.doubleAmt.textContent = `+${fmt(d.coins)}`;
    this.doubleCoins = d.coins;
    this.el.oRank.textContent = d.rank === null ? '' : `${t(this.lang, 'rank')}: #${d.rank + 1}`;
    const rw = this.el.oRewards;
    rw.textContent = '';
    rw.classList.toggle('on', d.rewards.lines.length > 0);
    for (const line of d.rewards.lines) {
      const row = document.createElement('div');
      row.textContent = line;
      rw.appendChild(row);
    }
    if (d.rewards.gold > 0) {
      const g = document.createElement('b');
      g.innerHTML = `<span class="wico">${COIN_ICON}</span>+${fmt(d.rewards.gold)}`;
      rw.appendChild(g);
    }
    this.show('over', true);
    this.show('hud', false);
  }

  updateHud(s: HudState): void {
    this.el.hudScore.textContent = fmt(s.score);
    this.el.hudDist.textContent = `${fmt(s.distance)} ${t(this.lang, 'meters')}`;
    if (s.coins !== this.lastCoins) {
      if (this.lastCoins >= 0) {
        this.el.coinPill.classList.remove('bump');
        void this.el.coinPill.offsetWidth; // restart the animation
        this.el.coinPill.classList.add('bump');
      }
      this.el.hudCoins.textContent = fmt(s.coins);
      this.lastCoins = s.coins;
    }
    const pct = `${(s.progress * 100).toFixed(1)}%`;
    this.el.progFill.style.width = pct;
    this.el.progMarker.style.left = pct;

    for (const el of this.el.powers.children) {
      const k = (el as HTMLElement).dataset.k as 'magnet' | 'shield' | 'turbo';
      const f = s.power[k];
      (el as HTMLElement).classList.toggle('on', f > 0);
      (el as HTMLElement).style.setProperty('--f', `${Math.round(f * 100)}%`);
    }
    const showCombo = s.combo.count >= 3;
    this.el.combo.classList.toggle('on', showCombo);
    if (showCombo) {
      this.el.comboMult.textContent = s.combo.mult >= 2 ? `×${s.combo.mult}` : String(s.combo.count);
      this.el.comboBar.style.width = `${Math.round(s.combo.frac * 100)}%`;
      this.el.combo.dataset.m = String(s.combo.mult);
    }

    // The goal chip: what to do next and how far it is.
    const carrying = s.order !== null;
    const chip = this.el.order;
    chip.classList.toggle('carrying', carrying);
    this.el.progFill.classList.toggle('carrying', carrying);
    this.el.flagFinish.style.display = carrying ? '' : 'none';
    this.el.flagShop.style.display = carrying ? 'none' : '';
    const sig = carrying ? `c${s.order!.item}` : 's';
    if (chip.dataset.sig !== sig) {
      chip.dataset.sig = sig;
      this.el.orderIcon.innerHTML = carrying ? itemIcon(s.order!.item) : SHOP_ICON;
    }
    const name = carrying ? t(this.lang, `item${s.order!.item}` as StrKey) : t(this.lang, 'findShop');
    const arrow = !carrying && s.shopSide !== 0 ? (s.shopSide < 0 ? '←' : '→') : '';
    this.el.orderBar.style.width = carrying ? `${Math.round(s.orderTime * 100)}%` : '0%';
    chip.classList.toggle('late', carrying && s.orderTime <= 0);
    chip.classList.toggle('rush', carrying && s.orderTime > 0 && s.orderTime < 0.25);
    this.el.orderText.textContent = name;
    this.el.orderDist.textContent = `${arrow} ${fmt(s.goalDist)} ${t(this.lang, 'meters')}`.trim();
  }

  toast(key: StrKey, sub?: string): void {
    const el = this.el.toast;
    el.textContent = t(this.lang, key);
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      el.appendChild(small);
    }
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('on'), 1800);
  }

  /** A short floating line of feedback ("CLOSE CALL! +25"). */
  pop(key: StrKey, sub: string, tone: 'gold' | 'blue' | 'orange' | 'green' = 'gold'): void {
    const host = this.el.pops;
    const el = document.createElement('div');
    el.className = `pop ${tone}`;
    el.textContent = t(this.lang, key);
    if (sub) {
      const b = document.createElement('b');
      b.textContent = sub;
      el.appendChild(b);
    }
    host.appendChild(el);
    while (host.children.length > 3) host.firstElementChild?.remove();
    window.setTimeout(() => el.remove(), 1300);
  }

  private doubleCoins = 0;

  private async doDouble(): Promise<void> {
    const btn = this.el.btnDouble;
    if (btn.classList.contains('used') || btn.classList.contains('busy')) return;
    btn.classList.add('busy');
    const extra = await this.h.onDouble();
    btn.classList.remove('busy');
    if (extra > 0) {
      btn.classList.add('used');
      this.el.doubleAmt.textContent = '✓';
      this.el.oCoins.textContent = `${fmt(this.doubleCoins)} → ${fmt(this.doubleCoins * 2)}`;
    }
  }

  /** The second-chance offer after a crash. Resolves true if the player accepts in time. */
  reviveOffer(seconds: number): Promise<boolean> {
    return new Promise((resolve) => {
      const ring = this.el.reviveRing;
      const count = this.el.reviveCount;
      const start = performance.now();
      let done = false;
      const finish = (v: boolean): void => {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        this.show('revive', false);
        resolve(v);
      };
      const timer = window.setInterval(() => {
        const left = seconds - (performance.now() - start) / 1000;
        ring.style.setProperty('--f', `${Math.max(0, (left / seconds) * 100).toFixed(1)}%`);
        count.textContent = String(Math.max(0, Math.ceil(left)));
        if (left <= 0) finish(false);
      }, 80);
      this.el.btnRevive.onclick = (e) => {
        e.stopPropagation();
        finish(true);
      };
      this.el.btnNoRevive.onclick = (e) => {
        e.stopPropagation();
        finish(false);
      };
      for (const id of ['btnRevive', 'btnNoRevive']) this.el[id].onpointerdown = (e) => e.stopPropagation();
      ring.style.setProperty('--f', '100%');
      count.textContent = String(Math.ceil(seconds));
      this.show('over', false);
      this.show('revive', true);
    });
  }

  /** A clearly labelled test ad for browsers and demos. Resolves true if it played to the end and was claimed. */
  playTestAd(ms: number): Promise<boolean> {
    return new Promise((resolve) => {
      const overlay = this.el.adOverlay;
      const start = performance.now();
      let done = false;
      const claim = this.el.btnAdClaim;
      const close = this.el.btnAdClose;
      claim.style.display = 'none';
      close.style.display = 'none';
      const finish = (v: boolean): void => {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        window.clearTimeout(closeTimer);
        overlay.classList.remove('show');
        resolve(v);
      };
      const timer = window.setInterval(() => {
        const el = performance.now() - start;
        const left = Math.max(0, (ms - el) / 1000);
        this.el.adBar.style.width = `${Math.min(100, (el / ms) * 100).toFixed(1)}%`;
        this.el.adCount.textContent = left > 0 ? String(Math.ceil(left)) : '';
        if (left <= 0) {
          window.clearInterval(timer);
          claim.style.display = '';
          close.style.display = 'none';
        }
      }, 60);
      const closeTimer = window.setTimeout(() => (close.style.display = ''), Math.min(1500, ms / 2));
      claim.onclick = (e) => {
        e.stopPropagation();
        finish(true);
      };
      close.onclick = (e) => {
        e.stopPropagation();
        finish(false);
      };
      for (const b of [claim, close]) b.onpointerdown = (e) => e.stopPropagation();
      this.el.adBar.style.width = '0%';
      this.el.adCount.textContent = String(Math.ceil(ms / 1000));
      overlay.classList.add('show');
    });
  }

  private openBoard(): void {
    const list = this.el.boardList;
    list.textContent = '';
    const rows = this.h.board();
    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mrow';
      empty.textContent = t(this.lang, 'noRuns');
      list.appendChild(empty);
    }
    rows.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = `brow${i === 0 ? ' first' : ''}`;
      const rank = document.createElement('b');
      rank.textContent = `#${i + 1}`;
      const score = document.createElement('span');
      score.className = 'bscore';
      score.textContent = fmt(r.score);
      const meta = document.createElement('em');
      meta.textContent = `${fmt(r.distance)} ${t(this.lang, 'meters')} · ${r.deliveries} · ${r.day}`;
      row.append(rank, score, meta);
      list.appendChild(row);
    });
    this.show('boardSheet', true);
  }

  private openMissions(): void {
    const v = this.h.missions();
    const list = this.el.missionList;
    list.textContent = '';
    const head = (key: StrKey): void => {
      const h = document.createElement('h3');
      h.textContent = t(this.lang, key);
      list.appendChild(h);
    };
    const row = (text: string, cur: number, target: number, reward: number, done: boolean): void => {
      const r = document.createElement('div');
      r.className = `mrow${done ? ' done' : ''}`;
      const top = document.createElement('div');
      top.className = 'mtop';
      const label = document.createElement('span');
      label.textContent = text;
      const gold = document.createElement('b');
      gold.innerHTML = done ? '✓' : `<span class="wico">${COIN_ICON}</span>${fmt(reward)}`;
      top.append(label, gold);
      const bar = document.createElement('i');
      const fill = document.createElement('u');
      fill.style.width = `${Math.round(Math.min(1, cur / target) * 100)}%`;
      bar.appendChild(fill);
      const num = document.createElement('em');
      num.textContent = `${fmt(Math.min(cur, target))} / ${fmt(target)}`;
      r.append(top, bar, num);
      list.appendChild(r);
    };
    head('daily');
    for (const m of v.daily) row(m.text, m.value, m.target, m.reward, m.done);
    head('achievements');
    for (const a of v.ach) row(a.name, a.cur, a.target, a.reward, a.unlocked);
    this.show('missionsSheet', true);
  }

  private openGarage(): void {
    this.renderGarage();
    this.show('garage', true);
    this.el.menu.classList.add('garage-open');
    this.h.onGarage(true);
  }

  private closeGarage(): void {
    this.show('garage', false);
    this.el.menu.classList.remove('garage-open');
    this.h.onGarage(false);
  }

  private renderGarage(): void {
    const g = this.h.garage();
    this.el.walletAmt.textContent = fmt(g.wallet);
    const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
    const grid = this.el.skinGrid;
    grid.textContent = '';
    g.skins.forEach((sk, i) => {
      const owned = g.owned.includes(i);
      const card = document.createElement('button');
      card.className = `skin${i === g.skin ? ' sel' : ''}${owned ? '' : ' locked'}`;
      card.dataset.ui = '1';
      const sw = document.createElement('span');
      sw.className = 'sw';
      for (const c of sk.colors) {
        const d = document.createElement('i');
        d.style.background = hex(c);
        sw.appendChild(d);
      }
      const nm = document.createElement('span');
      nm.className = 'nm';
      nm.textContent = t(this.lang, `skin${i}` as StrKey);
      const st = document.createElement('span');
      st.className = 'st';
      if (i === g.skin) st.textContent = t(this.lang, 'equipped');
      else if (owned) st.textContent = t(this.lang, 'equip');
      else st.innerHTML = `<span class="wico">${COIN_ICON}</span>${fmt(sk.price)}`;
      card.append(sw, nm, st);
      card.addEventListener('pointerdown', (e) => e.stopPropagation());
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = this.h.pickSkin(i);
        this.renderGarage();
        if (r === 'poor') {
          const again = this.el.skinGrid.children[i] as HTMLElement;
          again.classList.add('shake');
          this.pop('tooPoor', '', 'orange');
        }
      });
      grid.appendChild(card);
    });
  }

  /** The guided-run banner: the instruction for the current lesson, or hidden when `key` is null. */
  setTutorial(key: StrKey | null): void {
    const el = this.el.tutorial;
    el.classList.toggle('on', key !== null);
    if (key) {
      this.el.tutText.textContent = t(this.lang, key);
      el.classList.remove('pulse');
      void el.offsetWidth;
      el.classList.add('pulse');
    }
  }

  clearToast(): void {
    window.clearTimeout(this.toastTimer);
    this.el.toast.classList.remove('on');
  }

  showHint(ms = 3800): void {
    const el = this.el.hint;
    el.classList.add('on');
    window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => el.classList.remove('on'), ms);
  }

  hideHint(): void {
    window.clearTimeout(this.hintTimer);
    this.el.hint.classList.remove('on');
  }

  setSpeedFx(k: number): void {
    this.el.speedfx.style.opacity = String(Math.max(0, Math.min(1, k)).toFixed(2));
  }
}
