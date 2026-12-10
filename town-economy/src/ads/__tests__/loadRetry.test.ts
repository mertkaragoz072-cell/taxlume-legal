import { retryDelayMs } from "../loadRetry";

describe("asking an ad network again after a failed load", () => {
  it("waits 5 s, then twice as long each time", () => {
    expect([1, 2, 3, 4].map(retryDelayMs)).toEqual([5_000, 10_000, 20_000, 40_000]);
  });

  it("never waits more than a minute", () => {
    expect(retryDelayMs(5)).toBe(60_000);
    expect(retryDelayMs(500)).toBe(60_000);
  });

  it("treats nonsense counts as the first failure", () => {
    expect(retryDelayMs(0)).toBe(5_000);
    expect(retryDelayMs(-3)).toBe(5_000);
  });
});
