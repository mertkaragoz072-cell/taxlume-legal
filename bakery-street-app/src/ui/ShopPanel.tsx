// The shop (Mağaza): ingredients plus everything else the player buys with gold. All rules live in game/shop.js and game/game.js; this only
// shows the catalogue (preview, name, price, gate, effect, state) and forwards taps. Opens over the café so a purchase can be watched.
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { DECOR_SLOT_TYPES, SHOP_CATEGORIES } from "../data/economy.js";
import { ASSET_MODULES } from "../generated/assetModules";
import { useRefresh, useWorld } from "../runtime/context";
import { Bar, Btn, Card, Chip, Meta, Sheet, Title } from "./kit";
import { EmojiIcon, GameIcon } from "./icons";
import { C, FONT, fmt, fs, navHeight, useU, TYPE } from "./theme";
import { useAppear } from "./kit";
import { MOTION } from "./motion";

export type ShopTab = "goal" | "ingredients" | "equipment" | "decor" | "recipes" | "expansion" | "special";
const TABS: { id: ShopTab; name: string }[] = [{ id: "goal", name: "Hedef" }, ...(SHOP_CATEGORIES as { id: ShopTab; name: string }[])];
const SPECIAL_EMOJI: Record<string, string> = { vip: "👑", spring: "🌸", cozy: "❄️" };
const TIER_BG = ["", "", "#F1D8AE", "#F6E19A", "#D6EAF2"];
const COND_LABEL: Record<string, string> = { level: "Seviye", spent: "Harcanan altın", sold: "Satılan ürün", equipment: "Ekipman geliştirme", items: "Mağaza eşyası", upgrades: "Geliştirme", tables: "Masa", recipes: "Tarif", research: "Araştırma" };

