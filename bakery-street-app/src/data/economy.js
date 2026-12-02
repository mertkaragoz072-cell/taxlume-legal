// All tunable game numbers live here: ingredients, products, stations and starting stock.
// Change a value and the production panels, recipes and economy follow; no other file holds balance numbers.

/** Raw materials. `price` = gold to buy one unit; `start` = units the player owns at the beginning. */
export const INGREDIENTS = {
  flour: { name: 'Un', icon: '🌾', price: 8, start: 12 },
  butter: { name: 'Tereyağı', icon: '🧈', price: 15, start: 4 },
  sugar: { name: 'Şeker', icon: '🍬', price: 6, start: 4 },
  egg: { name: 'Yumurta', icon: '🥚', price: 5, start: 6 },
  milk: { name: 'Süt', icon: '🥛', price: 7, start: 6 },
  beans: { name: 'Kahve çekirdeği', icon: '🫘', price: 10, start: 6 },
};

/** Machines that run one production job at a time. */
export const STATIONS = {
  oven: { name: 'Fırın', capacityUpgrade: 'ovenCapacity' },   // number of simultaneous jobs comes from this upgrade (others: 1)
  coffee: { name: 'Kahve Makinesi' },
};

/**
 * Sellable products.
 * time = production seconds, ingredients = units consumed when production starts,
 * price = gold received per unit sold, start = units in stock at the beginning.
 */
export const PRODUCTS = {
  bread: { name: 'Ekmek', icon: '🍞', station: 'oven', time: 20, ingredients: { flour: 2 }, price: 30, start: 2 },
  croissant: { name: 'Kruvasan', icon: '🥐', station: 'oven', time: 40, ingredients: { flour: 2, butter: 1 }, price: 60, start: 0 },
  cake: { name: 'Pasta', icon: '🍰', station: 'oven', time: 75, ingredients: { flour: 2, sugar: 2, egg: 2, butter: 1, milk: 1 }, price: 120, start: 0 },
  coffee: { name: 'Kahve', icon: '☕', station: 'coffee', time: 16, ingredients: { beans: 1, milk: 1 }, price: 34, start: 0 },   // time/price tuned so coffee earns ~1.1 gold/s like the oven items (it was 1.9)
};

/**
 * Recipes the player buys in the shop (see SHOP_ITEMS, category 'recipes'). They join the products above when the Shop attaches to the game
 * (Shop constructor) and can neither be made nor ordered by guests until bought. Price, ingredient cost and time are separate per product.
 * The design makes the choice real: net gold per SECOND stays close to the old products (0.8 - 1.05, so quick recipes win when the player sells from the
 * showcase), while net gold per GUEST rises with the tier (24 -> 68; bread 14, cake 60), which pays when guests are the limit (more tables, decoration).
 */
export const RECIPES = {
  simit: { name: 'Simit', icon: '🥯', station: 'oven', time: 25, ingredients: { flour: 2, sugar: 1 }, price: 46, start: 0 },                        // cost 22, net 24: quick, the best gold per second of the oven line
  latte: { name: 'Latte', icon: '🧋', station: 'coffee', time: 22, ingredients: { beans: 1, milk: 2 }, price: 46, start: 0 },                     // cost 24, net 22
  kurabiye: { name: 'Kurabiye', icon: '🍪', station: 'oven', time: 45, ingredients: { flour: 2, butter: 1, sugar: 1, egg: 1 }, price: 78, start: 0 },   // cost 42, net 36: butter-heavy
  mocha: { name: 'Mocha', icon: '🍫', station: 'coffee', time: 30, ingredients: { beans: 1, milk: 1, sugar: 2 }, price: 58, start: 0 },            // cost 29, net 29
  muffin: { name: 'Muffin', icon: '🧁', station: 'oven', time: 55, ingredients: { flour: 2, sugar: 2, egg: 1, milk: 1 }, price: 90, start: 0 },   // cost 40, net 50
  waffle: { name: 'Waffle', icon: '🧇', station: 'oven', time: 80, ingredients: { flour: 2, egg: 2, milk: 1, butter: 1, sugar: 1 }, price: 122, start: 0 },   // cost 54, net 68 over 80 s: the most per guest, the least per second of the oven line's new recipes
  // more variety, unlocked step by step (same rule: net gold per second about 0.9 - 1.0, net per guest grows with the price)
  brezel: { name: 'Brezel', icon: '🥨', station: 'oven', time: 28, ingredients: { flour: 2, egg: 1 }, price: 47, start: 0 },                     // cost 21, net 26
  pankek: { name: 'Pankek', icon: '🥞', station: 'oven', time: 32, ingredients: { flour: 1, egg: 2, milk: 1 }, price: 53, start: 0 },            // cost 25, net 28
  sogukkahve: { name: 'Soğuk Kahve', icon: '🥤', station: 'coffee', time: 28, ingredients: { beans: 1, milk: 2, sugar: 1 }, price: 58, start: 0 },   // cost 30, net 28
  donut: { name: 'Donut', icon: '🍩', station: 'oven', time: 50, ingredients: { flour: 2, sugar: 1, egg: 1, milk: 1 }, price: 77, start: 0 },  // cost 34, net 43
  puding: { name: 'Karamelli Puding', icon: '🍮', station: 'oven', time: 42, ingredients: { milk: 2, sugar: 1, egg: 2 }, price: 63, start: 0 },  // cost 30, net 33
  affogato: { name: 'Affogato', icon: '🍨', station: 'coffee', time: 32, ingredients: { beans: 2, milk: 1, sugar: 1 }, price: 66, start: 0 },     // cost 33, net 33
  turta: { name: 'Elmalı Turta', icon: '🥧', station: 'oven', time: 65, ingredients: { flour: 2, butter: 1, sugar: 2, egg: 1 }, price: 104, start: 0 },   // cost 48, net 56
};

/**
 * Secret recipes: not sold in the shop and not in the notebook. The player finds them at the kitchen counter ("Deneme" ticket) by putting
 * exactly these ingredients in the bowl. `hint` is what the notebook says before it is found.
 */
export const SECRETS = {
  sutlac: { name: 'Sütlaç', icon: '🍚', station: 'oven', time: 35, ingredients: { milk: 3, sugar: 1 }, price: 56, start: 0, hint: 'Bol süt, biraz şeker' },
  turkkahvesi: { name: 'Türk Kahvesi', icon: '🫖', station: 'coffee', time: 20, ingredients: { beans: 2, sugar: 1 }, price: 46, start: 0, hint: 'Çift kahve, bir şeker' },
  kaygana: { name: 'Kaygana', icon: '🍳', station: 'oven', time: 34, ingredients: { flour: 1, egg: 2, butter: 1 }, price: 60, start: 0, hint: 'Yumurta, tereyağı, bir tutam un' },
};

/** Ingredient storage (only enforced once the Shop is attached): units of each ingredient that can be bought and kept. Rewards are never refused. */
export const STORAGE = { base: 60 };

/** Quantities offered by the "buy" buttons in the storeroom panel. */
export const BUY_AMOUNTS = [1, 5];

/**
 * Sales tuning. A customer pays the full order price (with the Usta Satıcı bonus). Selling straight from the showcase pays that
 * minus 20% of the customer's NET profit, where net = income - ingredient cost + Verimli Üretim refund, all after research bonuses.
 * `showcaseNetShare` is the share of the customer's net profit the showcase keeps: 0.8 -> the showcase nets ~20% less, whatever the
 * research levels (bread 11 vs 14, croissant 23 vs 29, cake 48 vs 60, coffee 14 vs 17 at the start). Prices and costs come only from
 * PRODUCTS and INGREDIENTS; Game.unitEconomics() is the single place that combines them.
 */
export const SALES = { showcaseNetShare: 0.8 };

