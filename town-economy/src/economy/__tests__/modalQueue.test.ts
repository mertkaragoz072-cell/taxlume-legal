import { modalQueue, ModalQueueInput } from "../modalQueue";

const bools = [false, true];

describe("modalQueue", () => {
  const all: ModalQueueInput[] = [];
  for (const offlineSummary of bools)
    for (const tutorialVisible of bools)
      for (const mentorActive of bools)
        for (const caravanTutorialActive of bools)
          for (const dailyBonusPending of bools)
            for (const merveRankUp of bools)
              all.push({
                offlineSummary,
                tutorialVisible,
                mentorActive,
                caravanTutorialActive,
                dailyBonusPending,
                merveRankUp,
              });

  it("never shows two of the waiting modals at once", () => {
    for (const input of all) {
      const q = modalQueue(input);
      expect([q.wheel, q.merveRankUp, q.interruptions].filter(Boolean).length).toBeLessThanOrEqual(1);
    }
  });

  it("never leaves a pending reward and a rank-up stuck behind each other", () => {
    // With nothing else in the way, something must show.
    const free = {
      offlineSummary: false,
      tutorialVisible: false,
      mentorActive: false,
      caravanTutorialActive: false,
    };
    for (const dailyBonusPending of bools)
      for (const merveRankUp of bools) {
        const q = modalQueue({ ...free, dailyBonusPending, merveRankUp });
        expect(q.wheel || q.merveRankUp || q.interruptions).toBe(true);
      }
  });

  it("puts the daily wheel before Merve's rank-up, and both before decisions", () => {
    const free = {
      offlineSummary: false,
      tutorialVisible: false,
      mentorActive: false,
      caravanTutorialActive: false,
    };
    expect(modalQueue({ ...free, dailyBonusPending: true, merveRankUp: true })).toEqual({
      wheel: true,
      merveRankUp: false,
      interruptions: false,
    });
    expect(modalQueue({ ...free, dailyBonusPending: false, merveRankUp: true })).toEqual({
      wheel: false,
      merveRankUp: true,
      interruptions: false,
    });
  });

  it("holds everything for the guides, and the offline summary comes first of all", () => {
    const base = {
      offlineSummary: false,
      tutorialVisible: false,
      mentorActive: true,
      caravanTutorialActive: false,
    };
    const q = modalQueue({ ...base, dailyBonusPending: true, merveRankUp: true });
    expect(q.merveRankUp).toBe(false);
    expect(q.interruptions).toBe(false);
    const withSummary = modalQueue({
      ...base,
      mentorActive: false,
      offlineSummary: true,
      dailyBonusPending: true,
      merveRankUp: true,
    });
    expect(withSummary.wheel).toBe(false);
  });
});
