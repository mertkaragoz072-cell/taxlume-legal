import { Platform } from "react-native";
import { isProductId, PRODUCT_IDS } from "./products";
import type { IapBackend, PurchaseFailure, StoreProduct, StorePurchase } from "./types";

type Iap = typeof import("expo-iap");
type Purchase = import("expo-iap").Purchase;

const toStorePurchase = (p: Purchase): StorePurchase => ({
  productId: p.productId,
  transactionId: p.id,
  pending: p.purchaseState === "pending",
  raw: p,
});

function failureOf(code: string | undefined): PurchaseFailure {
  if (code === "user-cancelled") return "cancelled";
  if (code === "pending" || code === "deferred-payment") return "pending";
  return "failed";
}

/** The App Store, through expo-iap. iOS only for now: no products are set up in
 * Google Play, so Android shows no shop. */
export function createIapBackend(): IapBackend | null {
  if (Platform.OS !== "ios") return null;
  let iap: Iap;
  try {
    // Required lazily so a runtime without the native module (Expo Go) still starts.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iap = require("expo-iap") as Iap;
  } catch {
    return null;
  }
  let subscriptions: { remove: () => void }[] = [];
  let connected = false;

  const owned = async () => (await iap.getAvailablePurchases()).map(toStorePurchase);

  return {
    async connect({ onPurchase, onFailure }) {
      subscriptions.forEach((s) => s.remove());
      subscriptions = [
        iap.purchaseUpdatedListener((p) => onPurchase(toStorePurchase(p))),
        iap.purchaseErrorListener((e) => onFailure(failureOf(e.code))),
      ];
      await iap.initConnection();
      connected = true;
    },
    async products() {
      if (!connected) return [];
      const list = (await iap.fetchProducts({ skus: PRODUCT_IDS, type: "in-app" })) ?? [];
      const found: StoreProduct[] = [];
      for (const p of list) {
        if (isProductId(p.id)) found.push({ id: p.id, price: p.displayPrice });
      }
      return found;
    },
    async buy(id) {
      await iap.requestPurchase({ request: { apple: { sku: id } }, type: "in-app" });
    },
    async finish(purchase, isConsumable) {
      await iap.finishTransaction({ purchase: purchase.raw as Purchase, isConsumable });
    },
    async unfinished() {
      return (await iap.getPendingTransactionsIOS()).map(toStorePurchase);
    },
    owned,
    async restore() {
      await iap.restorePurchases();
      return owned();
    },
    disconnect() {
      subscriptions.forEach((s) => s.remove());
      subscriptions = [];
      connected = false;
      void iap.endConnection().catch(() => {});
    },
  };
}
