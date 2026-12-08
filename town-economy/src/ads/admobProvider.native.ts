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
    return ready;
  };

  // The full-screen ad is loaded ahead of time, so when a natural break comes it
  // appears at once instead of leaving the player waiting, and when none is
  // ready nothing is shown at all.
  let interstitial: InterstitialAd | null = null;
  let interstitialLoaded = false;
  const preloadInterstitial = async () => {
    if (!interstitialId || interstitial) return;
    if (!(await start())) return;
    const ad = InterstitialAd.createForAdRequest(interstitialId, { requestNonPersonalizedAdsOnly: true });
    interstitial = ad;
    interstitialLoaded = false;
    ad.addAdEventListener(AdEventType.LOADED, () => {
      interstitialLoaded = true;
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      interstitial = null;
      interstitialLoaded = false;
    });
    ad.load();
  };
  if (interstitialId) void preloadInterstitial();

  const provider: RewardedAdProvider = {
    privacyOptionsRequired: async () => {
      await start();
      const info = await AdsConsent.getConsentInfo();
      return info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
    },
    showPrivacyOptions: async () => {
      await AdsConsent.showPrivacyOptionsForm();
    },
    showRewarded: () => {
      if (!rewardedId) return Promise.resolve(false);
      return start().then((ok) => {
        if (!ok) return false;
        return new Promise<boolean>((resolve) => {
          // Non-personalised ads only: no tracking prompt is needed.
          const ad = RewardedAd.createForAdRequest(rewardedId, { requestNonPersonalizedAdsOnly: true });
          let earned = false;
          let settled = false;
          const finish = (done: boolean) => {
            if (settled) return;
            settled = true;
            unsubs.forEach((u) => u());
            resolve(done);
          };
          const unsubs = [
            ad.addAdEventListener(
              RewardedAdEventType.LOADED,
              () => void ad.show().catch(() => finish(false))
            ),
            ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
              earned = true;
            }),
            ad.addAdEventListener(AdEventType.CLOSED, () => finish(earned)),
            ad.addAdEventListener(AdEventType.ERROR, () => finish(false)),
          ];
          // No fill or a stuck load: give up after 15 s rather than leave the button hanging.
          setTimeout(() => finish(false), 15000);
          ad.load();
        });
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
