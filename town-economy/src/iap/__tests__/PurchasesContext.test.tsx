import AsyncStorage from "@react-native-async-storage/async-storage";
import React from "react";
import { act, create } from "react-test-renderer";
import { PurchasesProvider, usePurchases } from "../PurchasesContext";
import type { IapBackend, IapListeners, StorePurchase } from "../types";
import { loadWallet, parseWallet, WALLET_KEY } from "../wallet";

const mockGrant = jest.fn();
const mockEconomy = {
  state: { gameOver: false },
  hydrated: true,
  started: true,
  grantStoreCoins: mockGrant,
};
jest.mock("../../economy/EconomyContext", () => ({ useEconomyContext: () => mockEconomy }));

const bought = (productId: string, transactionId: string): StorePurchase => ({
  productId,
  transactionId,
  pending: false,
});

function fakeStore(extra: Partial<IapBackend> = {}) {
  const log: string[] = [];
  let listeners: IapListeners | null = null;
  const backend: IapBackend = {
    connect: async (l) => {
      listeners = l;
    },
    products: async () => [{ id: "skip5", price: "$0.99" }],
    buy: async (id) => listeners?.onPurchase(bought(id, `t-${id}`)),
    finish: async (purchase) => {
      // what is on disk at the moment the store is told "delivered"
      const stored = parseWallet(await AsyncStorage.getItem(WALLET_KEY));
      log.push(`finish ${purchase.transactionId} saved=${stored.processed.includes(purchase.transactionId)}`);
    },
    unfinished: async () => [],
    owned: async () => [],
    restore: async () => [],
    disconnect: () => {},
    ...extra,
  };
  return { backend, log };
}

type Shop = ReturnType<typeof usePurchases>;
let shop: Shop;
function Probe({ onValue }: { onValue: (value: Shop) => void }) {
  onValue(usePurchases());
  return null;
}

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

async function mount(backend: IapBackend) {
  await act(async () => {
    create(
      <PurchasesProvider backend={backend}>
        <Probe onValue={(value) => (shop = value)} />
      </PurchasesProvider>
    );
  });
  await settle();
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockGrant.mockClear();
});

it("saves a purchase before telling the store it was delivered", async () => {
  const { backend, log } = fakeStore();
  await mount(backend);
  expect(shop.available).toBe(true);
  await act(async () => shop.buy("skip5"));
  await settle();
  expect(shop.skips).toBe(5);
  expect(shop.notice).toBe("success");
  expect(log).toEqual(["finish t-skip5 saved=true"]);
});

it("delivers what was paid for but never finished, and puts the money in the town", async () => {
  const { backend } = fakeStore({ unfinished: async () => [bought("starterpack", "t9")] });
  await mount(backend);
  expect(shop.noAds).toBe(true);
  expect(shop.skips).toBe(10);
  expect(mockGrant).toHaveBeenCalledTimes(1);
  expect(mockGrant).toHaveBeenCalledWith(2000);
  expect((await loadWallet()).pendingCoins).toBe(0);
});

it("restores one-time purchases and says so", async () => {
  const { backend } = fakeStore({ restore: async () => [bought("removeads", "t1")] });
  await mount(backend);
  await act(async () => shop.restore());
  await settle();
  expect(shop.noAds).toBe(true);
  expect(shop.notice).toBe("restored");
  expect(mockGrant).not.toHaveBeenCalled();
});

it("spends each skip once", async () => {
  const { backend } = fakeStore();
  await mount(backend);
  await act(async () => shop.buy("skip5"));
  await settle();
  const spent: boolean[] = [];
  await act(async () => {
    for (let i = 0; i < 6; i++) spent.push(shop.spendSkip());
  });
  await settle();
  expect(spent.filter(Boolean)).toHaveLength(5);
  expect((await loadWallet()).skips).toBe(0);
});
