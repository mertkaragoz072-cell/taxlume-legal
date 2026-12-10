import { CRISIS_TEMPLATES, CRISIS_TEMPLATES_BY_ID } from "../crises";
import { GOODS_BY_ID } from "../goods";
import { t } from "../../i18n/t";
import { TOWNS } from "../towns";
import { EconomyStats } from "../types";
import { UPGRADES_BY_ID } from "../upgrades";
import { WEEKLY_CHALLENGE_TEMPLATES_BY_ID } from "../weeklyChallenges";
import {
  AUTO_TRADE_MAX_RULES,
  AUTO_TRADE_TRIGGER_PCT_STEPS,
  BULK_CONTRACT_BONUS_PCT,
  BULK_CONTRACT_MAX_ACTIVE,
  BULK_CONTRACT_TERM_DAY_STEPS,
  CARAVAN_INSURANCE_COST_PCT,
  CARAVAN_RAID_CHANCE,
  CARAVAN_RAID_LOSS_MAX,
  CARAVAN_RAID_LOSS_MIN,
  HOT_STREAK_BONUS_PER_TRADE,
  HOT_STREAK_MAX_BONUS,
  LEGENDARY_POINTS_PER_PRESTIGE,
  LEGENDARY_UNLOCK_PRESTIGE_LEVEL,
  LOAN_MAX_INTEREST_RATE_PER_DAY,
  LOAN_MIN_CAP,
  LOAN_MIN_INTEREST_RATE_PER_DAY,
  LOAN_TERM_MONTHS_STEPS,
  MYTHIC_UNLOCK_LEGENDARY_POINTS,
  PRESTIGE_POINTS_PER_PRESTIGE,
  DOCTRINE_UNLOCK_NET_WORTH,
  PRESTIGE_UNLOCK_NET_WORTH,
  RIVAL_TOWN_GRACE_DAYS,
  RIVAL_TOWN_GROWTH_RATE,
  SPEED_BOOST_DURATION_MS,
  STORAGE_BASE_CAPACITY,
  TICKS_PER_GAME_DAY,
  addAutoTradeRule,
  applyAutoTradeRules,
  applyFestivalClaim,
  applyMythicUnlock,
  applyWeeklyChallengeClaim,
  chooseDoctrine,
  claimSpeedBoost,
  computeNetWorth,
  dailyCheckIn,
  effectiveTariffRate,
  estimateTaxIncomePerTick,
  gameDayFromTick,
  initialState,
  isGoodUnlocked,
  loanCap,
  loanDayRateToTickRate,
  loanInterestRatePerDay,
  loanTickRateToDayRate,
  marketSpread,
  openBulkContract,
  prestige,
  removeAutoTradeRule,
  repayLoan,
  researchCost,
  sendCaravan,
  storageCapacity,
  takeLoan,
  tick,
  toggleAutoTradeRule,
  totalGoodsHolding,
  trade,
} from "../useEconomy";

describe("gameDayFromTick", () => {
  it("starts at day 1 and advances every TICKS_PER_GAME_DAY ticks", () => {
    expect(gameDayFromTick(0)).toBe(1);
    expect(gameDayFromTick(TICKS_PER_GAME_DAY - 1)).toBe(1);
    expect(gameDayFromTick(TICKS_PER_GAME_DAY)).toBe(2);
    expect(gameDayFromTick(TICKS_PER_GAME_DAY * 3)).toBe(4);
  });
});

describe("isGoodUnlocked", () => {
  it("treats a good with no unlockRank as always available", () => {
    const state = initialState();
    expect(isGoodUnlocked(GOODS_BY_ID.bread, state)).toBe(true);
  });

  it("gates a rank-locked good until the town reaches that rank", () => {
    const honey = GOODS_BY_ID.honey;
    expect(honey.unlockRank).toBe(1);
    const village = { ...initialState(), townRankIndex: 0 };
    const town = { ...initialState(), townRankIndex: 1 };
    expect(isGoodUnlocked(honey, village)).toBe(false);
    expect(isGoodUnlocked(honey, town)).toBe(true);
  });
});

describe("trade", () => {
  it("buying reduces cash and increases holding by the traded amount", () => {
    const state = initialState();
    // Buying fills a hair above the quoted mid-price (the bid/ask spread).
    const buyPrice = state.goods.bread.price * (1 + marketSpread(state) / 2);
    const next = trade(state, "bread", "buy", 5);
    expect(next.goods.bread.holding).toBe(5);
    expect(next.cash).toBeCloseTo(state.cash - 5 * buyPrice, 6);
    expect(next.stats.totalTrades).toBe(1);
  });

  it("clamps a buy order to what the player can actually afford", () => {
    const state = { ...initialState(), cash: 10 };
    const buyPrice = state.goods.bread.price * (1 + marketSpread(state) / 2);
    const affordable = Math.floor(10 / buyPrice);
    const next = trade(state, "bread", "buy", 999);
    expect(next.goods.bread.holding).toBe(affordable);
    expect(next.cash).toBeGreaterThanOrEqual(0);
  });

  it("selling more than held is a no-op", () => {
    const state = initialState();
    const next = trade(state, "bread", "sell", 5);
    expect(next).toBe(state);
  });

  it("buying then selling the same quantity costs exactly the round-trip spread", () => {
    const state = initialState();
    const bought = trade(state, "bread", "buy", 3);
    const soldBack = trade(bought, "bread", "sell", 3);
    const spreadCost = 3 * state.goods.bread.price * marketSpread(state);
    expect(state.cash - soldBack.cash).toBeCloseTo(spreadCost, 6);
    expect(soldBack.goods.bread.holding).toBe(0);
  });

  it("a large buy leaves lingering upward demand pressure that a tick then decays", () => {
    const state = { ...initialState(), cash: 100000 };
    const bought = trade(state, "bread", "buy", 100);
    expect(bought.goods.bread.demandPressure).toBeGreaterThan(0);
    // The price paid for the trade itself is still quoted off the old mid —
    // the bump only shows up once tick() re-derives price from it.
    const afterTick = tick({ ...bought, paused: false });
    expect(afterTick.goods.bread.price).toBeGreaterThan(state.goods.bread.price);
    expect(afterTick.goods.bread.demandPressure).toBeLessThan(bought.goods.bread.demandPressure);
  });

  it("a large sell leaves lingering downward demand pressure", () => {
    const state = { ...initialState(), cash: 100000 };
    const bought = trade(state, "bread", "buy", 150);
    const sold = trade(bought, "bread", "sell", 100);
    expect(sold.goods.bread.demandPressure).toBeLessThan(bought.goods.bread.demandPressure);
  });

  it("clamps a buy order to the remaining storage capacity", () => {
    const state = { ...initialState(), cash: 1000000 };
    const cap = storageCapacity(state);
    const next = trade(state, "bread", "buy", cap + 500);
    expect(totalGoodsHolding(next)).toBeCloseTo(cap, 6);
  });

  it("rejects a buy outright once storage is already full", () => {
    const state = { ...initialState(), cash: 1000000 };
    const cap = storageCapacity(state);
    const full = trade(state, "bread", "buy", cap);
    const next = trade(full, "honey", "buy", 5);
    expect(next).toBe(full);
  });
});

