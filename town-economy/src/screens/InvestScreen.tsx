import React, { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "../components/AppText";
import { useSoundEffects } from "../audio/useSoundEffects";
import { useEconomyContext } from "../economy/EconomyContext";
import { ASSETS, AssetId, isAssetUnlocked } from "../economy/assets";
import { townRankIcon, townRankNameKey } from "../economy/townRanks";
import { GoalIcon, GoalPanel } from "../components/GoalPanels";
import { ASSET_IMAGES } from "../economy/assetImages";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { AssetChartPanel, PortfolioPanel } from "../components/InvestPanels";
import { BeamTitle } from "../components/ImagePanels";
import { BuySellPanel } from "../components/BuySellPanel";
import { GoodCard } from "../components/GoodCard";
import { GoodIcon } from "../components/GoodIcon";
import { PriceChart } from "../components/PriceChart";
import { usePriceFlash } from "../hooks/usePriceFlash";
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  PANEL_GAP,
  RADIUS,
  SCREEN_PADDING,
  FONT,
  SPACING,
  TYPE,
  WEIGHT,
  withAlpha,
} from "../theme";
import { formatCompactNumber as formatNumber, formatPercent, fixedUi } from "../utils/formatNumber";

interface Props {
  sounds: ReturnType<typeof useSoundEffects>;
}

