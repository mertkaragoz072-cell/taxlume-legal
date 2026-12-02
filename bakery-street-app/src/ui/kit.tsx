// The small building blocks of every panel: sheet, card, button, bar, chip, pips. Sizes are multiples of the UI unit (see theme.ts).
import { LinearGradient } from "expo-linear-gradient";
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { ASSET_MODULES } from "../generated/assetModules";
import { C, FONT, fs, navHeight, useU, TYPE } from "./theme";
import { Rich } from "./icons";
import { MOTION } from "./motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type Variant = "go" | "alt" | "lack" | "busy" | "plain";

// ---- soft open / close -------------------------------------------------------------------------------------------------------------------
let reduceMotion = false;                                              // the system's "reduce motion" setting: panels then simply appear
try { void AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotion = v; }).catch(() => {}); } catch { /* ignore */ }

const PresenceCtx = createContext(false);                              // true while a panel that was just closed is still fading out

/** Keeps a panel mounted for `ms` after `show` turns false, so it can animate out (see useAppear). Remembers the last content for that time. */
export function Present({ show, children, ms = 160 }: { show: boolean; children: React.ReactNode; ms?: number }) {
  const last = useRef<React.ReactNode>(null);
  const [mounted, setMounted] = useState(show);
  if (show) last.current = children;
  useEffect(() => {
    if (show) { setMounted(true); return; }
    const t = setTimeout(() => setMounted(false), reduceMotion ? 0 : ms);
    return () => clearTimeout(t);
  }, [show, ms]);
  if (!show && !mounted) return null;
  return <PresenceCtx.Provider value={!show}>{show ? children : last.current}</PresenceCtx.Provider>;
}

/** 0 -> 1 when the panel opens (starts at 0 on mount), back to 0 when its <Present> closes it. Native driver; frame-rate independent. */
export function useAppear(openMs: number = MOTION.enter, closeMs: number = MOTION.leave) {
  const closing = useContext(PresenceCtx);
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { v.setValue(closing ? 0 : 1); return; }
    const a = Animated.timing(v, { toValue: closing ? 0 : 1, duration: closing ? closeMs : openMs, easing: closing ? MOTION.depart : MOTION.arrive, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [closing, v, openMs, closeMs]);
  return v;
}

export function Btn({ label, sub, variant = "go", onPress, disabled, small, style }: {
  label: string; sub?: string; variant?: Variant; onPress?: () => void; disabled?: boolean; small?: boolean; style?: any;
}) {
  const u = useU();
  const off = disabled || variant === "busy";
  const pal = off ? { top: "#F1E8DC", bot: "#EADFD0", edge: "#D9C9B4", shadow: "#D9C9B4", text: "#B29A80" }
    : variant === "alt" ? { top: "#FFE59A", bot: "#FFD066", edge: "#E0A93A", shadow: "#E0A93A", text: "#5B3A1A" }
    : variant === "lack" ? { top: "#FFB59E", bot: "#F28A6C", edge: "#D0664A", shadow: "#D0664A", text: "#FFFFFF" }
    : variant === "plain" ? { top: "#FFFFFF", bot: "#FBF3E6", edge: "#E2D2BC", shadow: "#E2D2BC", text: "#5B3A1A" }
    : { top: "#7DD596", bot: "#55BD74", edge: "#3E9A5A", shadow: "#3E9A5A", text: "#FFFFFF" };
  const h = Math.max(44, u * (small ? 6.2 : 7));
  return (
    <Pressable onPress={off ? undefined : onPress} disabled={off && variant !== "lack"} accessibilityRole="button" accessibilityLabel={sub ? `${label}, ${sub.replace(/💰\s*/g, "")} altın` : label} accessibilityState={{ disabled: !!off }}
      style={({ pressed }) => [{ minWidth: Math.max(44, u * (small ? 7.5 : 14)), height: h, borderRadius: 99, overflow: "hidden", opacity: pressed && !off ? 0.92 : 1, borderBottomWidth: off ? 0 : u * 0.6, borderBottomColor: pal.edge, transform: [{ translateY: pressed ? u * 0.3 : 0 }, { scale: pressed && !off ? 0.97 : 1 }] }, style]}>
      <LinearGradient colors={[pal.top, pal.bot]} style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: u * 1.6 }}>
        <Text allowFontScaling={false} style={{ color: pal.text, fontFamily: FONT.bold, fontSize: fs(u, small ? 2.9 : 3.2) }} numberOfLines={1}>{label}</Text>
        {sub ? <Rich text={sub} size={fs(u, TYPE.small)} style={{ color: pal.text, marginTop: -u * 0.2 }} /> : null}
      </LinearGradient>
    </Pressable>
  );
}

