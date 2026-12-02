import { onNativeCommand, post } from './bridge';

export type AdResult = 'rewarded' | 'dismissed' | 'failed';
export type Placement = 'revive' | 'double';

export interface Ads {
  /** Which implementation is in use: the native app's ad SDK, or the on-screen test ad. */
  readonly kind: 'native' | 'simulated';
  available(): boolean;
  /** Shows a rewarded video. Resolves `rewarded` only if the player watched it to the end. */
  show(placement: Placement): Promise<AdResult>;
}

/** Real ads: asks the native shell (react-native-google-mobile-ads) and waits for its answer. */
export class NativeAds implements Ads {
  readonly kind = 'native' as const;
  private ready = true;
  private pending = new Map<number, (r: AdResult) => void>();
  private seq = 0;

  constructor() {
    onNativeCommand((c) => {
      if (c.type === 'adResult') {
        this.pending.get(c.id)?.(c.result);
        this.pending.delete(c.id);
      } else if (c.type === 'adReady') {
        this.ready = c.ready;
      }
    });
  }

  available(): boolean {
    return this.ready;
  }

  show(placement: Placement): Promise<AdResult> {
    return new Promise((resolve) => {
      const id = ++this.seq;
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        resolve('failed');
      }, 90_000);
      this.pending.set(id, (r) => {
        window.clearTimeout(timer);
        resolve(r);
      });
      post('ad', { placement, id });
    });
  }
}

/** Stand-in for browsers and demos: a clearly labelled test ad that "plays" for a few seconds. */
export class SimulatedAds implements Ads {
  readonly kind = 'simulated' as const;

  constructor(private play: (ms: number) => Promise<boolean>, private ms = 4000) {}

  available(): boolean {
    return true;
  }

  async show(): Promise<AdResult> {
    return (await this.play(this.ms)) ? 'rewarded' : 'dismissed';
  }
}
