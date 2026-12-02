/** Permanent upgrades and companions bought with gold: how they change the run. Pure data + one function. */
export type UpgradeId = 'magnet' | 'turbo' | 'shield' | 'purse';

export interface UpgradeDef {
  id: UpgradeId;
  /** Gold for level 1, 2, …; the length is the maximum level. */
  costs: readonly number[];
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'magnet', costs: [150, 300, 500, 800, 1200] },
  { id: 'turbo', costs: [150, 300, 500, 800, 1200] },
  { id: 'shield', costs: [200, 400, 650, 1000, 1500] },
  { id: 'purse', costs: [250, 500, 800, 1200, 1800] },
];

export type Upgrades = Record<UpgradeId, number>;
export const noUpgrades = (): Upgrades => ({ magnet: 0, turbo: 0, shield: 0, purse: 0 });

export const maxLevel = (id: UpgradeId): number => UPGRADES.find((u) => u.id === id)?.costs.length ?? 0;

/** Gold for the next level of an upgrade, or null when it is maxed. */
export function upgradeCost(id: UpgradeId, level: number): number | null {
  const def = UPGRADES.find((u) => u.id === id);
  return def && level < def.costs.length ? def.costs[level] : null;
}

/** Clamps whatever was stored to valid levels. */
export function cleanUpgrades(raw: Partial<Upgrades> | undefined | null): Upgrades {
  const out = noUpgrades();
  for (const u of UPGRADES) {
    const v = Math.floor(Number(raw?.[u.id]) || 0);
    out[u.id] = Math.max(0, Math.min(u.costs.length, v));
  }
  return out;
}

export type CompanionId = 'dog' | 'reindeer' | 'penguin';

export interface CompanionDef {
  id: CompanionId;
  price: number;
}

export const COMPANIONS: readonly CompanionDef[] = [
  { id: 'dog', price: 400 },
  { id: 'reindeer', price: 800 },
  { id: 'penguin', price: 1400 },
];

/** Everything the simulation reads from upgrades and companions. */
export interface Tune {
  magnetTime: number;
  magnetRadius: number;
  /** Radius (m) of the always-on coin sniffing of the dog; 0 without one. */
  sniffRadius: number;
  turboTime: number;
  /** Seconds of invulnerability after a shield takes a hit. */
  shieldGrace: number;
  /** Hits one shield absorbs. */
  shieldCharges: number;
  tipMul: number;
  orderTimeMul: number;
  /** Starts every run with a shield (the penguin). */
  startShield: boolean;
  /** Gold paid at the end of the run is multiplied by this. */
  goldMul: number;
}

export interface GameOptions {
  upgrades?: Upgrades;
  companion?: CompanionId | null;
}

export function tuneFor(opts: GameOptions = {}): Tune {
  const u = opts.upgrades ?? noUpgrades();
  const c = opts.companion ?? null;
  return {
    magnetTime: 9 + 1.3 * u.magnet,
    magnetRadius: 7.5 + 0.8 * u.magnet,
    sniffRadius: c === 'dog' ? 3.4 : 0,
    turboTime: 5 + 0.7 * u.turbo,
    shieldGrace: 1.2 + 0.2 * u.shield,
    shieldCharges: 1 + (u.shield >= 3 ? 1 : 0) + (u.shield >= 5 ? 1 : 0),
    tipMul: c === 'reindeer' ? 1.25 : 1,
    orderTimeMul: c === 'reindeer' ? 1.2 : 1,
    startShield: c === 'penguin',
    goldMul: 1 + 0.08 * u.purse,
  };
}
