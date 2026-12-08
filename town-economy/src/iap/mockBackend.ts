import { PRODUCT_IDS, ProductId } from "./products";
import type { IapBackend, IapListeners } from "./types";

const PRICES: Record<ProductId, string> = {
  removeads: "$1.99",
  starterpack: "$2.99",
  skip5: "$0.99",
  skip20: "$1.99",
};

/** A pretend store for development and screenshots (EXPO_PUBLIC_IAP_MOCK=1):
 * every purchase succeeds and no money exists. */
export function createMockIapBackend(): IapBackend {
  let listeners: IapListeners | null = null;
  let n = 0;
  return {
    async connect(l) {
      listeners = l;
    },
    async products() {
      return PRODUCT_IDS.map((id) => ({ id, price: PRICES[id] }));
    },
    async buy(id) {
      n += 1;
      listeners?.onPurchase({ productId: id, transactionId: `mock-${Date.now()}-${n}`, pending: false });
    },
    async finish() {},
    async unfinished() {
      return [];
    },
    async owned() {
      return [];
    },
    async restore() {
      return [];
    },
    disconnect() {
      listeners = null;
    },
  };
}
