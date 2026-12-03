// Long-term play on screen: the "what next?" hint, the café's story, the 30-day calendar, the season, the gem shop, recipe mastery and
// staff, and the town projects. The rules live in game/meta.js; these only show state and forward taps.
import React from "react";
import { Animated, Easing, Image, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ASSET_MODULES } from "../generated/assetModules";
import { NINE, RESCUE_GIFT, TOUR_DONE } from "../game/rescue.js";
import { watchRewarded } from "../runtime/ads";
import { INGREDIENTS } from "../data/economy.js";
import { useRefresh, useWorld } from "../runtime/context";
import { Bar, Btn, Card, Meta, Sheet, Title } from "./kit";
import { EmojiIcon } from "./icons";
import { C, FONT, fmt, fs, navHeight, TYPE, useU } from "./theme";
import { CALENDAR, GEM_SHOP, MASTERY, PROJECTS, SEASON_CFG, STAFF } from "../game/meta.js";

/** One line on top of Görevler: the single most useful next step. */
export function HintBar() {
  const { world } = useWorld();
  const u = useU();
  const h = world.meta?.hint() as { icon: string; text: string } | null;
  if (!h) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: u * 1, paddingVertical: u * 0.9, paddingHorizontal: u * 1.4, borderRadius: u * 2, backgroundColor: "#FFF4D6", borderWidth: u * 0.3, borderColor: C.honey }}>
      <EmojiIcon emoji={h.icon} size={u * 5} />
      <View style={{ flex: 1 }}>
        <Text allowFontScaling={false} style={{ color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>ŞİMDİ NE YAPSAM?</Text>
        <Text allowFontScaling={false} numberOfLines={2} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{h.text}</Text>
      </View>
    </View>
  );
}

/** The café's story: the chapter being played, its three goals and the reward. */
export function StoryCard() {
  const { world, act } = useWorld();
  const { meta } = world, u = useU();
  if (!meta) return null;
  const s = meta.story() as any;
  if (s.done) return (
    <Card tone="locked" left={<EmojiIcon emoji="📖" size={u * 7} />}><Title name="Kafenin Hikâyesi" note={`${s.total}/${s.total}`} /><Meta text="Bütün bölümleri bitirdin. Kafen artık bir efsane!" /></Card>
  );
  const c = s.chapter;
  return (
    <Card tone={s.complete ? "ready" : undefined} left={<EmojiIcon emoji="📖" size={u * 7} />}
      right={s.complete ? <Btn label="Bölümü Bitir" onPress={() => { const r = meta.claimChapter(); if (r.ok) { act.sfx("claim"); act.toast(`📖 Bölüm ${c.id} bitti: +${fmt(r.gold)} altın · +${r.gems} 💎 · Mektuplar'da bir haber var`, 3200); } else act.warn(r.message); }} /> : undefined}>
      <Title name={`Bölüm ${c.id}: ${c.title}`} note={`${c.id}/${s.total}`} />
      {s.goals.map((g: any) => (
        <View key={g.text} style={{ gap: u * 0.3 }}>
          <Meta tone={g.ok ? "ok" : undefined} text={`${g.ok ? "✓" : "•"} ${g.text}`} />
          {g.ok ? null : <Bar value={g.have / g.target} color={C.honey} text={`${fmt(g.have)}/${fmt(g.target)}`} />}
        </View>
      ))}
      <Meta tone="reward" text={`Ödül: 💰 ${fmt(c.gold)} · 💎 ${c.gems}`} />
    </Card>
  );
}

/** The 30-day calendar: a mark for every day you play; days 7, 14, 21 and 30 are the big ones. */
export function CalendarCard() {
  const { world, act } = useWorld();
  const { meta } = world, u = useU();
  if (!meta) return null;
  const ready = meta.calendarReady() as boolean, day = meta.calendar.day as number;
  const next = day >= CALENDAR.days ? 1 : day + 1, shown = ready && day >= CALENDAR.days ? 0 : day;
  const r = meta.calendarReward(next) as any;
  const cell = (u * 72) / 10 - u * 0.5;
  return (
    <Card tone={ready ? "ready" : undefined} left={<EmojiIcon emoji="📅" size={u * 7} />}
      right={ready ? <Btn label="İşaretle" sub={`${next}. gün`} onPress={() => { const x = meta.claimCalendar(); if (x.ok) { act.sfx("claim"); act.toast(`📅 ${x.day}. gün: +${fmt(x.gold)} altın${x.gems ? ` · +${x.gems} 💎` : ""}`, 2600); } else act.warn(x.message); }} /> : undefined}>
      <Title name="Giriş Takvimi" note={`${shown}/${CALENDAR.days}`} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 0.5 }}>
        {Array.from({ length: CALENDAR.days }, (_, i) => {
          const d = i + 1, done = d <= shown, big = !!(CALENDAR.big as any)[d], today = ready && d === next;
          return (
            <View key={d} style={{ width: cell, height: cell, borderRadius: u * 1, alignItems: "center", justifyContent: "center", backgroundColor: done ? C.green : big ? "#FFE3A3" : C.cream, borderWidth: u * (today ? 0.45 : 0.2), borderColor: today ? C.terracotta : big ? C.honey : "rgba(201,154,97,.45)" }}>
              <Text allowFontScaling={false} style={{ color: done ? "#FFF" : C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, big && !done ? TYPE.small : TYPE.tiny) }}>{done ? "✓" : big ? "💎" : d}</Text>
            </View>
          );
        })}
      </View>
      <Meta tone="reward" text={ready ? `Bugün: ${r.gold ? `💰 ${fmt(r.gold)}` : ""}${r.gems ? ` · 💎 ${r.gems}` : ""}` : "Bugünün işaretini aldın. Yarın yine gel!"} />
    </Card>
  );
}

