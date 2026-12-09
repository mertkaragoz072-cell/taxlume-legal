import { ACHIEVEMENTS } from "./achievements";
import { isEmblemUnlocked, TOWN_EMBLEMS } from "./emblems";
import { isGoodUnlocked } from "./formulas";
import { GOODS } from "./goods";
import { PROPERTIES } from "./properties";
import { RESEARCH_NODES } from "./research";
import { TOWNS } from "./towns";
import { EconomyState } from "./types";

/** Everything in the game that can be collected, counted the same way for the
 * Goals page and for the shareable summary. Goods, towns and research were
 * already shown there; properties, emblems and achievements were scattered over
 * other screens, so a player could not see how much of the game they had. */
export type CollectionCategoryId = "goods" | "towns" | "research" | "properties" | "emblems" | "achievements";

export interface CollectionCategory {
  id: CollectionCategoryId;
  icon: string;
  nameKey: string;
  count: number;
  total: number;
}

export function collectionCategories(state: EconomyState): CollectionCategory[] {
  return [
    {
      id: "goods",
      icon: "📦",
      nameKey: "collection.goods",
      count: GOODS.filter((g) => isGoodUnlocked(g, state)).length,
      total: GOODS.length,
    },
    {
      id: "towns",
      icon: "🗺️",
      nameKey: "collection.towns",
      count: TOWNS.filter((tn) => state.stats.townsTradedWith.includes(tn.id)).length,
      total: TOWNS.length,
    },
    {
      id: "research",
      icon: "🔬",
      nameKey: "collection.research",
      count: state.researched.length,
      total: RESEARCH_NODES.length,
    },
    {
      id: "properties",
      icon: "🏠",
      nameKey: "collection.properties",
      count: PROPERTIES.filter((p) => state.ownedProperties.includes(p.id)).length,
      total: PROPERTIES.length,
    },
    {
      id: "emblems",
      icon: "🏅",
      nameKey: "collection.emblems",
      count: TOWN_EMBLEMS.filter((e) => isEmblemUnlocked(e.id, state)).length,
      total: TOWN_EMBLEMS.length,
    },
    {
      id: "achievements",
      icon: "🏆",
      nameKey: "collection.achievements",
      count: Math.min(state.unlockedAchievements.length, ACHIEVEMENTS.length),
      total: ACHIEVEMENTS.length,
    },
  ];
}

/** Whole-number share of the whole collection, 0 to 100. Rounded down so 100
 * means the last item is really in. */
export function collectionPercent(categories: CollectionCategory[]): number {
  const total = categories.reduce((n, c) => n + c.total, 0);
  if (total <= 0) return 0;
  const count = categories.reduce((n, c) => n + Math.min(c.count, c.total), 0);
  return Math.floor((count / total) * 100);
}
