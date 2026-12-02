// Customers, tables and orders. Pure logic (no DOM); time comes from the Game clock so it is testable.
//
// Model: a customer is 'queued' (outside, waiting for a table) or 'seated' (at a table with exactly one open order).
// Table occupancy is derived from seated customers, so two customers can never share a table.
// Every sale is one synchronous commit (stock, gold, order status, customer removal), so an order can be paid only once.
import { CAFE } from '../data/economy.js';
import { weeklyProduct } from './events.js';
import { weatherOf } from './weather.js';

export const GUEST_TYPES = ['hurried', 'gourmet', 'kid'];
export const LOOKS = ['boy_backpack', 'girl_basket', 'oldman', 'boy_cap', 'girl_glasses', 'girl_red', 'grandma', 'boy_redcap'];
const ms = (s) => Math.round(s * 1000);
const isId = (n) => Number.isInteger(n) && n > 0 && n < 1e12;

export class Cafe {
  /**
   * @param {import('./game.js').Game} game
   * @param {{rng?:()=>number, config?:object, looks?:string[]}} [opts]
   */
  constructor(game, { rng = Math.random, config = CAFE, looks = LOOKS } = {}) {
    this.game = game;
    this.cfg = config;
    this.rng = rng;
    this.looks = looks;
    this.last = null;
    this.active = false;        // the cafe only runs while the interior is open (see setActive)
    game.cafe = this;
    this.reset();
  }

  reset() {
    this.nextId = 1;
    this.customers = [];
    this.orders = [];
    this.holds = {};            // table index -> ms left while a served guest eats and the table is cleared (the table is not free meanwhile)
    this.spawnIn = ms(this.cfg.firstSpawnSec);
    this.combo = 0;             // sales in a row served within the combo window (memory only; resets with the cafe)
    this.comboLeft = 0;         // ms of cafe time left to keep the streak going
    this.recentSold = [];       // the last few products sold (variety bonus)
    this.results = [];          // the last guests' mood: true = left happy, false = gave up (star rating)
  }

  // ---- queries --------------------------------------------------------------------------------
  tableOwner(index) { return this.customers.find((c) => c.state === 'seated' && c.table === index) ?? null; }
  /** Open tables: the cafeTables upgrade level (never more than the interior has room for). */
  tableCount() {
    const id = this.cfg.tablesUpgrade;
    return id && this.game.upgradesDef[id] ? Math.min(this.cfg.tables, this.game.effect(id)) : this.cfg.tables;
  }
  freeTables() { return Array.from({ length: this.tableCount() }, (_, i) => i).filter((i) => !this.tableOwner(i) && !(this.holds[i] > 0)); }
  /** Seconds a table stays busy after a sale (eating + clearing); 0 when the cafe is configured without it. */
  holdSec() { return (this.cfg.eatSec ?? 0) > 0 ? (this.cfg.eatSec ?? 0) + (this.cfg.cleanSec ?? 0) : 0; }
  queued() { return this.customers.filter((c) => c.state === 'queued').sort((a, b) => a.id - b.id); }
  orderOf(c) { return c.orderId ? this.orders.find((o) => o.id === c.orderId) ?? null : null; }
  /** Products an order needs ([product] or [product, extra] for a set). */
  orderItems(o) { return o.extra ? [o.product, o.extra] : [o.product]; }
  /** True when everything the order needs is in stock (a set needs both products). */
  orderReady(o) { return this.orderItems(o).every((id) => this.game.products[id] >= 1); }
  openOrders() { return this.orders.filter((o) => o.status === 'open'); }
  counts() {
    const seated = this.customers.filter((c) => c.state === 'seated').length;
    return { customers: this.customers.length, seated, queued: this.customers.length - seated, openOrders: this.openOrders().length };
  }
  /** 1 = just arrived, 0 = about to leave. */
  patienceFraction(c) {
    const max = ms(c.state === 'queued' ? this.cfg.queuePatienceSec : this.cfg.orderPatienceSec) * this.patienceMult(c);
    return Math.max(0, Math.min(1, c.patience / max));
  }

