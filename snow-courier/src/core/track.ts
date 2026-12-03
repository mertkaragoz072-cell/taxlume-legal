import { CFG, laneX } from './config';
import { Rng, clamp } from './rng';
import { SPECS, type Obstacle, type ObstacleKind, type OrderKind, type Pickup, type Stop } from './types';
import { flightTime, rampLaunchVy, timeAbove } from './speed';
import { iceAt, touchesTunnel } from './world';

type NewObstacle = Omit<Obstacle, 'id'>;
type NewPickup = Omit<Pickup, 'id' | 'taken'>;

type NewStop = Omit<Stop, 'id'>;

interface Row {
  obstacles: NewObstacle[];
  pickups: NewPickup[];
  /** Roadside shops that belong to this row. */
  stops?: NewStop[];
  /** Length of the row along the track (m), including landing margin. */
  len: number;
  /** Lane that stays free of ground obstacles for the whole row. */
  exitLane: number;
}

interface Ctx {
  rng: Rng;
  /** Start of the row (m). */
  s: number;
  /** Lane the player is guaranteed to be able to be in on entry. */
  lane: number;
  /** Expected speed when the player gets here (m/s). */
  v: number;
  /** 0 → 1 difficulty ramp. */
  d: number;
  /** What kind of order a shop in this row hands out. */
  orderKind?: OrderKind;
}

type PatternId =
  | 'coins'
  | 'cars'
  | 'barriers'
  | 'barrierWall'
  | 'arch'
  | 'ramp'
  | 'megaRamp'
  | 'snowmen'
  | 'crosswalk'
  | 'trucks'
  | 'sleds'
  | 'snowballs'
  | 'dogs'
  | 'crossCar'
  | 'plows'
  | 'mixed';

const CAR_KINDS: ObstacleKind[] = ['sedan', 'sedan', 'suv'];
const COIN_Y = 0.95;
const COIN_SPACING = 2.4;

const ob = (kind: ObstacleKind, lane: number, s: number, variant: number): NewObstacle => ({
  kind,
  lane,
  x: kind === 'arch' || kind === 'crosswalk' ? 0 : laneX(lane),
  s,
  variant,
});

const coin = (lane: number, s: number, y = COIN_Y): NewPickup => ({ x: laneX(lane), y, s });

function coinLine(lane: number, s0: number, n: number, y = COIN_Y): NewPickup[] {
  const out: NewPickup[] = [];
  for (let i = 0; i < n; i++) out.push(coin(lane, s0 + i * COIN_SPACING, y));
  return out;
}

/** Coins following the exact path of a standard jump started at `sTakeoff`. */
function jumpArc(lane: number, sTakeoff: number, v: number, n = 5): NewPickup[] {
  const { jumpV, gravity } = CFG.player;
  const air = (2 * jumpV) / gravity;
  const out: NewPickup[] = [];
  for (let i = 1; i <= n; i++) {
    const t = (air * i) / (n + 1);
    out.push(coin(lane, sTakeoff + v * t, COIN_Y + jumpV * t - 0.5 * gravity * t * t));
  }
  return out;
}

const neighbours = (lane: number): number[] =>
  [lane - 1, lane, lane + 1].filter((l) => l >= 0 && l < CFG.lane.count);

const pickExit = (c: Ctx): number => c.rng.pick(neighbours(c.lane));

const otherLanes = (exit: number): number[] =>
  Array.from({ length: CFG.lane.count }, (_, i) => i).filter((i) => i !== exit);

const variant = (rng: Rng): number => rng.int(0, 7);

// --------------------------------------------------------------------------
// Patterns. Each guarantees `exitLane` is free of every ground obstacle.
// --------------------------------------------------------------------------

function coinsRow(c: Ctx): Row {
  const exit = pickExit(c);
  const n = c.rng.int(5, 9);
  const pickups = coinLine(exit, c.s, n);
  // Sometimes the run snakes over to a neighbouring lane half-way.
  if (c.rng.chance(0.4)) {
    const nb = neighbours(exit).filter((l) => l !== exit);
    const to = c.rng.pick(nb);
    const half = Math.floor(n / 2);
    for (let i = half; i < n; i++) pickups[i].x = laneX(to);
    return { obstacles: [], pickups, len: n * COIN_SPACING, exitLane: to };
  }
  return { obstacles: [], pickups, len: n * COIN_SPACING, exitLane: exit };
}

function carsRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const count = c.d > 0.25 && c.rng.chance(0.5 + c.d * 0.3) ? blocked.length : 1;
  const lanes = c.rng.chance(0.5) ? blocked : [...blocked].reverse();
  const obstacles: NewObstacle[] = [];
  let len = 8;
  for (let i = 0; i < count; i++) {
    const kind = c.rng.pick(CAR_KINDS);
    const off = c.rng.range(-2.5, 2.5);
    const s = c.s + 5 + off;
    obstacles.push(ob(kind, lanes[i], s, variant(c.rng)));
    len = Math.max(len, 5 + off + SPECS[kind].len);
  }
  const pickups = coinLine(exit, c.s, Math.max(3, Math.floor((len + 2) / COIN_SPACING)));
  return { obstacles, pickups, len: len + 2, exitLane: exit };
}

function trucksRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const obstacles: NewObstacle[] = [];
  let len = 9;
  for (const lane of blocked) {
    const kind: ObstacleKind = c.rng.chance(0.5) ? 'van' : 'truck';
    const off = c.rng.range(-1.5, 1.5);
    obstacles.push(ob(kind, lane, c.s + 6 + off, variant(c.rng)));
    len = Math.max(len, 6 + off + SPECS[kind].len / 2 + 2);
  }
  return {
    obstacles,
    pickups: coinLine(exit, c.s, Math.max(4, Math.floor(len / COIN_SPACING))),
    len: len + 4,
    exitLane: exit,
  };
}

/** Low obstacles in some lanes; the exit lane stays free. Jump or dodge. */
function barriersRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const lanes = c.rng.chance(0.5) ? blocked : blocked.slice(0, 1);
  const obstacles = lanes.map((l) => ob('barrier', l, c.s + 5, variant(c.rng)));
  return {
    obstacles,
    pickups: coinLine(exit, c.s, 5),
    len: 10,
    exitLane: exit,
  };
}

/** Barriers across the whole road: the player has to jump. Coins trace the jump. */
function barrierWallRow(c: Ctx): Row {
  const lane = c.lane;
  const lead = 0.3 * c.v; // takeoff happens this far before the barrier
  const sBarrier = c.s + lead;
  const obstacles = [0, 1, 2].map((l) => ob('barrier', l, sBarrier, variant(c.rng)));
  const air = (2 * CFG.player.jumpV) / CFG.player.gravity;
  return {
    obstacles,
    pickups: jumpArc(lane, c.s, c.v),
    len: air * c.v + 3,
    exitLane: lane,
  };
}

/** Festive arch across the road: duck underneath. */
function archRow(c: Ctx): Row {
  const lane = c.lane;
  const obstacles = [ob('arch', 1, c.s + 6, variant(c.rng))];
  return {
    obstacles,
    pickups: coinLine(lane, c.s + 2, 5, 0.65),
    len: 12,
    exitLane: lane,
  };
}