/** Customer / order tuning. Times are seconds, converted to milliseconds by the code. */
export const CAFE = {
  tables: 4,                    // most tables the interior has room for (the cafeTables upgrade opens them one by one)
  tablesUpgrade: 'cafeTables',  // upgrade whose value is the number of open tables; null = all `tables` are open
  baseTables: 2,                // arrivals are paced for this many tables; more tables bring proportionally more guests
  queueMax: 1,                  // customers waiting outside for a table; nobody new arrives beyond this
  firstSpawnSec: 4,             // first customer after a fresh start
  spawnEverySec: [26, 42],      // random gap between arrivals
  queuePatienceSec: 45,         // waiting for a table before giving up
  orderPatienceSec: 100,        // waiting for the order after sitting down
  eatSec: 5,                    // a served guest stays at the table this long eating (the table is not free meanwhile); 0 = the guest leaves at once
  cleanSec: 1.5,                // after the guest has gone the table is cleared this long before the next guest may sit
  maxStepSec: 2,                // longest time one tick may advance patience (a hidden tab never burns patience)
  orderWeights: { bread: 4, croissant: 3, cake: 2, coffee: 4, simit: 3, latte: 3, kurabiye: 2, mocha: 2, muffin: 2, waffle: 1, brezel: 2, pankek: 2, sogukkahve: 2, donut: 2, puding: 2, affogato: 2, turta: 1 },   // how likely each product is ordered (recipes not bought yet are never ordered)
  history: 20,                  // closed orders kept for reference
  /**
   * Service bonuses, paid on top of a sale as extra percent of its income (they add up, never multiply; the sum is capped by the parts below).
   *  combo    : sales that follow each other within `windowSec` of cafe time build a streak; every step after the first adds `step` (up to `maxSteps` steps)
   *  fast     : serving while the guest still has at least `minPatience` of their patience left (within about 15 s of their order) adds `share`
   *  event    : the star product of the week (see src/game/events.js) is ordered `weight` times as often and pays `share` extra
   *  variety  : the last `window` sales were all different products: `share` extra
   *  weather  : on a rainy day (about `rainChance` of days, decided by the date) guests order coffee-station drinks `hotDrinkWeight` times as often and arrive `slower` times as slowly
   *  rating   : the cafe's star rating (share of happy guests among the last `window`) speeds arrivals up or down by `pace` per star above or below 3
   *  types    : a guest may be hurried (patience x0.6, +`share` when served fast), a gourmet (orders from the dearer half of the unlocked products, +`share`) or a kid (orders from the cheaper half, patience x1.3); `chance` is the share of guests of each type
   *  favorite : every guest look has one favourite product; ordering it is `chance` likely (when unlocked) and serving it adds `share`
   * Best case together: 0.03*5 + 0.06 + 0.20 + 0.15 + 0.05 = +61%; a normal busy shift lands around +10-15%. Set `bonuses: null` to switch them all off.
   */
  bonuses: { combo: { windowSec: 14, step: 0.03, maxSteps: 5 }, fast: { minPatience: 0.85, share: 0.06 }, favorite: { chance: 0.3, share: 0.2 }, event: { share: 0.15, weight: 2 }, variety: { window: 3, share: 0.05 }, weather: { rainChance: 0.22, hotDrinkWeight: 1.6, slower: 1.1 }, rating: { window: 20, pace: 0.03 },
    types: { hurried: { chance: 0.15, patience: 0.6, share: 0.1 }, gourmet: { chance: 0.12, share: 0.1 }, kid: { chance: 0.15, patience: 1.3 } } },
};

/**
 * Café life (gameplay that needs no new pictures). Every part is optional for a save: an older save starts with the defaults.
 *  queue    : a busy machine takes up to `max` more jobs in a waiting line; ingredients are taken when a job joins the line, the job starts by itself
 *  menu     : the player picks one "dish of the day" each day: ordered `weight`x as often and pays +`share`
 *  set      : from player level `minLevel` a guest sometimes (`chance`) orders a pair (two different products, served together, +`share` of both)
 *  friend   : served visits that fill each heart of a guest look (5 hearts); every heart pays `gold[i]` once and adds `tipPerHeart` to that guest's sales
 *  letters  : short notes from guests (some with a small gift); at most `perDay` random ones a day, after a sale with `chance`; the inbox keeps `max`
 *  critic   : from level `minLevel`, at most once a day an ordinary-looking guest is a food critic (`chance` per arrival); served happily they pay a reward
 *  deals    : the Market sells one ingredient a day `off` cheaper
 *  orders   : one optional special order at a time on the board (from level `minLevel`): two products in larger amounts, `hours` to deliver, then a new one
 */
export const LIFE = {
  queue: { max: 3 },
  menu: { weight: 2.5, share: 0.08 },
  set: { minLevel: 3, chance: 0.12, share: 0.1 },
  friend: { visits: [3, 10, 25, 50, 90], gold: [40, 80, 140, 220, 320], tipPerHeart: 0.01 },
  letters: { max: 20, perDay: 2, chance: 0.05, giftChance: 0.4, gift: [40, 120] },
  critic: { minLevel: 4, chance: 0.06, gold: 200, perStage: 100, gems: 2 },
  deals: { off: 0.3 },
  orders: { minLevel: 2, hours: 4, restMin: 40, reward: 1.4, xp: 40 },
  /**
   * popularity (0..100, kept): every happy guest adds `happy` (+`fast` more when served quickly), a guest who gave up takes `sad` away.
   * Each title (from `at` points) brings guests more often: the gap between arrivals is x(1 - arrival[i]).
   */
  popularity: { start: 5, happy: 1, fast: 0.5, sad: 2, max: 100, at: [0, 15, 35, 60, 85], names: ['Yeni Kafe', 'Sevilen Kafe', 'Popüler Kafe', 'Çok Popüler', 'Kasabanın Yıldızı'], arrival: [0, 0.07, 0.14, 0.21, 0.28] },
  /** guest requests: some guests add a note; preparing it right at the kitchen counter adds `share` to the sale (no penalty otherwise) */
  requests: { minLevel: 3, chance: 0.2, share: 0.15, notes: ['az şekerli', 'bol köpüklü', 'sıcacık', 'tarçınlı'] },
  /** deliveries: a building in town orders 1-2 of a product; a courier cat takes it (`minutes`), the reward comes back with them */
  delivery: { minLevel: 4, minutes: 6, rest: 20, reward: 1.5, from: ['Kitapçı', 'Market', 'Çiçekçi', 'Okul', 'Belediye'] },
  /** daily surprise box: one a day */
  luck: { gold: [60, 220], gemsChance: 0.1, ingredients: [4, 8] },
  /** Pamuk, the café cat: full after a meal (1 milk), hungry after `hungryH` hours; a happy Pamuk adds `share` to every sale */
  pamuk: { hungryH: 6, share: 0.03, petsPerDay: 3 },
  /** petting a cat: the first `paid` pets of a day pay `gold` each (the rest are just for fun) */
  pet: { paid: 5, gold: 10 },
  /** weekend market (Saturday, Sunday): products sell at the guest price, up to `perDay` units a day */
  weekend: { perDay: 20 },
  /** guest stories: three steps per guest look (served visits, their favourite, hearts); each step pays its gold once */
  stories: { visits: 5, hearts: 3, gold: [100, 200, 400] },
  /** weekly theme: sell `target` (x stage) of the week's star product this week for `gold` (x stage) */
  theme: { target: 25, gold: 600 },
  /** a new branch (after the last stage at the top level): every branch adds `share` to all sales, up to `max` branches */
  branch: { minLevel: 30, share: 0.1, max: 5 },
};

/** Guest album: names of the guest looks, and the one-time rewards (a look served for the first time; every look served). */
export const ALBUM = {
  newLook: 60,
  complete: 400,
  names: { boy_backpack: 'Mısır', girl_basket: 'Ayva', oldman: 'Muhtar Rıfat', boy_cap: 'Postacı Tarçın', girl_glasses: 'Leyla', girl_red: 'Nar', grandma: 'Fındık Nine', boy_redcap: 'Çınar' },   // the townsfolk (townlife.js gives them a trade and a voice)
};

/**
 * Till box: while the app is closed the till collects a little money, up to `capMinutes` worth. The player collects it with one tap.
 * Rate per minute = base + perStage * (stage - 1). Only time the app was really closed counts (at least `minMinutes`); a clock set back adds nothing.
 */
export const TILL = { base: 4, perStage: 3, capMinutes: 120, minMinutes: 5 };

/**
 * Daily goals: three short goals a day, picked in rotation from this pool by calendar day. A goal counts progress made TODAY (the stat's value now minus
 * its value when the day began). `target` and `gold` grow with the cafe stage: x(1 + 0.5 * (stage - 1)).
 */
