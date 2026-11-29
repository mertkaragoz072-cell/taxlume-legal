// Café life: the small daily things around the café that need no new pictures.
//  - dish of the day (the player picks one product a day; Cafe orders it more often and pays a little more for it)
//  - guest letters (an inbox of short notes; some carry a small gift)
//  - the food critic (at most once a day an ordinary-looking guest is a critic; Cafe decides on arrival, this pays the reward)
//  - the special order board (one optional bigger order at a time, delivered from stock)
//  - the Market's deal of the day (one ingredient cheaper; pure, worked out from the date)
// Pure logic, clock from the Game. All gold goes through Game.earn.
import { LIFE, ALBUM, SECRETS } from '../data/economy.js';
import { dateKey, dayNumber } from './daily.js';
import { weekOf, weeklyProduct } from './events.js';

const isInt = (n, max = 1e12) => Number.isInteger(n) && n >= 0 && n < max;
const HOUR = 3600_000, MIN = 60_000;

/** Short notes guests write. {name} is the guest's name, {product} their favourite (or what they had). */
export const LETTERS = [
  'Dışarıda yağmur vardı, içeride {product}. Günün geri kalanını o sıcaklıkla geçirdim.',
  'Sabah işe giderken kokunuzu takip ettim, kendimi kapınızda buldum. İyi ki de bulmuşum.',
  'Uzun bir gündü. Sıcak bir {product} ve pencere kenarında sessiz bir yarım saat… Tam ihtiyacım olan şeydi.',
  'Garsonunuz siparişimi daha söylemeden hatırladı. Böyle küçük şeyler bir kasabayı ev yapıyor.',
  'Torunuma sizden bahsettim. Hafta sonu elinden tutup getireceğim, kendi gözüyle görsün.',
  'Masadaki çiçekleri kim seçiyor bilmiyorum ama her seferinde günümü değiştiriyor.',
  'Bu kasabada uzun zamandır bir yere ait hissetmemiştim. Kafeniz bunu değiştirdi.',
  '{product} tam annemin yaptığı gibiydi. Uzun zamandır bu tadı arıyordum.',
  'Pencere kenarında bir kitabın yarısını bitirdim, farkında bile olmadan. Teşekkürler.',
  'Ufak bir şey bıraktım; kendinize güzel bir kahve ısmarlayın. Siz hep başkalarına ısmarlıyorsunuz.',
];
/** What a guest writes when a new heart of their friendship fills. */
const HEART_LETTERS = [
  'Galiba burası artık benim kafem. Kapıdan girince içim rahatlıyor.',
  'Sabahları önce size uğramadan günüm başlamıyor. Bunu yeni fark ettim.',
  'Burada geçen yarım saat, günün geri kalanını taşımama yetiyor.',
  'Sizinle konuşmak bir dostla konuşmak gibi. Bunu her yerde bulamıyor insan.',
  'Bu kasabada bir evim var, bir de sizin kafeniz. İkisi arasındaki farkı artık bilmiyorum.',
];

/** Guest stories: a title per look; the steps are the same for everyone (visits, favourite, hearts). */
export const STORIES = {
  boy_backpack: 'Mısır\'ın Ödev Masası', girl_basket: 'Ayva\'nın Tarhları', oldman: 'Muhtarın Sabahları', boy_cap: 'Postacının Son Mektubu',
  girl_glasses: 'Leyla\'nın Rafları', girl_red: 'Nar\'ın Yarım Kalan Resmi', grandma: 'Fındık Nine\'nin Defteri', boy_redcap: 'Çırağın Hayali',
};
const STORY_END = 'Bu kasabaya geldiğinde kimse kimseyi tanımıyordu. Şimdi kapından her girişimde biri adımla seslendiriyor. Bunun için teşekkür ederim.';
const THEME_NAMES = { bread: 'Ekmek Şenliği', croissant: 'Kruvasan Haftası', cake: 'Pasta Bayramı', coffee: 'Kahve Haftası', simit: 'Simit Günleri', latte: 'Latte Haftası', cookie: 'Kurabiye Haftası', mocha: 'Mocha Haftası', muffin: 'Muffin Haftası' };

