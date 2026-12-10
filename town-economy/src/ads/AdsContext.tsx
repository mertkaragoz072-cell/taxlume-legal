import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../components/AppText";
import { useEconomyContext } from "../economy/EconomyContext";
import { usePurchases } from "../iap/PurchasesContext";
import { FONT } from "../theme";
import { createAdmobProvider } from "./admobProvider";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { FIRST_OPEN_KEY, inNewPlayerGrace, interstitialDue } from "./interstitialSchedule";

/** Rewarded ads, as the game needs them: ask for one, find out whether the
 * player watched it to the end. Which ad network answers is decided in one
 * place (see getAdProvider): the shipped app has none until one is set up, so
 * the "watch an ad to skip" buttons stay hidden. */
export interface RewardedAdProvider {
  /** resolves true only if the ad was watched through and the reward is earned */
  showRewarded(): Promise<boolean>;
  /** a full-screen ad between two moments of play; resolves true if one was shown.
   * Absent when the build has no interstitial ad unit, so none is ever shown. */
  showInterstitial?(): Promise<boolean>;
  /** whether the law wants the player to be able to reopen the consent form */
  privacyOptionsRequired?(): Promise<boolean>;
  showPrivacyOptions?(): Promise<void>;
}

interface AdsValue {
  /** whether a rewarded ad can be offered right now */
  available: boolean;
  showRewarded: () => Promise<boolean>;
  /** Shows a full-screen ad if one is due (at most one per interval, counted from
   * the last ad of any kind) and the build has one. The caller decides whether
   * this is a good moment (see isNaturalBreak). Resolves true if one was shown. */
  maybeShowInterstitial: () => Promise<boolean>;
  /** reopens the ad consent form; null where there is nothing to choose */
  showPrivacyOptions: (() => void) | null;
}

const AdsContext = createContext<AdsValue>({
  available: false,
  showRewarded: async () => false,
  maybeShowInterstitial: async () => false,
  showPrivacyOptions: null,
});

/** No real network yet. EXPO_PUBLIC_ADS_MOCK=1 turns on a pretend ad (a few
 * seconds of waiting) for development and screenshots; a real network plugs in
 * here later (see docs/ADS.md). */
export function getAdProvider(): "mock" | RewardedAdProvider | null {
  if (process.env.EXPO_PUBLIC_ADS_MOCK === "1") return "mock";
  // Real ads only when the build says so (EXPO_PUBLIC_ADS=1): the privacy policy and the
  // store forms have to say "ads" before any release carries them (see docs/ADS.md).
  if (process.env.EXPO_PUBLIC_ADS === "1") return createAdmobProvider();
  return null;
}

const MOCK_SECONDS = 3;

