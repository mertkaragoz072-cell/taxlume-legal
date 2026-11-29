// Long-term play: the gem shop, the café's story (chapters), recipe mastery, town projects, the 30-day calendar, staff experience,
// seasons and the "what next?" hint. Pure logic, clock from the Game; all gold goes through Game.earn / Game.spend. Everything here is kept
// when a new branch opens (it belongs to the player, not to one café).
import { ALBUM } from '../data/economy.js';
import { dateKey } from './daily.js';

const isInt = (n, max = 1e12) => Number.isInteger(n) && n >= 0 && n < max;

/** Gem shop: `perk` items are bought once and last forever; `use` items are spent. */
export const GEM_SHOP = [
  { id: 'queue', kind: 'perk', icon: '🔥', name: 'Uzun Sıra', desc: 'Her makinenin sırasına bir yer daha.', gems: 60 },
  { id: 'patience', kind: 'perk', icon: '🫖', name: 'Sabırlı Müşteriler', desc: 'Müşteriler %15 daha uzun bekler.', gems: 50 },
  { id: 'dish', kind: 'perk', icon: '📋', name: 'Ünlü Menü', desc: 'Günün menüsü iki kat kazandırır.', gems: 40 },
  { id: 'till', kind: 'perk', icon: '💰', name: 'Büyük Kasa', desc: 'Sen yokken kasada %50 daha çok para birikir.', gems: 40 },
  { id: 'luck', kind: 'use', icon: '🎁', name: 'Ekstra Sürpriz Kutusu', desc: 'Bugün bir sürpriz kutusu daha aç.', gems: 6 },
  { id: 'critic', kind: 'use', icon: '🎩', name: 'Eleştirmen Daveti', desc: 'Sıradaki müşteri gizemli eleştirmen olur.', gems: 12 },
  { id: 'rush', kind: 'use', icon: '⚡', name: 'Hızlı Fırın', desc: 'Makinelerde pişen her şey hemen hazır olur.', gems: 3 },
];

/** Recipe mastery: units made of a product for each star; every star adds `share` to that product's sales. */
export const MASTERY = { stars: [25, 100, 300, 800, 2000], share: 0.03 };

/**
 * Town projects: the town square starts run-down (a dry fountain, wilted beds and a broken bench, dead lamps, worn signs, cracked stones)
 * and every project repairs one corner of it, which the town scene shows. Donate products and gold over days; a finished project gives
 * the café a lasting bonus. `spot` is where the corner is on the town picture: the tap area (unless `tap` is false) and where its repair plate hangs.
 */
