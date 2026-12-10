import { pendingOf, planImprovement } from "./construction";
import { computeNetWorth, researchCost } from "./formulas";
import { PROPERTIES } from "./properties";
import { RESEARCH_NODES } from "./research";
import { townRankIcon, townRankNameKey, townRankThreshold } from "./townRanks";
import { EconomyState } from "./types";
import { UPGRADES, upgradeCost } from "./upgrades";

/** The one thing worth doing next, so the player always has something to aim
 * at and a reason to spend what they earn. */
export interface NextGoal {
  kind: "property" | "upgrade" | "research" | "rank";
  icon: string;
  /** i18n key of the thing's name (an improvement) or of the rank's name */
  nameKey: string;
  /** what it costs, or the net worth the rank needs */
  target: number;
  /** what the player has towards it: cash for a purchase, net worth for a rank */
  have: number;
  /** have / target, 0..1 */
  progress: number;
  /** true when one tap on the right tab buys it now */
  affordable: boolean;
  /** where to send the player */
  screen: "town" | "research";
  /** rank goals only */
  rankIcon?: string;
}

/** A purchase further away than this many times the cash on hand is no goal at
 * all, just a number — the rank is the better target then. */
const REACHABLE_FACTOR = 6;
/** A rank this close is always the thing to chase. */
const RANK_ALMOST_THERE = 0.85;

interface PurchaseOption {
  kind: "property" | "upgrade" | "research";
  id: string;
  icon: string;
  nameKey: string;
  target: number;
  screen: "town" | "research";
}

function cheapestPurchase(state: EconomyState): NextGoal | null {
  const options: PurchaseOption[] = [];

  if (!pendingOf(state, "property")) {
    for (const p of PROPERTIES) {
      if (state.ownedProperties.includes(p.id)) continue;
      options.push({
        kind: "property",
        id: p.id,
        icon: p.icon,
        nameKey: p.nameKey,
        target: p.cost,
        screen: "town",
      });
    }
  }
  if (!pendingOf(state, "upgrade")) {
    for (const u of UPGRADES) {
      const level = state.upgrades[u.id];
      if (level >= u.maxLevel) continue;
      options.push({
        kind: "upgrade",
        id: u.id,
        icon: u.icon,
        nameKey: u.nameKey,
        target: upgradeCost(u, level),
        screen: "town",
      });
    }
  }
  if (!pendingOf(state, "research")) {
    for (const n of RESEARCH_NODES) {
      if (state.researched.includes(n.id)) continue;
      if (n.requires && !state.researched.includes(n.requires)) continue;
      if (n.requiresRank !== undefined && state.townRankIndex < n.requiresRank) continue;
      options.push({
        kind: "research",
        id: n.id,
        icon: n.icon,
        nameKey: n.nameKey,
        target: researchCost(state, n),
        screen: "research",
      });
    }
  }
  if (options.length === 0) return null;
  options.sort((a, b) => a.target - b.target);
  const best = options[0];
  const have = state.cash;
  return {
    kind: best.kind,
    icon: best.icon,
    nameKey: best.nameKey,
    target: best.target,
    have,
    progress: Math.min(1, have / best.target),
    affordable: planImprovement(state, best.kind, best.id) !== null,
    screen: best.screen,
  };
}

function rankGoal(state: EconomyState): NextGoal {
  const nextIndex = state.townRankIndex + 1;
  const target = townRankThreshold(nextIndex);
  const have = computeNetWorth(state);
  return {
    kind: "rank",
    icon: townRankIcon(nextIndex),
    rankIcon: townRankIcon(nextIndex),
    nameKey: townRankNameKey(nextIndex),
    target,
    have,
    progress: Math.max(0, Math.min(1, have / target)),
    affordable: false,
    screen: "town",
  };
}

/** Picks what to point the player at: a rank that is nearly won, otherwise the
 * cheapest thing they could buy (so there is always something to spend on),
 * otherwise the rank. */
export function nextGoal(state: EconomyState): NextGoal {
  const rank = rankGoal(state);
  if (rank.progress >= RANK_ALMOST_THERE) return rank;
  const buy = cheapestPurchase(state);
  if (buy && (buy.affordable || buy.target <= Math.max(state.cash, 1) * REACHABLE_FACTOR)) return buy;
  return rank;
}