describe("claimSpeedBoost", () => {
  it("starts a boost that runs for a full day", () => {
    const before = Date.now();
    const state = claimSpeedBoost(initialState(), "2026-09-18");
    expect(state.speedBoostExpiresAt).not.toBeNull();
    expect(state.speedBoostExpiresAt!).toBeGreaterThanOrEqual(before + SPEED_BOOST_DURATION_MS);
    expect(state.speedBoostClaimedDate).toBe("2026-09-18");
  });

  it("refuses a second claim on the same calendar day", () => {
    const claimed = claimSpeedBoost(initialState(), "2026-09-18");
    const again = claimSpeedBoost({ ...claimed, speedBoostExpiresAt: null }, "2026-09-18");
    // Not just "no new expiry" — the state must come back untouched, so the
    // boost cannot be farmed by reopening the modal.
    expect(again).toEqual({ ...claimed, speedBoostExpiresAt: null });
  });

  it("allows a fresh claim the next day", () => {
    const claimed = claimSpeedBoost(initialState(), "2026-09-18");
    const next = claimSpeedBoost({ ...claimed, speedBoostExpiresAt: null }, "2026-09-19");
    expect(next.speedBoostExpiresAt).not.toBeNull();
    expect(next.speedBoostClaimedDate).toBe("2026-09-19");
  });

  it("does nothing once the run is over", () => {
    const over = { ...initialState(), gameOver: true };
    expect(claimSpeedBoost(over, "2026-09-18")).toBe(over);
  });
});

describe("storageCapacity", () => {
  it("starts at the base capacity with no storageYard upgrade", () => {
    const state = initialState();
    expect(storageCapacity(state)).toBe(STORAGE_BASE_CAPACITY);
  });

  it("grows with the storageYard upgrade level", () => {
    const state = { ...initialState(), upgrades: { ...initialState().upgrades, storageYard: 2 } };
    expect(storageCapacity(state)).toBeGreaterThan(STORAGE_BASE_CAPACITY);
  });
});

describe("openBulkContract", () => {
  it("rejects opening a contract without enough holding of the good", () => {
    const state = initialState();
    expect(state.goods.bread.holding).toBe(0);
    const next = openBulkContract(state, "bread", 10, BULK_CONTRACT_TERM_DAY_STEPS[0]);
    expect(next).toBe(state);
  });

  it("reserves the goods and opens a contract when holding is sufficient", () => {
    const bought = trade({ ...initialState(), cash: 100000 }, "bread", "buy", 20);
    const next = openBulkContract(bought, "bread", 10, BULK_CONTRACT_TERM_DAY_STEPS[0]);
    expect(next.goods.bread.holding).toBe(10);
    expect(next.bulkContracts).toHaveLength(1);
    const contract = next.bulkContracts[0];
    expect(contract.qty).toBe(10);
    expect(contract.lockedPricePerUnit).toBeCloseTo(
      bought.goods.bread.price * (1 + BULK_CONTRACT_BONUS_PCT),
      6
    );
  });

  it("rejects opening beyond the max active bulk contracts", () => {
    let state = trade({ ...initialState(), cash: 100000 }, "bread", "buy", 100);
    for (let i = 0; i < BULK_CONTRACT_MAX_ACTIVE; i++) {
      state = openBulkContract(state, "bread", 1, BULK_CONTRACT_TERM_DAY_STEPS[0]);
    }
    expect(state.bulkContracts).toHaveLength(BULK_CONTRACT_MAX_ACTIVE);
    const next = openBulkContract(state, "bread", 1, BULK_CONTRACT_TERM_DAY_STEPS[0]);
    expect(next).toBe(state);
  });

  describe("settlement at maturity", () => {
    const originalRandom = Math.random;
    afterEach(() => {
      Math.random = originalRandom;
    });

    it("pays out the locked price per unit at maturity via tick()", () => {
      Math.random = () => 0.999999; // clears every chance check in tick() so only the settlement itself moves cash
      // productionQuotas cleared: a hit quota pays its own cash bonus mid-run
      const bought = trade(
        { ...initialState(), cash: 100000, happiness: 50, productionQuotas: [] },
        "bread",
        "buy",
        10
      );
      const opened = openBulkContract(bought, "bread", 10, BULK_CONTRACT_TERM_DAY_STEPS[0]);
      const termTicks = BULK_CONTRACT_TERM_DAY_STEPS[0] * TICKS_PER_GAME_DAY;
      let state = { ...opened, paused: false };
      const expectedPayout = opened.bulkContracts[0].qty * opened.bulkContracts[0].lockedPricePerUnit;
      for (let i = 0; i < termTicks; i++) {
        // quotas are regenerated each new game day; keep them out of the cash total
        state = { ...tick(state), productionQuotas: [] };
      }
      expect(state.bulkContracts).toHaveLength(0);
      expect(state.cash).toBeCloseTo(opened.cash + expectedPayout, 1);
    });
  });
});

describe("loanCap", () => {
  it("caps a loan at a percentage of net worth", () => {
    const state = { ...initialState(), cash: 1000 };
    expect(computeNetWorth(state)).toBe(1000);
    expect(loanCap(state)).toBe(600); // 1000 * LOAN_MAX_NET_WORTH_PCT (0.6)
  });

  it("never drops below LOAN_MIN_CAP even for a very poor town", () => {
    const state = { ...initialState(), cash: 10 };
    expect(loanCap(state)).toBe(LOAN_MIN_CAP);
  });
});

describe("loanInterestRatePerDay", () => {
  it("stays within the configured min/max bounds", () => {
    const state = initialState();
    for (const termMonths of LOAN_TERM_MONTHS_STEPS) {
      const rate = loanInterestRatePerDay(state, termMonths);
      expect(rate).toBeGreaterThanOrEqual(LOAN_MIN_INTEREST_RATE_PER_DAY);
      expect(rate).toBeLessThanOrEqual(LOAN_MAX_INTEREST_RATE_PER_DAY);
    }
  });

  it("a higher bank upgrade level never increases the rate", () => {
    const base = initialState();
    const upgraded = { ...base, upgrades: { ...base.upgrades, bank: 5 } };
    const termMonths = LOAN_TERM_MONTHS_STEPS[0];
    expect(loanInterestRatePerDay(upgraded, termMonths)).toBeLessThanOrEqual(
      loanInterestRatePerDay(base, termMonths)
    );
  });

  it("a longer term never carries a lower rate", () => {
    const state = initialState();
    const shortRate = loanInterestRatePerDay(state, LOAN_TERM_MONTHS_STEPS[0]);
    const longRate = loanInterestRatePerDay(state, LOAN_TERM_MONTHS_STEPS[LOAN_TERM_MONTHS_STEPS.length - 1]);
    expect(longRate).toBeGreaterThanOrEqual(shortRate);
  });
});

describe("loan day/tick rate conversion", () => {
  it("round-trips a day rate through the tick rate and back", () => {
    const dayRate = 0.05;
    const tickRate = loanDayRateToTickRate(dayRate);
    expect(loanTickRateToDayRate(tickRate)).toBeCloseTo(dayRate, 10);
  });
});

