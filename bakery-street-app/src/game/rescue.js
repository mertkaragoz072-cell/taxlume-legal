// "Market'i Kurtar": the first little story of the game. Fındık Nine's Market has been shut for years; she writes to the new baker for help,
// and the player saves it step by step: read her letter, serve the first guests (the repair money), take her a warm loaf, pay the
// carpenter. Then the boards come off, the Market opens and Nine thanks the player with a basket of ingredients.
// Pure logic. Only two flags are stored; the other steps are read from the game (guests served, the Market open), so they can never disagree.
import { TOWN_UNLOCKS } from '../data/economy.js';

export const NINE = 'Fındık Nine';
/** Each step: what Nine says while it is the current one, what the player has to do, and how it is done. */
export const RESCUE_STEPS = [
  { id: 'letter', icon: '💌', task: 'Fındık Nine\'nin mektubunu oku',
    say: 'Sevgili fırıncı, bu satırları meydanın öbür ucundan, kepenkleri yıllardır inik duran Market\'ten yazıyorum. Adım Fındık. Rahmetli kocamla bu dükkânı kırk yıl çevirdik; o gidince bir kış kapattım, bir daha açamadım. Dün sabah fırınından gelen kokuyla uyandım. Bu kasabada uzun zamandır kimse bir şey pişirmiyordu. Belki yeniden denemenin vakti gelmiştir. Bana bir el uzatır mısın?' },
  { id: 'serve', icon: '☕', task: 'Kafende ilk 5 müşteriyi ağırla',
    say: 'Kemal Usta kepenkleri söküp camları takacak ama parasını peşin ister, huyudur. Sen önce kafende birkaç müşteri ağırla; kasa biraz dolsun, gerisini birlikte hallederiz.' },
  { id: 'bread', icon: '🍞', task: 'Fındık Nine\'ye sıcak bir somun götür',
    say: 'Bir ricam daha var. Kemal Usta\'yı ikna etmenin yolu midesinden geçer. Bir de bana bir dilim ayır; yıllardır fırından yeni çıkmış ekmek yemedim. Sıcak bir somun getirir misin?' },
  { id: 'pay', icon: '🔨', task: 'Kemal Usta\'nın ücretini öde',
    say: 'Kemal Usta ekmeği kokladı, bıyıklarının altından gülümsedi. "Yüz altına yarın sabah bu kepenkleri kaldırırım," diyor. Paran hazırsa haber ver, hemen işe başlasın.' },
];
export const RESCUE_GIFT = { ingredients: { flour: 10, milk: 6, beans: 6, butter: 3, sugar: 4, egg: 4 }, gems: 2 };
const SERVED = () => TOWN_UNLOCKS.market?.served ?? 5;

/**
 * Fındık Nine's walk through the first minutes (shown as her card at the bottom of the screen, see GuideCard). Each beat says where it is
 * (`scene`), what she points at (`focus`: a spot the scene lights up), and either waits for Devam or, with `waitFor`, moves on by itself
 * the moment the player has done the thing. `action` puts the step's button on her card (it calls the Rescue method of that name).
 * `mini`: a beat that is played, not read (several minutes of service): after the story her card folds into a small strip at the top.
 * `top` puts her card at the top of the screen (what she points at is low on it).
 * `waitFor` reads only things that cannot go backwards, so a player who is already past a beat walks straight through it.
 */
