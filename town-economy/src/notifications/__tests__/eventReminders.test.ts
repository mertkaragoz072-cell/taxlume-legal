import { isoWeekKey } from "../../economy/weeklyChallenges";
import { EconomyState } from "../../economy/types";
import { initialState } from "../../economy/useEconomy";
import { localDateKey, upcomingEventReminders } from "../eventReminders";

// 2026-12-09 is a Wednesday.
const WED = new Date(2026, 11, 9, 12, 0, 0);

function base(): EconomyState {
  return { ...initialState(), festivalProgress: null, weeklyChallenge: null };
}

const ids = (state: EconomyState, now: Date) => upcomingEventReminders(state, now).map((r) => r.id);

describe("upcomingEventReminders", () => {
  it("always announces the next festival and the next weekly goal", () => {
    const list = upcomingEventReminders(base(), WED);
    expect(list.map((r) => r.id).sort()).toEqual(["festivalOpens", "weeklyNew"]);
    const weekly = list.find((r) => r.id === "weeklyNew");
    expect(weekly?.at).toEqual(new Date(2026, 11, 14, 10, 0, 0)); // Monday morning
    const festival = list.find((r) => r.id === "festivalOpens");
    expect(festival?.at).toEqual(new Date(2027, 0, 1, 10, 0, 0));
  });

  it("only ever schedules moments that are still ahead", () => {
    for (const r of upcomingEventReminders(base(), WED))
      expect(r.at.getTime()).toBeGreaterThan(WED.getTime());
  });

  it("nudges on Sunday evening when this week's goal is unfinished", () => {
    const state = base();
    state.weeklyChallenge = {
      weekKey: isoWeekKey(localDateKey(WED)),
      templateId: "weekly_trader",
      startValue: 0,
      claimed: false,
      target: 40,
      reward: 300,
    };
    const last = upcomingEventReminders(state, WED).find((r) => r.id === "weeklyLastDay");
    expect(last?.at).toEqual(new Date(2026, 11, 13, 18, 0, 0));
  });

  it("stays quiet about a goal that is already done or claimed", () => {
    const state = base();
    state.stats = { ...state.stats, totalTrades: 100 };
    state.weeklyChallenge = {
      weekKey: isoWeekKey(localDateKey(WED)),
      templateId: "weekly_trader",
      startValue: 0,
      claimed: false,
      target: 40,
      reward: 300,
    };
    expect(ids(state, WED)).not.toContain("weeklyLastDay");
    state.stats = { ...state.stats, totalTrades: 0 };
    state.weeklyChallenge = { ...state.weeklyChallenge, claimed: true };
    expect(ids(state, WED)).not.toContain("weeklyLastDay");
  });

  it("does not warn about a goal that belongs to an earlier week", () => {
    const state = base();
    state.weeklyChallenge = {
      weekKey: "2026-W01",
      templateId: "weekly_trader",
      startValue: 0,
      claimed: false,
      target: 40,
      reward: 300,
    };
    expect(ids(state, WED)).not.toContain("weeklyLastDay");
  });

  it("skips this Sunday's nudge once it has passed", () => {
    const state = base();
    const sundayNight = new Date(2026, 11, 13, 19, 0, 0);
    state.weeklyChallenge = {
      weekKey: isoWeekKey(localDateKey(sundayNight)),
      templateId: "weekly_trader",
      startValue: 0,
      claimed: false,
      target: 40,
      reward: 300,
    };
    expect(ids(state, sundayNight)).not.toContain("weeklyLastDay");
    expect(ids(state, sundayNight)).toContain("weeklyNew");
  });

  it("warns on the festival's last evening only while its goal is open", () => {
    const state = base();
    const day2 = new Date(2026, 11, 2, 12, 0, 0);
    state.festivalProgress = { monthKey: "2026-12", startValue: 0, claimed: false, target: 20, reward: 600 };
    const last = upcomingEventReminders(state, day2).find((r) => r.id === "festivalLastDay");
    expect(last?.at).toEqual(new Date(2026, 11, 3, 18, 0, 0));
    state.stats = { ...state.stats, totalTrades: 25 };
    expect(ids(state, day2)).not.toContain("festivalLastDay");
  });

  it("says nothing for a town that has fallen", () => {
    expect(upcomingEventReminders({ ...base(), gameOver: true }, WED)).toEqual([]);
  });
});
