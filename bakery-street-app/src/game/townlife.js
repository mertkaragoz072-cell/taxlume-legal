// The living town: the town grows with the café, for as long as the player plays.
//  - Vitality: everything the player does for the town (guests served, buildings reopened, corners repaired, chapters, badges, friends)
//    adds up to the town's vitality. It is read from the game, never stored, so it can never disagree with what happened. Its stages
//    give the square more townsfolk and a new name; past the last stage the town keeps earning stars, without end.
//  - The townsfolk: the café's regulars live here. Each has a name, a trade and something to say about the town as it is today.
//  - Kasaba Gazetesi: a fresh edition every day, written from what is really happening in the town.
// Pure logic; only the last stage the player has seen is stored (so a stage reached is celebrated once).
import { ALBUM } from '../data/economy.js';
import { PROJECTS, CHAPTERS } from './meta.js';
import { dateKey } from './daily.js';

/** Stages of the town; `walkers` = townsfolk strolling in the square. */
export const VITALITY = [
  { at: 0, name: 'Unutulmuş Kasaba', walkers: 2, text: 'Kepenkler inik, meydan sessiz. Ama fırının bacası yeniden tütüyor.' },
  { at: 60, name: 'Uyanan Kasaba', walkers: 3, text: 'Sabahları ekmek kokusu sokaklara yayılıyor; insanlar yeniden dışarı çıkmaya başladı.' },
  { at: 200, name: 'Canlanan Meydan', walkers: 4, text: 'Meydanda selamlaşmalar, çocuk sesleri, kapı çanları. Kasaba nefes alıyor.' },
  { at: 450, name: 'Neşeli Kasaba', walkers: 5, text: 'Akşamları bile sokaklar dolu. Komşular birbirinin kapısını yeniden çalıyor.' },
  { at: 900, name: 'Hareketli Kasaba', walkers: 6, text: 'Komşu kasabalardan gelenler var. Meydan hiç boş kalmıyor.' },
  { at: 1600, name: 'Kasabaların İncisi', walkers: 7, text: 'Haritada adı artık kalın harflerle yazıyor. Herkes buraya bir kez gelmek istiyor.' },
  { at: 2600, name: 'Efsanevi Kasaba', walkers: 8, text: 'Bir fırının uyandırdığı kasaba, şimdi başkalarına örnek oluyor.' },
];
const STAR_EVERY = 1500;            // past the last stage: one more star for every this many points, without end

