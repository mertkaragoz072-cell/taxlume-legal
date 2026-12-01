/**
 * Every gameplay tunable lives here. Units are metres / seconds.
 * The track runs along +s (distance); lateral position x is metres from the
 * road centre-line; y is height above the road.
 */
export const CFG = {
  lane: {
    count: 3,
    width: 3.0,
  },
  speed: {
    /** Cruising speed at t = 0 (m/s). */
    start: 17,
    /** Asymptotic top speed (m/s). */
    max: 40,
    /** Time constant of the exponential approach to `max` (s). */
    tau: 85,
    /** How fast the actual speed follows the target (m/s²). Gives a launch feel. */
    accel: 12,
  },
  player: {
    halfW: 0.42,
    halfL: 0.85,
    heightStand: 1.95,
    heightDuck: 1.0,
    /** Lateral smoothing rate (1/s): higher = snappier lane change. */
    laneRate: 15,
    jumpV: 14,
    gravity: 40,
    /** Downward speed applied when ducking mid-air. */
    fastFall: 34,
    duckTime: 0.7,
    /** A jump/duck pressed this early before landing still counts (s). */
    inputBuffer: 0.16,
  },
  collision: {
    /** Forgiveness: hit boxes are shrunk by this much (m). */
    marginX: 0.2,
    marginS: 0.25,
    marginY: 0.12,
  },
  ramp: {
    /** Launch speed off a ramp = base + speed * perSpeed. */
    launchBase: 11,
    launchPerSpeed: 0.1,
  },
  track: {
    /** First row of obstacles starts this far from the start line (m). */
    firstRow: 70,
    /** How far ahead of the player the track is generated (m). */
    horizon: 190,
    /** Obstacles / pickups further behind than this are discarded (m). */
    behind: 30,
    chunkLength: 40,
    /** Length of one themed zone before the scenery switches (m). */
    zoneLength: 480,
  },
  score: {
    coinValue: 10,
    /** Distance between checkpoint banners / progress-bar wraps (m). */
    checkpoint: 500,
  },
  death: {
    /** Seconds from crash until the game-over panel shows. */
    panelDelay: 1.15,
  },
} as const;

/** Lateral centre of a lane index (0 = left, 1 = middle, 2 = right). */
export const laneX = (lane: number): number => (lane - (CFG.lane.count - 1) / 2) * CFG.lane.width;

export const ROAD_HALF_WIDTH = (CFG.lane.count * CFG.lane.width) / 2;
