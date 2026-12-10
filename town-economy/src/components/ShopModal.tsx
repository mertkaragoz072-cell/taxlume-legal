import React from "react";
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useEconomyContext } from "../economy/EconomyContext";
import { PRODUCT_IDS, PRODUCTS, ProductId, STARTER_COINS } from "../iap/products";
import { usePurchases } from "../iap/PurchasesContext";
import { FONT, TYPE } from "../theme";
import { Text } from "./AppText";
import { ModalBackdrop } from "./ModalBackdrop";
import { BigButton, ModalShell } from "./ModalKit";
import { GoldButton } from "./PanelKit";

const ICONS: Record<ProductId, string> = {
  starterpack: "🎁",
  removeads: "🚫",
  skip5: "⏩",
  skip20: "⏩",
};

/** The in-game shop: what the store sells, at the store's own prices. One-time
 * purchases show as owned, and "restore purchases" (which the App Store
 * requires) brings them back on a new phone or after a reinstall. */
export function ShopModal() {
  const { t } = useEconomyContext();
  const shop = usePurchases();
  const { height } = useWindowDimensions();
  if (!shop.shopOpen) return null;

  const isOwned = (id: ProductId) =>
    !PRODUCTS[id].consumable && (shop.owned.includes(id) || (id === "removeads" && shop.noAds));

  return (
    <Modal transparent visible animationType="fade" onRequestClose={shop.closeShop}>
      <ModalBackdrop>
        <ModalShell title={t("shop.title")} onClose={shop.closeShop}>
          <Text style={styles.skips}>{t("shop.skipsLeft", { n: shop.skips })}</Text>
          <ScrollView style={{ maxHeight: height * 0.55 }}>
            {PRODUCT_IDS.map((id) => {
              const product = shop.products.find((p) => p.id === id);
              if (!product) return null;
              const name = t(`shop.${id}.name`);
              return (
                <View key={id} style={styles.card}>
                  <Text style={styles.icon}>{ICONS[id]}</Text>
                  <View style={styles.text}>
                    <Text style={styles.name}>{name}</Text>
                    <Text style={styles.desc}>{t(`shop.${id}.desc`, { coins: STARTER_COINS })}</Text>
                  </View>
                  {isOwned(id) ? (
                    <Text style={styles.owned}>✓ {t("shop.owned")}</Text>
                  ) : (
                    <GoldButton
                      label={shop.busy === id ? "…" : product.price}
                      accessibilityLabel={`${name} ${product.price}`}
                      disabled={shop.busy !== null}
                      onPress={() => shop.buy(id)}
                    />
                  )}
                </View>
              );
            })}
          </ScrollView>
          <Text style={styles.notice} accessibilityLiveRegion="polite">
            {shop.notice ? t(`shop.${shop.notice}`) : " "}
          </Text>
          <BigButton
            label={t("shop.restore")}
            height={40}
            fontSize={15}
            disabled={shop.busy !== null}
            onPress={shop.restore}
          />
        </ModalShell>
      </ModalBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  skips: {
    color: "#e8c777",
    fontFamily: FONT.bold,
    fontSize: TYPE.label,
    textAlign: "center",
    marginBottom: 8,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(232,199,119,0.35)",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  icon: { width: 28, textAlign: "center", fontSize: 22 },
  text: { flex: 1 },
  name: { color: "#f4e8ce", fontFamily: FONT.black, fontSize: TYPE.body },
  desc: { color: "#cdbb98", fontFamily: FONT.medium, fontSize: TYPE.label },
  owned: { color: "#8fd19a", fontFamily: FONT.bold, fontSize: TYPE.label },
  notice: {
    color: "#e8c777",
    fontFamily: FONT.medium,
    fontSize: TYPE.label,
    textAlign: "center",
    minHeight: 18,
  },
});