describe("takeLoan / repayLoan", () => {
  it("caps the principal at loanCap even if a larger amount is requested", () => {
    const state = { ...initialState(), cash: 1000 };
    const cap = loanCap(state);
    const next = takeLoan(state, cap * 10, LOAN_TERM_MONTHS_STEPS[0]);
    expect(next.loan).not.toBeNull();
    expect(next.loan!.principal).toBe(cap);
    expect(next.cash).toBeCloseTo(state.cash + cap, 6);
  });

  it("refuses to stack a second loan on top of an active one", () => {
    const state = takeLoan({ ...initialState(), cash: 1000 }, 100, LOAN_TERM_MONTHS_STEPS[0]);
    const again = takeLoan(state, 50, LOAN_TERM_MONTHS_STEPS[0]);
    expect(again).toBe(state);
  });

  it("fully repaying clears the loan and records it in stats", () => {
    const withLoan = takeLoan({ ...initialState(), cash: 1000 }, 100, LOAN_TERM_MONTHS_STEPS[0]);
    const principal = withLoan.loan!.principal;
    const repaid = repayLoan(withLoan, principal);
    expect(repaid.loan).toBeNull();
    expect(repaid.stats.loansRepaid).toBe(withLoan.stats.loansRepaid + 1);
  });

  it("a partial repayment reduces the balance without clearing the loan", () => {
    const withLoan = takeLoan({ ...initialState(), cash: 1000 }, 100, LOAN_TERM_MONTHS_STEPS[0]);
    const principal = withLoan.loan!.principal;
    const partial = repayLoan(withLoan, principal / 2);
    expect(partial.loan).not.toBeNull();
    expect(partial.loan!.remainingBalance).toBeCloseTo(principal / 2, 6);
  });
});

describe("estimateTaxIncomePerTick", () => {
  it("is zero when the tax rate is zero", () => {
    expect(estimateTaxIncomePerTick(initialState())).toBe(0);
  });

  it("is positive once a tax rate is set and villagers are happy", () => {
    const state = { ...initialState(), taxRate: 0.2 };
    expect(estimateTaxIncomePerTick(state)).toBeGreaterThan(0);
  });
});

describe("effectiveTariffRate", () => {
  it("matches the town's base tariff with no discounts applied", () => {
    const state = initialState();
    const town = TOWNS[0];
    expect(effectiveTariffRate(state, town)).toBeCloseTo(town.tariffRate, 10);
  });

  it("never goes negative even with a huge discount", () => {
    const state = { ...initialState(), upgrades: { ...initialState().upgrades, caravanserai: 999 } };
    const town = TOWNS[0];
    expect(effectiveTariffRate(state, town)).toBeGreaterThanOrEqual(0);
  });
});

describe("tick — loan interest accrual", () => {
  const originalRandom = Math.random;
  beforeEach(() => {
    // Suppress every random-chance branch (events, etc.) so this test only
    // exercises tick()'s deterministic math.
    Math.random = () => 0.999999;
  });
  afterEach(() => {
    Math.random = originalRandom;
  });

  it("compounds the loan balance by its per-tick rate on every tick", () => {
    const withLoan = takeLoan({ ...initialState(), cash: 1000 }, 100, LOAN_TERM_MONTHS_STEPS[0]);
    const { principal, interestRatePerTick } = withLoan.loan!;
    const next = tick(withLoan);
    expect(next.loan!.remainingBalance).toBeCloseTo(principal * (1 + interestRatePerTick), 6);
  });

  it("advances the in-game day after a full day's worth of ticks", () => {
    let state = initialState();
    for (let i = 0; i < TICKS_PER_GAME_DAY; i++) {
      state = tick(state);
    }
    expect(gameDayFromTick(state.tick)).toBe(2);
  });

  it("samples net worth into netWorthHistory every tick, capped at HISTORY_LEN", () => {
    let state = initialState();
    expect(state.netWorthHistory).toEqual([state.cash]);
    for (let i = 0; i < 5; i++) {
      state = tick(state);
    }
    expect(state.netWorthHistory.length).toBe(6); // seed value + 5 ticks
    expect(state.netWorthHistory[state.netWorthHistory.length - 1]).toBeCloseTo(computeNetWorth(state), 6);
  });
});

describe("hot streak trading bonus", () => {
  // A very low avgCost relative to the market price guarantees every sell in
  // these tests realizes a profit, regardless of the bid/ask spread.
  function stateWithCheapBread(): ReturnType<typeof initialState> {
    const state = initialState();
    return {
      ...state,
      cash: 100000,
      goods: {
        ...state.goods,
        bread: { ...state.goods.bread, holding: 1000, avgCost: 0.01 },
      },
    };
  }

  it("does not award a bonus on the first win of a streak", () => {
    const state = stateWithCheapBread();
    const next = trade(state, "bread", "sell", 1);
    expect(next.tradeStreak).toBe(1);
    const price = state.goods.bread.price * (1 - marketSpread(state) / 2);
    expect(next.cash).toBeCloseTo(state.cash + price, 6);
  });

  it("stacks a growing bonus on each consecutive profitable sell", () => {
    let state = stateWithCheapBread();
    state = trade(state, "bread", "sell", 1); // streak 1, no bonus yet
    const beforeSecond = state;
    state = trade(state, "bread", "sell", 1); // streak 2
    expect(state.tradeStreak).toBe(2);

    const price = beforeSecond.goods.bread.price * (1 - marketSpread(beforeSecond) / 2);
    const pnl = (price - beforeSecond.goods.bread.avgCost) * 1;
    const expectedBonus = pnl * HOT_STREAK_BONUS_PER_TRADE; // (streak - 1) = 1
    expect(state.cash).toBeCloseTo(beforeSecond.cash + price + expectedBonus, 6);
    expect(state.stats.bestTradeStreak).toBe(2);
  });

  it("caps the bonus percentage at HOT_STREAK_MAX_BONUS however long the streak runs", () => {
    let state = stateWithCheapBread();
    const tradesToExceedCap = Math.ceil(HOT_STREAK_MAX_BONUS / HOT_STREAK_BONUS_PER_TRADE) + 5;
    for (let i = 0; i < tradesToExceedCap; i++) {
      state = trade(state, "bread", "sell", 1);
    }
    const beforeLast = state;
    state = trade(state, "bread", "sell", 1);
    const price = beforeLast.goods.bread.price * (1 - marketSpread(beforeLast) / 2);
    const pnl = (price - beforeLast.goods.bread.avgCost) * 1;
    const expectedBonus = pnl * HOT_STREAK_MAX_BONUS;
    expect(state.cash).toBeCloseTo(beforeLast.cash + price + expectedBonus, 6);
  });

  it("resets the streak to 0 on a loss, without lowering the recorded best streak", () => {
    let state = stateWithCheapBread();
    state = trade(state, "bread", "sell", 1);
    state = trade(state, "bread", "sell", 1);
    state = trade(state, "bread", "sell", 1);
    expect(state.tradeStreak).toBe(3);
    expect(state.stats.bestTradeStreak).toBe(3);

    // Force a losing sell by setting the holding's avg cost above the market price.
    const losingState = {
      ...state,
      goods: { ...state.goods, bread: { ...state.goods.bread, avgCost: 1e9 } },
    };
    const afterLoss = trade(losingState, "bread", "sell", 1);
    expect(afterLoss.tradeStreak).toBe(0);
    expect(afterLoss.stats.bestTradeStreak).toBe(3);
  });
});

