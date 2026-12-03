// Cats & Bakery: the native app. Scenes are drawn with Skia (src/scene, src/engine); everything else is React Native (src/ui).
import { useFonts } from "expo-font";
import { Nunito_700Bold } from "@expo-google-fonts/nunito/700Bold";
import { Nunito_800ExtraBold } from "@expo-google-fonts/nunito/800ExtraBold";
import * as ScreenOrientation from "expo-screen-orientation";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Animated, BackHandler, Image, PixelRatio, useWindowDimensions, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { AREAS } from "./src/scene/interior-layout.js";
import { loadAssets } from "./src/assets.js";
import { loadFonts } from "./src/engine/fonts";
import { Feedback } from "./src/runtime/feedback";
import { WorldProvider, useRefresh, type Actions } from "./src/runtime/context";
import { GameView } from "./src/runtime/GameView";
import { NativeStorage } from "./src/runtime/storage";
import { initAds } from "./src/runtime/ads";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { mark } from "./src/runtime/startup";
import { createWorld, type SceneId, type World } from "./src/runtime/world";
import { CoinFlights, GoalPill, Hud, Nav, TillPill, TipBar, Toast, type NavId } from "./src/ui/Chrome";
import { CafePanel } from "./src/ui/CafePanel";
import { Present } from "./src/ui/kit";
import { MOTION } from "./src/ui/motion";
import { PanelBoundary, StageCard, saleNotes } from "./src/ui/Celebration";
import { GuideCard, GazettePanel, GemShopPanel, MasteryPanel, ProjectsPanel, RescuePanel } from "./src/ui/MetaPanels";
import { AchievementsPanel, HelpPanel, LettersPanel, MemoriesPanel, summaryLines } from "./src/ui/LifePanels";
import { KitchenPanel } from "./src/ui/KitchenPanel";
import { askPermission, clearReminders, scheduleReminders } from "./src/runtime/notify";
import { ExploreBoardPanel, useBoardTop } from "./src/ui/ExploreBoard";
import { MarketPanel } from "./src/ui/MarketPanel";
import { ShopPanel, type ShopTab } from "./src/ui/ShopPanel";
import { AlbumPanel, StatsPanel } from "./src/ui/Collection";
import { DailyPanel, ExplorePanel, QuestPanel, ResearchPanel, SettingsPanel, TownPanel, formatReward } from "./src/ui/Overlays";
import { C, FONT, fmt, fs, TEXT, useU } from "./src/ui/theme";


/** Start-up diagnostics: any error (also in render or outside React) is shown on screen instead of leaving the splash screen forever. */
let reportCrash: (m: string) => void = () => {};
/** Start-up breadcrumb: the step the app is in, written before each step and set to "ok" once the game has run a few seconds.
 *  If the phone closes the app during start-up (a native crash the JS code cannot catch), the next start shows where it stopped. */
const BOOT = "firin-kafe:boot", LAST_ERROR = "firin-kafe:lastError";
const crumb = (s: string) => AsyncStorage.setItem(BOOT, s).catch(() => {});
try {
  const EU = (globalThis as any).ErrorUtils;
  const prev = EU?.getGlobalHandler?.();
  EU?.setGlobalHandler?.((e: any, fatal?: boolean) => {
    const msg = `${fatal ? "Hata" : "Uyarı"}: ${String(e?.message ?? e)}\n${String(e?.stack ?? "").split("\n").slice(0, 6).join("\n")}`;
    reportCrash(msg);
    AsyncStorage.setItem(LAST_ERROR, msg.slice(0, 1500)).catch(() => {});
    if (__DEV__ || !fatal) prev?.(e, fatal);               // a release build shows the error on screen instead of closing the app
  });
} catch { /* ignore */ }

class Boundary extends React.Component<{ children: React.ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  componentDidCatch() { SplashScreen.hideAsync().catch(() => {}); }
  static getDerivedStateFromError(e: any) { return { err: `${String(e?.message ?? e)}\n${String(e?.stack ?? "").split("\n").slice(0, 6).join("\n")}` }; }
  render() { return this.state.err ? <View style={styles.center}><Text allowFontScaling={false} style={styles.msg}>Oyun çöktü.{"\n"}{this.state.err}</Text></View> : this.props.children; }
}

const LOGO = require("./assets/splash-icon.png");

/** The loading screen: the same logo as the splash screen, a filling bar and the current step (so a slow start shows where it is). */
function Loading({ progress, stage }: { progress: number; stage: string }) {
  const bar = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(bar, { toValue: progress, duration: MOTION.count, easing: MOTION.settle, useNativeDriver: false }).start(); }, [progress, bar]);
  return (
    <View style={styles.center}>
      <Image source={LOGO} style={{ width: 200, height: 200, resizeMode: "contain" }} />
      <View style={{ width: 220, height: 14, borderRadius: 7, marginTop: 28, backgroundColor: "rgba(245,230,200,0.18)", overflow: "hidden" }}>
        <Animated.View style={{ height: "100%", borderRadius: 7, backgroundColor: "#C99A61", width: bar.interpolate({ inputRange: [0, 1], outputRange: ["4%", "100%"] }) }} />
      </View>
      <Text allowFontScaling={false} style={[styles.msg, { fontSize: 14, marginTop: 12, opacity: 0.75 }]}>{Math.round(progress * 100)}% · {stage}</Text>
    </View>
  );
}

