import type { ProductId } from "./products";

export interface StoreProduct {
  id: ProductId;
  /** the price as the store writes it, in the player's own currency */
  price: string;
}

export interface StorePurchase {
  productId: string;
  transactionId: string;
  /** waiting on something outside the app (Ask to Buy, a bank check) */
  pending: boolean;
  /** the store's own object, handed back to finish the transaction */
  raw?: unknown;
}

export type PurchaseFailure = "cancelled" | "pending" | "failed";

export interface IapListeners {
  onPurchase: (purchase: StorePurchase) => void;
  onFailure: (reason: PurchaseFailure) => void;
}

/** The little the game needs from a store. */
export interface IapBackend {
  /** opens the store connection and starts listening for transactions */
  connect(listeners: IapListeners): Promise<void>;
  products(): Promise<StoreProduct[]>;
  /** starts a purchase; its outcome arrives through the listeners */
  buy(id: ProductId): Promise<void>;
  /** tells the store the goods were delivered */
  finish(purchase: StorePurchase, consumable: boolean): Promise<void>;
  /** paid for but never marked delivered */
  unfinished(): Promise<StorePurchase[]>;
  /** one-time purchases the account holds */
  owned(): Promise<StorePurchase[]>;
  /** asks the store to sync the account (may show a sign-in), then lists them */
  restore(): Promise<StorePurchase[]>;
  disconnect(): void;
}
