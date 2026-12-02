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
  | 'grandma'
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
  grandma: spec({ w: 0.95, len: 0.95, h: 1.75 }),
  crosswalk: spec({ w: FULL, len: 4.2, h: 0, solid: false }),
};

export type PowerKind = 'magnet' | 'shield' | 'turbo';

export interface Obstacle {
  id: number;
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
  /** Used up: picked up, delivered, or driven past. */
  done: boolean;
}

/** The order the courier is carrying. */
export interface Order {
  item: number;
  /** Where it was picked up and where the customer waits (m along the track). */
  startS: number;
  endS: number;
}

export type GameEvent =
  | { type: 'coin'; pickup: Pickup }
  | { type: 'pickup'; stop: Stop; order: Order }
  | { type: 'deliver'; stop: Stop; reward: number; count: number }
  | { type: 'missed'; stop: Stop }
  | { type: 'power'; power: PowerKind }
  | { type: 'powerEnd'; power: PowerKind }
  | { type: 'shieldBreak'; by: Obstacle }
  | { type: 'smash'; by: Obstacle; points: number }
  | { type: 'nearMiss'; by: Obstacle; points: number }
  | { type: 'trick'; dir: -1 | 1; count: number }
  | { type: 'trickLand'; count: number; points: number }
  | { type: 'combo'; mult: number }
  | { type: 'jump' }
  | { type: 'land'; hard: boolean }
  | { type: 'duck' }
  | { type: 'lane'; from: number; to: number }
  | { type: 'bump'; dir: number }
  | { type: 'launch' }
  | { type: 'crash'; by: Obstacle };

export type Command = 'left' | 'right' | 'jump' | 'duck';