/** The season: its products are ordered more and pay more; selling enough of them wins the season's badge. */
export function SeasonCard() {
  const { world, act } = useWorld();
  const { meta, game } = world, u = useU();
  if (!meta) return null;
  const s = meta.seasonState() as any;
  const names = s.products.filter((id: string) => game.isUnlocked(id)).map((id: string) => `${game.productsDef[id].icon} ${game.productsDef[id].name}`).join(", ") || "henüz açılmadı";
  return (
    <Card tone={s.won ? "locked" : s.complete ? "ready" : undefined} left={<EmojiIcon emoji={s.icon} size={u * 7} />}
      right={s.won ? <Btn small label="✓ Rozet" disabled /> : s.complete ? <Btn label="Rozeti Al" onPress={() => { const r = meta.claimSeason(); if (r.ok) { act.sfx("claim"); act.toast(`${s.icon} ${s.name} rozeti: +${fmt(r.gold)} altın · +${r.gems} 💎`, 3000); } else act.warn(r.message); }} /> : undefined}>
      <Title name={s.name} note="Mevsim" />
      <Meta text={`Mevsim ürünleri daha sık istenir ve +%${Math.round(SEASON_CFG.share * 100)} kazandırır: ${names}.`} />
      <Bar value={s.progress / s.target} color={s.complete ? C.green : C.honey} text={`${fmt(s.progress)}/${fmt(s.target)} mevsim ürünü`} />
      <Meta tone="reward" text={s.won ? "Bu mevsimin rozeti senin. Yeni mevsimde yeni rozet!" : `Rozet ödülü: 💰 ${fmt(SEASON_CFG.gold)} · 💎 ${SEASON_CFG.gems}`} />
    </Card>
  );
}

/** Gem shop: lasting perks and handy one-off helps, paid with the gems the game gives. */
export function GemShopPanel() {
  const { world, act } = useWorld();
  const { meta, game } = world, u = useU();
  useRefresh();
  if (!meta) return null;
  const gems = game.player.gems ?? 0;
  const item = (d: any) => {
    const owned = d.kind === "perk" && meta.has(d.id), lack = gems < d.gems;
    return (
      <Card key={d.id} tone={owned ? "open" : undefined} left={<EmojiIcon emoji={d.icon} size={u * 7} />}
        right={owned ? <Btn small label="✓ Senin" disabled /> : <Btn variant={lack ? "lack" : "alt"} label="Al" sub={`💎 ${d.gems}`} onPress={() => { const r = meta.buy(d.id); if (r.ok) { act.sfx("claim"); act.buzz([30, 40, 30]); act.toast(`${d.icon} ${d.name}${d.kind === "perk" ? " artık senin!" : " kullanıldı!"}`, 2600); } else act.warn(r.message); }} />}>
        <Title name={d.name} note={d.kind === "perk" ? "Kalıcı" : "Tek kullanım"} />
        <Meta text={d.desc} />
      </Card>
    );
  };
  return (
    <Sheet title="💎 Elmas Dükkânı" hint={`${fmt(gems)} elmasın var · Elmaslar başarımlardan, keşiflerden, eleştirmenden, takvimden, hikâyeden ve mevsim rozetlerinden gelir`} onClose={() => act.openOverlay(null)}>
      <Text allowFontScaling={false} style={{ color: C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>Kalıcı ayrıcalıklar</Text>
      {GEM_SHOP.filter((d) => d.kind === "perk").map(item)}
      <Text allowFontScaling={false} style={{ color: C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body), marginTop: u }}>Yardımcılar</Text>
      {GEM_SHOP.filter((d) => d.kind === "use").map(item)}
      <AdOffersCard only={["gems"]} />
    </Sheet>
  );
}

const Stars = ({ n, u }: { n: number; u: number }) => (
  <Text allowFontScaling={false} style={{ color: C.honey, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body), letterSpacing: u * 0.2 }}>{"★".repeat(n)}<Text style={{ color: "rgba(201,154,97,.4)" }}>{"★".repeat(MASTERY.stars.length - n)}</Text></Text>
);

