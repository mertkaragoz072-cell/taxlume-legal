import React, { useEffect, useRef, useState } from "react";
import * as Haptics from "expo-haptics";
import { currentMentorStep } from "../economy/mentor";
import { SpotlightTarget } from "../components/Spotlight";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "../components/AppText";
import { useSoundEffects } from "../audio/useSoundEffects";
import { useEconomyContext } from "../economy/EconomyContext";
import { GOODS, GOODS_BY_ID } from "../economy/goods";
import { isGlutted, isHot } from "../economy/demandCycles";
import { SEASONAL_EVENT_TEMPLATES_BY_ID } from "../economy/seasonalEvents";
import {
  AUTO_TRADE_TRIGGER_PCT_STEPS,
  effectiveAutoTradeMaxRules,
  isGoodUnlocked,
  TICKS_PER_GAME_DAY,
} from "../economy/useEconomy";
import { townRankIcon, townRankNameKey } from "../economy/townRanks";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { BuySellPanel } from "../components/BuySellPanel";
import { DemandForecastCard, GoodChip } from "../components/DemandForecastCard";
import { WoodPanel } from "../components/WoodPanel";
import { SeasonStrip } from "../components/SeasonStrip";
import { WeeklyThemeStrip } from "../components/WeeklyThemeStrip";
import { GoodCard } from "../components/GoodCard";
import { GoodIcon } from "../components/GoodIcon";
import { GradientFill } from "../components/GradientFill";
import { BigButton } from "../components/ModalKit";
import { GoalIcon, GoalPanel } from "../components/GoalPanels";
import { PriceChart } from "../components/PriceChart";
import { ProductionChainLine } from "../components/ProductionChainLine";
import { ScalePressable } from "../components/ScalePressable";
import { usePriceFlash } from "../hooks/usePriceFlash";
import {
  cardShadow,
  COLORS,
  CONTENT_MAX_WIDTH,
  PANEL_GAP,
  PARCHMENT,
  SCREEN_PADDING,
  FONT,
  GOLD_GRADIENT,
  RADIUS,
  SPACING,
  TYPE,
  WEIGHT,
  withAlpha,
} from "../theme";
import { fixedUi, formatCompactNumber as formatNumber, formatPercent } from "../utils/formatNumber";

// Market Pulse is parked for now — flip to bring the panel back.
const SHOW_MARKET_PULSE = false;

const formatPrice = (v: number) => `${fixedUi(v, 2)} 🪙`;

interface Props {
  sounds: ReturnType<typeof useSoundEffects>;
}

