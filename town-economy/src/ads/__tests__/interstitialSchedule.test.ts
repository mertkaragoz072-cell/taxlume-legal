import {
  INTERSTITIAL_INTERVAL_MS,
  interstitialDue,
  interstitialIntervalMs,
  inNewPlayerGrace,
  isNaturalBreak,
  NEW_PLAYER_GRACE_MS,
} from "../interstitialSchedule";

describe("inNewPlayerGrace", () => {
  it("keeps the first two days free of full-screen ads", () => {
    expect(NEW_PLAYER_GRACE_MS).toBe(2 * 24 * 60 * 60 * 1000);
    expect(inNewPlayerGrace(1_000 + NEW_PLAYER_GRACE_MS - 1, 1_000)).toBe(true);
    expect(inNewPlayerGrace(1_000 + NEW_PLAYER_GRACE_MS, 1_000)).toBe(false);
  });

  it("counts a launch time not read yet as new", () => {
    expect(inNewPlayerGrace(Date.now(), null)).toBe(true);
  });
});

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