export const GOALS = {
  perDay: 3,
  stageGrowth: 0.5,
  pool: [
    { id: 'sell', name: 'Günün satışları', icon: '🧾', stat: 'soldTotal', label: 'ürün sat', target: 6, gold: 150 },
    { id: 'make', name: 'Üretim günü', icon: '🥐', stat: 'producedTotal', label: 'ürün üret', target: 8, gold: 140 },
    { id: 'earn', name: 'Kazançlı gün', icon: '💰', stat: 'goldEarned', label: 'altın kazan', target: 500, gold: 200 },
    { id: 'buy', name: 'Malzeme turu', icon: '🛒', stat: 'marketPurchases', label: 'kez malzeme al', target: 2, gold: 120 },
    { id: 'spend', name: 'Yatırım zamanı', icon: '🪙', stat: 'goldSpent', label: 'altın harca', target: 300, gold: 160 },
  ],
  /** One bigger goal a week (Monday to Sunday), picked in rotation; progress counts from the start of the week. Same stage growth. */
  weekly: [
    { id: 'wsell', name: 'Haftanın satış hedefi', icon: '📈', stat: 'soldTotal', label: 'ürün sat', target: 60, gold: 900 },
    { id: 'wmake', name: 'Haftanın üretim hedefi', icon: '🏭', stat: 'producedTotal', label: 'ürün üret', target: 80, gold: 800 },
    { id: 'wearn', name: 'Haftanın kazanç hedefi', icon: '💎', stat: 'goldEarned', label: 'altın kazan', target: 6000, gold: 1000 },
    { id: 'wfav', name: 'Favori haftası', icon: '♥', stat: 'favoritesServed', label: 'müşteriye favorisini sun', target: 12, gold: 900 },
  ],
};

/**
 * What the Market building sells. Prices come from INGREDIENTS (one price list for the whole game).
 * Butter is included because croissant and cake recipes need it; without it those recipes could not be supplied.
 */
export const MARKET = {
  items: ['flour', 'milk', 'egg', 'sugar', 'beans', 'butter'],
  quantities: [5, 10],         // quick-pick amounts next to the +/- stepper (1 is reached with the stepper)
  maxPerPurchase: 99,
};

/**
 * Upgrades for the bakery & cafe. `values[level]` is the effect at that level (index 0 = not upgraded);
 * `costs[level - 1]` is the gold price to reach that level, so costs.length = number of purchasable levels (5).
 *   ovenCapacity     -> how many items the oven can bake at the same time
 *   productionSpeed  -> multiplier applied to every recipe's production time
 *   showcaseCapacity -> how many finished units of each product can be kept (production refuses to start when full)
 */
export const UPGRADES = {
  ovenCapacity: {
    name: 'Fırın kapasitesi', icon: '🔥', costs: [800, 2500, 6000, 12000, 25000], values: [1, 2, 3, 4, 5, 6],
    describe: (v) => `Fırın aynı anda ${v} ürün pişirir`,
  },
  productionSpeed: {
    name: 'Üretim hızı', icon: '⚡', costs: [600, 2000, 5000, 10000, 22000], values: [1, 0.9, 0.8, 0.7, 0.6, 0.5],
    describe: (v) => (v === 1 ? 'Normal hız' : `Hazırlanma süresi %${Math.round((1 - v) * 100)} kısalır`),
  },
  showcaseCapacity: {
    name: 'Satış vitrini', icon: '🗄️', costs: [400, 1200, 3000, 7000, 15000], values: [10, 15, 20, 30, 40, 60],
    describe: (v) => `Vitrin her üründen ${v} adet tutar`,
  },
  kitchenHelper: {
    name: 'Mutfak yardımcısı', icon: '👩‍🍳', costs: [3500], values: [0, 1],
    describe: (v) => (v ? 'Şefin yardımcısı: bir makine işini bitirince en son yapılan ürünü, malzeme varsa kendiliğinden yeniden başlatır' : 'Yok'),
  },
  headChef: {
    name: 'Usta şef', icon: '👨‍🍳', costs: [6000, 16000, 38000], values: [0, 1, 2, 3], minLevels: [7, 11, 15],
    describe: (v) => ['Yok', 'Bekleyen siparişlerin ürünlerini kendisi pişirir', 'Siparişleri pişirir ve son zamanlarda istenen ürünlerden vitrinde 2 tane hazır tutar', 'Siparişleri ve vitrini hazırlar, eksik malzemeyi Market\'ten kendisi alır'][v] ?? 'Yok',
  },
  waiterTraining: {
    name: 'Garson eğitimi', icon: '🧑‍🍳', costs: [1500, 4500, 11000], values: [1, 1.2, 1.4, 1.7],
    describe: (v) => (v === 1 ? 'Normal hız' : `Garson %${Math.round((v - 1) * 100)} daha hızlı yürür, siparişler masaya daha çabuk ulaşır`),
  },
  cafeTables: {
    name: 'Kafe masaları', icon: '🪑', costs: [1800, 6500], values: [2, 3, 4], minLevels: [2, 4],   // minLevels[i]: player level needed for level i+1 (enforced once progression exists)
    describe: (v) => `Kafede ${v} masa var, müşteri sayısı masalarla artar`,
  },
};

/**
 * Quests. `stat` names a lifetime counter kept by the game (see Game.stats); the quest is complete when it reaches `target`.
 * Rewards may contain gold and/or ingredients (added to the same shared gold and inventory the rest of the game uses).
 *   stats: produced.<product>, sold.<product>, producedTotal, soldTotal, marketPurchases, upgradesBought, goldSpent, shopBought
 */
export const QUESTS = [
  { id: 'firstBread', name: 'İlk ekmeğin', icon: '🍞', condition: 'Bir ekmek üret', stat: 'produced.bread', target: 1, reward: { gold: 100 } },
  { id: 'firstSale', name: 'İlk satış', icon: '💰', condition: 'Bir ürün sat', stat: 'soldTotal', target: 1, reward: { gold: 150, ingredients: { flour: 4 } } },
  { id: 'marketTrip', name: 'Market alışverişi', icon: '🛒', condition: "Market'ten malzeme satın al", stat: 'marketPurchases', target: 1, reward: { gold: 100, ingredients: { milk: 2 } } },
  { id: 'sellFive', name: 'Tezgâh hareketleniyor', icon: '🧾', condition: 'Toplam 5 ürün sat', stat: 'soldTotal', target: 5, reward: { gold: 300, ingredients: { butter: 2 } } },
  { id: 'firstUpgrade', name: 'Büyüyen işletme', icon: '⬆️', condition: 'Bir geliştirme satın al', stat: 'upgradesBought', target: 1, reward: { gold: 250, ingredients: { sugar: 4 } } },
  { id: 'produceTen', name: 'Üretim hattı', icon: '🏭', condition: 'Toplam 10 ürün üret', stat: 'producedTotal', target: 10, reward: { gold: 400, ingredients: { beans: 4, milk: 2 } } },
  { id: 'openBookshop', name: 'Kasaba büyüyor', icon: '📚', condition: "Kasaba'da yeni bir bina aç", stat: 'buildingsOpened', target: 1, reward: { gold: 500, ingredients: { flour: 4 } } },
  { id: 'firstExplore', name: 'Kaşif', icon: '🧭', condition: 'Bir keşfi tamamla ve ödülünü al', stat: 'explorationsDone', target: 1, reward: { gold: 300, ingredients: { egg: 4 } } },
  { id: 'firstShop', name: 'Kafeni süsle', icon: '🪴', condition: "Mağaza'dan bir eşya satın al", stat: 'shopBought', target: 1, reward: { gold: 200, ingredients: { sugar: 4 } } },
  { id: 'shopFive', name: 'Gelişen kafe', icon: '🏠', condition: "Mağaza'dan 5 eşya satın al", stat: 'shopBought', target: 5, reward: { gold: 700, ingredients: { butter: 3, egg: 4 } } },
  { id: 'sold100', name: 'Yüz satış', icon: '🏅', condition: 'Toplam 100 ürün sat', stat: 'soldTotal', target: 100, reward: { gold: 600 } },
  { id: 'produce100', name: 'Fırın hiç durmuyor', icon: '🔥', condition: 'Toplam 100 ürün üret', stat: 'producedTotal', target: 100, reward: { gold: 800 } },
  { id: 'combo5', name: 'Seri servis', icon: '⚡', condition: 'Arka arkaya 5 satış serisi yap', stat: 'bestCombo', target: 5, reward: { gold: 400 } },
  { id: 'fav10', name: 'Favori ustası', icon: '♥', condition: '10 müşteriye favori tarifini sun', stat: 'favoritesServed', target: 10, reward: { gold: 500 } },
  { id: 'earn10k', name: 'Gelişen gelir', icon: '💰', condition: 'Toplam 10.000 altın kazan', stat: 'goldEarned', target: 10000, reward: { gold: 1000 } },
  { id: 'sold500', name: 'Beş yüz satış', icon: '🏆', condition: 'Toplam 500 ürün sat', stat: 'soldTotal', target: 500, reward: { gold: 2500 } },
  { id: 'spendBig', name: 'Büyük yatırım', icon: '💰', condition: 'Toplam 5.000 altın harca', stat: 'goldSpent', target: 5000, reward: { gold: 800, ingredients: { beans: 4 } } },
];

