import AsyncStorage from "@react-native-async-storage/async-storage";
import { isProductId, PRODUCTS, ProductId } from "./products";

/** What the player has paid for. Kept apart from the town's save on purpose:
 * starting a new town, a prestige or a copied save code must neither lose a
 * purchase nor hand out a second copy of one. */
export interface Wallet {
  /** one-time purchases this store account holds */
  owned: ProductId[];
  /** unused five-minute time skips */
  skips: number;
  /** the starter pack's skips and coins have been handed out on this install */
  starterGranted: boolean;
  /** bought money not yet put in the town's treasury (no town running yet) */
  pendingCoins: number;
  /** store transactions already paid out, newest last */
  processed: string[];
}

export const WALLET_KEY = "golden-town-wallet-v1";
const PROCESSED_CAP = 200;

export const EMPTY_WALLET: Wallet = {
  owned: [],
  skips: 0,
  starterGranted: false,
  pendingCoins: 0,
  processed: [],
};

export function hasNoAds(wallet: Wallet): boolean {
  return wallet.owned.some((id) => PRODUCTS[id].noAds);
}

function addOwned(owned: ProductId[], id: ProductId): ProductId[] {
  return owned.includes(id) ? owned : [...owned, id];
}

/** Pays out one store transaction. Safe to call again with the same one: the
 * store redelivers a transaction until it is marked finished. */
export function applyPurchase(wallet: Wallet, productId: string, transactionId: string): Wallet {
  if (!isProductId(productId) || wallet.processed.includes(transactionId)) return wallet;
  const product = PRODUCTS[productId];
  const processed = [...wallet.processed, transactionId].slice(-PROCESSED_CAP);
  const owned = product.consumable ? wallet.owned : addOwned(wallet.owned, productId);
  // A one-time pack hands out its extras once, however the store reports it.
  const alreadyPaid = productId === "starterpack" && wallet.starterGranted;
  return {
    owned,
    skips: wallet.skips + (alreadyPaid ? 0 : product.skips),
    pendingCoins: wallet.pendingCoins + (alreadyPaid ? 0 : product.coins),
    starterGranted: wallet.starterGranted || productId === "starterpack",
    processed,
  };
}

/** "Restore purchases" (and the quiet check at start-up): gives back the one-time
 * entitlements the account holds. No skips or money — those were used where they
 * were bought. */
export function applyRestore(wallet: Wallet, productIds: string[]): Wallet {
  let owned = wallet.owned;
  for (const id of productIds) {
    if (isProductId(id) && !PRODUCTS[id].consumable) owned = addOwned(owned, id);
  }
  return owned === wallet.owned ? wallet : { ...wallet, owned };
}

export function spendSkip(wallet: Wallet): Wallet {
  return wallet.skips > 0 ? { ...wallet, skips: wallet.skips - 1 } : wallet;
}

export function takeCoins(wallet: Wallet): Wallet {
  return wallet.pendingCoins > 0 ? { ...wallet, pendingCoins: 0 } : wallet;
}

const count = (v: unknown): number => (typeof v === "number" && v > 0 && isFinite(v) ? Math.floor(v) : 0);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

export function parseWallet(raw: string | null): Wallet {
  if (!raw) return EMPTY_WALLET;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    return {
      owned: strings(data.owned).filter(isProductId),
      skips: count(data.skips),
      starterGranted: data.starterGranted === true,
      pendingCoins: count(data.pendingCoins),
      processed: strings(data.processed),
    };
  } catch {
    return EMPTY_WALLET;
  }
}

export async function loadWallet(): Promise<Wallet> {
  return parseWallet(await AsyncStorage.getItem(WALLET_KEY));
}

export async function saveWallet(wallet: Wallet): Promise<void> {
  await AsyncStorage.setItem(WALLET_KEY, JSON.stringify(wallet));
}
