// Café-life panels: the dish of the day and the special order (both shown in Görevler), guest letters and achievements (menu entries).
// The rules live in game/life.js and game/achievements.js; these only show state and forward taps.
import React from "react";
import { GAME_NAME } from "../config.js";
import { Image, Platform, Pressable, ScrollView, Share, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ASSET_MODULES } from "../generated/assetModules";
import { useRefresh, useWorld } from "../runtime/context";
import { Bar, Btn, Card, Meta, Sheet, Title } from "./kit";
import { EmojiIcon } from "./icons";
import { collectMeta, metaClaimable } from "./MetaPanels";
import { C, FONT, fmt, fs, navHeight, TYPE, useU } from "./theme";

const hm = (ms: number) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk`; };

/** Dish of the day: one tap on a product picks it for today. */
export function DishCard() {
  const { world, act } = useWorld();
  const { game, life } = world, u = useU();
  if (!life) return null;
  const dish = life.dish() as string | null;
  const ids = (Object.keys(game.productsDef) as string[]).filter((id) => game.isUnlocked(id));
  return (
    <Card tone={dish ? undefined : "ready"} left={<EmojiIcon emoji="📋" size={u * 7} />}>
      <Title name="Günün Menüsü" note={dish ? "bugün için seçildi" : "bugün seçilmedi"} />
      <Meta text={dish ? `${game.productsDef[dish].icon} ${game.productsDef[dish].name}: daha sık sipariş edilir, +%${Math.round(life.cfg.menu.share * 100)} kazandırır. Gün içinde değiştirebilirsin.` : "Bugün öne çıkarmak istediğin ürünü seç: daha sık sipariş edilir ve biraz daha çok kazandırır."} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 0.8 }}>
        {ids.map((id) => {
          const on = id === dish, d = game.productsDef[id];
          return (
            <Pressable key={id} onPress={() => { const r = life.setDish(id); if (r.ok) { act.sfx("tap"); act.toast(`📋 Günün menüsü: ${d.icon} ${d.name}`, 1800); } else act.warn(r.message); }}
              accessibilityRole="button" accessibilityLabel={`Günün menüsü: ${d.name}`} accessibilityState={{ selected: on }}
              style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: u * 0.6, paddingHorizontal: u * 1.4, borderRadius: 99, borderWidth: u * 0.35, borderColor: on ? C.green : C.honeyLight, backgroundColor: on ? C.greenPale : C.paper, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
              <EmojiIcon emoji={d.icon} size={u * 4.4} />
              <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{on ? "✓ " : ""}{d.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** The special order board: one optional bigger order, delivered from stock. */
export function SpecialOrderCard() {
  const { world, act } = useWorld();
  const { game, life } = world, u = useU();
  useRefresh(1000);
  if (!life) return null;
  const o = life.special() as any;
  if (!o) return <Card tone="locked" left={<EmojiIcon emoji="📦" size={u * 7} />}><Title name="Özel Sipariş" /><Meta tone="muted" text={`Seviye ${life.cfg.orders.minLevel}'de açılır: kasabadan büyük siparişler gelir.`} /></Card>;
  if (o.resting) return <Card tone="locked" left={<EmojiIcon emoji="📦" size={u * 7} />}><Title name="Özel Sipariş" /><Meta tone="muted" text={`Yeni sipariş yakında: ${hm(o.left)}`} /></Card>;
  return (
    <Card tone={o.ready ? "ready" : undefined} left={<EmojiIcon emoji="📦" size={u * 7} />}
      right={<Btn label={o.ready ? "Teslim Et" : "Hazırla"} sub={`💰 ${fmt(o.reward)}`} variant={o.ready ? "go" : "alt"} onPress={() => {
        if (!o.ready) { act.warn(`Eksik: ${o.items.filter((i: any) => i.have < i.need).map((i: any) => `${i.need - i.have} ${game.productsDef[i.id].name}`).join(", ")}. Vitrinde biriktir, sonra teslim et.`, 2800); return; }
        const r = life.deliverSpecial(); if (r.ok) act.toast(`📦 ${r.who}: sipariş teslim edildi · +${fmt(r.gold)} altın`, 2600); else act.warn(r.message);
      }} />}>
      <Title name={`Özel Sipariş · ${o.who}`} note={`${hm(o.left)} kaldı`} />
      {o.items.map((i: any) => <Bar key={i.id} value={i.have / i.need} color={i.have >= i.need ? C.green : C.honey} text={`${game.productsDef[i.id].icon} ${game.productsDef[i.id].name} ${i.have}/${i.need}`} />)}
      <Meta tone="muted" text="İsteğe bağlı: süre dolarsa ceza yok, biraz sonra yeni sipariş gelir. Ürünler vitrin stoğundan verilir." />
    </Card>
  );
}

