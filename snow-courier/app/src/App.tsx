import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import mobileAds, { AdEventType, AdsConsent, AdsConsentPrivacyOptionsRequirementStatus, RewardedAd, RewardedAdEventType, TestIds } from 'react-native-google-mobile-ads';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Asset } from 'expo-asset';

// The game: one HTML file bundled as an asset (scripts/embed-for-app.mjs copies dist/index.html to assets/game.html).
// It is loaded from disk, never passed as a string over the bridge (it is tens of megabytes).
const GAME_ASSET = require('../assets/game.html') as number;

/** Keys the game persists through the shell (the WebView's own storage can be wiped by the OS). */
const STORAGE_PREFIX = 'snowcourier.native.';
const KEYS = ['profile'];

/**
 * Rewarded ad unit. The default is Google's TEST unit, so a build can never serve (or be flagged for
 * clicking) live ads by accident. Set EXPO_PUBLIC_ADMOB_REWARDED_ID to the real unit for store builds.
 */
const REWARDED_UNIT = process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID ?? TestIds.REWARDED;

type AdResult = 'rewarded' | 'dismissed' | 'failed';

/** Loads and shows one rewarded video. Resolves 'rewarded' only if the player earned the reward. */
function showRewarded(): Promise<AdResult> {
  return new Promise((resolve) => {
    const ad = RewardedAd.createForAdRequest(REWARDED_UNIT, { requestNonPersonalizedAdsOnly: true });
    let earned = false;
    let settled = false;
    let loaded = false;
    const unsubs: (() => void)[] = [];
    const done = (r: AdResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(loadTimer);
      unsubs.forEach((u) => u());
      resolve(r);
    };
    // Give up if no ad could be loaded in a reasonable time.
    const loadTimer = setTimeout(() => {
      if (!loaded) done('failed');
    }, 20000);
    unsubs.push(
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        loaded = true;
        ad.show().catch(() => done('failed'));
      }),
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
        earned = true;
      }),
      ad.addAdEventListener(AdEventType.CLOSED, () => done(earned ? 'rewarded' : 'dismissed')),
      ad.addAdEventListener(AdEventType.ERROR, () => done('failed')),
    );
    ad.load();
  });
}

type GameMessage =
  | { type: 'haptic'; kind: 'light' | 'medium' | 'heavy' | 'success' | 'error' }
  | { type: 'ad'; placement: string; id: number }
  | { type: 'save'; key: string; value: unknown }
  | { type: 'shareFile'; name: string; mime: string; data: string; text: string }
  | { type: 'privacyOptions' }
  | { type: 'pause' | 'resume' | 'runStart' | 'crash' };

/** Sends a command into the page. The game listens for `message` events on window and document. */
const toPage = (cmd: object): string =>
  `(function(){var m=${JSON.stringify(JSON.stringify(cmd))};` +
  `try{window.dispatchEvent(new MessageEvent('message',{data:m}));}catch(e){}true;})();`;

/** The game hands over a recorded clip or a picture (base64): save it to the cache and open the system share sheet. */
async function shareFile(msg: { name: string; mime: string; data: string; text: string }): Promise<void> {
  try {
    const name = msg.name.replace(/[^\w.-]/g, '').slice(0, 60) || 'snow-courier';
    const uri = `${FileSystem.cacheDirectory}${name}`;
    await FileSystem.writeAsStringAsync(uri, msg.data, { encoding: FileSystem.EncodingType.Base64 });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: msg.mime, dialogTitle: msg.text });
  } catch {
    /* the player closed the sheet or storage is full: nothing to do */
  }
}

function playHaptic(kind: 'light' | 'medium' | 'heavy' | 'success' | 'error'): void {
  switch (kind) {
    case 'light':
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      break;
    case 'medium':
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      break;
    case 'heavy':
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      break;
    case 'success':
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      break;
    case 'error':
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      break;
  }
}

