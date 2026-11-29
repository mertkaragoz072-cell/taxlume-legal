// The guest album and the statistics page (menu entries "Müşteri Albümü" and "İstatistikler").
import { ShareCard, StoryLine } from "./LifePanels";
import React from "react";
import { Image, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ASSET_MODULES } from "../generated/assetModules";
import { useRefresh, useWorld } from "../runtime/context";
import { Card, Meta, Sheet, Title } from "./kit";
import { EmojiIcon } from "./icons";
import { FONT, fmt, navHeight, useU } from "./theme";

// ---------------------------------------------------------------------------------------------------------------- guest album
export function AlbumPanel() {
  const { world, act } = useWorld();
  const { game, album, cafe } = world, u = useU();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [sel, setSel] = React.useState<string | null>(null);
  useRefresh();
  const looks = album.looks as string[];
  const top = insets.top + u * 2, bottom = navHeight(u) + u * 1.6, avail = height - top - bottom;
  const R = 1205 / 948, pw = Math.min(width - u * 2, avail / R, u * 130), ph = pw * R, k = pw / 100;
  const t = (n: number) => Math.max(11, n * k);
  const close = () => act.openOverlay(null);
  const polW = k * 38, polH = polW * (293 / 320);
  const tl = world.townLife;
  const cur = sel ? { look: sel, e: album.entry(sel), talk: tl?.talk(sel, 0) } : null;
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
      <Pressable onPress={close} accessible={false} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(40,24,12,0.5)" }} />
      <View style={{ position: "absolute", top: top + (avail - ph) / 2, left: (width - pw) / 2, width: pw, height: ph }}>
        <Image source={ICON("album-page")} style={{ position: "absolute", width: pw, height: ph, resizeMode: "stretch" }} />
        <View pointerEvents="none" style={{ position: "absolute", top: ph * 0.085, left: pw * 0.26, width: pw * 0.48, height: ph * 0.08, alignItems: "center", justifyContent: "center" }}>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: INK, fontFamily: SERIF, fontWeight: "700", fontSize: t(5.4) }}>Müşteri Albümü</Text>
        </View>
        <Text allowFontScaling={false} style={{ position: "absolute", top: ph * 0.175, left: 0, right: 0, textAlign: "center", color: "#8A5A36", fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.1) }}>{`${album.count()}/${looks.length} sakinle tanıştın${album.completed ? " · albüm tamam!" : ""}`}</Text>
        <ScrollView style={{ position: "absolute", top: ph * 0.215, bottom: ph * 0.07, left: pw * 0.07, right: pw * 0.07 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around", paddingBottom: k * 4, rowGap: k * 2 }} showsVerticalScrollIndicator={false}>
          {looks.map((look, i) => {
            const e = album.entry(look), hearts = album.heartsOf(look), tilt = [3, -4, -2, 5, 4, -3, -5, 2][i % 8];
            return (
              <Pressable key={look} onPress={() => { act.sfx("tap"); setSel(look); }} accessibilityRole="button" accessibilityLabel={e ? album.nameOf(look) : "Henüz tanışmadın"}
                style={({ pressed }) => ({ width: polW, alignItems: "center", transform: [{ rotate: `${tilt}deg` }, { scale: pressed ? 0.96 : 1 }] })}>
                <View style={{ width: polW, height: polH }}>
                  <Image source={ICON("polaroid")} style={{ position: "absolute", width: polW, height: polH, resizeMode: "stretch" }} />
                  <View style={{ position: "absolute", left: polW * 0.12, top: polH * 0.2, width: polW * 0.76, height: polH * 0.5, alignItems: "center", justifyContent: "flex-end", overflow: "hidden", transform: [{ rotate: "-6deg" }] }}>
                    <Image source={ICON(`face-${look}`)} style={{ width: polH * 0.48, height: polH * 0.48, resizeMode: "contain", opacity: e ? 1 : 0.22, tintColor: e ? undefined : "#5A3A22" }} />
                    {e ? null : <Text allowFontScaling={false} style={{ position: "absolute", top: polH * 0.12, color: "#5A3A22", fontFamily: SERIF, fontWeight: "700", fontSize: t(9) }}>?</Text>}
                  </View>
                  <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ position: "absolute", left: polW * 0.22, right: polW * 0.2, top: polH * 0.745, textAlign: "center", color: INK, fontFamily: SERIF, fontStyle: "italic", fontWeight: "700", fontSize: Math.max(10, k * (e && album.nameOf(look).length > 10 ? 2.5 : 3.1)), transform: [{ rotate: "-6deg" }] }}>{e ? album.nameOf(look) : "???"}</Text>
                </View>
                <Text allowFontScaling={false} style={{ color: "#C0503A", fontSize: t(3.2), letterSpacing: k * 0.3, marginTop: -k * 0.6 }}>{e ? `${"♥".repeat(hearts)}${"♡".repeat(5 - hearts)}` : " "}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {cur ? (
          <View style={{ position: "absolute", left: pw * 0.06, right: pw * 0.06, bottom: ph * 0.05, padding: k * 3.6, gap: k * 1.2, borderRadius: k * 3, backgroundColor: "#FFF8EA", borderWidth: 2, borderColor: "#C99A61", shadowColor: "#3B2412", shadowOpacity: 0.3, shadowRadius: k * 2, shadowOffset: { width: 0, height: k } }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: k * 3 }}>
              <Image source={ICON(`face-${cur.look}`)} style={{ width: k * 16, height: k * 16, resizeMode: "contain", opacity: cur.e ? 1 : 0.25, tintColor: cur.e ? undefined : "#5A3A22" }} />
              <View style={{ flex: 1 }}>
                <Text allowFontScaling={false} style={{ color: INK, fontFamily: SERIF, fontWeight: "700", fontSize: t(5) }}>{cur.e ? album.nameOf(cur.look) : "Henüz tanışmadın"}</Text>
                <Text allowFontScaling={false} style={{ color: "#8A5A36", fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.2) }}>{cur.e ? `${cur.talk?.role ?? ""} · ${cur.e.served} kez servis yapıldı` : "Bu sakine bir ürün servis edince tanışırsınız."}</Text>
              </View>
              <Pressable onPress={() => setSel(null)} accessibilityLabel="Ayrıntıyı kapat" hitSlop={10}><Text allowFontScaling={false} style={{ color: "#B0452E", fontFamily: FONT.bold, fontSize: t(5) }}>✕</Text></Pressable>
            </View>
            {cur.e && cur.talk ? <Text allowFontScaling={false} style={{ color: "#3E2A1A", fontFamily: SERIF, fontStyle: "italic", fontSize: t(3.5), lineHeight: t(4.8) }}>{`“${cur.talk.text}”`}</Text> : null}
            {cur.e ? <Meta tone={album.heartsOf(cur.look) ? "reward" : "muted"} text={`Dostluk: ${"♥".repeat(album.heartsOf(cur.look))}${"♡".repeat(5 - album.heartsOf(cur.look))}${album.toNextHeart(cur.look) == null ? " · can dostu!" : ` · sonraki kalp ${album.toNextHeart(cur.look)} servis sonra`}`} /> : null}
            {(() => { const fav = cafe.favoriteOf(cur.look), def = game.productsDef[fav]; return <Meta tone={cur.e?.fav ? "reward" : undefined} text={cur.e?.fav ? `Favorisi: ${def.icon} ${def.name} (+%${Math.round(cafe.cfg.bonuses.favorite.share * 100)})` : "Favorisi: ? (servis ettikçe öğrenirsin)"} />; })()}
            <StoryLine look={cur.look} />
          </View>
        ) : null}
        <Pressable onPress={close} accessibilityLabel="Kapat" hitSlop={10} style={({ pressed }) => ({ position: "absolute", top: -k * 1.5, right: -k * 1, width: k * 10, height: k * 10, minWidth: 40, minHeight: 40, borderRadius: 99, backgroundColor: "#FFF4DE", borderWidth: 2.5, borderColor: "#8A5A36", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.92 : 1 }] })}>
          <Text allowFontScaling={false} style={{ color: "#B0452E", fontFamily: FONT.bold, fontSize: Math.max(14, k * 4.6) }}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}