export class Life {
  /** @param {import('./game.js').Game} game */
  constructor(game, cfg = LIFE, rng = Math.random) {
    this.game = game;
    this.cfg = cfg;
    this.rng = rng;
    game.life = this;
    this.secrets = SECRETS;
    for (const [id, def] of Object.entries(SECRETS)) game.registerProduct(id, def);     // secret recipes are products, locked until found
    this.reset();
    game.on('stage', ({ stage }) => this.remember('🏆', `Kafe büyüdü: Aşama ${stage.id} — ${stage.name}`));
    game.on('levelUp', ({ level }) => { if (level % 5 === 0) this.remember('⭐', `Seviye ${level}'e ulaştın`); });
    game.on('critic', ({ fast }) => this.remember('🎩', fast ? 'Gizemli eleştirmen geldi ve 5 yıldız verdi' : 'Gizemli eleştirmen geldi ve 4 yıldız verdi'));
    game.on('friend', ({ look, hearts }) => { if (hearts === 1 || hearts === 5) this.remember(hearts === 5 ? '💖' : '💛', hearts === 5 ? `${ALBUM.names[look] ?? 'Bir müşteri'} ile can dostu oldun` : `${ALBUM.names[look] ?? 'Bir müşteri'} ile dostluk başladı`); });
    game.on('album', ({ look, first, completed }) => { if (completed) this.remember('📖', 'Bütün müşterilerle tanıştın'); else if (first && game.album?.count() === 1) this.remember('🐱', `İlk müşterin ${ALBUM.names[look] ?? 'bir müşteri'} geldi`); });
    game.on('customer', (e) => { if (e?.type === 'leave') this.guestLeft(e); });
    game.on('change', (e) => { if (e?.type !== 'load') this.rollDay(); if (e?.type === 'sale' && game.stats.soldTotal === 1) this.remember('☕', 'İlk satışını yaptın, kafe açıldı!'); });
  }

  // ---- memories ----------------------------------------------------------------------------------------------------
  /** Adds a line to the memory book (the café's own story; at most 60 kept). */
  remember(icon, text) {
    this.memories.unshift({ t: this.game.clock(), icon, text: String(text).slice(0, 120) });
    if (this.memories.length > 60) this.memories.length = 60;
  }

  // ---- popularity ------------------------------------------------------------------------------------------------
  /** The café's popularity title now: { i, name, points, next (points of the next title or null), arrival }. */
  popTitle(points = this.popularity) {
    const c = this.cfg.popularity;
    if (!c) return { i: 0, name: '', points: 0, next: null, arrival: 0 };
    let i = 0; while (i + 1 < c.at.length && points >= c.at[i + 1]) i++;
    return { i, name: c.names[i], points, next: c.at[i + 1] ?? null, from: c.at[i], arrival: c.arrival[i] };
  }
  /** Factor on the gap between arriving guests (< 1 = more guests). */
  arrivalFactor() { return (1 - this.popTitle().arrival) * (1 - (this.game.meta?.bonus('arrival') ?? 0)); }   // + the town park
  /** A guest left: happy ones raise popularity (more when served fast), one who gave up lowers it a little. */
  guestLeft(e) {
    const c = this.cfg.popularity;
    if (!c || e.id == null) return;
    const before = this.popTitle().i;
    const d = e.happy ? (e.income ? c.happy + (e.bonus?.fast ? c.fast : 0) : 0) : -c.sad;
    if (!d) return;
    this.popularity = Math.max(0, Math.min(c.max, Math.round((this.popularity + d) * 10) / 10));
    const t = this.popTitle();
    if (t.i > before) { this.remember('🌟', `Kafe artık "${t.name}"`); this.game.emit('popularity', { title: t, up: true }); }
    else if (t.i < before) this.game.emit('popularity', { title: t, up: false });
  }

  // ---- the end of the day ------------------------------------------------------------------------------------------
  counters() {
    const st = this.game.stats, al = this.game.album;
    return { sold: st.soldTotal, earned: st.goldEarned, made: st.producedTotal, per: { ...st.sold }, hearts: al ? al.looks.reduce((n, l) => n + al.heartsOf(l), 0) : 0, critics: this.critics };
  }
  /** On the first change of a new calendar day: the finished day becomes the summary (shown once) and today's counters start. */
  rollDay() {
    const d = this.today();
    if (this.day?.date === d) return false;
    const prev = this.day, now = this.counters();
    if (prev && prev.date < d) {
      const per = Object.entries(now.per).map(([id, n]) => [id, n - (prev.per?.[id] ?? 0)]).sort((a, b) => b[1] - a[1]);
      const sum = { date: prev.date, sold: now.sold - prev.sold, earned: now.earned - prev.earned, made: now.made - prev.made, best: per[0]?.[1] > 0 ? per[0][0] : null, hearts: now.hearts - prev.hearts, critics: now.critics - prev.critics, seen: false };
      if (sum.sold > 0 || sum.made > 0) this.summary = sum;
    }
    this.day = { date: d, ...now };
    return true;
  }
  /** The summary of the last day played, once (null when there is none or it was shown). */
  takeSummary() { const s = this.summary; if (!s || s.seen) return null; s.seen = true; this.game.emit('change', { type: 'summary' }); return s; }

  // ---- petting -----------------------------------------------------------------------------------------------------
  /** The player petted a cat: hearts on screen, and the first few pets of a day pay a little. */
  pet() {
    const c = this.cfg.pet, d = this.today();
    if (this.pets.date !== d) this.pets = { date: d, n: 0 };
    this.pets.n++; this.petsTotal++;
    const gold = c && this.pets.n <= c.paid ? this.game.earn(c.gold, 'pet', 'Kedi sevgisi') : 0;
    if (this.petsTotal === 1) this.remember('🐾', 'İlk kez bir kediyi sevdin');
    this.game.emit('change', { type: 'pet', gold });
    return { gold, left: c ? Math.max(0, c.paid - this.pets.n) : 0 };
  }

