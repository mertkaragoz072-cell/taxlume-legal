/** Rider outfits, bought in the garage with gold collected on runs. */
export interface Skin {
  id: string;
  /** Gold needed to unlock it (0 = owned from the start). */
  price: number;
  /** Scooter body, its darker shade, jacket, jacket shade, helmet (sRGB hex). */
  bike: number;
  bikeDark: number;
  jacket: number;
  jacketShade: number;
  helmet: number;
}

export const SKINS: readonly Skin[] = [
  { id: 'classic', price: 0, bike: 0x2fb7a8, bikeDark: 0x1f8f86, jacket: 0xffb938, jacketShade: 0xf29a1e, helmet: 0xe2433f },
  { id: 'night', price: 250, bike: 0x3f6fe0, bikeDark: 0x2a4fb0, jacket: 0xf2f5ff, jacketShade: 0xc9d4f0, helmet: 0x2a3f9a },
  { id: 'candy', price: 500, bike: 0xff6fa8, bikeDark: 0xd9477f, jacket: 0x7fe0b8, jacketShade: 0x4fc79a, helmet: 0x8e66d2 },
  { id: 'forest', price: 900, bike: 0x2f9a58, bikeDark: 0x1f7a42, jacket: 0xb5774a, jacketShade: 0x8f5a34, helmet: 0xffc93c },
  { id: 'gold', price: 1500, bike: 0xffc93c, bikeDark: 0xd9a017, jacket: 0x2a2f3c, jacketShade: 0x1b1f29, helmet: 0xe2433f },
];