export default function Root() { return <Boundary><App /></Boundary>; }

function App() {
  const [fontsReady] = useFonts({ Nunito_700Bold, Nunito_800ExtraBold });
  const [world, setWorld] = useState<World | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const storage = useRef(new NativeStorage());
  const startupProblems = useRef<string[]>([]);

  const [stage, setStage] = useState("başlıyor");
  const [prevBoot, setPrevBoot] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);      // the last start stopped here (a crash): ask how to start this time
  const started = useRef(false);

  /** The start-up itself. mode "careful" writes down every single picture before decoding it (slower, but shows exactly where a crash
   *  happens); "noart" starts without pictures (the scenes draw their simple fallbacks) to tell a picture problem from anything else. */
  const start = useCallback((mode: "normal" | "careful" | "noart") => {
    if (started.current) return; started.current = true;
    setRecovery(null);
    (async () => {
      try {
        setStage("kayıt okunuyor"); await crumb("kayıt okunuyor"); await storage.current.hydrate(); mark("kayıt");
        setStage("yazı tipi"); await crumb("yazı tipi"); await loadFonts(); mark("yazı tipi");
        if (mode !== "noart") {
          setStage("resimler"); await crumb("resimler");
          await loadAssets({
            onProgress: (d: number, t: number, key?: string) => { setProgress(d / t); if (mode === "normal" && key && d % 10 === 0) crumb(`resimler ${d}/${t} (${key})`); },
            ...(mode === "careful" ? { serial: true, onBefore: (key: string, i: number, t: number) => crumb(`resim ${i}/${t}: ${key}`) } : {}),
          });
          mark("resimler");
        }
        setStage("oyun kuruluyor"); await crumb("oyun kuruluyor");
        const w = createWorld(storage.current, (m) => startupProblems.current.push(m));
        await crumb("oyun ekranı çiziliyor");
        setTimeout(() => crumb("ok"), 8000);                   // the game ran for a while: the next start is a normal one
        if (Platform.OS === "web") (window as any).__world = w;   // development screenshots only
        mark("oyun kuruluyor");
        setWorld(w);
        setTimeout(() => { void initAds(); }, 3000);           // the ad SDK starts after the game is on screen (never slows the start)
      } catch (e) { setError(String(e)); }
      finally { SplashScreen.hideAsync().catch(() => {}); }
    })();
  }, []);

  useEffect(() => {
    reportCrash = (m) => setError(m);
    SplashScreen.hideAsync().catch(() => {});                  // the loading text (with its stage) is shown at once, never a frozen splash
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    (async () => {
      const before = await AsyncStorage.getItem(BOOT).catch(() => null), lastErr = await AsyncStorage.getItem(LAST_ERROR).catch(() => null);
      if (lastErr) { startupProblems.current.push(`Son hata: ${lastErr.split("\n")[0]}`); AsyncStorage.removeItem(LAST_ERROR).catch(() => {}); }
      if (before && before !== "ok") { setPrevBoot(before); setRecovery(before); return; }     // the last start crashed: let the player choose
      start("normal");
    })();
  }, [start]);

  if (recovery) return (
    <View style={styles.center}>
      <Image source={LOGO} style={{ width: 120, height: 120, resizeMode: "contain" }} />
      <Text allowFontScaling={false} style={[styles.msg, { marginTop: 16, paddingHorizontal: 24 }]}>{"Oyun geçen sefer beklenmedik şekilde kapandı."}</Text>
      <Text allowFontScaling={false} selectable style={[styles.msg, { fontSize: 15, marginTop: 10, paddingHorizontal: 24, opacity: 0.85 }]}>{`(${recovery})`}</Text>
      <Text allowFontScaling={false} style={[styles.msg, { fontSize: 13, marginTop: 10, paddingHorizontal: 28, opacity: 0.7 }]}>{"Kaydın güvende. Aşağıdan tekrar başlatabilirsin. Sorun sürerse bu ekranın görüntüsünü support@karagozstudios.com adresine gönder."}</Text>
      {([["careful", "Tekrar dene"], ["noart", "Basit görünümle aç"]] as const).map(([m, label]) => (
        <Pressable key={m} onPress={() => start(m)} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ marginTop: 14, minWidth: 240, paddingVertical: 14, paddingHorizontal: 20, borderRadius: 14, backgroundColor: pressed ? "#B4874F" : "#C99A61", alignItems: "center" })}>
          <Text allowFontScaling={false} style={{ color: "#2E1D10", fontSize: 16, fontWeight: "700" }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
  if (error) return <View style={styles.center}><Text allowFontScaling={false} style={styles.msg}>Oyun yüklenemedi.{"\n"}{error}</Text></View>;
  if (!world || !fontsReady) return <Loading progress={progress} stage={prevBoot ? `${stage}\n(önceki açılış şurada kaldı: ${prevBoot})` : stage} />;
  return (
    <SafeAreaProvider>
      <StatusBar hidden />
      <Shell world={world} storage={storage.current} problems={startupProblems.current} />
    </SafeAreaProvider>
  );
}

type Overlay = "quests" | "daily" | "album" | "stats" | "photo" | "settings" | "town" | "shop" | "letters" | "achievements" | "memories" | "help" | "kitchen" | "gems" | "mastery" | "projects" | "rescue" | "gazette";

function Shell({ world, storage, problems }: { world: World; storage: NativeStorage; problems: string[] }) {
  TEXT.k = world.settings.values.bigText ? 1.15 : 1;                     // Ayarlar › Büyük yazı
  const [, setTextBump] = useState(0);
  useEffect(() => { world.settings.on((name: string) => { if (name === "bigText") { TEXT.k = world.settings.values.bigText ? 1.15 : 1; setTextBump((n) => n + 1); } }); }, [world]);
  const insets = useSafeAreaInsets();
  const feedback = useMemo(() => new Feedback(world.settings), [world]);
  const { width: winW, height: winH } = useWindowDimensions(), isPortrait = winH >= winW;
  const winRef = useRef({ w: winW, h: winH }); winRef.current = { w: winW, h: winH };
  const rewardCoins = useCallback(() => { const { w, h } = winRef.current; world.game.emit("fx", { type: "coins", at: { x: w / 2, y: h * 0.5 }, big: true }); }, [world]);   // a collected reward: a shower of coins flies from the middle of the screen to the gold counter
  const boardTop = useBoardTop();
  useEffect(() => { (world.scenes.explore as any).topPx = boardTop; }, [world, boardTop]);   // the Keşif board starts right under the top bar
  useEffect(() => {                                       // graphics and hint settings reach the cafe scene (now and whenever they change)
    const apply = () => { const sc = world.scenes.interior as any; sc.lowFx = !!world.settings.values.lowfx; sc.tipsOn = !!world.settings.values.tips; };
    apply(); world.settings.on(apply);
  }, [world]);
  const [sceneId, setSceneId] = useState<SceneId>("interior");
  const [panel, setPanel] = useState<{ id: string; side: "left" | "right" } | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [shopReq, setShopReq] = useState<{ tab: ShopTab; n: number }>({ tab: "goal", n: 0 });
  const [peeking, setPeeking] = useState(false);          // the shop sheet is tucked away for a moment so a new piece can be seen in the café
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toast, setToast] = useState({ text: "", seq: 0 });
  const notifyAsked = useRef(false);
  const [celebrate, setCelebrate] = useState<{ icon: string; title: string; lines: string[] } | null>(null);   // stage reached: a short celebration card
  const [saveWarn, setSaveWarn] = useState<string | null>(problems[problems.length - 1] ?? null);
  const [exploreSel, setExploreSel] = useState<string | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const switching = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sceneRef = useRef<SceneId>("interior");
  sceneRef.current = sceneId;
  const game = world.game;
  useEffect(() => { world.cafe.setActive(true); world.scenes.interior.snap(); }, [world]);          // the game starts in the cafe

  const showToast = useCallback((text: string, ms = 1800) => {
    setToast((t) => ({ text, seq: t.seq + 1 }));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast((t) => ({ text: "", seq: t.seq + 1 })), ms);
  }, []);
  const failPanel = useCallback(() => { setOverlay(null); setPanel(null); showToast("Bu ekran açılamadı; oyun devam ediyor.", 3000); }, [showToast]);
  const warn = useCallback((text: string, ms = 2400) => { showToast(text, ms); feedback.sfx("error"); feedback.buzz([40, 30, 40]); }, [showToast, feedback]);

  const go = useCallback((id: SceneId) => {
    if (switching.current || sceneRef.current === id) return;
    switching.current = true;
    Animated.timing(fade, { toValue: 1, duration: MOTION.scene, easing: MOTION.settle, useNativeDriver: true }).start(() => {
      setPanel(null); setOverlay(null);
      world.cafe.setActive(id === "interior");               // customers only run while the cafe is open
      world.scenes.interior.select(null);
      setSceneId(id);
      Animated.timing(fade, { toValue: 0, duration: MOTION.scene, easing: MOTION.settle, useNativeDriver: true }).start(() => { switching.current = false; });
    });
  }, [fade, world]);

  const peek = useCallback((ms = 2600) => {
    setPeeking(true);
    if (peekTimer.current) clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeeking(false), ms);
  }, []);
  useEffect(() => () => { if (peekTimer.current) clearTimeout(peekTimer.current); }, []);

  const act: Actions = useMemo(() => ({
    toast: showToast, warn,
    sfx: (n) => feedback.sfx(n), buzz: (p) => feedback.buzz(p),
    go,
    openOverlay: (id) => { setPeeking(false); setOverlay((cur) => (id === cur ? null : id)); },
    openShop: (tab = "goal") => {
      const open = () => { setPanel(null); world.scenes.interior.select(null); setPeeking(false); setShopReq((r) => ({ tab: tab as ShopTab, n: r.n + 1 })); setOverlay("shop"); };
      if (sceneRef.current === "interior") open(); else { go("interior"); setTimeout(open, 520); }       // the shop opens over the café
    },
    peek,
    closePanel: () => { setPanel(null); world.scenes.interior.select(null); },
  }), [showToast, warn, feedback, go, world, peek]);

  // ---- game events: toasts, sounds, vibration ---------------------------------------------------------------------------------------
  useEffect(() => {
    const offs: any[] = [];
    offs.push(game.on("change", (e: any) => {
      switch (e?.type) {
        case "sell": case "sale": feedback.sfx("coin"); break;                 // no vibration for every sale: only for things the player did or earned
        case "buy": feedback.sfx("buy"); break;
        case "upgrade": feedback.sfx("claim"); feedback.buzz([30, 40, 30]); break;
        case "quest": case "daily": case "goal": case "till": case "achievement": case "order": feedback.sfx("claim"); feedback.buzz(40); rewardCoins(); break;
        case "queue": feedback.sfx("tap"); break;
        case "complete": feedback.sfx("done"); break;
        case "start":
          feedback.sfx("tap");
          if (world.settings.values.notify && game.stats.soldTotal >= 3 && !notifyAsked.current) {           // asked once, after the first few sales (not at the very start)
            notifyAsked.current = true;
            try { if (!storage.getItem("bakery-street:notify-asked")) { storage.setItem("bakery-street:notify-asked", "1"); void askPermission(); } } catch { /* ignore */ }
          }
          break;
        default: break;
      }
    }));
    // a calm cafe: an ordinary sale needs no message (the coins fly to the counter and the "+N" shows on it); only a sale with a bonus says why it paid more
    offs.push(game.on("customer", (e: any) => { if (e?.type === "leave" && e.income && e.bonus?.pct >= 0.1) showToast(`+${fmt(e.income)} altın${saleNotes(e)}`, 1600); }));
    offs.push(game.on("album", (e: any) => showToast(e.completed ? `📖 Müşteri albümü tamamlandı! +${fmt(e.gold)} altın` : `📖 Yeni müşteri: ${world.album.nameOf(e.look)} · +${fmt(e.gold)} altın`, 2600)));
    offs.push(game.on("collection", () => rewardCoins()));
    offs.push(game.on("letter", (l: any) => { if (!l.quiet && l.from !== "Gizemli Eleştirmen") showToast(`💌 ${l.from} sana bir mektup bıraktı${l.gift ? " (içinde küçük bir hediye var)" : ""} — Menü › Mektuplar`, 3200); }));
    offs.push(game.on("friend", (e: any) => { showToast(`💛 ${world.album.nameOf(e.look)} ile dostluğun büyüdü: ${"♥".repeat(e.hearts)}${"♡".repeat(5 - e.hearts)}`, 3000); feedback.sfx("claim"); rewardCoins(); }));
    offs.push(game.on("branch", ({ count }: any) => setCelebrate({ icon: "🏡", title: `${count}. şube açıldı!`, lines: ["Yeni bir kafe, aynı dostlar.", `Her satış artık kalıcı +%${Math.round(world.branch.bonus() * 100)}.`, "Dekorasyonun ve müşterilerinle dostluğun seninle geldi."] })));
    let chefToastAt = 0;
    offs.push(game.on("chef", () => { const now = Date.now(); if (now - chefToastAt > 60_000) { chefToastAt = now; showToast("👨‍🍳 Usta Şef siparişleri pişiriyor", 1400); } }));   // at most once a minute
    offs.push(game.on("popularity", ({ title, up }: any) => {
      if (up) { setCelebrate((prev) => prev ?? { icon: "🌟", title: `Kafen artık "${title.name}"!`, lines: ["Mutlu müşteriler kafeni herkese anlatıyor.", `Müşteriler %${Math.round(title.arrival * 100)} daha sık gelecek.`] }); feedback.sfx("claim"); feedback.buzz([40, 40, 80]); }
      else showToast(`Popülerlik biraz düştü: ${title.name}. Müşterileri bekletmemeye çalış.`, 2600);
    }));
    offs.push(game.on("secret", ({ def }: any) => setCelebrate((prev) => prev ?? { icon: def.icon, title: `Gizli tarif: ${def.name}!`, lines: ["Kendi karışımınla yeni bir tarif buldun.", "Artık müşteriler de bunu isteyebilir."] })));
    offs.push(game.on("rescue", (e: any) => {                 // the Market saved: back to the square to see the boards come off, then Nine's thanks
      setOverlay(null); setPanel(null); go("town"); feedback.sfx("claim"); feedback.buzz([40, 40, 80]);
      const gift = Object.entries(e.gift.ingredients).map(([id, n]: any) => `${(game.ingredientsDef as any)[id]?.icon ?? ""} ${n}`).join("  ");
      setTimeout(() => setCelebrate((prev) => prev ?? { icon: "🛒", title: "Market kurtarıldı!", lines: ["Fındık Nine: \"Kapımın çanı yeniden çalıyor. Bunu hiç unutmayacağım.\"", `Hediye sepeti: ${gift}  💎 ${e.gift.gems}`, "Kasaba uyanıyor. Malzemeler artık Market'ten gelir."] }), 2600);
    }));
    offs.push(game.on("change", (e: any) => {                 // Nine's letter arrives right after the very first sale (once)
      const r = world.rescue;
      if (e?.type === "sale" && r && !r.shown && !r.read && !r.done && !r.touring) { r.shown = true; setTimeout(() => setOverlay((cur) => cur ?? "rescue"), 1600); }
    }));
    offs.push(game.on("townGrow", (e: any) => { setCelebrate((prev) => prev ?? { icon: "🏡", title: e.stars ? `Kasaba bir yıldız daha kazandı!` : `Kasaba büyüyor: ${e.stage.name}`, lines: [e.stage.text, e.stars ? `${e.stars}★ · Kasaba seninle büyümeye devam ediyor.` : "Meydana yeni sakinler geldi. Kasaba Gazetesi'nde bugünün haberleri var."] }); feedback.sfx("claim"); feedback.buzz([40, 40, 80]); }));
    offs.push(game.on("chapter", (e: any) => { setCelebrate((prev) => prev ?? { icon: "📖", title: `Bölüm ${e.chapter.id} bitti!`, lines: [e.chapter.title, e.chapter.letter, `Ödül: +${fmt(e.chapter.gold)} altın · +${e.chapter.gems} 💎`] }); feedback.sfx("claim"); feedback.buzz([40, 40, 80]); rewardCoins(); }));
    offs.push(game.on("project", (e: any) => { setOverlay(null); setPanel(null); go("town"); showToast(`${e.def.icon} ${e.def.done} Kalıcı bonus: ${e.def.bonusText}`, 4200); feedback.sfx("claim"); feedback.buzz([40, 40, 80]); }));   // the square itself shows the repair
    offs.push(game.on("staffLevel", (e: any) => { showToast(`${e.who === "waiter" ? "🐱 Garson Kedi" : "👩‍🍳 Fırıncı Kedi"} ${e.level}. seviyeye yükseldi!`, 2600); }));
    offs.push(game.on("critic", (e: any) => { setCelebrate((prev) => prev ?? { icon: "🎩", title: "Gizemli eleştirmendi!", lines: [e.fast ? "Hızlı ve sıcak servisine bayıldı." : "Lezzetini çok beğendi.", `Ödül: +${fmt(e.gold)} altın${e.gems ? ` · +${e.gems} 💎` : ""}`, "Yorumu Mektuplar'da."] }); feedback.sfx("claim"); feedback.buzz([40, 40, 80]); rewardCoins(); }));
    offs.push(game.on("album", (e: any) => { if (e.gold) rewardCoins(); }));
    offs.push(game.on("collection", (e: any) => { showToast(`🏅 Koleksiyon: ${e.group}${e.kind === "max" ? " (hepsi en üst seviyede)" : " tamamlandı"} · +${fmt(e.reward.gold)} altın`, 3400); feedback.sfx("claim"); feedback.buzz([40, 40, 80]); }));
    offs.push(game.on("goalComplete", ({ goal }: any) => showToast(`🎯 Günlük hedef tamamlandı: ${goal.name} — Görevler'den ödülünü al`, 3000)));
    // (a finished product needs no message either: the "+1" rises from the machine and the stock shows on the showcase)
    offs.push(game.on("achievementComplete", ({ achievement }: any) => showToast(`🏅 Başarım: ${achievement.name} — Menü › Başarımlar'dan ödülünü al`, 3200)));
    offs.push(game.on("questComplete", ({ quest }: any) => showToast(`🎯 Görev tamamlandı: ${quest.name} — Görevler'den ödülünü al`, 3000)));
    offs.push(game.on("stage", ({ stage }: any) => { const next = world.shop.nextStage(); setCelebrate({ icon: "🏆", title: `Aşama ${stage.id}: ${stage.name}`, lines: ["Kafen büyüdü, yeni bir görünüme kavuştu!", ...(stage.reward?.gold ? [`Ödül: 💰 ${fmt(stage.reward.gold)} altın`] : []), next ? `Sıradaki aşama: ${next.name}` : "En yüksek aşamaya ulaştın!"] }); feedback.sfx("claim"); feedback.buzz([40, 40, 80]); }));
    offs.push(game.on("shop", () => feedback.sfx("buy")));
    offs.push(game.on("exploreReady", ({ region }: any) => { showToast(`🎁 ${region.name} keşfi tamamlandı — ödülünü al!`, 4000); feedback.sfx("done"); feedback.buzz(40); }));
    let levelUps: any[] = [];                                // one action can pass several levels: show a single summary
    offs.push(game.on("levelUp", (e: any) => {
      if (!levelUps.length) queueMicrotask(() => {
        const list = levelUps; levelUps = [];
        const reward: any = { gold: 0, ingredients: {} };
        for (const l of list) { reward.gold += l.reward.gold ?? 0; for (const [k, v] of Object.entries(l.reward.ingredients ?? {})) reward.ingredients[k] = (reward.ingredients[k] ?? 0) + (v as number); }
        const parts: string[] = [];
        if (reward.gold) parts.push(`+${fmt(reward.gold)} altın`);
        for (const [k, v] of Object.entries(reward.ingredients)) parts.push(`${game.ingredientsDef[k]?.icon ?? ""} ×${v}`);
        const title = list.length > 1 ? `Seviye ${list[0].level}–${list[list.length - 1].level}` : `Seviye ${list[0].level}`;
        const levels = list.map((l: any) => l.level), fresh = (world.shop.items as any[]).filter((d) => d.category !== "ingredients" && levels.includes(world.shop.minLevelOf(d)));     // what these levels open in the shop
        if (fresh.length) setCelebrate((prev) => prev ?? { icon: "⭐", title: `${title}!`, lines: [`Ödül: ${parts.join("  ")}`, `Mağaza'da yeni: ${fresh.slice(0, 4).map((d) => d.name).join(", ")}${fresh.length > 4 ? ` ve ${fresh.length - 4} tane daha` : ""}`] });
        else showToast(`⭐ ${title}! Ödül: ${parts.join("  ")}`, 3800);
        feedback.sfx("claim"); feedback.buzz([40, 40, 80]);
      });
      levelUps.push(e);
    }));
    return () => offs.forEach((o) => o?.());
  }, [game, feedback, showToast, world, go]);

  useEffect(() => {
    feedback.init();
    let awayAt = 0;
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") { if (!awayAt) awayAt = Date.now(); world.saves.save(); void storage.flush(); if (world.settings.values.notify) void scheduleReminders(world.game); return; }
      void clearReminders();
      const away = awayAt ? Date.now() - awayAt : 0; awayAt = 0;
      if (away < 60_000) return;                               // back after a while: what happened meanwhile, in one line
      const done: Record<string, number> = {};
      const off = world.game.on("complete", ({ product }: any) => { done[product] = (done[product] ?? 0) + 1; });
      world.game.tick(); off();
      const till = world.till.settle();
      const parts = [...Object.entries(done).map(([id, n]) => `${world.game.productsDef[id].icon}×${n}`), ...(till > 0 ? [`kasada +${fmt(world.till.stored)} altın`] : [])];
      if (parts.length) showToast(`Sen yokken: ${parts.join(" · ")}`, 3600);
      if (world.daily.status().canClaim) setOverlay((o) => o ?? "daily");
      showSummary();
    });
    if (world.loadResult.summary && world.loadResult.status === "loaded") showToast(`Sen yokken hazırlananlar: ${world.loadResult.summary}`, 4200);
    if (world.daily.status().canClaim) setOverlay("daily");  // first visit of the day: offer the daily reward
    showSummary();
    return () => sub.remove();
  }, [feedback, storage, world, showToast]);

  // Android back button: close the open panel, then go back to the street, otherwise leave the app as usual
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (overlay) { setOverlay(null); return true; }
      if (panel) { act.closePanel(); return true; }
      if (sceneRef.current !== "interior") { go("interior"); return true; }
      return false;
    });
    return () => sub.remove();
  }, [overlay, panel, act, go]);

  const reset = useCallback(() => {
    const r = world.saves.reset({ confirmed: true });
    if (!r.ok) { warn(r.message, 4500); return; }
    world.scenes.interior.snap();
    setOverlay(null);
    showToast(r.warning ? `İlerleme sıfırlandı. ${r.warning}` : "İlerleme sıfırlandı. Eski kayıt yedeklendi.", 3800);
  }, [world, warn, showToast]);

  /** The first visit of a new day: a short, warm card about the day before (once). */
  const showSummary = () => {
    world.life?.rollDay();
    const sum = world.life?.takeSummary();
    if (sum) setCelebrate((prev) => prev ?? { icon: "🌙", title: "Dün kafende", lines: summaryLines(world, sum) });
  };

  const petted = () => {                                     // a cat was petted: the first few a day pay a little
    const r = world.life.pet();
    feedback.buzz(12);
    if (r.gold) showToast(`🐾 Mırr… +${r.gold} altın${r.left ? "" : " · bugünlük sevgi ödülleri bitti, sevmeye devam edebilirsin"}`, 1600);
  };

  // ---- taps on the scene ------------------------------------------------------------------------------------------------------------
  const onPress = useCallback((scene: any, p: { x: number; y: number }, down: boolean) => {
    feedback.init();
    if (down) { scene.press(true, p.x, p.y); return; }
    scene.press(false, p.x, p.y);
    if (switching.current) return;
    const hit = scene.hitTest(p.x, p.y);
    const id = sceneRef.current;
    if (id === "town") {
      const target: Record<string, SceneId> = { bakery: "interior", market: "market", bookshop: "bookshop" };
      if (!hit) return;
      scene.tapBuilding(hit); feedback.sfx("tap");
      if (hit.startsWith("cat:")) { petted(); return; }
      const later = (fn: () => void) => setTimeout(fn, 220);    // the tapped piece glows first; a panel opening under the finger also cannot catch the same tap
      if (hit === "market" && !world.town.isOpen("market") && world.rescue) { later(() => setOverlay("rescue")); return; }   // the shut Market: Fındık Nine's story
      if (target[hit]) { if (world.town.isOpen(hit)) later(() => go(target[hit])); else later(() => setOverlay("town")); }   // a building that is not open yet: the town panel says what it needs and opens it
      else if (hit.startsWith("ruin:")) { if (world.meta) world.meta.focus = hit.slice(5); later(() => setOverlay("projects")); }   // a run-down corner: its repair
      else if (hit === "daily") later(() => setOverlay("daily"));
      else if (hit === "quests") later(() => setOverlay("quests"));
      else if (hit === "board") later(() => setOverlay("gazette"));     // the notice board: today's Kasaba Gazetesi
      else if (hit === "map") later(() => go("explore"));
      else if (hit === "flowers") later(() => act.openShop("decor"));   // the flower beds lead to the café's decoration
    } else if (id === "street") {
      const target: Record<string, SceneId> = { bakery: "interior", market: "market", bookshop: "bookshop" };
      if (hit && target[hit]) { scene.tapBuilding(hit, p.x, p.y); setTimeout(() => go(target[hit]), 260); }
    } else if (id === "explore") {
      if (hit) { scene.selected = hit; setExploreSel(hit); }
    } else if (id === "interior") {
      if (!hit) { act.closePanel(); }
      else if (hit === "pamuk") {                                  // the café cat: fed when hungry, petted otherwise
        if (world.life.pamukHungry()) { const r = world.life.feedPamuk(); if (r.ok) { feedback.sfx("claim"); showToast("🐈 Pamuk sütünü içti, mutlu! Satışlar biraz daha kazandırır.", 2400); } else showToast(r.message, 2400); }
        else { scene.pet?.("staff:waiter"); (scene as any).hearts?.add(150, 1300); feedback.sfx("tap"); petted(); }
      }
      else if (hit === "staff:waiter") { scene.pet(hit); feedback.sfx("tap"); petted(); }
      else if (hit.startsWith("customer:")) {
        const cust = world.cafe.customers.find((x: any) => x.id === +hit.slice(9));
        if (cust?.orderId && scene.staff.claims(cust.orderId)) { showToast("Garson siparişi getiriyor…", 1100); return; }     // already on its way: do not serve it a second time
        const r = world.cafe.deliverToCustomer(+hit.slice(9));
        if (!r.ok) showToast(r.message, 2400);                                                                                   // (a sale is announced by the 'customer' event below)
      } else {
        const area = AREAS.find((a: any) => a.id === hit);
        if (area?.id === "counter") { scene.select(area.id); setPanel(null); setOverlay("kitchen"); }      // the prep counter: the kitchen counter, where the player may prepare orders by hand
        else if ((area as any)?.station && !panel) {                           // a machine: one tap makes what a guest is waiting for (on the coffee machine: a coffee)
          const r = world.game.quickMake((area as any).station);
          if (r?.ok) { const d = (world.game.productsDef as any)[r.product]; feedback.sfx("tap"); feedback.buzz(15); showToast(`${d.icon} ${d.name} ${r.queued ? `sıraya eklendi (${r.position}. sırada)` : "hazırlanıyor"}`, 1300); }
          else { if (r && !r.ok) showToast(r.message, 2200); scene.select((area as any).id); setOverlay(null); setPanel({ id: (area as any).panel, side: "right" }); }   // nothing obvious to make, or it cannot: the recipes open
        }
        else if (area?.panel) { scene.select(area.id); setOverlay(null); setPanel({ id: area.panel, side: "right" }); }
        else { act.closePanel(); showToast("Müşteri masaları yakında!"); }
      }
    }
  }, [act, feedback, game, go, showToast, world]);

  if (Platform.OS === "web") (window as any).__shell = { go, setOverlay, setPanel, showToast, openShop: act.openShop, peek: act.peek, scene: () => sceneRef.current, overlay: () => overlay, summary: showSummary };   // development screenshots only
  const navSelect = (id: NavId) => {
    feedback.sfx("tap");
    if (id === "town") { setOverlay(null); go("town"); return; }
    if (id === "quests") { setOverlay((o) => (o === "quests" ? null : "quests")); return; }       // the town square; the list of buildings opens from a locked building
    if (id === "market") { if (overlay === "shop") setOverlay(null); else act.openShop(shopReq.tab === "ingredients" ? "goal" : shopReq.tab); return; }     // the shop opens over the café
    setOverlay(null);
    go(id === "cafe" ? "interior" : id);
  };

  return (
    <WorldProvider world={world} act={act}>
      <View style={styles.fill}>
        <GameView world={world} sceneId={sceneId} active pixelRatio={PixelRatio.get()} onPress={onPress} onLook={(n) => world.scenes[sceneRef.current]?.setLook?.(n)} />
        <View pointerEvents="box-none" style={{ position: "absolute", left: insets.left, right: insets.right, top: insets.top, bottom: insets.bottom }}>
          {overlay === "photo" ? null : <Chrome sceneId={sceneId} overlay={overlay} setOverlay={setOverlay} navSelect={navSelect} />}
          {overlay === "photo" ? <Pressable onPress={() => setOverlay(null)} accessibilityLabel="Fotoğraf modundan çık" style={{ position: "absolute", left: -insets.left, right: -insets.right, top: -insets.top, bottom: -insets.bottom, zIndex: 30 }} /> : null}
          <Present show={sceneId === "interior" && !overlay && !panel && !world.rescue?.touring}><GoalPill onPress={(tab) => act.openShop(tab)} /><TillPill /><TipBar /></Present>
          <Present show={!!world.rescue?.touring && !overlay && !panel && (sceneId === "interior" || sceneId === "town")}><PanelBoundary onFail={failPanel}><GuideCard /></PanelBoundary></Present>
          <Present show={sceneId === "interior" && !!panel}><PanelBoundary onFail={failPanel}>{panel ? <CafePanel id={panel.id} side={panel.side} /> : null}</PanelBoundary></Present>
          {sceneId === "market" ? <PanelBoundary onFail={failPanel}><MarketPanel /></PanelBoundary> : null}
          {sceneId === "bookshop" ? <PanelBoundary onFail={failPanel}><ResearchPanel /></PanelBoundary> : null}
          {sceneId === "explore" ? <PanelBoundary onFail={failPanel}>{isPortrait ? <ExploreBoardPanel selected={exploreSel} onSelect={(id) => { world.scenes.explore.selected = id; setExploreSel(id); }} /> : <ExplorePanel selected={exploreSel} onSelect={(id) => { world.scenes.explore.selected = id; setExploreSel(id); }} />}</PanelBoundary> : null}
          <Present show={overlay === "quests"}><PanelBoundary onFail={failPanel}><QuestPanel /></PanelBoundary></Present>
          <Present show={overlay === "daily"}><PanelBoundary onFail={failPanel}><DailyPanel /></PanelBoundary></Present>
          <Present show={overlay === "album"}><PanelBoundary onFail={failPanel}><AlbumPanel /></PanelBoundary></Present>
          <Present show={overlay === "letters"}><PanelBoundary onFail={failPanel}><LettersPanel /></PanelBoundary></Present>
          <Present show={overlay === "achievements"}><PanelBoundary onFail={failPanel}><AchievementsPanel /></PanelBoundary></Present>
          <Present show={overlay === "memories"}><PanelBoundary onFail={failPanel}><MemoriesPanel /></PanelBoundary></Present>
          <Present show={overlay === "gems"}><PanelBoundary onFail={failPanel}><GemShopPanel /></PanelBoundary></Present>
          <Present show={overlay === "mastery"}><PanelBoundary onFail={failPanel}><MasteryPanel /></PanelBoundary></Present>
          <Present show={overlay === "gazette"}><PanelBoundary onFail={failPanel}><GazettePanel /></PanelBoundary></Present>
          <Present show={overlay === "rescue"}><PanelBoundary onFail={failPanel}><RescuePanel /></PanelBoundary></Present>
          <Present show={overlay === "projects"}><PanelBoundary onFail={failPanel}><ProjectsPanel /></PanelBoundary></Present>
          <Present show={overlay === "help"}><PanelBoundary onFail={failPanel}><HelpPanel /></PanelBoundary></Present>
          <Present show={overlay === "kitchen"}><PanelBoundary onFail={failPanel}><KitchenPanel onRecipes={() => { setOverlay(null); setPanel({ id: "counter", side: "right" }); }} /></PanelBoundary></Present>
          <Present show={overlay === "stats"}><PanelBoundary onFail={failPanel}><StatsPanel /></PanelBoundary></Present>
          <Present show={overlay === "settings"}><PanelBoundary onFail={failPanel}><SettingsPanel onReset={reset} /></PanelBoundary></Present>
          <Present show={overlay === "shop" && !peeking}><PanelBoundary onFail={failPanel}><ShopPanel request={shopReq} onClose={() => setOverlay(null)} /></PanelBoundary></Present>
          <Present show={overlay === "town"}><PanelBoundary onFail={failPanel}><TownPanel onVisit={(s) => { setOverlay(null); go(s === "cafe" ? "interior" : s); }} /></PanelBoundary></Present>
          <Present show={!!celebrate}>{celebrate ? <StageCard c={celebrate} onClose={() => setCelebrate(null)} /> : null}</Present>
          <Toast text={toast.text} seq={toast.seq} />
          {saveWarn ? <Pressable onPress={() => setSaveWarn(null)} accessibilityRole="alert" accessibilityLabel={`Uyarı: ${saveWarn}. Kapatmak için dokun.`} style={styles.warn}><Text allowFontScaling={false} style={styles.warnText}>⚠ {saveWarn}</Text></Pressable> : null}
        </View>
        {overlay !== "photo" ? <CoinFlights /> : null}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.brownDark, opacity: fade, alignItems: "center", justifyContent: "center" }]}>
          <Animated.Image source={LOGO} style={{ width: 120, height: 120, resizeMode: "contain", transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }} />
        </Animated.View>
      </View>
    </WorldProvider>
  );
}