/**
 * Seven-day daily reward cycle (index 0 = day 1). Each reward may contain gold, gems and/or ingredients.
 * Rule for missed days: claiming on the day after your last claim moves to the next day of the cycle (day 7 -> day 1);
 * if one or more calendar days were skipped, the cycle restarts at day 1.
 */
export const DAILY = [
  { gold: 200 },
  { ingredients: { flour: 6, milk: 3 } },
  { gold: 300 },
  { gems: 5 },
  { ingredients: { butter: 3, sugar: 3, egg: 4 } },
  { gold: 500 },
  { gems: 20, gold: 1000 },
];

/**
 * Player level and XP. All numbers are tunable here.
 *  - XP.* : XP earned per successful action (only when the action really happens, never for refused ones)
 *  - LEVELS: XP needed to go from level L to L+1 = base + linear*(L-1) + quad*(L-1)^2 (strictly rising); maxLevel stops levelling
 *  - LEVEL_REWARD: given automatically once for every level reached (gold each level, ingredients every Nth level)
 */
export const XP = {
  produce: { bread: 5, croissant: 8, cake: 20, coffee: 4, simit: 6, latte: 5, kurabiye: 14, mocha: 8, muffin: 22, waffle: 28, brezel: 7, pankek: 7, sogukkahve: 7, donut: 12, puding: 11, affogato: 9, turta: 22 },     // per finished unit
  sale: { bread: 3, croissant: 5, cake: 12, coffee: 3, simit: 4, latte: 4, kurabiye: 9, mocha: 6, muffin: 13, waffle: 16, brezel: 5, pankek: 5, sogukkahve: 5, donut: 8, puding: 7, affogato: 6, turta: 13 },        // per unit sold (showcase or customer)
  upgrade: { base: 50, perLevel: 25 },                           // base + perLevel * (new upgrade level)
  quest: { default: 40, byId: { produceTen: 80 } },              // per quest reward collected
  research: { base: 40, perLevel: 20 },                          // base + perLevel * (new research level)
};
export const LEVELS = { base: 100, linear: 50, quad: 10, maxLevel: 50, late: { from: 30, mult: 2.5 } };
export const LEVEL_REWARD = {
  gold: { base: 100, perLevel: 50 },                             // gold = base + perLevel * (level - 1)
  ingredientsEvery: 3, ingredients: { flour: 4, milk: 2, egg: 2 },   // also every 3rd level (3, 6, 9, ...)
  gems: { from: 30, every: 5, n: 5 },                            // past level 30, every 5th level (35, 40, ...) also gives 5 gems
};

/**
 * Town buildings. Conditions (TOWN_UNLOCKS) and rewards (TOWN_REWARDS) live in separate tables so each can be tuned alone.
 *  - starter buildings are always open and are the existing Bakery & Café and Market
 *  - `levels` = paid development steps of an opened building (cost + minimum player level each)
 *  - the Bookshop has no products or income yet: opening and developing it only unlocks progress, it never pays gold
 *  - `comingSoon` plots are shown but cannot be bought yet
 */
export const TOWN = [
  { id: 'bakery', name: 'Fırın & Kafe', icon: '🥐', starter: true, scene: 'interior', note: 'Üretim, müşteriler ve satış' },
  { id: 'market', name: 'Market', icon: '🛒', scene: 'market', note: 'Malzeme alışverişi', closedNote: 'Yıllardır kapalı: ilk müşterilerinden kazandığın altınla yeniden aç, malzemeler buradan gelir!' },   // the first thing the player opens (the town starts run-down)
  { id: 'bookshop', name: 'Kitapçı', icon: '📚', note: 'Araştırma merkezi: kalıcı bonuslar', closedNote: 'Tozlu rafları seni bekliyor: açınca kalıcı araştırmalar yapabilirsin.', levels: ['Raflar', 'Okuma Köşesi'] },
  { id: 'plot', name: 'Boş Arsa', icon: '🏗️', note: 'Yeni işletme yakında', comingSoon: true, hidden: true },   // hidden until the building exists
];
export const TOWN_UNLOCKS = {
  market: { gold: 100, minLevel: 1, served: 5, rescue: true, quest: true },   // quest: Fındık Nine's steps (rescue.js) come first        // after the first 5 guests; `rescue`: never a dead end (see Town.need)
  bookshop: { gold: 5000, minLevel: 3, after: 'market', levels: [{ gold: 3000, minLevel: 5 }, { gold: 8000, minLevel: 8 }] },
  plot: { gold: 25000, minLevel: 10 },
};
export const TOWN_REWARDS = {
  market: { open: { xp: 40 } },
  bookshop: { open: { xp: 150 }, levels: [{ xp: 100 }, { xp: 200 }] },
};

/**
 * Bookshop research centre: permanent bonuses bought with gold. Everything tunable lives here.
 *  - costs[i]  : price of level i+1;  values[i]: bonus fraction at level i (values[0] = 0, so values.length = costs.length + 1)
 *  - effect    : which system reads it (each effect belongs to exactly one research, and is applied in exactly one place):
 *      productionTime  -> Game.duration()        production time is shortened by this fraction
 *      ingredientCost  -> Game.startProduction() this fraction of the ingredients' gold value is refunded (recipes stay whole units)
 *      saleIncome      -> Game.saleIncome()      gold from every sale (showcase and customers) is increased by this fraction
 *      questXp         -> Progression.award()    XP from quest rewards is increased by this fraction
 *      upgradeCost     -> Game.nextCost()        café upgrade prices are reduced by this fraction
 *  - bookshopLevel: Bookshop development level (Town) needed before this research can be bought (0 = as soon as the Bookshop is open)
 */
export const RESEARCH = {
  bakingKnowledge: {
    name: 'Fırıncılık Bilgisi', icon: '📖', effect: 'productionTime', bookshopLevel: 0,
    costs: [1500, 3500, 7500, 15000, 30000], values: [0, 0.05, 0.10, 0.15, 0.20, 0.25],
    describe: (v) => (v ? `Üretim süresi %${Math.round(v * 100)} kısalır` : 'Bonus yok'),
  },
  efficientProduction: {
    name: 'Verimli Üretim', icon: '🧺', effect: 'ingredientCost', bookshopLevel: 0,
    costs: [1300, 2000, 2800, 3900, 5400], values: [0, 0.05, 0.10, 0.15, 0.20, 0.25],   // pays back in ~5 h of active production at each stage (see README)
    describe: (v) => (v ? `Malzeme maliyeti %${Math.round(v * 100)} azalır` : 'Bonus yok'),
  },
  masterSeller: {
    name: 'Usta Satıcı', icon: '🏷️', effect: 'saleIncome', bookshopLevel: 0,
    costs: [2300, 3400, 4700, 6500, 9000], values: [0, 0.05, 0.10, 0.15, 0.20, 0.25],   // pays back in ~5 h of active production at each stage (see README)
    describe: (v) => (v ? `Satış geliri %${Math.round(v * 100)} artar` : 'Bonus yok'),
  },
  townCulture: {
    name: 'Kasaba Kültürü', icon: '🎭', effect: 'questXp', bookshopLevel: 1,
    costs: [1800, 4500, 9000, 18000, 36000], values: [0, 0.10, 0.20, 0.30, 0.40, 0.50],
    describe: (v) => (v ? `Görev XP'si %${Math.round(v * 100)} artar` : 'Bonus yok'),
  },
  masterEquipment: {
    name: 'Usta Ekipmanları', icon: '🛠️', effect: 'upgradeCost', bookshopLevel: 2,
    costs: [2500, 6000, 12000, 24000, 48000], values: [0, 0.05, 0.10, 0.15, 0.20, 0.25],
    describe: (v) => (v ? `Fırın & Kafe geliştirmeleri %${Math.round(v * 100)} ucuzlar` : 'Bonus yok'),
  },
};