describe("sendCaravan insurance", () => {
  const townId = TOWNS[0].id;

  it("export: charges no cash and marks the caravan uninsured when insurance isn't requested", () => {
    const state = {
      ...initialState(),
      cash: 1000,
      goods: { ...initialState().goods, bread: { ...initialState().goods.bread, holding: 50 } },
    };
    const next = sendCaravan(state, townId, "bread", "export", 10, false);
    const caravan = next.caravans[next.caravans.length - 1];
    expect(caravan.insured).toBe(false);
    expect(next.cash).toBe(state.cash);
    expect(next.goods.bread.holding).toBe(40);
  });

  it("export: deducts an upfront premium and marks the caravan insured when affordable", () => {
    const state = {
      ...initialState(),
      cash: 1000,
      goods: { ...initialState().goods, bread: { ...initialState().goods.bread, holding: 50 } },
    };
    const price = state.foreignTowns[townId].prices.bread;
    const gross = 10 * price;
    const next = sendCaravan(state, townId, "bread", "export", 10, true);
    const caravan = next.caravans[next.caravans.length - 1];
    expect(caravan.insured).toBe(true);
    expect(next.cash).toBeCloseTo(state.cash - gross * CARAVAN_INSURANCE_COST_PCT, 6);
  });

  it("export: silently skips insurance if the premium isn't affordable", () => {
    const state = {
      ...initialState(),
      cash: 0,
      goods: { ...initialState().goods, bread: { ...initialState().goods.bread, holding: 50 } },
    };
    const next = sendCaravan(state, townId, "bread", "export", 10, true);
    const caravan = next.caravans[next.caravans.length - 1];
    expect(caravan.insured).toBe(false);
    expect(next.cash).toBe(0);
  });

  it("import: deducts cost plus an upfront premium and marks the caravan insured when affordable", () => {
    const state = { ...initialState(), cash: 100000 };
    const town = state.foreignTowns[townId];
    const price = town.prices.bread;
    const tariffRate = effectiveTariffRate(state, TOWNS[0]);
    const cost = 10 * price * (1 + tariffRate);
    const next = sendCaravan(state, townId, "bread", "import", 10, true);
    const caravan = next.caravans[next.caravans.length - 1];
    expect(caravan.insured).toBe(true);
    expect(next.cash).toBeCloseTo(state.cash - cost - cost * CARAVAN_INSURANCE_COST_PCT, 6);
  });

  it("import: skips insurance (but still buys the goods) if only the premium is unaffordable", () => {
    const state = { ...initialState(), cash: 100000 };
    const town = state.foreignTowns[townId];
    const price = town.prices.bread;
    const tariffRate = effectiveTariffRate(state, TOWNS[0]);
    const cost = 10 * price * (1 + tariffRate);
    // Leave exactly enough for the goods themselves, nothing left for the premium.
    const tightState = { ...state, cash: cost };
    const next = sendCaravan(tightState, townId, "bread", "import", 10, true);
    const caravan = next.caravans[next.caravans.length - 1];
    expect(caravan.insured).toBe(false);
    expect(next.cash).toBeCloseTo(0, 6);
  });
});

describe("caravan bandit raids", () => {
  const originalRandom = Math.random;
  afterEach(() => {
    Math.random = originalRandom;
  });

  function stateWithArrivingCaravan(insured: boolean, guardTowerLevel = 0) {
    const state = { ...initialState(), cash: 1000, paused: false };
    const caravan = {
      id: state.nextId,
      townId: TOWNS[0].id,
      goodId: "bread" as const,
      direction: "export" as const,
      qty: 10,
      amount: 100,
      departedTick: state.tick,
      arrivesAtTick: state.tick + 1,
      insured,
    };
    return {
      ...state,
      nextId: state.nextId + 1,
      caravans: [caravan],
      upgrades: { ...state.upgrades, guardTower: guardTowerLevel },
    };
  }

  // tick() also credits passive tax/production income independent of any
  // caravan, so isolate the caravan's own contribution by diffing against
  // an otherwise-identical tick with no caravan in flight (same Math.random
  // mock makes every other random effect land identically in both calls).
  function caravanCashContribution(insured: boolean, guardTowerLevel = 0) {
    const withCaravan = stateWithArrivingCaravan(insured, guardTowerLevel);
    const withoutCaravan = { ...withCaravan, caravans: [] };
    const nextWith = tick(withCaravan);
    const nextWithout = tick(withoutCaravan);
    return nextWith.cash - nextWithout.cash;
  }

  it("delivers the full amount when the raid roll misses", () => {
    Math.random = () => 0.999999; // clears every chance check in tick(), including the raid roll
    expect(caravanCashContribution(false)).toBeCloseTo(100, 6);
    const next = tick(stateWithArrivingCaravan(false));
    expect(next.caravans.length).toBe(0);
  });

  it("reduces the delivered amount when an uninsured caravan is raided", () => {
    Math.random = () => 0.01; // clears CARAVAN_RAID_CHANCE and sets the loss pct
    const lossPct = CARAVAN_RAID_LOSS_MIN + 0.01 * (CARAVAN_RAID_LOSS_MAX - CARAVAN_RAID_LOSS_MIN);
    expect(caravanCashContribution(false)).toBeCloseTo(100 * (1 - lossPct), 6);
    expect(caravanCashContribution(false)).toBeLessThan(100);
  });

  it("never raids an insured caravan even when the raid roll would otherwise hit", () => {
    Math.random = () => 0.01;
    expect(caravanCashContribution(true)).toBeCloseTo(100, 6);
  });

  it("a maxed guard tower lowers the effective raid chance below the base rate", () => {
    const guardTowerLevel = UPGRADES_BY_ID.guardTower.maxLevel;
    const reducedChance = CARAVAN_RAID_CHANCE - guardTowerLevel * UPGRADES_BY_ID.guardTower.effectPerLevel;
    // Pick a roll that clears the (lower) guard-tower chance but would have
    // triggered a raid at the base rate, so the two only differ because of
    // the upgrade.
    const roll = (reducedChance + CARAVAN_RAID_CHANCE) / 2;
    Math.random = () => roll;
    expect(caravanCashContribution(false, 0)).toBeLessThan(100); // raided without the upgrade
    expect(caravanCashContribution(false, guardTowerLevel)).toBeCloseTo(100, 6); // safe with it maxed
  });
});

describe("lost treasure", () => {
  const originalRandom = Math.random;
  afterEach(() => {
    Math.random = originalRandom;
  });

  // Happiness sits strictly between ANGRY_THRESHOLD and CONTENT_THRESHOLD so
  // neither of those happiness-driven cash events (which fire on their own,
  // much larger, chance) can stack with the treasure roll and throw off the
  // exact-cash assertions below. productionQuotas is cleared for the same
  // reason: initialState() generates it with Math.random already mocked to a
  // fixed value, and a big enough PRODUCTION_NOISE swing at that fixed value
  // can push a good's output over its quota target within this one tick,
  // awarding its own cash bonus alongside (or instead of) the treasure roll.
  it("does not add anything when the roll misses", () => {
    Math.random = () => 0.999999;
    const state = { ...initialState(), cash: 1000, happiness: 50, paused: false, productionQuotas: [] };
    const next = tick(state);
    expect(next.cash).toBeCloseTo(1000, 6);
  });

  it("adds a cash windfall sized off current cash when the rare roll hits", () => {
    Math.random = () => 0; // clears every chance check in tick(), including LOST_TREASURE_CHANCE
    const state = { ...initialState(), cash: 1000, happiness: 50, paused: false, productionQuotas: [] };
    const next = tick(state);
    expect(next.cash).toBeCloseTo(1000 + 1000 * 0.05, 6);
    // Later systems (bounties) can post their own event in the same tick and take
    // lastEvent, so look for the treasure in the whole log.
    expect(next.eventLog.some((e) => /hazine|treasure/i.test(e.message))).toBe(true);
  });

  it("floors the windfall so it's still meaningful with little cash", () => {
    Math.random = () => 0;
    const state = { ...initialState(), cash: 10, happiness: 50, paused: false, productionQuotas: [] };
    const next = tick(state);
    expect(next.cash).toBeCloseTo(10 + 20, 6);
  });
});

