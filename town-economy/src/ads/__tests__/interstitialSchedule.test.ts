import {
  INTERSTITIAL_INTERVAL_MS,
  interstitialDue,
  interstitialIntervalMs,
  isNaturalBreak,
} from "../interstitialSchedule";

describe("interstitialDue", () => {
  it("is ten minutes", () => {
    expect(INTERSTITIAL_INTERVAL_MS).toBe(10 * 60 * 1000);
    expect(interstitialIntervalMs()).toBe(INTERSTITIAL_INTERVAL_MS);
  });

  it("waits a full interval after the last ad of any kind", () => {
    expect(interstitialDue(1_000_000 + 599_999, 1_000_000)).toBe(false);
    expect(interstitialDue(1_000_000 + 600_000, 1_000_000)).toBe(true);
  });
});

describe("isNaturalBreak", () => {
  const ok = {
    started: true,
    gameOver: false,
    onboardingDone: true,
    mentorActive: false,
    somethingWaiting: false,
  };

  it("allows an ad between two things the player does", () => {
    expect(isNaturalBreak(ok)).toBe(true);
  });

  it("never interrupts the title screen, the tutorial, the guide, a question or the end", () => {
    expect(isNaturalBreak({ ...ok, started: false })).toBe(false);
    expect(isNaturalBreak({ ...ok, onboardingDone: false })).toBe(false);
    expect(isNaturalBreak({ ...ok, mentorActive: true })).toBe(false);
    expect(isNaturalBreak({ ...ok, somethingWaiting: true })).toBe(false);
    expect(isNaturalBreak({ ...ok, gameOver: true })).toBe(false);
  });
});
