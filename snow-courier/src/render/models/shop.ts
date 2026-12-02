import * as THREE from 'three';
import { GeoBuilder } from '../geom';
import { PAL } from '../palette';
import { LAYOUT } from '../layout';
import { pineTree } from './props';

const SNOW = PAL.snow;

const AWNINGS = [0xe0443c, 0x2f8fd0, 0x2faa6a, 0xf0a030, 0x8e66d2];

/**
 * A little Christmas-market stall on the pavement. Built facing -X (the road, for a shop on the
 * right); the view turns it round for the left side. Origin: ground, centre of the stall.
 */
export function stallGeometry(variant: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const g = b.g;
  const awn = AWNINGS[variant % AWNINGS.length];
  b.groundAO = 0.15;
  // Platform, back and side walls
  b.rbox(2.6, 0.18, 3.8, 0.05, 0, 0.09, 0, PAL.woodDark);
  b.rbox(0.2, 2.7, 3.6, 0.05, 1.0, 1.5, 0, 0xb5503a);
  for (const sz of [-1, 1]) b.rbox(2.2, 2.7, 0.2, 0.05, 0.1, 1.5, sz * 1.7, 0xf4e6c8);
  // Counter with a snowy top and goods on it
  b.rbox(0.8, 1.0, 3.4, 0.06, -0.85, 0.7, 0, PAL.wood);
  b.rbox(1.0, 0.1, 3.6, 0.04, -0.9, 1.25, 0, 0xd9a86a);
  b.rbox(1.05, 0.08, 3.65, 0.04, -0.9, 1.33, 0, SNOW, { ao: 0, noGround: true });
  const goods = [0xd9433a, 0xffd54d, 0x2f8f4e, 0xf28a30, 0xff9ac2, 0x3f86dc];
  for (let i = 0; i < 6; i++) {
    const z = -1.35 + i * 0.54;
    if (i % 2) b.cyl(0.14, 0.14, 0.3, -0.9, 1.52, z, goods[i], { seg: 8 });
    else b.rbox(0.3, 0.26, 0.3, 0.06, -0.9, 1.5, z, goods[i]);
  }
  // Striped awning (sloping down towards the road) with snow on top
  const n = 8;
  const w = 3.9 / n;
  for (let i = 0; i < n; i++) {
    b.box(3.0, 0.1, w + 0.01, -0.55, 2.82, -1.95 + w * (i + 0.5), i % 2 ? 0xfbfdff : awn, { rz: 0.2, ao: 0.1, noGround: true });
  }
  b.rbox(3.1, 0.16, 4.0, 0.07, -0.55, 3.0, 0, SNOW, { rz: 0.2, ao: 0, noGround: true });
  // Sign board over the awning, glowing trim
  b.rbox(0.16, 0.8, 3.2, 0.05, 0.9, 3.55, 0, awn);
  g.box(0.06, 0.12, 3.0, 0.8, 3.15, 0, 0xffe27a);
  // Hanging lanterns + fairy lights along the awning's lower edge
  for (const sz of [-1.45, 1.45]) {
    b.wire({ x: -1.95, y: 2.66, z: sz }, { x: -1.95, y: 2.35, z: sz }, 0.03, 0x2a2f3a);
    g.sphere(0.14, -1.95, 2.25, sz, 0xffd77a, { seg: 8 });
  }
  for (let i = 0; i < 9; i++) g.gem(0.07, -2.0, 2.58, -1.8 + i * 0.45, PAL.lights[i % PAL.lights.length]);
  // A small decorated tree beside the stall
  b.place(0.2, 0, 2.55, 0, 0.5, () => pineTree(b, g, 1, true, 0.4));
  return b.build();
}