describe("telegraphed crises", () => {
  const originalRandom = Math.random;
  afterEach(() => {
    Math.random = originalRandom;
  });

  const scheduled = (templateId: string) => ({
    id: 1,
    templateId,
    announcedAtTick: 0,
    strikesAtTick: 1,
  });

  it("schedules nothing when the rare roll misses", () => {
    Math.random = () => 0.999999;
    const next = tick({ ...initialState(), happiness: 50, paused: false });
    expect(next.pendingCrisis).toBeNull();
  });

  it("announces a crisis for later rather than striking on the spot", () => {
    Math.random = () => 0.001;
    const next = tick({ ...initialState(), tick: 200, happiness: 50, paused: false });
    expect(next.pendingCrisis).not.toBeNull();
    expect(next.pendingCrisis!.strikesAtTick).toBeGreaterThan(next.tick);
    // The warning is the whole feature: the damage must not land with it.
    // Both checks are built from the same strings the game renders, rather
    // than from a phrase copied out of them — the last rewording of the
    // warning broke this test while the behaviour was perfectly fine.
    const struckHere = (state: { eventLog: { message: string }[] }) =>
      state.eventLog.some((e) =>
        CRISIS_TEMPLATES.some(
          (c) =>
            e.message ===
            t("tr", "msg.crisisStruck", {
              icon: c.icon,
              title: t("tr", c.titleKey),
              pct: Number(e.message.match(/%(\d+)/)?.[1] ?? -1),
            })
        )
      );
    const warnedHere = next.eventLog.some((e) =>
      CRISIS_TEMPLATES.some((c) => e.message.includes(t("tr", c.warningTitleKey)))
    );
    expect(warnedHere).toBe(true);
    expect(struckHere(next)).toBe(false);
  });

  it("strikes once the scheduled tick arrives, then clears itself", () => {
    Math.random = () => 0.999999;
    const base = { ...initialState(), happiness: 50, paused: false };
    const next = tick({ ...base, pendingCrisis: scheduled("earthquake") });
    const quake = CRISIS_TEMPLATES_BY_ID.earthquake;
    expect(
      next.eventLog.some((e) => e.message.includes(t("tr", quake.titleKey)) && /%\d+/.test(e.message))
    ).toBe(true);
    expect(next.pendingCrisis).toBeNull();
    expect(next.goods.bread.supply).toBeLessThan(base.goods.bread.supply);
  });

  it("a maxed Earthquake Fund softens a strike it covers", () => {
    Math.random = () => 0.001;
    const base = {
      ...initialState(),
      happiness: 50,
      paused: false,
      pendingCrisis: scheduled("earthquake"),
    };
    const withoutFund = tick(base);
    const withFund = tick({
      ...base,
      upgrades: { ...base.upgrades, earthquakeFund: UPGRADES_BY_ID.earthquakeFund.maxLevel },
    });
    expect(withFund.goods.bread.supply).toBeGreaterThan(withoutFund.goods.bread.supply);
  });

  it("leaves a crisis the fund does not cover at full strength", () => {
    Math.random = () => 0.001;
    const base = {
      ...initialState(),
      happiness: 50,
      paused: false,
      pendingCrisis: scheduled("unrest"),
    };
    const withoutFund = tick(base);
    const withFund = tick({
      ...base,
      upgrades: { ...base.upgrades, earthquakeFund: UPGRADES_BY_ID.earthquakeFund.maxLevel },
    });
    expect(withFund.goods.bread.supply).toBeCloseTo(withoutFund.goods.bread.supply, 6);
  });

  it("knocks happiness down on the tick a crisis lands", () => {
    Math.random = () => 0.999999;
    const base = { ...initialState(), happiness: 90, paused: false, taxRate: 0 };
    const calm = tick(base);
    const struck = tick({ ...base, pendingCrisis: scheduled("unrest") });
    expect(struck.happiness).toBeLessThan(calm.happiness);
  });
});

describe("personal net-worth record", () => {
  it("does not celebrate on a fresh save with nothing to beat yet (priorBestNetWorth = 0)", () => {
    const state = { ...initialState(), paused: false };
    expect(state.priorBestNetWorth).toBe(0);
    const next = tick(state);
    expect(next.recordBrokenThisRun).toBe(false);
  });

  it("fires a new-record event once net worth crosses priorBestNetWorth, and stays quiet after", () => {
    // productionQuotas cleared for the same reason "lost treasure" clears it
    // above: an unrelated quota bonus landing in this same tick can win the
    // race for lastEvent over the record-break celebration this test checks.
    const state = {
      ...initialState(),
      cash: 1000,
      priorBestNetWorth: 500,
      paused: false,
      productionQuotas: [],
    };
    const next = tick(state);
    expect(next.recordBrokenThisRun).toBe(true);
    // Read the event log, not lastEvent: a random event rolled in the same
    // tick can take the lastEvent slot without the record being lost.
    const isRecord = (e: { message: string }) => /record|rekor/i.test(e.message);
    const recordEvents = next.eventLog.filter(isRecord).length;
    expect(recordEvents).toBeGreaterThan(0);
    expect(next.bestNetWorthEver).toBeGreaterThanOrEqual(computeNetWorth(next));

    // A second tick shouldn't re-fire the celebration even though net worth
    // is still comfortably above the old record.
    const afterSecondTick = tick({ ...next, lastEvent: { id: -1, message: "", tone: "neutral" } });
    expect(afterSecondTick.recordBrokenThisRun).toBe(true);
    expect(afterSecondTick.eventLog.filter(isRecord).length).toBe(recordEvents);
  });
});

