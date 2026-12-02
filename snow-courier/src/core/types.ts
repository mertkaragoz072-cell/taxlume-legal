import { CFG } from './config';

export type ObstacleKind =
  | 'sedan'
  | 'suv'
  | 'van'
  | 'truck'
  | 'barrier'
  | 'snowman'
  | 'arch'
  | 'ramp'
  | 'megaramp'
  | 'sled'
  | 'snowball'
  | 'grandma'
  | 'dog'
  | 'crosscar'
  | 'plow'
  | 'crosswalk';

export interface ObstacleSpec {
  /** Full width (m). */
  w: number;
  /** Full length along the track (m). */
  len: number;
  /** Top of the obstacle above the road (m). For ramps: height at the high end. */
  h: number;
  /** Underside height for overhead obstacles (arch): you may pass below this. */
  clearance: number;
  /** Counts for collisions at all. */
  solid: boolean;
  /** Can be jumped over (low enough for the jump apex with margin). */
  jumpable: boolean;
  /** Must be ducked under. */
  duckable: boolean;
}

const spec = (p: Partial<ObstacleSpec> & Pick<ObstacleSpec, 'w' | 'len' | 'h'>): ObstacleSpec => ({
  clearance: 0,
  solid: true,
  jumpable: false,
  duckable: false,
  ...p,
});

const FULL = CFG.lane.count * CFG.lane.width;

export const SPECS: Record<ObstacleKind, ObstacleSpec> = {
  sedan: spec({ w: 1.95, len: 4.4, h: 1.6 }),
  suv: spec({ w: 2.05, len: 4.7, h: 1.9 }),
  van: spec({ w: 2.15, len: 5.6, h: 2.7 }),
  truck: spec({ w: 2.3, len: 8.4, h: 3.4 }),
  barrier: spec({ w: 2.7, len: 0.9, h: 0.85, jumpable: true }),
  snowman: spec({ w: 1.3, len: 1.3, h: 1.65, jumpable: true }),
  arch: spec({ w: FULL, len: 1.2, h: 3.2, clearance: 1.3, duckable: true }),
  ramp: spec({ w: 2.7, len: 7.5, h: 1.9, solid: false }),
  /** The mountain ramp: a long climb to a big launch. */
  megaramp: spec({ w: 2.9, len: 15, h: 4.4, solid: false }),
  /** A kid on a sled sliding across the road: low, so you jump it. */
  sled: spec({ w: 2.3, len: 1.2, h: 0.62, jumpable: true }),
  /** A big snowball rolling down at you: dodge it like a car. */
  snowball: spec({ w: 2.1, len: 2.1, h: 2.1 }),
  grandma: spec({ w: 0.95, len: 0.95, h: 1.75 }),
  /** A dog darting across the road: low, so you can jump it. */
  dog: spec({ w: 0.95, len: 0.8, h: 0.7, jumpable: true }),
  /** A car pulling out of a side street and crossing the whole road (its long side is across the road). */
  crosscar: spec({ w: 4.4, len: 2.0, h: 1.6 }),
  /** A snowplough coming down the road with its blade out in front. */
  plow: spec({ w: 2.7, len: 7.2, h: 3.2 }),
  crosswalk: spec({ w: FULL, len: 4.2, h: 0, solid: false }),
};

export type PowerKind = 'magnet' | 'shield' | 'turbo';

/** Ramps (small and mountain) share their physics. */
export const isRamp = (kind: ObstacleKind): boolean => kind === 'ramp' || kind === 'megaramp';

/** normal; fragile (jumping costs hearts); hot (short fuse, pays more); bundle (two customers on one order). */
export type OrderKind = 'normal' | 'fragile' | 'hot' | 'bundle';

/**
 * A moving obstacle always meets the rider at its nominal spot: while the rider is within `trig` metres it
 * is displaced by (dx, ds) · (1 − q) from there, q going 0 → 1 as the rider arrives. So it slides in from the
 * side / rolls down towards you, yet the track generator's "one free lane" guarantee still holds.
 */
