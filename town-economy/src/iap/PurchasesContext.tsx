import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useEconomyContext } from "../economy/EconomyContext";
import { createIapBackend } from "./iapBackend";
import { createMockIapBackend } from "./mockBackend";
import { isProductId, PRODUCTS, ProductId } from "./products";
import type { IapBackend, StoreProduct, StorePurchase } from "./types";
import {
  applyPurchase,
  applyRestore,
  EMPTY_WALLET,
  hasNoAds,
  loadWallet,
  saveWallet,
  spendSkip as withoutOneSkip,
  takeCoins,
  Wallet,
} from "./wallet";

/** What the last thing the player did in the shop came to. */
export type ShopNotice = "success" | "failed" | "pending" | "restored" | "nothing";

interface PurchasesValue {
  /** the store answered with products, so a shop can be offered */
  available: boolean;
  products: StoreProduct[];
  owned: ProductId[];
  noAds: boolean;
  skips: number;
  /** the product being bought, or "restore" while restoring */
  busy: ProductId | "restore" | null;
  notice: ShopNotice | null;
  shopOpen: boolean;
  openShop: () => void;
  closeShop: () => void;
  buy: (id: ProductId) => void;
  restore: () => void;
  /** takes one time skip from the wallet; false when there is none */
  spendSkip: () => boolean;
}

const PurchasesContext = createContext<PurchasesValue>({
  available: false,
  products: [],
  owned: [],
  noAds: false,
  skips: 0,
  busy: null,
  notice: null,
  shopOpen: false,
  openShop: () => {},
  closeShop: () => {},
  buy: () => {},
  restore: () => {},
  spendSkip: () => false,
});

export function getIapBackend(): IapBackend | null {
  if (process.env.EXPO_PUBLIC_IAP_MOCK === "1") return createMockIapBackend();
  return createIapBackend();
}

export function PurchasesProvider({
  children,
  backend: given,
}: {
  children: React.ReactNode;
  backend?: IapBackend | null;
}) {
  const backend = useMemo(() => (given !== undefined ? given : getIapBackend()), [given]);
  const { state, hydrated, started, grantStoreCoins } = useEconomyContext();
  const [wallet, setWallet] = useState<Wallet>(EMPTY_WALLET);
  const [loaded, setLoaded] = useState(false);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [busy, setBusy] = useState<ProductId | "restore" | null>(null);
  const [notice, setNotice] = useState<ShopNotice | null>(null);
  const [shopOpen, setShopOpen] = useState(false);

  // The ref is the truth; the state only redraws. Two taps in one frame must not
  // both spend the same skip.
  const walletRef = useRef<Wallet>(EMPTY_WALLET);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  /** applies a change now and resolves once it is on disk */
  const change = useCallback((fn: (w: Wallet) => Wallet): Promise<void> => {
    walletRef.current = fn(walletRef.current);
    setWallet(walletRef.current);
    const write = saving.current.then(() => saveWallet(walletRef.current));
    saving.current = write.catch(() => {});
    return write;
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadWallet()
      .catch(() => null)
      .then((stored) => {
        // An unreadable wallet is not overwritten: nothing is loaded, nothing is sold.
        if (cancelled || !stored) return;
        walletRef.current = stored;
        setWallet(stored);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Delivered first, then marked finished: if anything fails in between, the
  // store hands the transaction over again at the next start.
  const deliver = useCallback(
    async (purchase: StorePurchase) => {
      if (!backend || !isProductId(purchase.productId)) return;
      if (purchase.pending) {
        setBusy(null);
        setNotice("pending");
        return;
      }
      try {
        await change((w) => applyPurchase(w, purchase.productId, purchase.transactionId));
        await backend.finish(purchase, PRODUCTS[purchase.productId].consumable);
        setNotice("success");
      } catch {
        setNotice("failed");
      }
      setBusy(null);
    },
    [backend, change]
  );

  useEffect(() => {
    if (!backend || !loaded) return;
    let cancelled = false;
    const fetchProducts = async () => {
      const list = await backend.products();
      if (!cancelled) setProducts(list);
      return list.length;
    };
    let count = 0;
    const open = async () => {
      await backend.connect({
        onPurchase: (p) => void deliver(p),
        onFailure: (reason) => {
          setBusy(null);
          setNotice(reason === "cancelled" ? null : reason);
        },
      });
      // What was paid for comes first; it does not depend on the shop listing,
      // and a failure in one of these steps must not stop the others.
      const unfinished = await backend.unfinished().catch(() => []);
      for (const purchase of unfinished) {
        if (!purchase.pending) await deliver(purchase);
      }
      const held = await backend.owned().catch(() => []);
      const heldIds = held.filter((p) => !p.pending).map((p) => p.productId);
      await change((w) => applyRestore(w, heldIds)).catch(() => {});
      count = await fetchProducts();
    };
    open().catch(() => {});
    // No network at start-up: ask again when the player comes back to the app.
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active" && count === 0) {
        fetchProducts()
          .then((n) => (count = n))
          .catch(() => {});
      }
    });
    return () => {
      cancelled = true;
      sub.remove();
      backend.disconnect();
    };
  }, [backend, loaded, change, deliver]);

  // Bought money waits until there is a running town to receive it.
  useEffect(() => {
    if (!loaded || !hydrated || !started || state.gameOver) return;
    const amount = walletRef.current.pendingCoins;
    if (amount <= 0) return;
    void change(takeCoins).catch(() => {});
    grantStoreCoins(amount);
  }, [loaded, hydrated, started, state.gameOver, wallet.pendingCoins, change, grantStoreCoins]);

  const buy = useCallback(
    (id: ProductId) => {
      if (!backend) return;
      setBusy(id);
      setNotice(null);
      backend.buy(id).catch(() => {
        // The failure listener says why; this only frees the buttons.
        setBusy(null);
      });
    },
    [backend]
  );

  const restore = useCallback(() => {
    if (!backend) return;
    setBusy("restore");
    setNotice(null);
    (async () => {
      const held = await backend.restore();
      const ids = held.filter((p) => !p.pending && isProductId(p.productId)).map((p) => p.productId);
      await change((w) => applyRestore(w, ids));
      setNotice(ids.length > 0 ? "restored" : "nothing");
    })()
      .catch(() => setNotice("failed"))
      .finally(() => setBusy(null));
  }, [backend, change]);

  const spendSkip = useCallback((): boolean => {
    if (walletRef.current.skips <= 0) return false;
    void change(withoutOneSkip).catch(() => {});
    return true;
  }, [change]);

  const openShop = useCallback(() => {
    setNotice(null);
    setShopOpen(true);
  }, []);
  const closeShop = useCallback(() => {
    setShopOpen(false);
    // A purchase sheet that was dismissed without an answer must not leave the
    // buttons locked the next time.
    setBusy(null);
  }, []);

  const value = useMemo<PurchasesValue>(
    () => ({
      available: products.length > 0,
      products,
      owned: wallet.owned,
      noAds: hasNoAds(wallet),
      skips: wallet.skips,
      busy,
      notice,
      shopOpen,
      openShop,
      closeShop,
      buy,
      restore,
      spendSkip,
    }),
    [products, wallet, busy, notice, shopOpen, openShop, closeShop, buy, restore, spendSkip]
  );

  return <PurchasesContext.Provider value={value}>{children}</PurchasesContext.Provider>;
}

export function usePurchases(): PurchasesValue {
  return useContext(PurchasesContext);
}