describe("ghost rival town", () => {
  const originalRandom = Math.random;
  afterEach(() => {
    Math.random = originalRandom;
  });

  it("grows the rival's net worth each tick", () => {
    Math.random = () => 0.5; // zeroes out the symmetric jitter term
    const state = { ...initialState(), happiness: 50, paused: false };
    const next = tick(state);
    expect(next.rivalNetWorth).toBeCloseTo(state.rivalNetWorth * (1 + RIVAL_TOWN_GROWTH_RATE), 6);
  });

  // Past the opening grace period, where the rival's lead is announced at
  // all. Every test below that expects the "you were overtaken" message has
  // to start here; on day one the game deliberately says nothing.
  const pastGrace = (RIVAL_TOWN_GRACE_DAYS + 1) * TICKS_PER_GAME_DAY;

  it("says nothing about the rival's lead during the opening days", () => {
    Math.random = () => 0.5;
    const state = {
      ...initialState(),
      cash: 1000,
      happiness: 50,
      paused: false,
      rivalNetWorth: 999,
      rivalCurrentlyAhead: false,
      // See "personal net-worth record" above: an unrelated quota bonus
      // landing in this same tick can win the race for lastEvent.
      productionQuotas: [],
    };
    const next = tick(state);

    // The flag still tracks the truth — only the announcement waits, so the
    // player is never later told about a change from before they started.
    expect(next.rivalCurrentlyAhead).toBe(true);
    expect(next.lastEvent?.message ?? "").not.toMatch(/rakip|rival/i);
  });

  it("still cheers the player for overtaking during the opening days", () => {
    // The grace period holds back the discouraging half only.
    Math.random = () => 0.5;
    const state = {
      ...initialState(),
      cash: 100000,
      happiness: 50,
      paused: false,
      rivalNetWorth: 500,
      rivalCurrentlyAhead: true,
      productionQuotas: [],
    };
    const next = tick(state);

    expect(next.rivalCurrentlyAhead).toBe(false);
    expect(next.lastEvent?.message).toMatch(/rakip|rival/i);
  });

  it("fires an event when the rival overtakes the player, then stays quiet while still ahead", () => {
    Math.random = () => 0.5;
    // Rival starts just below the player's net worth, so growth pushes it ahead this tick.
    const state = {
      ...initialState(),
      tick: pastGrace,
      cash: 1000,
      happiness: 50,
      paused: false,
      rivalNetWorth: 999,
      rivalCurrentlyAhead: false,
      productionQuotas: [],
    };
    const next = tick(state);
    expect(next.rivalCurrentlyAhead).toBe(true);
    expect(next.lastEvent?.message).toMatch(/rakip|rival/i);

    const afterSecondTick = tick({ ...next, lastEvent: { id: -1, message: "", tone: "neutral" } });
    expect(afterSecondTick.rivalCurrentlyAhead).toBe(true);
    expect(afterSecondTick.lastEvent?.message).not.toMatch(/rakip|rival/i);
  });

  it("fires the opposite event when the player retakes the lead", () => {
    Math.random = () => 0.5;
    const state = {
      ...initialState(),
      tick: pastGrace,
      cash: 100000,
      happiness: 50,
      paused: false,
      rivalNetWorth: 500,
      rivalCurrentlyAhead: true,
      productionQuotas: [],
    };
    const next = tick(state);
    expect(next.rivalCurrentlyAhead).toBe(false);
    expect(next.lastEvent?.message).toMatch(/rakip|rival/i);
  });
});

describe("addAutoTradeRule", () => {
  it("captures the trigger price relative to the good's price at creation time", () => {
    const state = initialState();
    const price = state.goods.bread.price;
    const pct = AUTO_TRADE_TRIGGER_PCT_STEPS[0];
    const next = addAutoTradeRule(state, "bread", "buy", pct, 5);
    expect(next.autoTradeRules).toHaveLength(1);
    const rule = next.autoTradeRules[0];
    expect(rule.trigger).toBe("priceBelow");
    expect(rule.triggerPrice).toBeCloseTo(price * (1 - pct), 6);
    expect(rule.enabled).toBe(true);
  });

  it("rejects adding beyond the max active rules", () => {
    let state = initialState();
    for (let i = 0; i < AUTO_TRADE_MAX_RULES; i++) {
      state = addAutoTradeRule(state, "bread", "sell", AUTO_TRADE_TRIGGER_PCT_STEPS[0], 1);
    }
    expect(state.autoTradeRules).toHaveLength(AUTO_TRADE_MAX_RULES);
    const next = addAutoTradeRule(state, "bread", "sell", AUTO_TRADE_TRIGGER_PCT_STEPS[0], 1);
    expect(next).toBe(state);
  });

  it("rejects an unrecognized trigger percentage", () => {
    const state = initialState();
    const next = addAutoTradeRule(state, "bread", "buy", 0.99, 1);
    expect(next).toBe(state);
  });
});

describe("removeAutoTradeRule / toggleAutoTradeRule", () => {
  it("removes a rule by id", () => {
    const withRule = addAutoTradeRule(initialState(), "bread", "buy", AUTO_TRADE_TRIGGER_PCT_STEPS[0], 5);
    const ruleId = withRule.autoTradeRules[0].id;
    const next = removeAutoTradeRule(withRule, ruleId);
    expect(next.autoTradeRules).toHaveLength(0);
  });

  it("toggles a rule's enabled flag without affecting others", () => {
    const withRule = addAutoTradeRule(initialState(), "bread", "buy", AUTO_TRADE_TRIGGER_PCT_STEPS[0], 5);
    const ruleId = withRule.autoTradeRules[0].id;
    const toggledOff = toggleAutoTradeRule(withRule, ruleId);
    expect(toggledOff.autoTradeRules[0].enabled).toBe(false);
    const toggledOn = toggleAutoTradeRule(toggledOff, ruleId);
    expect(toggledOn.autoTradeRules[0].enabled).toBe(true);
  });
});

describe("applyAutoTradeRules", () => {
  it("does nothing when the price hasn't crossed the threshold", () => {
    const state = addAutoTradeRule(initialState(), "bread", "buy", AUTO_TRADE_TRIGGER_PCT_STEPS[0], 5);
    const next = applyAutoTradeRules(state);
    expect(next.goods.bread.holding).toBe(0);
  });

  it("fires a buy once the price is at or below the trigger", () => {
    const withRule = addAutoTradeRule({ ...initialState(), cash: 100000 }, "bread", "buy", 0.1, 5);
    const droppedPrice = withRule.autoTradeRules[0].triggerPrice;
    const state = {
      ...withRule,
      goods: { ...withRule.goods, bread: { ...withRule.goods.bread, price: droppedPrice } },
    };
    const next = applyAutoTradeRules(state);
    expect(next.goods.bread.holding).toBe(5);
    expect(next.cash).toBeLessThan(state.cash);
  });

  it("fires a sell once the price is at or above the trigger", () => {
    const bought = trade({ ...initialState(), cash: 100000 }, "bread", "buy", 10);
    const withRule = addAutoTradeRule(bought, "bread", "sell", 0.1, 5);
    const risenPrice = withRule.autoTradeRules[0].triggerPrice;
    const state = {
      ...withRule,
      goods: { ...withRule.goods, bread: { ...withRule.goods.bread, price: risenPrice } },
    };
    const next = applyAutoTradeRules(state);
    expect(next.goods.bread.holding).toBe(5);
  });

  it("skips a disabled rule", () => {
    const withRule = addAutoTradeRule({ ...initialState(), cash: 100000 }, "bread", "buy", 0.1, 5);
    const ruleId = withRule.autoTradeRules[0].id;
    const disabled = toggleAutoTradeRule(withRule, ruleId);
    const droppedPrice = disabled.autoTradeRules[0].triggerPrice;
    const state = {
      ...disabled,
      goods: { ...disabled.goods, bread: { ...disabled.goods.bread, price: droppedPrice } },
    };
    const next = applyAutoTradeRules(state);
    expect(next.goods.bread.holding).toBe(0);
  });
});