export const PROJECTS = [
  { id: 'fountain', icon: '⛲', name: 'Çeşme', desc: 'Meydanın ortasındaki çeşme bir kış donup çatladı, o günden beri kuru. Kemal Usta havuzu onarıp boruları yenileyebilir.', done: 'Çeşme yeniden akıyor. Akşamları gençler kenarında buluşmaya başladı.', need: { gold: 1500, bread: 25, coffee: 25 }, bonus: { sale: 0.02 }, bonusText: 'Bütün satışlar +%2', spot: { box: [775, 820, 1024, 1110], plate: [905, 800] } },
  { id: 'garden', icon: '🌷', name: 'Bahçe ve Bank', desc: 'Ayva yıllardır bu tarhları sulamaya çalışıyor ama tek başına yetişemiyor. Bankın tahtası da kırık; Muhtar Rıfat oturacak yer bulamıyor.', done: 'Tarhlar çiçek açtı, bank yenilendi. Muhtar Rıfat\'ın öğleden sonraları artık orada geçiyor.', need: { gold: 6000, bread: 60, croissant: 40 }, bonus: { arrival: 0.04 }, bonusText: 'Müşteriler %4 daha sık gelir', spot: { box: [0, 900, 210, 1110], plate: [105, 890] } },
  { id: 'lamps', icon: '🏮', name: 'Sokak Lambaları', desc: 'Lambaların camları kırık; akşam olunca meydan kararıyor, herkes evine çekiliyor. Işık olursa akşamlar da yaşar.', done: 'Lambalar yanıyor. Kasaba artık akşamları da sokakta.', need: { gold: 18000, coffee: 100, latte: 60 }, bonus: { speed: 0.04 }, bonusText: 'Üretim %4 daha hızlı', spot: { box: [0, 170, 80, 640], plate: [110, 470] } },
  { id: 'signs', icon: '📋', name: 'Pano ve Tabelalar', desc: 'Panodaki ilanlar sararmış, tabelaların boyası dökülmüş. Nar "Bana boya alın, gerisini ben hallederim," diyor.', done: 'Nar tabelaları baştan boyadı, pano taze ilanlarla doldu.', need: { gold: 45000, cake: 60, simit: 120 }, bonus: { sale: 0.03 }, bonusText: 'Bütün satışlar +%3', spot: { box: [0, 690, 160, 890], plate: [80, 670], tap: false } },   // the board and the map sign keep their own taps
  { id: 'plaza', icon: '🧱', name: 'Meydan Taşları', desc: 'Taşlar çatlamış, aralarından ot bitmiş; Postacı Tarçın\'ın bisikleti her gün takılıyor. Meydanın baştan döşenmesi gerek.', done: 'Meydan yeni taşlarla döşendi. Çocuklar yeniden seksek oynuyor.', need: { gold: 100000, croissant: 250, mocha: 150, kurabiye: 80 }, bonus: { arrival: 0.05 }, bonusText: 'Müşteriler %5 daha sık gelir', spot: { circle: [512, 1000, 120], plate: [512, 1040] } },
  { id: 'festival', icon: '🎪', name: 'Kasaba Şenliği', desc: 'Kasaba ayağa kalktı; sıra kutlamada. Bayraklar, fenerler ve meydan boyunca uzun bir sofra.', done: 'Meydan bayraklarla, fenerlerle süslendi. Kasaba şenlikte!', need: { gold: 300000, muffin: 250, mocha: 300, waffle: 150 }, bonus: { sale: 0.05 }, bonusText: 'Bütün satışlar +%5', spot: { box: [300, 560, 720, 640], plate: [512, 610] } },
];


/** The 30-day calendar: one tick a day you play; days 7, 14, 21, 30 are the big ones. */
export const CALENDAR = { days: 30, gold: [80, 160], big: { 7: { gems: 3, gold: 600 }, 14: { gems: 5, gold: 1200 }, 21: { gems: 6, gold: 1800 }, 30: { gems: 12, gold: 3000 } } };

/** Staff experience: the waiter earns XP for every sale, the baker for every product; each level (max 10) makes them a little better. */
export const STAFF = { xp: [40, 150, 400, 900, 1700, 3000, 5000, 8000, 12000], waiterSpeed: 0.03, chefExtra: 0.012 };

/** Seasons by calendar month: their products are ordered more often and pay a little more; selling enough earns the season's badge. */
export const SEASONS = [
  { id: 'kis', months: [11, 0, 1], icon: '❄️', name: 'Kış Sıcakları', products: ['coffee', 'latte', 'mocha', 'sutlac', 'turkkahvesi'] },
  { id: 'bahar', months: [2, 3, 4], icon: '🌸', name: 'Bahar Şenliği', products: ['cake', 'muffin', 'pankek', 'donut'] },
  { id: 'yaz', months: [5, 6, 7], icon: '☀️', name: 'Yaz Serinliği', products: ['sogukkahve', 'affogato', 'waffle', 'puding'] },
  { id: 'hasat', months: [8, 9, 10], icon: '🍂', name: 'Hasat Zamanı', products: ['bread', 'simit', 'turta', 'kurabiye', 'brezel'] },
];
export const SEASON_CFG = { weight: 1.6, share: 0.1, target: 150, gems: 5, gold: 2000 };

