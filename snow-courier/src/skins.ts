/** Rider outfits and machines, bought in the garage with gold collected on runs. */
export interface Skin {
  id: string;
  /** Gold needed to unlock it (0 = owned from the start). */
  price: number;
  vehicle: 'scooter' | 'moto' | 'snowmobile';
  hat: 'pompom' | 'santa' | 'antlers' | 'crown';
  /** Machine body, its darker shade, jacket, jacket shade, helmet (sRGB hex). */
  bike: number;
  bikeDark: number;
  jacket: number;
  jacketShade: number;
  helmet: number;
  /** Only on sale while this seasonal event is on (see events.ts); once bought it is yours for good. */
  event?: 'christmas' | 'newyear';
}

export const SKINS: readonly Skin[] = [
  { id: 'classic', price: 0, vehicle: 'scooter', hat: 'pompom', bike: 0x2fb7a8, bikeDark: 0x1f8f86, jacket: 0xffb938, jacketShade: 0xf29a1e, helmet: 0xe2433f },
  { id: 'night', price: 250, vehicle: 'scooter', hat: 'pompom', bike: 0x3f6fe0, bikeDark: 0x2a4fb0, jacket: 0xf2f5ff, jacketShade: 0xc9d4f0, helmet: 0x2a3f9a },
  { id: 'candy', price: 450, vehicle: 'scooter', hat: 'santa', bike: 0xff6fa8, bikeDark: 0xd9477f, jacket: 0x7fe0b8, jacketShade: 0x4fc79a, helmet: 0xe2433f },
  { id: 'reindeer', price: 650, vehicle: 'scooter', hat: 'antlers', bike: 0xa06a44, bikeDark: 0x7a4d2e, jacket: 0xf4e4c8, jacketShade: 0xdcc6a0, helmet: 0x8a5a3a },
  { id: 'trail', price: 900, vehicle: 'moto', hat: 'pompom', bike: 0xff8a1f, bikeDark: 0xd96a00, jacket: 0x4a7fe0, jacketShade: 0x2f5fb8, helmet: 0xf4f6ff },
  { id: 'snowmobile', price: 1300, vehicle: 'snowmobile', hat: 'santa', bike: 0xe2433f, bikeDark: 0xb02a25, jacket: 0xf4f6ff, jacketShade: 0xd3dcec, helmet: 0xe2433f },
  { id: 'gold', price: 1800, vehicle: 'scooter', hat: 'crown', bike: 0xffc93c, bikeDark: 0xd9a017, jacket: 0x2a2f3c, jacketShade: 0x1b1f29, helmet: 0xe2433f },
  { id: 'frost', price: 2400, vehicle: 'snowmobile', hat: 'antlers', bike: 0x7fd0ff, bikeDark: 0x4ba3e0, jacket: 0xf4f6ff, jacketShade: 0xc9d9f0, helmet: 0x4ba3e0 },
  { id: 'santa', price: 1500, vehicle: 'scooter', hat: 'santa', bike: 0xd9433a, bikeDark: 0xa82d27, jacket: 0xe0443c, jacketShade: 0xb02a25, helmet: 0xf4f6ff, event: 'christmas' },
  { id: 'fireworks', price: 1500, vehicle: 'snowmobile', hat: 'crown', bike: 0x7a4cf0, bikeDark: 0x5230b8, jacket: 0xffc93c, jacketShade: 0xe0a21a, helmet: 0xff5d9a, event: 'newyear' },
  { id: 'sunset', price: 700, vehicle: 'scooter', hat: 'pompom', bike: 0xff7a45, bikeDark: 0xd9552a, jacket: 0x5b3aa0, jacketShade: 0x452a80, helmet: 0xffd34d },
  { id: 'forest', price: 1000, vehicle: 'moto', hat: 'antlers', bike: 0x2f7d4f, bikeDark: 0x1f5a37, jacket: 0xc9a36a, jacketShade: 0xa8824d, helmet: 0x2f7d4f },
  { id: 'arctic', price: 1600, vehicle: 'snowmobile', hat: 'pompom', bike: 0xe8f4ff, bikeDark: 0xb7d3ea, jacket: 0x2a6fd0, jacketShade: 0x1f55a8, helmet: 0xffffff },
  { id: 'berry', price: 550, vehicle: 'scooter', hat: 'santa', bike: 0x8a2a6a, bikeDark: 0x631c4c, jacket: 0xff9ec7, jacketShade: 0xe27aa8, helmet: 0x631c4c },
  { id: 'midnight', price: 2200, vehicle: 'moto', hat: 'crown', bike: 0x1c2233, bikeDark: 0x0f1320, jacket: 0x00e0c0, jacketShade: 0x00a890, helmet: 0x1c2233 },
  { id: 'aurora', price: 3000, vehicle: 'snowmobile', hat: 'crown', bike: 0x35e0a1, bikeDark: 0x1b9f78, jacket: 0x8a5cff, jacketShade: 0x6a3fd8, helmet: 0x35e0a1 },
];