/** Whole-meal icons that float above stalls and customers. Built facing +Z, about 1.1 across. */
export function itemGeometry(item: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const g = b.g;
  b.groundAO = 0;
  const flat = (o: object = {}): object => ({ rx: Math.PI / 2, ao: 0, noGround: true, ...o });
  switch (item % 5) {
    case 0: {
      // Pizza
      b.cyl(0.56, 0.56, 0.1, 0, 0, 0, 0xe9b45f, flat({ seg: 20 }) as never);
      b.cyl(0.46, 0.46, 0.12, 0, 0, 0.01, 0xd9432f, flat({ seg: 20 }) as never);
      b.cyl(0.41, 0.41, 0.12, 0, 0, 0.02, 0xffd35a, flat({ seg: 20 }) as never);
      for (const [x, y] of [[0.18, 0.16], [-0.2, 0.12], [0.02, -0.2], [-0.24, -0.16], [0.26, -0.1], [0.0, 0.3]]) {
        b.cyl(0.1, 0.1, 0.12, x, y, 0.07, 0xb02a20, flat({ seg: 10 }) as never);
      }
      for (const [x, y] of [[0.1, -0.02], [-0.1, -0.02], [0.3, 0.1]]) b.sphere(0.04, x, y, 0.1, 0x2f8f4e, { seg: 5, ao: 0, noGround: true });
      break;
    }
    case 1: {
      // Tea in a tulip glass on a saucer, with steam
      b.cyl(0.55, 0.55, 0.06, 0, -0.32, 0, 0xf4ead2, { seg: 16, ao: 0, noGround: true });
      b.cyl(0.27, 0.19, 0.62, 0, 0.0, 0, 0xc4452b, { seg: 12, ao: 0.1, noGround: true });
      b.cyl(0.3, 0.27, 0.07, 0, 0.3, 0, 0xfff1d6, { seg: 12, ao: 0, noGround: true });
      b.cyl(0.07, 0.19, 0.09, 0, -0.27, 0, 0xf4ead2, { seg: 8, ao: 0, noGround: true });
      b.wire({ x: 0.15, y: 0.28, z: 0 }, { x: 0.38, y: 0.62, z: 0 }, 0.025, 0xc3cad6);
      for (const [x, y] of [[-0.08, 0.55], [0.06, 0.78], [-0.04, 1.0]]) b.sphere(0.09 + y * 0.03, x, y, 0, 0xffffff, { seg: 6, ao: 0, noGround: true });
      break;
    }
    case 2: {
      // Layer cake with a candle
      b.cyl(0.56, 0.56, 0.3, 0, -0.2, 0, 0xff9ac2, { seg: 16, ao: 0.15, noGround: true });
      b.cyl(0.57, 0.57, 0.05, 0, -0.07, 0, 0xffffff, { seg: 16, ao: 0, noGround: true });
      b.cyl(0.4, 0.4, 0.28, 0, 0.1, 0, 0xfff0d9, { seg: 16, ao: 0.1, noGround: true });
      b.cyl(0.41, 0.41, 0.05, 0, 0.23, 0, 0xff9ac2, { seg: 16, ao: 0, noGround: true });
      b.sphere(0.1, 0.12, 0.33, 0, 0xd9433a, { seg: 7, ao: 0, noGround: true });
      b.cyl(0.035, 0.035, 0.26, -0.1, 0.4, 0, 0xffd54d, { seg: 6, ao: 0, noGround: true });
      g.gem(0.07, -0.1, 0.6, 0, 0xffb12e);
      break;
    }
    case 3: {
      // Simit (sesame ring)
      b.torus(0.4, 0.17, 0, 0, 0, 0xd08a38, { ao: 0.1, noGround: true });
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        b.gem(0.04, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.17, 0xfff3d0);
      }
      break;
    }
    default: {
      // Gift
      b.rbox(0.78, 0.7, 0.78, 0.07, 0, -0.1, 0, 0xd9433a, { noGround: true });
      b.box(0.82, 0.12, 0.2, 0, -0.1, 0, 0xffd54d, { ao: 0, noGround: true });
      b.box(0.2, 0.74, 0.82, 0, -0.1, 0, 0xffd54d, { ao: 0, noGround: true });
      b.rbox(0.86, 0.16, 0.86, 0.05, 0, 0.3, 0, 0xef5a4f, { noGround: true });
      b.sphere(0.13, -0.14, 0.46, 0, 0xffd54d, { sx: 1.3, sy: 0.8, seg: 7, ao: 0, noGround: true });
      b.sphere(0.13, 0.14, 0.46, 0, 0xffd54d, { sx: 1.3, sy: 0.8, seg: 7, ao: 0, noGround: true });
    }
  }
  return b.build();
}

