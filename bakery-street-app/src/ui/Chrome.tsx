// The always-visible UI: the top bar (level, gold, quick buttons), the bottom menu on the street, the back button and the toast.
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { ASSET_MODULES } from "../generated/assetModules";
import { useRefresh, useWorld } from "../runtime/context";
import { EmojiIcon, GameIcon } from "./icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Present, useAppear } from "./kit";
import { C, FONT, fmt, fs, navHeight, TEXT, useU, TYPE } from "./theme";
import { currentTip } from "../game/tips.js";
import { MOTION } from "./motion";

const Pill = ({ children, style, u }: { children: React.ReactNode; style?: any; u: number }) => (
  <View style={[{ height: u * 7.2, borderRadius: u * 3.6, borderWidth: u * 0.45, borderColor: C.brown, backgroundColor: C.cream, flexDirection: "row", alignItems: "center", shadowColor: C.brownDark, shadowOffset: { width: 0, height: u * 0.5 }, shadowOpacity: 1, shadowRadius: 0, elevation: 3 }, style]}>{children}</View>
);

const img = (id: string) => ASSET_MODULES[`assets/icons/${id}.webp`];

/** The number shown follows the real value over ~0.45 s (time based, so it does not depend on the frame rate; only this text re-renders). */
function Rolling({ value, style }: { value: number; style: any }) {
  const [shown, setShown] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    if (cur.current === value) return;
    const from = cur.current, t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / 320);
      cur.current = k >= 1 ? value : Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3)));
      setShown(cur.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <Text allowFontScaling={false} style={style} numberOfLines={1}>{fmt(shown)}</Text>;
}

/** "+N" / "−N" that floats under a counter for a moment when its value changes (changes in quick succession add up). */
function GainPop({ value, u }: { value: number; u: number }) {
  const prev = useRef(value);
  const [pop, setPop] = useState<{ n: number } | null>(null);
  const p = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const diff = value - prev.current; prev.current = value;
    if (!diff) return;
    setPop((cur) => ({ n: (cur?.n ?? 0) + diff }));
    p.setValue(0);
    Animated.timing(p, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPop(null), 1150);
  }, [value, p]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  if (!pop) return null;
  const up = pop.n > 0;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: "100%", left: 0, right: 0, alignItems: "center", opacity: p.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [-u * 0.6, u * 2.2] }) }] }}>
      <View style={{ paddingHorizontal: u * 1.6, paddingVertical: u * 0.3, borderRadius: 99, borderWidth: u * 0.3, borderColor: up ? C.green : C.terracotta, backgroundColor: C.paper }}>
        <Text allowFontScaling={false} style={{ color: up ? C.greenDark : C.terracottaDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{up ? "+" : "−"}{fmt(Math.abs(pop.n))}</Text>
      </View>
    </Animated.View>
  );
}

/** The menu popover: fades and drops in, and out again when closed (see Present). */
function MenuPop({ u, top, children }: { u: number; top: number; children: React.ReactNode }) {
  const a = useAppear(MOTION.enter, MOTION.leave);
  const { height } = useWindowDimensions();
  return (
    <Animated.View style={{ position: "absolute", right: u * 1.6, top, width: u * 44, padding: u * 0.8, borderRadius: u * 2.6, borderWidth: u * 0.5, borderColor: C.brown, backgroundColor: C.paper, gap: u * 0.4, zIndex: 20, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: u * 1.4, shadowOffset: { width: 0, height: u * 0.6 }, elevation: 8, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-u * 1.6, 0] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) }] }}><ScrollView style={{ maxHeight: Math.max(u * 40, height - top - u * 34) }} contentContainerStyle={{ gap: u * 0.4 }} showsVerticalScrollIndicator={false}>{children}</ScrollView></Animated.View>
  );
}

