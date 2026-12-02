# Store privacy forms — draft answers

What the **code** does today, written the way the store forms ask. These are drafts for you to check against the live
forms (they change often) — they are not legal advice, and the forms are your declaration, not mine.

## What the app actually does

| Thing | Where it goes | Notes |
|---|---|---|
| Progress, settings, chosen display name, best runs | device only (WebView storage + AsyncStorage copy) | never sent |
| Random install ID | created on first start, stored on the device | only sent with an online-board entry |
| Online boards (**only if you build with `VITE_BOARD_URL` / `VITE_BOARD_KEY`**) | your Supabase project | after **every** finished run: install ID, display name, mode/day, score, distance, replay (seed + inputs) |
| Rewarded ads | Google AdMob | on tap only; `requestNonPersonalizedAdsOnly: true`; Google's consent form (UMP) first |
| Clips / picture cards | device; leaves only through the share sheet | game sound only, no microphone |
| Analytics, crash reporting, accounts, notifications, location, contacts, photos, camera, microphone | **none** | |

## Apple — App Privacy ("nutrition label")

With ads **and** boards on:

* **Data used to track you:** none claimed — *only if* you keep non-personalised ads and do not use the IDFA for anything
  else. AdMob's own guide says which declarations its SDK needs (search "AdMob Apple App Privacy details"); follow it, it
  wins over this table.
* **Data not linked to you** (collected by the AdMob SDK, third-party advertising): Identifiers → Device ID; Usage Data →
  Product Interaction, Advertising Data; Location → Coarse Location (from the IP address); Diagnostics → Performance Data.
* **Data linked to you**, for app functionality (online boards only): Identifiers → User ID (the random install ID);
  User Content → Gameplay Content (score and replay); Other Data → display name. Not used for tracking.
* With the boards **off** only the AdMob lines remain. With ads **off** only the board lines remain.
* Privacy policy URL: `https://karagozstudios.com/snow-courier-privacy.html` (live once this branch is merged into the branch your
  Pages site publishes from). Support URL: `https://karagozstudios.com/snow-courier-support.html`.
* App Tracking Transparency: the shell asks for non-personalised ads only. If AdMob's guide for your setup tells you to
  show the ATT prompt, add `expo-tracking-transparency` and call it before the consent form — the strings are already in
  `app.json` (`userTrackingPermission`).

## Google Play — Data safety

* Data collected / shared:
  * **Device or other IDs** (advertising ID): collected and **shared** with Google (AdMob); purpose *Advertising or marketing*;
    optional — the user chooses to watch an ad.
  * With boards on: **App activity → Other user-generated content / in-app actions** (score + replay), **Personal info → Name**
    (the display name; it is not the person's real name unless they type it), **Device or other IDs** (install ID). Purpose
    *App functionality*; collected, not shared.
* Data is **encrypted in transit** (HTTPS). Users can **request deletion** (e-mail on the support page; the policy says how).
* Ads: *Contains ads = Yes.* Advertising ID declaration: *Yes, used for advertising* (`react-native-google-mobile-ads`
  adds the `AD_ID` permission).
* Target audience: choose **13+ / general audience, not primarily for children** unless you decide to make it a Families
  app — that changes which ad SDK settings are allowed (child-directed treatment, no personalised ads, certified ad networks)
  and is your decision. The privacy policy currently says "we do not knowingly collect data from children".

## Age rating (both stores)

Answers that follow from the game: cartoon collisions with no injury or blood · no realistic violence · no gambling or
simulated gambling (the gift box is free and has no real-money link) · no purchases (there are none) · no user-to-user
messaging · user-generated content: only the display name shown on a board · no web access beyond ads and the optional board.
Expected result: **4+** (App Store, "frequent/intense cartoon violence" = none) and **Everyone / PEGI 3** — but the
questionnaires decide, not this file.

## Before you tick "no" to anything

* If you turn the boards on, say so (the policy page already describes them). If you would rather ask first, add a
  consent step before the first submission — today the game submits after every run with no opt-in.
* If you add in-app purchases, an analytics SDK or notifications later, the forms **and** `snow-courier-privacy.html` change.
