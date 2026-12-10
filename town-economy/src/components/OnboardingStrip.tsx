import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { useEconomyContext } from "../economy/EconomyContext";
import { currentOnboardingStep, ONBOARDING_STEPS } from "../economy/onboarding";
import { FONT, GOLD_GRADIENT, SCREEN_PADDING } from "../theme";
import { Text } from "./AppText";
import { GradientFill } from "./GradientFill";
import { ScalePressable } from "./ScalePressable";
import { ICON_ART } from "../economy/iconArt";
import { MedalIcon } from "./MedalIcon";

/** The guided first session, always in sight: one task, what it pays and how
 * far along the chain the player is. The steps used to live only behind
 * Merve's little face, so a new player with nothing in the strip slot had no
 * single thing to do. Once the last step is paid the next-goal strip (the
 * thing to save up for) takes this slot, so the player never sees it empty.
 * Tapping goes to the screen where the task is done.
 *
 * It is dressed like the rest of the game — dark wood, a gold rim, the task's
 * icon on a medallion, the reward on a gold coin tag — and when a step is
 * paid the strip pops and a gold sheen sweeps across it, so finishing a task
 * feels like something happened rather than a number quietly changing. */
export function OnboardingStrip({
  onOpen,
  onClose,
}: {
  onOpen: (screen: (typeof ONBOARDING_STEPS)[number]["screen"]) => void;
  /** hides it for this session; Merve's badge still leads to the same task */
  onClose: () => void;
}) {
  const { state, t, formatCoins } = useEconomyContext();
  const step = currentOnboardingStep(state);
  const done = state.onboardingStep;

  const pop = useRef(new Animated.Value(1)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const lastDone = useRef(done);

  // The medallion breathes, gently, so the strip reads as the live thing to do.
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [glow]);

  // A step was just paid: bounce the strip and sweep a sheen across it.
  useEffect(() => {
    if (done > lastDone.current) {
      sheen.setValue(0);
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pop, { toValue: 1.05, duration: 150, useNativeDriver: true }),
          Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }),
        ]),
        Animated.timing(sheen, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    }
    lastDone.current = done;
  }, [done, pop, sheen]);

  if (!step || state.gameOver) return null;

  const total = ONBOARDING_STEPS.length;
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const glowOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.7] });
  const sheenX = sheen.interpolate({ inputRange: [0, 1], outputRange: [-120, 460] });
  const sheenOpacity = sheen.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] });

  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <ScalePressable
        onPress={() => onOpen(step.screen)}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${t("onboarding.banner")}: ${t(step.titleKey)}`}
        style={styles.strip}
      >
        <GradientFill colors={["#4a3320", "#2a1c10"]} x1="0" y1="0" x2="0" y2="1" />
        <View style={styles.rim} pointerEvents="none" />

        <View style={styles.medalWrap}>
          <Animated.View
            pointerEvents="none"
            style={[styles.halo, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]}
          />
          <View style={styles.medal}>
            <GradientFill colors={["#6b4a2a", "#3a2412"]} x1="0" y1="0" x2="0" y2="1" />
            <MedalIcon source={ICON_ART[step.icon]} fallback={step.icon} size={34} />
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.row}>
            <Text style={styles.kicker}>{t("onboarding.banner")}</Text>
            <Text style={styles.count}>{t("onboarding.progress", { done: done + 1, total })}</Text>
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {t(step.titleKey)}
          </Text>
          <View style={styles.dots}>
            {ONBOARDING_STEPS.map((s, i) => (
              <View
                key={s.id}
                style={[styles.dot, i < done && styles.dotDone, i === done && styles.dotNow]}
              />
            ))}
          </View>
        </View>

        <View style={styles.rewardTag}>
          <GradientFill colors={GOLD_GRADIENT} />
          <Text style={styles.rewardPlus}>+{formatCoins(step.reward)}</Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          style={styles.close}
        >
          <Text style={styles.closeText}>✕</Text>
        </Pressable>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.sheen,
            { opacity: sheenOpacity, transform: [{ translateX: sheenX }, { skewX: "-20deg" }] },
          ]}
        />
      </ScalePressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: {
    marginHorizontal: SCREEN_PADDING,
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#d9a94f",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  // a thin inner line, the way the game's wooden panels are framed
  rim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    margin: 2,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(255,226,150,0.28)",
  },
  medalWrap: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  halo: {
    position: "absolute",
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#ffd75e",
  },
  medal: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "#8a5a22",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  icon: { fontSize: 19 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  kicker: { color: "#e8c777", fontFamily: FONT.black, fontSize: 10, letterSpacing: 1.2 },
  count: { color: "#e8c777", fontFamily: FONT.bold, fontSize: 10 },
  title: { color: "#fff4d6", fontFamily: FONT.black, fontSize: 14 },
  close: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  closeText: { color: "#d9c7a0", fontFamily: FONT.bold, fontSize: 13 },
  dots: { flexDirection: "row", gap: 4, marginTop: 3 },
  dot: { flex: 1, maxWidth: 22, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.55)" },
  dotDone: { backgroundColor: "#f0b72e" },
  dotNow: { backgroundColor: "#8ff29f" },
  rewardTag: {
    minWidth: 52,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#8a5a22",
    overflow: "hidden",
    alignItems: "center",
  },
  rewardPlus: { color: "#4a2d0c", fontFamily: FONT.black, fontSize: 13 },
  sheen: {
    position: "absolute",
    top: -10,
    bottom: -10,
    left: 0,
    width: 60,
    backgroundColor: "rgba(255,244,200,0.6)",
  },
});