/** Portrait top bar: cat-ear level badge, gold and XP counters, and a menu button (Görevler / Günlük Ödül / Ayarlar open from it). */
export function Hud({ onOpen, badges }: { onOpen: (id: "quests" | "daily" | "album" | "stats" | "photo" | "settings" | "letters" | "achievements" | "memories" | "help" | "gems" | "mastery") => void; badges: { quests: boolean; daily: boolean; letters?: boolean; achievements?: boolean; album?: boolean } }) {
  const { world, act } = useWorld();
  const { game, progression } = world, u = useU();
  useRefresh();
  const [menu, setMenu] = useState(false);
  const need = progression.xpToNext(progression.level);
  let totalXp = progression.xp;                                  // XP over all levels: the "+N" under the bar follows it, so a level-up does not look like a loss
  for (let l = 1; l < progression.level; l++) totalXp += progression.xpToNext(l) ?? 0;
  const xpAnim = useRef(new Animated.Value(progression.isMax ? 1 : progression.fraction())).current;
  const lastLevel = useRef(progression.level);
  const badgePop = useRef(new Animated.Value(1)).current;
  const coinBump = useRef(new Animated.Value(1)).current;          // the counter's coin bounces when flying coins arrive
  useEffect(() => game.on("fx", (e: any) => {
    if (e?.type !== "coinsHome") return;
    Animated.sequence([Animated.timing(coinBump, { toValue: 1.25, duration: MOTION.pop, easing: MOTION.settle, useNativeDriver: true }), Animated.spring(coinBump, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true })]).start();
  }), [game, coinBump]);
  useEffect(() => {
    const f = progression.isMax ? 1 : progression.fraction();
    if (progression.level > lastLevel.current) {                 // level-up: the bar fills up, starts over, and the badge pops
      Animated.sequence([
        Animated.timing(xpAnim, { toValue: 1, duration: MOTION.enter, useNativeDriver: false }),
        Animated.timing(xpAnim, { toValue: 0, duration: 0, useNativeDriver: false }),
        Animated.timing(xpAnim, { toValue: f, duration: MOTION.count, easing: MOTION.settle, useNativeDriver: false }),
      ]).start();
      Animated.sequence([
        Animated.timing(badgePop, { toValue: 1.4, duration: MOTION.pop, easing: MOTION.settle, useNativeDriver: true }),
        Animated.spring(badgePop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
      ]).start();
    } else Animated.timing(xpAnim, { toValue: f, duration: MOTION.count, easing: MOTION.settle, useNativeDriver: false }).start();
    lastLevel.current = progression.level;
  }, [progression.level, progression.xp, progression.isMax, xpAnim, badgePop]);   // eslint-disable-line react-hooks/exhaustive-deps
  const bh = u * 11, bw = bh * (192 / 170), mh = Math.max(44, u * 11.4);
  const entry = (id: "quests" | "daily" | "album" | "stats" | "photo" | "settings" | "letters" | "achievements" | "memories" | "help" | "gems" | "mastery", icon: string, label: string, badge: boolean) => (
    <Pressable key={id} onPress={() => { act.sfx("tap"); setMenu(false); onOpen(id); }} accessibilityLabel={label} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: u * 1.6, height: Math.max(44, u * 9.6), paddingHorizontal: u * 1.8, borderRadius: u * 2, backgroundColor: pressed ? C.vanilla : C.paper })}>
      {icon.startsWith("emoji:") ? <EmojiIcon emoji={icon.slice(6)} size={u * 6.4} /> : <GameIcon id={icon} size={u * 6.4} />}
      <Text allowFontScaling={false} style={{ flex: 1, color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading) }} numberOfLines={1}>{label}</Text>
      {badge ? <View style={{ width: u * 2.6, height: u * 2.6, borderRadius: 99, backgroundColor: C.terracotta }} /> : null}
    </Pressable>
  );
  return (
    <>
      {menu ? <Pressable onPress={() => setMenu(false)} accessibilityLabel="Menüyü kapat" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 18 }} /> : null}
      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", paddingTop: u * 1, paddingHorizontal: u * 1.6, gap: u * 1.2, zIndex: 19 }}>
        <Animated.View style={{ width: bw, height: bh, alignItems: "center", justifyContent: "center", transform: [{ scale: badgePop }] }}>
          <Image source={img("ui-badge")} style={{ position: "absolute", width: bw, height: bh, resizeMode: "contain" }} />
          <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, 2.2), marginTop: u * 0.9, lineHeight: fs(u, 2.4) }}>Lv</Text>
          <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, 4.4), lineHeight: fs(u, 4.6), marginTop: -u * 0.2 }}>{progression.level}</Text>
        </Animated.View>
        <Pill u={u} style={{ height: u * 8.4, borderRadius: u * 4.2, flex: 1, maxWidth: u * 36, paddingLeft: u * 7, paddingRight: u * 2, justifyContent: "center" }}>
          <Animated.View style={{ position: "absolute", left: -u * 1.4, transform: [{ scale: coinBump }] }}><GameIcon id="coin" size={u * 9.4} /></Animated.View>
          <Rolling value={game.gold} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading), textAlign: "center", flex: 1 }} />
          <GainPop value={game.gold} u={u} />
        </Pill>
        <Pill u={u} style={{ height: u * 8.4, borderRadius: u * 4.2, flex: 1, maxWidth: u * 36, paddingLeft: u * 7, paddingRight: u * 2, justifyContent: "center" }}>
          <GameIcon id="xp" size={u * 9.4} style={{ position: "absolute", left: -u * 1.4 }} />
          <View style={{ flex: 1, justifyContent: "center", gap: u * 0.3 }}>
            <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body), textAlign: "center" }} numberOfLines={1}>{progression.isMax ? "MAX" : `${fmt(progression.xp)}/${fmt(need)}`}</Text>
            <View style={{ height: u * 1.1, borderRadius: 99, backgroundColor: C.vanillaDark, overflow: "hidden" }}>
              <Animated.View style={{ width: xpAnim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }), height: "100%", backgroundColor: C.green }} />
            </View>
          </View>
          <GainPop value={totalXp} u={u} />
        </Pill>
        <View style={{ marginLeft: "auto" }}>
          <Pressable onPress={() => { act.sfx("tap"); setMenu((m) => !m); }} accessibilityLabel="Menü" style={({ pressed }) => ({ width: mh, height: mh, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
            <Image source={img("ui-menu")} style={{ width: mh, height: mh, resizeMode: "contain" }} />
            {badges.quests || badges.daily || badges.letters || badges.achievements || badges.album ? <View style={{ position: "absolute", right: -u * 0.4, top: -u * 0.6, width: u * 3.1, height: u * 3.1, borderRadius: 99, backgroundColor: C.terracotta, borderWidth: u * 0.3, borderColor: C.paper }} /> : null}
          </Pressable>
        </View>
      </View>
      <Present show={menu} ms={120}>
        <MenuPop u={u} top={u * 1 + mh + u * 1}>
          {entry("quests", "hud-quests", "Görevler", badges.quests)}
          {entry("daily", "hud-events", "Günlük Ödül", badges.daily)}
          {entry("letters", "emoji:💌", "Mektuplar", !!badges.letters)}
          {entry("achievements", "emoji:🏅", "Başarımlar", !!badges.achievements)}
          {entry("album", "q-explorer", "Müşteri Albümü", !!badges.album)}
          {entry("gems", "emoji:💎", `Elmas Dükkânı · ${fmt(game.player.gems ?? 0)}`, false)}
          {entry("mastery", "emoji:⭐", "Ustalık ve Personel", false)}
          {entry("memories", "emoji:📔", "Anı Defteri", false)}
          {entry("stats", "xp", "İstatistikler", false)}
          {entry("photo", "gift", "Fotoğraf Modu", false)}
          {entry("help", "emoji:❓", "Nasıl Oynanır", false)}
          {entry("settings", "hud-settings", "Ayarlar", false)}
        </MenuPop>
      </Present>
    </>
  );
}

/** About how many more sales it takes to earn `gold`, from the average of the recent sales in the ledger (0 = not enough data to say). */
function salesToGo(game: any, gold: number): number {
  const sales = ((game.ledger ?? []) as any[]).filter((e) => e.source === "sale" || e.source === "showcase").slice(0, 10);
  if (sales.length < 3) return 0;
  const avg = sales.reduce((n, e) => n + e.delta, 0) / sales.length;
  return avg > 0 ? Math.max(1, Math.ceil(gold / avg)) : 0;
}

/** A small, calm chip under the top bar: the next thing worth saving for, how far away it is. Tapping it opens the shop on that item's tab. */
export function GoalPill({ onPress }: { onPress: (tab: string) => void }) {
  const { world } = useWorld(), u = useU();
  useRefresh();
  const a = useAppear(MOTION.enter, MOTION.leave);
  const g = world.shop.nextGoal();
  const pulse = useRef(new Animated.Value(0)).current, ready0 = g.kind === "ready";
  useEffect(() => {
    if (!ready0) { pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 1400, easing: MOTION.loop, useNativeDriver: true }), Animated.timing(pulse, { toValue: 0, duration: 1400, easing: MOTION.loop, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [ready0, pulse]);
  if (!g.item) return null;
  const sales = g.kind === "save" ? salesToGo(world.game, g.missingGold) : 0;
  const ready = g.kind === "ready", tab = g.item.category;
  return (
    <Animated.View style={{ position: "absolute", left: u * 1.6, top: u * 12.8, zIndex: 17, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-u * 1.5, 0] }) }, { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] }) }] }}>
      <Pressable onPress={() => onPress(tab)} accessibilityRole="button" accessibilityLabel={`Hedef: ${g.item.name}`} style={({ pressed }) => ({ maxWidth: u * 50, minHeight: Math.max(44, u * 7.4), paddingVertical: u * 0.7, paddingHorizontal: u * 1.8, borderRadius: u * 3.2, borderWidth: u * 0.4, borderColor: ready ? C.green : C.brown, backgroundColor: C.cream, flexDirection: "row", alignItems: "center", gap: u * 1.2, transform: [{ scale: pressed ? 0.97 : 1 }], shadowColor: C.brownDark, shadowOffset: { width: 0, height: u * 0.4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 2 })}>
        <GameIcon id={ready ? "gift" : "q-target"} size={u * 4.4} />
        <View style={{ flexShrink: 1, gap: u * 0.4 }}>
          <Text allowFontScaling={false} numberOfLines={2} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{ready ? "Alınabilir: " : "Hedef: "}{g.item.name}</Text>
          <View style={{ height: u * 1, borderRadius: 99, backgroundColor: C.vanillaDark, overflow: "hidden" }}><View style={{ width: `${Math.round(g.progress * 100)}%`, height: "100%", backgroundColor: ready ? C.green : C.honey }} /></View>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: C.brown, fontFamily: FONT.regular, fontSize: fs(u, TYPE.small) }}>{g.kind === "level" ? g.text.split(": ")[1] : ready ? `${fmt(g.price)} altın` : `${fmt(g.missingGold)} altın kaldı${sales ? ` · ≈${sales} satış` : ""}`}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** The till box: money that piled up while the app was closed. One tap collects it. */