const SERIF = Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, 'Times New Roman', serif" });
const INK = "#4A2E1A";
const ICON = (id: string) => ASSET_MODULES[`assets/icons/${id}.webp`];

// ---------------------------------------------------------------------------------------------------------------- statistics
const clockText = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return h ? `${h} sa ${m} dk` : `${m} dk`; };
export function StatsPanel() {
  const { world, act } = useWorld();
  const { game, album, cafe } = world, u = useU();
  useRefresh(5000);
  const st = game.stats, best = Object.entries(st.sold as Record<string, number>).sort((a, b) => b[1] - a[1])[0];
  const bestDef = best && best[1] > 0 ? game.productsDef[best[0]] : null;
  const rating = cafe.rating() as { stars: number; happy: number; total: number };
  const line = (icon: string, name: string, value: string) => <Card key={name} left={<Text allowFontScaling={false} style={{ fontSize: u * 5 }}>{icon}</Text>}><Title name={name} note={value} /></Card>;
  return (
    <Sheet title="İstatistikler" hint={game.profile.name ? `🪧 ${game.profile.name}` : "Kafenin şimdiye kadarki hikâyesi"} onClose={() => act.openOverlay(null)}>
      <ShareCard />
      {line("⏱", "Kafede geçen süre", clockText(st.playSec ?? 0))}
      {line("🧾", "Toplam satış", fmt(st.soldTotal))}
      {line("🏭", "Toplam üretim", fmt(st.producedTotal))}
      {line("💰", "Toplam kazanılan altın", fmt(st.goldEarned))}
      {line("🪙", "Toplam harcanan altın", fmt(st.goldSpent))}
      {line("⚡", "En iyi servis serisi", `${st.bestCombo ?? 0} satış`)}
      {line("♥", "Favori servisi", fmt(st.favoritesServed ?? 0))}
      {line("🏆", "En çok satan ürün", bestDef ? `${bestDef.icon} ${bestDef.name} · ${fmt(best[1])}` : "—")}
      {line("⭐", "Kafe puanı", `★ ${rating.stars.toFixed(1).replace(".", ",")} (son ${rating.total} müşteri)`)}
      {line("📖", "Müşteri albümü", `${album.count()}/${album.looks.length}`)}
    </Sheet>
  );
}