/** The little customer waiting at the kerb: body and the waving arm (its pivot is the shoulder). */
export function customerGeometry(variant: number): { body: THREE.BufferGeometry; arm: THREE.BufferGeometry } {
  const b = new GeoBuilder();
  b.groundAO = 0.1;
  const coat = [0xff7a3d, 0x3f9ad9, 0x8e66d2, 0x2faa6a][variant % 4];
  const hat = [0xffd54d, 0xe0443c, 0xffffff, 0xff9ac2][variant % 4];
  for (const sx of [-1, 1]) b.rbox(0.22, 0.24, 0.34, 0.07, sx * 0.17, 0.12, 0.03, 0x5a3b2c);
  b.cone(0.5, 1.0, 0, 0.72, 0, coat, { seg: 12, ao: 0.2 });
  b.sphere(0.36, 0, 1.12, 0, coat, { sy: 0.85, seg: 12, ao: 0.1 });
  b.torus(0.22, 0.08, 0, 1.38, 0.02, 0xffffff, { rx: Math.PI / 2, ao: 0 });
  b.sphere(0.3, 0, 1.66, 0.02, 0xffcba0, { seg: 14 });
  for (const sx of [-1, 1]) {
    b.sphere(0.05, sx * 0.11, 1.7, 0.27, 0x2a2230, { sy: 1.3, seg: 6, ao: 0 });
    b.sphere(0.06, sx * 0.2, 1.58, 0.22, 0xff9a8a, { sz: 0.5, seg: 6, ao: 0 });
  }
  b.torus(0.07, 0.02, 0, 1.58, 0.29, 0xd9433a, { ao: 0, noGround: true }); // wide-open smile
  b.sphere(0.34, 0, 1.84, 0, hat, { sy: 0.8, seg: 12, ao: 0 });
  b.torus(0.3, 0.07, 0, 1.76, 0, 0xffffff, { rx: Math.PI / 2, ao: 0 });
  b.sphere(0.1, 0, 2.13, 0, 0xffffff, { seg: 7, ao: 0 });
  b.limb(0.08, { x: -0.36, y: 1.05, z: 0.02 }, { x: -0.45, y: 0.62, z: 0.12 }, coat, { ao: 0 });
  b.sphere(0.09, -0.45, 0.58, 0.13, 0x3a3f4d, { seg: 6, ao: 0 });

  const a = new GeoBuilder();
  a.groundAO = 0;
  // Raised arm: drawn relative to the shoulder so the pivot is at the origin.
  a.limb(0.08, { x: 0, y: 0, z: 0 }, { x: 0.22, y: 0.5, z: 0.06 }, coat, { ao: 0 });
  a.sphere(0.1, 0.23, 0.55, 0.06, 0x3a3f4d, { seg: 6, ao: 0 });
  return { body: b.build(), arm: a.build() };
}

/** The shopkeeper behind the counter: a chef's hat, a white coat and a red apron. The arm (pivot: the shoulder) is raised to hand the order over. */
export function vendorGeometry(variant: number): { body: THREE.BufferGeometry; arm: THREE.BufferGeometry } {
  const b = new GeoBuilder();
  b.groundAO = 0.1;
  const coat = 0xfdf3df;
  const apron = [0xd9433a, 0x2f8fd0, 0x2faa6a, 0xf0a030][variant % 4];
  b.cone(0.5, 1.0, 0, 0.72, 0, coat, { seg: 12, ao: 0.15 });
  b.sphere(0.36, 0, 1.12, 0, coat, { sy: 0.85, seg: 12, ao: 0.1 });
  b.rbox(0.36, 0.62, 0.05, 0.02, 0, 0.82, 0.3, apron, { ao: 0, noGround: true });
  b.rbox(0.2, 0.2, 0.04, 0.02, 0, 0.62, 0.34, apron, { ao: 0, noGround: true });
  b.torus(0.2, 0.07, 0, 1.38, 0.02, 0xd9433a, { rx: Math.PI / 2, ao: 0 }); // neckerchief
  b.sphere(0.3, 0, 1.66, 0.02, 0xffcba0, { seg: 14 });
  for (const sx of [-1, 1]) {
    b.sphere(0.05, sx * 0.11, 1.7, 0.27, 0x2a2230, { sy: 1.3, seg: 6, ao: 0 });
    b.sphere(0.06, sx * 0.2, 1.58, 0.22, 0xff9a8a, { sz: 0.5, seg: 6, ao: 0 });
    b.sphere(0.055, sx * 0.07, 1.54, 0.3, 0x5a3b2c, { sx: 1.5, sy: 0.7, seg: 6, ao: 0 }); // moustache
  }
  b.torus(0.07, 0.02, 0, 1.58, 0.29, 0xd9433a, { ao: 0, noGround: true });
  // chef's hat: a band, a tall puffed top
  b.cyl(0.3, 0.3, 0.2, 0, 1.9, 0, 0xffffff, { seg: 12, ao: 0 });
  b.sphere(0.4, 0, 2.18, 0, 0xffffff, { sy: 0.8, seg: 12, ao: 0.05 });
  b.limb(0.08, { x: -0.36, y: 1.05, z: 0.02 }, { x: -0.45, y: 0.62, z: 0.12 }, coat, { ao: 0 });
  b.sphere(0.09, -0.45, 0.58, 0.13, 0xffcba0, { seg: 6, ao: 0 });

  const a = new GeoBuilder();
  a.groundAO = 0;
  a.limb(0.08, { x: 0, y: 0, z: 0 }, { x: 0.22, y: 0.5, z: 0.06 }, coat, { ao: 0 });
  a.sphere(0.1, 0.23, 0.55, 0.06, 0xffcba0, { seg: 6, ao: 0 });
  return { body: b.build(), arm: a.build() };
}