/** Recipe mastery and the staff: every star is a lasting extra on that product; the waiter and the baker grow with work. */
export function MasteryPanel() {
  const { world, act } = useWorld();
  const { meta, game } = world, u = useU();
  useRefresh();
  if (!meta) return null;
  const ids = (Object.keys(game.productsDef) as string[]).filter((id) => game.isUnlocked(id)).sort((a, b) => meta.stars(b) - meta.stars(a) || meta.made(b) - meta.made(a));
  const staff = (who: "waiter" | "chef", icon: string, name: string, perk: string) => {
    const lv = meta.staffLevel(who), next = meta.staffNext(who);
    return (
      <Card key={who} left={<EmojiIcon emoji={icon} size={u * 7} />}>
        <Title name={name} note={`Seviye ${lv}/${STAFF.xp.length + 1}`} />
        <Meta text={perk} />
        {next ? <Bar value={next.have / next.need} color={C.honey} text={`${fmt(next.have)}/${fmt(next.need)} tecrübe`} /> : <Meta tone="ok" text="En yüksek seviyede!" />}
      </Card>
    );
  };
  return (
    <Sheet title="⭐ Ustalık" hint="Bir ürünü ne kadar çok yaparsan o kadar ustalaşırsın: her yıldız o ürünün satışına kalıcı bonus katar" onClose={() => act.openOverlay(null)}>
      <Text allowFontScaling={false} style={{ color: C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>Personel</Text>
      {staff("waiter", "🐱", "Garson Kedi", `Her satışta tecrübe kazanır. Şu an %${Math.round((meta.waiterSpeed() - 1) * 100)} daha hızlı yürüyor.`)}
      {staff("chef", "👩‍🍳", "Fırıncı Kedi", `Makinelerde pişen her üründe tecrübe kazanır. %${(meta.chefExtraChance() * 100).toFixed(1).replace(".", ",")} ihtimalle bir tane fazla yapar.`)}
      <Text allowFontScaling={false} style={{ color: C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body), marginTop: u }}>Tarif ustalığı</Text>
      {ids.map((id) => {
        const d = game.productsDef[id], st = meta.stars(id), next = meta.nextStar(id);
        return (
          <Card key={id} left={<EmojiIcon emoji={d.icon} size={u * 6.4} />}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: u }}>
              <Text allowFontScaling={false} numberOfLines={1} style={{ flex: 1, color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{d.name}</Text>
              <Stars n={st} u={u} />
            </View>
            {next ? <Bar value={next.have / next.need} color={C.honey} text={`${fmt(next.have)}/${fmt(next.need)} yapıldı`} /> : <Meta tone="ok" text={`Usta! ${fmt(meta.made(id))} yapıldı`} />}
            <Meta tone="reward" text={st ? `Satış bonusu: +%${Math.round(st * MASTERY.share * 100)}` : `İlk yıldız: satışa +%${Math.round(MASTERY.share * 100)}`} />
          </Card>
        );
      })}
    </Sheet>
  );
}

/** Town projects (in the Kasaba panel): give products and gold over time; a finished project helps the café for good. */
export function ProjectsPanel() {
  const { world, act } = useWorld();
  const { meta } = world;
  useRefresh();
  if (!meta) return null;
  return (
    <Sheet title="🔨 Kasabayı Onar" hint={`${meta.projectsDone()}/${PROJECTS.length} köşe onarıldı · 💰 ${fmt(world.game.gold)}`} onClose={() => { meta.focus = null; act.openOverlay(null); }}>
      <ProjectsSection plain />
    </Sheet>
  );
}

export function ProjectsSection({ plain }: { plain?: boolean }) {
  const { world, act } = useWorld();
  const { meta, game } = world, u = useU();
  if (!meta) return null;
  const list = PROJECTS.slice().sort((a, b) => (b.id === meta.focus ? 1 : 0) - (a.id === meta.focus ? 1 : 0) || (meta.project(a.id).done ? 1 : 0) - (meta.project(b.id).done ? 1 : 0));
  return (
    <>
      {plain ? null : <Text allowFontScaling={false} style={{ color: C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body), marginTop: u }}>{`Kasabayı onar · ${meta.projectsDone()}/${PROJECTS.length}`}</Text>}
      <Meta tone="muted" text="Kasaba yıllardır bakımsız. Vitrindeki ürünlerden ve altından bağış yap (kasada 300 altın kalır): her bağışta o köşe biraz düzelir, bitince meydanda yepyeni görünür ve kafen kalıcı bonus kazanır." />
      {list.map((p) => {
        const s = meta.project(p.id) as any;
        return (
          <Card key={p.id} tone={s.done ? "open" : undefined} left={<EmojiIcon emoji={p.icon} size={u * 7} />}
            right={s.done ? <Btn small label="✓ Bitti" disabled /> : <Btn label="Bağış Yap" onPress={() => { const r = meta.donate(p.id); if (r.ok) { act.sfx(r.done ? "claim" : "tap"); if (!r.done) act.toast(`${p.icon} Bağış yapıldı, ${p.name} biraz daha düzeldi!`, 1800); } else act.warn(r.message, 3000); }} />}>
            <Title name={p.name} note={s.done ? "Tamamlandı" : `%${Math.round(s.frac * 100)}`} />
            <Meta text={p.desc} />
            {s.done ? null : s.parts.map((x: any) => {
              const label = x.k === "gold" ? "💰 Altın" : `${game.productsDef[x.k]?.icon ?? ""} ${game.productsDef[x.k]?.name ?? x.k}`;
              return <Bar key={x.k} value={x.have / x.need} color={x.have >= x.need ? C.green : C.honey} text={`${label} ${fmt(x.have)}/${fmt(x.need)}`} />;
            })}
            <Meta tone="reward" text={`Bonus: ${p.bonusText}`} />
          </Card>
        );
      })}
    </>
  );
}

/** Small claim buttons the "collect all" button also takes: the chapter, the calendar mark, the season badge. Returns { gold, gems, n }. */
export function collectMeta(meta: any) {
  let gold = 0, gems = 0, n = 0;
  if (!meta) return { gold, gems, n };
  if (meta.calendarReady()) { const r = meta.claimCalendar(); if (r.ok) { gold += r.gold; gems += r.gems; n++; } }
  const st = meta.story(); if (!st.done && st.complete) { const r = meta.claimChapter(); if (r.ok) { gold += r.gold; gems += r.gems; n++; } }
  if (meta.seasonState().complete && !meta.seasonState().won) { const r = meta.claimSeason(); if (r.ok) { gold += r.gold; gems += r.gems; n++; } }
  return { gold, gems, n };
}
export function metaClaimable(meta: any) {
  if (!meta) return 0;
  const st = meta.story(), se = meta.seasonState();
  return (meta.calendarReady() ? 1 : 0) + (!st.done && st.complete ? 1 : 0) + (se.complete && !se.won ? 1 : 0);
}