/** A ramp that launches over a short row of cars; an alternative lane stays free. */
function rampRow(c: Ctx): Row {
  const ramp = SPECS.ramp;
  const rampLane = c.rng.pick(neighbours(c.lane));
  const vy = rampLaunchVy(c.v);
  const above = timeAbove(ramp.h, vy, SPECS.suv.h + 0.4) * c.v; // metres of clean flight
  const carRoom = above - 4.5;
  const cars: NewObstacle[] = [];
  let carEnd = 0;
  const first = c.rng.pick(['sedan', 'suv'] as const);
  if (carRoom > SPECS[first].len) {
    cars.push(ob(first, rampLane, 0, variant(c.rng)));
    carEnd = SPECS[first].len;
    if (carRoom > carEnd + 0.6 + SPECS.sedan.len && c.rng.chance(0.6)) {
      cars.push(ob('sedan', rampLane, 0, variant(c.rng)));
      carEnd += 0.6 + SPECS.sedan.len;
    }
  }
  // Place the cars after the ramp end, leaving a 2.2m runway to get airborne.
  const rampStart = c.s + 2;
  const rampEnd = rampStart + ramp.len;
  let cursor = rampEnd + 2.2;
  for (const car of cars) {
    car.s = cursor + SPECS[car.kind].len / 2;
    cursor += SPECS[car.kind].len + 0.6;
  }
  const obstacles: NewObstacle[] = [ob('ramp', rampLane, rampStart + ramp.len / 2, 0), ...cars];
  // Alternative lane(s): exactly one free lane that is reachable from `c.lane`.
  const free = c.rng.pick(neighbours(c.lane).filter((l) => l !== rampLane));
  const third = otherLanes(rampLane).find((l) => l !== free);
  if (third !== undefined && c.d > 0.5 && c.rng.chance(0.6)) {
    obstacles.push(ob(c.rng.pick(CAR_KINDS), third, rampEnd + 3, variant(c.rng)));
  }
  const fall = flightTime(ramp.h, vy) * c.v;
  const pickups: NewPickup[] = [];
  const n = 6;
  const flightT = flightTime(ramp.h, vy);
  for (let i = 1; i <= n; i++) {
    const t = (flightT * i) / (n + 1);
    pickups.push({
      x: laneX(rampLane),
      y: ramp.h + COIN_Y + vy * t - 0.5 * CFG.player.gravity * t * t,
      s: rampEnd + c.v * t,
    });
  }
  pickups.push(...coinLine(free, c.s, 4));
  return {
    obstacles,
    pickups,
    len: 2 + ramp.len + fall + 4,
    exitLane: free,
  };
}

/**
 * The mountain ramp: a long climb and a huge launch. Nothing else is on the road for the whole flight and
 * the landing, so the rider can try every trick; a free lane stays open for anyone who rides past instead.
 */
function megaRampRow(c: Ctx): Row {
  const ramp = SPECS.megaramp;
  const rampLane = c.rng.pick(neighbours(c.lane));
  const free = c.rng.pick(neighbours(c.lane).filter((l) => l !== rampLane));
  const vy = rampLaunchVy(c.v) * CFG.ramp.megaMul;
  const rampStart = c.s + 3;
  const rampEnd = rampStart + ramp.len;
  const flightT = flightTime(ramp.h, vy);
  const pickups: NewPickup[] = [];
  const n = 9;
  for (let i = 1; i <= n; i++) {
    const t = (flightT * i) / (n + 1);
    pickups.push({ x: laneX(rampLane), y: ramp.h + COIN_Y + vy * t - 0.5 * CFG.player.gravity * t * t, s: rampEnd + c.v * t });
  }
  pickups.push(...coinLine(free, c.s, 6));
  return {
    obstacles: [ob('megaramp', rampLane, rampStart + ramp.len / 2, 0)],
    pickups,
    len: 3 + ramp.len + flightT * c.v + 8,
    exitLane: free,
  };
}

function snowmenRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const lanes = c.rng.chance(0.5) ? blocked : [c.rng.pick(blocked)];
  return {
    obstacles: lanes.map((l) => ob('snowman', l, c.s + 5, variant(c.rng))),
    pickups: coinLine(exit, c.s, 5),
    len: 10,
    exitLane: exit,
  };
}

function crosswalkRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const lanes = c.d > 0.55 && c.rng.chance(0.4) ? blocked : [c.rng.pick(blocked)];
  const obstacles: NewObstacle[] = [ob('crosswalk', 1, c.s + 5, 0)];
  for (const l of lanes) obstacles.push(ob('grandma', l, c.s + 5 + c.rng.range(-0.6, 0.6), variant(c.rng)));
  return { obstacles, pickups: coinLine(exit, c.s, 5), len: 11, exitLane: exit };
}

/** One lane with a car, another with a barrier, one clear. */
function mixedRow(c: Ctx): Row {
  const exit = pickExit(c);
  const [a, b] = otherLanes(exit);
  const carLane = c.rng.chance(0.5) ? a : b;
  const lowLane = carLane === a ? b : a;
  const low: ObstacleKind = c.rng.chance(0.5) ? 'barrier' : 'snowman';
  return {
    obstacles: [
      ob(c.rng.pick(CAR_KINDS), carLane, c.s + 5, variant(c.rng)),
      ob(low, lowLane, c.s + 5.5, variant(c.rng)),
    ],
    pickups: coinLine(exit, c.s, 5),
    len: 11,
    exitLane: exit,
  };
}