  // ---- weekend market ----------------------------------------------------------------------------------------------
  /** True on Saturdays and Sundays. */
  weekendOpen() { const g = new Date(this.game.clock()).getDay(); return g === 0 || g === 6; }
  weekendLeft() { const d = this.today(); return this.cfg.weekend.perDay - (this.weekend.date === d ? this.weekend.n : 0); }
  /** Sells `n` units of `id` at the weekend market (the guest price, no bonuses). */
  sellWeekend(id, n = 1) {
    const def = this.game.productsDef[id];
    if (!this.weekendOpen()) return { ok: false, message: 'Pazar tezgâhı sadece cumartesi ve pazar kurulur.' };
    if (!def || !Number.isSafeInteger(n) || n < 1) return { ok: false, message: 'Geçersiz satış.' };
    const left = this.weekendLeft();
    if (left < 1) return { ok: false, message: 'Bugünkü pazar satışı doldu, yarın yine gel.' };
    n = Math.min(n, left, this.game.products[id]);
    if (n < 1) return { ok: false, message: `Stokta ${def.name} yok.` };
    const d = this.today();
    if (this.weekend.date !== d) this.weekend = { date: d, n: 0 };
    this.weekend.n += n;
    this.game.products[id] -= n;
    const gold = this.game.earn(this.game.unitEconomics(id).customer * n, 'weekend', `Pazar tezgâhı: ${def.name} ×${n}`);
    this.game.recordSold(id, n);
    this.game.emit('change', { type: 'sell', product: id, qty: n });
    return { ok: true, gold, n };
  }

  // ---- guest stories -----------------------------------------------------------------------------------------------
  /** A guest's story with its three steps: { title, steps: [{ text, done, claimed, gold }], next, finished }. */
  story(look) {
    const al = this.game.album, c = this.cfg.stories, e = al?.entry(look), fav = this.game.cafe?.favoriteOf(look), favName = fav ? this.game.productsDef[fav]?.name : 'favorisi';
    const got = this.stories[look] ?? 0;
    const steps = [
      { text: `${c.visits} kez servis et`, done: (e?.served ?? 0) >= c.visits, have: Math.min(c.visits, e?.served ?? 0), need: c.visits },
      { text: `Favorisini sun (${e?.fav ? favName : '?'})`, done: !!e?.fav, have: e?.fav ? 1 : 0, need: 1 },
      { text: `${c.hearts} dostluk kalbine ulaş`, done: (al?.heartsOf(look) ?? 0) >= c.hearts, have: Math.min(c.hearts, al?.heartsOf(look) ?? 0), need: c.hearts },
    ].map((s, i) => ({ ...s, claimed: i < got, gold: c.gold[i] }));
    return { look, title: STORIES[look] ?? 'Müşterinin Hikâyesi', steps, next: got < 3 ? got : null, finished: got >= 3 };
  }
  storiesReady() { return (this.game.album?.looks ?? []).filter((l) => { const s = this.story(l); return s.next != null && s.steps[s.next].done; }).length; }
  /** Collects the next step of a guest's story (in order, once each); the last step brings a letter. */
  claimStory(look) {
    const s = this.story(look);
    if (s.next == null) return { ok: false, message: 'Bu hikâye tamamlandı.' };
    const step = s.steps[s.next];
    if (!step.done) return { ok: false, message: `${s.title}: ${step.text} (${step.have}/${step.need}).` };
    this.stories[look] = s.next + 1;
    const gold = this.game.earn(step.gold, 'story', `${s.title}: ${s.next + 1}. bölüm`);
    if (this.stories[look] === 3) { this.addLetter(ALBUM.names[look] ?? 'Bir müşteri', STORY_END, 0, true); this.remember('📗', `"${s.title}" hikâyesi tamamlandı`); }
    this.game.emit('change', { type: 'story', look });
    return { ok: true, gold, finished: this.stories[look] === 3 };
  }