/** Guest letters (menu entry "Mektuplar"). Opening a letter marks it read and pays its gift. */
export function LettersPanel() {
  const { world, act } = useWorld();
  const { life } = world, u = useU();
  const [openId, setOpenId] = React.useState<number | null>(null);
  useRefresh();
  const list = (life?.letters ?? []) as any[];
  const letter = list.find((l) => l.id === openId) ?? null;
  const open = (l: any) => {
    const gift = l.gift && !l.claimed;
    const r = life.open(l.id);
    act.sfx(gift ? "claim" : "tap");
    if (r.ok && r.gold) act.toast(`🎁 ${l.from} bir hediye bırakmış: +${fmt(r.gold)} altın`, 2400);
    setOpenId(l.id);
  };
  if (letter) return <LetterPaper letter={letter} onClose={() => setOpenId(null)} />;   // reading: only the paper
  return (
    <>
      <Sheet title="💌 Mektuplar" hint={list.length ? `${life.unread()} yeni mektup · kasabanın sana yazdıkları` : "Henüz mektup yok. Kasabalılar bazen kafene kısa bir not bırakır."} onClose={() => act.openOverlay(null)}>
        {list.map((l) => {
          const fresh = !l.read, gift = l.gift && !l.claimed;
          return (
            <Pressable key={l.id} onPress={() => open(l)} accessibilityRole="button" accessibilityLabel={`${l.from} mektubunu aç`}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: u * 1.6, padding: u * 1.2, borderRadius: u * 2, backgroundColor: fresh ? "#FFF6E2" : "rgba(255,250,240,0.7)", borderWidth: u * 0.3, borderColor: fresh ? C.honey : "rgba(201,154,97,.35)", transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <View>
                <Image source={ICON(fresh ? "envelope-closed" : "envelope-open")} style={{ width: u * 13, height: u * 11, resizeMode: "contain", opacity: fresh ? 1 : 0.85 }} />
                {fresh ? <View style={{ position: "absolute", right: -u * 0.4, top: -u * 0.4, width: u * 2.6, height: u * 2.6, borderRadius: 99, backgroundColor: C.terracotta, borderWidth: 2, borderColor: "#FFF" }} /> : null}
              </View>
              <View style={{ flex: 1, gap: u * 0.3 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: u * 0.8 }}>
                  <Text allowFontScaling={false} numberOfLines={1} style={{ flexShrink: 1, color: "#4A2E1A", fontFamily: SERIF, fontWeight: "700", fontSize: fs(u, TYPE.body) }}>{l.from}</Text>
                  {gift ? <Text allowFontScaling={false} style={{ color: C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{`🎁 hediye`}</Text> : null}
                  <Text allowFontScaling={false} style={{ marginLeft: "auto", color: C.honeyDark, fontFamily: SERIF, fontStyle: "italic", fontSize: fs(u, TYPE.tiny) }}>{when(world.game.clock(), l.t)}</Text>
                </View>
                <Text allowFontScaling={false} numberOfLines={2} style={{ color: "#6A4A30", fontFamily: SERIF, fontStyle: "italic", fontSize: fs(u, TYPE.small), lineHeight: fs(u, TYPE.small) * 1.35 }}>{l.text}</Text>
              </View>
            </Pressable>
          );
        })}
      </Sheet>
    </>
  );
}

const SERIF = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, 'Times New Roman', serif" });
const ICON = (id: string) => ASSET_MODULES[`assets/icons/${id}.webp`];
/** "bugün", "dün", "3 gün önce" for a letter's date. */
function when(now: number, t?: number) {
  if (!t) return "";
  const d = Math.floor((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  return d <= 0 ? "bugün" : d === 1 ? "dün" : d < 7 ? `${d} gün önce` : d < 30 ? `${Math.floor(d / 7)} hafta önce` : "uzun zaman önce";
}

/** One letter, read on its paper: the writing sits on the ruled lines, the sender signs above the seal. */
function LetterPaper({ letter, onClose }: { letter: any; onClose: () => void }) {
  const u = useU();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top = insets.top + u * 2, bottom = navHeight(u) + u * 1.6, avail = height - top - bottom;
  const pw = Math.min(width - u * 2, avail / (860 / 726), u * 130), ph = pw * (860 / 726), k = pw / 100;
  const line = ph * 0.0547, size = Math.max(12, Math.min(line * 0.62, k * 4.4));
  const body = String(letter.text).replace(/^[♥\s]+/, "");
  const hearts = (String(letter.text).match(/^♥+/) ?? [""])[0];
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
      <Pressable onPress={onClose} accessible={false} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(40,24,12,0.5)" }} />
      <View style={{ position: "absolute", top: top + (avail - ph) / 2, left: (width - pw) / 2, width: pw, height: ph }}>
        <Image source={ICON("letter-paper")} style={{ position: "absolute", width: pw, height: ph, resizeMode: "stretch" }} />
        <ScrollView style={{ position: "absolute", top: ph * (0.299 - 0.0547 * 0.82), bottom: ph * 0.2, left: pw * 0.12, right: pw * 0.1 }} showsVerticalScrollIndicator={false}>
          {hearts ? <Text allowFontScaling={false} style={{ color: "#B0452E", fontSize: size, lineHeight: line }}>{hearts}</Text> : null}
          <Text allowFontScaling={false} style={{ color: "#3E2A1A", fontFamily: SERIF, fontStyle: "italic", fontSize: size * 0.95, lineHeight: line }}>{"Sevgili fırıncı,"}</Text>
          <Text allowFontScaling={false} style={{ color: "#3E2A1A", fontFamily: SERIF, fontStyle: "italic", fontSize: size, lineHeight: line, textIndent: 0 } as any}>{`      ${body}`}</Text>
          <Text allowFontScaling={false} style={{ color: "#5A3A22", fontFamily: SERIF, fontStyle: "italic", fontWeight: "700", fontSize: size, lineHeight: line, textAlign: "right", marginTop: line * 0.5 }}>{`— ${letter.from}`}</Text>
        </ScrollView>
        {letter.gift ? <View style={{ position: "absolute", left: pw * 0.1, bottom: ph * 0.085, paddingHorizontal: k * 3, paddingVertical: k * 1.4, borderRadius: 99, backgroundColor: "rgba(255,244,214,0.95)", borderWidth: 1.5, borderColor: C.honey }}>
          <Text allowFontScaling={false} style={{ color: "#5A3A22", fontFamily: FONT.bold, fontSize: Math.max(11, k * 3.4) }}>{`🎁 Zarfın içinden ${fmt(letter.gift)} altın çıktı`}</Text>
        </View> : null}
        <Pressable onPress={onClose} accessibilityLabel="Mektubu kapat" hitSlop={10} style={({ pressed }) => ({ position: "absolute", top: -k * 2, right: -k * 1, width: k * 10, height: k * 10, minWidth: 40, minHeight: 40, borderRadius: 99, backgroundColor: "#FFF4DE", borderWidth: 2.5, borderColor: "#8A5A36", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.92 : 1 }] })}>
          <Text allowFontScaling={false} style={{ color: "#B0452E", fontFamily: FONT.bold, fontSize: Math.max(14, k * 4.6) }}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Achievements (menu entry "Başarımlar"): finished ones first, then the closest. */
export function AchievementsPanel() {
  const { world, act } = useWorld();
  const { achievements } = world, u = useU();
  useRefresh();
  const all = (achievements?.list() ?? []) as any[];
  const rank = (a: any) => (a.complete && !a.claimed ? 0 : a.claimed ? 2 : 1);
  const list = all.slice().sort((a, b) => rank(a) - rank(b) || b.progress / b.def.target - a.progress / a.def.target);
  return (
    <Sheet title="Başarımlar" hint={`${all.filter((a) => a.claimed).length}/${all.length} başarım tamamlandı`} onClose={() => act.openOverlay(null)}>
      {list.map((a) => (
        <Card key={a.def.id} tone={a.claimed ? "locked" : a.complete ? "ready" : undefined} left={<EmojiIcon emoji={a.def.icon} size={u * 7} />}
          right={a.claimed ? <Btn small label="✓ Alındı" disabled /> : a.complete ? <Btn small label="Ödülü Al" onPress={() => { const r = achievements.claim(a.def.id); if (r.ok) act.toast(`🏅 ${a.def.name}: +${fmt(r.gold)} altın${r.gems ? ` · +${r.gems} 💎` : ""}`, 2400); else act.warn(r.message); }} /> : undefined}>
          <Title name={a.def.name} />
          <Meta text={`${fmt(a.def.target)} ${a.def.text}`} />
          <Bar value={a.progress / a.def.target} color={a.complete ? C.green : C.honey} text={`${fmt(a.progress)}/${fmt(a.def.target)}`} />
          <Meta tone="reward" text={`Ödül: 💰 ${fmt(a.def.gold)}${a.def.gems ? ` · 💎 ${a.def.gems}` : ""}`} />
        </Card>
      ))}
    </Sheet>
  );
}

/** Weekly theme (a named week around the star product, with one shared goal). */
export function ThemeCard() {
  const { world, act } = useWorld();
  const { game, life } = world, u = useU();
  const t = life?.weekTheme() as any;
  if (!t) return null;
  const d = game.productsDef[t.product];
  return (
    <Card tone={t.claimed ? "locked" : t.complete ? "ready" : undefined} left={<EmojiIcon emoji={d.icon} size={u * 7} />}
      right={t.claimed ? <Btn label="✓ Alındı" disabled /> : t.complete ? <Btn label="Ödülü Al" onPress={() => { const r = life.claimTheme(); if (r.ok) act.toast(`🎉 ${t.name}: +${fmt(r.gold)} altın`, 2400); else act.warn(r.message); }} /> : undefined}>
      <Title name={`🎉 ${t.name}`} note="Pazartesi yenilenir" />
      <Meta text={`Bu hafta ${fmt(t.target)} ${d.name} sat: kasaba seninle kutluyor.`} />
      <Bar value={t.progress / t.target} color={t.complete ? C.green : C.honey} text={`${fmt(t.progress)}/${fmt(t.target)}`} />
      <Meta tone="reward" text={`Ödül: 💰 ${fmt(t.gold)}`} />
    </Card>
  );
}

/** Weekend market: on Saturdays and Sundays products sell at the guest price (a daily limit). */
export function WeekendCard() {
  const { world, act } = useWorld();
  const { game, life } = world, u = useU();
  if (!life) return null;
  const open = life.weekendOpen() as boolean, left = life.weekendLeft() as number;
  const ids = (Object.keys(game.productsDef) as string[]).filter((id) => game.isUnlocked(id) && game.products[id] > 0);
  if (!open) return <Card tone="locked" left={<EmojiIcon emoji="🧺" size={u * 7} />}><Title name="Hafta Sonu Pazarı" /><Meta tone="muted" text="Cumartesi ve pazar Kasaba'da tezgâh kurulur: vitrindeki ürünler müşteri fiyatına satılır." /></Card>;
  return (
    <Card tone="ready" left={<EmojiIcon emoji="🧺" size={u * 7} />}>
      <Title name="Hafta Sonu Pazarı" note={`bugün ${left} satış hakkı`} />
      <Meta text="Vitrindeki ürünler müşteri fiyatına satılır (vitrinden satıştan daha kârlı)." />
      {ids.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 0.8 }}>
        {ids.map((id) => {
          const d = game.productsDef[id];
          return <Btn key={id} small variant={left > 0 ? "go" : "busy"} label={`${d.icon} ${d.name} ×${game.products[id]}`} sub={`💰 ${fmt(game.unitEconomics(id).customer)}`} onPress={() => { const r = life.sellWeekend(id, 1); if (r.ok) act.toast(`🧺 ${d.name} satıldı · +${fmt(r.gold)} altın`, 1400); else act.warn(r.message); }} />;
        })}
      </View> : <Meta tone="muted" text="Vitrin boş: önce biraz ürün hazırla." />}
    </Card>
  );
}

/** One button that collects every finished quest, daily / weekly goal, theme and achievement. */
export function CollectAll() {
  const { world, act } = useWorld();
  const { quests, goals, life, achievements, meta } = world;
  const n = metaClaimable(meta) + quests.claimable().length + goals.claimable().length + (life?.weekTheme()?.complete && !life.weekTheme().claimed ? 1 : 0) + (achievements?.claimable().length ?? 0);
  if (n < 2) return null;
  return <Btn label={`🎁 Hazır ödüllerin hepsini al (${n})`} onPress={() => {
    const m = collectMeta(meta);
    let gold = m.gold, gems = m.gems;
    for (const q of quests.claimable()) { const r = quests.claim(q.def.id); if (r.ok) gold += r.reward?.gold ?? 0; }
    for (const g of goals.claimable()) { const r = g.id.startsWith("w") ? goals.claimWeekly() : goals.claim(g.id); if (r.ok) gold += r.gold ?? 0; }
    const t = life?.weekTheme(); if (t?.complete && !t.claimed) { const r = life.claimTheme(); if (r.ok) gold += r.gold; }
    for (const a of achievements?.claimable() ?? []) { const r = achievements.claim(a.def.id); if (r.ok) { gold += r.gold; gems += r.gems; } }
    act.toast(`🎁 Hepsi alındı: +${fmt(gold)} altın${gems ? ` · +${gems} 💎` : ""}`, 2600);
  }} />;
}

/** A new branch: requirements, what stays, the permanent bonus, and a confirmation. */
export function BranchCard() {
  const { world, act } = useWorld();
  const { branch, saves } = world, u = useU();
  const [ask, setAsk] = React.useState(false);
  if (!branch) return null;
  const miss = branch.missing() as string[], share = Math.round(branch.cfg.share * 100);
  return (
    <Card tone={miss.length ? "locked" : "ready"} left={<EmojiIcon emoji="🏡" size={u * 7} />}
      right={miss.length ? undefined : ask
        ? <View style={{ gap: u * 0.6 }}><Btn small variant="lack" label="Evet, şubeyi aç" onPress={() => { setAsk(false); const r = saves.openBranch({ confirmed: true }); if (r.ok) { world.scenes.interior.snap(); act.openOverlay(null); act.toast(`🏡 ${r.count}. şube açıldı! Her satış artık kalıcı +%${r.count * share}`, 4200); } else act.warn(r.message, 3600); }} /><Btn small variant="alt" label="Vazgeç" onPress={() => setAsk(false)} /></View>
        : <Btn label="Yeni Şube Aç" onPress={() => setAsk(true)} />}>
      <Title name="Yeni Şube" note={branch.count ? `${branch.count} şube · satışlar +%${branch.count * share}` : undefined} />
      <Meta text={ask ? "Emin misin? Altın, stok, makineler, geliştirmeler, tarifler, kasaba, araştırma ve seviye baştan başlar. Eski kayıt yedeklenir." : `Kafeni büyüttün! Yeni bir şubede baştan başla: her şube bütün satışlara kalıcı +%${share} katar (en çok ${branch.cfg.max} şube).`} />
      <Meta tone="muted" text="Korunanlar: dekorasyon (seviyeleriyle), müşteri dostlukları ve hikâyeleri, mektuplar, anı defteri, başarımlar, elmaslar ve elmas ayrıcalıkları, kafenin hikâyesi, kasaba projeleri, personel tecrübesi, tarif ustalığı, takvim, rozetler ve kafenin adı." />
      {miss.length ? <Meta tone="bad" text={`Gerekli: ${miss.join(" · ")}`} /> : null}
    </Card>
  );
}

/** Memory book (menu entry "Anı Defteri"): the café's story, newest first. */
export function MemoriesPanel() {
  const { world, act } = useWorld();
  const { life } = world, u = useU();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  useRefresh();
  const list = (life?.memories ?? []) as any[];
  const top = insets.top + u * 2, bottom = navHeight(u) + u * 1.6, avail = height - top - bottom;
  const R = 1511 / 1024, pw = Math.min(width - u * 2, avail / R, u * 130), ph = pw * R, k = pw / 100;
  const t = (n: number) => Math.max(11, n * k);
  const day = (ms: number) => { const d = new Date(ms); return `${d.getDate()} ${MONTHS_TR[d.getMonth()]} ${d.getFullYear()}`; };
  const groups: { day: string; items: any[] }[] = [];
  for (const m of list) { const d = m.t ? day(m.t) : "Bir zamanlar"; const g = groups[groups.length - 1]; if (g && g.day === d) g.items.push(m); else groups.push({ day: d, items: [m] }); }
  const close = () => act.openOverlay(null);
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
      <Pressable onPress={close} accessible={false} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(40,24,12,0.5)" }} />
      <View style={{ position: "absolute", top: top + (avail - ph) / 2, left: (width - pw) / 2, width: pw, height: ph }}>
        <Image source={ICON("memory-book")} style={{ position: "absolute", width: pw, height: ph, resizeMode: "stretch" }} />
        <Text allowFontScaling={false} style={{ position: "absolute", top: ph * 0.105, left: pw * 0.2, right: pw * 0.2, textAlign: "center", color: "#5A3A22", fontFamily: SERIF, fontStyle: "italic", fontWeight: "700", fontSize: t(6) }}>Anı Defteri</Text>
        <ScrollView style={{ position: "absolute", top: ph * 0.16, bottom: ph * 0.21, left: pw * 0.22, right: pw * 0.19 }} contentContainerStyle={{ paddingBottom: k * 4 }} showsVerticalScrollIndicator={false}>
          {groups.length ? groups.map((g) => (
            <View key={g.day} style={{ marginBottom: k * 2.4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: k * 2, marginBottom: k * 1.2 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: "rgba(122,85,54,0.4)" }} />
                <Text allowFontScaling={false} style={{ color: "#8A5A36", fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.2) }}>{g.day}</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: "rgba(122,85,54,0.4)" }} />
              </View>
              {g.items.map((m, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: k * 2.2, marginBottom: k * 1.8 }}>
                  <EmojiIcon emoji={m.icon} size={k * 6.4} />
                  <Text allowFontScaling={false} style={{ flex: 1, color: "#3E2A1A", fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.9), lineHeight: t(5.4) }}>{m.text}</Text>
                </View>
              ))}
            </View>
          )) : <Text allowFontScaling={false} style={{ color: "#6A4A30", fontFamily: SERIF, fontStyle: "italic", fontSize: t(4), lineHeight: t(5.6), textAlign: "center", marginTop: k * 20 }}>Sayfalar henüz boş. İlk satışın, bu defterin ilk satırı olacak.</Text>}
        </ScrollView>
        <Pressable onPress={close} accessibilityLabel="Kapat" hitSlop={10} style={({ pressed }) => ({ position: "absolute", top: -k * 1, right: -k * 1, width: k * 10, height: k * 10, minWidth: 40, minHeight: 40, borderRadius: 99, backgroundColor: "#FFF4DE", borderWidth: 2.5, borderColor: "#8A5A36", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.92 : 1 }] })}>
          <Text allowFontScaling={false} style={{ color: "#B0452E", fontFamily: FONT.bold, fontSize: Math.max(14, k * 4.6) }}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}