export const TOUR = [
  { id: 'welcome', scene: 'interior', title: 'Fırının yeni sahibi',
    say: 'Hoş geldin evlat. Ben Fındık, meydanın öbür ucundaki dükkânın sahibiyim. Bu fırın kırk yıl bu kasabaya ekmek verdi, sonra bir kış kapandı. Bu sabah bacasından yeniden duman çıktığını görünce dayanamadım, geldim. Gel, sana her şeyi göstereyim.' },
  { id: 'guest', scene: 'interior', focus: 'table1', title: 'İlk müşterin',
    say: 'Bak, kapı açıldı! Muhtar Rıfat her sabah buraya uğrardı; fırının yeniden açıldığını duyunca ilk o gelmiş. Bir masaya oturmasını bekle.',
    tip: 'Müşterinin masaya oturmasını bekle.', waitFor: (g) => !!g.cafe?.customers.some((c) => c.orderId) || g.stats.soldTotal > 0 },
  { id: 'order', scene: 'interior', focus: (g) => { const c = g.cafe?.customers.find((x) => x.orderId); return c ? `table${c.table + 1}` : 'table1'; }, title: 'Sipariş balonu',
    say: 'Müşterinin ne istediği başının üstündeki balonda yazar. Muhtar sabah kahvesi istiyor. Balonun altındaki çubuk sabrını gösterir: çok bekletirsen kalkıp gider. Ama bugün acele yok, ben onu oyalarım.' },
  { id: 'coffee', scene: 'interior', focus: 'coffee', title: 'Kahve makinesi',
    say: 'Kahveler bu makineden çıkar. Makineye bir kez dokunman yeter: kahve hemen hazırlanmaya başlar. Malzemeler depodan kendiliğinden gelir.',
    tip: 'Kahve makinesine dokun ve bir kahve yap.', waitFor: (g) => (g.jobs.coffee ?? []).length > 0 || (g.queue?.coffee ?? []).length > 0 || g.products.coffee > 0 || g.stats.soldTotal > 0 },
  { id: 'brew', scene: 'interior', focus: 'coffee', title: 'Makine çalışıyor',
    say: 'Makinenin üstündeki çubuk dolunca kahve hazır olur. Bu sürede başka bir şey de hazırlayabilirsin; her makine kendi işini yapar.',
    tip: 'Kahvenin hazır olmasını bekle.', waitFor: (g) => g.products.coffee > 0 || g.stats.soldTotal > 0 },
  { id: 'serve1', scene: 'interior', focus: (g) => { const c = g.cafe?.customers.find((x) => x.orderId); return c ? `table${c.table + 1}` : 'table1'; }, title: 'Servis',
    say: 'Kahve vitrine geldi! Garson kedin onu alıp müşteriye götürür. Acelen varsa müşterinin kendisine dokun, siparişi sen ver.',
    tip: 'Siparişi müşteriye ulaştır.', waitFor: (g) => g.stats.soldTotal > 0 },
  { id: 'paid', scene: 'interior', title: 'İlk kazancın',
    say: 'Muhtar memnun ayrıldı, bahşiş bile bıraktı! Kazandığın altınlar üstteki sayaca eklenir; yanındaki yıldız tecrübeni gösterir. Ne kadar çok servis edersen kafen o kadar büyür.' },
  { id: 'oven', scene: 'interior', focus: 'oven', title: 'Yüz yıllık taş fırın',
    say: 'Şimdi kafenin kalbine gel. Fırına dokununca tariflerin açılır; bir müşteri fırından bir şey beklerken dokunursan onu hemen pişirir. Bu taş fırını kasabanın ilk fırıncısı kendi elleriyle örmüş. Ekmek, kruvasan, pasta, hepsi burada pişer. Rahmetli kocam derdi ki: bir kasabayı ayakta tutan, sabah ilk yanan ışıktır.',
    tip: 'Fırına dokun ve bir ekmek pişir.', waitFor: (g) => (g.stats.produced?.bread ?? 0) > 0 || (g.jobs.oven ?? []).length > 0 || (g.queue?.oven ?? []).length > 0 },
  { id: 'showcase', scene: 'interior', focus: 'showcase', title: 'Vitrin',
    say: 'Pişen her şey bu vitrine dizilir, garson müşterilere buradan götürür. Şimdilik her şeyi sen hazırlıyorsun; kafen büyüyünce bir usta şef tutarsın, siparişleri o pişirir. Makine meşgulken yeni siparişler sıraya da eklenir.' },
  { id: 'counter', scene: 'interior', focus: 'counter', title: 'Üretim tezgâhı',
    say: 'Şu tezgâhta siparişi kendi ellerinle de hazırlayabilirsin: malzemeleri kaseye koyar, karıştırır, servis edersin. Makineden hızlıdır ve müşteriler el emeğine bayılır. Acele etme, istediğin zaman dene.' },
  { id: 'pamuk', scene: 'interior', focus: 'pamuk', top: true, title: 'Pamuk',
    say: 'Kapının yanındaki şu beyaz yumağı gördün mü? O Pamuk, fırının eski kedisi. Fırın kapanınca bile buradan ayrılmadı. Acıkınca ona süt ver; mutlu bir kedi, kafeye mutlu müşteri getirir.' },
  { id: 'square', scene: 'town', focus: 'market', title: 'Kapalı dükkân',
    say: 'Şimdi meydana bak. Şu tahtalarla kapatılmış dükkân benim Market\'im. Kocamla kırk yıl çevirdik; o gidince kepenkleri indirdim, bir daha kaldıramadım. Camlar kırıldı, raflar tozlandı. Ama sen geldin ya… Belki yeniden açmanın vakti gelmiştir.',
    tip: 'Fındık Nine\'ye yardım etmeye söz ver.', action: { id: 'readLetter', label: 'Elimden geleni yaparım' }, waitFor: (g) => !!g.rescue?.read || !!g.town?.isOpen('market') },
  { id: 'serve', scene: 'interior', focus: 'showcase', mini: true, title: 'Kemal Usta\'nın ücreti',
    say: 'Kasabanın tamircisi Kemal Usta kepenkleri söküp camları takabilir, ama ücretini peşin ister, huyudur. Sen kafende birkaç müşteri ağırla; kasa dolsun, gerisini birlikte hallederiz.',
    tip: 'Kafende ilk 5 müşteriyi ağırla.', progress: (g) => ({ have: Math.min(g.stats.served ?? 0, SERVED()), need: SERVED() }), waitFor: (g) => (g.stats.served ?? 0) >= SERVED() || !!g.town?.isOpen('market') },
  { id: 'bread', scene: 'interior', focus: 'showcase', title: 'Sıcak bir somun',
    say: 'Bir ricam daha var. Kemal Usta\'nın gönlünün yolu midesinden geçer. Bir de bana bir dilim ayır; yıllardır fırından yeni çıkmış ekmek yemedim.',
    tip: 'Vitrinden bir ekmeği Nine\'ye götür.', action: { id: 'giveBread', label: '🍞 Somunu götür' }, waitFor: (g) => !!g.rescue?.gave || !!g.town?.isOpen('market') },
  { id: 'pay', scene: 'town', focus: 'market', title: 'Kepenkler kalkıyor',
    say: 'Kemal Usta ekmeği kokladı, bıyıklarının altından gülümsedi: "Yüz altına bu kepenkleri kaldırırım," diyor. Paran hazırsa haber ver, hemen işe başlasın.',
    tip: 'Kemal Usta\'ya 100 altın öde.', action: { id: 'pay', label: '🔨 Ücreti öde' }, waitFor: (g) => !!g.town?.isOpen('market') },
  { id: 'opened', scene: 'town', focus: 'market', title: 'Kapının çanı',
    say: 'Duydun mu? Kapımın çanı yıllar sonra ilk kez çaldı. Raflarım dolu, camlarım pırıl pırıl. Un, süt, kahve… Malzemen bitince bana uğra; Market artık senin de dükkânın.' },
  { id: 'board', scene: 'town', focus: 'board', top: true, title: 'Kasaba seninle büyüyecek',
    say: 'Şu panoya her sabah Kasaba Gazetesi asılır; kasabada ne olup bittiğini oradan öğrenirsin. Meydanın her köşesi bir el bekliyor: çeşme, bahçe, lambalar… Kasaba seninle birlikte büyüyecek. Ben hep dükkânımdayım.' },
];
export const TOUR_DONE = TOUR.length;
const TOUR_GUEST = TOUR.findIndex((b) => b.id === 'guest');
const STUCK_FLOUR = 4;