  // ---- weekly theme ------------------------------------------------------------------------------------------------
  /** This week's theme: { name, product, target, progress, complete, claimed, gold } (null before any product is unlocked). */
  weekTheme() {
    const c = this.cfg.theme, w = weekOf(this.game.clock()), product = weeklyProduct(this.game);
    if (!c || !product) return null;
    if (this.theme.week !== w || this.theme.product !== product) this.theme = { week: w, product, base: this.game.stats.sold[product] ?? 0, claimed: false };
    const m = this.stage(), target = c.target * m, progress = Math.min(target, Math.max(0, (this.game.stats.sold[product] ?? 0) - this.theme.base));
    return { name: THEME_NAMES[product] ?? `${this.game.productsDef[product].name} Haftası`, product, target, progress, complete: progress >= target, claimed: this.theme.claimed, gold: c.gold * m };
  }
  claimTheme() {
    const t = this.weekTheme();
    if (!t) return { ok: false, message: 'Bu hafta tema yok.' };
    if (t.claimed) return { ok: false, message: 'Bu haftanın ödülü alındı.' };
    if (!t.complete) return { ok: false, message: `${t.name}: ${t.progress}/${t.target}.` };
    this.theme.claimed = true;
    const gold = this.game.earn(t.gold, 'theme', t.name);
    this.remember('🎉', `${t.name} tamamlandı`);
    this.game.emit('change', { type: 'theme' });
    return { ok: true, gold };
  }

  reset() {
    this.menu = { date: null, product: null };        // dish of the day
    this.letters = [];                                // newest first: { id, from, text, gift, read, claimed, t }
    this.nextLetter = 1;
    this.lettersToday = { date: null, n: 0 };
    this.criticToday = null;                          // date a critic already came (one a day)
    this.critics = 0;                                 // critics served (lifetime)
    this.order = null;                                // the special order: { id, items: {product: n}, reward, until }
    this.orderRest = 0;                               // ms timestamp before which no new special order appears
    this.ordersDone = 0;
    this.nextOrder = 1;
    this.pets = { date: null, n: 0 };                  // cats petted today
    this.petsTotal = 0;
    this.day = null;                                  // today's starting counters: { date, sold, earned, made, per: {product: sold}, hearts, critics }
    this.summary = null;                              // the last finished day, shown once: { date, sold, earned, made, best, hearts, critics, seen }
    this.memories = [];                               // newest first: { t, icon, text } (the café's story)
    this.weekend = { date: null, n: 0 };              // units sold at the weekend market today
    this.stories = {};                                // look -> steps collected (0..3)
    this.theme = { week: null, base: 0, claimed: false };
    this.popularity = this.cfg.popularity?.start ?? 0;
    this.discovered = new Set();                      // secret recipes found
    this.delivery = { req: null, sentAt: null, rest: 0, done: 0, next: 1 };
    this.luckDate = null;                             // the day the surprise box was opened
    this.pamuk = { fedAt: null, pets: { date: null, n: 0 } };
  }

  // ---- secret recipes ----------------------------------------------------------------------------------------------
  isSecret(id) { return !!this.secrets[id]; }
  /** The product whose recipe is exactly what is in the bowl (secret or not), or null. */
  matchRecipe(bowl) {
    const keys = Object.keys(bowl).filter((k) => bowl[k] > 0);
    for (const [id, d] of Object.entries(this.game.productsDef)) {
      const need = Object.entries(d.ingredients);
      if (need.length === keys.length && need.every(([k, n]) => bowl[k] === n)) return id;
    }
    return null;
  }
  /** A secret recipe found: it can be made and ordered from now on. */
  discover(id) {
    if (!this.isSecret(id) || this.discovered.has(id)) return false;
    this.discovered.add(id);
    this.remember('🔍', `Gizli tarif bulundu: ${this.secrets[id].name}`);
    this.game.emit('secret', { id, def: this.secrets[id] });
    this.game.emit('change', { type: 'secret', id });
    return true;
  }

  // ---- guest requests ----------------------------------------------------------------------------------------------
  /** A note for a new order (or null): only from the level and with the chance in LIFE.requests. */
  rollNote(rng) {
    const c = this.cfg.requests;
    if (!c || this.level() < c.minLevel || rng() >= c.chance) return null;
    return c.notes[Math.floor(rng() * c.notes.length)];
  }