/** Kids on sleds slide across the road. They are low: jump them. */
function sledsRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const lanes = c.rng.chance(0.45) ? blocked : [c.rng.pick(blocked)];
  const dir = c.rng.chance(0.5) ? 1 : -1;
  const obstacles = lanes.map((l, i) => ({
    ...ob('sled', l, c.s + 5 + i * 0.6, variant(c.rng)),
    dyn: { dx: -dir * 10, ds: 0, trig: 46 },
  }));
  return { obstacles, pickups: coinLine(exit, c.s, 5), len: 10, exitLane: exit };
}

/** Dogs dart across the road (low: jump them, or dodge). */
function dogsRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const lanes = c.rng.chance(0.5) ? blocked : [c.rng.pick(blocked)];
  const dir = c.rng.chance(0.5) ? 1 : -1;
  const obstacles = lanes.map((l, i) => ({
    ...ob('dog', l, c.s + 5 + i * 1.0, variant(c.rng)),
    dyn: { dx: -dir * 9, ds: 0, trig: 36 },
  }));
  return { obstacles, pickups: coinLine(exit, c.s, 5), len: 10, exitLane: exit };
}

/**
 * A car pulls out of a side street and crosses in front of you: it is 4.4 m wide, so it fills its lane and spills
 * into the next one, never into the free lane (that one is at least a lane away from the car's lane).
 */
function crossCarRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  // the lane farthest from the free one, so that the car's body stays clear of it
  const lane = blocked.reduce((a, b) => (Math.abs(b - exit) > Math.abs(a - exit) ? b : a));
  const from = lane === 0 ? -1 : lane === 2 ? 1 : c.rng.chance(0.5) ? -1 : 1;
  const obstacles: NewObstacle[] = [{ ...ob('crosscar', lane, c.s + 6, variant(c.rng)), dyn: { dx: from * 15, ds: 0, trig: 34 } }];
  return { obstacles, pickups: coinLine(exit, c.s, 5), len: 11, exitLane: exit };
}

/** A snowplough comes down the road with its blade out: it fills one lane (two later on), the rest stay free. */
function plowsRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const lanes = c.d > 0.45 && c.rng.chance(0.4) ? blocked : [c.rng.pick(blocked)];
  const obstacles: NewObstacle[] = [];
  let len = 10;
  lanes.forEach((l, i) => {
    const off = c.rng.range(-1.5, 1.5) + i * 1.5;
    obstacles.push(ob('plow', l, c.s + 7 + off, variant(c.rng)));
    len = Math.max(len, 7 + off + SPECS.plow.len / 2 + 2);
  });
  return { obstacles, pickups: coinLine(exit, c.s, Math.max(4, Math.floor(len / COIN_SPACING))), len: len + 4, exitLane: exit };
}

/** Big snowballs roll down at you in the lanes next to the free one. Dodge them. */
function snowballsRow(c: Ctx): Row {
  const exit = pickExit(c);
  const blocked = otherLanes(exit);
  const lanes = c.rng.chance(0.4) ? blocked : [c.rng.pick(blocked)];
  const obstacles = lanes.map((l, i) => ({
    ...ob('snowball', l, c.s + 6 + i * 1.2, variant(c.rng)),
    dyn: { dx: 0, ds: 15, trig: 50 },
  }));
  return { obstacles, pickups: coinLine(exit, c.s, 5), len: 11, exitLane: exit };
}

/**
 * A calm stretch with a roadside shop: no obstacles at all, coins lead to the pick-up pad.
 * The shop stands at the kerb, so its pad is in the lane next to it: the left or the right edge lane, never the
 * middle one. A rider already on an edge lane finds the shop on their own side; one in the middle chooses a side.
 * Either way it is at most one lane change away, so it is always reachable.
 */