export class Rescue {
  /** @param {import('./game.js').Game} game */
  constructor(game) {
    this.game = game;
    this.read = false;          // Nine's letter read
    this.gave = false;          // the loaf taken to her
    this.shown = false;         // her letter popped up once by itself
    this.tour = 0;              // the beat of Nine's walk-through (TOUR_DONE = finished or skipped)
    game.rescue = this;
    game.on('change', (e) => { if (e?.type !== 'load') this.advance(); });
  }

  // ---- Nine's walk-through -------------------------------------------------------------------------------------------
  get touring() { return this.tour < TOUR_DONE; }
  beat() { return TOUR[this.tour] ?? null; }
  /** Moves past every beat whose thing has been done (called on each change). */
  advance() {
    let moved = false;
    while (this.touring && TOUR[this.tour].waitFor?.(this.game)) { this.tour += 1; moved = true; }
    if (moved) { this.onBeat(); this.game.emit('tour', { beat: this.beat() }); }
    return moved;
  }
  /** How the café runs during the first minutes: 'hold' (nobody comes yet), 'tutorial' (only the first guest, who waits as long as it
   *  takes), or null (normal service). Read by Cafe.tick. */
  guestGate() {
    if (!this.touring) return null;
    if (this.tour < TOUR_GUEST) return 'hold';
    return (this.game.stats.soldTotal ?? 0) > 0 ? null : 'tutorial';
  }
  /** Entering a beat: the machine started in the tutorial finishes in a few seconds (nobody waits for a 16 s coffee while reading). */
  onBeat() {
    const b = this.beat();
    if (b?.id === 'brew') {
      const now = this.game.clock();
      for (const j of this.game.jobs.coffee ?? []) j.startedAt = Math.min(j.startedAt, now - Math.max(0, j.duration - 3) * 1000);
    }
  }
  /** Devam: past a beat to read (a beat that waits is only skipped by doing it, or by `force` after the escape delay). */
  next(force = false) {
    const b = this.beat();
    if (!b) return false;
    if (b.waitFor && !b.waitFor(this.game) && !force) return false;
    this.tour += 1; this.onBeat(); this.advance();
    this.game.emit('tour', { beat: this.beat() }); this.game.emit('change', { type: 'tour' });
    return true;
  }
  /** Ayarlar › Rehberi baştan izle: the reading beats again (the doing beats the player is past walk straight through). */
  replayTour() { this.tour = 0; this.onBeat(); this.advance(); this.game.emit('tour', { beat: this.beat() }); this.game.emit('change', { type: 'tour' }); }
  skipTour() { this.tour = TOUR_DONE; this.game.emit('tour', { beat: null }); this.game.emit('change', { type: 'tour' }); }

