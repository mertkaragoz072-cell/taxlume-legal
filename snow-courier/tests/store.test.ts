import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script shared with the command line tool
import { LANGS, validate } from '../scripts/store-listing.mjs';
import { LOCALES } from '../src/i18n';
import listing from '../release/store-listing.json';

/** The store texts must fit the stores' limits and cover every language the game ships. */
describe('store listing', () => {
  it('fits the App Store and Google Play limits in every language', () => {
    expect(validate(listing)).toEqual([]);
  });

  it('covers every language of the game', () => {
    expect([...LANGS].sort()).toEqual(Object.keys(LOCALES).sort());
  });

  it('does not promise anything the game lacks', () => {
    const outfits = Object.keys(LOCALES.en.s).filter((k) => /^skin\d+$/.test(k)).length;
    expect(outfits).toBeGreaterThanOrEqual(8);
    const en = listing.locales.en.description as string;
    expect(en).toContain('Eight outfits');
    expect(en).toContain('three companions');
    expect(Object.keys(LOCALES.en.s).filter((k) => /^comp\d$/.test(k)).length).toBe(3);
  });
});
