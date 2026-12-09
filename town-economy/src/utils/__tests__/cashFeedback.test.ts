import { visibleCashChange } from "../cashFeedback";

describe("visibleCashChange", () => {
  it("shows a real gain, even a small one in a young town", () => {
    expect(visibleCashChange(2.6, 250)).toBe(true);
    expect(visibleCashChange(30, 250)).toBe(true);
  });

  it("ignores the pennies of a tick", () => {
    expect(visibleCashChange(0.4, 250)).toBe(false);
    expect(visibleCashChange(0, 250)).toBe(false);
    // half a percent of a rich town is still the economy ticking over
    expect(visibleCashChange(300, 1_000_000)).toBe(false);
    expect(visibleCashChange(6_000, 1_000_000)).toBe(true);
  });

  it("only shows a loss once it is a purchase", () => {
    expect(visibleCashChange(-1, 250)).toBe(false);
    expect(visibleCashChange(-3, 250)).toBe(true);
    expect(visibleCashChange(-5_000, 1_000_000)).toBe(false);
    expect(visibleCashChange(-20_000, 1_000_000)).toBe(true);
  });

  it("copes with junk", () => {
    expect(visibleCashChange(NaN, 100)).toBe(false);
    expect(visibleCashChange(Infinity, 100)).toBe(false);
  });
});
