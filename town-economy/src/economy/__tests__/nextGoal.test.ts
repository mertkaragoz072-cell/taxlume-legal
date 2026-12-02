import { nextGoal } from "../nextGoal";
import { initialState } from "../useEconomy";
import { townRankThreshold } from "../townRanks";

describe("nextGoal", () => {
  it("points at something the player can buy right now when they have the cash", () => {
    const s = { ...initialState(), cash: 600, townRankIndex: 1 };
    const goal = nextGoal(s);
    expect(goal.kind).not.toBe("rank");
    expect(goal.affordable).toBe(true);
    expect(goal.target).toBeLessThanOrEqual(600);
  });

  it("chooses the cheapest thing on offer", () => {
    const small = nextGoal({ ...initialState(), cash: 5000, townRankIndex: 2 });
    const big = nextGoal({ ...initialState(), cash: 20000, townRankIndex: 2 });
    // more cash never changes which is the cheapest thing, only whether it can be bought
    expect(big.target).toBe(small.target);
    expect(small.affordable).toBe(true);
  });

  it("falls back to the rank when everything to buy is far out of reach", () => {
    const s = { ...initialState(), cash: 1 };
    const goal = nextGoal(s);
    expect(goal.kind).toBe("rank");
    expect(goal.affordable).toBe(false);
    expect(goal.target).toBe(townRankThreshold(1));
  });

  it("chases a rank that is nearly won over any purchase", () => {
    const s = { ...initialState(), cash: townRankThreshold(1) * 0.9 };
    const goal = nextGoal(s);
    expect(goal.kind).toBe("rank");
    expect(goal.progress).toBeGreaterThan(0.85);
  });

  it("skips a kind of purchase that is already being built", () => {
    const base = { ...initialState(), cash: 20000, townRankIndex: 2 };
    const first = nextGoal(base);
    const building = {
      ...base,
      construction: [{ kind: first.kind as "property", ref: "x", startedAt: 0, readyAt: 1e15 }],
    };
    const second = nextGoal(building);
    expect(second.kind).not.toBe(first.kind);
  });
});