const MONTHS_TR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

/** A guest's story inside the album card: the current step and its button. */
export function StoryLine({ look }: { look: string }) {
  const { world, act } = useWorld();
  const { life } = world, u = useU();
  if (!life || !world.album.entry(look)) return null;
  const s = life.story(look) as any;
  if (s.finished) return <Meta tone="reward" text={`📗 ${s.title}: hikâye tamamlandı`} />;
  const step = s.steps[s.next];
  return (
    <View style={{ gap: u * 0.5 }}>
      <Meta tone={step.done ? "reward" : undefined} text={`📗 ${s.title} · ${s.next + 1}/3: ${step.text} (${step.have}/${step.need})`} />
      {step.done ? <Btn small label="Bölümü tamamla" sub={`💰 ${fmt(step.gold)}`} onPress={() => { const r = life.claimStory(look); if (r.ok) act.toast(r.finished ? `📗 ${s.title} tamamlandı · +${fmt(r.gold)} altın · bir mektup geldi` : `📗 ${s.title}: yeni bölüm · +${fmt(r.gold)} altın`, 2600); else act.warn(r.message); }} /> : null}
    </View>
  );
}

const HELP: [string, string, string][] = [
  ["🥐", "Üretim", "Fırına, kahve makinesine ya da tezgâha dokun ve ürün seç. Makine meşgulken 3 ürünü sıraya ekleyebilirsin; sırası gelen kendiliğinden başlar, sen oyunda olmasan da."],
  ["☕", "Servis", "Müşteri oturunca sipariş balonu çıkar. Ürün vitrinde varsa garson götürür; acelen varsa müşteriye dokunup kendin servis et. Bazı müşteriler iki ürünlü set menü ister."],
  ["👨‍🍳", "Usta Şef", "Seviye 7'den sonra Mağaza › Genişletme'den bir usta şef işe al: bekleyen siparişleri makinede kendisi pişirir. Sonraki kademelerde vitrini hazır tutar ve eksik malzemeyi Market'ten alır. Makine panelinden molaya gönderebilirsin."],
  ["🧪", "Gizli tarifler", "Mutfak tezgâhındaki 🧪 Deneme fişinde istediğin malzemeleri karıştır. Doğru karışımı bulursan gizli bir tarif açılır; ipuçları Tarif Defteri'nde."],
  ["🐈", "Pamuk", "Kafenin kedisi Pamuk kapının yanında yaşar. Acıkınca süt ister: dokunup besle. Tok ve mutluyken satışlar biraz daha kazandırır."],
  ["✎", "Müşteri istekleri", "Bazı müşteriler not ekler (\"az şekerli\"). Siparişi mutfak tezgâhında hazırlarken doğru dokunuşu seçersen ekstra kazanırsın."],
  ["🛵", "Paket servis ve sürpriz kutusu", "Görevler'de kasabadan gelen paket siparişlerini kuryeyle gönder. Her gün bir sürpriz kutusu açabilirsin."],
  ["🥣", "Mutfak tezgâhı", "Üretim tezgâhına dokun: bekleyen siparişlerden birini seç, malzemeleri kaseye koy, hazırla ve servis et. İstersen hepsini garsona ve makinelere bırakabilirsin."],
  ["📋", "Günün menüsü", "Görevler'den her gün bir ürün seç: o gün daha sık sipariş edilir ve biraz daha çok kazandırır."],
  ["💛", "Dostluk ve hikâyeler", "Aynı müşteriye servis ettikçe dostluk kalpleri dolar: her kalp ödül ve daha çok bahşiş getirir. Albümde her müşterinin 3 bölümlük hikâyesi var."],
  ["💌", "Mektuplar", "Müşteriler arada bir not bırakır, bazılarında küçük bir hediye olur. Menü › Mektuplar."],
  ["🎩", "Gizemli eleştirmen", "Arada bir sıradan görünen bir misafir aslında eleştirmendir. İyi ve hızlı servis edersen büyük ödül verir."],
  ["📦", "Özel sipariş ve pazar", "Görevler'deki özel siparişleri vitrinden teslim et. Hafta sonları pazar tezgâhında ürünler müşteri fiyatına satılır."],
  ["🛍", "Mağaza", "Ekipman, dekorasyon, tarif ve genişleme al. Dekorasyonu 5 seviyeye kadar yükselt; kafe daha çekici olur, daha çok müşteri gelir."],
  ["🗺", "Keşif ve Kasaba", "Keşfe kedi gönder, dönünce ödülünü al. Kasaba'da binaları aç; meydandaki kedileri sevmeyi unutma."],
  ["🏡", "Yeni şube", "Son aşamaya ve en üst seviyeye ulaşınca yeni bir şube açıp baştan başlayabilirsin; her şube satışlara kalıcı bonus katar."],
  ["📖", "Kafenin Hikâyesi", "Görevler › Bugün'ün en üstünde kafenin hikâyesi var: 12 bölüm, her bölümde 3 hedef. Bölüm bitince altın, elmas ve kasaba gazetesinden bir haber gelir."],
  ["📅", "Giriş Takvimi", "Oynadığın her gün takvime bir işaret koy. 7., 14., 21. ve 30. günlerde elmaslı büyük ödüller var; gün kaçırırsan ilerlemen kaybolmaz."],
  ["💎", "Elmas Dükkânı", "Menü › Elmas Dükkânı: elmaslarınla kalıcı ayrıcalıklar (uzun sıra, sabırlı müşteri, ünlü menü, büyük kasa) ya da yardımcılar (ekstra sürpriz kutusu, eleştirmen daveti, hızlı fırın) al."],
  ["⭐", "Ustalık ve Personel", "Bir ürünü ne kadar çok yaparsan o kadar ustalaşırsın: her yıldız o ürünün satışına kalıcı +%3 katar. Garson kedi satışla hızlanır, fırıncı kedi tecrübeyle bazen bir tane fazla yapar."],
  ["🛒", "Market ve Kitapçı", "Kasaba yıllardır bakımsız, Market ile Kitapçı kapalı. Market Fındık Nine'nin: ilk satışından sonra sana mektup yazar. Mektubunu oku, 5 müşteriye servis et, Nine'ye sıcak bir ekmek götür ve tamir parasını öde: tahtalar sökülür, Market açılır, Nine de hediye sepeti yollar. Seviye 3'ten sonra Kitapçı'yı da açıp kalıcı araştırmalar yapabilirsin."],
  ["🔨", "Kasabayı Onar", "Kasaba meydanı bakımsız: kuru çeşme, solmuş bahçe, kırık lambalar, çatlak taşlar. Meydandaki harap köşeye dokun, vitrindeki ürünlerden ve altından bağış yap. Her bağışta köşe biraz düzelir; bitince yepyeni görünür ve kafen kalıcı bonus kazanır. En sonunda şenlik!"],
  ["🍂", "Mevsimler", "Her mevsimin kendi ürünleri var: daha sık istenir ve %10 daha çok kazandırır. Yeterince satarsan mevsim rozetini kazanırsın. Seviye sınırı 50: 30'dan sonra her 5 seviyede elmas gelir."],
];