  // ---- deliveries --------------------------------------------------------------------------------------------------
  /** { state: 'locked' | 'resting' | 'request' | 'out' | 'back', req, left } */
  deliveryState() {
    const c = this.cfg.delivery, d = this.delivery, now = this.game.clock();
    if (!c || this.level() < c.minLevel) return { state: 'locked' };
    if (d.sentAt != null) { const left = d.sentAt + c.minutes * 60_000 - now; return { state: left > 0 ? 'out' : 'back', req: d.req, left: Math.max(0, left) }; }
    if (!d.req) {
      if (now < d.rest) return { state: 'resting', left: d.rest - now };
      const ids = this.unlocked(); if (!ids.length) return { state: 'resting', left: 0 };
      const id = ids[Math.floor(this.rng() * ids.length)], n = 1 + Math.floor(this.rng() * 2);
      d.req = { id: d.next++, from: c.from[Math.floor(this.rng() * c.from.length)], items: { [id]: n }, reward: Math.round(this.game.unitEconomics(id).customer * n * c.reward) };
    }
    return { state: 'request', req: d.req };
  }
  /** Sends the requested products with the courier (taken from stock now). */
  sendDelivery() {
    const s = this.deliveryState();
    if (s.state !== 'request') return { ok: false, message: 'Şu an gönderilecek paket yok.' };
    const short = Object.entries(s.req.items).find(([id, n]) => (this.game.products[id] ?? 0) < n);
    if (short) return { ok: false, message: `Vitrinde ${short[1]} ${this.game.productsDef[short[0]].name} gerekli.` };
    for (const [id, n] of Object.entries(s.req.items)) { this.game.products[id] -= n; this.game.recordSold(id, n); }
    this.delivery.sentAt = this.game.clock();
    this.game.emit('change', { type: 'delivery' });
    return { ok: true };
  }
  /** The courier is back: collect the payment. */
  collectDelivery() {
    const s = this.deliveryState();
    if (s.state !== 'back') return { ok: false, message: s.state === 'out' ? 'Kurye henüz dönmedi.' : 'Toplanacak ödeme yok.' };
    const gold = this.game.earn(s.req.reward, 'delivery', `Paket servis: ${s.req.from}`);
    this.delivery = { ...this.delivery, req: null, sentAt: null, rest: this.game.clock() + this.cfg.delivery.rest * 60_000, done: this.delivery.done + 1 };
    this.game.emit('change', { type: 'delivery', gold });
    return { ok: true, gold, from: s.req.from };
  }

  // ---- the daily surprise box --------------------------------------------------------------------------------------
  luckReady() { return this.luckDate !== this.today(); }
  openLuck() {
    if (!this.luckReady()) return { ok: false, message: 'Bugünün kutusu açıldı. Yarın yine gel!' };
    const c = this.cfg.luck, m = this.stage();
    this.luckDate = this.today();
    const roll = this.rng();
    let out;
    if (roll < c.gemsChance) { const gems = 1 + Math.floor(this.rng() * 3); this.game.player.gems = (this.game.player.gems ?? 0) + gems; out = { gems }; }
    else if (roll < 0.45) {
      const ids = Object.keys(this.game.ingredientsDef), id = ids[Math.floor(this.rng() * ids.length)], n = c.ingredients[0] + Math.floor(this.rng() * (c.ingredients[1] - c.ingredients[0] + 1));
      this.game.ingredients[id] += n; out = { ingredient: id, n };
    } else out = { gold: this.game.earn(Math.round((c.gold[0] + this.rng() * (c.gold[1] - c.gold[0])) * m), 'luck', 'Sürpriz kutusu') };
    this.game.emit('change', { type: 'luck' });
    return { ok: true, ...out };
  }

  // ---- Pamuk, the café cat -----------------------------------------------------------------------------------------
  pamukHungry() { const f = this.pamuk.fedAt; return f == null || this.game.clock() - f > this.cfg.pamuk.hungryH * 3600_000 || f > this.game.clock() + 60_000; }
  pamukShare() { return this.cfg.pamuk && !this.pamukHungry() ? this.cfg.pamuk.share : 0; }
  feedPamuk() {
    if (!this.pamukHungry()) return { ok: false, message: 'Pamuk tok, şimdi biraz uyumak istiyor.' };
    if ((this.game.ingredients.milk ?? 0) < 1) return { ok: false, message: 'Pamuk süt istiyor ama depoda süt yok.' };
    this.game.ingredients.milk -= 1;
    this.pamuk.fedAt = this.game.clock();
    if (!this.memories.some((m) => /Pamuk/.test(m.text))) this.remember('🐈', 'Kafenin kedisi Pamuk ile tanıştın');
    this.game.emit('change', { type: 'pamuk' });
    return { ok: true };
  }

  today() { return dateKey(this.game.clock()); }
  level() { return this.game.progression?.level ?? 1; }
  stage() { return this.game.shop?.stageId ?? 1; }
  unlocked() { return Object.keys(this.game.productsDef).filter((id) => this.game.isUnlocked(id)); }

  // ---- dish of the day ---------------------------------------------------------------------------------------------
  /** Today's dish, or null when none is picked yet today (yesterday's pick has run out). */
  dish() { return this.menu.date === this.today() && this.menu.product && this.game.isUnlocked(this.menu.product) ? this.menu.product : null; }
  /** Picks (or changes) today's dish. */
  setDish(id) {
    if (!this.game.productsDef[id] || !this.game.isUnlocked(id)) return { ok: false, message: 'Bu ürün henüz açılmadı.' };
    this.menu = { date: this.today(), product: id };
    this.game.emit('change', { type: 'menu', product: id });
    return { ok: true };
  }

  // ---- deal of the day ---------------------------------------------------------------------------------------------
  /** The Market ingredient that is cheaper today (changes every day, the same all day). */
  deal(items = this.game.marketDef.items) {
    if (!this.cfg.deals || !items.length) return null;
    const n = dayNumber(this.today());
    return items[((Number.isFinite(n) ? n : 0) % items.length + items.length) % items.length];
  }
  /** Price of one unit of an ingredient today (the deal is applied here only). */
  price(id) {
    const base = this.game.ingredientsDef[id].price;
    return id === this.deal() ? Math.max(1, Math.round(base * (1 - this.cfg.deals.off))) : base;
  }