/**
 * Exploration regions (Keşif). Balance: longer trips pay more per minute (gold ~70 -> ~120 -> ~150 per min, XP ~18 -> ~24 -> ~30 per min),
 * so the 1-minute trip is the quick top-up and the 15-minute trip the best use of time away. Everything here is tunable; rewards are rolled once when an exploration STARTS and stored with it.
 *  - minLevel : player level needed;  after: { region, times } optional progress condition (finish that region N times)
 *  - duration : seconds (wall clock, also runs while the game is closed)
 *  - rewards  : gold / xp are [min, max] ranges; ingredients are drops { id, amount: [min, max], chance }; gems is one optional rare drop
 *  - map      : position of the region's marker on the map (design coordinates, left half of the screen)
 */
/**
 * Limits on free, repeatable gold. A trip's gold counts towards a daily budget; once the budget is used the rest of the trip's gold pays
 * only `overRate` of its value (XP, ingredients and gems are unaffected). Resets with the (local) calendar day, never goes back when the clock does.
 */
export const EXPLORE_LIMIT = { dailyGold: 4000, overRate: 0.2 };

export const EXPLORE = [
  {
    id: 'meadow', name: 'Meyve Bahçesi', icon: '🌿', map: { x: 268, y: 494 }, board: { x: 240, y: 540 },
    desc: 'Elma ağaçlarının arasında kısa, sakin bir yürüyüş. Malzeme toplanır.',
    minLevel: 1, duration: 60,
    rewards: { gold: [50, 90], xp: [14, 22], ingredients: [{ id: 'flour', amount: [2, 4], chance: 1 }, { id: 'egg', amount: [1, 3], chance: 0.5 }] },
  },
  {
    id: 'forest', name: 'Orman Yolu', icon: '🌲', map: { x: 536, y: 228 }, board: { x: 285, y: 325 },
    desc: 'Gölgeli patikalar; mantar, süt ve tatlı bulmak için iyi bir yer.',
    minLevel: 4, after: { region: 'meadow', times: 1 }, duration: 300,
    rewards: { gold: [450, 750], xp: [100, 140], ingredients: [{ id: 'milk', amount: [2, 4], chance: 1 }, { id: 'sugar', amount: [2, 4], chance: 0.7 }, { id: 'butter', amount: [1, 2], chance: 0.4 }] },
  },
  {
    id: 'ruins', name: 'Eski Harabeler', icon: '🏛️', map: { x: 590, y: 440 }, board: { x: 658, y: 538 },
    desc: 'Unutulmuş taş kalıntılar. Tehlikeli ama nadir hazineler saklar.',
    minLevel: 8, after: { region: 'forest', times: 1 }, duration: 900,
    rewards: { gold: [1800, 2700], xp: [400, 500], ingredients: [{ id: 'butter', amount: [3, 6], chance: 1 }, { id: 'beans', amount: [3, 6], chance: 0.8 }], gems: { amount: [2, 5], chance: 0.4 } },
  },
  {
    id: 'pond', name: 'Balıkçı Gölü', icon: '🎣', map: { x: 300, y: 640 }, board: { x: 268, y: 738 },
    desc: 'Sazlıklı, sessiz bir göl. Uzun bir bekleyiş, bol süt ve yumurta.',
    minLevel: 11, after: { region: 'ruins', times: 1 }, duration: 1800,
    rewards: { gold: [3000, 4500], xp: [600, 750], ingredients: [{ id: 'milk', amount: [5, 9], chance: 1 }, { id: 'egg', amount: [4, 8], chance: 0.8 }], gems: { amount: [2, 4], chance: 0.3 } },
  },
  {
    id: 'lavender', name: 'Lavanta Çiftliği', icon: '💜', map: { x: 900, y: 620 }, board: { x: 790, y: 738 },
    desc: 'Yel değirmeninin yanında mor tarlalar. Şeker ve un çuvalları dolar.',
    minLevel: 14, after: { region: 'pond', times: 1 }, duration: 3600,
    rewards: { gold: [5000, 7500], xp: [900, 1100], ingredients: [{ id: 'sugar', amount: [6, 10], chance: 1 }, { id: 'flour', amount: [8, 12], chance: 1 }, { id: 'butter', amount: [3, 6], chance: 0.6 }], gems: { amount: [3, 6], chance: 0.35 } },
  },
  {
    id: 'cave', name: 'Kristal Mağara', icon: '💎', map: { x: 900, y: 260 }, board: { x: 768, y: 328 },
    desc: 'Dağın içinde parlayan kristaller. En uzun yolculuk, en değerli hazineler.',
    minLevel: 18, after: { region: 'lavender', times: 1 }, duration: 7200,
    rewards: { gold: [9000, 14000], xp: [1500, 1900], ingredients: [{ id: 'beans', amount: [8, 14], chance: 1 }, { id: 'butter', amount: [5, 9], chance: 0.8 }], gems: { amount: [5, 10], chance: 0.6 } },
  },
];

// ======================================================================================================================================
// SHOP (Mağaza): everything the player buys with gold besides ingredients, upgrades, town buildings and research. Prices, level gates and
// effects live ONLY here (src/game/shop.js applies them, the UI only shows them).
// ======================================================================================================================================

export const SHOP_CATEGORIES = [
  { id: 'ingredients', name: 'Malzeme', icon: '🛒' },
  { id: 'equipment', name: 'Ekipman', icon: '🔥' },
  { id: 'decor', name: 'Dekorasyon', icon: '🪴' },
  { id: 'recipes', name: 'Tarifler', icon: '📖' },
  { id: 'expansion', name: 'Genişletme', icon: '🏠' },
  { id: 'special', name: 'Özel', icon: '⭐' },
];

/**
 * How decoration turns into game effects. Every placed decoration adds its `appeal` points (shown in the shop); the sum
 *   - shortens the gap between arriving guests by arrivalPerPoint per point (at most arrivalMax),
 *   - gives every paying guest a tipChance (tipPerPoint per point, at most tipMax) of leaving a tip of tipShare of the bill.
 */
export const APPEAL = { arrivalPerPoint: 0.006, arrivalMax: 0.35, tipPerPoint: 0.004, tipMax: 0.25, tipShare: 0.2 };   // (halved when decoration got levels: the caps are now reached around 60 points, with raised pieces, not with the first few)

/**
 * Cafe stages. A stage is reached when ALL of its `need` conditions hold (checked after every change; the reward is paid once). Conditions:
 *   level (player level), spent (lifetime gold spent), sold (products sold), equipment (better equipment tiers owned), items (shop items owned),
 *   upgrades (café upgrades bought), tables (open tables), recipes (shop recipes owned), research (research levels bought).
 * Shop items with `stage: n` stay locked until that stage.
 */
export const STAGES = [
  { id: 1, name: 'Küçük Kafe', note: 'Temel fırın, birkaç masa, sınırlı tarifler.' },
  { id: 2, name: 'Gelişen Kafe', note: 'Daha iyi ekipman, yeni masalar, daha çok müşteri.', need: { level: 4, spent: 4000, sold: 25, equipment: 1, recipes: 1, items: 3, upgrades: 2 }, reward: { gold: 1500, xp: 150 } },
  { id: 3, name: 'Popüler Kafe', note: 'Geniş ürün yelpazesi, güzel dekor, yüksek müşteri kapasitesi.', need: { level: 8, spent: 25000, sold: 150, equipment: 4, items: 10, tables: 3, recipes: 3 }, reward: { gold: 6000, xp: 400 } },
  { id: 4, name: 'Ünlü Kedi Kafesi', note: 'Premium ekipman, özel tarifler, nadir ziyaretçiler.', need: { level: 13, spent: 90000, sold: 600, equipment: 9, items: 22, tables: 4, recipes: 5, research: 4 }, reward: { gold: 25000, xp: 1200 } },
];