/** A takeaway parcel: a cream carton with a red band and a bow. About 0.4 across, built around its centre. */
export function parcelGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.groundAO = 0;
  b.rbox(0.44, 0.34, 0.34, 0.06, 0, 0, 0, 0xfdf3df, { ao: 0.08, noGround: true });
  b.box(0.46, 0.07, 0.36, 0, 0, 0, 0xd9433a, { ao: 0, noGround: true });
  b.box(0.07, 0.36, 0.36, 0, 0, 0, 0xd9433a, { ao: 0, noGround: true });
  for (const sx of [-1, 1]) b.sphere(0.06, sx * 0.07, 0.2, 0, 0xd9433a, { sx: 1.3, sy: 0.8, seg: 6, ao: 0, noGround: true });
  return b.build();
}

/** Flat glowing ring + forward chevrons, lying on the road. Origin at the pad centre. */
export function padGeometry(color: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const g = b.g;
  g.add(new THREE.RingGeometry(1.05, 1.4, 36), color, 0, 0.05, 0, { rx: -Math.PI / 2, ao: 0, noGround: true });
  g.add(new THREE.RingGeometry(0.62, 0.72, 30), color, 0, 0.05, 0, { rx: -Math.PI / 2, ao: 0, noGround: true });
  for (const z of [-0.2, 0.3]) {
    const s = new THREE.Shape();
    s.moveTo(-0.45, -0.18);
    s.lineTo(0, 0.2);
    s.lineTo(0.45, -0.18);
    s.lineTo(0.45, -0.38);
    s.lineTo(0, 0.0);
    s.lineTo(-0.45, -0.38);
    s.closePath();
    g.add(new THREE.ShapeGeometry(s), color, 0, 0.05, z, { rx: -Math.PI / 2, ao: 0, noGround: true });
  }
  return b.build();
}

/** Light pillar: a tall open cylinder fading out towards the sky. Additive, so it reads as light. */
export function beamGeometry(color: number, radius = 1.1, height = 16): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius * 1.05, height, 20, 6, true);
  geo.translate(0, height / 2, 0);
  const c = new THREE.Color(color);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / height;
    // Fade in from the ground (so a customer standing inside the pillar is not veiled) and out towards the sky.
    const a = Math.pow(1 - t, 1.4) * 0.55 * Math.min(1, 0.12 + t / 0.2);
    col.set([c.r, c.g, c.b, a], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return geo;
}

// Normal (not additive) blending: additive light turns white against the bright winter sky and loses its colour.
export const beamMaterial = new THREE.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
});

/** A bright band right across the road marking where the customer takes the order. */
export function deliveryStripGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const half = LAYOUT.road;
  const c = 0x35e08a;
  b.decal([[-half, -0.9], [half, -0.9], [half, 0.9], [-half, 0.9]], 0.055, c, [0.34, 0.34, 0.34, 0.34]);
  b.decal([[-half, -0.9], [half, -0.9], [half, -0.7], [-half, -0.7]], 0.056, 0xffffff, [0.7, 0.7, 0.7, 0.7]);
  b.decal([[-half, 0.7], [half, 0.7], [half, 0.9], [-half, 0.9]], 0.056, 0xffffff, [0.7, 0.7, 0.7, 0.7]);
  return b.build();
}