export default function App() {
  useKeepAwake(); // a run is a continuous session: do not let the screen dim mid-game
  const web = useRef<WebView>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [gameUri, setGameUri] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const asset = Asset.fromModule(GAME_ASSET);
      await asset.downloadAsync(); // copies the bundled file to the cache the first time
      setGameUri(asset.localUri ?? asset.uri);
    })().catch((err) => console.warn('game asset failed to load', err));
  }, []);

  // Ads: first Google's consent step (shows the form to players in the EEA / UK when one is set up in AdMob under
  // "Privacy & messaging", does nothing elsewhere), then the ad SDK. Without consent no ad is requested at all.
  const ads = useRef({ allowed: false, privacyOptions: false, settled: false });
  const pushAdState = useCallback(() => {
    if (!ads.current.settled) return;
    web.current?.injectJavaScript(toPage({ type: 'adReady', ready: ads.current.allowed }));
    web.current?.injectJavaScript(toPage({ type: 'privacyOptions', required: ads.current.privacyOptions }));
  }, []);
  useEffect(() => {
    (async () => {
      try {
        let info;
        try {
          info = await AdsConsent.gatherConsent();
        } catch {
          info = await AdsConsent.getConsentInfo(); // offline: what was decided last time still counts
        }
        ads.current.privacyOptions = info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
        if (info.canRequestAds) {
          await mobileAds().initialize();
          ads.current.allowed = true;
        }
      } catch {
        ads.current.allowed = false;
      }
      ads.current.settled = true;
      pushAdState();
    })();
  }, [pushAdState]);

  // Load the persisted state BEFORE the page starts, so the first frame already knows the best score.
  useEffect(() => {
    (async () => {
      const state: Record<string, unknown> = {};
      for (const key of KEYS) {
        const raw = await AsyncStorage.getItem(STORAGE_PREFIX + key).catch(() => null);
        if (raw) {
          try {
            state[key] = JSON.parse(raw);
          } catch {
            /* ignore corrupt entry */
          }
        }
      }
      setSaved(`window.__SNOW_COURIER_NATIVE_STATE__ = ${JSON.stringify(state)}; true;`);
    })();
  }, []);

  // Pause the game whenever the app leaves the foreground, and on the Android back button.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') web.current?.injectJavaScript(toPage({ type: 'pause' }));
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      web.current?.injectJavaScript(toPage({ type: 'pause' }));
      return true; // never exit by accident in the middle of a run
    });
    return () => {
      sub.remove();
      back.remove();
    };
  }, []);

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    let msg: GameMessage;
    try {
      msg = JSON.parse(e.nativeEvent.data) as GameMessage;
    } catch {
      return;
    }
    if (msg.type === 'haptic') playHaptic(msg.kind);
    else if (msg.type === 'privacyOptions') void AdsConsent.showPrivacyOptionsForm().catch(() => undefined);
    else if (msg.type === 'ad') {
      const id = msg.id;
      if (!ads.current.allowed) {
        web.current?.injectJavaScript(toPage({ type: 'adResult', id, result: 'failed' }));
        return;
      }
      void showRewarded().then((result) => web.current?.injectJavaScript(toPage({ type: 'adResult', id, result })));
    }
    else if (msg.type === 'shareFile' && typeof msg.data === 'string' && msg.data.length < 40_000_000) void shareFile(msg);
    else if (msg.type === 'save' && KEYS.includes(msg.key)) {
      void AsyncStorage.setItem(STORAGE_PREFIX + msg.key, JSON.stringify(msg.value));
    }
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar hidden style="light" />
      {saved !== null && gameUri !== null && (
        <WebView
          ref={web}
          style={styles.web}
          source={{ uri: gameUri }}
          allowFileAccess
          allowFileAccessFromFileURLs
          allowUniversalAccessFromFileURLs
          allowingReadAccessToURL={gameUri}
          originWhitelist={['*']}
          injectedJavaScriptBeforeContentLoaded={saved}
          onMessage={onMessage}
          onLoadEnd={pushAdState}
          javaScriptEnabled
          domStorageEnabled
          bounces={false}
          scrollEnabled={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsBackForwardNavigationGestures={false}
          setSupportMultipleWindows={false}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          androidLayerType={Platform.OS === 'android' ? 'hardware' : undefined}
          textZoom={100}
          cacheEnabled
          // The game is fully offline: refuse to navigate anywhere else.
          onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith('file:') || r.url === gameUri}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#58b2ff' },
  web: { flex: 1, backgroundColor: '#58b2ff' },
});