/**
 * Shop items.
 *  - kind 'equipment' (line + tier): the highest owned tier of a line is the one in force, so a tier replaces the one below it (never stacks with it)
 *  - kind 'decor'  (type, group, appeal): drawn in a slot of its type (DECOR_SLOT_TYPES) once placed; a bought piece goes into a free slot, the player can move or store it; a piece that is not placed gives no appeal
 *  - kind 'recipe' (recipe): unlocks a product from RECIPES
 *  - kind 'area' (effect.area): opens a decoration area (a section of the café that gets its own floor / wall panel); the decoration of that area requires it
 *  - kind 'upgrade' (upgrade + level): the café upgrade of that name, sold here too (the price comes from UPGRADES, one list)
 *  - kind 'special': guests and themes
 *  - effect: speed{station: fraction}, capacity{station: +jobs}, showcase +units, storage (units of each ingredient), refund fraction, queue +waiting places, vip{chance, mult}, tableTop, theme
 *  - requires: [{ item }] owned item, [{ upgrade, level }] café upgrade level
 *  - art.image: the picture name in assets/interior (preview and scene)
 */
const T = (id, line, tier, name, price, minLevel, effect, extra = {}) => ({ id, category: 'equipment', kind: 'equipment', line, tier, name, price, minLevel, effect, requires: tier > 2 ? [{ item: `${line}T${tier - 1}` }] : [], art: { image: line === 'counter' ? 'counter' : line }, ...extra });
export const SHOP_ITEMS = [
  // ---- equipment: oven (speed), coffee machine (capacity + speed), prep counter (ingredient refund), showcase (capacity), storage (ingredient capacity)
  T('ovenT2', 'oven', 2, 'Taş Fırın Pro', 3200, 3, { speed: { oven: 0.08 } }, { desc: 'Pirinç kaplamalı, daha iyi ısı tutan fırın.' }),
  T('ovenT3', 'oven', 3, 'Altın Fırın', 12000, 7, { speed: { oven: 0.16 } }, { desc: 'Altın kaplama kapı, çok hızlı pişirme.', stage: 2 }),
  T('ovenT4', 'oven', 4, 'Usta Taş Fırın', 40000, 12, { speed: { oven: 0.25 } }, { desc: 'Ünlü fırıncıların fırını.', stage: 3 }),
  T('coffeeT2', 'coffee', 2, 'Barista Kahve Makinesi', 3800, 3, { capacity: { coffee: 1 }, speed: { coffee: 0.05 } }, { desc: 'İki kahve aynı anda hazırlanır.' }),
  T('coffeeT3', 'coffee', 3, 'Espresso Pro', 14000, 7, { capacity: { coffee: 2 }, speed: { coffee: 0.12 } }, { desc: 'Üç kahve aynı anda, daha hızlı.', stage: 2 }),
  T('coffeeT4', 'coffee', 4, 'Kristal Espresso Bar', 44000, 13, { capacity: { coffee: 3 }, speed: { coffee: 0.2 } }, { desc: 'Dört kahve aynı anda.', stage: 3 }),
  T('counterT2', 'counter', 2, 'Mermer Hamur Tezgâhı', 2400, 2, { refund: 0.05 }, { desc: 'Hamur israfı azalır: malzemenin bir kısmı geri döner.' }),
  T('counterT3', 'counter', 3, 'Usta Hamur Tezgâhı', 9500, 6, { refund: 0.1 }, { desc: 'Her üretimde daha çok malzeme tasarrufu.', stage: 2 }),
  T('counterT4', 'counter', 4, 'Şef Tezgâhı', 30000, 12, { refund: 0.15 }, { desc: 'Neredeyse hiç israf yok.', stage: 3 }),
  T('showcaseT2', 'showcase', 2, 'Cam Pasta Vitrini', 2000, 2, { showcase: 10 }, { desc: 'Vitrine her üründen 10 adet daha sığar.' }),
  T('showcaseT3', 'showcase', 3, 'Panoramik Vitrin', 8000, 5, { showcase: 25 }, { desc: 'Geniş camlı vitrin: +25 adet.', stage: 2 }),
  T('showcaseT4', 'showcase', 4, 'Kristal Vitrin', 26000, 11, { showcase: 50 }, { desc: 'Her üründen 50 adet daha.', stage: 3 }),
  T('storageT2', 'storage', 2, 'Geniş Depo Rafları', 1800, 2, { storage: 120 }, { desc: 'Her malzemeden 120 adet saklanır.' }),
  T('storageT3', 'storage', 3, 'Soğuk Depo', 7000, 5, { storage: 250 }, { desc: 'Her malzemeden 250 adet.', stage: 2 }),
  T('storageT4', 'storage', 4, 'Büyük Ambar', 22000, 10, { storage: 500 }, { desc: 'Her malzemeden 500 adet.', stage: 3 }),
  // level 5 of every station (the top of the line)
  T('ovenT5', 'oven', 5, 'Efsane Fırın', 90000, 16, { speed: { oven: 0.33 } }, { desc: 'Kasabanın en ünlü fırını: her şey çok hızlı pişer.', stage: 4 }),
  T('coffeeT5', 'coffee', 5, 'Altın Barista Bar', 95000, 17, { capacity: { coffee: 4 }, speed: { coffee: 0.28 } }, { desc: 'Beş kahve aynı anda, en hızlısı.', stage: 4 }),
  T('counterT5', 'counter', 5, 'Usta Şef İstasyonu', 65000, 16, { refund: 0.2 }, { desc: 'Malzemenin beşte biri geri döner.', stage: 4 }),
  T('showcaseT5', 'showcase', 5, 'Saray Vitrini', 60000, 15, { showcase: 80 }, { desc: 'Her üründen 80 adet daha.', stage: 4 }),
  T('storageT5', 'storage', 5, 'Kraliyet Kileri', 50000, 14, { storage: 800 }, { desc: 'Her malzemeden 800 adet.', stage: 4 }),

  // ---- furniture and decoration (each placed piece adds appeal points)
  { id: 'matPaw', category: 'decor', kind: 'decor', name: 'Pati Paspası', desc: 'Girişte misafirleri karşılar.', price: 350, minLevel: 1, slot: 'doormat', type: 'mat', group: 'Halı & Paspas', appeal: 1, art: { image: 'mat-paw' } },
  { id: 'plantA', category: 'decor', kind: 'decor', name: 'Çiçekli Saksı', desc: 'Servis alanının soluna taze bir köşe.', price: 450, minLevel: 1, slot: 'edge-left', type: 'plant', group: 'Bitki & Çiçek', appeal: 2, art: { image: 'plant-1' } },
  { id: 'rugAisle', category: 'decor', kind: 'decor', name: 'Koridor Halısı', desc: 'Masaların arasındaki yolu yumuşatır.', price: 700, minLevel: 2, slot: 'rug-aisle', type: 'rug', group: 'Halı & Paspas', appeal: 2, requires: [{ item: 'areaAisle' }], art: { image: 'rug-green' } },
  { id: 'shelfPlants', category: 'decor', kind: 'decor', name: 'Raflı Bitki', desc: 'Duvara asılan küçük bir bitki rafı.', price: 1100, minLevel: 3, slot: 'wall-r1', type: 'shelf', group: 'Raf & Duvar', appeal: 3, requires: [{ item: 'areaWall' }], art: { image: 'shelf-plants' } },
  { id: 'plantB', category: 'decor', kind: 'decor', name: 'Pembe Çiçekli Saksı', desc: 'Sağ köşeye renk katar.', price: 900, minLevel: 4, slot: 'edge-right', type: 'plant', group: 'Bitki & Çiçek', appeal: 3, art: { image: 'plant-2' } },
  { id: 'lampA', category: 'decor', kind: 'decor', name: 'Bakır Sarkıt Lamba', desc: 'Koridora sıcak bir ışık havuzu.', price: 1200, minLevel: 4, slot: 'lamp-1', type: 'lamp', group: 'Aydınlatma', appeal: 4, requires: [{ item: 'areaAisle' }], art: { image: 'lamp' } },
  { id: 'shelfBread', category: 'decor', kind: 'decor', name: 'Ekmek Rafı', desc: 'Sepetler ve taze ekmekler.', price: 1800, minLevel: 5, slot: 'wall-r2', type: 'shelf', group: 'Raf & Duvar', appeal: 3, requires: [{ item: 'areaWall' }], art: { image: 'shelf' } },
  { id: 'tableCake', category: 'decor', kind: 'decor', name: 'Pastalı Masa Takımı', desc: 'Boş masalara çilekli pasta konur (fincanlı takım da varsa masalar paylaşılır).', price: 2200, minLevel: 5, slot: 'tables-cake', type: 'tabletop', group: 'Masa & Sandalye', appeal: 4, effect: { tableTop: 'cake' }, art: { image: 'table-cake' } },
  { id: 'tableCup', category: 'decor', kind: 'decor', name: 'Fincanlı Masa Takımı', desc: 'Boş masalarda buğulu kahve fincanı (pastalı takım da varsa masalar paylaşılır).', price: 2200, minLevel: 5, slot: 'tables-cup', type: 'tabletop', group: 'Masa & Sandalye', appeal: 4, effect: { tableTop: 'cup' }, art: { image: 'table-cup' } },
  { id: 'rugRunner', category: 'decor', kind: 'decor', name: 'Kırmızı Yolluk', desc: 'Koridora ikinci bir halı.', price: 1600, minLevel: 6, slot: 'rug-aisle-2', type: 'rug', group: 'Halı & Paspas', appeal: 3, requires: [{ item: 'areaAisle' }], art: { image: 'rug-runner' } },
  { id: 'plantC', category: 'decor', kind: 'decor', name: 'Sarkık Bitki', desc: 'Koridorun başında sarmaşıklı saksı.', price: 1500, minLevel: 6, slot: 'aisle-top', type: 'plant', group: 'Bitki & Çiçek', appeal: 3, requires: [{ item: 'areaAisle' }], art: { image: 'plant-3' } },
  { id: 'lampB', category: 'decor', kind: 'decor', name: 'İkinci Bakır Lamba', desc: 'Koridorun sonuna ikinci lamba.', price: 2400, minLevel: 8, slot: 'lamp-2', type: 'lamp', group: 'Aydınlatma', appeal: 4, requires: [{ item: 'lampA' }], art: { image: 'lamp' } },
  { id: 'tablePlain', category: 'decor', kind: 'decor', name: 'Sade Masa Takımı', desc: 'Masalar ve sandalyeler yenilenir; her seviyede masalar tek tek güzelleşir.', price: 500, minLevel: 2, slot: 'tables', type: 'tabletop', group: 'Masa & Sandalye', appeal: 1, effect: { tableTop: 'plain' }, art: { image: 'table-plain' } },
  { id: 'rackPots', category: 'decor', kind: 'decor', name: 'Bakır Tencere Askısı', desc: 'Fırının üstündeki duvara bakır tencereler ve kepçeler asılır.', price: 1400, minLevel: 4, slot: 'wall-l1', type: 'shelf', group: 'Raf & Duvar', appeal: 3, requires: [{ item: 'areaWall' }], art: { image: 'rack' } },

  // ---- recipes
  { id: 'recipeSimit', category: 'recipes', kind: 'recipe', recipe: 'simit', name: 'Simit Tarifi', desc: 'Susamlı, çıtır halka ekmek.', price: 600, minLevel: 1, art: { icon: 'simit' } },
  { id: 'recipeLatte', category: 'recipes', kind: 'recipe', recipe: 'latte', name: 'Latte Tarifi', desc: 'Sütlü, kremsi kahve.', price: 900, minLevel: 3, art: { icon: 'latte' } },
  { id: 'recipeKurabiye', category: 'recipes', kind: 'recipe', recipe: 'kurabiye', name: 'Kurabiye Tarifi', desc: 'Tereyağlı kurabiye.', price: 1500, minLevel: 4, requires: [{ item: 'recipeSimit' }], art: { icon: 'kurabiye' } },
  { id: 'recipeMocha', category: 'recipes', kind: 'recipe', recipe: 'mocha', name: 'Mocha Tarifi', desc: 'Çikolatalı kahve.', price: 2400, minLevel: 6, requires: [{ item: 'recipeLatte' }], art: { icon: 'mocha' } },
  { id: 'recipeMuffin', category: 'recipes', kind: 'recipe', recipe: 'muffin', name: 'Muffin Tarifi', desc: 'Yumuşacık minik kek.', price: 3200, minLevel: 7, requires: [{ item: 'recipeKurabiye' }], art: { icon: 'muffin' } },
  { id: 'recipeWaffle', category: 'recipes', kind: 'recipe', recipe: 'waffle', name: 'Waffle Tarifi', desc: 'Kafenin en gösterişli tatlısı.', price: 6500, minLevel: 10, stage: 3, requires: [{ item: 'recipeMuffin' }], art: { icon: 'waffle' } },
  { id: 'recipeBrezel', category: 'recipes', kind: 'recipe', recipe: 'brezel', name: 'Brezel Tarifi', desc: 'Tuzlu, düğüm şeklinde çıtır hamur.', price: 2000, minLevel: 5, requires: [{ item: 'recipeSimit' }], art: { icon: 'brezel' } },
  { id: 'recipePankek', category: 'recipes', kind: 'recipe', recipe: 'pankek', name: 'Pankek Tarifi', desc: 'Tereyağlı, şuruplu kat kat pankek.', price: 2200, minLevel: 5, art: { icon: 'pankek' } },
  { id: 'recipeSogukKahve', category: 'recipes', kind: 'recipe', recipe: 'sogukkahve', name: 'Soğuk Kahve Tarifi', desc: 'Buzlu, sütlü ferahlatıcı kahve.', price: 3600, minLevel: 7, requires: [{ item: 'recipeLatte' }], art: { icon: 'sogukkahve' } },
  { id: 'recipeDonut', category: 'recipes', kind: 'recipe', recipe: 'donut', name: 'Donut Tarifi', desc: 'Pembe şekerlemeli, renkli serpintili.', price: 4200, minLevel: 8, requires: [{ item: 'recipeKurabiye' }], art: { icon: 'donut' } },
  { id: 'recipePuding', category: 'recipes', kind: 'recipe', recipe: 'puding', name: 'Karamelli Puding Tarifi', desc: 'Titrek, karamel soslu puding.', price: 5000, minLevel: 9, art: { icon: 'puding' } },
  { id: 'recipeAffogato', category: 'recipes', kind: 'recipe', recipe: 'affogato', name: 'Affogato Tarifi', desc: 'Dondurmanın üstüne sıcak espresso.', price: 7500, minLevel: 11, stage: 3, requires: [{ item: 'recipeMocha' }], art: { icon: 'affogato' } },
  { id: 'recipeTurta', category: 'recipes', kind: 'recipe', recipe: 'turta', name: 'Elmalı Turta Tarifi', desc: 'Kafes desenli, tarçınlı ev turtası.', price: 9000, minLevel: 12, stage: 3, requires: [{ item: 'recipeMuffin' }], art: { icon: 'turta' } },

  // ---- café expansion: tables are the existing café upgrade (price from UPGRADES); the waiting area and the decoration areas are new
  { id: 'areaAisle', category: 'expansion', kind: 'area', name: 'Koridor Dekor Alanı', desc: 'Masaların arasındaki koridor düzenlenir (cilalı zemin): halılar, lambalar ve bitki yerleştirilebilir.', price: 1500, minLevel: 2, effect: { area: 'aisle' }, art: { image: 'rug-green' } },
  { id: 'areaWall', category: 'expansion', kind: 'area', name: 'Duvar Dekor Alanı', desc: 'Sağ duvara ahşap bir pano çakılır: raflar yerleştirilebilir.', price: 1200, minLevel: 3, effect: { area: 'wall' }, art: { image: 'shelf' } },
  { id: 'table3', category: 'expansion', kind: 'upgrade', upgrade: 'cafeTables', level: 1, name: '3. Masa Takımı', desc: 'Aynı anda bir misafir daha oturur; müşteri akışı hızlanır.', art: { image: 'table' } },
  { id: 'waiter1', category: 'expansion', kind: 'upgrade', upgrade: 'waiterTraining', level: 1, name: 'Garson Eğitimi I', desc: 'Garson daha hızlı yürür; sipariş masaya çabuk ulaşır.', art: { icon: 'u-speed' } },
  { id: 'waiter2', category: 'expansion', kind: 'upgrade', upgrade: 'waiterTraining', level: 2, name: 'Garson Eğitimi II', desc: 'Daha da hızlı: servis süresi kısalır, hızlı servis bonusu kolaylaşır.', art: { icon: 'u-speed' } },
  { id: 'waiter3', category: 'expansion', kind: 'upgrade', upgrade: 'waiterTraining', level: 3, name: 'Garson Eğitimi III', desc: 'Usta garson: en hızlı servis.', art: { icon: 'u-speed' } },
  { id: 'helper1', category: 'expansion', kind: 'upgrade', upgrade: 'kitchenHelper', level: 1, name: 'Mutfak Yardımcısı', desc: 'Usta Şef\'in yardımcısı: makine işini bitirince en son yapılan ürünü, malzeme varsa kendiliğinden tekrar başlatır.', requires: [{ upgrade: 'headChef', level: 1 }], art: { icon: 'u-oven' } },
  { id: 'chef1', category: 'expansion', kind: 'upgrade', upgrade: 'headChef', level: 1, name: 'Usta Şef', desc: 'Bir usta şef işe alırsın: bekleyen siparişlerin ürünlerini makinede kendisi pişirir. Fırın panelinden açıp kapatabilirsin.', art: { icon: 'u-oven' } },
  { id: 'chef2', category: 'expansion', kind: 'upgrade', upgrade: 'headChef', level: 2, name: 'Usta Şef II', desc: 'Şef vitrini de doldurur: son siparişlerde istenen ürünlerden ve günün menüsünden 2 tane hazır tutar.', art: { icon: 'u-oven' } },
  { id: 'chef3', category: 'expansion', kind: 'upgrade', upgrade: 'headChef', level: 3, name: 'Usta Şef III', desc: 'Şef eksik malzemeyi Market\'ten kendisi alır (kasada en az 500 altın bırakır).', art: { icon: 'u-oven' } },
  { id: 'table4', category: 'expansion', kind: 'upgrade', upgrade: 'cafeTables', level: 2, name: '4. Masa Takımı', desc: 'Salon tamamen dolar.', art: { image: 'table' } },
  { id: 'waitingA', category: 'expansion', kind: 'equipment', line: 'waiting', tier: 2, name: 'Bekleme Köşesi', desc: 'Vitrinin önünde bir misafir daha bekleyebilir. Halat ve direkler eklenir.', price: 2500, minLevel: 3, effect: { queue: 1 }, art: { image: 'rug-runner' } },
  { id: 'waitingB', category: 'expansion', kind: 'equipment', line: 'waiting', tier: 3, name: 'Geniş Bekleme Alanı', desc: 'İki misafir daha bekleyebilir.', price: 9000, minLevel: 8, stage: 2, effect: { queue: 2 }, requires: [{ item: 'waitingA' }], art: { image: 'rug-runner' } },

  // ---- special content: VIP guests and themes
  { id: 'vip1', category: 'special', kind: 'special', name: 'VIP Misafirler', desc: 'Bazı misafirler VIP gelir: altın taçlı, daha çok öder.', price: 9000, minLevel: 8, stage: 3, effect: { vip: { chance: 0.1, mult: 1.6 } }, line: 'vip', tier: 2, art: { icon: 'vip' } },
  { id: 'vip2', category: 'special', kind: 'special', name: 'Ünlü Ziyaretçiler', desc: 'VIP misafir sıklığı ve ödemesi artar.', price: 30000, minLevel: 13, stage: 4, effect: { vip: { chance: 0.2, mult: 2 } }, line: 'vip', tier: 3, requires: [{ item: 'vip1' }], art: { icon: 'vip' } },
  { id: 'themeSpring', category: 'special', kind: 'decor', name: 'Bahar Teması', desc: 'Pembe çiçek yaprakları süzülür. (Tema: aynı anda biri açık olur, Mağaza\'dan değiştirebilirsin.)', price: 5000, minLevel: 6, stage: 2, slot: 'theme', type: 'theme', appeal: 5, effect: { theme: 'spring' }, art: { icon: 'spring' } },
  { id: 'themeCozy', category: 'special', kind: 'decor', name: 'Kış Köşesi Teması', desc: 'Sıcak ışık ve kar taneleri. (Tema: aynı anda biri açık olur, Mağaza\'dan değiştirebilirsin.)', price: 5000, minLevel: 6, stage: 2, slot: 'theme', type: 'theme', appeal: 5, effect: { theme: 'cozy' }, art: { icon: 'cozy' } },
];