  /** The guest type's definition ({ patience?, share? }) or null. */
  typeDef(c) { return c?.type ? this.cfg.bonuses?.types?.[c.type] ?? null : null; }
  patienceMult(c) { return (this.typeDef(c)?.patience ?? 1) * (this.game.meta?.has('patience') ? 1.15 : 1); }

  // ---- simulation -----------------------------------------------------------------------------
  /**
   * Customers only arrive, wait and lose patience while the player is inside the cafe. Pausing freezes every timer
   * (arrivals, order patience); resuming continues from exactly where it stopped, with no catch-up and no burst of customers.
   */
  setActive(on) {
    if (this.active === !!on) return;
    this.active = !!on;
    this.last = null;           // the next tick starts a fresh interval, so time spent away is never counted
  }

  /** Advance the cafe by real elapsed time (capped per step). Call every frame; cheap when nothing happens. */
  tick() {
    if (!this.active) { this.last = null; return; }
    const now = this.game.clock();
    const dt = this.last == null ? 0 : Math.min(Math.max(0, now - this.last), ms(this.cfg.maxStepSec));
    this.last = now;
    if (!dt) return;
    this.playMs = (this.playMs ?? 0) + dt;                            // time spent in the cafe, counted in whole seconds in the stats
    if (this.playMs >= 1000) { const sec = Math.floor(this.playMs / 1000); this.playMs -= sec * 1000; this.game.stats.playSec = (this.game.stats.playSec ?? 0) + sec; }
    let changed = false;
    if (this.comboLeft > 0) { this.comboLeft -= dt; if (this.comboLeft <= 0) { this.comboLeft = 0; this.combo = 0; changed = true; } }
    for (const k of Object.keys(this.holds)) {                      // tables being cleared come free again
      this.holds[k] -= dt;
      if (this.holds[k] <= 0) { delete this.holds[k]; changed = true; this.game.emit('customer', { type: 'tableFree', table: +k }); }
    }
    const gate = this.game.rescue?.guestGate?.() ?? null;            // Fındık Nine's first minutes: nobody comes, then only the first guest
    if (gate === 'tutorial' && !this.customers.length) { this.tutorialGuest(); changed = true; }
    for (const c of [...this.customers]) {
      if (gate) continue;                                             // the first guest waits as long as the lesson takes
      c.patience -= dt;
      if (c.patience <= 0) { this.leave(c, false); changed = true; }
    }
    if (!gate) this.spawnIn -= dt;
    if (!gate && this.spawnIn <= 0) {
      this.spawnIn = this.nextInterval();
      if (this.queued().length < this.queueCap()) { this.arrive(); changed = true; }
    }
    if (this.seatQueued()) changed = true;
    if (changed) this.game.emit('change', { type: 'cafe' });
  }

  nextInterval() {
    const [a, b] = this.cfg.spawnEverySec;
    const pace = this.cfg.tablesUpgrade ? Math.min(1, this.cfg.baseTables / this.tableCount()) : 1;   // more tables, shorter gaps
    const b2 = this.cfg.bonuses;
    const mood = b2?.rating ? 1 - b2.rating.pace * (this.rating().stars - 3) : 1;                       // a well-liked cafe fills up a little faster
    const rain = b2?.weather && this.weather() === 'rain' ? b2.weather.slower : 1;
    return ms((a + this.rng() * (b - a)) * pace * mood * rain * (this.game.shop?.arrivalFactor() ?? 1) * (this.game.life?.arrivalFactor() ?? 1));    // decoration and popularity make guests come more often    // decoration makes guests come a little more often
  }

  /** 'rain' or 'clear' today (always 'clear' when the bonuses are switched off). */
  weather() {
    const w = this.cfg.bonuses?.weather;
    if (!w) return 'clear';
    const now = this.game.clock(), slot = Math.floor(now / 60_000);        // looked up every frame: worked out at most once a minute
    if (this.weatherCache?.slot !== slot || this.weatherCache.chance !== w.rainChance) this.weatherCache = { slot, chance: w.rainChance, value: weatherOf(now, w.rainChance) };
    return this.weatherCache.value;
  }

