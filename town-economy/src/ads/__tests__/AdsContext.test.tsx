import React from "react";
import { act, create } from "react-test-renderer";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AdsProvider, RewardedAdProvider, useAds } from "../AdsContext";
import { FIRST_OPEN_KEY } from "../interstitialSchedule";

let mockNoAds = false;
jest.mock("../../iap/PurchasesContext", () => ({ usePurchases: () => ({ noAds: mockNoAds }) }));
jest.mock("../admobProvider", () => ({ createAdmobProvider: () => null }));
jest.mock("../../economy/EconomyContext", () => ({ useEconomyContext: () => ({ t: (k: string) => k }) }));

type Ads = ReturnType<typeof useAds>;
let ads: Ads;
const Probe = ({ onValue }: { onValue: (value: Ads) => void }) => {
  onValue(useAds());
  return null;
};

function fakeProvider() {
  const calls = { rewarded: 0, interstitial: 0 };
  let release: (ok: boolean) => void = () => {};
  const provider: RewardedAdProvider = {
    showRewarded: () => {
      calls.rewarded += 1;
      return new Promise<boolean>((resolve) => (release = resolve));
    },
    showInterstitial: async () => {
      calls.interstitial += 1;
      return true;
    },
  };
  return { provider, calls, finish: (ok: boolean) => release(ok) };
}

async function mount(provider: RewardedAdProvider) {
  await act(async () => {
    create(
      <AdsProvider provider={provider}>
        <Probe onValue={(value) => (ads = value)} />
      </AdsProvider>
    );
  });
}

beforeEach(() => {
  mockNoAds = false;
  process.env.EXPO_PUBLIC_INTERSTITIAL_INTERVAL_MS = "1";
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_INTERSTITIAL_INTERVAL_MS;
});

it("plays one 'watch an ad' at a time, so a second tap cannot earn a second reward", async () => {
  const { provider, calls, finish } = fakeProvider();
  await mount(provider);
  let first!: Promise<boolean>;
  let second!: Promise<boolean>;
  await act(async () => {
    first = ads.showRewarded();
    second = ads.showRewarded();
    await Promise.resolve();
  });
  expect(await second).toBe(false);
  expect(calls.rewarded).toBe(1);
  await act(async () => finish(true));
  expect(await first).toBe(true);
  // and once it is over, the next one is allowed
  let third!: Promise<boolean>;
  await act(async () => {
    third = ads.showRewarded();
    await Promise.resolve();
  });
  expect(calls.rewarded).toBe(2);
  await act(async () => finish(false));
  expect(await third).toBe(false);
});

it("shows no full-screen ad while a 'watch an ad' is on", async () => {
  const { provider, calls, finish } = fakeProvider();
  await mount(provider);
  await act(async () => {
    void ads.showRewarded();
    await Promise.resolve();
  });
  expect(await ads.maybeShowInterstitial()).toBe(false);
  expect(calls.interstitial).toBe(0);
  await act(async () => finish(true));
});

it("shows no full-screen ad to someone who bought remove ads, but still offers rewarded ones", async () => {
  mockNoAds = true;
  const { provider, calls, finish } = fakeProvider();
  await mount(provider);
  await new Promise((r) => setTimeout(r, 5));
  expect(await ads.maybeShowInterstitial()).toBe(false);
  expect(calls.interstitial).toBe(0);
  expect(ads.available).toBe(true);
  let watched!: Promise<boolean>;
  await act(async () => {
    watched = ads.showRewarded();
    await Promise.resolve();
  });
  await act(async () => finish(true));
  expect(await watched).toBe(true);
});

it("shows no full-screen ad in a new player's first days", async () => {
  await AsyncStorage.removeItem(FIRST_OPEN_KEY);
  const { provider, calls } = fakeProvider();
  await mount(provider);
  await new Promise((r) => setTimeout(r, 5));
  expect(await ads.maybeShowInterstitial()).toBe(false);
  expect(calls.interstitial).toBe(0);
  expect(Number(await AsyncStorage.getItem(FIRST_OPEN_KEY))).toBeGreaterThan(0);
});

it("shows a full-screen ad when one is due and nothing else is going on", async () => {
  await AsyncStorage.setItem(FIRST_OPEN_KEY, "1");
  const { provider, calls } = fakeProvider();
  await mount(provider);
  await new Promise((r) => setTimeout(r, 5));
  expect(await ads.maybeShowInterstitial()).toBe(true);
  expect(calls.interstitial).toBe(1);
});
