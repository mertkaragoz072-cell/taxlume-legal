// Pure game logic for production, stock and gold. No DOM or canvas here, so it can be unit-tested in Node.
import { cleanName } from './profile.js';
import { INGREDIENTS, PRODUCTS, STATIONS, MARKET, UPGRADES, SALES, LIFE } from '../data/economy.js';

const fmtGold = (n) => n.toLocaleString('tr-TR');

/** Lifetime counters that quests read. Persisted with the rest of the game state. */
export function blankStats(productsDef) {
  const per = () => Object.fromEntries(Object.keys(productsDef).map((id) => [id, 0]));
  return { produced: per(), sold: per(), producedTotal: 0, soldTotal: 0, marketPurchases: 0, upgradesBought: 0, researchBought: 0, explorationsDone: 0, buildingsOpened: 0, buildingUpgrades: 0, goldSpent: 0, goldEarned: 0, shopBought: 0, bestCombo: 0, favoritesServed: 0, playSec: 0, handMade: 0, served: 0 };
}

export class Game {
  /**
   * @param {{gold:number}} player   shared player object (its `gold` is read and written here)
   * @param {{ingredients?:object, products?:object, stations?:object}} [data]  override tables (used by tests)
   * @param {() => number} [clock]   wall-clock milliseconds (Date.now) so progress survives reloads and time away; inject a fake one in tests
   */
  constructor(player, data = {}, clock = () => Date.now()) {
    this.player = player;
    this.initial = { gold: player.gold, gems: player.gems ?? 0 };   // starting values, used by resetState()
    this.ingredientsDef = data.ingredients ?? INGREDIENTS;
    this.productsDef = data.products ?? PRODUCTS;
    this.stationsDef = data.stations ?? STATIONS;
    this.marketDef = data.market ?? MARKET;
    this.upgradesDef = data.upgrades ?? UPGRADES;
    this.sales = data.sales ?? SALES;
    this.stats = blankStats(this.productsDef);
    this.profile = { name: '' };      // the player's own touches (cafe name)
    this.upgrades = Object.fromEntries(Object.keys(this.upgradesDef).map((id) => [id, 0]));   // current level of each upgrade
    this.handledRequests = new Set();   // purchase request ids already applied (guards against a replayed click)
    this.clock = clock;
    this.ingredients = Object.fromEntries(Object.entries(this.ingredientsDef).map(([id, d]) => [id, d.start ?? 0]));
    this.products = Object.fromEntries(Object.entries(this.productsDef).map(([id, d]) => [id, d.start ?? 0]));
    /** station id -> [{ product, startedAt, duration }] while jobs are running (key absent when the station is idle) */
    this.jobs = {};
    /** station id -> [product id] waiting for a free slot (ingredients already taken); see queueProduction */
    this.queue = {};
    this.queueBase = data.queueMax ?? LIFE.queue.max;
    this.chefOn = true;                // the head chef works (the player can send them on a break)
    this.chefAt = 0;
    this.listeners = {};
  }

  /** Places in each machine's line (one more with the gem shop's Uzun Sıra). */
  get queueMax() { return this.queueBase + (this.meta?.has('queue') ? 1 : 0); }

  // ---- events ---------------------------------------------------------------------------------
  on(event, fn) { (this.listeners[event] ??= []).push(fn); return () => { this.listeners[event] = this.listeners[event].filter((f) => f !== fn); }; }
  emit(event, payload) { for (const fn of this.listeners[event] ?? []) fn(payload); }

  get gold() { return this.player.gold; }

  /**
   * The ONE place gold is paid out (café upgrades, ingredients, town, research, shop all call it): refuses what the player cannot afford and
   * counts the lifetime gold spent (stage conditions read it). Returns true when the gold was taken.
   */
  spend(amount, label = '') {
    if (!Number.isFinite(amount) || amount < 0 || this.player.gold < amount) return false;
    this.player.gold -= amount;
    this.stats.goldSpent += amount;
    if (amount > 0) this.record(-amount, 'spend', label);
    return true;
  }