function shopRow(c: Ctx): Row {
  const lane = c.lane === 0 || c.lane === 2 ? c.lane : c.rng.chance(0.5) ? 0 : 2;
  const len = CFG.orders.shopRowLength;
  const side: -1 | 1 = lane === 0 ? -1 : 1;
  const stop: NewStop = { kind: 'shop', s: c.s + len / 2, lane, side, item: c.rng.int(0, CFG.orders.items - 1), done: false };
  if (c.orderKind && c.orderKind !== 'normal') stop.order = c.orderKind;
  return {
    obstacles: [],
    pickups: coinLine(lane, c.s + 1, Math.floor((len - 2) / COIN_SPACING)),
    stops: [stop],
    len,
    exitLane: lane,
  };
}

const PATTERNS: Record<PatternId, (c: Ctx) => Row> = {
  coins: coinsRow,
  cars: carsRow,
  barriers: barriersRow,
  barrierWall: barrierWallRow,
  arch: archRow,
  ramp: rampRow,
  megaRamp: megaRampRow,
  snowmen: snowmenRow,
  crosswalk: crosswalkRow,
  trucks: trucksRow,
  sleds: sledsRow,
  snowballs: snowballsRow,
  dogs: dogsRow,
  crossCar: crossCarRow,
  plows: plowsRow,
  mixed: mixedRow,
};

/** Pattern unlock distances (m) and relative weights. */
const UNLOCK: Record<PatternId, { from: number; weight: number }> = {
  coins: { from: 0, weight: 2 },
  cars: { from: 0, weight: 5 },
  barriers: { from: 0, weight: 3 },
  barrierWall: { from: 220, weight: 3 },
  arch: { from: 320, weight: 3 },
  mixed: { from: 420, weight: 3 },
  ramp: { from: 520, weight: 3.5 },
  megaRamp: { from: 900, weight: 1.6 },
  snowmen: { from: 650, weight: 2.5 },
  crosswalk: { from: 780, weight: 2.5 },
  trucks: { from: 950, weight: 3 },
  sleds: { from: 700, weight: 2.4 },
  snowballs: { from: 1050, weight: 2.4 },
  dogs: { from: 600, weight: 2.2 },
  crossCar: { from: 880, weight: 2.2 },
  plows: { from: 1150, weight: 2.4 },
};

/** When each order kind starts to appear along the road (m), and how often next to the plain ones. */
export const ORDER_KINDS: readonly { kind: OrderKind; from: number; weight: number }[] = [
  { kind: 'normal', from: 0, weight: 5 },
  { kind: 'fragile', from: 380, weight: 1.5 },
  { kind: 'hot', from: 560, weight: 1.3 },
  { kind: 'bundle', from: 760, weight: 1.3 },
];

export interface TrackRows {
  obstacles: Obstacle[];
  pickups: Pickup[];
  stops: Stop[];
}

/**
 * Endless, deterministic obstacle stream. Rows are generated lazily ahead of
 * the player; consecutive rows always keep a reachable free lane.
 */
let generation = 0;

export class TrackGenerator {
  private rng: Rng;
  /** A stream of its own for the kind of order, so the road itself never depends on it. */
  private orderRng: Rng;
  /** Ids never repeat across runs, so views can safely key their meshes by id. */
  private nextId = ++generation * 1_000_000;
  /** End of the last generated row: the next gap starts here. */
  private cursor: number = CFG.track.firstRow - 22;
  private lane = 1;
  private last: PatternId | null = null;
  private lastWasHeavy = false;
  /** The next row at or beyond this point is a shop row. */
  private shopDueS: number = CFG.orders.firstShop;
  /** The next normal row at or beyond this point carries a power-up in its free lane. */
  private powerDueS: number = CFG.power.first;

  constructor(seed: number) {
    this.rng = new Rng(seed);
    this.orderRng = new Rng(seed ^ 0x6f726465);
  }