  // ---- letters -----------------------------------------------------------------------------------------------------
  unread() { return this.letters.filter((l) => !l.read || (l.gift && !l.claimed)).length; }
  addLetter(from, text, gift = 0, quiet = false) {
    const l = { id: this.nextLetter++, from, text, gift: Math.max(0, Math.round(gift)), read: false, claimed: false, t: this.game.clock() };
    this.letters.unshift(l);
    // the inbox keeps `max` letters; an unclaimed gift is never dropped before older read letters
    while (this.letters.length > this.cfg.letters.max) {
      const i = this.letters.map((x) => !x.gift || x.claimed).lastIndexOf(true);
      this.letters.splice(i >= 0 ? i : this.letters.length - 1, 1);
    }
    this.game.emit('letter', { ...l, quiet });
    this.game.emit('change', { type: 'letter' });
    return l;
  }
  /** Marks a letter read and pays its gift (once). */
  open(id) {
    const l = this.letters.find((x) => x.id === id);
    if (!l) return { ok: false, message: 'Mektup bulunamadı.' };
    l.read = true;
    let gold = 0;
    if (l.gift && !l.claimed) { l.claimed = true; gold = this.game.earn(l.gift, 'letter', `Mektup hediyesi: ${l.from}`); }
    this.game.emit('change', { type: 'letterRead' });
    return { ok: true, gold };
  }
  /** After a happy sale: maybe a short note from that guest (at most `perDay` a day). */
  maybeLetter(look, product) {
    const c = this.cfg.letters, d = this.today();
    if (this.lettersToday.date !== d) this.lettersToday = { date: d, n: 0 };
    if (this.lettersToday.n >= c.perDay || this.rng() >= c.chance) return null;
    this.lettersToday.n++;
    const text = LETTERS[Math.floor(this.rng() * LETTERS.length)].replace('{product}', this.game.productsDef[product]?.name ?? 'Kahveniz');
    const gift = this.rng() < c.giftChance ? c.gift[0] + Math.floor(this.rng() * (c.gift[1] - c.gift[0] + 1)) : 0;
    return this.addLetter(ALBUM.names[look] ?? 'Bir müşteri', text, gift);
  }
  /** A guest's friendship grew a heart: they write about it. */
  heartLetter(look, hearts) { return this.addLetter(ALBUM.names[look] ?? 'Bir müşteri', `${'♥'.repeat(hearts)}  ${HEART_LETTERS[Math.min(HEART_LETTERS.length, hearts) - 1]}`, 0, true); }

  // ---- the food critic ---------------------------------------------------------------------------------------------
  /** Whether a guest arriving now should secretly be a critic (one random number, drawn only when one can come today). */
  rollCritic() {
    const c = this.cfg.critic, m = this.game.meta;
    if (c && m?.inviteCritic) { m.inviteCritic = false; return true; }          // invited from the gem shop: comes next, whatever the day
    if (!c || this.level() < c.minLevel || this.criticToday === this.today()) return false;
    if (this.rng() >= c.chance) return false;
    this.criticToday = this.today();
    return true;
  }
  /** Reward of a critic served happily: gold (grows with the stage) and gems; a review arrives as a letter. */
  criticServed(look, fast) {
    const c = this.cfg.critic, gold = Math.round((c.gold + c.perStage * (this.stage() - 1)) * (fast ? 1.5 : 1));
    this.critics++;
    const paid = this.game.earn(gold, 'critic', 'Gizemli eleştirmen');
    if (c.gems) this.game.player.gems = (this.game.player.gems ?? 0) + c.gems;
    this.addLetter('Gizemli Eleştirmen', fast ? '★★★★★  Sıcacık, hızlı ve gülümseyerek servis. Kasabanın en iyi kafesi!' : '★★★★  Lezzetli ve huzurlu. Servis biraz daha hızlı olabilirdi ama yine geleceğim.');
    this.game.emit('critic', { look, gold: paid, gems: c.gems, fast });
    return { gold: paid, gems: c.gems };
  }

