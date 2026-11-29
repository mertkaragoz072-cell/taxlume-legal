// "Market'i Kurtar": the first little story of the game. Fındık Nine's Market has been shut for years; she writes to the new baker for help,
// and the player saves it step by step: read her letter, serve the first guests (the repair money), take her a warm loaf, pay the
// carpenter. Then the boards come off, the Market opens and Nine thanks the player with a basket of ingredients.
// Pure logic. Only two flags are stored; the other steps are read from the game (guests served, the Market open), so they can never disagree.
import { TOWN_UNLOCKS } from '../data/economy.js';

export const NINE = 'Fındık Nine';
/** Each step: what Nine says while it is the current one, what the player has to do, and how it is done. */
export const RESCUE_STEPS = [
  { id: 'letter', icon: '💌', task: 'Fındık Nine\'nin mektubunu oku',
    say: 'Hoş geldin evladım! Ben Fındık Nine. Meydandaki Market benimdi; dizlerim tutmayınca yıllar önce kapattım. Raflar tozlandı, camlar kırıldı… Ama senin fırınının kokusu bana yeniden umut verdi. Bana yardım eder misin?' },
  { id: 'serve', icon: '☕', task: 'Kafende 5 müşteriye servis et',
    say: 'Tamir ustası Bıyıklı Usta para ister. Kafende ilk müşterilerine servis et, birkaç altın biriktir. Ben de buradan seni izleyeceğim!' },
  { id: 'bread', icon: '🍞', task: 'Nine\'ye sıcak bir ekmek götür',
    say: 'Ne güzel kokular geliyor kafenden… Yıllardır taze ekmek yemedim. Bana sıcacık bir ekmek getirir misin? Karnı tok bir nine daha çok çalışır!' },
  { id: 'pay', icon: '🔨', task: 'Bıyıklı Usta\'ya tamir parasını öde',
    say: 'Ellerine sağlık, ekmeğin harika! Şimdi Bıyıklı Usta\'yı çağıralım: tahtaları söksün, camları taksın. Parası hazırsa hemen başlasın!' },
];
export const RESCUE_GIFT = { ingredients: { flour: 10, milk: 6, beans: 6, butter: 3, sugar: 4, egg: 4 }, gems: 2 };
const SERVED = () => TOWN_UNLOCKS.market?.served ?? 5;
const STUCK_FLOUR = 4;

export class Rescue {
  /** @param {import('./game.js').Game} game */
  constructor(game) {
    this.game = game;
    this.read = false;          // Nine's letter read
    this.gave = false;          // the loaf taken to her
    this.shown = false;         // her letter popped up once by itself
    game.rescue = this;
  }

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
    if (b === 'stuck') { this.game.ingredients.flour += STUCK_FLOUR; this.game.emit('change', { type: 'rescue', step: 'flour' }); return { ok: false, flour: STUCK_FLOUR, message: `Fındık Nine sana ${STUCK_FLOUR} un yolladı: "Al evladım, bununla bir ekmek pişir!"` }; }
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
    g.life?.addLetter(NINE, 'Evladım, Market\'im yeniden açıldı! Yıllardır ilk kez raflarım dolu. Sepetteki malzemeler benden sana hediye. Ne zaman istersen buradayım: un, süt, kahve… Hepsi senin için!', 0, true);
    g.life?.remember('🛒', 'Fındık Nine\'nin Market\'ini kurtardın');
    g.emit('rescue', { gift: RESCUE_GIFT, cost: r.cost });
    return { ok: true, cost: r.cost, gift: RESCUE_GIFT };
  }

  exportState() { return { read: this.read, gave: this.gave, shown: this.shown }; }
  importState(s) { this.read = s?.read === true; this.gave = s?.gave === true; this.shown = s?.shown === true; }
}

/** Saved rescue flags: three booleans, never throws. */
export function validateRescue(raw) {
  return { read: raw?.read === true, gave: raw?.gave === true, shown: raw?.shown === true };
}
