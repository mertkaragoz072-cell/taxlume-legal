/**
 * The long cycle of the journey: day → dusk → night → dawn, plus an icy stretch and a blizzard.
 * Pure functions of the distance, so gameplay (ice) and the 3D scene (sky, snow, windows) always agree.
 */
export const WORLD = {
  /** Length of one full day/night cycle (m). */
  cycle: 2400,
  /** Dusk falls between these points, night holds, dawn breaks between the last two (m into the cycle). */
  duskFrom: 720,
  nightFrom: 960,
  nightTo: 1560,
  dawnTo: 1800,
  /** The road is icy here (m into the cycle). */
  iceFrom: 1200,
  iceTo: 1440,
  /** A blizzard rolls in and out here; it fades over `fade` metres at each end. */
  stormFrom: 1860,
  stormTo: 2340,
  fade: 90,
} as const;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const phase = (s: number): number => ((s % WORLD.cycle) + WORLD.cycle) % WORLD.cycle;

/** 0 = broad daylight, 1 = deep night. */
export function nightAt(s: number): number {
  const t = phase(s);
  return smooth(WORLD.duskFrom, WORLD.nightFrom, t) * (1 - smooth(WORLD.nightTo, WORLD.dawnTo, t));
}

/** Warm glow of the low sun: peaks half-way through dusk and dawn. */
export function duskAt(s: number): number {
  const n = nightAt(s);
  const t = phase(s);
  const transition = t < WORLD.cycle / 2 ? t > WORLD.duskFrom && t < WORLD.nightFrom : t > WORLD.nightTo && t < WORLD.dawnTo;
  return transition ? Math.sin(Math.PI * n) : 0;
}

/** Is the road icy (lane changes are sluggish)? */
export function iceAt(s: number): boolean {
  const t = phase(s);
  return t >= WORLD.iceFrom && t < WORLD.iceTo;
}

/** 0..1 blizzard strength. */
export function stormAt(s: number): number {
  const t = phase(s);
  return smooth(WORLD.stormFrom, WORLD.stormFrom + WORLD.fade, t) * (1 - smooth(WORLD.stormTo - WORLD.fade, WORLD.stormTo, t));
}