// ---------------------------------------------------------------------------------------------------------------- Market'i Kurtar
const portrait = () => ASSET_MODULES["assets/icons/portrait-nine.webp"];

/** Fındık Nine talking: her portrait and a speech bubble. */
function NineSays({ text }: { text: string }) {
  const u = useU();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: u * 1 }}>
      <View style={{ width: u * 17, height: u * 17, borderRadius: u * 8.5, backgroundColor: "#FFE9C2", borderWidth: u * 0.45, borderColor: C.honey, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <Image source={portrait()} style={{ width: u * 15, height: u * 15, resizeMode: "contain", marginTop: u * 1.6 }} />
      </View>
      <View style={{ flex: 1, padding: u * 1.4, borderRadius: u * 2.2, borderBottomLeftRadius: u * 0.4, backgroundColor: "#FFF9EE", borderWidth: u * 0.35, borderColor: "#E3C08E" }}>
        <Text allowFontScaling={false} style={{ color: C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{NINE}</Text>
        <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.regular, fontSize: fs(u, TYPE.body), lineHeight: fs(u, TYPE.body) * 1.35 }}>{text}</Text>
      </View>
    </View>
  );
}

/** The current step's button: what the player can do about it right now. */
function RescueAction() {
  const { world, act } = useWorld();
  const { rescue, game } = world;
  const st = rescue.state(), id = st.current?.def.id;
  if (id === "letter") return <Btn label="Elimden geleni yaparım" onPress={() => { rescue.readLetter(); act.sfx("claim"); }} />;
  if (id === "serve") return <Btn variant="alt" label="Kafeye dön ve servis et" onPress={() => { act.openOverlay(null); act.go("interior"); }} />;
  if (id === "bread") {
    const b = rescue.breadStatus();
    if (b === "bake") return <Btn variant="alt" label="Fırında bir ekmek pişir" sub={`Vitrinde ${game.products.bread} ekmek`} onPress={() => { act.openOverlay(null); act.go("interior"); act.toast("🍞 Fırına dokun ve bir ekmek pişir, sonra Nine'ye götür.", 2600); }} />;
    return <Btn label={b === "stuck" ? "Nine'den un iste" : "🍞 Ekmeği Nine'ye götür"} sub={b === "ready" ? `Vitrinde ${game.products.bread} ekmek` : undefined}
      onPress={() => { const r = rescue.giveBread(); if (r.ok) { act.sfx("claim"); act.buzz(40); act.toast("🍞 Fındık Nine: \"Ah, bu koku… Kırk yıl öncesine gittim. Sağ ol fırıncı.\"", 2800); } else act.toast(r.message, 3000); }} />;
  }
  if (id === "pay") {
    const n = world.town.need(world.town.unlocks.market);
    return <Btn variant={n.missingGold ? "lack" : "go"} label="🔨 Kemal Usta işe başlasın" sub={n.missingGold ? `💰 ${fmt(n.gold)} · ${fmt(n.missingGold)} eksik` : `💰 ${fmt(n.gold)}`}
      onPress={() => { const r = rescue.pay(); if (!r.ok) act.warn(n.missingGold ? `Tamir için ${fmt(n.missingGold)} altın daha lazım: kafende biraz daha servis et.` : r.message, 3000); }} />;
  }
  return null;
}

const giftText = () => `${Object.entries(RESCUE_GIFT.ingredients).map(([id, n]) => `${(INGREDIENTS as any)[id]?.icon ?? ""}${n}`).join("  ")}  💎${RESCUE_GIFT.gems}`;