  // ---- special order board -----------------------------------------------------------------------------------------
  /** The current special order with its state, rolling a new one when it is time (null below the level or while resting). */
  special() {
    const c = this.cfg.orders, now = this.game.clock();
    if (!c || this.level() < c.minLevel) return null;
    if (this.order && now > this.order.until) { this.order = null; this.orderRest = now + c.restMin * MIN; }     // ran out: no penalty, a new one soon
    if (!this.order && now >= this.orderRest) this.order = this.makeOrder(now);
    if (!this.order) return { resting: true, left: Math.max(0, this.orderRest - now) };
    const items = Object.entries(this.order.items).map(([id, n]) => ({ id, need: n, have: Math.min(n, this.game.products[id] ?? 0) }));
    return { ...this.order, items, ready: items.every((i) => i.have >= i.need), left: Math.max(0, this.order.until - now) };
  }
  makeOrder(now) {
    const ids = this.unlocked();
    if (!ids.length) return null;
    const c = this.cfg.orders, pick = [];
    const first = Math.floor(this.rng() * ids.length);                        // two different products, without a retry loop
    pick.push(ids[first]);
    if (ids.length > 1) pick.push(ids[(first + 1 + Math.floor(this.rng() * (ids.length - 1))) % ids.length]);
    const items = {}, cap = Math.max(2, Math.min(8, this.game.showcaseLimit()));
    for (const id of pick) items[id] = Math.min(cap, 2 + Math.floor(this.rng() * 2));      // a small order: 2 or 3 of each
    const value = Object.entries(items).reduce((s, [id, n]) => s + this.game.unitEconomics(id).customer * n, 0);
    const who = ['Okul gezisi', 'Kitapçının kutlaması', 'Komşunun doğum günü', 'Kasaba şenliği', 'Çiçekçinin toplantısı', 'Pazar kahvaltısı'][Math.floor(this.rng() * 6)];
    return { id: this.nextOrder++, who, items, reward: Math.round(value * c.reward), until: now + c.hours * HOUR };
  }
  /** Delivers the special order from stock (one atomic step: stock, gold, XP, a new order after a short rest). */
  deliverSpecial() {
    const s = this.special();
    if (!s || s.resting) return { ok: false, message: 'Şu an özel sipariş yok.' };
    if (!s.ready) return { ok: false, message: `Eksik: ${s.items.filter((i) => i.have < i.need).map((i) => `${i.need - i.have} ${this.game.productsDef[i.id].name}`).join(', ')}.` };
    for (const i of s.items) this.game.products[i.id] -= i.need;
    for (const i of s.items) this.game.recordSold(i.id, i.need);
    const gold = this.game.earn(s.reward, 'order', `Özel sipariş: ${s.who}`);
    this.game.progression?.gain?.(this.cfg.orders.xp);
    this.ordersDone++;
    this.order = null;
    this.orderRest = this.game.clock() + this.cfg.orders.restMin * MIN;
    this.game.emit('change', { type: 'order', gold });
    return { ok: true, gold, who: s.who };
  }

  // ---- persistence -------------------------------------------------------------------------------------------------
  exportState() {
    return {
      menu: { ...this.menu }, letters: this.letters.map((l) => ({ ...l })), nextLetter: this.nextLetter, lettersToday: { ...this.lettersToday },
      criticToday: this.criticToday, critics: this.critics, order: this.order ? { ...this.order, items: { ...this.order.items } } : null, orderRest: this.orderRest, ordersDone: this.ordersDone, nextOrder: this.nextOrder,
      pets: { ...this.pets }, petsTotal: this.petsTotal, day: this.day ? { ...this.day, per: { ...this.day.per } } : null, summary: this.summary ? { ...this.summary } : null,
      memories: this.memories.map((m) => ({ ...m })), weekend: { ...this.weekend }, stories: { ...this.stories }, theme: { ...this.theme }, popularity: this.popularity, discovered: [...this.discovered], delivery: JSON.parse(JSON.stringify(this.delivery)), luckDate: this.luckDate, pamuk: JSON.parse(JSON.stringify(this.pamuk)),
    };
  }
  importState(s) {
    this.reset();
    if (!s) return;
    Object.assign(this, { menu: s.menu, letters: s.letters, nextLetter: s.nextLetter, lettersToday: s.lettersToday, criticToday: s.criticToday, critics: s.critics, order: s.order, orderRest: s.orderRest, ordersDone: s.ordersDone, nextOrder: s.nextOrder });
    for (const k of ['pets', 'petsTotal', 'day', 'summary', 'memories', 'weekend', 'stories', 'theme', 'popularity', 'delivery', 'luckDate', 'pamuk']) if (s[k] !== undefined) this[k] = s[k];
    this.discovered = new Set(s.discovered ?? []);
  }
}

