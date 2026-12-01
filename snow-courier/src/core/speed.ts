import { CFG } from './config';

/** Target cruising speed after `t` seconds of play. Smooth, monotonic, capped. */
export function targetSpeed(t: number): number {
  const { start, max, tau } = CFG.speed;
  return start + (max - start) * (1 - Math.exp(-Math.max(0, t) / tau));
}

/** Vertical launch speed when leaving a ramp at `speed`. */
export function rampLaunchVy(speed: number): number {
  return CFG.ramp.launchBase + speed * CFG.ramp.launchPerSpeed;
}

/** Time (s) to fall from height `h0` with upward velocity `vy0` until y = 0. */
export function flightTime(h0: number, vy0: number): number {
  const g = CFG.player.gravity;
  return (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * h0)) / g;
}

/** Time (s) after launch during which the rider stays above `height`. */
export function timeAbove(h0: number, vy0: number, height: number): number {
  const g = CFG.player.gravity;
  const disc = vy0 * vy0 + 2 * g * (h0 - height);
  if (disc <= 0) return 0;
  return (vy0 + Math.sqrt(disc)) / g;
}
