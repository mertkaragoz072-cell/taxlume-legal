import { STRINGS } from "../../i18n/strings";
import { t } from "../../i18n/t";
import { collectionCategories, collectionPercent } from "../collection";
import { PROPERTIES } from "../properties";
import { TOWNS } from "../towns";
import { initialState } from "../useEconomy";

const LANGS = Object.keys(STRINGS) as (keyof typeof STRINGS)[];

describe("collection", () => {
  it("counts a brand new town as barely begun", () => {
    const cats = collectionCategories(initialState());
    expect(cats.map((c) => c.id)).toEqual([
      "goods",
      "towns",
      "research",
      "properties",
      "emblems",
      "achievements",
    ]);
    for (const c of cats) {
      expect(c.total).toBeGreaterThan(0);
      expect(c.count).toBeGreaterThanOrEqual(0);
      expect(c.count).toBeLessThanOrEqual(c.total);
    }
    expect(collectionPercent(cats)).toBeLessThan(40);
  });

  it("counts owned properties and towns traded with", () => {
    const state = initialState();
    state.ownedProperties = PROPERTIES.slice(0, 2).map((p) => p.id);
    state.stats = { ...state.stats, townsTradedWith: TOWNS.slice(0, 3).map((x) => x.id) };
    const cats = collectionCategories(state);
    expect(cats.find((c) => c.id === "properties")?.count).toBe(2);
    expect(cats.find((c) => c.id === "towns")?.count).toBe(3);
  });

  it("moves the percentage up as things are collected, and never past 100", () => {
    const state = initialState();
    const before = collectionPercent(collectionCategories(state));
    state.ownedProperties = PROPERTIES.map((p) => p.id);
    const after = collectionPercent(collectionCategories(state));
    expect(after).toBeGreaterThan(before);
    expect(collectionPercent([{ id: "goods", icon: "", nameKey: "", count: 9, total: 3 }])).toBe(100);
    expect(collectionPercent([])).toBe(0);
  });

  it("names every category in every language", () => {
    for (const c of collectionCategories(initialState())) {
      for (const lang of LANGS) expect(t(lang, c.nameKey)).not.toBe(c.nameKey);
    }
  });
});