  /** Generates rows until the track is built up to `untilS`. */
  fill(untilS: number, expectedSpeed: number): TrackRows {
    const out: TrackRows = { obstacles: [], pickups: [], stops: [] };
    while (this.cursor < untilS) {
      const d = clamp(this.cursor / 3600, 0, 1);
      const gap = this.gapFor(expectedSpeed, d);
      const rowStart = this.cursor + gap;
      const row = this.makeRow(rowStart, expectedSpeed * 1.04, d);
      for (const st of row.stops ?? []) out.stops.push({ ...st, id: this.nextId++ });
      // A power-up floats in the row's free lane (the stretch around a shop stays calm).
      if (!row.stops && rowStart >= this.powerDueS && row.len >= 8) {
        const power = this.rng.weighted(['magnet', 'shield', 'turbo'] as const, [3, 3, 2.2]);
        out.pickups.push({ id: this.nextId++, x: laneX(row.exitLane), y: CFG.power.height, s: rowStart + 2, taken: false, power });
        this.powerDueS = rowStart + Math.max(CFG.power.spawnMin, expectedSpeed * CFG.power.spawnSeconds) + this.rng.range(0, 90);
      }
      for (const o of row.obstacles) out.obstacles.push({ ...o, id: this.nextId++ });
      for (const p of row.pickups) out.pickups.push({ ...p, id: this.nextId++, taken: false });
      // Guide coins through the gap: they lead from the previous free lane to this row's.
      if (row.exitLane !== this.lane || this.rng.chance(0.35)) {
        const n = Math.max(2, Math.floor((gap * 0.6) / COIN_SPACING));
        const g0 = this.cursor + gap * 0.2;
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1);
          const x = laneX(this.lane) * (1 - f) + laneX(row.exitLane) * f;
          out.pickups.push({ id: this.nextId++, x, y: COIN_Y, s: g0 + i * COIN_SPACING, taken: false });
        }
      }
      this.cursor = rowStart + row.len;
      this.lane = row.exitLane;
    }
    return out;
  }

  /** Space (m) between rows: the player needs ~1.1s at the start, ~0.75s late. */
  private gapFor(speed: number, d: number): number {
    const reaction = 1.15 - 0.4 * d;
    const heavy = this.lastWasHeavy ? 1.15 : 1;
    // On ice the bike changes lane slowly: give the rider more room between rows.
    const ice = iceAt(this.cursor) ? CFG.ice.gapMul : 1;
    return Math.max(16, speed * reaction * heavy * ice) + this.rng.range(0, 6);
  }

  /** Jumps the generator ahead (after a hand-built stretch such as the tutorial) so nothing appears at the rider's feet. */
  skipTo(s: number): void {
    this.cursor = Math.max(this.cursor, s);
    this.shopDueS = Math.max(this.shopDueS, s + 140);
    this.powerDueS = Math.max(this.powerDueS, s + 250);
  }

  /** Where the next shop is expected (m): used for the HUD before the shop itself has been generated. */
  get nextShopHint(): number {
    return this.shopDueS + CFG.orders.shopRowLength / 2;
  }

  private makeRow(s: number, v: number, d: number): Row {
    if (s >= this.shopDueS && !touchesTunnel(s - 6, s + CFG.orders.shopRowLength + 6)) {
      const open = ORDER_KINDS.filter((k) => s >= k.from);
      const orderKind = this.orderRng.weighted(open.map((k) => k.kind), open.map((k) => k.weight));
      const row = shopRow({ rng: this.rng, s, lane: this.lane, v, d, orderKind });
      this.last = null;
      this.lastWasHeavy = false;
      const spacing = Math.max(CFG.orders.shopSpacingMin, v * CFG.orders.shopSpacingSeconds);
      this.shopDueS = s + row.len + spacing + this.rng.range(0, 70);
      return row;
    }
    // A mountain ramp flies 10 m high and the tunnel's roof is 6 m: keep them apart.
    const ids = (Object.keys(PATTERNS) as PatternId[]).filter(
      (id) => s >= UNLOCK[id].from && id !== this.last && (id !== 'megaRamp' || !touchesTunnel(s, s + 130)),
    );
    const id = this.rng.weighted(
      ids,
      ids.map((p) => UNLOCK[p].weight),
    );
    this.last = id;
    this.lastWasHeavy = id === 'ramp' || id === 'megaRamp' || id === 'barrierWall' || id === 'arch';
    return PATTERNS[id]({ rng: this.rng, s, lane: this.lane, v, d });
  }
}