/**
 * The picture of each equipment tier: assets/game/interior/<name>.webp (registered as 'int-<name>'), same size and ground line as the plain
 * picture of the station. Tier 1 is the plain picture. A tier whose file does not exist yet is NOT replaced by anything invented: the station keeps
 * its current picture (or the best lower tier that exists) with a small level badge, and the file is listed as missing (docs/EKSIK_ASSETLER.md,
 * `node scripts/list-missing-art.mjs`). Drop the file in and run `node scripts/gen-assets.mjs`: it is used from then on, nothing else to change.
 */
/**
 * Decoration levels: every piece of furniture and decoration (category 'decor') is bought at level 1 and can be raised to level 5 in the shop.
 *  - cost to reach level n: the item's price × price[n-1]
 *  - player level needed for level n: the item's minLevel + levelStep × (n-1)
 *  - appeal at level n: the item's appeal × appeal[n-1] (rounded)
 * Each level can have its own picture: assets/game/interior/levels/<item id>-l<n>.webp (optional; until it exists the piece keeps its picture and
 * shows its level with small stars). See docs/EKSIK_ASSETLER.md (E13) and scripts/add_item_level.py.
 */
export const ITEM_LEVELS = { max: 5, price: [1, 1.6, 2.6, 4.2, 6.5], appeal: [1, 1.5, 2, 2.75, 3.5], levelStep: 2 };