/** The townsfolk (the café's regulars): their trade and what they say, the first line whose condition holds. */
export const TOWNSFOLK = {
  grandma: { role: 'Market\'in sahibi', lines: [
    [(g) => !g.town?.isOpen('market'), 'Kepenklerim yıllardır inik. Bazen sabahları kapının önüne gelip öylece bakıyorum.'],
    [(g) => (g.stats.served ?? 0) < 60, 'Raflarım yeniden doldu, kapımın çanı yeniden çalıyor. Bunu sana borçluyum.'],
    [null, 'Bugün taze tarçın geldi. Senin için bir kenara ayırdım, söyleme kimseye.'],
    [null, 'Kocam derdi ki: bir kasabayı ayakta tutan, sabah ilk yanan ışıktır. Senin fırınının ışığı.'],
  ] },
  oldman: { role: 'Kasabanın muhtarı', lines: [
    [(g) => !fixed(g, 'garden'), 'Bankın tahtası kırık. Bu yaşta ayakta beklemek zor, evlat.'],
    [(g) => fixed(g, 'garden'), 'Öğleden sonraları bankta gazetemi okuyorum. Çiçeklerin kokusu da cabası.'],
    [null, 'Belediye kasası boş ama kasaba halkının gönlü dolu. Bağışlar sayesinde meydan değişiyor.'],
  ] },
  boy_cap: { role: 'Kasabanın postacısı', lines: [
    [(g) => !fixed(g, 'plaza'), 'Bisikletim her gün o çatlak taşlara takılıyor. Mektuplar dağılıyor, ben dağılıyorum.'],
    [(g) => fixed(g, 'plaza'), 'Yeni taşlar sayesinde mektuplar yarım saat erken dağılıyor. Kimse inanmıyor ama doğru.'],
    [null, 'Bu hafta kasabaya gelen mektuplar ikiye katlandı. İnsanlar yeniden birbirine yazıyor.'],
  ] },
  girl_glasses: { role: 'Kitap kurdu', lines: [
    [(g) => !g.town?.isOpen('bookshop'), 'Kitapçının vitrinine her gün bakıyorum. İçerideki kitaplar beni bekliyor gibi.'],
    [(g) => g.town?.isOpen('bookshop'), 'Kitapçı açıldığından beri akşamları okuma saatleri yapıyoruz. Gel bir ara.'],
    [null, 'En sevdiğim yer pencere kenarındaki masan. Işık tam sayfanın üstüne düşüyor.'],
  ] },
  girl_basket: { role: 'Çiçekçi', lines: [
    [(g) => !fixed(g, 'garden'), 'Bu tarhları tek başıma sulayamıyorum. Biraz yardım olsa meydan çiçek açar.'],
    [(g) => fixed(g, 'garden'), 'Tarhlar çiçek açtı! Her sabah bir demet kesip masana bırakıyorum, fark ettin mi?'],
  ] },
  girl_red: { role: 'Ressam', lines: [
    [(g) => !fixed(g, 'signs'), 'Bu solmuş tabelalar içimi karartıyor. Boya bulsam hepsini baştan yaparım.'],
    [(g) => fixed(g, 'signs'), 'Tabelaları ben boyadım. Kafenin tabelasına da bir göz attım, izin verirsen.'],
    [null, 'Meydanın resmini yapıyorum. Her hafta biraz değişiyor; resim bir türlü bitmiyor.'],
  ] },
  boy_backpack: { role: 'Öğrenci', lines: [
    [(g) => !fixed(g, 'lamps'), 'Akşam olunca meydan zifiri karanlık. Annem eve erken dönmemi istiyor.'],
    [(g) => fixed(g, 'lamps'), 'Lambalar yanınca ödevlerimi meydanda bitiriyorum. Kafenin kurabiyesiyle tabii.'],
    [null, 'Öğretmenimiz kasabanın tarihini anlattı. Bu fırın yüz yıllıkmış, biliyor muydun?'],
  ] },
  boy_redcap: { role: 'Kemal Usta\'nın çırağı', lines: [
    [(g) => (g.meta?.projectsDone() ?? 0) === 0, 'Kemal Usta işsizlikten sıkıldı. Bir bağış gelse hemen işe koyuluruz.'],
    [(g) => !fixed(g, 'festival'), 'Ustam diyor ki: önce taş, sonra ışık, en son şenlik. Sırayla gidiyoruz.'],
    [null, 'Meydanı biz yaptık! Yani… ustam yaptı, ben çivileri tuttum.'],
  ] },
};
const fixed = (g, id) => !!g.meta?.projects?.[id]?.done;

export class TownLife {
  /** @param {import('./game.js').Game} game */
  constructor(game) {
    this.game = game;
    this.seenStage = null;            // the highest stage already celebrated (null: not known yet, set on the first check)
    game.townLife = this;
    game.on('change', (e) => { if (e?.type !== 'load') this.check(); });
  }

  /** Vitality points: what the player has done for the town (lifetime, every branch counts). */
  points() {
    const g = this.game, total = (k) => (g.branch ? g.branch.total(k) : g.stats[k] ?? 0);
    const served = total('served') || total('soldTotal');
    const buildings = ['market', 'bookshop'].filter((id) => g.town?.isOpen(id)).length;
    const hearts = g.album ? g.album.looks.reduce((n, l) => n + g.album.heartsOf(l), 0) : 0;
    return Math.floor(served / 6) + buildings * 40 + (g.meta?.projectsDone() ?? 0) * 60 + Math.max(0, (g.meta?.chapter ?? 1) - 1) * 25
      + (g.meta?.badges.size ?? 0) * 40 + hearts * 3 + (g.branch?.count ?? 0) * 150;
  }
  /** { stage, index, next (null at the last stage), stars (past the last stage), points, frac to the next step }. */
  state() {
    const p = this.points();
    let i = 0; while (i + 1 < VITALITY.length && p >= VITALITY[i + 1].at) i++;
    const last = VITALITY[VITALITY.length - 1], stars = i === VITALITY.length - 1 ? Math.floor((p - last.at) / STAR_EVERY) : 0;
    const from = i === VITALITY.length - 1 ? last.at + stars * STAR_EVERY : VITALITY[i].at;
    const to = i === VITALITY.length - 1 ? from + STAR_EVERY : VITALITY[i + 1].at;
    return { stage: VITALITY[i], index: i, next: VITALITY[i + 1] ?? null, stars, points: p, toNext: to - p, frac: (p - from) / (to - from) };
  }
  walkers() { return this.state().stage.walkers; }
  /** The step counter used for celebrations: stage index, then one more per star. */
  step() { const s = this.state(); return s.index + s.stars; }

