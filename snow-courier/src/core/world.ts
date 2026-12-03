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
  /** A mountain tunnel (m into the cycle): chunk-aligned, so the scenery can swap whole chunks. */
  tunnelFrom: 400,
  tunnelTo: 560,
  tunnelFade: 22,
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

/** 0..1 how far inside the mountain tunnel the rider is (it eases in and out around the portals). */
export function tunnelAt(s: number): number {
  const t = phase(s);
  const f = WORLD.tunnelFade;
  return smooth(WORLD.tunnelFrom - f, WORLD.tunnelFrom + 6, t) * (1 - smooth(WORLD.tunnelTo - 6, WORLD.tunnelTo + f, t));
}

/** Which part of the tunnel a chunk of `length` metres (index `k`) is: its mouth, a middle piece, its exit, or none. */
export function tunnelPiece(k: number, length: number): 'in' | 'mid' | 'out' | null {
  const start = Math.round(phase(k * length) / length) * length;
  const from = WORLD.tunnelFrom;
  const to = WORLD.tunnelTo;
  if (start < from || start >= to) return null;
  if (start === from) return 'in';
  return start + length >= to ? 'out' : 'mid';
}

/** Does the stretch [s0, s1] (m) touch the mountain tunnel (with a margin)? Used to keep big ramps out of it. */
export function touchesTunnel(s0: number, s1: number): boolean {
  const margin = 20;
  const a = phase(s0);
  const len = s1 - s0;
  const from = WORLD.tunnelFrom - margin;
  const to = WORLD.tunnelTo + margin;
  // the stretch may wrap the end of a cycle
  return (a < to && a + len > from) || (a + len > WORLD.cycle + from);
}

/**
 * Moves a point out of the mountain tunnel (with a margin): there are no houses or shops inside it, so a customer
 * or a shop standing there would hang in the dark. A point inside is moved to just past the exit.
 */
export function clearOfTunnel(s: number, margin = 14): number {
  const t = phase(s);
  const from = WORLD.tunnelFrom - margin;
  const to = WORLD.tunnelTo + margin;
  return t > from && t < to ? s - t + to : s;
}
