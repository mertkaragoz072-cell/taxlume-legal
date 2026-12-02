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
  },
  /** Icy stretches: the bike steers like it is on soap. */
  ice: {
    /** Lane-change speed multiplier on ice. */
    laneMul: 0.5,
    /** Extra space between obstacle rows on ice (reaction needs more room). */
    gapMul: 1.22,
  },
  /** Power-ups that float in the safe lane now and then. */
  power: {
    magnetTime: 9,
    magnetRadius: 7.5,
    /** Speed (m/s) at which the magnet drags coins towards the rider. */
    magnetPull: 28,
    turboTime: 5,
    turboSpeedMul: 1.3,
    turboAccel: 36,
    /** A shield never lasts longer than this if nothing hits you (s). */
    shieldMax: 25,
    /** Invulnerability after a shield breaks or turbo ends (s). */
    grace: 1.2,
    /** Time between power-ups in seconds of riding (min distance below), first one after `first` m. */
    first: 230,
    spawnSeconds: 15,
    spawnMin: 330,
    height: 1.15,
  },
  /** Combo: coins, near misses, tricks and smashes keep it alive; it multiplies their points. */
  combo: {
    /** Seconds after the last gain before the combo starts to drain, and how fast it drains (per second). */
    window: 0.45,
    decay: 8,
    /** Combo gained per coin (a near miss is worth several coins). */
    coin: 0.5,
    /** Combo count per +1 multiplier, and the cap. */
    perMult: 12,
    maxMult: 5,
    nearMiss: 25,
    /** Closer than this (m) to an obstacle without touching it is a near miss. */
    nearGap: 0.55,
    smash: 30,
    trick: 60,
  },
  /** Mid-air tricks: swipe sideways while flying off a ramp. */
  trick: {
    max: 4,
    minHeight: 1.1,
    cooldown: 0.28,
  },
  /** The delivery loop: take an order at a roadside shop, carry it, hand it over to the customer. */
  orders: {
    /** Number of different goods (pizza, tea, cake, bagel, gift). */
    items: 5,
    /** First shop appears this far from the start line (m). */
    firstShop: 150,
    /** Time between two shops, in seconds of riding at the expected speed (min distance below). */
    shopSpacingSeconds: 19,
    shopSpacingMin: 340,
    /** The customer waits about this many seconds of riding after pick-up (clamped to the range below, m). */
    deliverySeconds: 11,
    minDistance: 190,
    maxDistance: 440,
    /** Pick-up pad: half width (m) around the lane centre and half length along the road. */
    padHalfW: 1.5,
    padHalfS: 2.8,
    /** Length of the calm, obstacle-free stretch around a shop (m). */
    shopRowLength: 26,
    /** Score for a delivery: base + step per delivery so far, capped. */
    rewardBase: 100,
    rewardStep: 20,
    rewardMax: 300,
    /** Tip: delivering before the time budget pays up to `tipMax` × the reward, `tipGain` × the fraction of time left. */
    tipMax: 0.5,
    tipGain: 2.5,
  },
  death: {
    /** Seconds from crash until the game-over panel shows. */
    panelDelay: 1.15,
  },
} as const;

/** Lateral centre of a lane index (0 = left, 1 = middle, 2 = right). */
export const laneX = (lane: number): number => (lane - (CFG.lane.count - 1) / 2) * CFG.lane.width;

export const ROAD_HALF_WIDTH = (CFG.lane.count * CFG.lane.width) / 2;