export function TillPill() {
  const { world, act } = useWorld(), u = useU();
  useRefresh();
  const a = useAppear(MOTION.enter, MOTION.leave);
  const stored = world.till.stored as number;
  if (stored <= 0) return null;
  return (
    <Animated.View style={{ position: "absolute", right: u * 1.6, top: u * 12.8, zIndex: 17, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-u * 1.5, 0] }) }] }}>
      <Pressable onPress={() => { const r = world.till.collect(); if (r.ok) { act.toast(`🪙 Kasadan +${fmt(r.gold)} altın alındı`, 2200); act.sfx("claim"); } }} accessibilityRole="button" accessibilityLabel={`Kasada ${stored} altın birikti`}
        style={({ pressed }) => ({ minHeight: Math.max(44, u * 7.4), paddingVertical: u * 0.7, paddingHorizontal: u * 1.8, borderRadius: u * 3.2, borderWidth: u * 0.4, borderColor: C.green, backgroundColor: C.cream, flexDirection: "row", alignItems: "center", gap: u * 1.2, transform: [{ scale: pressed ? 0.97 : 1 }], shadowColor: C.brownDark, shadowOffset: { width: 0, height: u * 0.4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 2 })}>
        <GameIcon id="gift" size={u * 4.4} />
        <View style={{ gap: u * 0.3 }}>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>Kasada birikti</Text>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: C.brown, fontFamily: FONT.regular, fontSize: fs(u, TYPE.small) }}>+{fmt(stored)} altın · dokun, al</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** First-steps hint for a new player, just above the bottom bar. "Kapat" switches the hints off (they can be switched on again in Ayarlar). */