export function MarketScreen({ sounds }: Props) {
  const scroller = useRef<ScrollView>(null);
  const panelRef = useRef<View>(null);
  // Kept in sync via the ScrollView's own onScroll below — measureInWindow
  // only ever reports an on-screen position, not a place inside the
  // scrollable content, so turning that into a scrollTo target needs the
  // current offset added back in (see the mentorStep effect below).
  const scrollOffsetRef = useRef(0);
  const {
    state,
    selectGood,
    trade,
    addAutoTradeRule,
    removeAutoTradeRule,
    toggleAutoTradeRule,
    t,
    tPlural,
    marketSpreadPct,
  } = useEconomyContext();
  // A hook, not Dimensions.get() read once at module scope — on native,
  // that snapshot can be taken before the bridge has reported the real
  // window size, and being a module-level const it then never corrects
  // itself, leaving the chart permanently sized off a wrong (sometimes
  // zero) width. useWindowDimensions re-renders once the real size lands.
  // Clamped against CONTENT_MAX_WIDTH (not a raw screenWidth cap) so the
  // chart fills its card up to however wide the content column actually
  // gets — on a phone that's just screenWidth, same as before; on an iPad
  // it used to cap at a phone-sized 420 and leave the rest of a much wider
  // card blank.
  const { width: screenWidth } = useWindowDimensions();
  const chartWidth = Math.min(screenWidth, CONTENT_MAX_WIDTH) - (SCREEN_PADDING * 2 + 44);
  // Two full cards and most of a third, running to the
  // screen's edge — the half-hidden card is the cue that this row scrolls
  // sideways to more goods. Wide cards rather than four squeezed across
  // keeps the icon, move and name readable.
  const goodsRowWidth = Math.min(screenWidth, CONTENT_MAX_WIDTH) - SCREEN_PADDING * 2 - 24;
  // Four across where they fit, but never narrower than a card can stay
  // readable — on a small phone the row scrolls instead of squeezing.
  const goodCardWidth = Math.max(76, (goodsRowWidth - SPACING.sm * 3) / 4);
  // The locked cards run wider so the Coming Soon row always overflows a
  // little: the last card peeks past the edge and the row slides sideways
  // like Town Market's, even while only four goods are still locked.
  const lockedCardWidth = Math.floor((goodsRowWidth - SPACING.sm * 3) / 3);
  const [autoSide, setAutoSide] = useState<"buy" | "sell">("buy");
  const [autoPct, setAutoPct] = useState(AUTO_TRADE_TRIGGER_PCT_STEPS[0]);
  const [autoQty, setAutoQty] = useState<1 | 5 | 10>(1);
  const unlockedGoods = GOODS.filter((g) => isGoodUnlocked(g, state));
  // Automatic rules are a second-hour tool; shown from day one they are a wall
  // of options under the very first trade. They appear once the player has made
  // a few trades, or has a rule already (an older save), or the town has grown.
  const showAutoRules =
    state.stats.totalTrades >= 6 || state.townRankIndex >= 1 || state.autoTradeRules.length > 0;
  // The first two guided steps (buy, sell at a profit) are about the goods
  // alone; the previews, season, weekly theme and demand forecast wait until
  // the player has made a first profit, so the screen is not a wall of numbers.
  const calm = state.onboardingStep < 2;
  const lockedGoods = calm ? [] : GOODS.filter((g) => !isGoodUnlocked(g, state));
  const selected = GOODS.find((g) => g.id === state.selectedGood)!;
  const selectedState = state.goods[selected.id];
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useRef<View>(null);
  // While the guided tour is pointing at the buy button it has to be on the
  // page itself (that is what it dims around and scrolls to); every other
  // time, tapping a good opens the same panel as a sheet.
  const tourBuyBeat = currentMentorStep(state.mentorStep)?.spotlight === "buy";
  const { opacity: flashOpacity, flashColor } = usePriceFlash(selectedState.price);
  const seasonalTemplate = state.activeSeasonalEvent
    ? SEASONAL_EVENT_TEMPLATES_BY_ID[state.activeSeasonalEvent.templateId]
    : null;
  const seasonalDaysLeft = state.activeSeasonalEvent
    ? Math.max(0, Math.ceil((state.activeSeasonalEvent.expiresAtTick - state.tick) / TICKS_PER_GAME_DAY))
    : 0;

  const change =
    selectedState.history.length > 1
      ? ((selectedState.price - selectedState.history[selectedState.history.length - 2]) /
          selectedState.history[selectedState.history.length - 2]) *
        100
      : 0;

  const unrealizedPnl = (selectedState.price - selectedState.avgCost) * selectedState.holding;

  // The market's vitals at a glance — average mood plus whichever good
  // moved the most in either direction this tick. Purely a derived display
  // value (no new state); it replaces what used to be the town square
  // image at the top of this screen, which told you nothing about the
  // market itself and only ever lived here because it had nowhere else to
  // be before the game had a dedicated Town tab.
  const marketPulse = (() => {
    const movers = unlockedGoods.map((g) => {
      const h = state.goods[g.id].history;
      const prev = h.length > 1 ? h[h.length - 2] : 0;
      const fraction = h.length > 1 && prev !== 0 ? (h[h.length - 1] - prev) / prev : 0;
      return { good: g, fraction };
    });
    const avg = movers.length > 0 ? movers.reduce((a, m) => a + m.fraction, 0) / movers.length : 0;
    const sentiment =
      avg > 0.004
        ? { key: "bullish", icon: "🐂", color: "#3fae5c" }
        : avg < -0.004
          ? { key: "bearish", icon: "🐻", color: "#c94b4b" }
          : { key: "neutral", icon: "😐", color: COLORS.textMuted };
    const topGainer = movers.length > 0 ? movers.reduce((a, m) => (m.fraction > a.fraction ? m : a)) : null;
    const topLoser = movers.length > 0 ? movers.reduce((a, m) => (m.fraction < a.fraction ? m : a)) : null;
    return { sentiment, topGainer, topLoser };
  })();

  // The buy button lives below the fold. When the guided tour reaches the
  // beat that asks the player to press it, dimming the screen around a
  // control they cannot see would be a puzzle, not a lesson — so the list
  // brings it into view first.
  //
  // measureInWindow, not onLayout: layout.y is only ever relative to a
  // view's immediate parent, and this panel sits several Views deep inside
  // the ScrollView's content — an earlier version read that straight as a
  // scroll target and always landed short of it, often short enough to
  // clamp to 0 and not scroll at all. measureInWindow instead reports where
  // each view actually sits on screen, the same call Spotlight.tsx's own
  // ring placement already relies on; subtracting the two and adding back
  // the current scroll offset gives a real target scrollTo can use.
  useEffect(() => {
    if (currentMentorStep(state.mentorStep)?.spotlight !== "buy") return;
    const timer = setTimeout(() => {
      const panel = panelRef.current;
      const scrollView = scroller.current as unknown as {
        measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void;
        scrollTo: (opts: { y: number; animated: boolean }) => void;
      } | null;
      if (!panel || !scrollView?.measureInWindow) return;
      panel.measureInWindow((_panelX, panelY) => {
        scrollView.measureInWindow!((_viewportX, viewportY) => {
          const target = Math.max(0, scrollOffsetRef.current + (panelY - viewportY) - 120);
          scrollView.scrollTo({ y: target, animated: true });
        });
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [state.mentorStep]);

  return (
    <ScrollView
      ref={scroller}
      contentContainerStyle={styles.body}
      showsVerticalScrollIndicator={false}
      onScroll={(e) => (scrollOffsetRef.current = e.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
    >
      {/* Right under the quest banner — a player who just finished reading
          "buy any good in the market" lands straight on the grid they'd
          buy it from, instead of scrolling past the pulse/chart cards
          first to find it. */}
      <GoalPanel title={t("market.sectionLabel")}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.goodsRow}
          contentContainerStyle={styles.goodsRowContent}
        >
          {unlockedGoods.map((g) => (
            <GoodCard
              key={g.id}
              good={g}
              state={state.goods[g.id]}
              selected={g.id === state.selectedGood}
              onPress={() => {
                selectGood(g.id);
                if (!tourBuyBeat) setSheetOpen(true);
              }}
              width={goodCardWidth}
              // One ribbon color for both states, like the reference — the word
              // on it says which.
              badge={
                isHot(state.demandCycle, g.id)
                  ? { text: t("market.demand.hotBadge"), color: "#f0a04b" }
                  : isGlutted(state.demandCycle, g.id)
                    ? { text: t("market.demand.glutBadge"), color: "#f0a04b" }
                    : undefined
              }
            />
          ))}
        </ScrollView>
      </GoalPanel>

      {lockedGoods.length > 0 && (
        <>
          <GoalPanel title={t("market.comingSoonLabel")}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.goodsRow}
              contentContainerStyle={styles.goodsRowContent}
            >
              {lockedGoods.map((g) => (
                <View key={g.id} style={[styles.lockedCard, { width: lockedCardWidth }]}>
                  <View style={styles.lockedBadge}>
                    <GoalIcon name="lock" size={14} />
                  </View>
                  {/* The good's own icon, full size and in its own color
                    rather than greyed out — this is a preview of a reward,
                    not a dead slot, so it should look like one. */}
                  <GoodIcon
                    id={g.id}
                    fallback={g.icon}
                    size={Math.round(48 * (lockedCardWidth / 112))}
                    style={styles.lockedIcon}
                  />
                  <Text style={styles.lockedName} numberOfLines={1}>
                    {t(g.nameKey)}
                  </Text>
                  <View style={[styles.lockedRankChip, { borderColor: withAlpha(g.color, 0.4) }]}>
                    <Text style={styles.lockedRankIcon}>{townRankIcon(g.unlockRank ?? 0)}</Text>
                    <Text style={styles.lockedRankText} numberOfLines={2}>
                      {t(townRankNameKey(g.unlockRank ?? 0))}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </GoalPanel>
        </>
      )}

      {!calm && <SeasonStrip />}
      {!calm && <WeeklyThemeStrip />}

      {!calm && state.demandCycle && (
        <DemandForecastCard cycle={state.demandCycle} next={state.nextDemandCycle} tick={state.tick} />
      )}

      {/* Market Pulse: the town square image used to open this screen, but
          it said nothing about the market and only lived here because the
          game had no Town tab yet to send it to. This says something —
          overall mood plus whoever moved the most, in either direction,
          this tick — and it updates every tick instead of sitting still. */}
      {SHOW_MARKET_PULSE && (
        <WoodPanel
          icon="📈"
          title={t("market.pulse.title")}
          right={
            <Text style={[styles.pulseSentiment, { color: marketPulse.sentiment.color }]}>
              {marketPulse.sentiment.icon} {t(`market.sentiment.${marketPulse.sentiment.key}`)}
            </Text>
          }
          style={{ marginBottom: PANEL_GAP }}
        >
          {marketPulse.topGainer && marketPulse.topLoser ? (
            <>
              <View style={styles.pulseRow}>
                <Text style={[styles.pulseRowLabel, { color: "#2f7a3a" }]}>
                  ▲ {t("market.pulse.topGainer")}
                </Text>
                <GoodChip goodId={marketPulse.topGainer.good.id} tone="hot" t={t} />
                <Text style={[styles.pulseMoverPct, { color: "#2f7a3a" }]}>
                  {marketPulse.topGainer.fraction >= 0 ? "+" : ""}
                  {formatPercent(marketPulse.topGainer.fraction * 100, state.language, 1)}
                </Text>
              </View>
              <View style={styles.pulseRow}>
                <Text style={[styles.pulseRowLabel, { color: PARCHMENT.negative }]}>
                  ▼ {t("market.pulse.topLoser")}
                </Text>
                <GoodChip goodId={marketPulse.topLoser.good.id} tone="glut" t={t} />
                <Text style={[styles.pulseMoverPct, { color: PARCHMENT.negative }]}>
                  {formatPercent(marketPulse.topLoser.fraction * 100, state.language, 1)}
                </Text>
              </View>
            </>
          ) : (
            <Text style={styles.pulseEmpty}>{t(`market.sentiment.${marketPulse.sentiment.key}`)}</Text>
          )}
        </WoodPanel>
      )}

      {state.activeSeasonalEvent && seasonalTemplate && (
        <View style={styles.seasonalCard}>
          <GradientFill colors={GOLD_GRADIENT} x1="0" y1="0" x2="1" y2="1" />
          <Text style={styles.seasonalIcon}>{seasonalTemplate.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.seasonalTitle}>{t(seasonalTemplate.titleKey)}</Text>
            <Text style={styles.seasonalDesc}>{t(seasonalTemplate.descriptionKey)}</Text>
            <View style={styles.seasonalFooterRow}>
              <Text style={styles.seasonalBonus}>
                {t("market.seasonalEventBonus", {
                  pct: Math.round((seasonalTemplate.priceMultiplier - 1) * 100),
                })}
              </Text>
              <Text style={styles.seasonalTicksLeft}>
                {tPlural("market.seasonalEventTicksLeft", seasonalDaysLeft, {
                  days: seasonalDaysLeft,
                })}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* The selected good's own detail chart — picking a different good
          from the "Kasaba Piyasası" grid above updates this in place, so
          it reads as one motion (pick, then look down) rather than a
          separate screen. */}
      <GoalPanel title={`${t("market.chartTitle")} – ${t(selected.nameKey)}`}>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: flashColor, opacity: flashOpacity, borderRadius: 14 },
          ]}
        />
        <View style={styles.chartHeaderRow}>
          <View>
            <View style={styles.chartTitleRow}>
              <GoodIcon id={selected.id} fallback={selected.icon} size={TYPE.heading} />
              <Text style={styles.chartTitle}>{t(selected.nameKey)}</Text>
            </View>
            <Text style={styles.chartSubtitle}>{t(selected.producerKey)}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <AnimatedNumber value={selectedState.price} formatter={formatPrice} style={styles.chartPrice} />
            <Text style={[styles.chartChange, { color: change >= 0 ? "#3fae5c" : "#c94b4b" }]}>
              {change >= 0 ? "+" : ""}
              {formatPercent(change, state.language, 2)}
            </Text>
          </View>
        </View>

        {/* Under the good's own name, because that is where a player is
            standing when they decide whether to buy it: a scarce input here
            means this good's price is about to climb. */}
        <ProductionChainLine good={selected} />

        <PriceChart
          history={selectedState.history}
          color={selected.color}
          width={chartWidth}
          height={140}
          strokeWidth={3}
          interactive
        />
        {(() => {
          const h = selectedState.history.filter((v) => Number.isFinite(v));
          if (h.length === 0) return null;
          const hi = Math.max(...h);
          const lo = Math.min(...h);
          const avg = h.reduce((a, v) => a + v, 0) / h.length;
          const cells: [string, number, string][] = [
            [t("market.chartStats.high"), hi, "#3fae5c"],
            [t("market.chartStats.low"), lo, "#c94b4b"],
            [t("market.chartStats.avg"), avg, COLORS.textPrimary],
          ];
          return (
            <View style={styles.statsBox}>
              {cells.map(([label, v, color]) => (
                <View key={label} style={styles.statsCell}>
                  <Text style={styles.statsLabel} numberOfLines={1}>
                    {label}
                  </Text>
                  <Text style={[styles.statsValue, { color }]}>{formatPrice(v)}</Text>
                </View>
              ))}
            </View>
          );
        })()}
        {selectedState.holding > 0 && (
          <View style={styles.holdingRow}>
            <Text style={styles.holdingText}>
              {t("market.holdingLabel", { qty: selectedState.holding })} ·{" "}
              {t("market.avgCostLabel", { price: fixedUi(selectedState.avgCost, 2) })}
            </Text>
            <Text style={[styles.holdingPnl, { color: unrealizedPnl >= 0 ? "#3fae5c" : "#c94b4b" }]}>
              {unrealizedPnl >= 0
                ? t("market.unrealizedProfit", { amount: formatNumber(unrealizedPnl, state.language) })
                : t("market.unrealizedLoss", {
                    amount: formatNumber(Math.abs(unrealizedPnl), state.language),
                  })}
            </Text>
          </View>
        )}
      </GoalPanel>

      {/* The year above the week: the season sets the backdrop the demand
          cycle plays out against, and reading them together is what turns a
          reaction into a plan. Outside the conditional below because the
          season is always running, cycle or no cycle. */}
      {tourBuyBeat && (
        <SpotlightTarget id="buy">
          <View ref={panelRef} collapsable={false}>
            <BuySellPanel
              good={selected}
              state={selectedState}
              cash={state.cash}
              spreadPct={marketSpreadPct}
              onTrade={(side, qty) => {
                trade(selected.id, side, qty);
                if (side === "buy") sounds.playBuy();
                else sounds.playSell();
                if (!sounds.muted) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
              }}
            />
          </View>
        </SpotlightTarget>
      )}

      {/* Tapping a good opens this: the buy / sell panel for it, over the
          market, so the player does not have to scroll to find it. */}
      <Modal
        transparent
        visible={sheetOpen && !tourBuyBeat}
        animationType="fade"
        onRequestClose={() => setSheetOpen(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={(e) => {
            // A tap anywhere that is not on the painted card closes the
            // dialog. Taps on the card also reach this handler (they bubble
            // up from its children), so it checks where the tap landed
            // against the card's on-screen rectangle first.
            const { pageX, pageY } = e.nativeEvent;
            const card = sheetRef.current;
            if (!card) return setSheetOpen(false);
            card.measureInWindow((x, y, w, h) => {
              const onCard =
                pageX >= x + w * 0.025 &&
                pageX <= x + w * 0.965 &&
                pageY >= y + h * 0.065 &&
                pageY <= y + h * 0.975;
              if (!onCard) setSheetOpen(false);
            });
          }}
        >
          <View ref={sheetRef} collapsable={false} style={styles.sheet}>
            <BuySellPanel
              dialog
              goodId={selected.id}
              onClose={() => setSheetOpen(false)}
              good={selected}
              state={selectedState}
              cash={state.cash}
              spreadPct={marketSpreadPct}
              onTrade={(side, qty) => {
                trade(selected.id, side, qty);
                if (side === "buy") sounds.playBuy();
                else sounds.playSell();
              }}
            />
          </View>
        </Pressable>
      </Modal>

      {showAutoRules && (
        <>
          <GoalPanel title={t("market.autoTrade.sectionLabel")}>
            <Text style={styles.autoTradeDesc}>{t("market.autoTrade.description")}</Text>
            <View style={styles.autoTradePanel}>
              <View style={styles.sideToggle}>
                <ScalePressable
                  style={[styles.sideBtn, autoSide === "buy" && styles.sideBtnActiveBuy]}
                  onPress={() => setAutoSide("buy")}
                >
                  <Text style={[styles.sideBtnText, autoSide === "buy" && styles.sideBtnTextActive]}>
                    {t("market.buyShort")}
                  </Text>
                </ScalePressable>
                <ScalePressable
                  style={[styles.sideBtn, autoSide === "sell" && styles.sideBtnActiveSell]}
                  onPress={() => setAutoSide("sell")}
                >
                  <Text style={[styles.sideBtnText, autoSide === "sell" && styles.sideBtnTextActive]}>
                    {t("market.sellShort")}
                  </Text>
                </ScalePressable>
              </View>

              <Text style={styles.autoTradeSubLabel}>
                {autoSide === "buy"
                  ? t("market.autoTrade.triggerBelowLabel")
                  : t("market.autoTrade.triggerAboveLabel")}
              </Text>
              <View style={styles.qtyRow}>
                {AUTO_TRADE_TRIGGER_PCT_STEPS.map((pct) => (
                  <ScalePressable
                    key={pct}
                    style={[
                      styles.qtyBtn,
                      autoPct === pct && { borderColor: selected.color, borderWidth: 2 },
                    ]}
                    onPress={() => setAutoPct(pct)}
                  >
                    <Text style={styles.qtyBtnText}>{formatPercent(pct * 100, state.language)}</Text>
                  </ScalePressable>
                ))}
              </View>

              <Text style={styles.autoTradeSubLabel}>{t("market.autoTrade.qtyLabel")}</Text>
              <View style={styles.qtyRow}>
                {([1, 5, 10] as const).map((q) => (
                  <ScalePressable
                    key={q}
                    style={[styles.qtyBtn, autoQty === q && { borderColor: selected.color, borderWidth: 2 }]}
                    onPress={() => setAutoQty(q)}
                  >
                    <Text style={styles.qtyBtnText}>{q}</Text>
                  </ScalePressable>
                ))}
              </View>

              {(() => {
                const triggerPrice =
                  autoSide === "buy"
                    ? selectedState.price * (1 - autoPct)
                    : selectedState.price * (1 + autoPct);
                const maxRules = effectiveAutoTradeMaxRules(state);
                const disabled = state.autoTradeRules.length >= maxRules || !isGoodUnlocked(selected, state);
                return (
                  <>
                    <Text style={styles.autoTradePreview}>
                      {t("market.autoTrade.preview", { qty: autoQty, price: fixedUi(triggerPrice, 2) })}
                    </Text>
                    <Text style={styles.autoTradeMaxNote}>
                      {t("market.autoTrade.maxActiveNote", { max: maxRules })}
                    </Text>
                    <BigButton
                      tone={autoSide === "buy" ? "green" : "red"}
                      height={48}
                      disabled={disabled}
                      label={t("market.autoTrade.addBtn")}
                      onPress={() => {
                        addAutoTradeRule(selected.id, autoSide, autoPct, autoQty);
                        sounds.playBuy();
                      }}
                    />
                  </>
                );
              })()}
            </View>
          </GoalPanel>

          <GoalPanel title={t("market.autoTrade.activeSectionLabel")}>
            {state.autoTradeRules.length === 0 && (
              <Text style={styles.autoTradeEmptyText}>{t("market.autoTrade.noRules")}</Text>
            )}
            {state.autoTradeRules.map((rule) => {
              const ruleGood = GOODS_BY_ID[rule.goodId];
              return (
                <View key={rule.id} style={styles.autoTradeRow}>
                  <GoodIcon
                    id={ruleGood.id}
                    fallback={ruleGood.icon}
                    size={22}
                    style={styles.autoTradeRowIcon}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.autoTradeRowTitle}>
                      {rule.side === "buy" ? "📉" : "📈"} {t(ruleGood.nameKey)}
                    </Text>
                    <Text style={styles.autoTradeRowSub}>
                      {t(
                        rule.side === "buy" ? "market.autoTrade.ruleRowBuy" : "market.autoTrade.ruleRowSell",
                        {
                          qty: rule.qty,
                          price: fixedUi(rule.triggerPrice, 2),
                        }
                      )}
                    </Text>
                  </View>
                  <ScalePressable
                    style={[styles.switchTrack, rule.enabled && styles.switchTrackOn]}
                    onPress={() => toggleAutoTradeRule(rule.id)}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: rule.enabled }}
                    accessibilityLabel={rule.enabled ? t("market.autoTrade.on") : t("market.autoTrade.off")}
                  >
                    <View style={[styles.switchKnob, rule.enabled && styles.switchKnobOn]} />
                  </ScalePressable>
                  <ScalePressable
                    style={styles.autoTradeDeleteBtn}
                    onPress={() => removeAutoTradeRule(rule.id)}
                    accessibilityLabel="Delete"
                  >
                    <Text style={styles.autoTradeDeleteBtnText}>🗑️</Text>
                  </ScalePressable>
                </View>
              );
            })}
          </GoalPanel>
        </>
      )}

      {state.gameOver && (
        <View style={styles.gameOverBox}>
          <Text style={styles.gameOverText}>{t("market.gameOverTitle")}</Text>
          <Text style={styles.gameOverSub}>{t("market.gameOverSubtitle")}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: SCREEN_PADDING, paddingBottom: 60 },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.md,
  },
  sheet: { width: "100%", maxWidth: 430 },
  pulseSentiment: { fontWeight: WEIGHT.bold, fontFamily: FONT.bold, fontSize: TYPE.label },
  pulseRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, marginBottom: SPACING.xs + 2 },
  pulseRowLabel: {
    width: 96,
    fontSize: TYPE.label,
    fontWeight: WEIGHT.bold,
    fontFamily: FONT.bold,
  },
  pulseMoverPct: { fontSize: TYPE.body, fontWeight: WEIGHT.black, fontFamily: FONT.black },
  pulseEmpty: { color: PARCHMENT.inkMuted, fontSize: TYPE.label, textAlign: "center" },
  seasonalCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.feature,
    padding: SPACING.md + 2,
    marginBottom: PANEL_GAP,
    overflow: "hidden",
    ...cardShadow,
  },
  seasonalIcon: { fontSize: 28, marginRight: SPACING.md },
  seasonalTitle: {
    color: COLORS.onLight,
    fontWeight: WEIGHT.black,
    fontFamily: FONT.black,
    fontSize: TYPE.body,
  },
  seasonalDesc: { color: "#2a2016", fontSize: TYPE.caption, marginTop: 2 },
  seasonalFooterRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  seasonalBonus: {
    color: COLORS.onLight,
    fontWeight: WEIGHT.black,
    fontFamily: FONT.black,
    fontSize: TYPE.label,
  },
  seasonalTicksLeft: {
    color: "#2a2016",
    fontSize: TYPE.caption,
    fontWeight: WEIGHT.bold,
    fontFamily: FONT.bold,
  },
  chartCard: {
    borderRadius: RADIUS.feature,
    borderWidth: 1.5,
    padding: SPACING.lg,
    marginBottom: PANEL_GAP,
    overflow: "hidden",
    ...cardShadow,
  },
  statsBox: {
    flexDirection: "row",
    marginTop: SPACING.sm,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(200,130,70,0.4)",
    backgroundColor: "rgba(0,0,0,0.25)",
    paddingVertical: 6,
  },
  statsCell: { flex: 1, alignItems: "center", paddingHorizontal: 4 },
  statsLabel: { color: COLORS.textMuted, fontSize: TYPE.micro, fontFamily: FONT.medium },
  statsValue: { fontFamily: FONT.black, fontWeight: WEIGHT.black, fontSize: TYPE.label, marginTop: 1 },
  chartHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: SPACING.sm,
  },
  chartTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  chartTitle: {
    color: COLORS.textPrimary,
    fontSize: TYPE.title,
    fontWeight: WEIGHT.black,
    fontFamily: FONT.black,
  },
  chartSubtitle: { color: COLORS.textMuted, fontSize: TYPE.label, marginTop: 2 },
  chartPrice: {
    color: COLORS.accent,
    fontSize: TYPE.heading,
    fontWeight: WEIGHT.black,
    fontFamily: FONT.black,
  },
  chartChange: { fontSize: TYPE.body, fontWeight: WEIGHT.bold, fontFamily: FONT.bold, marginTop: 2 },
  holdingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: SPACING.sm + 2,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
    borderTopColor: "#3a2d1e",
  },
  holdingText: { color: COLORS.textMuted, fontSize: TYPE.caption, flex: 1 },
  holdingPnl: { fontSize: TYPE.label, fontWeight: WEIGHT.bold, fontFamily: FONT.bold },
  // Bleeds past the screen body's own padding so a half-visible card
  // reaches the screen edge instead of being cut off short of it, while
  // the first card still lines up with the content above.
  goodsRow: { marginBottom: 2 },
  goodsRowContent: { paddingHorizontal: 0 },
  // Width comes from the same goodCardWidth calc as the unlocked row above
  // it (passed inline), so the two rows read at the same scale and both
  // scroll the same way.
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
  lockedAccentStripe: { position: "absolute", top: 0, left: 0, right: 0, height: 4 },
  lockedBadge: {
    position: "absolute",
    top: SPACING.xs,
    right: SPACING.xs,
    opacity: 0.75,
  },
  lockedBadgeText: { fontSize: TYPE.caption },
  // Full size and full color — this is a preview of a reward waiting at a
  // rank, not a greyed-out dead slot, so only the icon gets a touch of
  // dimming rather than the whole card.
  lockedIcon: { opacity: 0.75 },
  lockedName: {
    color: COLORS.textPrimary,
    fontSize: TYPE.body,
    fontWeight: WEIGHT.medium,
    fontFamily: FONT.medium,
    marginTop: 3,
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
  gameOverBox: {
    marginTop: PANEL_GAP,
    backgroundColor: "#3a1f1a",
    borderRadius: RADIUS.card,
    padding: SPACING.lg,
    alignItems: "center",
  },
  gameOverText: {
    color: "#f0b7a8",
    fontWeight: WEIGHT.black,
    fontFamily: FONT.black,
    fontSize: TYPE.body,
    textAlign: "center",
  },
  gameOverSub: { color: "#c9a893", fontSize: TYPE.label, marginTop: 6, textAlign: "center" },
  autoTradeDesc: { color: COLORS.textMuted, fontSize: TYPE.label, marginBottom: SPACING.md, lineHeight: 17 },
  autoTradePanel: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(200,130,70,0.4)",
    backgroundColor: "rgba(0,0,0,0.25)",
    padding: SPACING.md,
  },
  sideToggle: {
    flexDirection: "row",
    backgroundColor: "#1a1410",
    borderRadius: RADIUS.chip,
    padding: 3,
    marginBottom: SPACING.md - 2,
  },
  sideBtn: { flex: 1, paddingVertical: SPACING.sm, borderRadius: RADIUS.chip - 2, alignItems: "center" },
  sideBtnActiveBuy: { backgroundColor: COLORS.positive },
  sideBtnActiveSell: { backgroundColor: COLORS.negative },
  sideBtnText: {
    color: COLORS.textMuted,
    fontWeight: WEIGHT.bold,
    fontFamily: FONT.bold,
    fontSize: TYPE.body,
  },
  sideBtnTextActive: { color: "#fff" },
  autoTradeSubLabel: { color: COLORS.textMuted, fontSize: TYPE.label, marginBottom: SPACING.xs },
  qtyRow: { flexDirection: "row", gap: SPACING.sm, marginBottom: SPACING.md - 2 },
  qtyBtn: {
    flex: 1,
    backgroundColor: "#1a1410",
    borderRadius: RADIUS.chip,
    paddingVertical: SPACING.sm,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "transparent",
    marginRight: SPACING.sm,
  },
  qtyBtnText: {
    color: COLORS.textPrimary,
    fontWeight: WEIGHT.bold,
    fontFamily: FONT.bold,
    fontSize: TYPE.label,
  },
  autoTradePreview: { color: COLORS.textMuted, fontSize: TYPE.caption, flex: 1, marginBottom: 2 },
  autoTradeMaxNote: { color: COLORS.textMuted, fontSize: TYPE.micro, marginBottom: SPACING.sm + 2 },
  confirmBtn: {
    borderRadius: RADIUS.card,
    paddingVertical: SPACING.md,
    alignItems: "center",
    overflow: "hidden",
  },
  confirmBtnDisabled: { opacity: 0.35 },
  confirmBtnText: {
    color: "#fff",
    fontWeight: WEIGHT.black,
    fontFamily: FONT.black,
    fontSize: TYPE.body + 1,
  },
  autoTradeEmptyText: { color: COLORS.textMuted, fontSize: TYPE.label, marginBottom: SPACING.sm + 2 },
  autoTradeRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(200,130,70,0.45)",
    backgroundColor: "rgba(0,0,0,0.25)",
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  autoTradeRowIcon: { marginRight: SPACING.sm + 2 },
  autoTradeRowTitle: {
    color: COLORS.textPrimary,
    fontWeight: WEIGHT.bold,
    fontFamily: FONT.bold,
    fontSize: TYPE.label,
  },
  autoTradeRowSub: { color: COLORS.textMuted, fontSize: TYPE.caption, marginTop: 1 },
  switchTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#1a1410",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    paddingHorizontal: 2,
    marginRight: SPACING.sm,
  },
  switchTrackOn: { backgroundColor: COLORS.positive },
  switchKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#d8ccb4" },
  switchKnobOn: { alignSelf: "flex-end", backgroundColor: "#f4ffe8" },
  autoTradeDeleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#3a1f1a",
    alignItems: "center",
    justifyContent: "center",
  },
  autoTradeDeleteBtnText: {
    color: "#f0b7a8",
    fontSize: TYPE.label,
    fontWeight: WEIGHT.bold,
    fontFamily: FONT.bold,
  },
});