/**
 * Recipe levels: every product (the four starting ones and the recipes bought in the shop) can be raised from level 1 to 5 in the shop's Tarifler tab.
 *  - sale price at level n: the product's price × sale[n-1] (guests and the showcase pay it; ingredients and time stay the same)
 *  - cost to reach level n: base × cost[n-1], base = the recipe's shop price, or the product's price × baseFactor for a starting product
 *  - player level needed: the recipe's level (1 for starting products) + levelStep × (n-1)
 */
export const RECIPE_LEVELS = { max: 5, sale: [1, 1.1, 1.2, 1.32, 1.45], cost: [1, 1.4, 2.3, 3.6, 5.5], baseFactor: 25, levelStep: 2 };

/**
 * Collections: the decoration groups of the shop. Owning every piece of a group pays `owned` once; raising every piece of it to the top level
 * pays `max` once. The rewards grow with the group's total price (share of it), at least `min`.
 */
export const COLLECTIONS = { owned: { share: 0.15, xp: 120, min: 500 }, max: { share: 0.6, xp: 400, min: 3000 } };

export const EQUIPMENT_ART = {
  oven: { 2: 'oven-t2', 3: 'oven-t3', 4: 'oven-t4', 5: 'oven-t5' },
  coffee: { 2: 'coffee-t2', 3: 'coffee-t3', 4: 'coffee-t4', 5: 'coffee-t5' },
  showcase: { 2: 'showcase-t2', 3: 'showcase-t3', 4: 'showcase-t4', 5: 'showcase-t5' },
  storage: { 2: 'storage-t2', 3: 'storage-t3', 4: 'storage-t4', 5: 'storage-t5' },
  counter: { 2: 'counter-t2', 3: 'counter-t3', 4: 'counter-t4', 5: 'counter-t5' },
};

/**
 * Decoration slots: every piece has its own place (`slot` on the item; positions in scene/interior-layout.js DECOR_SLOTS under the same id), so a
 * bought piece appears there at once and nothing ever stands on top of something else. Only the theme slot is shared: one theme at a time.
 */
export const DECOR_SLOT_TYPES = {
  'doormat': { type: 'mat', label: 'Kapı önü' },
  'rug-aisle': { type: 'rug', label: 'Koridor ortası' },
  'rug-aisle-2': { type: 'rug', label: 'Koridor başı' },
  'edge-left': { type: 'plant', label: 'Sol köşe' },
  'edge-right': { type: 'plant', label: 'Sağ köşe' },
  'aisle-top': { type: 'plant', label: 'Koridor girişi' },
  'lamp-1': { type: 'lamp', label: 'Üst lamba' },
  'lamp-2': { type: 'lamp', label: 'Alt lamba' },
  'wall-r1': { type: 'shelf', label: 'Sağ duvar, üst' },
  'wall-r2': { type: 'shelf', label: 'Sağ duvar, alt' },
  'wall-l1': { type: 'shelf', label: 'Fırının üstü' },
  'tables': { type: 'tabletop', label: 'Masalar' },
  'tables-cake': { type: 'tabletop', label: 'Masaların üstü (pasta)' },
  'tables-cup': { type: 'tabletop', label: 'Masaların üstü (fincan)' },
  'theme': { type: 'theme', label: 'Tüm kafe' },
};
export const SHARED_SLOTS = ['theme'];