  /** The cafe's star rating, 1 to 5 in half stars: the share of happy guests among the last few (3 stars until there are 5 results). */
  rating() {
    const n = this.results.length;
    if (n < 5) return { stars: 3, happy: this.results.filter(Boolean).length, total: n };
    const happy = this.results.filter(Boolean).length;
    return { stars: Math.round((1 + 4 * happy / n) * 2) / 2, happy, total: n };
  }

  remember(happy) {
    const w = this.cfg.bonuses?.rating?.window ?? 20;
    this.results.push(happy);
    if (this.results.length > w) this.results.shift();
  }

  /** Guests that may wait outside for a table: the café's own limit plus the waiting-area expansion. */
  queueCap() { return this.cfg.queueMax + (this.game.shop?.queueBonus() ?? 0); }

  /** VIP guests (shop special content): decided once on arrival; the random number is only drawn when VIPs exist, so nothing changes without them. */
  rollVip() {
    const v = this.game.shop?.vip();
    return !!v && this.rng() < v.chance;
  }

  /** Guest type (see CAFE.bonuses.types): decided once on arrival; one random number, only drawn when types exist. */
  rollType() {
    const t = this.cfg.bonuses?.types;
    if (!t) return null;
    let r = this.rng();
    for (const id of GUEST_TYPES) { if (!t[id]) continue; if (r < t[id].chance) return id; r -= t[id].chance; }
    return null;
  }