export function Card({ left, children, right, tone, style }: { left?: React.ReactNode; children: React.ReactNode; right?: React.ReactNode; tone?: "open" | "locked" | "ready" | "danger"; style?: any }) {
  const u = useU();
  const { width, height } = useWindowDimensions();
  const portrait = height >= width;
  const bg = tone === "open" ? "#ECF8EF" : tone === "ready" ? "#FFF6DC" : tone === "locked" ? "#F7F1EA" : tone === "danger" ? "#FFECE6" : "#FFFFFF";
  const edge = tone === "ready" ? "#FFD066" : tone === "open" ? "#BFE6CA" : tone === "danger" ? "#FFC4B2" : "rgba(170,130,90,0.14)";
  const frame = { padding: u * 1.8, borderRadius: u * 3.2, backgroundColor: bg, borderWidth: tone === "ready" ? u * 0.4 : 1, borderColor: edge, opacity: tone === "locked" ? 0.75 : 1, shadowColor: "#C08850", shadowOpacity: tone === "locked" ? 0 : 0.1, shadowRadius: u * 1.6, shadowOffset: { width: 0, height: u * 0.5 }, elevation: tone === "locked" ? 0 : 2 };
  const main = (
    <>
      {left ? <View style={{ width: u * 10, alignItems: "center" }}>{left}</View> : null}
      <View style={{ flex: 1, gap: u * 0.7 }}>{children}</View>
    </>
  );
  // portrait: the card's action (button) goes under the text, full width, so the text keeps the whole row
  if (portrait && right) {
    return (
      <View style={[{ gap: u * 1.1 }, frame, style]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: u * 1.6 }}>{main}</View>
        <View style={{ alignItems: "stretch" }}>{right}</View>
      </View>
    );
  }
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: u * 1.6 }, frame, style]}>{main}{right}</View>;
}

/** The title line of a card: name on the left, a small muted note on the right. */
export function Title({ name, note }: { name: string; note?: string }) {
  const u = useU();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: u }}>
      <Text allowFontScaling={false} style={{ color: "#4B3020", fontFamily: FONT.bold, fontSize: fs(u, TYPE.heading), flexShrink: 1 }}>{name}</Text>
      {note ? <Text allowFontScaling={false} style={{ color: "#B08A66", fontFamily: FONT.bold, fontSize: fs(u, TYPE.small) }}>{note}</Text> : null}
    </View>
  );
}

export function Meta({ text, tone }: { text: string; tone?: "muted" | "reward" | "bad" | "ok" | "next" }) {
  const u = useU();
  const color = tone === "muted" ? "#B08A66" : tone === "bad" ? "#D0664A" : tone === "ok" ? "#2E8A4A" : tone === "next" ? "#C08A2E" : tone === "reward" ? "#B9772A" : "#6A4A32";
  return <Rich text={text} size={fs(u, TYPE.small)} style={{ color }} />;
}

export function Chip({ text, ok }: { text: string; ok: boolean }) {
  const u = useU();
  return (
    <View style={{ paddingHorizontal: u * 1.3, paddingVertical: u * 0.4, borderRadius: 99, backgroundColor: ok ? "#E2F6E7" : "#FFE6DE" }}>
      <Rich text={text} size={fs(u, TYPE.small)} style={{ color: ok ? "#2E6A40" : "#C0553A" }} />
    </View>
  );
}

export function Bar({ value, text, color }: { value: number; text?: string; color?: string }) {
  const u = useU();
  return (
    <View style={{ height: Math.max(u * 3.8, fs(u, TYPE.small) * 1.55), flexShrink: 0, borderRadius: 99, backgroundColor: "#F3E9DC", overflow: "hidden", justifyContent: "center" }}>
      <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 99, width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: soften(color ?? C.green) }} />
      {text ? <Text allowFontScaling={false} numberOfLines={1} style={{ textAlign: "center", color: "#4B3020", fontFamily: FONT.bold, fontSize: fs(u, TYPE.small), lineHeight: fs(u, TYPE.small) * 1.25 }}>{text}</Text> : null}
    </View>
  );
}

/** The old saturated bar colours, mapped to the light palette (text stays dark and readable on them). */
function soften(c: string): string {
  return c === C.green ? "#9EDDB0" : c === C.honey ? "#FFD98A" : c === C.terracotta ? "#FFB59E" : c === C.honeyDark ? "#F5C46A" : c;
}

export function Pips({ level, max }: { level: number; max: number }) {
  const u = useU();
  return (
    <View style={{ flexDirection: "row", gap: u * 0.5 }}>
      {Array.from({ length: max }, (_, i) => <View key={i} style={{ flex: 1, height: u * 1.1, borderRadius: 99, backgroundColor: i < level ? "#7DD596" : "#EDE2D3", maxWidth: u * 6 }} />)}
    </View>
  );
}

