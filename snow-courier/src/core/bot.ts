import { CFG, laneX } from './config';
import { Game } from './game';
import type { GameOptions } from './progression';
import { logOf, type ReplayLog } from './replay';
import { SPECS, isRamp, type Command } from './types';

/**
 * A deliberately simple autopilot. It only looks at what a player can see:
 * the obstacles and coins ahead. It drives the unit tests (is every generated
 * track survivable?) and the `?autoplay` demo mode.
 */
/** A moving obstacle meets the rider at its nominal spot: plan for that, not for where it is now. */
const atS = (o: { s: number; ns?: number }): number => o.ns ?? o.s;
const atX = (o: { x: number; nx?: number }): number => o.nx ?? o.x;

export class Autopilot {
  private jumpedFor = new Set<number>();
  private duckedFor = new Set<number>();

  /** Returns commands to issue this frame. */
  think(g: Game): Command[] {
    const out: Command[] = [];
    const p = g.p;
    const v = Math.max(g.speed, 8);

    // Score each lane: how far can we drive before something solid blocks it?
    const blockedAt = [Infinity, Infinity, Infinity];
    const softCount = [0, 0, 0];
    const coinScore = [0, 0, 0];
    const look = 14 + v * 1.25;
    const prep = 0.3 * v + 3; // a jump / duck needs this much run-up
    for (const o of g.obstacles) {
      const sp = SPECS[o.kind];
      if (!sp.solid && !isRamp(o.kind)) continue;
      if (o.smashed !== undefined) continue;
      const front = atS(o) - sp.len / 2 - (p.s + CFG.player.halfL);
      const back = atS(o) + sp.len / 2 - (p.s - CFG.player.halfL);
      if (back < 0 || front > look) continue;
      if (o.kind === 'arch') continue; // spans every lane, handled by ducking
      if (sp.jumpable) {
        // Fine to enter if there is time to jump, otherwise it blocks the lane.
        softCount[o.lane]++;
        if (front < prep) blockedAt[o.lane] = Math.min(blockedAt[o.lane], Math.max(0, front));
        continue;
      }
      // Cars, trucks, pedestrians and ramps (the bot never tries to use one) block the lane.
      blockedAt[o.lane] = Math.min(blockedAt[o.lane], Math.max(0, front));
    }
    for (const c of g.pickups) {
      if (c.taken) continue;
      const d = c.s - p.s;
      if (d < 0 || d > look) continue;
      for (let l = 0; l < CFG.lane.count; l++) if (Math.abs(c.x - laneX(l)) < 0.2) coinScore[l]++;
    }

    // The drone's bomb is about to land in our lane: leave it if another lane is nearly as open (a hit only slows us down).
    const dr = g.drone;
    const dodge = [0, 0, 0];
    if (dr && dr.phase === 'warn' && dr.warnT < 0.8) dodge[dr.lane] = 150;

    // A shop is waiting and we are empty-handed: head for its pick-up pad (the stretch around it is calm).
    if (!g.order) {
      const shop = g.nextShop;
      if (shop && shop.s - p.s > -2 && shop.s - p.s < look) coinScore[shop.lane] += 60;
    }

    // Pick the lane that stays open longest, tie-break by coins and proximity.
    let best = p.lane;
    let bestVal = -Infinity;
    for (let l = 0; l < CFG.lane.count; l++) {
      const open = Math.min(blockedAt[l], look);
      // Lanes we cross on the way must stay open long enough to cross them.
      let pathOk = true;
      const dir = Math.sign(l - p.lane);
      for (let k = p.lane + dir; dir !== 0 && k !== l + dir; k += dir) {
        const steps = Math.abs(k - p.lane);
        if (blockedAt[k] < 3 + v * 0.2 * steps) pathOk = false;
      }
      if (!pathOk) continue;
      const val =
        open * 10 + coinScore[l] * 2 - softCount[l] * 25 - dodge[l] - Math.abs(l - p.lane) * 8 + (l === p.lane ? 4 : 0);
      if (val > bestVal) {
        bestVal = val;
        best = l;
      }
    }
    // (in a ramp flight a sideways swipe is a trick, so lane changes wait for the landing)
    if (best < p.lane) out.push('left');
    else if (best > p.lane) out.push('right');

    // Timing for jumpable / duckable obstacles in the lane we're in (or entering).
    for (const o of g.obstacles) {
      const sp = SPECS[o.kind];
      if (!sp.jumpable && !sp.duckable) continue;
      if (o.kind !== 'arch' && Math.abs(atX(o) - p.x) > sp.w / 2 + 0.2 && o.lane !== p.lane) continue;
      const front = atS(o) - sp.len / 2 - (p.s + CFG.player.halfL);
      if (front < -sp.len) continue;
      if (sp.jumpable && !this.jumpedFor.has(o.id) && front <= 0.3 * v && front > -0.5) {
        this.jumpedFor.add(o.id);
        out.push('jump');
      }
      if (sp.duckable && !this.duckedFor.has(o.id) && front <= 0.17 * v && front > -sp.len) {
        this.duckedFor.add(o.id);
        out.push('duck');
      }
    }
    if (this.jumpedFor.size > 256) this.jumpedFor.clear();
    if (this.duckedFor.size > 256) this.duckedFor.clear();
    return out;
  }
}

/** Runs a headless game with the autopilot; returns the final state. */
export function simulate(
  g: Game,
  seconds: number,
  opts: { fps?: number } = {},
): { survived: boolean; distance: number; coins: number; time: number; killer: string | null } {
  const bot = new Autopilot();
  const dt = 1 / (opts.fps ?? 60);
  g.start();
  for (let t = 0; t < seconds && g.state === 'playing'; t += dt) {
    for (const c of bot.think(g)) g.command(c);
    g.update(dt);
  }
  return {
    survived: g.state === 'playing',
    distance: g.distance,
    coins: g.coins,
    time: g.time,
    killer: g.killedBy ? g.killedBy.kind : null,
  };
}

/** Test / demo helper: lets the autopilot play and returns the run as a replay log. */
export function recordBotRun(seed: number, seconds: number, opts: GameOptions = {}): { log: ReplayLog; game: Game } {
  const g = new Game(seed, opts);
  const bot = new Autopilot();
  g.start();
  for (let t = 0; t < seconds && g.state === 'playing'; t += 1 / 60) {
    for (const c of bot.think(g)) g.command(c);
    g.update(1 / 60);
  }
  return { log: logOf(g), game: g };
}