/** The café's story: chapters of three goals; each finished chapter pays and the next one opens. */
const n = (path) => (g) => path.split('.').reduce((o, k) => (o == null ? 0 : o[k]), g) ?? 0;
const hearts = (g) => (g.album ? g.album.looks.reduce((s, l) => s + g.album.heartsOf(l), 0) : 0);
export const CHAPTERS = [
  { id: 1, title: 'Yeni Komşu', letter: 'Kasaba Gazetesi, ilk sayfa: Meydandaki eski fırının bacası yıllar sonra yeniden tütüyor. Sabah kuyruğa girenler arasında Muhtar Rıfat da vardı. \"Bu koku,\" dedi, \"çocukluğumun kokusu.\"', goals: [['10 ürün sat', n('stats.soldTotal'), 10], ['İlk mağaza eşyanı al', n('stats.shopBought'), 1], ['5 farklı müşteriyle tanış', (g) => g.album?.count() ?? 0, 5]], gold: 300, gems: 1 },
  { id: 2, title: 'Tanıdık Yüzler', letter: 'Kapıdan girenlerin çoğunu artık adıyla tanıyorsun. Kim şekersiz içer, kim pencere kenarını sever, kim her sabah aynı saatte gelir; hepsi aklında. Bir kasabaya ait olmak böyle başlıyor.', goals: [['3 müşteriye favorisini sun', n('stats.favoritesServed'), 3], ['5 dostluk kalbi doldur', hearts, 5], ['Seviye 5\'e ulaş', (g) => g.progression?.level ?? 1, 5]], gold: 600, gems: 2 },
  { id: 3, title: 'Fındık Nine\'nin Defteri', letter: 'Fındık Nine sararmış sayfalı bir defteri tezgâhına bıraktı. \"Bunları kimseye vermedim,\" dedi. \"Ama sen hamuru elinle yoğuruyorsun. Tarif, ellerini tanıyan birine verilir.\"', goals: [['Mutfak tezgâhında 5 sipariş hazırla', n('stats.handMade'), 5], ['Bir gizli tarif bul', (g) => g.life?.discovered.size ?? 0, 1], ['2 yeni tarif aç', (g) => g.shop?.items.filter((d) => d.kind === 'recipe' && g.shop.owned.has(d.id)).length ?? 0, 2]], gold: 900, gems: 2 },
  { id: 4, title: 'Kalabalık Sabahlar', letter: 'Kafe artık sabahları dolup taşıyor. Köşede ödev yapan Mısır, kapıda sırasını bekleyen Postacı Tarçın, gazetesini katlayan Muhtar… Fırının sesi kasabanın sesine karışmaya başladı.', goals: [['Aşama 2\'ye ulaş', (g) => g.shop?.stageId ?? 1, 2], ['100 ürün sat', n('stats.soldTotal'), 100], ['Bir ekipmanı geliştir', (g) => g.shop?.items.filter((d) => d.kind === 'equipment' && g.shop.owned.has(d.id)).length ?? 0, 1]], gold: 1500, gems: 3 },
  { id: 5, title: 'Yabancı Bir Kalem', letter: 'Şehirden gelen sessiz bir müşteri bir kahve içip notlar aldı ve gitti. Bir hafta sonra gazetede tek bir cümle vardı: \"Bu kasabada, insanın yeniden dönmek istediği bir kafe var.\"', goals: [['Gizemli eleştirmeni ağırla', (g) => g.life?.critics ?? 0, 1], ['8 satışlık seri yap', n('stats.bestCombo'), 8], ['Popülerlik 15 puana ulaşsın', (g) => Math.floor(g.life?.popularity ?? 0), 15]], gold: 2000, gems: 3 },
  { id: 6, title: 'Meydanın Kalbi', letter: 'Siparişler, paketler, bağışlar… Kafen artık yalnızca bir dükkân değil; kasabanın birbirine dokunduğu yer. Muhtar Rıfat meclis toplantısını bile senin masalarına taşıdı.', goals: [['3 özel sipariş teslim et', (g) => g.life?.ordersDone ?? 0, 3], ['3 paket servis gönder', (g) => g.life?.delivery?.done ?? 0, 3], ['Bir kasaba projesini bitir', (g) => g.meta?.projectsDone() ?? 0, 1]], gold: 3000, gems: 4 },
  { id: 7, title: 'Kuyruk', letter: 'Cumartesi sabahı kapının önünde kuyruk vardı. Komşu kasabadan gelenler \"Kruvasanını duyduk,\" diyordu. Fındık Nine kuyruktakilere çay dağıttı, Tarçın sırayı düzenledi.', goals: [['Aşama 3\'e ulaş', (g) => g.shop?.stageId ?? 1, 3], ['500 ürün sat', n('stats.soldTotal'), 500], ['Bir tarifte 2 yıldız ustalık', (g) => g.meta?.bestMastery() ?? 0, 2]], gold: 4500, gems: 5 },
  { id: 8, title: 'Mutfağın Ritmi', letter: 'Fırın, makine, tezgâh: her biri kendi temposunda, hepsi aynı şarkıda. İyi bir mutfak bir orkestraya benzer derler. Seninki artık çalmayı öğrendi.', goals: [['Usta Şef\'i işe al', (g) => g.chefLevel?.() ?? 0, 1], ['Personelden biri 5. seviyeye ulaşsın', (g) => Math.max(g.meta?.staffLevel('waiter') ?? 1, g.meta?.staffLevel('chef') ?? 1), 5], ['3 müşteri hikâyesini bitir', (g) => Object.values(g.life?.stories ?? {}).filter((x) => x >= 3).length, 3]], gold: 6000, gems: 6 },
  { id: 9, title: 'Mevsimler Döner', letter: 'Kasaba mevsimleri artık senin vitrininden okuyor: kışın tarçın, baharda çiçek, yazın buz, güzün elma. Takvim senin tezgâhında dönüyor.', goals: [['Bir mevsim rozeti kazan', (g) => g.meta?.badges.size ?? 0, 1], ['Seviye 20\'ye ulaş', (g) => g.progression?.level ?? 1, 20], ['20 dostluk kalbi doldur', hearts, 20]], gold: 8000, gems: 6 },
  { id: 10, title: 'Uzaklardan Gelenler', letter: 'İstasyonda inen yolcular haritaya bakmadan meydanın yolunu buluyor; kokuyu takip etmeleri yetiyor. Kasabanın adı artık başka şehirlerde de anılıyor.', goals: [['Aşama 4\'e ulaş', (g) => g.shop?.stageId ?? 1, 4], ['2.000 ürün sat', n('stats.soldTotal'), 2000], ['Kasabanın bütün sakinleriyle tanış', (g) => g.album?.count() ?? 0, Object.keys(ALBUM.names).length]], gold: 12000, gems: 8 },
  { id: 11, title: 'Kasabanın Gururu', letter: 'Belediye meydana küçük bir pirinç levha astı: \"Bu meydanı yeniden yaşatanlara.\" Altında tek tek isimler var. En üstte seninki.', goals: [['Popülerlik 85 puana ulaşsın', (g) => Math.floor(g.life?.popularity ?? 0), 85], ['3 kasaba projesini bitir', (g) => g.meta?.projectsDone() ?? 0, 3], ['Bir tarifte 4 yıldız ustalık', (g) => g.meta?.bestMastery() ?? 0, 4]], gold: 20000, gems: 10 },
  { id: 12, title: 'Yeni Bir Kapı', letter: 'Kemal Usta yeni bir dükkânın anahtarını avucuna bıraktı. \"Bir fırın koca bir kasabayı uyandırdı,\" dedi. \"Bakalım ikincisi neler yapacak.\"', goals: [['Seviye 30\'a ulaş', (g) => g.progression?.level ?? 1, 30], ['Yeni bir şube aç', (g) => g.branch?.count ?? 0, 1], ['Bütün gizli tarifleri bul', (g) => g.life?.discovered.size ?? 0, 3]], gold: 30000, gems: 15 },
];

