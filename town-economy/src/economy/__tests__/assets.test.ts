import { ASSETS } from "../assets";

describe("investment assets", () => {
  it("has unique ids and sane parameters", () => {
    expect(new Set(ASSETS.map((a) => a.id)).size).toBe(ASSETS.length);
    expect(ASSETS.length).toBeGreaterThanOrEqual(8);
    for (const a of ASSETS) {
      expect(a.basePrice).toBeGreaterThan(0);
      expect(a.volatility).toBeGreaterThan(0);
    }
  });
  it("bond is the calmest and crypto the wildest", () => {
    const vol = (id: string) => ASSETS.find((a) => a.id === id)!.volatility;
    expect(vol("bond")).toBe(Math.min(...ASSETS.map((a) => a.volatility)));
    expect(vol("crypto")).toBe(Math.max(...ASSETS.map((a) => a.volatility)));
  });
});

describe("assets open with the town's rank", () => {
  const { isAssetUnlocked, ASSETS_BY_ID } = jest.requireActual("../assets");
  const { initialState, tradeAsset } = jest.requireActual("../useEconomy");

  it("a village trader can buy gold but not tech stock or crypto", () => {
    const s = { ...initialState(), cash: 100000, townRankIndex: 0 };
    expect(isAssetUnlocked(ASSETS_BY_ID.gold, 0)).toBe(true);
    expect(isAssetUnlocked(ASSETS_BY_ID.techStock, 0)).toBe(false);
    expect(tradeAsset(s, "gold", "buy", 1).assets.gold.holding).toBe(1);
    expect(tradeAsset(s, "techStock", "buy", 1).assets.techStock.holding).toBe(0);
    expect(tradeAsset(s, "crypto", "buy", 1).cash).toBe(100000);
  });

  it("higher ranks open more, and the ladder never skips ahead of crypto", () => {
    expect(isAssetUnlocked(ASSETS_BY_ID.techStock, 4)).toBe(true);
    expect(isAssetUnlocked(ASSETS_BY_ID.crypto, 4)).toBe(false);
    expect(isAssetUnlocked(ASSETS_BY_ID.crypto, 5)).toBe(true);
  });

  it("anything already held can still be sold after a reset or an old save", () => {
    const base = initialState();
    const s = {
      ...base,
      townRankIndex: 0,
      assets: { ...base.assets, crypto: { ...base.assets.crypto, holding: 3, avgCost: 10 } },
    };
    const after = tradeAsset(s, "crypto", "sell", 3);
    expect(after.assets.crypto.holding).toBe(0);
    expect(after.cash).toBeGreaterThan(s.cash);
  });
});