  get done() { return !!this.game.town?.isOpen('market'); }
  /** The steps with their state: { def, done, current, have?, need? }; `step` is the index of the current one (RESCUE_STEPS.length when done). */
  state() {
    const g = this.game, served = Math.min(g.stats.served ?? 0, SERVED()), open = this.done;
    const ok = [open || this.read, open || served >= SERVED(), open || this.gave, open];
    const step = ok.indexOf(false) === -1 ? RESCUE_STEPS.length : ok.indexOf(false);
    const steps = RESCUE_STEPS.map((def, i) => ({ def, done: ok[i], current: i === step, ...(def.id === 'serve' ? { have: open ? SERVED() : served, need: SERVED() } : {}) }));
    return { step, steps, done: open, current: steps[step] ?? null };
  }

  readLetter() {
    if (this.read) return { ok: false, message: 'Mektubu okudun.' };
    this.read = true;
    this.game.emit('change', { type: 'rescue', step: 'letter' });
    return { ok: true };
  }

  /** Whether Nine's loaf can be taken now, and if not, why ('bake' = bake one first; 'stuck' = nothing to bake with: Nine helps). */
  breadStatus() {
    const g = this.game;
    if (g.products.bread > 0) return 'ready';
    if (!(g.missingFor?.('bread') ?? []).length || (g.jobs.oven ?? []).some((j) => j.product === 'bread') || (g.queue?.oven ?? []).includes('bread')) return 'bake';
    return 'stuck';
  }
  /** Takes one loaf from the showcase to Nine. With nothing to bake it with, Nine sends a little flour instead. */
  giveBread() {
    const st = this.state();
    if (st.current?.def.id !== 'bread') return { ok: false, message: st.done ? 'Market zaten açık.' : 'Önce önceki adımı bitir.' };
    const b = this.breadStatus();
    if (b === 'stuck') { this.game.ingredients.flour += STUCK_FLOUR; this.game.emit('change', { type: 'rescue', step: 'flour' }); return { ok: false, flour: STUCK_FLOUR, message: `Fındık Nine sana ${STUCK_FLOUR} un yolladı: "Kilerimde biraz un kalmıştı. Al, bir somun da bana pişirirsin."` }; }
    if (b === 'bake') return { ok: false, message: 'Vitrinde ekmek yok: fırında bir ekmek pişir, sonra Nine\'ye götür.' };
    this.game.products.bread -= 1;
    this.gave = true;
    this.game.emit('change', { type: 'rescue', step: 'bread' });
    return { ok: true };
  }

