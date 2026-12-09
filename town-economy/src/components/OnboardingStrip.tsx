import React from "react";
import { StyleSheet, View } from "react-native";
import { useEconomyContext } from "../economy/EconomyContext";
import { currentOnboardingStep, ONBOARDING_STEPS } from "../economy/onboarding";
import { FONT, SCREEN_PADDING } from "../theme";
import { Text } from "./AppText";
import { ScalePressable } from "./ScalePressable";

/** The guided first session, always in sight: one task, what it pays and how
 * far along the chain the player is. The steps used to live only behind
 * Merve's little face, so a new player with nothing in the strip slot had no
 * single thing to do. Once the last step is paid the next-goal strip (the
 * thing to save up for) takes this slot, so the player never sees it empty.
 * Tapping goes to the screen where the task is done. */
export function OnboardingStrip({
  onOpen,
}: {
  onOpen: (screen: (typeof ONBOARDING_STEPS)[number]["screen"]) => void;
}) {
  const { state, t, formatCoins } = useEconomyContext();
  const step = currentOnboardingStep(state);
  if (!step || state.gameOver) return null;

  const total = ONBOARDING_STEPS.length;
  const done = state.onboardingStep;

  return (
    <ScalePressable
      onPress={() => onOpen(step.screen)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${t("onboarding.banner")}: ${t(step.titleKey)}`}
      style={styles.strip}
    >
      <Text aria-hidden style={styles.icon}>
        {step.icon}
      </Text>
      <View style={styles.body}>
        <View style={styles.row}>
          <Text style={styles.title} numberOfLines={1}>
            {t(step.titleKey)}
          </Text>
          <Text style={styles.reward}>+{formatCoins(step.reward)}</Text>
        </View>
        <Text style={styles.description} numberOfLines={2}>
          {t(step.descriptionKey)}
        </Text>
        <View style={styles.row}>
          <View style={styles.dots}>
            {ONBOARDING_STEPS.map((s, i) => (
              <View
                key={s.id}
                style={[styles.dot, i < done && styles.dotDone, i === done && styles.dotNow]}
              />
            ))}
          </View>
          <Text style={styles.count}>{t("onboarding.progress", { done: done + 1, total })}</Text>
        </View>
      </View>
    </ScalePressable>
  );
}

const styles = StyleSheet.create({
  strip: {
    marginHorizontal: SCREEN_PADDING,
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#6bd07c",
    backgroundColor: "rgba(24,52,28,0.96)",
  },
  icon: { fontSize: 26 },
  body: { flex: 1, minWidth: 0, gap: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, color: "#d4f5d8", fontFamily: FONT.black, fontSize: 13 },
  reward: { color: "#f6e2a0", fontFamily: FONT.black, fontSize: 12 },
  description: { color: "#b9dcbf", fontFamily: FONT.medium, fontSize: 11 },
  dots: { flex: 1, flexDirection: "row", gap: 4 },
  dot: { flex: 1, maxWidth: 22, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.5)" },
  dotDone: { backgroundColor: "#6bd07c" },
  dotNow: { backgroundColor: "#f0b72e" },
  count: { color: "#8ff29f", fontFamily: FONT.bold, fontSize: 11 },
});
