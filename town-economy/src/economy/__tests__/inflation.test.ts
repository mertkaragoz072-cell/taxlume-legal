import { INFLATION_INDEX_FLOOR } from "../constants";
import { tick } from "../tick";
import { initialState } from "../useEconomy";

describe("inflationIndex floor", () => {
  it("eases but never collapses under a long, sustained-happy idle run", () => {
    // A content town (low tax, nothing to make it unhappy) reverts its
    // inflationRate toward a negative target indefinitely (see the comment
    // by inflationTarget in tick.ts) — and since inflationIndex is that
    // rate's running product, compounding even a mild negative rate for
    // long enough used to decay it toward zero with no way back, crushing
    // every good's price through priceFromSupply's inflationIndex/100 term.
    // A pending decision/request/rival offer would otherwise pause the
    // whole sim (tick() no-ops while one is set), so clear them each tick
    // to simulate a player who promptly answers every popup — the point
    // here is the index's own long-run floor, not interruption handling.
    let s = initialState();
    let minSeen = s.inflationIndex;
    for (let i = 0; i < 3000; i++) {
      s = tick(s);
      if (s.pendingDecision || s.pendingRequest || s.pendingRivalOffer) {
        s = { ...s, pendingDecision: null, pendingRequest: null, pendingRivalOffer: null };
      }
      expect(s.inflationIndex).toBeGreaterThanOrEqual(INFLATION_INDEX_FLOOR);
      minSeen = Math.min(minSeen, s.inflationIndex);
    }
    // Deflation is now mild (a few percent a game day at most), so over this run the
    // index may ease or even rise, but it never gets near the floor.
    expect(minSeen).toBeGreaterThanOrEqual(INFLATION_INDEX_FLOOR);
  });
});

describe("inflation danger warning", () => {
  // Imported late so this block stands on its own.
  const { initialState, tick } = jest.requireActual("../useEconomy");
  const { DIFFICULTIES } = jest.requireActual("../difficulty");

  // No random event may move the index between the setup and the check.
  beforeEach(() => jest.spyOn(Math, "random").mockReturnValue(0.999));
  afterEach(() => jest.restoreAllMocks());

  const nearLimit = (fraction: number) => {
    const s = initialState();
    const limit = DIFFICULTIES[s.difficulty].hyperinflationIndex;
    return { ...s, inflationIndex: limit * fraction, tick: 500 };
  };

  it("warns once on the way up, then again at the last stretch", () => {
    const a = tick(nearLimit(0.75));
    expect(a.inflationWarnLevel).toBe(1);
    expect(a.eventLog.some((e: { key?: string }) => e.key === "msg.inflationDanger1")).toBe(true);
    // a second tick at the same level does not repeat it
    const b = tick({ ...a, eventLog: [] });
    expect(b.eventLog.some((e: { key?: string }) => e.key === "msg.inflationDanger1")).toBe(false);
    const c = tick({ ...b, inflationIndex: DIFFICULTIES[b.difficulty].hyperinflationIndex * 0.93 });
    expect(c.inflationWarnLevel).toBe(2);
  });

  it("re-arms once the index has fallen well back", () => {
    const warned = { ...nearLimit(0.4), inflationWarnLevel: 2 };
    expect(tick(warned).inflationWarnLevel).toBe(0);
  });
});