/** "Nasıl Oynanır": every system in one short paragraph. */
export function HelpPanel() {
  const { act } = useWorld();
  const u = useU();
  return (
    <Sheet title="Nasıl Oynanır" hint="Acele yok: kafeni kendi hızında büyüt." onClose={() => act.openOverlay(null)}>
      {HELP.map(([icon, name, text]) => (
        <Card key={name} left={<EmojiIcon emoji={icon} size={u * 6} />}>
          <Title name={name} />
          <Meta text={text} />
        </Card>
      ))}
    </Sheet>
  );
}

/** Lines of the end-of-day summary card ("Dün ..."). */
export function summaryLines(world: any, s: any): string[] {
  const { game } = world, best = s.best ? game.productsDef[s.best] : null;
  return [
    `${fmt(s.sold)} ürün sattın, ${fmt(s.made)} ürün hazırladın.`,
    `Kazanç: 💰 ${fmt(s.earned)} altın`,
    ...(best ? [`En sevilen: ${best.icon} ${best.name}`] : []),
    ...(s.hearts > 0 ? [`${s.hearts} yeni dostluk kalbi 💛`] : []),
    ...(s.critics > 0 ? ["Gizemli eleştirmeni ağırladın 🎩"] : []),
    "Bugün de güzel bir gün olsun!",
  ];
}