export function TipBar() {
  const { world, act } = useWorld(), u = useU();
  useRefresh();
  const a = useAppear(MOTION.enter, MOTION.leave);
  const tip = world.settings.values.tips ? currentTip(world.game) : null;
  if (!tip) return null;
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: u * 2, right: u * 2, bottom: navHeight(u) + u * 1.6, zIndex: 17, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [u * 2, 0] }) }] }}>
      <View accessibilityRole="text" style={{ flexDirection: "row", alignItems: "center", gap: u * 1.4, padding: u * 1.6, borderRadius: u * 3, borderWidth: u * 0.4, borderColor: C.honeyDark, backgroundColor: C.cream, shadowColor: C.brownDark, shadowOffset: { width: 0, height: u * 0.4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 3 }}>
        <Text allowFontScaling={false} style={{ fontSize: fs(u, 4.4) }}>💡</Text>
        <Text allowFontScaling={false} style={{ flex: 1, color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) }}>{tip.text}</Text>
        <Pressable onPress={() => { world.settings.set("tips", false); act.sfx("tap"); act.toast("İpuçları kapandı (Ayarlar'dan açılır)", 2200); }} accessibilityRole="button" accessibilityLabel="İpuçlarını kapat"
          style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: u * 1.2, borderRadius: u * 2, backgroundColor: pressed ? C.vanilla : C.paper, borderWidth: u * 0.3, borderColor: C.brown })}>
          <Text allowFontScaling={false} style={{ color: C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>Kapat</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

/** Coins that fly from the register (screen point given by the scene) up to the gold counter, then make the counter's coin bounce. */
export function CoinFlights() {
  const { world } = useWorld(), u = useU(), insets = useSafeAreaInsets();
  const [flights, setFlights] = useState<{ id: number; x: number; y: number; big?: boolean }[]>([]);
  const seq = useRef(0);
  useEffect(() => world.game.on("fx", (e: any) => {
    if (e?.type !== "coins" || !e.at) return;
    setFlights((f) => (f.length > 6 ? f : [...f, { id: ++seq.current, x: e.at.x, y: e.at.y, big: !!e.big }]));
  }), [world]);
  const target = { x: insets.left + u * 1.6 + u * 11 * (192 / 170) + u * 1.2 + u * 2.4, y: insets.top + u * 1 + u * 4.2 };     // the coin of the gold pill in the top bar
  return (
    <>
      {flights.map((f) => <Flight key={f.id} from={f} to={target} size={u * 5} count={f.big ? 7 : 3} onDone={() => { setFlights((l) => l.filter((x) => x.id !== f.id)); world.game.emit("fx", { type: "coinsHome" }); }} />)}
    </>
  );
}

function Flight({ from, to, size, count = 3, onDone }: { from: { x: number; y: number }; to: { x: number; y: number }; size: number; count?: number; onDone: () => void }) {
  const ts = useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;
  useEffect(() => {
    const a = Animated.stagger(90, ts.map((t) => Animated.timing(t, { toValue: 1, duration: 820, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })));
    a.start(({ finished }) => { if (finished) onDone(); });
    return () => a.stop();
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const burst = count > 3;                                 // a reward: the coins burst out of the middle, then fly to the counter
  const top = Math.max(to.y + size * 0.5, Math.min(from.y, to.y) - size * 3);
  return (
    <>
      {ts.map((t, i) => (
        <Animated.View key={i} pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, zIndex: 25, opacity: t.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateX: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [from.x - size / 2, from.x - size / 2 + (i - (ts.length - 1) / 2) * size * (ts.length > 3 ? 0.9 : 0.3), to.x - size / 2] }) },
            { translateY: burst ? t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [from.y - size / 2, from.y - size * 2.5 - (i % 2) * size, to.y - size / 2] }) : t.interpolate({ inputRange: [0, 0.45, 1], outputRange: [from.y - size / 2, top, to.y - size / 2] }) },
            { scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.8, 1.1, 0.6] }) }] }}>
          <GameIcon id="coin" size={size} />
        </Animated.View>
      ))}
    </>
  );
}