export class Meta {
  /** @param {import('./game.js').Game} game */
  constructor(game, rng = Math.random) {
    this.game = game; this.rng = rng;
    game.meta = this;
    this.reset();
  }
  reset() {
    this.perks = new Set();
    this.chapter = 1;                         // the chapter being played (CHAPTERS.length + 1 = the story is done)
    this.projects = {};                       // id -> { gold, ...products } donated so far, or { done: true }
    this.calendar = { day: 0, last: null };   // days ticked in the current 30-day round
    this.staff = { waiter: 0, chef: 0 };      // XP
    this.badges = new Set();                  // season badges won, as '<season>-<year>'
    this.season = { key: null, base: 0 };
    this.lastSecond = 0;
  }
  today() { return dateKey(this.game.clock()); }
  spendGems(n) { const p = this.game.player; if ((p.gems ?? 0) < n) return false; p.gems -= n; return true; }

  // ---- gem shop ----------------------------------------------------------------------------------------------------
  has(perk) { return this.perks.has(perk); }
  buy(id) {
    const d = GEM_SHOP.find((x) => x.id === id);
    if (!d) return { ok: false, message: 'Bilinmeyen ürün.' };
    if (d.kind === 'perk' && this.perks.has(id)) return { ok: false, message: 'Bu zaten senin.' };
    if (id === 'luck' && this.game.life?.luckReady()) return { ok: false, message: 'Bugünün sürpriz kutusunu henüz açmadın: önce onu aç.' };
    if (id === 'rush' && !Object.keys(this.game.jobs).length) return { ok: false, message: 'Şu an makinelerde pişen bir şey yok.' };
    if (!this.spendGems(d.gems)) return { ok: false, message: `${d.gems} elmas gerekli, ${this.game.player.gems ?? 0} var.` };
    if (d.kind === 'perk') this.perks.add(id);
    if (id === 'luck' && this.game.life) this.game.life.luckDate = null;           // the box can be opened again today
    if (id === 'critic') this.inviteCritic = true;
    if (id === 'rush') this.rush();
    this.game.emit('change', { type: 'gems', id });
    return { ok: true, def: d };
  }

