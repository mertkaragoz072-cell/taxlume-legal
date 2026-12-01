import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { GAME_HTML } from './gameHtml';

/** Keys the game persists through the shell (the WebView's own storage can be wiped by the OS). */
const STORAGE_PREFIX = 'snowcourier.native.';
const KEYS = ['profile'];

type GameMessage =
  | { type: 'haptic'; kind: 'light' | 'medium' | 'heavy' | 'success' | 'error' }
  | { type: 'save'; key: string; value: unknown }
  | { type: 'pause' | 'resume' | 'runStart' | 'crash' };

/** Sends a command into the page. The game listens for `message` events on window and document. */
const toPage = (cmd: object): string =>
  `(function(){var m=${JSON.stringify(JSON.stringify(cmd))};` +
  `try{window.dispatchEvent(new MessageEvent('message',{data:m}));}catch(e){}true;})();`;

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
    else if (msg.type === 'save' && KEYS.includes(msg.key)) {
      void AsyncStorage.setItem(STORAGE_PREFIX + msg.key, JSON.stringify(msg.value));
    }
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar hidden style="light" />
      {saved !== null && (
        <WebView
          ref={web}
          style={styles.web}
          source={{ html: GAME_HTML, baseUrl: 'https://snow-courier.karagoz.invalid/' }}
          originWhitelist={['*']}
          injectedJavaScriptBeforeContentLoaded={saved}
          onMessage={onMessage}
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
          onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith('https://snow-courier.karagoz.invalid')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#58b2ff' },
  web: { flex: 1, backgroundColor: '#58b2ff' },
});