  /** A look nobody in the cafe has right now (so two guests never look like copies), unless every look is taken. */
  pickLook() {
    const used = new Set(this.customers.map((c) => c.look));
    const free = this.looks.filter((l) => !used.has(l)), pool = free.length ? free : this.looks;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  /** The tutorial's first guest: Muhtar Rıfat, a plain guest who orders a coffee (taught on the coffee machine). */
  tutorialGuest() {
    const c = this.arrive();
    delete c.vip; delete c.type; delete c.critic;
    if (this.looks.includes('oldman')) c.look = 'oldman';
    c.tutorial = true;
    this.seatQueued();
    return c;
  }

  arrive() {
    const c = { id: this.nextId++, look: this.pickLook(), state: 'queued', table: null, orderId: null, patience: ms(this.cfg.queuePatienceSec) };
    if (this.rollVip()) c.vip = true;
    const type = this.rollType();
    if (type) { c.type = type; c.patience = Math.round(c.patience * this.patienceMult(c)); }
    if (this.game.life?.rollCritic()) c.critic = true;                // looks like everyone else: the player only learns it after serving
    this.customers.push(c);
    this.game.emit('customer', { type: 'arrive', id: c.id });
    return c;
  }

  /** Seats waiting customers at free tables (first come, first served) and lets them order. Returns true if anyone sat. */
  seatQueued() {
    let seated = false;
    const free = this.freeTables();
    for (const c of this.queued()) {
      if (!free.length) break;
      c.state = 'seated';
      c.table = free.shift();
      c.orderId = this.makeOrder(c).id;
      c.patience = Math.round(ms(this.cfg.orderPatienceSec) * this.patienceMult(c));
      this.game.emit('customer', { type: 'seat', id: c.id, table: c.table, guestType: c.type ?? null });
      seated = true;
    }
    return seated;
  }

  /** The product a guest look likes best (fixed per look; only used while the player has unlocked it). */
  favoriteOf(look) {
    const ids = Object.keys(this.game.productsDef);
    const i = Math.max(0, this.looks.indexOf(look));
    return ids.length ? ids[(i * 3 + 1) % ids.length] : null;
  }

  makeOrder(c) {
    if (c.tutorial && this.game.productsDef.coffee) { const o = { id: this.nextId++, product: 'coffee', price: this.game.productsDef.coffee.price, status: 'open', customerId: c.id }; this.orders.push(o); return o; }   // the lesson's coffee, nothing extra
    const ids = Object.keys(this.game.productsDef).filter((id) => this.game.isUnlocked(id));     // recipes the player has not bought are never ordered
    let pool = ids;
    if ((c.type === 'gourmet' || c.type === 'kid') && ids.length >= 2) {                       // gourmets order from the dearer half, kids from the cheaper half
      const byPrice = ids.slice().sort((a, b) => this.game.productsDef[a].price - this.game.productsDef[b].price), half = Math.ceil(byPrice.length / 2);
      pool = c.type === 'kid' ? byPrice.slice(0, half) : byPrice.slice(byPrice.length - half);
    }
    const fav = this.cfg.bonuses?.favorite, favorite = fav ? this.favoriteOf(c.look) : null;
    if (favorite && pool.includes(favorite) && this.rng() < fav.chance) return this.addOrder(c, favorite);   // (the random number is only drawn when a favourite can be ordered)
    const star = this.cfg.bonuses?.event ? weeklyProduct(this.game) : null;                                  // the star product of the week is ordered more often
    const rainy = this.cfg.bonuses?.weather && this.weather() === 'rain';
    const dish = this.game.life?.dish(), dw = this.game.life?.cfg.menu?.weight ?? 1;                       // the dish of the day is ordered more often
    const weights = ids.map((id) => !pool.includes(id) ? 0 : Math.max(0, this.cfg.orderWeights?.[id] ?? 1) * (id === star ? this.cfg.bonuses.event.weight : 1) * (rainy && this.game.productsDef[id].station === 'coffee' ? this.cfg.bonuses.weather.hotDrinkWeight : 1) * (id === dish ? dw : 1) * (this.game.meta?.inSeason(id) ? this.game.meta.seasonWeight() : 1));   // + the season's products
    let r = this.rng() * weights.reduce((s, w) => s + w, 0), product = ids[ids.length - 1];
    for (let i = 0; i < ids.length; i++) { r -= weights[i]; if (r < 0) { product = ids[i]; break; } }
    return this.addOrder(c, product);
  }

  /** A second product for a set order (from player level LIFE.set.minLevel, `chance` of orders), preferring another machine; null for a single order. */
  pairFor(product) {
    const set = this.game.life?.cfg.set, lvl = this.game.progression?.level ?? 1;
    if (!set || lvl < set.minLevel) return null;
    const ids = Object.keys(this.game.productsDef).filter((id) => id !== product && this.game.isUnlocked(id));
    if (!ids.length || this.rng() >= set.chance) return null;
    const other = ids.filter((id) => this.game.productsDef[id].station !== this.game.productsDef[product].station), pool = other.length ? other : ids;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  addOrder(c, product) {
    const order = { id: this.nextId++, product, price: this.game.productsDef[product].price, status: 'open', customerId: c.id };
    const extra = this.pairFor(product);
    if (extra) { order.extra = extra; order.extraPrice = this.game.productsDef[extra].price; }
    const note = this.game.life?.rollNote(this.rng);                 // "az şekerli": honoured at the kitchen counter for a little extra
    if (note) order.note = note;
    this.orders.push(order);
    this.trimOrders();
    return order;
  }

  trimOrders() {
    const closed = this.orders.filter((o) => o.status !== 'open');
    const drop = closed.length - this.cfg.history;
    if (drop > 0) { const gone = new Set(closed.slice(0, drop)); this.orders = this.orders.filter((o) => !gone.has(o)); }
  }

  /** Customer walks out. Unhappy leavers (patience ran out) cancel their open order and pay nothing. */
  leave(c, happy) {
    const order = this.orderOf(c);
    if (order && order.status === 'open') order.status = 'cancelled';
    this.customers = this.customers.filter((x) => x !== c);
    if (!happy) { this.combo = 0; this.comboLeft = 0; this.remember(false); }                  // a guest who gave up breaks the streak
    this.game.emit('customer', { type: 'leave', id: c.id, happy, table: c.table });
  }

  // ---- sales ----------------------------------------------------------------------------------
  /** Delivers the product of `orderId`. One atomic step: stock -1, gold +price, order paid, customer leaves the logic; the table is free again after `holdSec()`. */
  deliver(orderId, opts = {}) {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return fail('unknown', 'Sipariş bulunamadı.');
    if (order.status !== 'open') return fail('closed', 'Bu sipariş zaten kapandı.');
    const c = this.customers.find((x) => x.id === order.customerId && x.orderId === order.id);
    if (!c) { order.status = 'cancelled'; return fail('closed', 'Müşteri ayrılmış.'); }
    const def = this.game.productsDef[order.product], items = this.orderItems(order);
    const short = items.find((id) => this.game.products[id] < 1);
    if (short) return fail('stock', `Stokta ${this.game.productsDef[short].name} yok. Önce üret.`);
    for (const id of items) this.game.products[id] -= 1;
    let income = this.game.unitEconomics(order.product, order.price).customer;   // order.price stays the base price; the research bonus is applied once, inside unitEconomics
    if (order.extra) income += this.game.unitEconomics(order.extra, order.extraPrice ?? this.game.productsDef[order.extra].price).customer;   // a set pays for both
    const vip = c.vip ? this.game.shop?.vip() : null;
    if (vip) income = Math.round(income * vip.mult);                                // VIP guests pay more (shop special content)
    let tip = 0;
    const tipChance = this.game.shop?.tipChance() ?? 0;                             // decoration: some guests leave a tip (the random number is only drawn when there is a chance)
    if (tipChance > 0 && this.rng() < tipChance) tip = Math.max(1, Math.round(income * this.game.shop.tipShare()));
    const bonus = this.serviceBonus(c, order, opts);                                      // combo / fast service / favourite, as extra percent of the income
    const extra = Math.round(income * bonus.pct);
    income += extra;
    const name = order.extra ? `${def.name} + ${this.game.productsDef[order.extra].name} seti` : def.name;
    this.game.earn(income + tip, 'sale', `${name} satışı${tip ? ` (+${tip} bahşiş)` : ''}${extra ? ` (+${extra} servis bonusu)` : ''}`);
    for (const id of items) this.game.recordSold(id, 1);
    this.game.stats.served = (this.game.stats.served ?? 0) + 1;            // guests served (the Market opens after the first few)
    this.game.meta?.addStaffXp('waiter', items.length);                  // the waiter learns with every plate
    this.game.album?.record(c.look, bonus.favorite);
    const critic = c.critic ? this.game.life?.criticServed(c.look, bonus.fast) ?? null : null;
    if (!critic) this.game.life?.maybeLetter(c.look, order.product);
    order.status = 'paid';
    this.customers = this.customers.filter((x) => x !== c);
    if (this.holdSec() > 0) this.holds[c.table] = ms(this.holdSec());     // the guest eats (the scene keeps them at the table), then the table is cleared
    this.game.emit('customer', { type: 'leave', id: c.id, happy: true, table: c.table, income: income + tip, tip, bonus, vip: !!c.vip, product: order.product, extra: order.extra ?? null, critic, eatSec: this.cfg.eatSec ?? 0, holdSec: this.holdSec() });
    this.seatQueued();
    this.game.emit('change', { type: 'sale', product: order.product, price: income + tip });
    return { ok: true, income: income + tip, tip, bonus, product: order.product, extra: order.extra ?? null, critic, orderId: order.id, customerId: c.id };
  }

  /**
   * Service bonuses for the sale being made now (see CAFE.bonuses). Also advances the combo streak, so call it exactly once per sale.
   * Returns { pct, combo, fast, favorite, event, variety }: pct is the total extra share of the income, the rest say which parts applied.
   */
  serviceBonus(c, order, opts = {}) {
    const b = this.cfg.bonuses;
    if (!b) return { pct: 0, combo: 0, fast: false, favorite: false, event: false, variety: false, guest: null };
    const fast = this.patienceFraction(c) >= b.fast.minPatience;
    const favorite = order.product === this.favoriteOf(c.look);
    this.combo = this.comboLeft > 0 ? this.combo + 1 : 1;
    this.comboLeft = ms(b.combo.windowSec);
    const steps = Math.min(b.combo.maxSteps, this.combo - 1);
    const event = !!b.event && order.product === weeklyProduct(this.game);
    this.recentSold.push(order.product);
    if (this.recentSold.length > b.variety.window) this.recentSold.shift();
    const variety = !!b.variety && this.recentSold.length === b.variety.window && new Set(this.recentSold).size === b.variety.window;
    this.remember(true);
    const td = this.typeDef(c), typed = c.type === 'hurried' ? (fast ? td?.share ?? 0 : 0) : c.type === 'gourmet' ? td?.share ?? 0 : 0;
    const stats = this.game.stats;
    stats.bestCombo = Math.max(stats.bestCombo ?? 0, this.combo);
    if (favorite) stats.favoritesServed = (stats.favoritesServed ?? 0) + 1;
    const life = this.game.life, dish = !!life && order.product === life.dish(), set = !!order.extra && !!life;
    const friend = this.game.album?.friendShare?.(c.look) ?? 0;
    const noteOk = !!order.note && !!opts.noteOk && !!life, pamuk = life?.pamukShare() ?? 0;
    const extraPct = (dish ? life.cfg.menu.share * (this.game.meta?.has('dish') ? 2 : 1) : 0) + (set ? life.cfg.set.share : 0) + friend + (noteOk ? life.cfg.requests.share : 0) + pamuk;   // + the guest's wish honoured, + a happy Pamuk      // dish of the day, set menu and the guest's friendship
    return { pct: steps * b.combo.step + (fast ? b.fast.share : 0) + (favorite ? b.favorite.share : 0) + (event ? b.event.share : 0) + (variety ? b.variety.share : 0) + typed + extraPct, combo: this.combo, fast, favorite, event, variety, guest: c.type ?? null, dish, set, friend, noteOk, pamuk: pamuk > 0 };
  }

  deliverToCustomer(customerId) {
    const c = this.customers.find((x) => x.id === customerId);
    if (!c || !c.orderId) return fail('unknown', 'Bu müşterinin siparişi yok.');
    return this.deliver(c.orderId);
  }

  // ---- persistence ----------------------------------------------------------------------------
  exportState() {
    return {
      nextId: this.nextId,
      customers: this.customers.map((c) => ({ id: c.id, look: c.look, state: c.state, table: c.table, orderId: c.orderId, patience: Math.round(c.patience), ...(c.vip ? { vip: true } : {}), ...(c.type ? { type: c.type } : {}), ...(c.critic ? { critic: true } : {}) })),
      orders: this.orders.map((o) => ({ id: o.id, product: o.product, price: o.price, status: o.status, customerId: o.customerId, ...(o.extra ? { extra: o.extra, extraPrice: o.extraPrice } : {}), ...(o.note ? { note: o.note } : {}) })),
    };
  }

  /** Replaces cafe state with an already-sanitized snapshot (see validateCafe). Nothing runs while the app is closed. */
  importState(state) {
    if (!state) { this.reset(); return; }
    this.nextId = state.nextId;
    this.customers = state.customers.map((c) => ({ ...c }));
    this.orders = state.orders.map((o) => ({ ...o }));
    this.holds = {};                 // tables being cleared are free after a restart
    this.combo = 0; this.comboLeft = 0; this.recentSold = []; this.results = [];
    this.spawnIn = this.nextInterval();
    this.last = null;                // elapsed time while the app was closed is never counted as waiting time
  }
}

const fail = (reason, message) => ({ ok: false, reason, message });

/**
 * Turns saved cafe data into a consistent state. Never throws: problems are repaired and counted in `repaired`.
 * Rules: unknown products / bad numbers are dropped; every seated customer needs a unique valid table and exactly one
 * open order (otherwise they go back to the queue); open orders without a seated owner are cancelled; paid or cancelled
 * orders can no longer have a waiting customer; crowd size is capped.
 */
export function validateCafe(raw, game, cfg = CAFE, looks = LOOKS, queueMax = cfg.queueMax) {
  let repaired = 0;
  const empty = { state: { nextId: 1, customers: [], orders: [] }, repaired: 0 };
  if (raw == null) return empty;
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ...empty, repaired: 1 };
  const statuses = ['open', 'paid', 'cancelled'];

  const orders = [], orderIds = new Set();
  for (const o of Array.isArray(raw.orders) ? raw.orders : []) {
    if (!o || !isId(o.id) || orderIds.has(o.id) || !game.productsDef[o.product] || !Number.isInteger(o.price) || o.price < 0 || !isId(o.customerId)) { repaired++; continue; }
    let status = o.status;
    if (!statuses.includes(status)) { status = 'cancelled'; repaired++; }
    orderIds.add(o.id);
    const extra = o.extra && o.extra !== o.product && game.productsDef[o.extra] ? { extra: o.extra, extraPrice: Number.isInteger(o.extraPrice) && o.extraPrice >= 0 ? o.extraPrice : game.productsDef[o.extra].price } : {};
    orders.push({ id: o.id, product: o.product, price: o.price, status, customerId: o.customerId, ...extra, ...(typeof o.note === 'string' && o.note.length < 30 ? { note: o.note } : {}) });
  }

  const customers = [], custIds = new Set(), usedTables = new Set(), claimed = new Set();
  const maxCrowd = cfg.tables + queueMax;
  for (const c of Array.isArray(raw.customers) ? raw.customers : []) {
    if (!c || !isId(c.id) || custIds.has(c.id) || customers.length >= maxCrowd) { repaired++; continue; }
    const look = looks.includes(c.look) ? c.look : looks[0];
    if (look !== c.look) repaired++;
    const type = GUEST_TYPES.includes(c.type) && cfg.bonuses?.types?.[c.type] ? c.type : null;
    const pm = type ? cfg.bonuses.types[type].patience ?? 1 : 1;
    const max = (state) => Math.round((state === 'queued' ? cfg.queuePatienceSec : cfg.orderPatienceSec) * 1000 * pm);
    let state = c.state === 'seated' ? 'seated' : 'queued';
    if (c.state !== 'seated' && c.state !== 'queued') repaired++;
    let table = null, orderId = null;
    if (state === 'seated') {
      const order = orders.find((o) => o.id === c.orderId);
      const tableOk = Number.isInteger(c.table) && c.table >= 0 && c.table < cfg.tables && !usedTables.has(c.table);
      if (tableOk && order && order.status === 'open' && order.customerId === c.id && !claimed.has(order.id)) {
        table = c.table; orderId = order.id; usedTables.add(table); claimed.add(order.id);
      } else { state = 'queued'; repaired++; }
    }
    const patience = Number.isFinite(c.patience) && c.patience > 0 ? Math.min(c.patience, max(state)) : max(state);
    custIds.add(c.id);
    customers.push({ id: c.id, look, state, table, orderId, patience, ...(c.vip === true ? { vip: true } : {}), ...(type ? { type } : {}), ...(c.critic === true ? { critic: true } : {}) });
  }
  // queue overflow is trimmed in arrival order
  const queued = customers.filter((c) => c.state === 'queued');
  for (const c of queued.slice(queueMax)) { customers.splice(customers.indexOf(c), 1); repaired++; }
  // open orders must belong to a seated customer that references them
  for (const o of orders) {
    if (o.status === 'open' && !customers.some((c) => c.state === 'seated' && c.orderId === o.id)) { o.status = 'cancelled'; repaired++; }
  }
  const maxId = Math.max(0, ...customers.map((c) => c.id), ...orders.map((o) => o.id));
  const nextId = isId(raw.nextId) && raw.nextId > maxId ? raw.nextId : maxId + 1;
  const history = orders.filter((o) => o.status !== 'open').slice(-cfg.history);
  return { state: { nextId, customers, orders: [...orders.filter((o) => o.status === 'open'), ...history].sort((a, b) => a.id - b.id) }, repaired };
}