export type NavId = "cafe" | "town" | "explore" | "market" | "quests";

/** Fixed bottom navigation: Fırın & Kafe, Kasaba, Keşif, Mağaza (picture buttons, the active one gets the cat-ear frame). Reaches the screen's bottom edge, home indicator included. */
export function Nav({ active, onSelect, exploreBadge, questBadge = false }: { active: NavId | null; onSelect: (id: NavId) => void; exploreBadge: boolean; questBadge?: boolean }) {
  const u = useU();
  const insets = useSafeAreaInsets();
  const H = Math.max(52, u * 14), s = H / 195;                         // the active picture is 195 units tall; the plain one 152, so both buttons have the same body size
  const btn = (id: NavId, label: string) => {
    const on = active === id, w = on ? (id === "cafe" ? 229 : 223) : 214, h = on ? (id === "quests" ? 194 : 195) : 152;
    return (
      <Pressable key={id} onPress={() => onSelect(id)} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ flex: 1, alignItems: "center", justifyContent: "flex-end", transform: [{ translateY: pressed ? u * 0.3 : 0 }, { scale: pressed ? 0.94 : 1 }] })}>
        <View style={{ height: H, justifyContent: "flex-end" }}>
          <Image source={img(on ? `ui-nav-${id}-on` : `ui-nav-${id}`)} style={{ width: w * s, height: h * s, resizeMode: "contain" }} />
          {(id === "explore" && exploreBadge) || (id === "quests" && questBadge) ? <View style={{ position: "absolute", right: -u * 0.4, top: on ? u * 1.4 : u * 3.6, width: u * 3.1, height: u * 3.1, borderRadius: 99, backgroundColor: C.terracotta, borderWidth: u * 0.3, borderColor: C.paper }} /> : null}
        </View>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: on ? C.brownDark : C.brown, fontFamily: FONT.bold, fontSize: fs(u, TYPE.body) / TEXT.k, marginTop: u * 0.3 }}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: -insets.left, right: -insets.right, bottom: -insets.bottom, paddingBottom: insets.bottom + u * 0.8, paddingTop: u * 0.8, paddingHorizontal: u * 1 + Math.max(insets.left, insets.right), flexDirection: "row", gap: u * 0.4, backgroundColor: C.cream, borderTopWidth: u * 0.5, borderTopColor: C.brown, alignItems: "flex-end" }}>
      {btn("cafe", "Fırın & Kafe")}
      {btn("town", "Kasaba")}
      {btn("explore", "Keşif")}
      {btn("market", "Mağaza")}
      {btn("quests", "Görevler")}
    </View>
  );
}

export function Toast({ text, seq }: { text: string; seq: number }) {
  const u = useU();
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {                                                      // every new message drops in softly; the last one fades away
    const a = text ? (o.setValue(0.4), Animated.timing(o, { toValue: 1, duration: MOTION.enter, easing: MOTION.arrive, useNativeDriver: true })) : Animated.timing(o, { toValue: 0, duration: MOTION.leave, easing: MOTION.depart, useNativeDriver: true });
    a.start(); return () => a.stop();
  }, [text, seq, o]);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: u * 23, alignSelf: "center", opacity: o, transform: [{ translateY: o.interpolate({ inputRange: [0, 1], outputRange: [-u * 2, 0] }) }, { scale: o.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }], maxWidth: "90%", paddingHorizontal: u * 3.6, paddingVertical: u * 1.6, borderRadius: u * 3, borderWidth: u * 0.5, borderColor: C.brown, backgroundColor: C.cream, zIndex: 30 }}>
      <Text allowFontScaling={false} style={{ color: C.brownDark, fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading), textAlign: "center" }}>{text}</Text>
    </Animated.View>
  );
}