/** The rescue story itself: Nine, the four steps, the button for the current one and Nine's thank-you basket. */
export function RescuePanel() {
  const { world, act } = useWorld();
  const { rescue } = world, u = useU();
  useRefresh();
  if (!rescue) return null;
  const st = rescue.state();
  const say = st.done ? "Raflarım yeniden dolu, kapımın çanı yeniden çalıyor. Bunu sana borçluyum. Un, süt, kahve; ne lazımsa buradayım. Kasaba uyanıyor fırıncı, hissediyor musun?" : st.current.def.say;
  return (
    <Sheet title="🛒 Market'i Kurtar" hint={st.done ? "Görev tamamlandı" : `Adım ${st.step + 1}/${st.steps.length}`} onClose={() => act.openOverlay(null)}>
      <NineSays text={say} />
      {st.done ? <Btn variant="alt" label="Market'e git" onPress={() => { act.openOverlay(null); act.go("market"); }} /> : <RescueAction />}
      <View style={{ gap: u * 0.8, marginTop: u * 0.6 }}>
        {st.steps.map((s: any, i: number) => (
          <View key={s.def.id} style={{ flexDirection: "row", alignItems: "center", gap: u * 1.2, padding: u * 1.1, borderRadius: u * 1.8, backgroundColor: s.current ? "#FFF1D2" : s.done ? C.greenPale : C.cream, borderWidth: u * (s.current ? 0.45 : 0.25), borderColor: s.current ? C.terracotta : s.done ? C.green : "rgba(201,154,97,.45)", opacity: !s.done && !s.current ? 0.65 : 1 }}>
            <View style={{ width: u * 6.4, height: u * 6.4, borderRadius: 99, alignItems: "center", justifyContent: "center", backgroundColor: s.done ? C.green : s.current ? C.honey : C.vanillaDark }}>
              <Text allowFontScaling={false} style={{ color: "#FFF", fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{s.done ? "✓" : i + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: u * 0.4 }}>
              <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{`${s.def.icon} ${s.def.task}`}</Text>
              {s.need && !s.done ? <Bar value={s.have / s.need} color={C.honey} text={`${s.have}/${s.need} müşteri`} /> : null}
            </View>
          </View>
        ))}
      </View>
      <Card tone={st.done ? "open" : undefined} left={<EmojiIcon emoji="🧺" size={u * 7} />}>
        <Title name={st.done ? "Nine'nin hediye sepeti alındı" : "Nine'nin hediye sepeti"} />
        <Meta tone="reward" text={giftText()} />
        <Meta tone="muted" text="Market açılınca malzemeler de buradan gelir: un, süt, kahve çekirdeği…" />
      </Card>
    </Sheet>
  );
}

/** A small card on top of Görevler while the Market is still shut. */
export function RescueCard() {
  const { world, act } = useWorld();
  const { rescue } = world, u = useU();
  if (!rescue || rescue.done) return null;
  const st = rescue.state(), s = st.current;
  return (
    <Card tone="ready" left={<Image source={portrait()} style={{ width: u * 8, height: u * 8, resizeMode: "contain" }} />}
      right={<Btn small label="Nine'ye git" onPress={() => act.openOverlay("rescue" as any)} />}>
      <Title name="🛒 Market'i Kurtar" note={`${st.step}/${st.steps.length}`} />
      <Meta text={`${s.def.icon} ${s.def.task}${s.need ? ` (${s.have}/${s.need})` : ""}`} />
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------------------------- the living town
/** How alive the town is: its stage, the stars past the last one, and how far to the next step. */
export function TownVitalityCard({ more }: { more?: boolean }) {
  const { world, act } = useWorld();
  const tl = world.townLife, u = useU();
  if (!tl) return null;
  const s = tl.state();
  return (
    <Card tone="open" left={<EmojiIcon emoji="🏡" size={u * 7} />} right={more ? <Btn small label="Gazete" onPress={() => act.openOverlay("gazette" as any)} /> : undefined}>
      <Title name={`${s.stage.name}${s.stars ? ` ${"★".repeat(Math.min(s.stars, 5))}${s.stars > 5 ? `×${s.stars}` : ""}` : ""}`} note="Kasabanın hâli" />
      <Meta text={s.stage.text} />
      <Bar value={s.frac} color={C.green} text={s.next ? `Sonraki: ${s.next.name} · ${fmt(s.toNext)} puan` : `Sonraki yıldız · ${fmt(s.toNext)} puan`} />
      <Meta tone="muted" text="Kasaba seninle büyür: servis ettiğin her müşteri, açtığın her dükkân, onardığın her köşe ve kurduğun her dostluk kasabayı canlandırır." />
    </Card>
  );
}

/** Kasaba Gazetesi: today's edition printed on an old newspaper sheet — the town's state as the front-page story, the day's pieces with
 *  their little engravings, and what the townsfolk are saying. Opens from the notice board on the square. */
const NEWS_ART: Record<string, string> = { market: "news-market", bookshop: "news-bookshop", fountain: "news-fountain", cafe: "news-cafe", season: "news-season", townsfolk: "news-townsfolk", town: "news-fountain" };
const SERIF = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, 'Times New Roman', serif" });
const INK = "#4A2E1A", INK_SOFT = "#7A5536", RULE = "rgba(110,70,40,0.45)";
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const icon = (id: string) => ASSET_MODULES[`assets/icons/${id}.webp`];

function Rule({ u, double }: { u: number; double?: boolean }) {
  return <View style={{ marginVertical: u * 1.1, gap: u * 0.35 }}><View style={{ height: 1.5, backgroundColor: RULE }} />{double ? <View style={{ height: 1, backgroundColor: RULE }} /> : null}</View>;
}

export function GazettePanel() {
  const { world, act } = useWorld();
  const tl = world.townLife, { album, game } = world, u = useU();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  useRefresh();
  if (!tl) return null;
  const paper = tl.news(), st = tl.state(), met = (album?.looks ?? []).filter((l: string) => album.entry?.(l));
  const day = new Date(game.clock());
  const dateText = `${DAYS[day.getDay()]}, ${day.getDate()} ${MONTHS[day.getMonth()]} ${day.getFullYear()}`;
  const top = insets.top + u * 2, bottom = navHeight(u) + u * 1.6, avail = height - top - bottom;
  const pw = Math.min(width - u * 2, avail / 1.5, u * 130), ph = pw * 1.5, k = pw / 100;   // k: one hundredth of the paper's width
  const close = () => act.openOverlay(null);
  const [lead, ...rest] = paper.items;
  const t = (size: number) => Math.max(11, size * k);
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
      <Pressable onPress={close} accessible={false} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(40,24,12,0.5)" }} />
      <View style={{ position: "absolute", top: top + (avail - ph) / 2, left: (width - pw) / 2, width: pw, height: ph }}>
        <Image source={icon("gazette-paper")} style={{ position: "absolute", width: pw, height: ph, resizeMode: "stretch" }} />
        {/* the masthead, on the paper's ribbon */}
        <View pointerEvents="none" style={{ position: "absolute", top: ph * 0.105, left: pw * 0.22, width: pw * 0.56, height: ph * 0.06, alignItems: "center", justifyContent: "center" }}>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: INK, fontFamily: SERIF, fontWeight: "700", fontSize: t(6.4), letterSpacing: k * 0.2 }}>Kasaba Gazetesi</Text>
        </View>
        <Text allowFontScaling={false} numberOfLines={1} style={{ position: "absolute", top: ph * 0.228, left: pw * 0.08, right: pw * 0.08, textAlign: "center", color: INK_SOFT, fontFamily: SERIF, fontStyle: "italic", fontSize: t(3) }}>{`${dateText} · Her sabah meydanda`}</Text>
        <ScrollView style={{ position: "absolute", top: ph * 0.262, bottom: ph * 0.115, left: pw * 0.075, right: pw * 0.075 }} contentContainerStyle={{ paddingBottom: u * 3 }} showsVerticalScrollIndicator={false}>
          {/* front page: the town's state */}
          <Text allowFontScaling={false} style={{ color: INK_SOFT, fontFamily: SERIF, fontSize: t(2.8), letterSpacing: k * 0.4, textAlign: "center" }}>MANŞET</Text>
          <Text allowFontScaling={false} style={{ color: INK, fontFamily: SERIF, fontWeight: "700", fontSize: t(7), textAlign: "center", lineHeight: t(8) }}>{`${lead.title}${st.stars ? ` ${"★".repeat(Math.min(st.stars, 5))}` : ""}`}</Text>
          <Text allowFontScaling={false} style={{ color: INK, fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.7), lineHeight: t(5), textAlign: "center", marginTop: u * 0.6 }}>{lead.text}</Text>
          <View style={{ marginTop: u * 1.2, height: k * 2.4, borderRadius: 99, borderWidth: 1.5, borderColor: INK_SOFT, overflow: "hidden" }}>
            <View style={{ width: `${Math.round(st.frac * 100)}%`, height: "100%", backgroundColor: "rgba(122,85,54,0.55)" }} />
          </View>
          <Text allowFontScaling={false} style={{ color: INK_SOFT, fontFamily: SERIF, fontSize: t(2.9), textAlign: "center", marginTop: u * 0.5 }}>{st.next ? `Kasabanın bir sonraki hâli: ${st.next.name} · ${fmt(st.toNext)} puan` : `Bir sonraki yıldıza ${fmt(st.toNext)} puan`}</Text>
          <Rule u={u} double />
          {/* the day's pieces, each with its engraving */}
          {rest.map((it: any, i: number) => (
            <View key={i}>
              <View style={{ flexDirection: i % 2 ? "row-reverse" : "row", gap: k * 3, alignItems: "flex-start" }}>
                <Image source={icon(NEWS_ART[it.kind] ?? "news-cafe")} style={{ width: k * 22, height: k * 22, resizeMode: "contain", marginTop: k * 0.6 }} />
                <View style={{ flex: 1 }}>
                  <Text allowFontScaling={false} style={{ color: INK, fontFamily: SERIF, fontWeight: "700", fontSize: t(4.4), lineHeight: t(5.4) }}>{it.title}</Text>
                  <Text allowFontScaling={false} style={{ color: INK, fontFamily: SERIF, fontSize: t(3.5), lineHeight: t(4.9), marginTop: k * 0.8 }}>{it.text}</Text>
                </View>
              </View>
              <Rule u={u} />
            </View>
          ))}
          {/* the townsfolk */}
          <Text allowFontScaling={false} style={{ color: INK, fontFamily: SERIF, fontWeight: "700", fontSize: t(4.6), textAlign: "center" }}>Kasabadan Sesler</Text>
          <Text allowFontScaling={false} style={{ color: INK_SOFT, fontFamily: SERIF, fontStyle: "italic", fontSize: t(2.9), textAlign: "center", marginBottom: k * 2 }}>{`${met.length}/${album?.looks.length ?? 0} sakinle tanıştın`}</Text>
          {met.length ? met.map((look: string, i: number) => { const v = tl.talk(look, i); return (
            <View key={look} style={{ flexDirection: "row", gap: k * 2.4, marginBottom: k * 3, alignItems: "flex-start" }}>
              <Image source={icon(`face-${look}`)} style={{ width: k * 13, height: k * 13, resizeMode: "contain" }} />
              <View style={{ flex: 1, paddingLeft: k * 2.4, borderLeftWidth: 2, borderLeftColor: RULE }}>
              <Text allowFontScaling={false} style={{ color: INK, fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.5), lineHeight: t(4.9) }}>{`“${v.text}”`}</Text>
              <Text allowFontScaling={false} style={{ color: INK_SOFT, fontFamily: SERIF, fontWeight: "700", fontSize: t(3), marginTop: k * 0.6 }}>{`— ${v.name}, ${v.role.toLocaleLowerCase("tr-TR")}`}</Text>
              </View>
            </View>
          ); }) : <Text allowFontScaling={false} style={{ color: INK_SOFT, fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.4), textAlign: "center" }}>Kafene gelen her müşteri bu kasabanın bir sakini. Tanıştıkça sözleri bu sayfaya yazılacak.</Text>}
        </ScrollView>
        <Pressable onPress={close} accessibilityLabel="Kapat" hitSlop={10} style={({ pressed }) => ({ position: "absolute", top: -k * 2, right: -k * 1, width: k * 10, height: k * 10, minWidth: 40, minHeight: 40, borderRadius: 99, backgroundColor: "#FFF4DE", borderWidth: 2.5, borderColor: "#8A5A36", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.92 : 1 }] })}>
          <Text allowFontScaling={false} style={{ color: "#B0452E", fontFamily: FONT.bold, fontSize: t(4.6) }}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------- Fındık Nine's walk-through
