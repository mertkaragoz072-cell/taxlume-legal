# Rewarded ads: what exists and what a real ad network needs

## What the game does today

Upgrades, properties and research are no longer instant: you pay, then wait
(`src/economy/construction.ts`). The wait grows with the price: 10 s for the
cheapest, then about 20 s, 30 s, 50 s, 1½ min, 5 min, 12 min, capped at 30 min.
It runs on the real clock, also while the game is closed; the app schedules a
local notification for when it ends. One upgrade, one property and one research
can be under way at the same time.

A **rewarded ad** takes 5 minutes off a waiting improvement, or finishes it when
5 minutes or less are left (`skipImprovement`). The buttons ("📺 −5 min",
"📺 Finish") appear in the card only when an ad can be shown.

## Where a rewarded ad is offered

All are the player's own choice, and nothing is paid unless the ad is watched to the end:

- **Building, research, upgrades:** −5 min / finish (above).
- **Travelling merchant:** a gift of coins.
- **Daily wheel:** after the spin, "double it" adds the prize a second time (`AD_BONUS`).
- **Welcome-back summary:** "double what you earned" adds what the town made while the
  app was closed, once per summary (`AD_BONUS`).

## How ads are loaded (`src/ads/admobProvider.native.ts`)

Both kinds are loaded ahead of time and again right after each is used, so a tap plays an
ad straight away and a calm moment finds the full-screen ad ready. A load that fails is
tried again after 5 s, 10 s, 20 s ... up to a minute (`loadRetry.ts`). A rewarded ad
that was not ready gets 15 s to load; once it is on screen that limit no longer applies,
so a long video cannot lose its reward. Only one rewarded ad plays at a time (a second tap
is ignored), and no full-screen ad appears while one is on.

Ads stay **non-personalised** (`requestNonPersonalizedAdsOnly`): the privacy policy and
the App Store answers say so. Personalised ads would pay more but need the tracking
prompt (ATT) and new policy text; that is a separate decision.

## Full-screen ads (interstitials)

A full-screen ad can appear at most **once in ten minutes**, counted from the last ad of
any kind (watching a rewarded ad, or coming back to the app, restarts the clock; nobody
sees one in their first ten minutes). It only appears at a calm moment: when the player
changes tab, starts a purchase, or has just closed something that was waiting for them.
Never on the title screen, during the tutorial or Merve's guide, while a decision,
request, offer, summary, reward or rank-up is up, or after the game is over
(`src/ads/interstitialSchedule.ts`, `maybeShowInterstitial` in `AdsContext.tsx`). The ad is
loaded ahead of time; when none is ready nothing is shown. Without an interstitial ad unit
id in the build, none is ever shown. A player who bought "remove ads" or the starter
pack sees none either (see `IAP.md`); the rewarded ads stay available to them.

## Which ad network answers

`getAdProvider()` in `src/ads/AdsContext.tsx` decides:

- nothing configured: **no ad is offered and the skip buttons stay hidden**. This
  is what a release build does today, so right now players simply wait;
- `EXPO_PUBLIC_ADS_MOCK=1`: a pretend ad (3 seconds) for development and
  screenshots. Never set it in a release;
- a real network: return an object with `showRewarded(): Promise<boolean>` that
  resolves `true` only when the ad was watched to the end.

## To switch on real ads (AdMob), you need to

1. **An AdMob account**, an app entry for Android and for iOS, and one _rewarded_
   ad unit per platform (app ids and ad unit ids).
2. **The SDK**: `react-native-google-mobile-ads` plus its Expo config plugin in
   `app.json` (app ids), a native rebuild (Codemagic), and a provider that wraps
   `RewardedAd` and resolves on `EARNED_REWARD`. Use Google's test ad unit ids
   while developing; real ids only in release builds.
3. **iOS tracking prompt** (App Tracking Transparency) if the ads are
   personalised, with an `NSUserTrackingUsageDescription` text; or run
   non-personalised ads only.
4. **Privacy policy and support pages** (`golden-town-privacy.html`,
   `golden-town-support.html`): they now say the game has no ads and no
   third-party SDKs. With AdMob that is no longer true. They must say that Google
   AdMob shows ads, what it may collect (device identifiers, approximate
   location, usage data), and how to limit it. Do not change them until the ads
   actually ship.
5. **Store forms**: App Store privacy labels (Identifiers, Usage Data, Advertising
   data) and Google Play "Data safety" and the ads declaration; the age rating
   and the audience (kids settings change what ads are allowed).
6. **Frequency**: the timers already limit how often a player can want an ad.
   AdMob's own frequency limits apply on top; when it has no ad to show, the
   provider should resolve `false` and the button can be hidden for a while.

Nothing in the game depends on which network is used: only the provider changes.

## Status: wired, switched off

The AdMob provider is in the code (`src/ads/admobProvider.native.ts`, config plugin in
`app.json`). It is used only when the build sets `EXPO_PUBLIC_ADS=1`; the release build
does not, so nothing changes for players until the steps above (privacy copy, store
forms) are done. To enable it:

1. Replace the two **sample app ids** in `app.json` (`androidAppId`, `iosAppId`, Google's
   public test ids) with your real AdMob app ids.
2. Set `EXPO_PUBLIC_ADMOB_REWARDED_IOS` and `EXPO_PUBLIC_ADMOB_REWARDED_ANDROID` to your
   rewarded ad unit ids, and `EXPO_PUBLIC_ADS=1`, in Codemagic.
3. In a development build (`__DEV__`) Google's test ad unit is always used, so real ads
   never run while developing. Ads are requested as non-personalised only.
4. Make a new native build; the library needs one (it does not run in Expo Go or on web).