  /**
   * The ONE place gold is paid in: sales, tips, showcase sales, ingredient refunds, quest / daily / exploration / level / stage rewards.
   * Whole, finite, positive amounts only (anything else is ignored), counted in stats.goldEarned and written to the ledger. Returns what was paid.
   */
  earn(amount, source = 'other', label = '') {
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) return 0;
    amount = Math.floor(amount);
    this.player.gold += amount;
    this.stats.goldEarned += amount;
    this.record(amount, source, label);
    return amount;
  }

  /** The last gold movements (newest first, memory only): { t, delta, source, label }. */
  record(delta, source, label) {
    (this.ledger ??= []).unshift({ t: this.clock(), delta, source, label });
    if (this.ledger.length > 40) this.ledger.length = 40;
  }

  /** Adds a product after construction (the Shop registers its recipes this way): stock, statistics and the product table follow. */
  registerProduct(id, def) {
    if (this.productsDef[id]) return;
    this.productsDef = { ...this.productsDef, [id]: def };            // a copy: the shared table of the module is never touched
    this.products[id] = def.start ?? 0;
    this.stats.produced[id] ??= 0;
    this.stats.sold[id] ??= 0;
  }

  /** False for a shop recipe the player has not bought yet (every product is unlocked when there is no shop). */
  isUnlocked(id) { if (this.life?.isSecret(id)) return this.life.discovered.has(id); return !this.shop || this.shop.recipeUnlocked(id); }   // secret recipes: once found at the kitchen counter

  // ---- production -----------------------------------------------------------------------------
  /** Ingredients still missing for one unit of `id`: [{ id, need, have }] (empty when producible). */
  missingFor(id) {
    const def = this.productsDef[id];
    return Object.entries(def.ingredients)
      .filter(([ing, need]) => this.ingredients[ing] < need)
      .map(([ing, need]) => ({ id: ing, need, have: this.ingredients[ing] }));
  }

  /** Running jobs at a station (oldest first). */
  jobsOf(station) { return this.jobs[station] ?? []; }

  /** Seconds left on one job. */
  remainingOf(job) {
    const elapsed = Math.max(0, (this.clock() - job.startedAt) / 1000);   // a clock set backwards never adds time
    return Math.max(0, job.duration - elapsed);
  }

  /** The job at `station` that finishes first, or null when idle. */
  nextJob(station) {
    let best = null;
    for (const j of this.jobsOf(station)) if (!best || this.remainingOf(j) < this.remainingOf(best)) best = j;
    return best;
  }

  /** Seconds until the next job at `station` finishes (0 when idle). */
  remaining(station) { const j = this.nextJob(station); return j ? this.remainingOf(j) : 0; }

  /** 0..1 progress of the job that finishes first at `station` (0 when idle). */
  progress(station) { const j = this.nextJob(station); return j ? 1 - this.remainingOf(j) / j.duration : 0; }

  // ---- upgrades: effects used by the production rules ------------------------------------------
  maxLevel(id) { return this.upgradesDef[id].costs.length; }
  /** Effect value of an upgrade at its current level (capacity, time multiplier, ...). */
  effect(id) { return this.upgradesDef[id].values[this.upgrades[id]]; }
  /** How many jobs a station can run at the same time. */
  capacity(station) {
    const up = this.stationsDef[station]?.capacityUpgrade;
    return (up ? this.effect(up) : 1) + (this.shop?.capacityBonus(station) ?? 0);    // + the better coffee machines
  }
  /** The most jobs a station could ever run (a save is checked against it). */
  maxCapacity(station) {
    const up = this.stationsDef[station]?.capacityUpgrade;
    return (up ? Math.max(...this.upgradesDef[up].values) : 1) + (this.shop?.maxCapacityBonus(station) ?? 0);
  }
  /** Production time of a product with the current speed upgrade (seconds). */
  duration(id) { return Math.max(1, Math.round(this.productsDef[id].time * this.effect('productionSpeed') * (1 - this.bonus('productionTime')) * (1 - (this.shop?.speedBonus(this.productsDef[id].station) ?? 0)) * (1 - (this.meta?.bonus('speed') ?? 0)) * 10) / 10); }   // upgrade x research x equipment: three separate sources, each applied once

  // ---- research bonuses (src/game/research.js): each one is applied in exactly one place below -------------------
  /** Current bonus fraction of a research effect (0 when there is no research system or nothing bought). */
  bonus(effect) { return this.research?.bonus(effect) ?? 0; }
  /** Gold earned by one customer order whose base price is `base` (Usta Satıcı). */
  saleIncome(base, id = null) {   // research + the branches opened + town projects + (for a known product) its mastery stars and the season
    const m = this.meta, own = m && id ? m.masteryShare(id) + (m.inSeason(id) ? m.seasonShare() : 0) : 0;
    return Math.round(base * (1 + this.bonus('saleIncome') + (this.branch?.bonus() ?? 0) + (m?.bonus('sale') ?? 0) + own));
  }
  /** Gold value of the ingredients one unit of `id` consumes (from the single INGREDIENTS price list). */
  ingredientCost(id) {
    return Object.entries(this.productsDef[id].ingredients).reduce((sum, [ing, n]) => sum + n * this.ingredientsDef[ing].price, 0);
  }
  /**
   * The one place where price, ingredient cost and research bonuses meet for a product. Every number is a whole gold amount.
   *  customer / showcase : gold from one sale (the Usta Satıcı bonus is applied once, inside saleIncome)
   *  cost                : ingredient value after the Verimli Üretim refund (what one unit really costs)
   *  customerNet / showcaseNet : income minus that cost; the showcase keeps SALES.showcaseNetShare of the customer's net
   * `basePrice` lets a customer order keep the price it was created with.
   */
  unitEconomics(id, basePrice = this.productsDef[id].price) {
    const cost = this.ingredientCost(id) - this.ingredientRebate(id);
    const customer = this.saleIncome(basePrice * (this.shop?.priceFactor(id) ?? 1), id), customerNet = customer - cost;   // the recipe level raises what a sale pays
    const showcase = customer - Math.max(0, Math.round(customerNet * (1 - this.sales.showcaseNetShare)));
    return { cost, customer, customerNet, showcase, showcaseNet: showcase - cost };
  }
  /** Gold earned by selling one unit of `id` straight from the showcase. */
  showcaseIncome(id) { return this.unitEconomics(id).showcase; }

  /** Gold refunded when starting `id`: the Verimli Üretim share of the ingredient value, rounded to the nearest gold (never above the cost). */
  ingredientRebate(id) {
    const b = this.bonus('ingredientCost') + (this.shop?.refundBonus() ?? 0), value = this.ingredientCost(id);     // research + the prep counter: one sum, applied here only
    return b ? Math.min(value, Math.round(value * b)) : 0;
  }
  /** How many finished units of each product the showcase can hold. */
  showcaseLimit() { return this.effect('showcaseCapacity') + (this.shop?.showcaseBonus() ?? 0); }
  /** Units of each ingredient the storeroom can hold (unlimited until the Shop exists). */
  ingredientCap() { return this.shop ? this.shop.ingredientCap() : Infinity; }
  /** Units of `id` in stock plus units still being made (these will land in the showcase). */
  committed(id) {
    const st = this.productsDef[id].station;
    return this.products[id] + (this.jobs[st] ?? []).filter((j) => j.product === id).length + (this.queue[st] ?? []).filter((p) => p === id).length;
  }

  /** Why `id` cannot start right now, or null when it can. */
  blockReason(id) {
    const def = this.productsDef[id];
    if (!def) return { reason: 'unknown', message: 'Bilinmeyen ürün.' };
    if (!this.isUnlocked(id)) return { reason: 'locked', message: `${def.name} tarifi henüz açılmadı. Mağazadan satın al.` };
    const running = this.jobsOf(def.station), cap = this.capacity(def.station), st = this.stationsDef[def.station].name;
    if (running.length >= cap) {
      const next = this.nextJob(def.station), name = this.productsDef[next.product].name;
      return { reason: 'busy', message: cap === 1 ? `${st} meşgul: ${name} hazırlanıyor (${formatTime(this.remainingOf(next))}).` : `${st} dolu (${running.length}/${cap}): sıradaki ${name} ${formatTime(this.remainingOf(next))} sonra biter.` };
    }
    const limit = this.showcaseLimit();
    if (this.committed(id) >= limit) {
      return { reason: 'showcase', message: `Vitrin dolu: ${def.name} ${this.committed(id)}/${limit}. Sat ya da vitrini geliştir.` };
    }
    const missing = this.missingFor(id);
    if (missing.length) {
      const list = missing.map((m) => `${m.need - m.have} ${this.ingredientsDef[m.id].name}`).join(', ');
      return { reason: 'ingredients', missing, message: `Yetersiz malzeme: ${list} eksik.` };
    }
    return null;
  }

  /** Starts production of one unit. Ingredients are consumed immediately; the product arrives in stock when the timer ends. */
  startProduction(id) {
    const block = this.blockReason(id);
    if (block) return { ok: false, ...block };
    const def = this.productsDef[id];
    for (const [ing, need] of Object.entries(def.ingredients)) this.ingredients[ing] -= need;
    const rebate = this.ingredientRebate(id);
    if (rebate) this.earn(rebate, 'rebate', `${def.name}: malzeme iadesi`);
    (this.lastMade ??= {})[def.station] = id;                    // what the kitchen helper repeats
    (this.jobs[def.station] ??= []).push({ product: id, startedAt: this.clock(), duration: this.duration(id) });
    this.emit('change', { type: 'start', product: id, rebate });
    return rebate ? { ok: true, rebate } : { ok: true };
  }

  // ---- production line: a busy machine keeps a short waiting line ----------------------------------------------------
  /** Products waiting at `station` (oldest first). */
  queueOf(station) { return this.queue[station] ?? []; }
  /** Room left in the waiting line of `station`. */
  queueRoom(station) { return Math.max(0, this.queueMax - this.queueOf(station).length); }

  /** Why `id` cannot join the waiting line now (the machine being busy is the point of the line, so that is not a reason), or null. */
  queueBlock(id) {
    const def = this.productsDef[id];
    if (!def) return { reason: 'unknown', message: 'Bilinmeyen ürün.' };
    if (!this.isUnlocked(id)) return { reason: 'locked', message: `${def.name} tarifi henüz açılmadı. Mağazadan satın al.` };
    if (!this.queueRoom(def.station)) return { reason: 'queue', message: `${this.stationsDef[def.station].name} sırası dolu (${this.queueMax}/${this.queueMax}).` };
    const limit = this.showcaseLimit();
    if (this.committed(id) >= limit) return { reason: 'showcase', message: `Vitrin dolu: ${def.name} ${this.committed(id)}/${limit}. Sat ya da vitrini geliştir.` };
    const missing = this.missingFor(id);
    if (missing.length) return { reason: 'ingredients', missing, message: `Yetersiz malzeme: ${missing.map((m) => `${m.need - m.have} ${this.ingredientsDef[m.id].name}`).join(', ')} eksik.` };
    return null;
  }

  /**
   * Starts `id` now when its machine has a free slot, otherwise puts it in the machine's waiting line (ingredients are taken now, so a queued job
   * can never fail later). The line starts by itself, oldest first, as soon as a slot is free.
   */
  produceOrQueue(id) {
    const def = this.productsDef[id];
    if (!def) return { ok: false, reason: 'unknown', message: 'Bilinmeyen ürün.' };
    if (this.jobsOf(def.station).length < this.capacity(def.station)) return this.startProduction(id);
    const block = this.queueBlock(id);
    if (block) return { ok: false, ...block };
    for (const [ing, need] of Object.entries(def.ingredients)) this.ingredients[ing] -= need;
    const rebate = this.ingredientRebate(id);
    if (rebate) this.earn(rebate, 'rebate', `${def.name}: malzeme iadesi`);
    (this.lastMade ??= {})[def.station] = id;
    (this.queue[def.station] ??= []).push(id);
    this.emit('change', { type: 'queue', product: id });
    return { ok: true, queued: true, position: this.queue[def.station].length, ...(rebate ? { rebate } : {}) };
  }

  /** Moves waiting products into free slots of `station`. Returns how many started. */
  startQueued(station, freedAt = []) {
    let n = 0;
    const q = this.queue[station], now = this.clock();
    while (q?.length && this.jobsOf(station).length < this.capacity(station)) {
      const id = q.shift(), at = Math.min(now, freedAt.shift() ?? now);       // a waiting job starts the moment its slot came free (also while the app was closed)
      (this.jobs[station] ??= []).push({ product: id, startedAt: at, duration: this.duration(id) });
      n++;
      this.emit('change', { type: 'start', product: id, fromQueue: true });
    }
    if (q && !q.length) delete this.queue[station];
    return n;
  }

  // ---- the kitchen counter: the player prepares an order by hand -----------------------------------------------------------
  /**
   * Makes one unit of `id` by hand at the kitchen counter (the player put the ingredients in the bowl and prepared it): the ingredients are
   * taken and the product is ready at once, for the order it was made for. Machines are not involved, so their jobs and line carry on.
   * The showcase limit does not apply: the piece goes straight to a guest.
   */
  handMake(id) {
    const def = this.productsDef[id];
    if (!def) return { ok: false, reason: 'unknown', message: 'Bilinmeyen ürün.' };
    if (!this.isUnlocked(id)) return { ok: false, reason: 'locked', message: `${def.name} tarifi henüz açılmadı.` };
    const missing = this.missingFor(id);
    if (missing.length) return { ok: false, reason: 'ingredients', missing, message: `Yetersiz malzeme: ${missing.map((m) => `${m.need - m.have} ${this.ingredientsDef[m.id].name}`).join(', ')} eksik.` };
    for (const [ing, need] of Object.entries(def.ingredients)) this.ingredients[ing] -= need;
    const rebate = this.ingredientRebate(id);
    if (rebate) this.earn(rebate, 'rebate', `${def.name}: malzeme iadesi`);
    this.products[id] += 1;
    this.stats.produced[id] += 1;
    this.stats.producedTotal += 1;
    this.stats.handMade = (this.stats.handMade ?? 0) + 1;
    this.progression?.award('produce', id);
    this.emit('complete', { station: 'hand', product: id });
    this.emit('change', { type: 'complete', product: id, hand: true });
    return { ok: true, ...(rebate ? { rebate } : {}) };
  }

  /** Names the cafe (see profile.js). Returns the name that was kept. */
  setCafeName(text) {
    this.profile.name = cleanName(text);
    this.emit('change', { type: 'profile' });
    return this.profile.name;
  }

  /** Completes every finished job. Call regularly (each frame); also catches up after a long pause. */
  tick() {
    this.cafe?.tick();
    this.exploration?.tick();
    const now = this.clock();
    for (const station of Object.keys(this.jobs)) {
      for (let pass = 0; pass < 100; pass++) {          // a queued job started in the past can be finished already: repeat until nothing more finishes
        const done = [];
        for (const job of this.jobs[station] ?? []) {
          if (job.startedAt > now) job.startedAt = now;   // device clock moved backwards: restart the countdown from now, never stall
          if (this.remainingOf(job) <= 0) done.push(job);
        }
        if (!done.length) break;
        // jobs are removed in the same step their stock is added, so a job can only complete once
        this.jobs[station] = this.jobs[station].filter((j) => !done.includes(j));
        if (!this.jobs[station].length) delete this.jobs[station];
        for (const job of done) {
          this.products[job.product] += 1;
          this.stats.produced[job.product] += 1;
          this.stats.producedTotal += 1;
          this.progression?.award('produce', job.product);
          this.emit('complete', { station, product: job.product });
          this.emit('change', { type: 'complete', product: job.product });
          this.meta?.baked(job.product);               // the baker's experience (and now and then a piece more)
        }
        const freed = done.map((j) => j.startedAt + j.duration * 1000).sort((a, b) => a - b);
        if (!this.startQueued(station, freed)) { this.repeatLast(station); break; }
      }
    }
    for (const station of Object.keys(this.queue)) this.startQueued(station);     // a slot freed some other way (a bigger machine bought)
    this.runChef();
  }

  /** Starts up to `n` units of one product in a row (stops at the first refusal). Returns { started, message } (message = why it stopped early, if it did). */
  startMany(id, n = 3) {
    let started = 0, message = '';
    for (let i = 0; i < n; i++) {
      const r = this.startProduction(id);
      if (!r.ok) { message = r.message ?? ''; break; }
      started++;
    }
    return { started, message };
  }

  // ---- the head chef (upgrade headChef): cooks by themselves -----------------------------------------------------------------
  /** Head chef level now (0 = none hired). */
  chefLevel() { return this.upgradesDef.headChef ? this.upgrades.headChef ?? 0 : 0; }
  /**
   * The chef looks at the kitchen (about every 2 seconds): level 1 starts what waiting guests ordered and is not in stock or under way,
   * level 2 also keeps 3 of every product ready, level 3 also buys missing ingredients (never below a 500 gold reserve). Only free machine
   * slots are used (the player's waiting line stays the player's). Returns how many jobs were started.
   */
  runChef(force = false) {
    const lv = this.chefLevel();
    if (!lv || !this.chefOn) return 0;
    const now = this.clock();
    if (!force && now - this.chefAt < 2000 && now >= this.chefAt) return 0;
    this.chefAt = now;
    const want = {};                                              // product -> units wanted in stock or under way
    for (const o of this.cafe?.openOrders() ?? []) {
      if (o.id === this.cafe.handOrder) continue;                  // the player is making that one by hand
      for (const id of this.cafe.orderItems(o)) want[id] = (want[id] ?? 0) + 1;
    }
    if (lv >= 2) {                                                 // keeps 2 ready of what guests have been ordering lately (and the dish of the day): no waste on what nobody asks for
      const recent = new Set((this.cafe?.orders ?? []).slice(-12).flatMap((o) => this.cafe.orderItems(o)));
      const dish = this.life?.dish(); if (dish) recent.add(dish);
      for (const id of recent) if (this.isUnlocked(id)) want[id] = Math.max(want[id] ?? 0, Math.min(2, this.showcaseLimit()));
    }
    let started = 0;
    for (const [id, n] of Object.entries(want)) {
      const st = this.productsDef[id].station;
      for (let k = 0; k < 6 && this.committed(id) < n && this.jobsOf(st).length < this.capacity(st); k++) {
        if (lv >= 3 && this.missingFor(id).length) {
          const miss = this.missingFor(id), cost = miss.reduce((s, m) => s + this.ingredientPrice(m.id) * (m.need - m.have), 0);
          if (this.player.gold - cost < 500 || !miss.every((m) => this.marketDef.items.includes(m.id))) break;
          for (const m of miss) if (!this.buyIngredient(m.id, m.need - m.have, true).ok) break;
        }
        if (!this.startProduction(id).ok) break;
        started++;
      }
    }
    if (started) this.emit('chef', { started });
    return started;
  }
  setChef(on) { this.chefOn = !!on; this.emit('change', { type: 'chef', on: this.chefOn }); return this.chefOn; }

  /**
   * One tap on a machine: makes what a waiting guest ordered from it (and is not in stock or under way), else the machine's own drink
   * (coffee on the coffee machine). Returns null when there is nothing obvious to make (the oven with no order): the panel opens then.
   */
  quickPick(station) {
    for (const o of this.cafe?.openOrders() ?? []) {
      if (o.id === this.cafe.handOrder) continue;
      for (const id of this.cafe.orderItems(o)) if (this.productsDef[id]?.station === station && this.isUnlocked(id) && this.committed(id) < 1) return id;
    }
    return station === 'coffee' && this.productsDef.coffee && this.jobsOf('coffee').length < this.capacity('coffee') ? 'coffee' : null;   // busy with nobody waiting: the recipes open (latte, mocha, the line)
  }
  quickMake(station) {
    const id = this.quickPick(station);
    if (!id) return null;
    return { ...this.produceOrQueue(id), product: id };
  }

  /** Kitchen helper (upgrade): when a machine finishes work, the last product made there is started again if its ingredients and room are there.
   *  Never buys anything. It works for the head chef: until a chef is hired, the player makes everything by hand. */
  repeatLast(station) {
    if (!(this.upgrades.kitchenHelper > 0) || !this.chefLevel()) return;
    const id = this.lastMade?.[station];
    if (id && this.isUnlocked(id)) this.startProduction(id);
  }

  // ---- upgrades: buying -------------------------------------------------------------------------
  /** Gold price of the next level, or null at the maximum level. */
  nextCost(id) {
    const l = this.upgrades[id];
    return l >= this.maxLevel(id) ? null : Math.round(this.upgradesDef[id].costs[l] * (1 - this.bonus('upgradeCost')));   // Usta Ekipmanları
  }

  /**
   * Buys the next level of an upgrade. `expectedLevel` is the level the player saw when pressing the button: if the level
   * has changed meanwhile (double tap, replayed click) the purchase is refused, so one tap can never buy two levels.
   * Gold is only spent when the purchase succeeds.
   */
  buyUpgrade(id, expectedLevel = null, requestId = null) {
    const bad = (reason, message) => ({ ok: false, reason, message });
    const def = this.upgradesDef[id];
    if (!def) return bad('unknown', 'Bilinmeyen geliştirme.');
    const level = this.upgrades[id];
    if (requestId != null && this.handledRequests.has(requestId)) return bad('duplicate', 'Bu satın alma zaten uygulandı.');
    if (expectedLevel != null && expectedLevel !== level) return bad('stale', `${def.name} zaten seviye ${level}. Satın alma tekrarlanmadı.`);
    if (level >= this.maxLevel(id)) return bad('max', `${def.name} en yüksek seviyede.`);
    const needLevel = def.minLevels?.[level];
    if (needLevel && this.progression && this.progression.level < needLevel) return bad('level', `${def.name} için Seviye ${needLevel} gerekli (şu an ${this.progression.level}).`);
    const cost = this.nextCost(id);
    if (this.player.gold < cost) return bad('gold', `Yetersiz altın: ${fmtGold(cost)} gerekli, ${fmtGold(this.player.gold)} var.`);
    this.spend(cost, def.name);
    this.upgrades[id] = level + 1;
    this.stats.upgradesBought += 1;
    this.progression?.award('upgrade', level + 1);   // XP grows with the upgrade level bought
    if (requestId != null) this.handledRequests.add(requestId);
    this.emit('change', { type: 'upgrade', upgrade: id, level: level + 1 });
    return { ok: true, level: level + 1, cost };
  }

  // ---- persistence ----------------------------------------------------------------------------
  /** Plain snapshot of everything that must survive a reload. */
  exportState() {
    return {
      ...(this.cafe ? { cafe: this.cafe.exportState() } : {}),
      gold: this.player.gold,
      gems: this.player.gems ?? 0,
      profile: { name: this.profile.name },
      ingredients: { ...this.ingredients },
      products: { ...this.products },
      jobs: Object.fromEntries(Object.entries(this.jobs).map(([st, list]) => [st, list.map((j) => ({ product: j.product, startedAt: j.startedAt, duration: j.duration }))])),
      queue: Object.fromEntries(Object.entries(this.queue).map(([st, list]) => [st, [...list]])),
      chefOn: this.chefOn,
      upgrades: { ...this.upgrades },
      stats: JSON.parse(JSON.stringify(this.stats)),
      ...(this.quests ? { quests: this.quests.exportState() } : {}),
      ...(this.daily ? { daily: this.daily.exportState() } : {}),
      ...(this.progression ? { progression: this.progression.exportState() } : {}),
      ...(this.town ? { town: this.town.exportState() } : {}),
      ...(this.research ? { research: this.research.exportState() } : {}),
      ...(this.exploration ? { exploration: this.exploration.exportState() } : {}),
      ...(this.shop ? { shop: this.shop.exportState() } : {}),
      ...(this.album ? { album: this.album.exportState() } : {}),
      ...(this.till ? { till: this.till.exportState() } : {}),
      ...(this.goals ? { goals: this.goals.exportState() } : {}),
      ...(this.life ? { life: this.life.exportState() } : {}),
      ...(this.achievements ? { achievements: this.achievements.exportState() } : {}),
      ...(this.branch ? { branch: this.branch.exportState() } : {}),
      ...(this.meta ? { meta: this.meta.exportState() } : {}),
      ...(this.rescue ? { rescue: this.rescue.exportState() } : {}),
      ...(this.townLife ? { townLife: this.townLife.exportState() } : {}),
      ...(this.ads ? { ads: this.ads.exportState() } : {}),
    };
  }

  /** Replaces the current state with an already-validated snapshot (see save.js). */
  importState(state) {
    this.player.gold = state.gold;
    this.player.gems = state.gems ?? this.initial.gems;
    this.ingredients = { ...state.ingredients };
    this.products = { ...state.products };
    this.jobs = Object.fromEntries(Object.entries(state.jobs).map(([st, list]) => [st, list.map((j) => ({ ...j }))]));
    this.upgrades = { ...state.upgrades };
    this.queue = Object.fromEntries(Object.entries(state.queue ?? {}).map(([st, list]) => [st, [...list]]));
    this.chefOn = state.chefOn !== false;
    this.stats = JSON.parse(JSON.stringify(state.stats));
    this.profile = { name: state.profile?.name ?? '' };
    this.quests?.importState(state.quests);
    this.daily?.importState(state.daily);
    this.progression?.importState(state.progression);
    this.town?.importState(state.town);
    this.research?.importState(state.research);
    this.exploration?.importState(state.exploration);
    this.shop?.importState(state.shop);
    this.album?.importState(state.album);
    this.till?.importState(state.till);        // after the shop: the stage sets the rate
    this.goals?.importState(state.goals);
    this.life?.importState(state.life);
    this.achievements?.importState(state.achievements);
    this.branch?.importState(state.branch);
    this.meta?.importState(state.meta);
    this.rescue?.importState(state.rescue);
    this.townLife?.importState(state.townLife);
    this.ads?.importState(state.ads);
    this.cafe?.importState(state.cafe);
    this.emit('change', { type: 'load' });
  }

  /** A brand-new game state (same shape as a validated save). Used by the confirmed progress reset. */
  defaultState() {
    return {
      gold: this.initial.gold,
      gems: this.initial.gems,
      ingredients: Object.fromEntries(Object.entries(this.ingredientsDef).map(([id, d]) => [id, d.start ?? 0])),
      products: Object.fromEntries(Object.entries(this.productsDef).map(([id, d]) => [id, d.start ?? 0])),
      jobs: {},
      queue: {},
      upgrades: Object.fromEntries(Object.keys(this.upgradesDef).map((id) => [id, 0])),
      stats: blankStats(this.productsDef),
      profile: { name: '' },
      quests: { claimed: [] },
      daily: { lastDate: null, day: 0 },
      progression: { level: 1, xp: 0, rewardedLevel: 1 },
      town: { opened: [], levels: {}, marketShut: true },
      research: { levels: {} },
      exploration: { active: null, done: {} },
      shop: { owned: [], placed: {}, stored: [], introduced: [], stage: 1 },
      album: { seen: {}, completed: false },
      till: { stored: 0, lastAt: null },
      goals: { date: null, baseline: {}, claimed: [] },
      life: null,
      achievements: null,
      branch: this.branch ? this.branch.exportState() : null,
      meta: null,
      rescue: null,
      townLife: null,
      ads: null,
    };
  }

  // ---- economy --------------------------------------------------------------------------------
  /** Buys `qty` units of an ingredient with gold. */
  buyIngredient(id, qty = 1, fromMarket = false) {
    const def = this.ingredientsDef[id];
    if (!def || !Number.isSafeInteger(qty) || qty < 1) return { ok: false, reason: 'unknown', message: 'Geçersiz satın alma.' };
    if (this.town && !this.town.isOpen('market')) return { ok: false, reason: 'market', message: 'Market henüz kapalı: ilk müşterilerine servis et, sonra Kasaba\'dan Market\'i aç.' };
    const cost = this.ingredientPrice(id) * qty;                 // the Market's deal of the day is applied here
    const room = this.ingredientCap() - this.ingredients[id];
    if (qty > room) return { ok: false, reason: 'storage', message: room > 0 ? `Depoda ${def.name} için ${room} adetlik yer var. Depoyu genişlet.` : `Depo dolu: ${def.name} ${this.ingredients[id]}/${this.ingredientCap()}. Depoyu genişlet.` };
    if (!this.spend(cost, `${def.name} ×${qty}`)) {
      return { ok: false, reason: 'gold', message: `Yetersiz altın: ${fmtGold(cost)} gerekli, ${fmtGold(this.player.gold)} var.` };
    }
    this.ingredients[id] += qty;
    if (fromMarket) this.stats.marketPurchases += 1;   // counted before the change event, so the autosave includes it
    this.emit('change', { type: 'buy', ingredient: id, qty });
    return { ok: true, cost };
  }

  /** What one unit of an ingredient costs to buy today (the deal of the day, see life.js; the base price otherwise). */
  ingredientPrice(id) { return this.life ? this.life.price(id) : this.ingredientsDef[id].price; }

  /** How many units of an ingredient the player can afford right now. */
  maxAffordable(id) {
    const def = this.ingredientsDef[id];
    return def ? Math.floor(this.player.gold / this.ingredientPrice(id)) : 0;
  }

  /**
   * Market purchase: validates, then applies gold -cost and stock +qty in one step on the single shared inventory
   * (`this.ingredients`, the same object production consumes from). `requestId` makes a replayed request a no-op.
   */
  purchase(id, qty, requestId = null) {
    const bad = (reason, message) => ({ ok: false, reason, message });
    if (!this.ingredientsDef[id] || !this.marketDef.items.includes(id)) return bad('notsold', 'Bu ürün Market\'te satılmıyor.');
    if (!Number.isInteger(qty) || qty < 1 || qty > this.marketDef.maxPerPurchase) return bad('qty', `Miktar 1 ile ${this.marketDef.maxPerPurchase} arasında olmalı.`);
    if (requestId != null) {
      if (this.handledRequests.has(requestId)) return bad('duplicate', 'Bu satın alma zaten uygulandı.');
      if (this.handledRequests.size > 200) this.handledRequests.clear();
    }
    const r = this.buyIngredient(id, qty, true);
    if (r.ok && requestId != null) this.handledRequests.add(requestId);
    return r;
  }

  /** Counts units sold (showcase sales and customer deliveries both call this before their change event). */
  recordSold(id, qty) {
    this.stats.sold[id] += qty;
    this.stats.soldTotal += qty;
    this.progression?.award('sale', id, qty);
  }

  /** Sells `qty` units of a product from the showcase for its sale price. */
  sellProduct(id, qty = 1) {
    const def = this.productsDef[id];
    if (!def || !Number.isSafeInteger(qty) || qty < 1) return { ok: false, reason: 'unknown', message: 'Geçersiz satış.' };
    if (this.products[id] < qty) return { ok: false, reason: 'stock', message: `Stokta yeterli ${def.name} yok.` };
    const income = this.showcaseIncome(id) * qty;
    this.products[id] -= qty;
    this.earn(income, 'showcase', `${def.name} ×${qty} vitrinden satıldı`);
    this.recordSold(id, qty);
    this.emit('change', { type: 'sell', product: id, qty });
    return { ok: true, income };
  }
}

/** 75 -> "1:15" */
export function formatTime(seconds) {
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