/** Nine's card at the bottom of the screen: she walks the player to what she talks about (the scene switches by itself and lights it up),
 *  a beat with something to do waits until it is done, and the step's button sits on her card. Skip ends the walk-through. */
let guideWalked = -1;
export function GuideCard() {
  const { world, act } = useWorld();
  const { rescue } = world, u = useU();
  useRefresh(1000, ["change", "tour"]);
  const beat = rescue?.beat() as any;
  const index = rescue?.tour ?? 0;
  const enter = React.useRef(new Animated.Value(0)).current;
  const talk = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {                                       // a gentle nod while she talks
    const loop = Animated.loop(Animated.sequence([Animated.timing(talk, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(talk, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true })]));
    loop.start(); return () => loop.stop();
  }, [talk]);
  const [escaped, setEscaped] = React.useState(false);
  const [folded, setFolded] = React.useState(-1);              // the beat whose card is folded into the strip
  React.useEffect(() => {                                       // folded: the café is played in full light; unfolded: she points again
    const b = rescue?.beat() as any; if (!b) return;
    const f = folded === index ? null : typeof b.focus === "function" ? b.focus(world.game) : b.focus ?? null;
    if (b.scene === "interior") world.scenes.interior.guideFocus = f;
  }, [folded, index]);   // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (!beat) { world.scenes.interior.guideFocus = null; world.scenes.town.guideFocus = null; return; }
    if (guideWalked !== index) { guideWalked = index; act.go(beat.scene); }   // walks there once per beat: the player may look around without being pulled back
    const focus = typeof beat.focus === "function" ? beat.focus(world.game) : beat.focus ?? null;   // e.g. the table the first guest sat at
    world.scenes.interior.guideFocus = beat.scene === "interior" ? focus : null;
    world.scenes.town.guideFocus = beat.scene === "town" ? focus : null;
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    setEscaped(false);
    if (!beat.waitFor) return;
    const timer = setTimeout(() => setEscaped(true), 25000);       // a tutorial may insist, never trap: Devam comes back after a while
    return () => clearTimeout(timer);
  }, [index]);   // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => { world.scenes.interior.guideFocus = null; world.scenes.town.guideFocus = null; }, [world]);
  if (!beat) return null;
  const waiting = !!beat.waitFor && !beat.waitFor(world.game);
  if (beat.mini && folded === index) {                          // a beat to play: a small strip at the top keeps the café free to tap
    const pr = beat.progress?.(world.game);
    return (
      <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: u * 1.6, right: u * 1.6, top: u * 12, opacity: enter, zIndex: 17 }}>
        <Pressable onPress={() => { act.sfx("tap"); setFolded(-1); }} accessibilityRole="button" accessibilityLabel="Fındık Nine'yi aç"
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: u * 1.2, paddingVertical: u * 0.8, paddingLeft: u * 0.8, paddingRight: u * 1.6, borderRadius: 99, backgroundColor: "#FFF8EA", borderWidth: u * 0.45, borderColor: "#B57B45", transform: [{ scale: pressed ? 0.98 : 1 }], shadowColor: "#3B2412", shadowOpacity: 0.3, shadowRadius: u, shadowOffset: { width: 0, height: u * 0.4 } })}>
          <Image source={ASSET_MODULES["assets/icons/nine-big.webp"]} style={{ width: u * 7, height: u * 8.5, resizeMode: "contain" }} />
          <View style={{ flex: 1, gap: u * 0.4 }}>
            <Text allowFontScaling={false} numberOfLines={1} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{beat.tip}</Text>
            {pr ? <Bar value={pr.have / pr.need} color={C.honey} text={`${pr.have}/${pr.need}`} /> : null}
          </View>
        </Pressable>
      </Animated.View>
    );
  }
  const prog = beat.progress?.(world.game);
  const doAction = () => {
    const r = (rescue as any)[beat.action.id]();
    if (r?.ok) { act.sfx("claim"); act.buzz(40); }
    else if (r?.message) act.toast(r.message, 3000);
  };
  const total = TOUR_DONE;
  const nineH = u * 40, nineW = nineH * (527 / 640), lean = u * 12;     // Nine stands at the left, a head taller than her speech card
  const bob = talk.interpolate({ inputRange: [0, 1], outputRange: [0, -u * 0.8] });
  const tilt = talk.interpolate({ inputRange: [0, 1], outputRange: ["-1.5deg", "1.5deg"] });
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: u * 0.6, right: u * 1.2, ...(beat.top ? { top: u * 22 } : { bottom: navHeight(u) + u * 0.6 }), opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [beat.top ? -24 : 24, 0] }) }], zIndex: 17 }}>
      <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "flex-end" }}>
        {/* Fındık Nine herself, big, breathing and nodding as she talks */}
        <Animated.View pointerEvents="none" style={{ width: nineW, height: nineH, marginRight: -lean, zIndex: 2, transform: [{ translateY: bob }, { rotate: tilt }] }}>
          <View style={{ position: "absolute", left: nineW * 0.12, right: nineW * 0.12, bottom: -u * 0.4, height: u * 2.4, borderRadius: 99, backgroundColor: "rgba(40,24,12,0.28)" }} />
          <Image source={ASSET_MODULES["assets/icons/nine-big.webp"]} style={{ width: nineW, height: nineH, resizeMode: "contain" }} />
        </Animated.View>
        {/* her speech card */}
        <View style={{ flex: 1, marginBottom: u * 1.5 }}>
          <View style={{ position: "absolute", top: -u * 3.4, left: lean + u * 1.5, zIndex: 3, flexDirection: "row", alignItems: "center", gap: u * 0.8, paddingVertical: u * 0.7, paddingHorizontal: u * 2, borderRadius: 99, backgroundColor: C.terracotta, borderWidth: u * 0.4, borderColor: "#FFF1D8", shadowColor: "#3B2412", shadowOpacity: 0.3, shadowRadius: u, shadowOffset: { width: 0, height: u * 0.4 } }}>
            <Text allowFontScaling={false} style={{ color: "#FFF8EA", fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>Fındık Nine</Text>
            <Text allowFontScaling={false} style={{ color: "#FFE0C2", fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>Market'in sahibi</Text>
          </View>
          <View style={{ borderRadius: u * 3.2, backgroundColor: "#FFF8EA", borderWidth: u * 0.55, borderColor: "#B57B45", paddingTop: u * 3, paddingBottom: u * 1.6, paddingRight: u * 1.8, paddingLeft: lean + u * 1.6, gap: u * 1, shadowColor: "#3B2412", shadowOpacity: 0.35, shadowRadius: u * 2, shadowOffset: { width: 0, height: u } }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: u }}>
              <Text allowFontScaling={false} style={{ flex: 1, color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>{beat.title}</Text>
              <View style={{ paddingHorizontal: u * 1.1, paddingVertical: u * 0.3, borderRadius: 99, backgroundColor: "#F3DFC0" }}>
                <Text allowFontScaling={false} style={{ color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{`${index + 1}/${total}`}</Text>
              </View>
            </View>
            <Text allowFontScaling={false} style={{ color: "#4A2E1A", fontFamily: FONT.regular, fontSize: fs(u, TYPE.body), lineHeight: fs(u, TYPE.body) * 1.38 }}>{beat.say}</Text>
            {beat.tip ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: u * 1, paddingVertical: u * 0.9, paddingHorizontal: u * 1.2, borderRadius: u * 1.6, backgroundColor: waiting ? "#FFEFC7" : C.greenPale, borderWidth: u * 0.3, borderColor: waiting ? C.honey : C.green }}>
                <Text allowFontScaling={false} style={{ fontSize: fs(u, TYPE.body) }}>{waiting ? "👉" : "✓"}</Text>
                <Text allowFontScaling={false} style={{ flex: 1, color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{`${beat.tip}${prog ? `  (${prog.have}/${prog.need})` : ""}`}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: u * 1.2 }}>
              <Pressable onPress={() => { act.sfx("tap"); rescue.skipTour(); }} accessibilityRole="button" accessibilityLabel="Rehberi geç" hitSlop={8} style={{ paddingVertical: u * 1, paddingHorizontal: u * 0.8 }}>
                <Text allowFontScaling={false} style={{ color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>Geç</Text>
              </Pressable>
              <View style={{ flex: 1 }}>
                {beat.action && waiting ? <Btn label={beat.action.label} onPress={doAction} />
                  : waiting && beat.mini ? <Btn label="Tamam, işe koyuluyorum" onPress={() => { act.sfx("tap"); setFolded(index); }} />
                  : waiting ? (escaped ? <Btn variant="alt" label="Devam" onPress={() => { act.sfx("tap"); rescue.next(true); }} /> : <Btn label="Seni bekliyorum…" disabled />)
                  : <Btn label={index === total - 1 ? "Teşekkürler Nine" : "Devam ›"} onPress={() => { act.sfx("tap"); rescue.next(); }} />}
              </View>
            </View>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------------------------------------------- rewarded ads
/** "Reklam izle, ödül kazan": only ever by the player's own tap; each offer says what it pays and how many are left today. */
export function AdOffersCard({ only }: { only?: string[] }) {
  const { world, act } = useWorld();
  const { ads } = world, u = useU();
  const [busy, setBusy] = React.useState<string | null>(null);
  useRefresh();
  if (!ads) return null;
  const list = (ads.list() as any[]).filter((o) => !only || only.includes(o.def.id));
  const watch = async (id: string) => {
    if (busy) return;
    setBusy(id); act.sfx("tap");
    const r = await watchRewarded();
    setBusy(null);
    if (r === "earned") {
      const g = ads.grant(id);
      if (g.ok) { act.sfx("claim"); act.buzz([30, 40, 30]); act.toast(g.gold ? `💰 +${fmt(g.gold)} altın, teşekkürler!` : g.gems ? `💎 +${g.gems} elmas, teşekkürler!` : g.rush ? "⚡ Makinelerdeki her şey hazır!" : "🎁 Bir sürpriz kutusu daha açabilirsin!", 2600); }
      else act.warn(g.message);
    } else if (r === "closed") act.toast("Reklam sonuna kadar izlenmedi, ödül verilmedi.", 2400);
    else act.toast("Şu an gösterilecek reklam yok. Biraz sonra tekrar dene.", 2600);
  };
  return (
    <Card left={<EmojiIcon emoji="🎬" size={u * 7} />}>
      <Title name="Reklam izle, ödül kazan" note="isteğe bağlı" />
      <Meta tone="muted" text="Kısa bir reklamı sonuna kadar izlersen ödülü hemen alırsın. Hiçbir reklam kendiliğinden açılmaz." />
      {list.map((o) => (
        <View key={o.def.id} style={{ flexDirection: "row", alignItems: "center", gap: u * 1.2, paddingVertical: u * 0.6, borderTopWidth: 1, borderTopColor: "rgba(170,130,90,0.14)" }}>
          <Text allowFontScaling={false} style={{ fontSize: fs(u, TYPE.heading) }}>{o.def.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} style={{ color: "#4B3020", fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{o.def.desc(world.game)}</Text>
            <Text allowFontScaling={false} style={{ color: "#B08A66", fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>{o.ok ? `bugün ${o.left} kez daha` : o.reason}</Text>
          </View>
          <Btn small variant={o.ok ? "alt" : "plain"} disabled={!o.ok || !!busy} label={busy === o.def.id ? "…" : "🎬 İzle"} onPress={() => watch(o.def.id)} />
        </View>
      ))}
    </Card>
  );
}
