// (phone build; the web preview uses ads.ts) Rewarded ads on the phone (Google AdMob through react-native-google-mobile-ads). Only ever shown when the player taps "Reklam izle":
// no interstitials, no banners. Ads are requested non-personalised, so no tracking permission is asked. In the EEA / UK the Google
// consent form (UMP) is shown once at start when the law requires it. The web preview has no ads: there `watch` answers 'unavailable'
// (a development page can set window.__fakeAds = true to simulate a finished ad).
import { Platform } from "react-native";
import { ADS } from "../config.js";

export type AdResult = "earned" | "closed" | "unavailable";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mod: any = (() => { try { return require("react-native-google-mobile-ads"); } catch { return null; } })();
let ready: Promise<void> | null = null;
function lib(): any { return mod; }

/** Starts the ad SDK once (after asking for consent where the law requires it). Safe to call many times; never throws. */
export function initAds(): Promise<void> {
  if (ready) return ready;
  ready = (async () => {
    const m = lib(); if (!m) return;
    try { await m.AdsConsent.gatherConsent(); } catch { /* no form needed, or offline: ads still load non-personalised */ }
    try { await m.default().initialize(); } catch { /* the next watch retries the load */ }
  })();
  return ready;
}

/** Shows one rewarded ad. Resolves 'earned' only when the network reports the reward (the ad was watched to the end). */
export async function watchRewarded(): Promise<AdResult> {
  const m = lib(); if (!m) return "unavailable";
  await initAds();
  const unit = Platform.OS === "ios" ? ADS.rewardedIos : ADS.rewardedAndroid;
  return new Promise<AdResult>((resolve) => {
    let earned = false, done = false;
    const finish = (r: AdResult) => { if (done) return; done = true; clearTimeout(timer); offs.forEach((o) => o?.()); resolve(r); };
    const ad = m.RewardedAd.createForAdRequest(unit, { requestNonPersonalizedAdsOnly: true });
    const offs = [
      ad.addAdEventListener(m.RewardedAdEventType.LOADED, () => { ad.show().catch(() => finish("unavailable")); }),
      ad.addAdEventListener(m.RewardedAdEventType.EARNED_REWARD, () => { earned = true; }),
      ad.addAdEventListener(m.AdEventType.CLOSED, () => finish(earned ? "earned" : "closed")),
      ad.addAdEventListener(m.AdEventType.ERROR, () => finish(earned ? "earned" : "unavailable")),
    ];
    const timer = setTimeout(() => finish("unavailable"), 15000);   // no fill / no network: give up instead of waiting for ever
    try { ad.load(); } catch { finish("unavailable"); }
  });
}
