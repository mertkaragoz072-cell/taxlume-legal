import React from "react";
import { StyleSheet, View } from "react-native";
import { useAds } from "../ads/AdsContext";
import { useEconomyContext } from "../economy/EconomyContext";
import {
  AD_SKIP_MS,
  formatWait,
  ImprovementKind,
  improvementProgress,
  PendingImprovement,
} from "../economy/construction";
import { useClock } from "../hooks/useClock";
import { usePurchases } from "../iap/PurchasesContext";
import { FONT } from "../theme";
import { Text } from "./AppText";
import { GoldButton } from "./PanelKit";

/** What an improvement under construction looks like in its card: a countdown,
 * a thin progress bar, and the buttons that take five minutes off (or finish it
 * outright when five minutes or less are left): watching an ad, when one can be
 * shown, or spending a bought time skip. With no skips left, a way to the shop. */
export function BuildStatus({ item, kind }: { item: PendingImprovement; kind: ImprovementKind }) {
  const { t, skipImprovement } = useEconomyContext();
  const ads = useAds();
  const shop = usePurchases();
  const now = useClock(1000);
  const remaining = Math.max(0, item.readyAt - now);
  const finishes = remaining <= AD_SKIP_MS;

  return (
    <View style={styles.box}>
      <Text style={styles.time}>⏳ {formatWait(remaining)}</Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${improvementProgress(item, now) * 100}%` }]} />
      </View>
      {ads.available && remaining > 0 && (
        <GoldButton
          label={finishes ? t("build.adFinish") : t("build.adSkip")}
          height={30}
          onPress={() => void ads.showRewarded().then((ok) => ok && skipImprovement(kind))}
        />
      )}
      {remaining > 0 && shop.skips > 0 && (
        <GoldButton
          label={t(finishes ? "build.useSkipFinish" : "build.useSkip", { n: shop.skips })}
          height={30}
          onPress={() => {
            // Not for something that finished since the last redraw.
            if (item.readyAt > Date.now() && shop.spendSkip()) skipImprovement(kind);
          }}
        />
      )}
      {remaining > 0 && shop.skips === 0 && shop.available && (
        <GoldButton label={t("build.getSkips")} height={30} onPress={shop.openShop} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "stretch", gap: 4, minWidth: 92 },
  time: { color: "#3d2415", fontFamily: FONT.bold, fontSize: 14, textAlign: "center" },
  track: { height: 5, borderRadius: 3, backgroundColor: "rgba(61,36,21,0.25)", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3, backgroundColor: "#1f6b32" },
});