describe("dailyCheckIn / weekly challenge assignment", () => {
  it("gives a first launch nothing at all — no cash, no wheel, no banner", () => {
    // A player opening this for the first time should be a trader with a
    // purse and no patron. The daily reward is for coming back, and on day
    // one there is nothing to come back to.
    const fresh = initialState();
    const first = dailyCheckIn(fresh, "2026-01-05");

    expect(first.cash).toBe(fresh.cash);
    expect(first.dailyBonusPending).toBeNull();
    expect(first.lastEvent).toBe(fresh.lastEvent);
  });

  it("still starts the streak and the quest board on a first launch", () => {
    // Silent, but not inert: without this, day two would read as day one
    // again and the wheel would never arrive.
    const first = dailyCheckIn(initialState(), "2026-01-05");

    expect(first.streak).toEqual({ count: 1, lastOpenedDate: "2026-01-05" });
    expect(first.dailyQuests.length).toBeGreaterThan(0);
    expect(first.weeklyChallenge).not.toBeNull();
  });

  it("opens the wheel from the second day on", () => {
    const returning = dailyCheckIn(
      { ...initialState(), streak: { count: 1, lastOpenedDate: "2026-01-05" } },
      "2026-01-06"
    );

    expect(returning.dailyBonusPending).toBeGreaterThan(0);
    expect(returning.streak.count).toBe(2);
  });

  it("assigns a weekly challenge on the very first check-in", () => {
    const state = initialState();
    expect(state.weeklyChallenge).toBeNull();
    const next = dailyCheckIn(state, "2026-01-05");
    expect(next.weeklyChallenge).not.toBeNull();
    expect(next.weeklyChallenge!.claimed).toBe(false);
  });

  it("keeps the same weekly challenge across check-ins within the same ISO week", () => {
    const first = dailyCheckIn(initialState(), "2026-01-05");
    const second = dailyCheckIn(
      { ...first, streak: { count: 1, lastOpenedDate: "2026-01-04" } },
      "2026-01-06"
    );
    expect(second.weeklyChallenge!.weekKey).toBe(first.weeklyChallenge!.weekKey);
    expect(second.weeklyChallenge!.templateId).toBe(first.weeklyChallenge!.templateId);
  });

  it("assigns a fresh weekly challenge once the ISO week rolls over", () => {
    const first = dailyCheckIn(initialState(), "2026-01-05");
    const nextWeek = dailyCheckIn(
      { ...first, streak: { count: 1, lastOpenedDate: "2026-01-05" } },
      "2026-01-12"
    );
    expect(nextWeek.weeklyChallenge!.weekKey).not.toBe(first.weeklyChallenge!.weekKey);
    expect(nextWeek.weeklyChallenge!.claimed).toBe(false);
  });
});

describe("applyWeeklyChallengeClaim", () => {
  it("does nothing before the target is reached", () => {
    const state = dailyCheckIn(initialState(), "2026-01-05");
    const next = applyWeeklyChallengeClaim(state);
    expect(next.weeklyChallenge!.claimed).toBe(false);
    expect(next.cash).toBe(state.cash);
  });

  it("pays out the reward once the underlying stat crosses the target", () => {
    const checkedIn = dailyCheckIn(initialState(), "2026-01-05");
    const template = WEEKLY_CHALLENGE_TEMPLATES_BY_ID[checkedIn.weeklyChallenge!.templateId];
    const state = {
      ...checkedIn,
      stats: statsWithMetricAtValue(
        checkedIn.stats,
        template.id,
        checkedIn.weeklyChallenge!.startValue + template.target
      ),
    };
    const next = applyWeeklyChallengeClaim(state);
    expect(next.weeklyChallenge!.claimed).toBe(true);
    expect(next.cash).toBeCloseTo(state.cash + template.reward, 6);
  });

  it("is a no-op once already claimed", () => {
    const checkedIn = dailyCheckIn(initialState(), "2026-01-05");
    const template = WEEKLY_CHALLENGE_TEMPLATES_BY_ID[checkedIn.weeklyChallenge!.templateId];
    const withProgress = {
      ...checkedIn,
      stats: statsWithMetricAtValue(
        checkedIn.stats,
        template.id,
        checkedIn.weeklyChallenge!.startValue + template.target
      ),
    };
    const claimed = applyWeeklyChallengeClaim(withProgress);
    const next = applyWeeklyChallengeClaim(claimed);
    expect(next).toBe(claimed);
  });
});

describe("dailyCheckIn / festival assignment", () => {
  it("assigns a festival goal on a check-in inside the window", () => {
    const next = dailyCheckIn(initialState(), "2026-03-02");
    expect(next.festivalProgress).not.toBeNull();
    expect(next.festivalProgress!.claimed).toBe(false);
    expect(next.festivalProgress!.monthKey).toBe("2026-03");
  });

  it("assigns nothing outside the window", () => {
    const next = dailyCheckIn(initialState(), "2026-03-10");
    expect(next.festivalProgress).toBeNull();
  });

  it("keeps the same festival goal across check-ins within the window", () => {
    const first = dailyCheckIn(initialState(), "2026-03-01");
    const second = dailyCheckIn(
      { ...first, streak: { count: 1, lastOpenedDate: "2026-03-01" } },
      "2026-03-02"
    );
    expect(second.festivalProgress!.startValue).toBe(first.festivalProgress!.startValue);
  });

  it("clears the festival goal once the window closes", () => {
    const first = dailyCheckIn(initialState(), "2026-03-02");
    const after = dailyCheckIn(
      { ...first, streak: { count: 1, lastOpenedDate: "2026-03-02" } },
      "2026-03-10"
    );
    expect(after.festivalProgress).toBeNull();
  });

  it("assigns a fresh festival goal once next month's window opens", () => {
    const first = dailyCheckIn(initialState(), "2026-03-01");
    const nextMonth = dailyCheckIn(
      { ...first, streak: { count: 1, lastOpenedDate: "2026-03-01" } },
      "2026-04-01"
    );
    expect(nextMonth.festivalProgress).not.toBeNull();
    expect(nextMonth.festivalProgress!.monthKey).toBe("2026-04");
    expect(nextMonth.festivalProgress!.claimed).toBe(false);
  });
});

describe("applyFestivalClaim", () => {
  it("does nothing before the target is reached", () => {
    const state = dailyCheckIn(initialState(), "2026-03-02");
    const next = applyFestivalClaim(state);
    expect(next.festivalProgress!.claimed).toBe(false);
    expect(next.festivalEmblemEarned).toBe(false);
    expect(next.cash).toBe(state.cash);
  });

  it("pays out the reward and unlocks the emblem once trades cross the target", () => {
    const checkedIn = dailyCheckIn(initialState(), "2026-03-02");
    const target = checkedIn.festivalProgress!.target;
    const state = {
      ...checkedIn,
      stats: { ...checkedIn.stats, totalTrades: checkedIn.festivalProgress!.startValue + target },
    };
    const next = applyFestivalClaim(state);
    expect(next.festivalProgress!.claimed).toBe(true);
    expect(next.festivalEmblemEarned).toBe(true);
    expect(next.cash).toBeCloseTo(state.cash + checkedIn.festivalProgress!.reward, 6);
  });

  it("is a no-op once already claimed", () => {
    const checkedIn = dailyCheckIn(initialState(), "2026-03-02");
    const target = checkedIn.festivalProgress!.target;
    const withProgress = {
      ...checkedIn,
      stats: { ...checkedIn.stats, totalTrades: checkedIn.festivalProgress!.startValue + target },
    };
    const claimed = applyFestivalClaim(withProgress);
    const next = applyFestivalClaim(claimed);
    expect(next).toBe(claimed);
  });

  it("does nothing while no festival is active", () => {
    const state = dailyCheckIn(initialState(), "2026-03-10");
    expect(state.festivalProgress).toBeNull();
    const next = applyFestivalClaim(state);
    expect(next).toBe(state);
  });
});