/** What the picture of an item is: the café art for furniture and equipment, the product picture (or emoji) for recipes, an emoji for special content. */
function Preview({ d, game }: { d: any; game: any }) {
  const u = useU(), size = u * 9.6;
  const tier = d.kind === "equipment" && d.tier > 1 ? d.tier : 0;
  const src = d.art?.image ? ASSET_MODULES[`assets/interior/${d.art.image}.webp`] : undefined;
  let body: React.ReactNode;
  if (src) body = <Image source={src} style={{ width: size * 0.9, height: size * 0.9, resizeMode: "contain" }} />;
  else if (d.kind === "recipe") body = <EmojiIcon emoji={game.productsDef[d.recipe]?.icon ?? "🍞"} size={size * 0.8} />;
  else if (d.art?.icon && !SPECIAL_EMOJI[d.art.icon]) body = <GameIcon id={d.art.icon} size={size * 0.8} />;      // an interface icon (waiter training, kitchen helper)
  else body = <Text allowFontScaling={false} style={{ fontSize: size * 0.6 }}>{SPECIAL_EMOJI[d.art?.icon] ?? "⭐"}</Text>;
  return (
    <View style={{ width: size, height: size, borderRadius: u * 2, backgroundColor: TIER_BG[tier] || C.vanilla, borderWidth: u * 0.3, borderColor: tier ? C.honeyDark : C.vanillaDark, alignItems: "center", justifyContent: "center" }}>
      {body}
      {tier ? <Text allowFontScaling={false} style={{ position: "absolute", bottom: -u * 0.2, color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{"★".repeat(tier - 1)}</Text> : null}
    </View>
  );
}

let lastTab = { n: -1, tab: "goal" as ShopTab };       // the tab in use survives the sheet sliding away to show a new piece (it is mounted again afterwards)

export function ShopPanel({ request, onClose }: { request: { tab: ShopTab; n: number }; onClose: () => void }) {
  const { world, act } = useWorld();
  const { game, shop } = world, u = useU();
  useRefresh();
  const [tab, setTabState] = useState<ShopTab>(lastTab.n === request.n ? lastTab.tab : request.tab);
  const setTab = (t: ShopTab) => { lastTab = { n: request.n, tab: t }; setTabState(t); };
  useEffect(() => { if (lastTab.n !== request.n) { lastTab = { n: request.n, tab: request.tab }; setTabState(request.tab); } }, [request.n, request.tab]);   // the goal chip / a link asks for a tab
  const lock = useRef({ until: 0, seq: 0 });
  const stage = shop.stage();

  const [flash, setFlash] = useState<string | null>(null);                        // the card of the piece just bought pulses
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);

  const buy = (d: any) => {
    const now = Date.now();
    if (now < lock.current.until) return;                                          // one tap, one purchase
    lock.current.until = now + 450;
    const r = shop.buy(d.id, `shop-${++lock.current.seq}-${now}`);
    if (!r.ok) { act.warn(r.message); return; }
    act.sfx("buy"); act.buzz([30, 40, 30]);
    setFlash(d.id); if (flashTimer.current) clearTimeout(flashTimer.current); flashTimer.current = setTimeout(() => setFlash(null), 1400);
    const next = shop.nextGoal();
    act.toast(`✅ ${d.name} alındı · −${fmt(r.cost)} altın${r.xp ? ` · +${fmt(r.xp)} XP` : ""}\nKalan altın: ${fmt(game.gold)}${next.item ? ` · Sıradaki hedef: ${next.item.name}` : ""}`, 3200);
    if (d.kind === "decor" || d.kind === "upgrade" || d.kind === "area" || d.line === "waiting" || d.kind === "special") act.peek(2800);   // the sheet slides away so the new piece can be seen
  };

  const raise = (d: any) => {
    const now = Date.now();
    if (now < lock.current.until) return;
    lock.current.until = now + 450;
    const r = shop.upgradeItem(d.id, `lvl-${++lock.current.seq}-${now}`);
    if (!r.ok) { act.warn(r.message); return; }
    act.sfx("buy"); act.buzz([30, 40, 30]);
    setFlash(d.id); if (flashTimer.current) clearTimeout(flashTimer.current); flashTimer.current = setTimeout(() => setFlash(null), 1400);
    act.toast(r.steps > 1 ? `⬆ ${d.name} · ${r.step}. masa Seviye ${r.level} oldu${r.done ? ` · bütün masalar Seviye ${r.level}!` : ` (${r.step}/${r.steps})`} · −${fmt(r.cost)} altın` : `⬆ ${d.name} · Seviye ${r.level} · −${fmt(r.cost)} altın · Çekicilik +${shop.appealAt(d, r.level)}`, 2600);
    act.peek(2400);
  };

  const raiseRecipe = (pid: string) => {
    const now = Date.now();
    if (now < lock.current.until) return;
    lock.current.until = now + 450;
    const def = game.productsDef[pid], r = shop.upgradeRecipe(pid, `rcp-${++lock.current.seq}-${now}`);
    if (!r.ok) { act.warn(r.message); return; }
    act.sfx("buy"); act.buzz([30, 40, 30]);
    setFlash(`r:${pid}`); if (flashTimer.current) clearTimeout(flashTimer.current); flashTimer.current = setTimeout(() => setFlash(null), 1400);
    act.toast(`⬆ ${def.icon} ${def.name} tarifi · Seviye ${r.level} · satış ${fmt(r.price)} altın · −${fmt(r.cost)} altın`, 2600);
  };

  // the order of a tab is decided when it is opened (ready first, then short of gold, then locked, owned last) and then kept, so a card does not jump away when it is bought
  const { width: winW, height: winH } = useWindowDimensions(), portrait = winH >= winW;
  const rank = (v: any) => (v.status === "owned" ? 3 : v.status === "locked" ? 2 : v.missingGold > 0 ? 1 : 0);
  const orders = useRef<Record<string, string[]>>({});
  const items = (cat: string) => {
    const list = shop.list(cat) as any[];
    if (!orders.current[cat]) {
      const lv = (v: any) => (v.def.kind === "upgrade" ? shop.minLevelOf(v.def) : v.def.minLevel ?? 1) * 1000 + (v.def.stage ?? 1) * 100;
      orders.current[cat] = portrait
        ? list.slice().sort((a, b) => lv(a) - lv(b) || a.price - b.price).map((v) => v.def.id)            // the shop front: in the order they open (level, stage, price): the first are open, the rest locked
        : list.slice().sort((a, b) => rank(a) - rank(b) || a.price - b.price).map((v) => v.def.id);
    }
    const byId = Object.fromEntries(list.map((v) => [v.def.id, v]));
    return orders.current[cat].map((id) => byId[id]).filter(Boolean);
  };
  const dot = (id: string) => id !== "goal" && id !== "ingredients" && ((shop.list(id) as any[]).some((v) => v.status === "ready" && v.missingGold === 0) || (id === "recipes" && (Object.keys(game.productsDef) as string[]).some((p) => shop.nextRecipeLevel(p)?.ok)));

  const collection = (() => { const all = (shop.items as any[]).filter((d) => d.category !== "ingredients" && d.kind !== "upgrade"); return { owned: all.filter((d) => shop.has(d.id)).length, total: all.length }; })();
  const tabs = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: u * 0.8 }} contentContainerStyle={{ gap: u * 0.8, paddingHorizontal: u * 1.2, paddingVertical: u * 0.4 }}>
      {TABS.map((t) => {
        const on = t.id === tab;
        return (
          <Pressable key={t.id} onPress={() => { act.sfx("tap"); setTab(t.id); }} accessibilityRole="tab" accessibilityLabel={t.name} accessibilityState={{ selected: on }} style={({ pressed }) => ({ minHeight: Math.max(44, u * 5.4), paddingHorizontal: u * 2.2, borderRadius: 99, borderWidth: u * 0.35, borderColor: on ? C.honeyDark : C.brown, backgroundColor: on ? C.honey : C.cream, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{t.name}</Text>
            {dot(t.id) ? <View style={{ position: "absolute", right: -u * 0.2, top: -u * 0.2, width: u * 2, height: u * 2, borderRadius: 99, backgroundColor: C.terracotta, borderWidth: u * 0.25, borderColor: C.paper }} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const [detail, setDetail] = useState<string | null>(null);
  useEffect(() => { setDetail(null); }, [tab]);                          // a piece's details close when another tab opens
  if (portrait) {
    const body = tab === "goal" ? <GoalTab go={setTab} /> : tab === "ingredients" ? <Ingredients /> : tab === "equipment" ? (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 1.4 }}>
        {LINES.map((l) => <LineCard key={l} line={l} onBuy={buy} flash={flash} onOpen={(id) => setDetail(id)} />)}
      </View>
    ) : tab === "recipes" ? (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 1.4 }}>
        {(Object.keys(game.productsDef) as string[]).filter((pid) => shop.recipeLevel(pid) > 0).map((pid) => <RecipeLevelCard key={pid} pid={pid} flash={flash === `r:${pid}`} onRaise={raiseRecipe} />)}
        {items("recipes").filter((v) => v.status !== "owned").map((v) => <GridCard key={v.def.id} v={v} onBuy={buy} flash={flash === v.def.id} onOpen={() => setDetail(v.def.id)} />)}
      </View>
    ) : (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 1.4, justifyContent: "flex-start" }}>
        {items(tab).map((v) => <GridCard key={v.def.id} v={v} onBuy={buy} onRaise={raise} flash={flash === v.def.id} onOpen={() => setDetail(v.def.id)} />)}
      </View>
    );
    const dv = detail ? (shop.list(shop.def(detail).category) as any[]).find((x) => x.def.id === detail) : null;
    return <ShopFront tab={tab} setTab={setTab} dot={dot} onClose={onClose} title={TABS.find((t) => t.id === tab)?.name ?? ""} sub={`Aşama ${stage.id}: ${stage.name} · Koleksiyon ${collection.owned}/${collection.total}`} detail={dv ? <ItemCard v={dv} onBuy={buy} flash={flash === dv.def.id} /> : null} closeDetail={() => setDetail(null)}>{body}</ShopFront>;
  }
  return (
    <Sheet title="Mağaza" hint={`💰 ${fmt(game.gold)} · Aşama ${stage.id}: ${stage.name}\nKoleksiyon: ${collection.owned}/${collection.total} eşya · Kafe puanı: ★ ${(world.cafe.rating().stars as number).toFixed(1).replace(".", ",")}`} side="right" onClose={onClose} header={tabs} tall>
      {tab === "goal" ? <GoalTab go={setTab} /> : tab === "ingredients" ? <Ingredients /> : tab === "decor" ? <DecorList list={items("decor")} onBuy={buy} flash={flash} /> : items(tab).map((v) => <ItemCard key={v.def.id} v={v} onBuy={buy} flash={flash === v.def.id} />)}
    </Sheet>
  );
}

const TAB_ICON: Record<string, string> = { goal: "shop-goal", ingredients: "shop-ingredients", equipment: "shop-equipment", decor: "shop-decor", recipes: "shop-recipes", expansion: "shop-expansion", special: "xp" };

/**
 * The shop as a shop front (portrait): the awning picture on top, a row of picture tabs, and the goods in a cream panel. A card's details
 * (and moving a decoration) open in a small card over the grid.
 */
function ShopFront({ tab, setTab, dot, onClose, title, sub, detail, closeDetail, children }: { tab: ShopTab; setTab: (t: ShopTab) => void; dot: (id: string) => boolean; onClose: () => void; title: string; sub: string; detail: React.ReactNode; closeDetail: () => void; children: React.ReactNode }) {
  const { act } = useWorld(), u = useU();
  const { width } = useWindowDimensions();
  const a = useAppear(MOTION.panelEnter, MOTION.panelLeave);
  const headerH = (width - u * 0) * (288 / 1024);
  return (
    <Animated.View style={{ position: "absolute", left: 0, right: 0, top: u * 12.6, bottom: navHeight(u), zIndex: 20, backgroundColor: "#7A4E2E", opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [u * 4, 0] }) }] }}>
      <Image source={ASSET_MODULES["assets/shop-header.webp"]} style={{ width, height: headerH, resizeMode: "cover" }} />
      <Pressable onPress={onClose} accessibilityLabel="Kapat" style={{ position: "absolute", right: u * 1.4, top: u * 1, width: Math.max(44, u * 8), height: Math.max(44, u * 8), alignItems: "center", justifyContent: "center" }}>
        <Image source={ASSET_MODULES["assets/icons/ui-close.webp"]} style={{ width: Math.max(40, u * 7.4), height: Math.max(40, u * 7.4) * (144 / 140), resizeMode: "contain" }} />
      </Pressable>
      <View style={{ marginTop: -u * 1, marginHorizontal: u * 1.6, padding: u * 1, borderRadius: u * 2.6, backgroundColor: "#9A6A40", borderWidth: u * 0.5, borderColor: "#5E3A20", flexDirection: "row", gap: u * 0.8 }}>
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <Pressable key={t.id} onPress={() => { act.sfx("tap"); setTab(t.id); }} accessibilityRole="tab" accessibilityLabel={t.name} accessibilityState={{ selected: on }}
              style={({ pressed }) => ({ flex: 1, aspectRatio: 1.15, borderRadius: u * 2, borderWidth: on ? u * 0.7 : u * 0.35, borderColor: on ? "#F6C453" : "#C9A57A", backgroundColor: on ? "#FFF6E2" : "#F7E9CF", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.94 : on ? 1.04 : 1 }], shadowColor: "#F6C453", shadowOpacity: on ? 0.9 : 0, shadowRadius: u * 1.4, elevation: on ? 4 : 0 })}>
              <GameIcon id={TAB_ICON[t.id]} size={u * 7.2} />
              {dot(t.id) ? <View style={{ position: "absolute", right: -u * 0.4, top: -u * 0.4, width: u * 2.2, height: u * 2.2, borderRadius: 99, backgroundColor: C.terracotta, borderWidth: u * 0.3, borderColor: C.paper }} /> : null}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flex: 1, margin: u * 1.6, marginTop: u * 1.2, borderRadius: u * 3, borderWidth: u * 0.6, borderColor: "#5E3A20", backgroundColor: C.cream, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: u * 2, paddingTop: u * 1.4, paddingBottom: u * 0.6 }}>
          <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>{title}</Text>
          <Text allowFontScaling={false} numberOfLines={1} style={{ flexShrink: 1, marginLeft: u, color: C.brown, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>{sub}</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: u * 1.6, paddingTop: u * 0.6, gap: u * 1.2 }}>{children}</ScrollView>
        {detail ? (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(70,48,32,0.35)", justifyContent: "flex-end" }}>
            <Pressable style={{ flex: 1 }} onPress={closeDetail} accessibilityLabel="Ayrıntıyı kapat" />
            <View style={{ padding: u * 1.4, backgroundColor: C.cream, borderTopLeftRadius: u * 3, borderTopRightRadius: u * 3 }}>
              <ScrollView style={{ maxHeight: u * 90 }}>{detail}</ScrollView>
              <Btn small variant="plain" label="Kapat" onPress={closeDetail} style={{ alignSelf: "center", marginTop: u }} />
            </View>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

/**
 * One item of the shop front: its picture, its name and what it gives (or what it needs), and one button: the price (green), a lock with the
 * level / stage it needs, or a tick. Locked items are shown faded with a padlock, so the player sees what is coming.
 */
function GridCard({ v, onBuy, onRaise, flash, onOpen }: { v: any; onBuy: (d: any) => void; onRaise?: (d: any) => void; flash: boolean; onOpen: () => void }) {
  const { world, act } = useWorld();
  const { game, shop } = world, u = useU();
  const { width } = useWindowDimensions();
  const d = v.def, owned = v.status === "owned", locked = v.status === "locked", short = !owned && !locked && v.missingGold > 0, decor = d.kind === "decor";
  const w = (width - u * 1.6 * 2 - u * 0.6 * 2 - u * 1.6 * 2 - u * 1.4 * 2) / 3;
  const need = locked ? (v.missing[0]?.text ?? "Kilitli") : "";
  const lvl = owned && shop.levelable(d) ? (shop.itemLevel(d.id) as number) : 0, nxt = lvl ? shop.nextLevel(d.id) : null;
  const line = lvl ? (nxt && nxt.steps > 1 ? `Sv ${nxt.level}: ${nxt.step - 1}/${nxt.steps} masa · sıradaki ${nxt.step}. masa` : `Çekicilik +${shop.appealNow(d)}${nxt ? ` → +${nxt.appeal}` : ""}`) + (v.placed || d.type !== "theme" ? "" : " · kapalı") : owned ? (decor ? (d.type === "theme" ? (v.placed ? "Açık" : "Kapalı") : "Kafede") : "Alındı") : locked ? (v.effectText || need) : v.effectText || d.desc;
  const press = () => {
    if (lvl) { if (!nxt) onOpen(); else if (!nxt.ok) act.warn(nxt.reason); else onRaise?.(d); return; }
    if (owned) { onOpen(); return; }
    if (locked) { act.warn(shop.blockReason(d.id).message); return; }
    if (short) { act.warn(shop.blockReason(d.id).message); return; }
    onBuy(d);
  };
  return (
    <Pulse on={flash}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${d.name}, ayrıntılar`}
        style={({ pressed }) => ({ width: w, padding: u * 0.8, gap: u * 0.6, borderRadius: u * 2.2, borderWidth: u * 0.4, borderColor: owned ? C.green : "#E2C69B", backgroundColor: owned ? "#F1F5E4" : "#FFF9EE", transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <View style={{ height: w * 0.62, alignItems: "center", justifyContent: "center", opacity: locked ? 0.45 : 1 }}>
          <ItemPicture d={d} game={game} size={w * 0.6} level={lvl} />
        </View>
        {lvl ? <LevelPill level={lvl} /> : null}
        {nxt && nxt.steps > 1 ? <View style={{ position: "absolute", right: u * 0.7, top: u * 0.7, flexDirection: "row", gap: u * 0.3 }}>{Array.from({ length: nxt.steps }, (_, i) => <View key={i} style={{ width: u * 1.6, height: u * 1.6, borderRadius: 99, borderWidth: u * 0.25, borderColor: C.honeyDark, backgroundColor: i < nxt.step - 1 ? C.honey : C.paper }} />)}</View> : null}
        {d.kind === "equipment" && d.tier > 1 ? <View style={{ position: "absolute", left: u * 0.8, top: u * 0.8, paddingHorizontal: u * 0.8, borderRadius: 99, backgroundColor: TIER_BG[d.tier] || C.vanilla, borderWidth: u * 0.25, borderColor: C.honeyDark }}><Text allowFontScaling={false} style={{ color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{"★".repeat(d.tier - 1)}</Text></View> : null}
        {locked ? <View style={{ position: "absolute", right: u * 0.8, top: u * 0.8 }}><GameIcon id="lock" size={u * 5} /></View> : null}
        <Text allowFontScaling={false} numberOfLines={2} style={{ minHeight: fs(u, TYPE.small) * 2.6, textAlignVertical: "center", lineHeight: fs(u, TYPE.small) * 1.3, color: locked ? C.brown : C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small), textAlign: "center" }}>{d.name}</Text>
        <View style={{ minHeight: u * 6, borderRadius: u * 1.4, backgroundColor: "#F3E6CF", paddingHorizontal: u * 0.6, paddingVertical: u * 0.4, justifyContent: "center" }}>
          <Text allowFontScaling={false} numberOfLines={2} style={{ color: locked ? C.terracottaDark : C.brown, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny), textAlign: "center" }}>{line}</Text>
        </View>
        <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={lvl ? (nxt ? `Yükselt: ${d.name}, seviye ${nxt.level}, ${nxt.cost} altın` : `${d.name}: en üst seviye`) : owned ? `${d.name}: alındı` : locked ? `${d.name}: kilitli, ${need}` : `Satın al: ${d.name}, ${v.price} altın`}
          style={({ pressed }) => ({ height: Math.max(40, u * 7), borderRadius: 99, borderWidth: u * 0.35, borderColor: lvl && nxt?.ok ? "#4E7A2C" : owned ? C.greenDark : locked || short ? "#B9A07C" : "#4E7A2C", backgroundColor: lvl ? (nxt?.ok ? "#7DAF46" : nxt ? "#E8DCC6" : C.greenPale) : owned ? C.greenPale : locked ? "#E8DCC6" : short ? "#EBD9B8" : "#7DAF46", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: u * 0.6, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
          {lvl ? (!nxt ? <Text allowFontScaling={false} style={{ color: C.greenDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>★ En üst seviye</Text>
              : !nxt.levelOk ? <><GameIcon id="lock" size={u * 3.6} /><Text allowFontScaling={false} style={{ color: C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>Seviye {nxt.needLevel}</Text></>
              : <><Text allowFontScaling={false} style={{ color: nxt.missingGold ? C.brown : "#FFFFFF", fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>⬆</Text><GameIcon id="coin" size={u * 4} /><Text allowFontScaling={false} style={{ color: nxt.missingGold ? C.brown : "#FFFFFF", fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{fmt(nxt.cost)}</Text></>)
            : owned ? <Text allowFontScaling={false} style={{ color: C.greenDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{d.type === "theme" ? (v.placed ? "✓ Açık" : "Aç") : "✓ Alındı"}</Text>
            : locked ? <><GameIcon id="lock" size={u * 3.6} /><Text allowFontScaling={false} numberOfLines={1} style={{ color: C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{shortNeed(v)}</Text></>
            : <><GameIcon id="coin" size={u * 4.2} /><Text allowFontScaling={false} style={{ color: short ? C.brown : "#FFFFFF", fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{fmt(v.price)}</Text></>}
        </Pressable>
      </Pressable>
    </Pulse>
  );
}

/** The item's own picture at a given size (no tile behind it): the café art, the product picture for recipes, an icon or emoji otherwise. */
function ItemPicture({ d, game, size, level = 0, tier = 0 }: { d: any; game: any; size: number; level?: number; tier?: number }) {
  let src: number | undefined;
  for (let n = level; n >= 2 && src === undefined; n--) src = ASSET_MODULES[`assets/interior/levels/${d.id}-l${n}.webp`];          // the piece's picture at its level
  for (let t = tier; t >= 2 && src === undefined; t--) src = ASSET_MODULES[`assets/interior/${d.line}-t${t}.webp`];                 // a station's picture at its tier
  src ??= d.art?.image ? ASSET_MODULES[`assets/interior/${d.art.image}.webp`] : undefined;
  if (src) return <Image source={src} style={{ width: size * 1.35, height: size, resizeMode: "contain" }} />;
  if (d.kind === "recipe") return <EmojiIcon emoji={game.productsDef[d.recipe]?.icon ?? "🍞"} size={size * 0.85} />;
  if (d.art?.icon && !SPECIAL_EMOJI[d.art.icon]) return <GameIcon id={d.art.icon} size={size * 0.85} />;
  return <Text allowFontScaling={false} style={{ fontSize: size * 0.6 }}>{SPECIAL_EMOJI[d.art?.icon] ?? "⭐"}</Text>;
}

/** A product's recipe with its five levels: picture, name, what a guest pays now and at the next level, and the button for the next level. */
function RecipeLevelCard({ pid, flash, onRaise }: { pid: string; flash: boolean; onRaise: (pid: string) => void }) {
  const { world, act } = useWorld();
  const { game, shop } = world, u = useU();
  const { width } = useWindowDimensions();
  const w = (width - u * 1.6 * 2 - u * 0.6 * 2 - u * 1.6 * 2 - u * 1.4 * 2) / 3;
  const d = game.productsDef[pid], lvl = shop.recipeLevel(pid) as number, n = shop.nextRecipeLevel(pid), now = game.unitEconomics(pid).customer;
  const press = () => { if (!n) return; if (!n.ok) act.warn(n.reason); else onRaise(pid); };
  return (
    <Pulse on={flash}>
      <View style={{ width: w, padding: u * 0.8, gap: u * 0.6, borderRadius: u * 2.2, borderWidth: u * 0.4, borderColor: "#E2C69B", backgroundColor: "#FFF9EE" }}>
        <View style={{ height: w * 0.62, alignItems: "center", justifyContent: "center" }}><EmojiIcon emoji={d.icon} size={w * 0.5} /></View>
        <LevelPill level={lvl} />
        <Text allowFontScaling={false} numberOfLines={2} style={{ minHeight: fs(u, TYPE.small) * 2.6, textAlignVertical: "center", lineHeight: fs(u, TYPE.small) * 1.3, color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small), textAlign: "center" }}>{d.name}</Text>
        <View style={{ minHeight: u * 6, borderRadius: u * 1.4, backgroundColor: "#F3E6CF", paddingHorizontal: u * 0.6, paddingVertical: u * 0.4, justifyContent: "center" }}>
          <Text allowFontScaling={false} numberOfLines={2} style={{ color: C.brown, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny), textAlign: "center" }}>{`Satış ${fmt(now)}${n ? ` → ${fmt(game.saleIncome(n.price))}` : ""} altın`}</Text>
        </View>
        <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={n ? `Tarifi yükselt: ${d.name}, seviye ${n.level}, ${n.cost} altın` : `${d.name}: en üst seviye`}
          style={({ pressed }) => ({ height: Math.max(40, u * 7), borderRadius: 99, borderWidth: u * 0.35, borderColor: !n ? C.greenDark : n.ok ? "#4E7A2C" : "#B9A07C", backgroundColor: !n ? C.greenPale : n.ok ? "#7DAF46" : n.levelOk ? "#EBD9B8" : "#E8DCC6", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: u * 0.6, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
          {!n ? <Text allowFontScaling={false} style={{ color: C.greenDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>★ En üst seviye</Text>
            : !n.levelOk ? <><GameIcon id="lock" size={u * 3.6} /><Text allowFontScaling={false} style={{ color: C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>Seviye {n.needLevel}</Text></>
            : <><Text allowFontScaling={false} style={{ color: n.ok ? "#FFFFFF" : C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>⬆</Text><GameIcon id="coin" size={u * 4} /><Text allowFontScaling={false} style={{ color: n.ok ? "#FFFFFF" : C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{fmt(n.cost)}</Text></>}
        </Pressable>
      </View>
    </Pulse>
  );
}

/** The decoration collections in the goal tab: progress of each group and its two rewards. */
function Collections() {
  const { world } = useWorld();
  const { shop } = world, u = useU();
  const list = shop.collectionList() as any[];
  const done = list.filter((c) => c.ownedPaid).length;
  return (
    <Panel title="Koleksiyonlar" note={`${done}/${list.length} tamam · her grup 2 ödül`}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 1 }}>
        {list.map((c) => (
          <View key={c.group} style={{ width: "48.5%", flexGrow: 1, padding: u * 1.4, gap: u * 0.7, borderRadius: u * 2.2, backgroundColor: c.maxPaid ? "#EAF4E0" : "#FBF3E6" }}>
            <Text allowFontScaling={false} numberOfLines={1} style={{ color: INK, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{c.group}</Text>
            <View style={{ gap: u * 0.3 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>{c.ownedPaid ? "✓ Hepsi alındı" : `Al ${c.owned}/${c.items.length}`}</Text>
                <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{`💰 ${fmt(c.ownedReward.gold)}`}</Text>
              </View>
              <Slim value={c.owned / c.items.length} color={c.ownedPaid ? C.green : C.honey} h={u * 0.8} />
            </View>
            <View style={{ gap: u * 0.3 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>{c.maxPaid ? "✓ Hepsi Sv 5" : `Sv 5 ${c.maxed}/${c.items.length}`}</Text>
                <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{`💰 ${fmt(c.maxReward.gold)}`}</Text>
              </View>
              <Slim value={c.maxed / c.items.length} color={c.maxPaid ? C.green : C.honey} h={u * 0.8} />
            </View>
          </View>
        ))}
      </View>
    </Panel>
  );
}

const LINES = ["oven", "coffee", "counter", "showcase", "storage"];
const BASE_NAME: Record<string, string> = { oven: "Taş Fırın", coffee: "Kahve Makinesi", counter: "Hamur Tezgâhı", showcase: "Satış Vitrini", storage: "Depo" };

/** Level 1..5 as a small pill with stars, on the card's top-left corner. */
function LevelPill({ level }: { level: number }) {
  const u = useU();
  return (
    <View style={{ position: "absolute", left: u * 0.7, top: u * 0.7, flexDirection: "row", alignItems: "center", paddingHorizontal: u * 0.8, paddingVertical: u * 0.1, borderRadius: 99, backgroundColor: "#FFF1C9", borderWidth: u * 0.25, borderColor: C.honeyDark }}>
      <Text allowFontScaling={false} style={{ color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>Sv {level} {"★".repeat(level)}</Text>
    </View>
  );
}

/**
 * One station (oven, coffee machine, prep counter, showcase, storage) with its five levels: the picture and name of the level it has, what it
 * does, and the button for the next level (its price, or the lock with what it needs). Level 1 is the station the café starts with.
 */
function LineCard({ line, onBuy, flash, onOpen }: { line: string; onBuy: (d: any) => void; flash: string | null; onOpen: (id: string) => void }) {
  const { world, act } = useWorld();
  const { game, shop } = world, u = useU();
  const { width } = useWindowDimensions();
  const w = (width - u * 1.6 * 2 - u * 0.6 * 2 - u * 1.6 * 2 - u * 1.4 * 2) / 3;
  const tiers = (shop.items as any[]).filter((d) => d.kind === "equipment" && d.line === line).sort((a, b) => a.tier - b.tier);
  const tier = shop.tier(line) as number, cur = shop.tierItem(line), next = tiers.find((d) => d.tier === tier + 1) ?? null;
  const nv = next ? (shop.list("equipment") as any[]).find((x) => x.def.id === next.id) : null;
  const locked = nv?.status === "locked", short = nv && !locked && nv.missingGold > 0;
  const press = () => { if (!nv) return; if (locked || short) act.warn(shop.blockReason(next.id).message); else onBuy(next); };
  const base = { id: `${line}-base`, line, art: { image: line }, kind: "equipment" };
  return (
    <Pulse on={!!cur && flash === cur.id}>
      <Pressable onPress={() => next && onOpen(next.id)} accessibilityRole="button" accessibilityLabel={`${cur?.name ?? BASE_NAME[line]}, seviye ${tier}`}
        style={({ pressed }) => ({ width: w, padding: u * 0.8, gap: u * 0.6, borderRadius: u * 2.2, borderWidth: u * 0.4, borderColor: "#E2C69B", backgroundColor: "#FFF9EE", transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <View style={{ height: w * 0.62, alignItems: "center", justifyContent: "center" }}><ItemPicture d={cur ?? base} game={game} size={w * 0.6} tier={tier} /></View>
        <LevelPill level={tier} />
        <Text allowFontScaling={false} numberOfLines={2} style={{ minHeight: fs(u, TYPE.small) * 2.6, textAlignVertical: "center", lineHeight: fs(u, TYPE.small) * 1.3, color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small), textAlign: "center" }}>{cur?.name ?? BASE_NAME[line]}</Text>
        <View style={{ minHeight: u * 6, borderRadius: u * 1.4, backgroundColor: "#F3E6CF", paddingHorizontal: u * 0.6, paddingVertical: u * 0.4, justifyContent: "center" }}>
          <Text allowFontScaling={false} numberOfLines={2} style={{ color: locked ? C.terracottaDark : C.brown, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny), textAlign: "center" }}>{next ? `Sv ${tier + 1}: ${nv?.effectText ?? ""}` : cur ? cur.desc : ""}</Text>
        </View>
        <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={next ? (locked ? `${next.name}: kilitli, ${shortNeed(nv)}` : `Yükselt: ${next.name}, ${nv.price} altın`) : `${cur?.name}: en üst seviye`}
          style={({ pressed }) => ({ height: Math.max(40, u * 7), borderRadius: 99, borderWidth: u * 0.35, borderColor: !next ? C.greenDark : locked || short ? "#B9A07C" : "#4E7A2C", backgroundColor: !next ? C.greenPale : locked ? "#E8DCC6" : short ? "#EBD9B8" : "#7DAF46", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: u * 0.6, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
          {!next ? <Text allowFontScaling={false} style={{ color: C.greenDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>★ En üst seviye</Text>
            : locked ? <><GameIcon id="lock" size={u * 3.6} /><Text allowFontScaling={false} numberOfLines={1} style={{ color: C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>{shortNeed(nv)}</Text></>
            : <><Text allowFontScaling={false} style={{ color: short ? C.brown : "#FFFFFF", fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny) }}>⬆</Text><GameIcon id="coin" size={u * 4} /><Text allowFontScaling={false} style={{ color: short ? C.brown : "#FFFFFF", fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{fmt(nv.price)}</Text></>}
        </Pressable>
      </Pressable>
    </Pulse>
  );
}

/** The first missing condition, short enough for a button: "Seviye 5", "Aşama 2", else "Kilitli". */
function shortNeed(v: any): string {
  const m = v.missing[0];
  if (!m) return "Kilitli";
  if (m.kind === "level") return m.text.replace(/\s*\(.*\)/, "");
  if (m.kind === "stage") return m.text.split(":")[0];
  return "Ön koşul";
}

/** The decoration tab: grouped (table sets, plants, lighting, rugs, shelves) so what is for what is clear. */
function DecorList({ list, onBuy, flash }: { list: any[]; onBuy: (d: any) => void; flash: string | null }) {
  const u = useU();
  const groups: string[] = [];
  for (const v of list) if (!groups.includes(v.def.group)) groups.push(v.def.group);
  return (
    <>
      {groups.map((g) => (
        <React.Fragment key={g}>
          <Text allowFontScaling={false} style={{ color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body), marginTop: u * 0.6, marginLeft: u * 0.6 }}>{g}</Text>
          {list.filter((v) => v.def.group === g).map((v) => <ItemCard key={v.def.id} v={v} onBuy={onBuy} flash={flash === v.def.id} />)}
        </React.Fragment>
      ))}
    </>
  );
}

/** A short pulse and a green glow around a card when its item has just been bought. */
function Pulse({ on, children }: { on: boolean; children: React.ReactNode }) {
  const u = useU();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (on) { a.setValue(0); Animated.timing(a, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(); } }, [on, a]);
  return (
    <Animated.View style={{ transform: [{ scale: a.interpolate({ inputRange: [0, 0.15, 0.4, 1], outputRange: [1, 1.035, 1, 1] }) }] }}>
      {children}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: u * 2, borderWidth: u * 0.8, borderColor: C.green, opacity: a.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 0] }) }} />
    </Animated.View>
  );
}

function ItemCard({ v, onBuy, flash }: { v: any; onBuy: (d: any) => void; flash: boolean }) {
  const { world, act } = useWorld();
  const { game, shop } = world, u = useU();
  const d = v.def, owned = v.status === "owned", locked = v.status === "locked", short = v.missingGold > 0, decor = d.kind === "decor";
  const gold = game.gold as number, after = gold - v.price;
  let button: React.ReactNode;
  const theme = d.type === "theme";
  if (owned && decor) {
    // decoration has fixed places: it stands where it belongs from the moment it is bought; only a theme can be switched on
    button = theme
      ? (v.placed ? <Btn label="✓ Açık" disabled /> : <Btn label="Bu temayı aç" variant="alt" onPress={() => { const r = shop.place("theme", d.id); if (r.ok) { act.sfx("tap"); act.peek(2400); } else act.warn(r.message); }} />)
      : <Btn label="✓ Kafede" sub={(DECOR_SLOT_TYPES as any)[shop.slotOf(d.id)]?.label} disabled />;
  } else if (owned) button = <Btn label="✓ Alındı" disabled />;
  else if (locked) button = <Btn label="Kilitli" sub={v.missing[0]?.text} variant="lack" onPress={() => act.warn(shop.blockReason(d.id).message)} />;
  else button = <Btn label={short ? "Altın yetersiz" : "Satın Al"} sub={short ? `${fmt(v.missingGold)} altın eksik` : `💰 ${fmt(v.price)}`} variant={short ? "lack" : "go"} onPress={() => (short ? act.warn(shop.blockReason(d.id).message) : onBuy(d))} />;
  return (
    <Pulse on={flash}>
      <Card tone={owned ? "open" : locked ? "locked" : undefined} left={<Preview d={d} game={game} />} right={button}>
        <Title name={d.name} note={owned ? (decor ? (theme ? (v.placed ? "Açık" : "Kapalı") : "Kafede") : "Alındı") : `${fmt(v.price)} altın`} />
        {v.effectText ? <Meta tone={owned ? "ok" : "reward"} text={`${owned ? "" : "Kazanım: "}${v.effectText}`} /> : null}
        {owned && shop.levelable(d) ? (() => { const lv = shop.itemLevel(d.id), n = shop.nextLevel(d.id); return <Meta tone="next" text={`Seviye ${lv}/5 · Çekicilik +${shop.appealAt(d, lv)}${n ? ` · Seviye ${n.level}: +${n.appeal} çekicilik, ${fmt(n.cost)} altın${n.levelOk ? "" : ` (oyuncu seviyesi ${n.needLevel} gerekli)`}` : " · en üst seviye"}`} />; })() : null}
        <Meta tone="muted" text={d.desc} />
        {!owned && v.conditions.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: u * 0.6 }}>
            {v.conditions.map((c: any, i: number) => <Chip key={i} ok={c.ok} text={`${c.ok ? "✅" : "🔒"} ${c.text}`} />)}
          </View>
        ) : null}
        {!owned && !locked ? <Meta tone={short ? "bad" : "muted"} text={short ? `Altın: ${fmt(gold)} / ${fmt(v.price)} · ${fmt(v.missingGold)} eksik` : `Altın: ${fmt(gold)} → ${fmt(after)}`} /> : null}
        {!owned && decor && !theme ? <Meta tone="muted" text={`Yeri: ${(DECOR_SLOT_TYPES as any)[shop.slotsOf(d.id)[0]]?.label ?? "kafe"} (alınca hemen oraya konur)`} /> : null}
      </Card>
    </Pulse>
  );
}

// ---- the goal tab: a calm overview (where the café is, what is next, what to collect) -----------------------------------------------
const COND_ICON: Record<string, string> = { level: "⭐", spent: "💰", sold: "🧾", equipment: "🔧", items: "🛋️", upgrades: "⬆️", tables: "🪑", recipes: "📖", research: "📚" };
const INK = "#3E2A1A", SOFT = "#8A6A4E", LINE = "rgba(150,110,70,0.16)", PAPER = "#FFFDF8";

/** A thin rounded progress line. */
function Slim({ value, color = C.honey, h }: { value: number; color?: string; h?: number }) {
  const u = useU(), H = h ?? u * 1.2;
  return (
    <View style={{ height: H, borderRadius: 99, backgroundColor: "rgba(150,110,70,0.14)", overflow: "hidden" }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, height: "100%", borderRadius: 99, backgroundColor: color }} />
    </View>
  );
}
/** A light card with generous padding and a small caps header. */
function Panel({ title, note, children, tint }: { title?: string; note?: string; children: React.ReactNode; tint?: string }) {
  const u = useU();
  return (
    <View style={{ backgroundColor: tint ?? PAPER, borderRadius: u * 3, padding: u * 2.2, gap: u * 1.4, borderWidth: 1, borderColor: LINE, shadowColor: "#5A3A20", shadowOpacity: 0.08, shadowRadius: u * 1.5, shadowOffset: { width: 0, height: u * 0.5 } }}>
      {title ? (
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: u }}>
          <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny), letterSpacing: u * 0.15 }}>{title.toLocaleUpperCase("tr-TR")}</Text>
          {note ? <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>{note}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

function GoalTab({ go }: { go: (t: ShopTab) => void }) {
  const { world, act } = useWorld();
  const { game, shop } = world, u = useU();
  const stage = shop.stage(), next = shop.nextStage(), goal = shop.nextGoal();
  const appeal = shop.appeal(), tip = Math.round(shop.tipChance() * 100), flow = Math.round((1 - shop.arrivalFactor()) * 100), vip = shop.vip();
  const conds = next ? (shop.stageProgress(next) as any[]) : [];
  const done = conds.filter((p) => p.ok).length, overall = conds.length ? conds.reduce((sum, p) => sum + Math.min(1, p.have / p.need), 0) / conds.length : 1;
  const stat = (icon: string, value: string, label: string) => (
    <View style={{ flex: 1, alignItems: "center", gap: u * 0.3, paddingVertical: u * 1.4, borderRadius: u * 2.2, backgroundColor: "#FBF3E6" }}>
      <Text allowFontScaling={false} style={{ fontSize: fs(u, TYPE.heading) }}>{icon}</Text>
      <Text allowFontScaling={false} style={{ color: INK, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>{value}</Text>
      <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>{label}</Text>
    </View>
  );
  return (
    <View style={{ gap: u * 1.8, paddingBottom: u * 2 }}>
      {/* where the café is, and the road to the next stage */}
      <Panel tint="#FFF7EA">
        <View style={{ flexDirection: "row", alignItems: "center", gap: u * 1.8 }}>
          <View style={{ width: u * 15, height: u * 15, borderRadius: u * 7.5, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", borderWidth: u * 0.9, borderColor: next ? C.honey : C.green }}>
            <Text allowFontScaling={false} style={{ color: INK, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>{next ? `%${Math.round(overall * 100)}` : "✓"}</Text>
          </View>
          <View style={{ flex: 1, gap: u * 0.3 }}>
            <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.bold, fontSize: fs(u, TYPE.tiny), letterSpacing: u * 0.15 }}>{`AŞAMA ${stage.id}`}</Text>
            <Text allowFontScaling={false} style={{ color: INK, fontFamily: FONT.bold, fontSize: fs(u, TYPE.title) }}>{stage.name}</Text>
            <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.regular, fontSize: fs(u, TYPE.small) }}>{next ? `Sonraki: ${next.name} · ${done}/${conds.length} şart tamam` : "En yüksek aşamadasın!"}</Text>
          </View>
        </View>
        {next ? (
          <View style={{ gap: u * 1.2 }}>
            {conds.map((p) => (
              <View key={p.key} style={{ gap: u * 0.5 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: u * 1 }}>
                  <Text allowFontScaling={false} style={{ width: u * 4.4, textAlign: "center", fontSize: fs(u, TYPE.body) }}>{p.ok ? "✅" : COND_ICON[p.key] ?? "•"}</Text>
                  <Text allowFontScaling={false} style={{ flex: 1, color: p.ok ? SOFT : INK, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{COND_LABEL[p.key]}</Text>
                  <Text allowFontScaling={false} style={{ color: p.ok ? C.greenDark : SOFT, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{`${fmt(Math.min(p.have, p.need))} / ${fmt(p.need)}`}</Text>
                </View>
                <View style={{ marginLeft: u * 5.4 }}><Slim value={p.have / p.need} color={p.ok ? C.green : C.honey} h={u * 0.9} /></View>
              </View>
            ))}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: u * 0.8, marginTop: u * 0.4 }}>
              <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>Aşama ödülü</Text>
              {next.reward?.gold ? <Chip text={`💰 ${fmt(next.reward.gold)}`} ok /> : null}
              {next.reward?.xp ? <Chip text={`✨ ${fmt(next.reward.xp)} XP`} ok /> : null}
            </View>
          </View>
        ) : null}
      </Panel>

      {/* the next thing to buy */}
      {goal.item ? (
        <Pressable onPress={() => { act.sfx("tap"); go(goal.item.category as ShopTab); }} accessibilityRole="button" accessibilityLabel={`Sıradaki hedef: ${goal.item.name}`}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}>
          <Panel title="Sıradaki hedef" note={goal.kind === "ready" ? "Alınabilir" : goal.kind === "save" ? "Biriktiriyorsun" : goal.kind === "level" ? "Kilitli" : ""}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: u * 1.8 }}>
              <View style={{ width: u * 14, height: u * 14, borderRadius: u * 3, backgroundColor: "#FBF3E6", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                <ItemPicture d={goal.item} game={game} size={u * 12} />
              </View>
              <View style={{ flex: 1, gap: u * 0.7 }}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: INK, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>{goal.item.name}</Text>
                <Text allowFontScaling={false} style={{ color: goal.kind === "ready" ? C.greenDark : SOFT, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{goal.kind === "ready" ? "Altının yetiyor, hemen alabilirsin" : goal.kind === "level" ? goal.text : `${fmt(goal.missingGold)} altın kaldı`}</Text>
                {goal.kind !== "level" ? <Slim value={goal.progress} color={goal.kind === "ready" ? C.green : C.honey} /> : null}
              </View>
              <Text allowFontScaling={false} style={{ color: C.honeyDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.title) }}>›</Text>
            </View>
          </Panel>
        </Pressable>
      ) : null}

      {/* how inviting the café is */}
      <Panel title="Kafe çekiciliği" note={`${appeal} puan`}>
        <View style={{ flexDirection: "row", gap: u * 1 }}>
          {stat("🚶", `+%${flow}`, "müşteri akışı")}
          {stat("🪙", `%${tip}`, "bahşiş")}
          {stat("👑", vip ? `%${Math.round(vip.chance * 100)}` : "—", "VIP misafir")}
        </View>
        <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.regular, fontSize: fs(u, TYPE.tiny) }}>Mobilya ve dekor çekicilik puanı verir: misafirler daha sık gelir, daha çok bahşiş bırakır.</Text>
      </Panel>

      <Collections />

      {/* the last gold movements */}
      <Panel title="Son altın hareketleri" note={`toplam kazanç ${fmt(game.stats.goldEarned)}`}>
        {((game.ledger ?? []) as any[]).slice(0, 5).map((e, i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: u, paddingVertical: u * 0.3, borderTopWidth: i ? 1 : 0, borderTopColor: LINE }}>
            <Text allowFontScaling={false} numberOfLines={1} style={{ flex: 1, color: INK, fontFamily: FONT.regular, fontSize: fs(u, TYPE.small) }}>{e.label || e.source}</Text>
            <Text allowFontScaling={false} style={{ color: e.delta > 0 ? C.greenDark : C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{`${e.delta > 0 ? "+" : "−"}${fmt(Math.abs(e.delta))}`}</Text>
          </View>
        ))}
        {!(game.ledger ?? []).length ? <Text allowFontScaling={false} style={{ color: SOFT, fontFamily: FONT.regular, fontSize: fs(u, TYPE.small) }}>Henüz hareket yok.</Text> : null}
      </Panel>

      <View style={{ flexDirection: "row", gap: u * 1.2 }}>
        {([["🏘", "Kasaba", () => act.openOverlay("town")], ["📚", "Kitapçı", () => act.go("bookshop")]] as [string, string, () => void][]).map(([icon, label, on]) => (
          <Pressable key={label} onPress={() => { act.sfx("tap"); on(); }} accessibilityRole="button" accessibilityLabel={label}
            style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: u, paddingVertical: u * 1.8, borderRadius: u * 2.6, backgroundColor: PAPER, borderWidth: 1, borderColor: LINE, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            <Text allowFontScaling={false} style={{ fontSize: fs(u, TYPE.heading) }}>{icon}</Text>
            <Text allowFontScaling={false} style={{ color: INK, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** The market shopping list (ingredients): stock is shown against the storeroom's capacity and a purchase can never go over it. */
function Ingredients() {
  const { world, act } = useWorld();
  const { game } = world, u = useU();
  const [qty, setQty] = useState<Record<string, number>>({});
  const lock = useRef({ until: 0, seq: 0 });
  const cap = game.ingredientCap() as number, max = game.marketDef.maxPerPurchase as number;
  const get = (id: string) => qty[id] ?? 1;
  const usedBy = (id: string) => (Object.entries(game.productsDef) as [string, any][]).filter(([pid, p]) => id in p.ingredients && game.isUnlocked(pid)).map(([, p]) => `${p.icon}${p.ingredients[id]}`).join(" ");
  const sq = (extra?: any) => ({ minWidth: Math.max(44, u * 6), height: Math.max(44, u * 6), borderRadius: u * 1.6, borderWidth: u * 0.35, borderColor: C.brown, backgroundColor: C.cream, alignItems: "center" as const, justifyContent: "center" as const, ...extra });
  return (
    <>
      {world.life?.deal() ? <Meta tone="reward" text={`🏷 Günün indirimi: ${game.ingredientsDef[world.life.deal()].icon} ${game.ingredientsDef[world.life.deal()].name} %${Math.round(world.life.cfg.deals.off * 100)} ucuz (her gün başka bir malzeme)`} /> : null}
      <Meta tone="muted" text={`Depo her malzemeden ${cap} adet tutar${cap < 500 ? "; daha fazlası için Ekipman'dan depoyu geliştir." : "."}`} />
      {(game.marketDef.items as string[]).map((id) => {
        const d = game.ingredientsDef[id], room = Math.max(0, cap - game.ingredients[id]), q = Math.max(1, Math.min(get(id), Math.min(max, Math.max(1, room)))), unit = game.ingredientPrice(id) as number, deal = unit < d.price, total = unit * q;
        const setQ = (n: number) => setQty({ ...qty, [id]: Math.max(1, Math.min(max, Math.max(1, room), n)) });
        return (
          <Card key={id} left={<EmojiIcon emoji={d.icon} size={u * 7} />}
            right={<Btn label={room < 1 ? "Depo dolu" : "Satın Al"} sub={room < 1 ? undefined : `💰 ${fmt(total)}`} variant={room < 1 || total > game.gold ? "lack" : "go"} onPress={() => {
              const now = Date.now();
              if (now < lock.current.until) return;
              lock.current.until = now + 450;
              const r = game.purchase(id, q, `ui-${++lock.current.seq}-${now}`);
              if (r.ok) { act.sfx("buy"); act.toast(`${d.icon} ${d.name} ×${q} alındı · −${fmt(r.cost)} altın`, 1600); } else act.warn(r.message);
            }} />}>
            <Title name={d.name} note={`Stok: ${game.ingredients[id]}/${cap}`} />
            <Meta tone={deal ? "reward" : undefined} text={deal ? `🏷 Bugünün indirimi: 💰 ${fmt(unit)} / adet (normalde ${fmt(d.price)})` : `💰 ${fmt(d.price)} / adet`} />
            <Meta tone="muted" text={`Tarif: ${usedBy(id)}`} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: u * 0.8, flexWrap: "wrap" }}>
              <Pressable onPress={() => setQ(q - 1)} accessibilityRole="button" accessibilityLabel="Bir azalt" style={sq({ width: Math.max(44, u * 6) })}><Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>−</Text></Pressable>
              <Text allowFontScaling={false} style={{ minWidth: u * 5, textAlign: "center", color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>{q}</Text>
              <Pressable onPress={() => setQ(q + 1)} accessibilityRole="button" accessibilityLabel="Bir artır" style={sq({ width: Math.max(44, u * 6) })}><Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>+</Text></Pressable>
              {(game.marketDef.quantities as number[]).map((n) => <Pressable key={n} onPress={() => setQ(n)} accessibilityRole="button" accessibilityLabel={`${n} adet`} style={sq({ paddingHorizontal: u })}><Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }}>{n}</Text></Pressable>)}
            </View>
          </Card>
        );
      })}
    </>
  );
}
