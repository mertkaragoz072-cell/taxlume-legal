/** Player preferences (the settings sheet). Stored with the profile; every field has a safe default. */
export type Quality = 'auto' | 'high' | 'low' | 'saver';
export const QUALITIES: readonly Quality[] = ['auto', 'high', 'low', 'saver'];

export interface Settings {
  music: boolean;
  sfx: boolean;
  haptics: boolean;
  /** auto: adapts to the phone; high / low: fixed; saver: low and capped at 30 frames per second (saves battery). */
  quality: Quality;
  /** No screen shake, no zoom kicks, no speed streaks, calmer snow. */
  reduceMotion: boolean;
  /** Mirrors the HUD (pause button, power-ups, combo) for left-handed play. */
  leftHand: boolean;
  /** Stronger warnings that do not rely on colour alone: hazard markers on the road and shape cues in the HUD. */
  colorAssist: boolean;
  /** Name shown on online boards. */
  name: string;
}

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const defaultSettings = (): Settings => ({
  music: true,
  sfx: true,
  haptics: true,
  quality: 'auto',
  reduceMotion: prefersReducedMotion(),
  leftHand: false,
  colorAssist: false,
  name: '',
});

export const cleanName = (raw: unknown): string =>
  String(raw ?? '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14);

/** Anything read from storage may be missing, old or hand-edited. */
export function cleanSettings(raw: Partial<Settings> | null | undefined): Settings {
  const d = defaultSettings();
  const r = raw ?? {};
  const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
  return {
    music: bool(r.music, d.music),
    sfx: bool(r.sfx, d.sfx),
    haptics: bool(r.haptics, d.haptics),
    quality: QUALITIES.includes(r.quality as Quality) ? (r.quality as Quality) : d.quality,
    reduceMotion: bool(r.reduceMotion, d.reduceMotion),
    leftHand: bool(r.leftHand, d.leftHand),
    colorAssist: bool(r.colorAssist, d.colorAssist),
    name: cleanName(r.name),
  };
}