  /** Pays the carpenter: the Market opens (Town.open spends the gold) and Nine's thank-you gift arrives. */
  pay() {
    const st = this.state();
    if (st.current?.def.id !== 'pay') return { ok: false, message: st.done ? 'Market zaten açık.' : 'Önce önceki adımları bitir.' };
    const r = this.game.town.open('market');
    if (!r.ok) return r;
    const g = this.game;
    for (const [id, n] of Object.entries(RESCUE_GIFT.ingredients)) if (g.ingredients[id] != null) g.ingredients[id] += n;
    g.player.gems = (g.player.gems ?? 0) + RESCUE_GIFT.gems;
    g.life?.addLetter(NINE, 'Bu sabah kepenkleri kendi ellerimle kaldırdım. Kapının çanı çaldığında az kalsın ağlayacaktım. Raflarım dolu, camlarım pırıl pırıl. Sepetteki malzemeler benden; un, süt, kahve… Ne lazımsa buradayım. Kasaba uyanıyor fırıncı, hissediyor musun?', 0, true);
    g.life?.remember('🛒', 'Fındık Nine\'nin Market\'ini kurtardın');
    g.emit('rescue', { gift: RESCUE_GIFT, cost: r.cost });
    return { ok: true, cost: r.cost, gift: RESCUE_GIFT };
  }

  exportState() { return { read: this.read, gave: this.gave, shown: this.shown, tour: this.tour }; }
  importState(s) {
    this.read = s?.read === true; this.gave = s?.gave === true; this.shown = s?.shown === true;
    // saves from before the walk-through: a player whose Market is already open does not get it again
    this.tour = Number.isInteger(s?.tour) ? Math.max(0, Math.min(TOUR_DONE, s.tour)) : (this.done || (this.game.stats.soldTotal ?? 0) > 30 ? TOUR_DONE : 0);
    if (this.done && this.tour < TOUR.findIndex((b) => b.id === 'opened')) this.tour = TOUR_DONE;
    this.advance();
  }
}

/** Saved rescue flags: three booleans, never throws. */
export function validateRescue(raw) {
  return { read: raw?.read === true, gave: raw?.gave === true, shown: raw?.shown === true, ...(Number.isInteger(raw?.tour) && raw.tour >= 0 ? { tour: Math.min(raw.tour, TOUR_DONE) } : {}) };
}