/** Height of the on-screen keyboard (0 when it is hidden), so a panel with a text field can move up above it. */
function useKeyboardHeight(): number {
  const [h, setH] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => setH(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setH(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return h;
}

/** A side panel: title row with an optional close button, a hint line and a scrolling body. `side` picks which edge it sticks to. */
export function Sheet({ title, hint, onClose, side = "right", lowered, header, tall, full, children }: { title: string; hint?: string; onClose?: () => void; side?: "left" | "right"; lowered?: boolean; header?: React.ReactNode; tall?: boolean; full?: boolean; children: React.ReactNode }) {
  const u = useU();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const portrait = height >= width;
  // portrait: a bottom sheet above the fixed navigation bar (about half of the screen, so the cafe stays visible above it) in the picture frame
  // (wood border, cream inside, paw crest); wide windows keep the old plain side panel
  const kb = useKeyboardHeight();                                      // a panel with a text field (Ayarlar) rises above the keyboard
  // full: from just under the top bar down to the navigation (the screen's main focus, e.g. the kitchen counter)
  const panelH0 = full ? Math.max(u * 80, height - insets.top - insets.bottom - navHeight(u) - u * 1.6 - u * 11.5) : Math.min(height * (tall && height < 720 ? 0.64 : 0.54), u * 150), panelW = Math.min(width - u * 2, u * 118);      // (on a tablet the panel stays phone-sized and centred)
  const panelH = kb > 0 ? Math.min(panelH0, Math.max(u * 40, height - kb - u * 12)) : panelH0;
  const place = portrait
    ? { left: (width - panelW) / 2, width: panelW, bottom: kb > 0 ? kb + u * 1.6 : navHeight(u) + u * 1.6, height: panelH }
    : { top: u * 12.8, bottom: lowered ? u * 11 : u * 1.4, width: Math.min(u * 78, width * 0.48), ...(side === "left" ? { left: u * 1.4 } : { right: u * 1.4 }) };
  const inner = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: u * 2.2, paddingTop: portrait ? 0 : u * 1.6, paddingBottom: u * 0.6 }}>
        <View style={{ flexShrink: 1 }}>
          <Rich text={title} size={fs(u, TYPE.title)} style={{ color: "#4B3020", fontFamily: FONT.bold }} />
        </View>
        {onClose ? (
          <Pressable onPress={onClose} accessibilityLabel="Kapat" style={{ width: Math.max(44, u * 6), height: Math.max(44, u * 6), alignItems: "center", justifyContent: "center", marginRight: -u * 0.8 }}>
            <Image source={ASSET_MODULES["assets/icons/ui-close.webp"]} style={{ width: Math.max(40, u * 7.4), height: Math.max(40, u * 7.4) * (144 / 140), resizeMode: "contain" }} />
          </Pressable>
        ) : null}
      </View>
      {hint ? <View style={{ paddingHorizontal: u * 2.2, paddingBottom: u * 1.2 }}><Rich text={hint} size={fs(u, TYPE.small)} style={{ color: "#A07E60", flexShrink: 1 }} /></View> : null}
      {header}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: u * 1.6, paddingBottom: u * 1.6, gap: u * 1.2 }}>{children}</ScrollView>
    </>
  );
  const shadow = { shadowColor: "#7A4A20", shadowOpacity: 0.22, shadowRadius: u * 3, shadowOffset: { width: 0, height: u }, elevation: 8 };
  const appear = useAppear(MOTION.panelEnter, MOTION.panelLeave);
  const motion = { opacity: appear, transform: portrait ? [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [u * 7, 0] }) }, { scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }] : [{ translateX: appear.interpolate({ inputRange: [0, 1], outputRange: [(side === "left" ? -1 : 1) * u * 8, 0] }) }] };
  if (portrait) {
    return (
      <Animated.View style={[{ position: "absolute", zIndex: 20 }, place, shadow, motion]}>
        <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, borderRadius: u * 4.6, backgroundColor: "#FFF8EE", borderWidth: 1, borderColor: "rgba(170,130,90,0.18)" }} />
        <View style={{ alignSelf: "center", marginTop: u * 1.2, width: u * 10, height: u * 1, borderRadius: 99, backgroundColor: "#EADBC6" }} />
        <View style={{ flex: 1, paddingTop: u * 1.6, paddingBottom: Math.round(u * 2), paddingHorizontal: Math.round(u * 1.2) }}>{inner}</View>
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[{ position: "absolute", borderRadius: u * 3, borderWidth: u * 0.5, borderColor: C.brown, backgroundColor: C.vanilla, overflow: "hidden", zIndex: 20 }, place, shadow, motion]}>{inner}</Animated.View>
  );
}

export const row = StyleSheet.create({ wrap: { flexDirection: "row", flexWrap: "wrap", gap: 4 } });
