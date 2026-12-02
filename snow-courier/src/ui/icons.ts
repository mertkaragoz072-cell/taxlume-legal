/** Small inline SVG icons for the HUD (no fonts or emoji, so they look the same on every phone). */
const svg = (inner: string): string =>
  `<svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true" focusable="false">${inner}</svg>`;

export const SHOP_ICON = svg(
  `<path d="M3 12 7 4h18l4 8z" fill="#ff5a3d"/><path d="M3 12h26v3a4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-8 0 4 4 0 0 1-2-3z" fill="#fff"/>` +
    `<rect x="5" y="16" width="22" height="12" rx="1.5" fill="#ffd9a0"/><rect x="13" y="19" width="6" height="9" rx="1" fill="#8a5a3a"/>` +
    `<rect x="7" y="19" width="4" height="4" rx=".8" fill="#7ec8ff"/><rect x="21" y="19" width="4" height="4" rx=".8" fill="#7ec8ff"/>`,
);

const ICONS: string[] = [
  // pizza
  svg(
    `<path d="M16 29 4.5 8.5Q16 2.5 27.5 8.5z" fill="#ffc94d"/><path d="M4.5 8.5Q16 2.5 27.5 8.5" fill="none" stroke="#d98a2b" stroke-width="3.2" stroke-linecap="round"/>` +
      `<circle cx="12" cy="12" r="2.3" fill="#d9433a"/><circle cx="19.5" cy="12.5" r="2.3" fill="#d9433a"/><circle cx="15.7" cy="19" r="2.1" fill="#d9433a"/>`,
  ),
  // tea in a tulip glass
  svg(
    `<ellipse cx="16" cy="27" rx="10" ry="2.6" fill="#f4ead2"/><path d="M8.5 8h15c.2 7-1.5 12.5-4.6 16h-5.8C10 20.500 8.300 15 8.500 8z" fill="#c4452b"/>` +
      `<path d="M8.5 8h15" stroke="#fff3d6" stroke-width="2.6" stroke-linecap="round"/><path d="M13 3.5c-1 1.500 1 2.500 0 4M18.500 3c-1 1.500 1 2.500 0 4" fill="none" stroke="#9fb6c9" stroke-width="1.500" stroke-linecap="round"/>`,
  ),
  // cake
  svg(
    `<rect x="5" y="17" width="22" height="10" rx="3" fill="#ff9ac2"/><rect x="8" y="11" width="16" height="7" rx="3" fill="#fff0d9"/><path d="M5 20q2.750 3 5.500 0t5.500 0 5.500 0 5.500 0" fill="none" stroke="#fff" stroke-width="2"/>` +
      `<circle cx="16" cy="9" r="2.600" fill="#d9433a"/><rect x="15.200" y="3.500" width="1.700" height="4" rx=".8" fill="#ffd54d"/>`,
  ),
  // simit (sesame ring)
  svg(
    `<circle cx="16" cy="16" r="9.500" fill="none" stroke="#c9772b" stroke-width="7"/><circle cx="16" cy="16" r="9.500" fill="none" stroke="#e5a65a" stroke-width="2.500" stroke-dasharray="1 3.200" stroke-linecap="round"/>` +
      `<g fill="#fff3d0"><circle cx="16" cy="5" r=".9"/><circle cx="25" cy="10" r=".9"/><circle cx="26" cy="20" r=".9"/><circle cx="18" cy="27" r=".9"/><circle cx="7" cy="23" r=".9"/><circle cx="6" cy="12" r=".9"/></g>`,
  ),
  // gift
  svg(
    `<rect x="5" y="14" width="22" height="14" rx="2" fill="#d9433a"/><rect x="3.500" y="9.500" width="25" height="6" rx="2" fill="#ef5a4f"/><rect x="14" y="9.500" width="4" height="18.500" fill="#ffd54d"/>` +
      `<path d="M16 9.500C12 3 7 6 11 9.500zM16 9.500c4-6.500 9-3.500 5 0z" fill="#ffd54d"/>`,
  ),
];

export const itemIcon = (item: number): string => ICONS[((item % ICONS.length) + ICONS.length) % ICONS.length];

const POWER_ICONS = {
  magnet: svg(
    `<path d="M7 6v10a9 9 0 0 0 18 0V6h-6v10a3 3 0 0 1-6 0V6z" fill="#e0443c"/><rect x="7" y="6" width="6" height="5" fill="#eef1f7"/><rect x="19" y="6" width="6" height="5" fill="#eef1f7"/>`,
  ),
  shield: svg(
    `<path d="M16 3 26 6.500v8.500c0 6.500-4.500 11-10 14C10.500 26 6 21.500 6 15V6.500z" fill="#3f86dc"/><path d="M16 8 21 9.800v5.200c0 3.500-2 6-5 8-3-2-5-4.500-5-8V9.800z" fill="#ffd54d"/>`,
  ),
  turbo: svg(
    `<path d="M18.500 2 7 18h7.500L12.500 30 25 12h-7.500z" fill="#ff9a1a"/><path d="M18.500 2 7 18h7.500L12.500 30 25 12h-7.500z" fill="none" stroke="#fff3b0" stroke-width="1.500" stroke-linejoin="round"/>`,
  ),
};

export const powerIcon = (kind: 'magnet' | 'shield' | 'turbo'): string => POWER_ICONS[kind];

export const TROPHY_ICON = svg(
  `<path d="M9 4h14v7a7 7 0 0 1-14 0z" fill="#ffc92e"/><path d="M9 7H4v2a5 5 0 0 0 5 5M23 7h5v2a5 5 0 0 1-5 5" fill="none" stroke="#e8960c" stroke-width="2.500" stroke-linecap="round"/><rect x="14" y="17" width="4" height="5" fill="#e8960c"/><rect x="9" y="22" width="14" height="5" rx="2" fill="#d58a0a"/>`,
);

export const COIN_ICON = svg(
  `<circle cx="16" cy="16" r="12" fill="#ffc92e" stroke="#d58a0a" stroke-width="3"/><path d="M16 8.500l2.200 5 5.300.4-4 3.500 1.200 5.200-4.700-2.800-4.700 2.800 1.200-5.200-4-3.500 5.300-.4z" fill="#ffe27a"/>`,
);