  /** Every running machine job finishes now (the gem shop's Hızlı Fırın). */
  rush() {
    const now = this.game.clock();
    for (const list of Object.values(this.game.jobs)) for (const j of list) j.startedAt = Math.min(j.startedAt, now - j.duration * 1000);
    this.game.tick();
  }

  // ---- recipe mastery ----------------------------------------------------------------------------------------------
  made(id) { return (this.game.branch ? this.game.branch.total(`produced.${id}`) : this.game.stats.produced?.[id]) ?? 0; }
  stars(id) { const m = this.made(id); return MASTERY.stars.filter((s) => m >= s).length; }
  nextStar(id) { const m = this.made(id), s = MASTERY.stars.find((x) => m < x); return s == null ? null : { need: s, have: m }; }
  masteryShare(id) { return this.stars(id) * MASTERY.share; }
  bestMastery() { return Math.max(0, ...Object.keys(this.game.productsDef).map((id) => this.stars(id))); }

  // ---- town projects -----------------------------------------------------------------------------------------------
  project(id) {
    const p = PROJECTS.find((x) => x.id === id), got = this.projects[id] ?? {};
    if (got.done) return { def: p, done: true, parts: [] };
    const parts = Object.entries(p.need).map(([k, need]) => ({ k, need, have: Math.min(need, got[k] ?? 0) }));
    return { def: p, done: false, parts, frac: parts.reduce((s, x) => s + x.have / x.need, 0) / parts.length };
  }
  projectsDone() { return PROJECTS.filter((p) => this.projects[p.id]?.done).length; }
  /** Gives what is at hand (gold above a 300 reserve, products in the showcase) to the project; finishes it when everything is in. */
  donate(id) {
    const s = this.project(id);
    if (!s.def || s.done) return { ok: false, message: 'Bu proje tamamlandı.' };
    const got = (this.projects[id] ??= {}), g = this.game;
    let gave = 0;
    for (const x of s.parts) {
      const left = x.need - x.have;
      if (left <= 0) continue;
      if (x.k === 'gold') { const n2 = Math.min(left, Math.max(0, g.gold - 300)); if (n2 > 0 && g.spend(n2, 'Kasaba projesi')) { got.gold = (got.gold ?? 0) + n2; gave += n2; } }
      else if (g.products[x.k] > 0) { const n2 = Math.min(left, g.products[x.k]); g.products[x.k] -= n2; got[x.k] = (got[x.k] ?? 0) + n2; gave += n2; }
    }
    if (!gave) return { ok: false, message: 'Bağışlayacak bir şey yok: vitrinde ürün biriktir ya da altın kazan (300 altın kasada kalır).' };
    const after = this.project(id), done = after.parts.every((x) => x.have >= x.need);
    if (done) { this.projects[id] = { done: true }; g.life?.remember(s.def.icon, `${s.def.name} tamamlandı`); g.emit('project', { def: s.def }); }
    g.emit('change', { type: 'project', id });
    return { ok: true, done };
  }
  bonus(kind) { return PROJECTS.reduce((s, p) => s + (this.projects[p.id]?.done ? p.bonus[kind] ?? 0 : 0), 0); }

