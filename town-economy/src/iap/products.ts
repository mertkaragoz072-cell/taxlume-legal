/** What the shop sells. The ids are the App Store Connect product ids, and the
 * prices live there too: the shop shows whatever the store says. */
export type ProductId = "removeads" | "starterpack" | "skip5" | "skip20";

export interface ProductInfo {
  id: ProductId;
  /** bought again and again; the others are bought once and can be restored */
  consumable: boolean;
  /** turns the full-screen ads off (the optional "watch an ad" offers stay) */
  noAds: boolean;
  /** five-minute time skips added to the wallet */
  skips: number;
  /** money added to the town's treasury */
  coins: number;
}

export const STARTER_SKIPS = 10;
export const STARTER_COINS = 2000;

export const PRODUCTS: Record<ProductId, ProductInfo> = {
  removeads: { id: "removeads", consumable: false, noAds: true, skips: 0, coins: 0 },
  starterpack: {
    id: "starterpack",
    consumable: false,
    noAds: true,
    skips: STARTER_SKIPS,
    coins: STARTER_COINS,
  },
  skip5: { id: "skip5", consumable: true, noAds: false, skips: 5, coins: 0 },
  skip20: { id: "skip20", consumable: true, noAds: false, skips: 20, coins: 0 },
};

/** The order the shop lists them in. */
export const PRODUCT_IDS: ProductId[] = ["starterpack", "removeads", "skip5", "skip20"];

export function isProductId(id: string): id is ProductId {
  return Object.prototype.hasOwnProperty.call(PRODUCTS, id);
}