/** Top bar and the fixed bottom navigation, with the badge state. */
function Chrome({ sceneId, overlay, setOverlay, navSelect }: { sceneId: SceneId; overlay: Overlay | null; setOverlay: (o: Overlay | null) => void; navSelect: (id: NavId) => void }) {
  const { world, act } = useWorldOnly();
  useRefresh(5000);
  const theme = world.life?.weekTheme();
  const badges = { quests: world.quests.claimable().length > 0 || world.goals.claimable().length > 0 || !!world.life?.special()?.ready || !!(theme?.complete && !theme.claimed), daily: world.daily.status().canClaim, letters: (world.life?.unread() ?? 0) > 0, achievements: (world.achievements?.claimable().length ?? 0) > 0, album: (world.life?.storiesReady() ?? 0) > 0 };
  const toggle = (o: Overlay) => { if (o === "photo") act.toast("📷 Fotoğraf modu: ekran görüntüsü al, çıkmak için ekrana dokun", 3200); setOverlay(overlay === o ? null : o); };
  const active: NavId | null = overlay === "quests" ? "quests" : overlay === "town" || sceneId === "town" ? "town" : overlay === "shop" ? "market" : sceneId === "interior" ? "cafe" : sceneId === "explore" ? "explore" : sceneId === "market" ? "market" : null;
  return (
    <>
      <Hud badges={badges} onOpen={(id) => toggle(id === "daily" ? "daily" : id)} />
      <Nav active={active} onSelect={navSelect} exploreBadge={world.exploration.isReady()} questBadge={badges.quests} />
    </>
  );
}
import { useWorld as useWorldOnly } from "./src/runtime/context";

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#463020" },
  center: { flex: 1, backgroundColor: "#463020", alignItems: "center", justifyContent: "center" },
  msg: { color: "#F5E6C8", fontSize: 18, textAlign: "center" },
  warn: { position: "absolute", left: 12, right: 12, bottom: 110, padding: 10, borderRadius: 12, backgroundColor: C.terracotta },
  warnText: { color: C.paper, fontFamily: FONT.bold, fontSize: 13 },
});