  // ---- the 30-day calendar -----------------------------------------------------------------------------------------
  calendarReady() { return this.calendar.last !== this.today(); }
  calendarReward(day) { const b = CALENDAR.big[day]; return b ?? { gold: CALENDAR.gold[0] + Math.round((CALENDAR.gold[1] - CALENDAR.gold[0]) * (day / CALENDAR.days)) }; }
  claimCalendar() {
    if (!this.calendarReady()) return { ok: false, message: 'Bugünkü işaretini aldın, yarın yine gel!' };
    const day = this.calendar.day >= CALENDAR.days ? 1 : this.calendar.day + 1, r = this.calendarReward(day);
    this.calendar = { day, last: this.today() };
    const gold = r.gold ? this.game.earn(r.gold, 'calendar', `Takvim: ${day}. gün`) : 0;
    if (r.gems) this.game.player.gems = (this.game.player.gems ?? 0) + r.gems;
    this.game.emit('change', { type: 'calendar' });
    return { ok: true, day, gold, gems: r.gems ?? 0 };
  }

  // ---- staff experience --------------------------------------------------------------------------------------------
  staffLevel(who) { const x = this.staff[who] ?? 0; return 1 + STAFF.xp.filter((t) => x >= t).length; }
  staffNext(who) { const x = this.staff[who] ?? 0, t = STAFF.xp.find((v) => x < v); return t == null ? null : { have: x, need: t }; }
  addStaffXp(who, n = 1) {
    const before = this.staffLevel(who);
    this.staff[who] = Math.min(1e9, (this.staff[who] ?? 0) + n);
    const after = this.staffLevel(who);
    if (after > before) this.game.emit('staffLevel', { who, level: after });
  }
  /** A machine finished `id`: the baker learns, and with experience now and then makes one piece more. */
  baked(id) {
    this.addStaffXp('chef', 1);
    const p = this.chefExtraChance();
    if (p > 0 && this.rng() < p && this.game.products[id] != null) {
      this.game.products[id] += 1;
      this.game.emit('chefExtra', { product: id });
    }
  }
  waiterSpeed() { return 1 + (this.staffLevel('waiter') - 1) * STAFF.waiterSpeed; }
  chefExtraChance() { return (this.staffLevel('chef') - 1) * STAFF.chefExtra; }

