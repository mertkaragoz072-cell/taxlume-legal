import { Platform } from "react-native";
import {
  AdEventType,
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  InterstitialAd,
  MobileAds,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from "react-native-google-mobile-ads";
import type { RewardedAdProvider } from "./AdsContext";
import { retryDelayMs } from "./loadRetry";

/** How long a rewarded ad that was not ready gets to load before the tap gives up. */
const REWARDED_LOAD_TIMEOUT_MS = 15000;

/** AdMob. The ad unit ids come from the build (EXPO_PUBLIC_ADMOB_REWARDED_IOS /
 * _ANDROID for the "watch an ad" offers, EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS /
 * _ANDROID for the occasional full-screen ad); without a rewarded id there is no
 * provider, so no "watch an ad" offer appears, and without an interstitial id no
 * full-screen ad is ever shown. In a development build Google's test units are
 * used, so real ads are never shown while developing. */
export function createAdmobProvider(): RewardedAdProvider | null {
  const ios = Platform.OS === "ios";
  const realRewarded = ios
    ? process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS
    : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID;
  const realInterstitial = ios
    ? process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS
    : process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID;
  const rewardedId = __DEV__ ? TestIds.REWARDED : realRewarded;
  const interstitialId = __DEV__ ? TestIds.INTERSTITIAL : realInterstitial;
  if (!rewardedId && !interstitialId) return null;

  // Ads wait for the consent step: where the law asks (EEA, UK), Google's consent
  // form is shown once and the answer is remembered. If it cannot be gathered, no
  // ad is requested.
  let ready: Promise<boolean> | null = null;
  const start = (): Promise<boolean> => {
    if (!ready) {
      ready = (async () => {
        try {
          const info = await AdsConsent.gatherConsent();
          if (!info.canRequestAds) return false;
        } catch {
          // No consent message set up (or the check failed): carry on, ads stay non-personalised.
        }
        await MobileAds().initialize();
        return true;
      })();
    }
    // A failed start is not remembered: the next ask tries again.
    return ready.catch(() => {
      ready = null;
      return false;
    });
  };

  // Both kinds are loaded ahead of time. The full-screen ad then appears at once at
  // a calm moment instead of leaving the player waiting; the "watch an ad" button
  // plays straight away instead of waiting on a request, which is also when most
  // players watch to the end. A load that fails (no fill, no network) is tried again
  // after a growing pause, so the next ask usually finds one ready.
  let interstitial: InterstitialAd | null = null;
  let interstitialLoaded = false;
  let interstitialFailures = 0;
  let interstitialRetry: ReturnType<typeof setTimeout> | null = null;
  const preloadInterstitial = async () => {
    if (!interstitialId || interstitial) return;
    if (!(await start())) return;
    if (interstitial) return;
    const ad = InterstitialAd.createForAdRequest(interstitialId, { requestNonPersonalizedAdsOnly: true });
    interstitial = ad;
    interstitialLoaded = false;
    ad.addAdEventListener(AdEventType.LOADED, () => {
      interstitialLoaded = true;
      interstitialFailures = 0;
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      interstitial = null;
      interstitialLoaded = false;
      interstitialFailures += 1;
      if (interstitialRetry) clearTimeout(interstitialRetry);
      interstitialRetry = setTimeout(() => void preloadInterstitial(), retryDelayMs(interstitialFailures));
    });
    ad.load();
  };
  if (interstitialId) void preloadInterstitial();

  let rewarded: RewardedAd | null = null;
  let rewardedLoaded = false;
  let rewardedFailures = 0;
  let rewardedRetry: ReturnType<typeof setTimeout> | null = null;
  const preloadRewarded = async () => {
    if (!rewardedId || rewarded) return;
    if (!(await start())) return;
    if (rewarded) return;
    // Non-personalised ads only: no tracking prompt is needed.
    const ad = RewardedAd.createForAdRequest(rewardedId, { requestNonPersonalizedAdsOnly: true });
    rewarded = ad;
    rewardedLoaded = false;
    ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
      rewardedLoaded = true;
      rewardedFailures = 0;
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      if (rewarded === ad) {
        rewarded = null;
        rewardedLoaded = false;
      }
      rewardedFailures += 1;
      if (rewardedRetry) clearTimeout(rewardedRetry);
      rewardedRetry = setTimeout(() => void preloadRewarded(), retryDelayMs(rewardedFailures));
    });
    ad.load();
  };
  if (rewardedId) void preloadRewarded();

  const provider: RewardedAdProvider = {
    privacyOptionsRequired: async () => {
      await start();
      const info = await AdsConsent.getConsentInfo();
      return info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
    },
    showPrivacyOptions: async () => {
      await AdsConsent.showPrivacyOptionsForm();
    },
    showRewarded: async () => {
      if (!rewardedId) return false;
      if (!(await start())) return false;
      // The ad loaded ahead of time, or the one still loading; otherwise ask for one now.
      if (!rewarded) await preloadRewarded();
      const ad = rewarded;
      if (!ad) return false;
      const loaded = rewardedLoaded;
      rewarded = null;
      rewardedLoaded = false;
      return new Promise<boolean>((resolve) => {
        let earned = false;
        let settled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const finish = (done: boolean) => {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          unsubs.forEach((u) => u());
          void preloadRewarded();
          resolve(done);
        };
        const present = () => {
          // Once it is on screen the wait is over: a video can run longer than the load
          // limit, and giving up in the middle of one would lose a reward that was earned.
          if (timer) clearTimeout(timer);
          timer = null;
          void ad.show().catch(() => finish(false));
        };
        const unsubs = [
          ad.addAdEventListener(RewardedAdEventType.LOADED, present),
          ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
            earned = true;
          }),
          ad.addAdEventListener(AdEventType.CLOSED, () => finish(earned)),
          ad.addAdEventListener(AdEventType.ERROR, () => finish(false)),
        ];
        if (loaded) present();
        else timer = setTimeout(() => finish(false), REWARDED_LOAD_TIMEOUT_MS);
      });
    },
  };

  if (interstitialId) {
    provider.showInterstitial = () => {
      const ad = interstitial;
      if (!ad || !interstitialLoaded) {
        // Not ready: skip this time, and make sure one is on its way for the next break.
        void preloadInterstitial();
        return Promise.resolve(false);
      }
      return new Promise<boolean>((resolve) => {
        interstitial = null;
        interstitialLoaded = false;
        let settled = false;
        const finish = (shown: boolean) => {
          if (settled) return;
          settled = true;
          unsubs.forEach((u) => u());
          void preloadInterstitial();
          resolve(shown);
        };
        const unsubs = [
          ad.addAdEventListener(AdEventType.CLOSED, () => finish(true)),
          ad.addAdEventListener(AdEventType.ERROR, () => finish(false)),
        ];
        ad.show().catch(() => finish(false));
      });
    };
  }

  return provider;
}
