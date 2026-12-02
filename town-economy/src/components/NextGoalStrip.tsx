import React from "react";
import { StyleSheet, View } from "react-native";
import { useEconomyContext } from "../economy/EconomyContext";
import { nextGoal } from "../economy/nextGoal";
import { FONT, SCREEN_PADDING } from "../theme";
import { Text } from "./AppText";
import { ScalePressable } from "./ScalePressable";

/** What to aim at next, on every screen: the cheapest thing the player could buy
 * (or the rank that is almost won), with how close they are. One glance tells
 * a player who has coins in hand what to do with them, and one who is saving up
 * how far it is. Tapping opens the screen where it is bought. */
export function NextGoalStrip({ onOpen }: { onOpen: (screen: "town" | "research") => void }) {
  const { state, t, formatCoins } = useEconomyContext();
  if (state.gameOver) return null;
  const goal = nextGoal(state);
  const name = t(goal.nameKey);
  const remaining = Math.max(0, goal.target - goal.have);

  const text = goal.affordable
    ? t("nextGoal.buyNow", { name })
    : goal.kind === "rank"
      ? t("nextGoal.rank", { rank: name, amount: formatCoins(remaining) })
      : t("nextGoal.saveFor", { name, amount: formatCoins(remaining) });

  return (
    <ScalePressable
      onPress={() => onOpen(goal.screen)}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${t("nextGoal.title")}: ${text}`}
      style={[styles.strip, goal.affordable && styles.stripReady]}
    >
      <Text aria-hidden style={styles.icon}>
        {goal.icon}
      </Text>
      <View style={styles.body}>
        <View style={styles.row}>
          <Text style={[styles.title, goal.affordable && styles.titleReady]} numberOfLines={2}>
            {text}
          </Text>
          <Text style={[styles.go, goal.affordable && styles.goReady]}>
            {goal.affordable ? t("nextGoal.go") : `${Math.floor(goal.progress * 100)}%`}
          </Text>
        </View>
        <View style={styles.track}>
          <View
            style={[styles.fill, goal.affordable && styles.fillReady, { width: `${goal.progress * 100}%` }]}
          />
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
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#7d5a2a",
    backgroundColor: "rgba(40,26,14,0.94)",
  },
  stripReady: { borderColor: "#6bd07c", backgroundColor: "rgba(24,52,28,0.96)" },
  icon: { fontSize: 20 },
  body: { flex: 1, minWidth: 0, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, color: "#e8d9b0", fontFamily: FONT.bold, fontSize: 12 },
  titleReady: { color: "#d4f5d8" },
  go: { color: "#e8c777", fontFamily: FONT.black, fontSize: 12 },
  goReady: { color: "#8ff29f" },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(0,0,0,0.5)", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3, backgroundColor: "#d6a23a" },
  fillReady: { backgroundColor: "#6bd07c" },
});