  // ---- seasons -----------------------------------------------------------------------------------------------------
  currentSeason() {
    const d = new Date(this.game.clock()), m = d.getMonth(), s = SEASONS.find((x) => x.months.includes(m));
    const year = m === 0 || m === 1 ? d.getFullYear() - 1 : d.getFullYear();       // a winter that began in December
    return { ...s, key: `${s.id}-${year}` };
  }
  seasonState() {
    const s = this.currentSeason(), products = s.products.filter((id) => this.game.productsDef[id]);
    const sold = products.reduce((t, id) => t + (this.game.stats.sold?.[id] ?? 0), 0);
    if (this.season.key !== s.key || sold < this.season.base) this.season = { key: s.key, base: sold };
    const progress = Math.min(SEASON_CFG.target, sold - this.season.base);
    return { ...s, products, progress, target: SEASON_CFG.target, won: this.badges.has(s.key), complete: progress >= SEASON_CFG.target };
  }
  inSeason(id) { return this.currentSeason().products.includes(id); }
  seasonWeight() { return SEASON_CFG.weight; }
  seasonShare() { return SEASON_CFG.share; }
  claimSeason() {
    const s = this.seasonState();
    if (s.won) return { ok: false, message: 'Bu mevsimin rozetini aldın.' };
    if (!s.complete) return { ok: false, message: `${s.name}: ${s.progress}/${s.target}.` };
    this.badges.add(s.key);
    const gold = this.game.earn(SEASON_CFG.gold, 'season', s.name);
    this.game.player.gems = (this.game.player.gems ?? 0) + SEASON_CFG.gems;
    this.game.life?.remember(s.icon, `${s.name} rozeti kazanıldı`);
    this.game.emit('change', { type: 'season' });
    return { ok: true, gold, gems: SEASON_CFG.gems };
  }

  // ---- the story ---------------------------------------------------------------------------------------------------
  story() {
    const c = CHAPTERS.find((x) => x.id === this.chapter);
    if (!c) return { done: true, total: CHAPTERS.length };
    const goals = c.goals.map(([text, fn, target]) => { const v = Math.max(0, Math.floor(fn(this.game) || 0)); return { text, have: Math.min(v, target), target, ok: v >= target }; });
    return { done: false, chapter: c, goals, complete: goals.every((x) => x.ok), total: CHAPTERS.length };
  }
  claimChapter() {
    const s = this.story();
    if (s.done) return { ok: false, message: 'Hikâye tamamlandı.' };
    if (!s.complete) return { ok: false, message: 'Bölümün hedefleri henüz bitmedi.' };
    const c = s.chapter;
    this.chapter += 1;
    const gold = this.game.earn(c.gold, 'story', `Bölüm ${c.id}: ${c.title}`);
    this.game.player.gems = (this.game.player.gems ?? 0) + c.gems;
    this.game.life?.addLetter('Kasaba Gazetesi', `Bölüm ${c.id} · ${c.title}: ${c.letter}`, 0, true);
    this.game.life?.remember('📖', `Bölüm ${c.id} bitti: ${c.title}`);
    this.game.emit('chapter', { chapter: c });
    this.game.emit('change', { type: 'chapter' });
    return { ok: true, gold, gems: c.gems, chapter: c };
  }

