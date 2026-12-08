import { STARTER_COINS, STARTER_SKIPS } from "../products";
import {
  applyPurchase,
  applyRestore,
  EMPTY_WALLET,
  hasNoAds,
  loadWallet,
  parseWallet,
  saveWallet,
  spendSkip,
  takeCoins,
} from "../wallet";

describe("paying out a purchase", () => {
  it("adds skips for a skip pack, every time it is bought", () => {
    let w = applyPurchase(EMPTY_WALLET, "skip5", "t1");
    w = applyPurchase(w, "skip20", "t2");
    w = applyPurchase(w, "skip5", "t3");
    expect(w.skips).toBe(30);
    expect(w.owned).toEqual([]);
    expect(hasNoAds(w)).toBe(false);
  });

  it("pays a redelivered transaction only once", () => {
    const once = applyPurchase(EMPTY_WALLET, "skip5", "t1");
    expect(applyPurchase(once, "skip5", "t1")).toBe(once);
  });

  it("turns the full-screen ads off for remove ads, with nothing else", () => {
    const w = applyPurchase(EMPTY_WALLET, "removeads", "t1");
    expect(hasNoAds(w)).toBe(true);
    expect(w.skips).toBe(0);
    expect(w.pendingCoins).toBe(0);
  });

  it("gives the starter pack's three things", () => {
    const w = applyPurchase(EMPTY_WALLET, "starterpack", "t1");
    expect(hasNoAds(w)).toBe(true);
    expect(w.skips).toBe(STARTER_SKIPS);
    expect(w.pendingCoins).toBe(STARTER_COINS);
  });

  it("never hands the starter pack's extras out twice", () => {
    const first = takeCoins(applyPurchase(EMPTY_WALLET, "starterpack", "t1"));
    const again = applyPurchase(first, "starterpack", "t2");
    expect(again.skips).toBe(STARTER_SKIPS);
    expect(again.pendingCoins).toBe(0);
  });

  it("ignores a product it does not sell", () => {
    expect(applyPurchase(EMPTY_WALLET, "gold999", "t1")).toBe(EMPTY_WALLET);
  });
});

describe("restoring", () => {
  it("brings back one-time purchases, without skips or money", () => {
    const w = applyRestore(EMPTY_WALLET, ["starterpack", "skip5", "unknown"]);
    expect(w.owned).toEqual(["starterpack"]);
    expect(hasNoAds(w)).toBe(true);
    expect(w.skips).toBe(0);
    expect(w.pendingCoins).toBe(0);
  });

  it("does not stop an undelivered starter pack from being paid out", () => {
    const restored = applyRestore(EMPTY_WALLET, ["starterpack"]);
    const delivered = applyPurchase(restored, "starterpack", "t1");
    expect(delivered.skips).toBe(STARTER_SKIPS);
    expect(delivered.pendingCoins).toBe(STARTER_COINS);
  });

  it("changes nothing when there is nothing new", () => {
    const w = applyRestore(EMPTY_WALLET, []);
    expect(w).toBe(EMPTY_WALLET);
  });
});

describe("spending", () => {
  it("takes one skip and never goes below zero", () => {
    const w = applyPurchase(EMPTY_WALLET, "skip5", "t1");
    expect(spendSkip(w).skips).toBe(4);
    expect(spendSkip(EMPTY_WALLET)).toBe(EMPTY_WALLET);
  });
});

describe("the stored wallet", () => {
  it("survives a save and a load", async () => {
    const w = applyPurchase(EMPTY_WALLET, "starterpack", "t1");
    await saveWallet(w);
    expect(await loadWallet()).toEqual(w);
  });

  it("starts empty when there is none or it is damaged", () => {
    expect(parseWallet(null)).toEqual(EMPTY_WALLET);
    expect(parseWallet("not json")).toEqual(EMPTY_WALLET);
    expect(parseWallet('{"skips":-3,"owned":["x","removeads"]}')).toEqual({
      ...EMPTY_WALLET,
      owned: ["removeads"],
    });
  });
});