  /** Celebrates a new stage (or star) once: event 'townGrow'. The first check after loading only remembers where the town is. */
  check() {
    const now = this.step();
    if (this.seenStage == null) { this.seenStage = now; return; }
    if (now <= this.seenStage) return;
    this.seenStage = now;
    const s = this.state();
    this.game.life?.remember('🏡', s.stars ? `Kasaba bir yıldız daha kazandı (${s.stars}★)` : `Kasaba büyüdü: ${s.stage.name}`);
    this.game.emit('townGrow', { stage: s.stage, stars: s.stars });
  }

  /** What one of the townsfolk says now (by guest look), with their name and trade. */
  talk(look, salt = 0) {
    const f = TOWNSFOLK[look]; if (!f) return null;
    const ok = f.lines.filter(([when]) => !when || when(this.game));
    const special = ok.filter(([when]) => when), pool = special.length && salt % 3 !== 2 ? special : ok;   // mostly what is true right now, now and then a thought of their own
    const line = pool[salt % pool.length]?.[1] ?? ok[0]?.[1];
    return { name: ALBUM.names[look] ?? look, role: f.role, text: line };
  }

  /** Today's Kasaba Gazetesi: three short pieces chosen from what is happening (the same all day). */
  news() {
    const g = this.game, day = dateKey(g.clock()), seed = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    const items = [], add = (icon, title, text, kind) => items.push({ icon, title, text, kind });   // kind: which picture the gazette prints beside it
    const s = this.state();
    add('🏡', s.stage.name, s.stage.text, 'town');
    const y = g.life?.summary; if (y && y.sold > 0) add('☕', 'Dün kafede', `${y.sold} sipariş servis edildi${y.best ? `; en çok ${g.productsDef[y.best]?.name ?? ''} istendi` : ''}. Kasa ${y.earned.toLocaleString('tr-TR')} altınla kapandı.`, 'cafe');
    if (!g.town?.isOpen('market')) add('🛒', 'Market hâlâ kapalı', 'Fındık Nine her sabah kepenklerinin önünde duruyor. Kasabada, birinin ona el uzatacağı konuşuluyor.', 'market');
    else if (!g.town?.isOpen('bookshop')) add('📚', 'Kitapçının kaderi', 'Leyla, tozlu vitrine her gün biraz daha uzun bakıyor. Kitapçının yeniden açılması için kafeden destek bekleniyor.', 'bookshop');
    else add('📚', 'Kitapçıda akşamlar', 'Okuma saatleri her hafta biraz daha kalabalık. Leyla bu ay şiir okuyacak.', 'bookshop');
    const next = PROJECTS.find((p) => !g.meta?.projects?.[p.id]?.done);
    if (next && g.town?.isOpen('market')) { const pr = g.meta.project(next.id); add(next.icon, `Belediyeden: ${next.name}`, `${next.desc} Bağışların %${Math.round((pr.frac ?? 0) * 100)}'i toplandı.`, 'fountain'); }
    const done = PROJECTS.filter((p) => g.meta?.projects?.[p.id]?.done);
    if (done.length) { const p = done[seed % done.length]; add(p.icon, 'Meydandan', p.done, 'fountain'); }
    const se = g.meta?.seasonState?.(); if (se) add(se.icon, se.name, `${se.products.map((id) => g.productsDef[id]?.name).filter(Boolean).slice(0, 3).join(', ')} bu mevsim tezgâhların gözdesi.`, 'season');
    const ch = g.meta ? CHAPTERS.find((c) => c.id === g.meta.chapter - 1) : null; if (ch) add('📖', ch.title, ch.letter, 'cafe');
    const looks = g.album?.looks.filter((l) => g.album.entry?.(l)) ?? [];
    if (looks.length) { const l = looks[seed % looks.length], t = this.talk(l, seed); add('🗨', `${t.name} anlatıyor`, `“${t.text}”`, 'townsfolk'); }
    // the lead story stays first, the rest rotate with the day
    const rest = items.slice(1), out = [items[0]];
    for (let i = 0; out.length < 4 && rest.length; i++) out.push(rest.splice((seed + i * 7) % rest.length, 1)[0]);
    return { date: day, items: out };
  }

  exportState() { return { seenStage: this.seenStage }; }
  importState(s) { this.seenStage = Number.isInteger(s?.seenStage) && s.seenStage >= 0 ? s.seenStage : null; }
}

export function validateTownLife(raw) { return { seenStage: Number.isInteger(raw?.seenStage) && raw.seenStage >= 0 && raw.seenStage < 1e6 ? raw.seenStage : null }; }
