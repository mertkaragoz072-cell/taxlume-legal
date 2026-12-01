import { initialState, tick } from "../useEconomy";
import { LOST_TREASURE_MAX_PER_RANK } from "../constants";

it("a hoard of cash does not grow without bound from treasure finds", () => {
  let s = { ...initialState(), cash: 5_000_000, townRankIndex: 2 };
  const before = s.cash;
  let maxStep = 0;
  for (let i = 0; i < 4000; i++) {
    const c0 = s.cash;
    s = tick({ ...s, pendingDecision: null, pendingRequest: null, pendingRivalOffer: null, taxRate: 0 });
    if (s.cash - c0 > maxStep) maxStep = s.cash - c0;
    s.cash = Math.min(s.cash, before + 1e9);
  }
  // No single tick adds more than a treasure cap plus ordinary income
  expect(maxStep).toBeLessThan(LOST_TREASURE_MAX_PER_RANK * 3 + 5000);
});