/** Popularity: the café's title, points to the next one and how much more often guests come. */
export function PopularityCard() {
  const { world } = useWorld();
  const { life, cafe } = world, u = useU();
  if (!life?.cfg.popularity) return null;
  const t = life.popTitle() as any, r = cafe.rating() as any;
  const frac = t.next == null ? 1 : (t.points - t.from) / (t.next - t.from);
  return (
    <Card tone={t.next == null ? "open" : undefined} left={<EmojiIcon emoji="🌟" size={u * 7} />}>
      <Title name={`Popülerlik · ${t.name}`} note={`★ ${r.stars.toFixed(1).replace(".", ",")} memnuniyet`} />
      <Bar value={frac} color={C.honey} text={t.next == null ? `${Math.round(t.points)} · en üst unvan` : `${Math.round(t.points)}/${t.next} · sonraki: ${life.cfg.popularity.names[t.i + 1]}`} />
      <Meta tone={t.arrival ? "reward" : "muted"} text={t.arrival ? `Müşteriler %${Math.round(t.arrival * 100)} daha sık geliyor.` : "Mutlu müşteri puanı artırır, bekleyip giden biraz düşürür."} />
    </Card>
  );
}

/** Delivery: a building in town orders a little; a courier cat takes it and brings the payment back. */
export function DeliveryCard() {
  const { world, act } = useWorld();
  const { game, life } = world, u = useU();
  useRefresh(1000);
  if (!life?.cfg.delivery) return null;
  const s = life.deliveryState() as any;
  const what = s.req ? Object.entries(s.req.items).map(([id, n]: any) => `${n} ${game.productsDef[id].name}`).join(", ") : "";
  if (s.state === "locked") return <Card tone="locked" left={<EmojiIcon emoji="🛵" size={u * 7} />}><Title name="Paket Servis" /><Meta tone="muted" text={`Seviye ${life.cfg.delivery.minLevel}'te açılır: kasabadan paket siparişleri gelir.`} /></Card>;
  if (s.state === "resting") return <Card tone="locked" left={<EmojiIcon emoji="🛵" size={u * 7} />}><Title name="Paket Servis" /><Meta tone="muted" text={`Kurye dinleniyor, yeni sipariş yakında: ${hm(s.left)}`} /></Card>;
  const ready = s.state === "request" && Object.entries(s.req.items).every(([id, n]: any) => (game.products[id] ?? 0) >= n);
  return (
    <Card tone={s.state === "back" || ready ? "ready" : undefined} left={<EmojiIcon emoji="🛵" size={u * 7} />}
      right={s.state === "out" ? <Btn label="Yolda" sub={hm(s.left)} disabled />
        : s.state === "back" ? <Btn label="Ödemeyi Al" sub={`💰 ${fmt(s.req.reward)}`} onPress={() => { const r = life.collectDelivery(); if (r.ok) act.toast(`🛵 ${r.from}: +${fmt(r.gold)} altın`, 2200); else act.warn(r.message); }} />
        : <Btn label="Kuryeyle Gönder" sub={`💰 ${fmt(s.req.reward)}`} variant={ready ? "go" : "alt"} onPress={() => { const r = life.sendDelivery(); if (r.ok) act.toast("🛵 Kurye yola çıktı", 1600); else act.warn(r.message, 2400); }} />}>
      <Title name={`Paket Servis · ${s.req.from}`} note={s.state === "out" ? "kurye yolda" : s.state === "back" ? "kurye döndü" : undefined} />
      <Meta text={s.state === "request" ? `${s.req.from} ${what} istiyor. Vitrinden gönderilir.` : `${what} → ${s.req.from}`} />
    </Card>
  );
}