describe("initialState with NG+ modifiers", () => {
  it("applies active modifiers' harsher config to the starting state", () => {
    const plain = initialState("normal");
    const harsh = initialState("normal", "tr", ["leanStart"]);
    expect(harsh.cash).toBeLessThan(plain.cash);
    expect(harsh.activeNgPlusModifiers).toEqual(["leanStart"]);
  });

  it("defaults to no modifiers", () => {
    expect(initialState().activeNgPlusModifiers).toEqual([]);
  });
});

describe("prestige with NG+ modifiers", () => {
  it("pays out only the base point with no modifiers active", () => {
    const state = { ...initialState(), cash: PRESTIGE_UNLOCK_NET_WORTH + 1 };
    const next = prestige(state);
    expect(next.prestigePoints).toBe(PRESTIGE_POINTS_PER_PRESTIGE);
    expect(next.activeNgPlusModifiers).toEqual([]);
  });

  it("adds each active modifier's flat bonus to the payout", () => {
    const state = {
      ...initialState("normal", "tr", ["harsherInflation", "tightMargin"]),
      cash: PRESTIGE_UNLOCK_NET_WORTH + 1,
    };
    const next = prestige(state);
    // harsherInflation +1, tightMargin +2, plus the base point
    expect(next.prestigePoints).toBe(PRESTIGE_POINTS_PER_PRESTIGE + 3);
  });

  it("does nothing below the prestige unlock threshold", () => {
    const state = initialState();
    const next = prestige(state);
    expect(next).toBe(state);
  });
});

describe("prestige with legendaryPoints (second prestige tier)", () => {
  it("does not pay out legendaryPoints on the prestige that first unlocks legendary", () => {
    const state = {
      ...initialState(),
      cash: PRESTIGE_UNLOCK_NET_WORTH + 1,
      prestigeLevel: LEGENDARY_UNLOCK_PRESTIGE_LEVEL - 1,
      legendaryUnlocked: false,
    };
    const next = prestige(state);
    expect(next.prestigeLevel).toBe(LEGENDARY_UNLOCK_PRESTIGE_LEVEL);
    expect(next.legendaryPoints).toBe(0);
  });

  it("pays out legendaryPoints on every prestige after legendary is already unlocked", () => {
    const state = {
      ...initialState(),
      cash: PRESTIGE_UNLOCK_NET_WORTH + 1,
      prestigeLevel: LEGENDARY_UNLOCK_PRESTIGE_LEVEL,
      legendaryUnlocked: true,
      legendaryPoints: 1,
    };
    const next = prestige(state);
    expect(next.legendaryPoints).toBe(1 + LEGENDARY_POINTS_PER_PRESTIGE);
  });
});

describe("applyMythicUnlock", () => {
  it("does nothing below the legendaryPoints threshold", () => {
    const state = { ...initialState(), legendaryPoints: MYTHIC_UNLOCK_LEGENDARY_POINTS - 1 };
    const next = applyMythicUnlock(state);
    expect(next).toBe(state);
  });

  it("unlocks once legendaryPoints reaches the threshold", () => {
    const state = { ...initialState(), legendaryPoints: MYTHIC_UNLOCK_LEGENDARY_POINTS };
    const next = applyMythicUnlock(state);
    expect(next.mythicUnlocked).toBe(true);
  });

  it("is a no-op once already unlocked", () => {
    const state = {
      ...initialState(),
      legendaryPoints: MYTHIC_UNLOCK_LEGENDARY_POINTS,
      mythicUnlocked: true,
    };
    const next = applyMythicUnlock(state);
    expect(next).toBe(state);
  });
});

function statsWithMetricAtValue(base: EconomyStats, templateId: string, value: number): EconomyStats {
  switch (templateId) {
    case "weekly_trader":
      return { ...base, totalTrades: value };
    case "weekly_logistics":
      return { ...base, totalCaravansCompleted: value };
    case "weekly_profiteer":
      return { ...base, totalRealizedProfit: value };
    default:
      throw new Error(`unknown weekly challenge template: ${templateId}`);
  }
}

describe("chooseDoctrine", () => {
  const rich = () => ({ ...initialState(), cash: DOCTRINE_UNLOCK_NET_WORTH * 2 });

  it("refuses before the town is worth enough", () => {
    const poor = { ...initialState(), cash: 10 };
    expect(chooseDoctrine(poor, "merchants").doctrine).toBeNull();
  });

  it("commits the doctrine once the town qualifies", () => {
    expect(chooseDoctrine(rich(), "merchants").doctrine).toBe("merchants");
  });

  it("is one-way: a second choice is ignored", () => {
    const first = chooseDoctrine(rich(), "merchants");
    expect(chooseDoctrine(first, "bankers").doctrine).toBe("merchants");
  });

  it("ignores an id that is not a doctrine", () => {
    expect(chooseDoctrine(rich(), "bakers").doctrine).toBeNull();
  });

  it("hands the choice back at prestige", () => {
    const chosen = { ...chooseDoctrine(rich(), "artisans"), cash: PRESTIGE_UNLOCK_NET_WORTH * 2 };
    expect(prestige(chosen).doctrine).toBeNull();
  });
});

describe("doctrine effects on the economy", () => {
  it("makes a merchant town's tariffs cheaper than an artisan town's", () => {
    const base = initialState();
    const town = TOWNS[0];
    const merchant = effectiveTariffRate({ ...base, doctrine: "merchants" }, town);
    const artisan = effectiveTariffRate({ ...base, doctrine: "artisans" }, town);
    expect(merchant).toBeLessThan(effectiveTariffRate(base, town));
    expect(artisan).toBeGreaterThan(effectiveTariffRate(base, town));
  });

  it("makes a banker town's credit cheaper", () => {
    const base = initialState();
    expect(loanInterestRatePerDay({ ...base, doctrine: "bankers" }, 6)).toBeLessThan(
      loanInterestRatePerDay(base, 6)
    );
  });

  it("makes an artisan town out-produce a merchant one", () => {
    // Each tick() call rolls its own independent noise, so without this the
    // artisan and merchant runs get uncorrelated jitter on top of the real
    // doctrine effect — PRODUCTION_NOISE's ±55% range can swamp the smaller,
    // deterministic production bonus this test is actually about. 0.5 zeroes
    // out every symmetric (rand - 0.5) jitter term identically for both.
    const originalRandom = Math.random;
    Math.random = () => 0.5;
    const base = { ...initialState(), paused: false, happiness: 80 };
    const artisan = tick({ ...base, doctrine: "artisans" });
    const merchant = tick({ ...base, doctrine: "merchants" });
    Math.random = originalRandom;
    expect(artisan.goods.bread.supply).toBeGreaterThan(merchant.goods.bread.supply);
  });

  it("discounts research for an artisan town and leaves others at list price", () => {
    const base = initialState();
    const node = { cost: 100 };
    expect(researchCost({ ...base, doctrine: "artisans" }, node)).toBeLessThan(100);
    expect(researchCost({ ...base, doctrine: "bankers" }, node)).toBe(100);
    expect(researchCost(base, node)).toBe(100);
  });
});