  // ---- "what next?" ------------------------------------------------------------------------------------------------
  /** The one most useful next step, as { icon, text } (null when there is nothing to say). */
  hint() {
    const g = this.game, life = g.life, t = g.town;
    if (t && !t.isOpen('market')) {                          // the first minutes: serve the first guests, then open the Market
      const n = t.need(t.unlocks.market), rs = g.rescue?.state();
      if (rs?.current) { const s = rs.current; return { icon: s.def.icon, text: `Market'i Kurtar: ${s.def.task}${s.need ? ` (${s.have}/${s.need})` : ''}.` }; }
      if (n.missingServed) return { icon: '🛒', text: `${n.served} müşteriye servis et, Market'i açalım (${n.haveServed}/${n.served}).` };
      return { icon: '🛒', text: n.missingGold ? `Market'i açmak için ${n.missingGold} altın daha kazan.` : 'Kasaba\'ya git ve Market\'i yeniden aç!' };
    }
    const st = this.story(); if (!st.done && st.complete) return { icon: '📖', text: `Hikâyenin ${st.chapter.id}. bölümü bitti: ödülünü al!` };
    if (this.calendarReady()) return { icon: '📅', text: 'Giriş takviminde bugünkü işaretini al.' };
    if (life?.luckReady()) return { icon: '🎁', text: 'Bugünün sürpriz kutusu seni bekliyor.' };
    const ach = g.achievements?.claimable().length ?? 0; if (ach) return { icon: '🏅', text: `${ach} başarımın ödülü hazır (Menü › Başarımlar).` };
    const story = g.album?.looks.find((l) => { const s = life?.story(l); return s && s.next != null && s.steps[s.next].done; });
    if (story) return { icon: '📗', text: `${g.album.nameOf(story)} hikâyesinin yeni bölümü hazır (Müşteri Albümü).` };
    if (life?.pamukHungry()) return { icon: '🐈', text: 'Pamuk acıktı: kapının yanındaki kediye dokunup süt ver.' };
    const goal = g.shop?.nextGoal?.();
    if (goal?.item && goal.kind === 'ready') return { icon: '🛍', text: `${goal.item.name} alınabilir!` };
    if (!st.done) { const next = st.goals.find((x) => !x.ok); if (next) return { icon: '📖', text: `Hikâye: ${next.text} (${next.have}/${next.target}).` }; }
    if (goal?.item && goal.kind === 'save') return { icon: '🎯', text: `${goal.item.name} için ${goal.missingGold.toLocaleString('tr-TR')} altın kaldı.` };
    return null;
  }

  // ---- persistence -------------------------------------------------------------------------------------------------
  exportState() {
    return { perks: [...this.perks], chapter: this.chapter, projects: JSON.parse(JSON.stringify(this.projects)), calendar: { ...this.calendar }, staff: { ...this.staff }, badges: [...this.badges], season: { ...this.season } };
  }
  importState(s) {
    this.reset();
    if (!s) return;
    this.perks = new Set(s.perks); this.chapter = s.chapter; this.projects = s.projects; this.calendar = s.calendar; this.staff = s.staff; this.badges = new Set(s.badges); this.season = s.season;
  }
}

/** Sanitizes saved long-term data; never throws. */
export function validateMeta(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const date = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  const projects = {};
  const OLD = { garden: 'park', lamps: 'mill' };              // the first town projects, renamed when they moved onto the square
  for (const p of PROJECTS) {
    const r = raw.projects?.[p.id] ?? raw.projects?.[OLD[p.id]];
    if (!r || typeof r !== 'object') continue;
    if (r.done === true) { projects[p.id] = { done: true }; continue; }
    const o = {}; for (const k of Object.keys(p.need)) if (isInt(r[k])) o[k] = Math.min(r[k], p.need[k] - 1);   // a project is finished only by a donation
    projects[p.id] = o;
  }
  return {
    perks: (Array.isArray(raw.perks) ? raw.perks : []).filter((id) => GEM_SHOP.some((d) => d.id === id && d.kind === 'perk')),
    chapter: Number.isInteger(raw.chapter) && raw.chapter >= 1 ? Math.min(raw.chapter, CHAPTERS.length + 1) : 1,
    projects,
    calendar: { day: isInt(raw.calendar?.day, CALENDAR.days + 1) ? raw.calendar.day : 0, last: date(raw.calendar?.last) },
    staff: { waiter: isInt(raw.staff?.waiter) ? raw.staff.waiter : 0, chef: isInt(raw.staff?.chef) ? raw.staff.chef : 0 },
    badges: (Array.isArray(raw.badges) ? raw.badges : []).filter((b) => typeof b === 'string' && b.length < 20),
    season: { key: typeof raw.season?.key === 'string' ? raw.season.key.slice(0, 20) : null, base: isInt(raw.season?.base) ? raw.season.base : 0 },
  };
}