export interface Dynamics {
  dx: number;
  ds: number;
  trig: number;
}

export interface Obstacle {
  id: number;
  /** Set for sleds, dogs, crossing cars and snowballs. `nx` / `ns` are the nominal (meeting) position, filled in by the game. */
  dyn?: Dynamics;
  nx?: number;
  ns?: number;
  kind: ObstacleKind;
  /** Game time (s) when it was smashed by a turbo or a shield; it no longer hurts and flies away. */
  smashed?: number;
  /** A near miss has already been awarded for this obstacle. */
  nm?: boolean;
  /** Lane index, or 1 for obstacles spanning the road (arch / crosswalk). */
  lane: number;
  /** Lateral centre (m). */
  x: number;
  /** Centre along the track (m). */
  s: number;
  /** Cosmetic variant (colour, model). */
  variant: number;
}

export interface Pickup {
  id: number;
  /** Absent for a gold coin. */
  power?: PowerKind;
  x: number;
  /** Height of the coin centre above the road (m). */
  y: number;
  s: number;
  taken: boolean;
}

/** A roadside place of the delivery loop. */
export interface Stop {
  id: number;
  /** `shop`: take an order here. `customer`: hand an order over here. */
  kind: 'shop' | 'customer';
  /** Along the track (m). */
  s: number;
  /** Shop: lane of the pick-up pad. Customer: unused (the whole road counts). */
  lane: number;
  /** Which sidewalk the stall / customer stands on: -1 left, +1 right. */
  side: -1 | 1;
  /** Which goods (0..CFG.orders.items-1). */
  item: number;
  /** Shops only: what sort of order they hand out (normal when absent). */
  order?: OrderKind;
  /** Used up: picked up, delivered, or driven past. */
  done: boolean;
}

/** The order the courier is carrying. */
export interface Order {
  item: number;
  /** Where it was picked up and where the customer waits (m along the track). */
  startS: number;
  endS: number;
  /** Time budget (s) for a tip, and the game time it was picked up. Being late only loses the tip. */
  limit: number;
  t0: number;
  kind: OrderKind;
  /** Fragile orders: hearts left. */
  hearts: number;
  /** Customers still waiting for this order (2 for a bundle). */
  left: number;
}

export type GameEvent =
  | { type: 'coin'; pickup: Pickup }
  | { type: 'pickup'; stop: Stop; order: Order }
  | { type: 'deliver'; stop: Stop; reward: number; tip: number; count: number; kind: OrderKind; extra: number; last: boolean; late: boolean }
  | { type: 'jostle'; hearts: number }
  | { type: 'missed'; stop: Stop }
  | { type: 'power'; power: PowerKind }
  | { type: 'powerEnd'; power: PowerKind }
  | { type: 'shieldBreak'; by: Obstacle; left: number }
  | { type: 'smash'; by: Obstacle; points: number }
  | { type: 'nearMiss'; by: Obstacle; points: number }
  | { type: 'trick'; dir: -1 | 1; count: number }
  | { type: 'trickLand'; count: number; points: number }
  | { type: 'combo'; mult: number }
  | { type: 'zone'; zone: 'ice' | 'storm'; on: boolean }
  | { type: 'revive' }
  | { type: 'jump' }
  | { type: 'land'; hard: boolean }
  | { type: 'duck' }
  | { type: 'lane'; from: number; to: number }
  | { type: 'bump'; dir: number }
  | { type: 'launch'; big: boolean }
  | { type: 'droneIn' }
  | { type: 'droneWarn'; lane: number; time: number }
  | { type: 'droneStrike'; lane: number; hit: boolean; absorbed: boolean }
  | { type: 'droneEnd'; escaped: boolean; points: number; coins: number }
  | { type: 'crash'; by: Obstacle };

export type Command = 'left' | 'right' | 'jump' | 'duck';