export function AdsProvider({
  children,
  provider: given,
}: {
  children: React.ReactNode;
  provider?: "mock" | RewardedAdProvider | null;
}) {
  const provider = useMemo(() => (given !== undefined ? given : getAdProvider()), [given]);
  const [pending, setPending] = useState<{
    done: (ok: boolean) => void;
    kind: "rewarded" | "interstitial";
  } | null>(null);
  // When the last ad of any kind ended (or the player last came back to the app).
  // Starts at mount: nobody sees an ad in their first ten minutes.
  const lastAdAt = useRef(0);
  useEffect(() => {
    lastAdAt.current = Date.now();
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active") lastAdAt.current = Date.now();
    });
    return () => sub.remove();
  }, []);

  // When the game was first opened on this device: the first days are ad-free.
  const firstOpenAt = useRef<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(FIRST_OPEN_KEY)
      .then(async (stored) => {
        let at = Number(stored);
        if (!stored || !Number.isFinite(at)) {
          at = Date.now();
          await AsyncStorage.setItem(FIRST_OPEN_KEY, String(at));
        }
        if (!cancelled) firstOpenAt.current = at;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // A player who bought "remove ads" sees no full-screen ad; the "watch an ad"
  // offers stay, since the player asks for those.
  const { noAds } = usePurchases();

  const [privacyRequired, setPrivacyRequired] = useState(false);
  useEffect(() => {
    if (!provider || provider === "mock") return;
    let cancelled = false;
    provider
      .privacyOptionsRequired?.()
      .then((required) => {
        if (!cancelled) setPrivacyRequired(required);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [provider]);

  // One "watch an ad" at a time: a second tap while an ad is loading or playing
  // would otherwise queue a second ad (and a second reward) behind the first.
  const rewardedBusy = useRef(false);
  const showRewarded = useCallback(async (): Promise<boolean> => {
    if (!provider || rewardedBusy.current) return false;
    rewardedBusy.current = true;
    let ok: boolean;
    try {
      if (provider === "mock") {
        ok = await new Promise<boolean>((resolve) => setPending({ done: resolve, kind: "rewarded" }));
      } else {
        try {
          ok = await provider.showRewarded();
        } catch {
          ok = false;
        }
      }
    } finally {
      rewardedBusy.current = false;
    }
    // Having just chosen to watch one, the player gets a full interval of peace.
    if (ok) lastAdAt.current = Date.now();
    return ok;
  }, [provider]);

  const maybeShowInterstitial = useCallback(async (): Promise<boolean> => {
    if (!provider || noAds || rewardedBusy.current) return false;
    if (provider !== "mock" && !provider.showInterstitial) return false;
    if (inNewPlayerGrace(Date.now(), firstOpenAt.current)) return false;
    if (!interstitialDue(Date.now(), lastAdAt.current)) return false;
    // Claim the slot first so two triggers in a row cannot both show one.
    lastAdAt.current = Date.now();
    let shown: boolean;
    if (provider === "mock") {
      shown = await new Promise<boolean>((resolve) => setPending({ done: resolve, kind: "interstitial" }));
    } else {
      try {
        shown = (await provider.showInterstitial?.()) ?? false;
      } catch {
        shown = false;
      }
    }
    // Restart the clock when it ended, so the next one is a full interval away.
    if (shown) lastAdAt.current = Date.now();
    return shown;
  }, [provider, noAds]);

  const showPrivacyOptions = useMemo(() => {
    if (!privacyRequired || !provider || provider === "mock") return null;
    return () => void provider.showPrivacyOptions?.().catch(() => {});
  }, [privacyRequired, provider]);

  const value = useMemo<AdsValue>(
    () => ({ available: provider !== null, showRewarded, maybeShowInterstitial, showPrivacyOptions }),
    [provider, showRewarded, maybeShowInterstitial, showPrivacyOptions]
  );

  return (
    <AdsContext.Provider value={value}>
      {children}
      {pending && (
        <MockAd
          kind={pending.kind}
          onDone={(ok) => {
            pending.done(ok);
            setPending(null);
          }}
        />
      )}
    </AdsContext.Provider>
  );
}

export function useAds(): AdsValue {
  return useContext(AdsContext);
}

/** A stand-in ad: counts down, then pays out. Closing it early earns nothing. */
function MockAd({ onDone, kind }: { onDone: (ok: boolean) => void; kind: "rewarded" | "interstitial" }) {
  const { t } = useEconomyContext();
  const [left, setLeft] = useState(MOCK_SECONDS);
  const doneRef = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (left <= 0 && !doneRef.current) {
      doneRef.current = true;
      onDone(true);
    }
  }, [left, onDone]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onDone(false)}>
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <Text style={styles.title}>{t(kind === "interstitial" ? "ads.mockBreak" : "ads.mockTitle")}</Text>
          <Text style={styles.count}>{Math.max(0, left)}</Text>
          <Text style={styles.note}>{t("ads.mockNote")}</Text>
          <Pressable
            onPress={() => {
              if (!doneRef.current) {
                doneRef.current = true;
                onDone(false);
              }
            }}
            accessibilityRole="button"
          >
            <Text style={styles.close}>{t("ads.mockClose")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", alignItems: "center", justifyContent: "center" },
  box: {
    width: 280,
    padding: 24,
    borderRadius: 16,
    backgroundColor: "#241509",
    borderWidth: 2,
    borderColor: "#c8843c",
    alignItems: "center",
    gap: 8,
  },
  title: { color: "#f6d36a", fontFamily: FONT.display, fontSize: 16, letterSpacing: 1 },
  count: { color: "#f4e8d0", fontFamily: FONT.display, fontSize: 56 },
  note: { color: "#b9a88a", fontFamily: FONT.medium, fontSize: 12, textAlign: "center" },
  close: {
    color: "#b9a88a",
    fontFamily: FONT.medium,
    fontSize: 13,
    textDecorationLine: "underline",
    marginTop: 6,
  },
});
