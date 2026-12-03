// The web preview has no ads (the phone build uses ads.native.ts). A development page can set window.__fakeAds = true to simulate a
// rewarded ad watched to the end.
export type AdResult = "earned" | "closed" | "unavailable";
export function initAds(): Promise<void> { return Promise.resolve(); }
export async function watchRewarded(): Promise<AdResult> {
  if ((globalThis as any).__fakeAds) { await new Promise((r) => setTimeout(r, 600)); return "earned"; }
  return "unavailable";
}
