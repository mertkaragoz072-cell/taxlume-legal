import React, { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { useEconomyContext } from "../economy/EconomyContext";
import { collectionCategories, collectionPercent } from "../economy/collection";
import { isEmblemUnlocked, TOWN_EMBLEMS } from "../economy/emblems";
import { isGoodUnlocked } from "../economy/formulas";
import { GOODS } from "../economy/goods";
import { EMBLEM_IMAGES, TOWN_IMAGES } from "../economy/medalImages";
import { PROPERTIES } from "../economy/properties";
import { TOWNS } from "../economy/towns";
import { townRankNameKey, townRankTitle } from "../economy/townRanks";
import { COLORS, FONT, GOLD_GRADIENT, RADIUS, SPACING, TYPE, withAlpha } from "../theme";
import { Text } from "./AppText";
import { GoalFrame, GoalProgress } from "./GoalPanels";
import { GoodIcon } from "./GoodIcon";
import { GradientFill } from "./GradientFill";
import { MedalIcon } from "./MedalIcon";
import { ScalePressable } from "./ScalePressable";
import { BuildingPic } from "./TownCards";

const READ = "#dccfae";

interface Chip {
  key: string;
  icon: string;
  /** a painted good icon instead of an emoji */
  goodId?: string;
  /** a property: its painting instead of an emoji */
  propertyId?: string;
  /** a painted medallion (towns, emblems) instead of an emoji */
  medal?: number | { uri: string };
  have: boolean;
  hint: string;
}

/** Everything collectable in one place: how much of the game the player has,
 * with a chip for each good, town, property and emblem. Tapping a chip says
 * what it is, or — for a locked one — how to get it, so the page shows the
 * next thing to go for rather than just a wall of padlocks. A button shares the
 * town as a short message. */
export function CollectionPanel() {
  const { state, netWorth, t, formatCoins } = useEconomyContext();
  const [hint, setHint] = useState<string | null>(null);

  const categories = collectionCategories(state);
  const pct = collectionPercent(categories);

  const groups: { id: string; title: string; chips: Chip[] }[] = [
    {
      id: "goods",
      title: t("collection.goods"),
      chips: GOODS.map((g) => {
        const have = isGoodUnlocked(g, state);
        return {
          key: g.id,
          icon: g.icon,
          goodId: g.id,
          have,
          hint: have
            ? t(g.nameKey)
            : t("collection.goodHint", { rank: t(townRankNameKey(g.unlockRank ?? 0)) }),
        };
      }),
    },
    {
      id: "towns",
      title: t("collection.towns"),
      chips: TOWNS.map((tn) => {
        const have = state.stats.townsTradedWith.includes(tn.id);
        return {
          key: tn.id,
          icon: tn.icon,
          medal: TOWN_IMAGES[tn.id] as number,
          have,
          hint: have ? t(tn.nameKey) : t("collection.townHint"),
        };
      }),
    },
    {
      id: "properties",
      title: t("collection.properties"),
      chips: PROPERTIES.map((p) => {
        const have = state.ownedProperties.includes(p.id);
        return {
          key: p.id,
          icon: p.icon,
          propertyId: p.id,
          have,
          hint: have
            ? t(p.nameKey)
            : t("collection.propertyHint", { name: t(p.nameKey), cost: formatCoins(p.cost) }),
        };
      }),
    },
    {
      id: "emblems",
      title: t("collection.emblems"),
      chips: TOWN_EMBLEMS.map((e) => ({
        key: e.id,
        icon: e.icon,
        medal: EMBLEM_IMAGES[e.id] as number,
        have: isEmblemUnlocked(e.id, state),
        hint: t(e.hintKey),
      })),
    },
  ];

  const share = () => {
    const message = t("collection.shareMessage", {
      town: state.townName,
      rank: townRankTitle(state.townRankIndex, t),
      worth: formatCoins(netWorth),
      pct,
    });
    void Share.share({ message }).catch(() => {});
  };

  return (
    <GoalFrame>
      <View style={styles.header}>
        <Text style={styles.pct}>%{pct}</Text>
        <View style={styles.headerText}>
          <Text style={styles.headline}>{t("collection.overall")}</Text>
          <GoalProgress pct={pct / 100} color="#f0b72e" />
        </View>
      </View>

      <View style={styles.catGrid}>
        {categories.map((c) => (
          <View key={c.id} style={styles.cat}>
            <Text aria-hidden style={styles.catIcon}>
              {c.icon}
            </Text>
            <View style={styles.catBody}>
              <View style={styles.catRow}>
                <Text style={styles.catName} numberOfLines={1}>
                  {t(c.nameKey)}
                </Text>
                <Text style={styles.catCount}>
                  {c.count}/{c.total}
                </Text>
              </View>
              <GoalProgress pct={c.total > 0 ? c.count / c.total : 0} />
            </View>
          </View>
        ))}
      </View>

      {groups.map((g) => (
        <View key={g.id}>
          <Text style={styles.groupLabel}>{g.title}</Text>
          <View style={styles.grid}>
            {g.chips.map((c) => (
              <ScalePressable
                key={c.key}
                onPress={() => setHint(`${c.have ? c.icon : "🔒"} ${c.hint}`)}
                scaleTo={0.9}
                accessibilityRole="button"
                accessibilityLabel={c.hint}
                style={[styles.chip, !c.have && styles.chipLocked]}
              >
                {c.propertyId ? (
                  <BuildingPic
                    id={c.propertyId}
                    icon={c.icon}
                    style={[styles.pic, !c.have && styles.picLocked]}
                  />
                ) : c.medal ? (
                  <MedalIcon source={c.medal} fallback={c.icon} size={34} locked={!c.have} />
                ) : c.goodId ? (
                  <GoodIcon
                    id={c.goodId as never}
                    fallback={c.have ? c.icon : "🔒"}
                    size={TYPE.title}
                    locked={!c.have}
                  />
                ) : (
                  <Text style={styles.chipIcon}>{c.have ? c.icon : "🔒"}</Text>
                )}
              </ScalePressable>
            ))}
          </View>
        </View>
      ))}

      <Text style={styles.hint}>{hint ?? t("collection.tapHint")}</Text>

      <ScalePressable onPress={share} style={styles.shareBtn} scaleTo={0.97} accessibilityRole="button">
        <GradientFill colors={GOLD_GRADIENT} x1="0" y1="0" x2="0" y2="1" />
        <Text style={styles.shareText}>{t("collection.share")}</Text>
      </ScalePressable>
    </GoalFrame>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: SPACING.md, marginBottom: SPACING.md },
  pct: { color: "#f6e2a0", fontFamily: FONT.black, fontSize: 34 },
  headerText: { flex: 1, gap: 6 },
  headline: { color: READ, fontFamily: FONT.bold, fontSize: 14 },
  catGrid: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACING.md, rowGap: SPACING.sm },
  cat: { width: "47%", flexDirection: "row", alignItems: "center", gap: 6 },
  catIcon: { fontSize: 20 },
  catBody: { flex: 1, minWidth: 0, gap: 3 },
  catRow: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  catName: { flex: 1, color: READ, fontFamily: FONT.bold, fontSize: 12 },
  catCount: { color: "#e8c777", fontFamily: FONT.black, fontSize: 12 },
  groupLabel: {
    color: READ,
    fontSize: 14,
    fontFamily: FONT.bold,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  chip: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.chip,
    backgroundColor: withAlpha(COLORS.accent, 0.12),
    alignItems: "center",
    justifyContent: "center",
  },
  chipLocked: { backgroundColor: "#1a1410", opacity: 0.55 },
  chipIcon: { fontSize: TYPE.title },
  pic: { width: 34, height: 34 },
  picLocked: { opacity: 0.35 },
  hint: {
    marginTop: SPACING.md,
    minHeight: 34,
    color: "#e8d9b0",
    fontFamily: FONT.medium,
    fontSize: 13,
    textAlign: "center",
  },
  shareBtn: {
    marginTop: SPACING.sm,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#8a5a22",
    overflow: "hidden",
    paddingVertical: 11,
    alignItems: "center",
  },
  shareText: { color: "#4a2d0c", fontFamily: FONT.black, fontSize: 14 },
});