export function InvestScreen({ sounds }: Props) {
  const { state, tradeAsset, assetsValue, t, formatCoins } = useEconomyContext();
  // See MarketScreen's identical comment: a hook instead of a module-level
  // Dimensions.get() snapshot, which on native can be taken before the
  // bridge reports the real window size and then never self-corrects.
  // Clamped against CONTENT_MAX_WIDTH, not a raw screenWidth cap — see
  // MarketScreen for why.
  const { width: screenWidth } = useWindowDimensions();
  // About 3.5 cards show at once so the row visibly scrolls — see MarketScreen's goodCardWidth
  // for why this is computed rather than a fixed guess.
  const assetsRowWidth = Math.min(screenWidth, CONTENT_MAX_WIDTH) - SCREEN_PADDING * 2;
  const assetCardWidth = (assetsRowWidth - SPACING.sm * 3) / 3.6;
  const formatPrice = (v: number) => formatCoins(v, 2);
  // Only what the town's rank allows is for sale; a locked asset the player
  // still holds (an older save) stays in the row so it can be sold.
  const isOpen = (a: (typeof ASSETS)[number]) =>
    isAssetUnlocked(a, state.townRankIndex) || state.assets[a.id].holding > 0;
  const openAssets = ASSETS.filter(isOpen);
  const lockedAssets = ASSETS.filter((a) => !isOpen(a));
  const [selectedId, setSelectedId] = useState<AssetId>(ASSETS[0].id);
  const selected = openAssets.find((a) => a.id === selectedId) ?? openAssets[0];
  const selectedState = state.assets[selected.id];
  const { opacity: flashOpacity, flashColor } = usePriceFlash(selectedState.price);

  const change =
    selectedState.history.length > 1
      ? ((selectedState.price - selectedState.history[selectedState.history.length - 2]) /
          selectedState.history[selectedState.history.length - 2]) *
        100
      : 0;

  const unrealizedPnl = (selectedState.price - selectedState.avgCost) * selectedState.holding;

  const totalPnl = ASSETS.reduce((sum, a) => {
    const as = state.assets[a.id];
    return sum + (as.price - as.avgCost) * as.holding;
  }, 0);

  return (
    <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
      <BeamTitle title={t("tabs.invest")} />
      <PortfolioPanel
        label={t("invest.portfolioLabel")}
        value={formatCoins(assetsValue)}
        pnl={
          assetsValue > 0
            ? totalPnl >= 0
              ? t("invest.unrealizedProfit", { amount: formatNumber(totalPnl, state.language) })
              : t("invest.unrealizedLoss", { amount: formatNumber(Math.abs(totalPnl), state.language) })
            : undefined
        }
        pnlPositive={totalPnl >= 0}
      />

      <Text style={styles.sectionNote}>{t("invest.sectionNote")}</Text>

      <AssetChartPanel
        icon={selected.icon}
        name={t(selected.nameKey)}
        description={t(selected.descriptionKey)}
        price={
          <AnimatedNumber
            value={selectedState.price}
            formatter={formatPrice}
            style={{ color: "#f6e2a0", fontFamily: FONT.black, fontSize: 22 }}
          />
        }
        change={`${change >= 0 ? "+" : ""}${formatPercent(change, state.language, 2)}`}
        changePositive={change >= 0}
        color={selected.color}
        flashColor={flashColor}
        flashOpacity={flashOpacity}
        holding={
          selectedState.holding > 0
            ? `${t("invest.holdingLabel", { qty: selectedState.holding })} · ${t("invest.avgCostLabel", {
                price: fixedUi(selectedState.avgCost, 2),
              })}`
            : t("invest.noHolding")
        }
        pnl={
          selectedState.holding > 0
            ? unrealizedPnl >= 0
              ? t("invest.unrealizedProfit", { amount: formatNumber(unrealizedPnl, state.language) })
              : t("invest.unrealizedLoss", { amount: formatNumber(Math.abs(unrealizedPnl), state.language) })
            : undefined
        }
        pnlPositive={unrealizedPnl >= 0}
      >
        {(w, h) => (
          <PriceChart
            history={selectedState.history}
            color={selected.color}
            width={w}
            height={h}
            strokeWidth={3}
            interactive
          />
        )}
      </AssetChartPanel>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.assetsRow}>
        {openAssets.map((a) => (
          <GoodCard
            key={a.id}
            good={{
              ...a,
              id: undefined,
              art: ASSET_IMAGES[a.id]?.source,
              artScale: ASSET_IMAGES[a.id]?.scale,
            }}
            state={state.assets[a.id]}
            selected={a.id === selectedId}
            onPress={() => setSelectedId(a.id)}
            width={assetCardWidth}
          />
        ))}
      </ScrollView>

      {lockedAssets.length > 0 && (
        <GoalPanel title={t("invest.lockedTitle")}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.assetsRow}>
            {lockedAssets.map((a) => (
              <View key={a.id} style={[styles.lockedCard, { width: Math.round(assetCardWidth * 1.3) }]}>
                <View style={styles.lockedBadge}>
                  <GoalIcon name="lock" size={14} />
                </View>
                <GoodIcon
                  id=""
                  fallback={a.icon}
                  size={40}
                  source={ASSET_IMAGES[a.id]?.source}
                  style={styles.lockedIcon}
                />
                <Text style={styles.lockedName} numberOfLines={2}>
                  {t(a.nameKey)}
                </Text>
                <View style={[styles.lockedRankChip, { borderColor: withAlpha(a.color, 0.4) }]}>
                  <Text style={styles.lockedRankIcon}>{townRankIcon(a.unlockRank)}</Text>
                  <Text style={styles.lockedRankText} numberOfLines={2}>
                    {t(townRankNameKey(a.unlockRank))}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </GoalPanel>
      )}

      <BuySellPanel
        painted
        good={selected}
        state={selectedState}
        cash={state.cash}
        onTrade={(side, qty) => {
          tradeAsset(selected.id, side, qty);
          if (side === "buy") sounds.playBuy();
          else sounds.playSell();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: SCREEN_PADDING, paddingBottom: 60 },
  sectionNote: { color: COLORS.textMuted, fontSize: TYPE.label, marginBottom: PANEL_GAP, lineHeight: 17 },
  assetsRow: { marginBottom: PANEL_GAP },
  lockedCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(200,130,70,0.5)",
    backgroundColor: "rgba(0,0,0,0.28)",
    padding: SPACING.xs + 2,
    paddingTop: SPACING.sm,
    marginRight: SPACING.sm,
    alignItems: "center",
    overflow: "hidden",
  },
  lockedBadge: { position: "absolute", top: SPACING.xs, right: SPACING.xs, opacity: 0.75 },
  lockedIcon: { opacity: 0.75 },
  lockedName: {
    color: COLORS.textPrimary,
    fontSize: TYPE.label,
    fontWeight: WEIGHT.medium,
    fontFamily: FONT.medium,
    marginTop: 3,
    textAlign: "center",
  },
  lockedRankChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 3,
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 1,
    borderRadius: RADIUS.chip,
    borderWidth: 1,
    backgroundColor: withAlpha("#000000", 0.25),
    maxWidth: "100%",
  },
  lockedRankIcon: { fontSize: TYPE.micro },
  lockedRankText: {
    flexShrink: 1,
    textAlign: "center",
    color: COLORS.textMuted,
    fontSize: TYPE.micro,
    fontWeight: WEIGHT.bold,
    fontFamily: FONT.bold,
  },
});