/** Sanitizes saved café-life data; never throws (anything odd falls back to the default). */
export function validateLife(raw, game) {
  const date = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  const str = (t, n) => (typeof t === 'string' ? t.slice(0, n) : '');
  if (!raw || typeof raw !== 'object') return null;
  const letters = (Array.isArray(raw.letters) ? raw.letters : []).filter((l) => l && isInt(l.id) && typeof l.text === 'string').slice(0, LIFE.letters.max)
    .map((l) => ({ id: l.id, from: str(l.from, 40), text: str(l.text, 200), gift: isInt(l.gift, 1e6) ? l.gift : 0, read: l.read === true, claimed: l.claimed === true, t: isInt(l.t, 1e14) ? l.t : 0 }));
  let order = null;
  if (raw.order && typeof raw.order === 'object' && raw.order.items && typeof raw.order.items === 'object') {
    const items = Object.fromEntries(Object.entries(raw.order.items).filter(([id, n]) => game.productsDef[id] && isInt(n, 1000) && n > 0));
    if (Object.keys(items).length && isInt(raw.order.reward, 1e9) && isInt(raw.order.until, 1e14)) order = { id: isInt(raw.order.id) ? raw.order.id : 1, who: str(raw.order.who, 40) || 'Özel sipariş', items, reward: raw.order.reward, until: raw.order.until };
  }
  const maxId = Math.max(0, ...letters.map((l) => l.id));
  return {
    menu: { date: date(raw.menu?.date), product: game.productsDef[raw.menu?.product] ? raw.menu.product : null },
    letters, nextLetter: isInt(raw.nextLetter) && raw.nextLetter > maxId ? raw.nextLetter : maxId + 1,
    lettersToday: { date: date(raw.lettersToday?.date), n: isInt(raw.lettersToday?.n, 100) ? raw.lettersToday.n : 0 },
    criticToday: date(raw.criticToday), critics: isInt(raw.critics) ? raw.critics : 0,
    order, orderRest: isInt(raw.orderRest, 1e14) ? raw.orderRest : 0, ordersDone: isInt(raw.ordersDone) ? raw.ordersDone : 0, nextOrder: isInt(raw.nextOrder) && raw.nextOrder > 0 ? raw.nextOrder : (order ? order.id + 1 : 1),
    pets: { date: date(raw.pets?.date), n: isInt(raw.pets?.n, 1e6) ? raw.pets.n : 0 }, petsTotal: isInt(raw.petsTotal) ? raw.petsTotal : 0,
    day: counters(raw.day, true), summary: counters(raw.summary, false),
    memories: (Array.isArray(raw.memories) ? raw.memories : []).filter((m) => m && typeof m.text === 'string').slice(0, 60).map((m) => ({ t: isInt(m.t, 1e14) ? m.t : 0, icon: str(m.icon, 4) || '•', text: str(m.text, 120) })),
    weekend: { date: date(raw.weekend?.date), n: isInt(raw.weekend?.n, 1e4) ? raw.weekend.n : 0 },
    stories: Object.fromEntries(Object.entries(raw.stories && typeof raw.stories === 'object' ? raw.stories : {}).filter(([l, n]) => ALBUM.names[l] && isInt(n, 4))),
    discovered: (Array.isArray(raw.discovered) ? raw.discovered : []).filter((id) => SECRETS[id]),
    delivery: (() => { const d = raw.delivery; if (!d || typeof d !== 'object') return undefined; const r = d.req && typeof d.req === 'object' && d.req.items && Object.keys(d.req.items).every((id) => game.productsDef[id]) && isInt(d.req.reward, 1e9) ? { id: isInt(d.req.id) ? d.req.id : 1, from: str(d.req.from, 30), items: Object.fromEntries(Object.entries(d.req.items).filter(([, n]) => isInt(n, 100))), reward: d.req.reward } : null;
      return { req: r, sentAt: r && isInt(d.sentAt, 1e14) ? d.sentAt : null, rest: isInt(d.rest, 1e14) ? d.rest : 0, done: isInt(d.done) ? d.done : 0, next: isInt(d.next) && d.next > 0 ? d.next : 1 }; })(),
    luckDate: date(raw.luckDate),
    pamuk: { fedAt: isInt(raw.pamuk?.fedAt, 1e14) ? raw.pamuk.fedAt : null, pets: { date: date(raw.pamuk?.pets?.date), n: isInt(raw.pamuk?.pets?.n, 1e4) ? raw.pamuk.pets.n : 0 } },
    popularity: Number.isFinite(raw.popularity) ? Math.max(0, Math.min(LIFE.popularity?.max ?? 100, raw.popularity)) : (LIFE.popularity?.start ?? 0),
    theme: { week: Number.isInteger(raw.theme?.week) ? raw.theme.week : null, product: game.productsDef[raw.theme?.product] ? raw.theme.product : undefined, base: isInt(raw.theme?.base) ? raw.theme.base : 0, claimed: raw.theme?.claimed === true },
  };
  function counters(c, isDay) {
    if (!c || typeof c !== 'object' || !date(c.date)) return null;
    const n = (k) => (Number.isInteger(c[k]) && Math.abs(c[k]) < 1e12 ? c[k] : 0);
    const out = { date: c.date, sold: n('sold'), earned: n('earned'), made: n('made'), hearts: n('hearts'), critics: n('critics') };
    if (isDay) out.per = Object.fromEntries(Object.entries(c.per && typeof c.per === 'object' ? c.per : {}).filter(([id, v]) => game.productsDef[id] && isInt(v)));
    else { out.best = game.productsDef[c.best] ? c.best : null; out.seen = c.seen === true; }
    return out;
  }
}
