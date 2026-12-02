/**
 * Link between the web game and the native shell (the Expo WebView app).
 * Everything degrades gracefully in a plain browser.
 */
export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'error';
export type NativeCommand =
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'mute'; value: boolean }
  | { type: 'adResult'; id: number; result: 'rewarded' | 'dismissed' | 'failed' }
  | { type: 'adReady'; ready: boolean }
  /** Whether the ad consent framework wants a "privacy options" entry in the settings (EEA / UK players). */
  | { type: 'privacyOptions'; required: boolean };

interface RNWebView {
  postMessage(msg: string): void;
}

const rn = (): RNWebView | undefined => (window as unknown as { ReactNativeWebView?: RNWebView }).ReactNativeWebView;

export const isNative = (): boolean => rn() !== undefined;

export function post(type: string, payload: Record<string, unknown> = {}): void {
  try {
    rn()?.postMessage(JSON.stringify({ type, ...payload }));
  } catch {
    /* ignore */
  }
}

const VIBRATION: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 16,
  heavy: [30, 30, 60],
  success: [12, 40, 12],
  error: [40, 40, 90],
};

let hapticsOn = true;
/** The settings switch for vibration (off = nothing is sent to the phone). */
export const setHapticsEnabled = (on: boolean): void => {
  hapticsOn = on;
};

export function haptic(kind: HapticKind): void {
  if (!hapticsOn) return;
  if (isNative()) {
    post('haptic', { kind });
    return;
  }
  try {
    navigator.vibrate?.(VIBRATION[kind]);
  } catch {
    /* not supported */
  }
}

/** Subscribes to commands sent by the native app (pause when backgrounded, etc.). */
export function onNativeCommand(cb: (c: NativeCommand) => void): void {
  const handle = (ev: Event): void => {
    const raw = (ev as MessageEvent).data as unknown;
    try {
      const msg = (typeof raw === 'string' ? JSON.parse(raw) : raw) as NativeCommand | null;
      if (msg && typeof msg === 'object' && 'type' in msg) cb(msg);
    } catch {
      /* not for us */
    }
  };
  window.addEventListener('message', handle);
  document.addEventListener('message', handle);
}