/** The daily surprise box. */
export function LuckCard() {
  const { world, act } = useWorld();
  const { game, life } = world, u = useU();
  if (!life?.cfg.luck) return null;
  const ready = life.luckReady();
  return (
    <Card tone={ready ? "ready" : "locked"} left={<EmojiIcon emoji="🎁" size={u * 7} />}
      right={ready ? <Btn label="Aç" onPress={() => { const r = life.openLuck(); if (!r.ok) { act.warn(r.message); return; }
        act.sfx("claim"); act.toast(r.gems ? `🎁 Şanslı gün! +${r.gems} 💎` : r.ingredient ? `🎁 ${game.ingredientsDef[r.ingredient].icon} ${game.ingredientsDef[r.ingredient].name} ×${r.n}` : `🎁 +${fmt(r.gold)} altın`, 2400); }} /> : <Btn label="Yarın" disabled />}>
      <Title name="Sürpriz Kutusu" note={ready ? "bugün açılmadı" : "bugün açıldı"} />
      <Meta tone="muted" text="Her gün bir kez: biraz altın, malzeme ya da nadiren elmas." />
    </Card>
  );
}

/** "Kafeni paylaş": a little postcard text through the phone's share sheet. */
export function ShareCard() {
  const { world, act } = useWorld();
  const { game, life, shop, cafe, album } = world, u = useU();
  const share = async () => {
    const name = game.profile?.name || shop.stage().name, t = life?.popTitle(), r = cafe.rating();
    const message = [`☕🥐 ${name}`, `${t ? `${t.name} · ` : ""}★ ${r.stars.toFixed(1).replace(".", ",")} · Seviye ${world.progression.level}`, `${game.stats.soldTotal} ürün sattım, ${album.count()}/${album.looks.length} kedi müşteriyle tanıştım.`, `${GAME_NAME}'de seni de bekliyoruz! 🐾`].join("\n");
    try { await Share.share({ message }); } catch { act.warn("Paylaşım açılamadı.", 2000); }
  };
  return (
    <Card left={<EmojiIcon emoji="💌" size={u * 7} />} right={<Btn small label="Paylaş" onPress={share} />}>
      <Title name="Kafe Kartpostalı" />
      <Meta tone="muted" text="Kafenin adı, unvanı ve başarıları arkadaşlarına kısa bir kartpostal olarak gider." />
    </Card>
  );
}
