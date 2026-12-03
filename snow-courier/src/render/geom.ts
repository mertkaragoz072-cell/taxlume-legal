import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type Col = THREE.ColorRepresentation;

export interface PartOpts {
  /** RoundedBox smoothness: 1 = cheap (108 tris), 2 = hero parts (300 tris). */
  rseg?: number;
  /** Rotation in radians (applied before translation, XYZ order). */
  rx?: number;
  ry?: number;
  rz?: number;
  /** Strength (0..1) of the baked "darker at the bottom" gradient. */
  ao?: number;
  /** Extra non-uniform scale applied after the shape is built. */
  sx?: number;
  sy?: number;
  sz?: number;
  /** Skip the baked ground-contact darkening. */
  noGround?: boolean;
  /** Opacity for the vertex-colour alpha channel (shadow decals). */
  alpha?: number;
}

const tmpMat = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpCol = new THREE.Color();
const tmpCol2 = new THREE.Color();

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Collects many small primitives into ONE vertex-coloured BufferGeometry.
 * Everything in the world is built this way so a whole street chunk, a car or
 * the rider costs only a handful of draw calls on a phone.
 *
 * Colour is baked per vertex with a cheap fake ambient occlusion (darker near
 * the bottom of every part and near the ground), which gives the soft
 * "toy-like" shading of premium cartoon games without any extra textures.
 */
export class GeoBuilder {
  private ownParts: THREE.BufferGeometry[] = [];
  /** Current transform applied to every part (see `place`). */
  private ownBase = new THREE.Matrix4();
  /** Ground-contact darkening strength; 0 disables. */
  groundAO = 0.22;
  /**
   * When above 0, every part gets texture coordinates projected from its position (box mapping, `uvScale` texture
   * repeats per metre) so a textured wall material (brick, clapboard) can be laid over it.
   */
  uvScale = 0;
  /**
   * The glow channel: parts added through `b.g` land in the SAME geometry but with
   * alpha 0, which the material renders as unlit emissive colour (lamps, bulbs).
   * It shares the owner's transform stack, so `place()` moves lit and glowing parts together.
   */
  readonly g: GeoBuilder;

  constructor(
    private readonly glow = false,
    private readonly owner: GeoBuilder | null = null,
  ) {
    this.g = glow ? this : new GeoBuilder(true, this);
  }

  private get parts(): THREE.BufferGeometry[] {
    return this.owner ? this.owner.ownParts : this.ownParts;
  }

  private set parts(v: THREE.BufferGeometry[]) {
    if (this.owner) this.owner.ownParts = v;
    else this.ownParts = v;
  }

  private get base(): THREE.Matrix4 {
    return this.owner ? this.owner.ownBase : this.ownBase;
  }

  get triangleCount(): number {
    let n = 0;
    for (const p of this.parts) n += (p.index ? p.index.count : p.attributes.position.count) / 3;
    return n;
  }

  add(geo: THREE.BufferGeometry, color: Col, x = 0, y = 0, z = 0, o: PartOpts = {}): this {
    let g = geo;
    if (!g.index) g = mergeVertices(g);
    else g = g.clone();
    if (g.attributes.uv === undefined) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    g.deleteAttribute('tangent');
    tmpEuler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(x, y, z);
    tmpScale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    tmpMat.premultiply(this.base);
    g.applyMatrix4(tmpMat);
    if (this.uvScale > 0) {
      const nrm = g.attributes.normal;
      const uv = g.attributes.uv;
      const ps = g.attributes.position;
      for (let i = 0; i < ps.count; i++) {
        const ax = Math.abs(nrm.getX(i));
        const ay = Math.abs(nrm.getY(i));
        const az = Math.abs(nrm.getZ(i));
        let u: number;
        let v: number;
        if (ax >= ay && ax >= az) {
          u = ps.getZ(i);
          v = ps.getY(i);
        } else if (az >= ay) {
          u = ps.getX(i);
          v = ps.getY(i);
        } else {
          u = ps.getX(i);
          v = ps.getZ(i);
        }
        uv.setXY(i, u * this.uvScale, v * this.uvScale);
      }
      uv.needsUpdate = true;
    }

    // Bake colour (+ AO) per vertex. RGBA so decals can carry opacity.
    const pos = g.attributes.position;
    const n = pos.count;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const yy = pos.getY(i);
      if (yy < minY) minY = yy;
      if (yy > maxY) maxY = yy;
    }
    const ao = o.ao ?? 0.22;
    const span = Math.max(0.001, Math.min(2.2, maxY - minY));
    tmpCol.set(color);
    const rgba = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const yy = pos.getY(i);
      let f = this.glow ? 1 : 1 - ao * (1 - smooth(0, 1, (yy - minY) / span));
      if (!this.glow && !o.noGround && this.groundAO > 0) f *= 1 - this.groundAO * (1 - smooth(0, 0.9, yy));
      tmpCol2.copy(tmpCol).multiplyScalar(f);
      rgba[i * 4] = tmpCol2.r;
      rgba[i * 4 + 1] = tmpCol2.g;
      rgba[i * 4 + 2] = tmpCol2.b;
      rgba[i * 4 + 3] = o.alpha ?? (this.glow ? 0 : 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    this.parts.push(g);
    return this;
  }

  /** Axis-aligned box centred at (x, y, z). */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: Col, o?: PartOpts): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, o);
  }

  /** Rounded box: the workhorse of the chubby cartoon look. */
  rbox(w: number, h: number, d: number, r: number, x: number, y: number, z: number, color: Col, o?: PartOpts): this {
    const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    // Thin boards and tiny radii read as sharp boxes anyway: 12 triangles instead of 108.
    if (rr < 0.035 || Math.min(w, h, d) < 0.15) return this.box(w, h, d, x, y, z, color, o);
    return this.add(new RoundedBoxGeometry(w, h, d, o?.rseg ?? 1, rr), color, x, y, z, o);
  }

  cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, color: Col, o?: PartOpts & { seg?: number }): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, o?.seg ?? 10, 1), color, x, y, z, o);
  }

  cone(r: number, h: number, x: number, y: number, z: number, color: Col, o?: PartOpts & { seg?: number }): this {
    return this.add(new THREE.ConeGeometry(r, h, o?.seg ?? 9, 1), color, x, y, z, o);
  }

  sphere(r: number, x: number, y: number, z: number, color: Col, o?: PartOpts & { seg?: number; fine?: boolean }): this {
    const want = o?.seg ?? 12;
    // small spheres get fewer segments unless `fine` (a mitten seen from a hand's length away must not be an octagon)
    const s = o?.fine ? want : Math.min(want, Math.max(5, Math.round(5 + r * 14)));
    return this.add(new THREE.SphereGeometry(r, s, Math.max(4, Math.round(s * 0.65))), color, x, y, z, o);
  }

  /** Tiny glowing bulb: an octahedron is only 8 triangles. */
  gem(r: number, x: number, y: number, z: number, color: Col, o?: PartOpts): this {
    return this.add(new THREE.OctahedronGeometry(r, 0), color, x, y, z, { ao: 0, noGround: true, ...o });
  }

  /** Thin straight wire / rope between two points (a stretched box: 12 triangles). */
  wire(a: THREE.Vector3Like, b: THREE.Vector3Like, thick: number, color: Col, o?: PartOpts): this {
    const A = new THREE.Vector3(a.x, a.y, a.z);
    const B = new THREE.Vector3(b.x, b.y, b.z);
    const dir = B.clone().sub(A);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    const mid = A.add(B).multiplyScalar(0.5);
    return this.add(new THREE.BoxGeometry(thick, len, thick), color, mid.x, mid.y, mid.z, { ao: 0, noGround: true, ...o, rx: e.x, ry: e.y, rz: e.z });
  }

  capsule(r: number, len: number, x: number, y: number, z: number, color: Col, o?: PartOpts): this {
    return this.add(new THREE.CapsuleGeometry(r, len, 3, 8), color, x, y, z, o);
  }

  torus(r: number, tube: number, x: number, y: number, z: number, color: Col, o?: PartOpts): this {
    return this.add(new THREE.TorusGeometry(r, tube, 5, r < 0.2 ? 10 : 16), color, x, y, z, o);
  }

  /** Flat quad on the XZ plane (decals), facing up. */
  plane(w: number, d: number, x: number, y: number, z: number, color: Col, o?: PartOpts): this {
    return this.add(new THREE.PlaneGeometry(w, d), color, x, y, z, { rx: -Math.PI / 2, ao: 0, noGround: true, ...o });
  }

  /** Triangular prism (gable roof): ridge along Z, base width w, height h, length d. */
  gable(w: number, h: number, d: number, x: number, y: number, z: number, color: Col, o?: PartOpts): this {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return this.add(g, color, x, y, z, o);
  }

  /** A soft pool of light on the ground: an ellipse that is `alpha` at its centre and fades to nothing at the edge. */
  pool(x: number, z: number, rx: number, rz: number, color: Col, alpha: number, y = 0.06, segs = 12): this {
    const pts: [number, number][] = [[x, z]];
    const al = [alpha];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([x + Math.cos(a) * rx, z + Math.sin(a) * rz]);
      al.push(0);
    }
    return this.decal(pts, y, color, al);
  }

  /** Arbitrary convex quad / polygon on the ground with per-vertex alpha. */
  decal(points: [number, number][], y: number, color: Col, alphas: number[]): this {
    const n = points.length;
    const positions: number[] = [];
    const colors: number[] = [];
    tmpCol.set(color);
    for (let i = 0; i < n; i++) {
      positions.push(points[i][0], y, points[i][1]);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b, alphas[i]);
    }
    const idx: number[] = [];
    for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    g.setIndex(idx);
    this.parts.push(g);
    return this;
  }

  /**
   * Runs `fn` with every part it adds moved / rotated / scaled as a group.
   * Lets one prefab function (a car, a lamp post, a tree) be stamped anywhere.
   */
  place(x: number, y: number, z: number, ry: number, scale: number, fn: (b: GeoBuilder) => void): this {
    const saved = this.base.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
      new THREE.Vector3(scale, scale, scale),
    );
    this.base.multiply(m);
    fn(this);
    this.base.copy(saved);
    return this;
  }

  /** Capsule limb between two points (arms, legs, cane...). */
  limb(r: number, a: THREE.Vector3Like, b: THREE.Vector3Like, color: Col, o?: PartOpts & { seg?: number }): this {
    const A = new THREE.Vector3(a.x, a.y, a.z);
    const B = new THREE.Vector3(b.x, b.y, b.z);
    const dir = B.clone().sub(A);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    const mid = A.add(B).multiplyScalar(0.5);
    return this.add(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), o?.seg ? 4 : 2, o?.seg ?? 6), color, mid.x, mid.y, mid.z, {
      ...o,
      rx: e.x,
      ry: e.y,
      rz: e.z,
    });
  }

  /** Appends an already-built vertex-coloured geometry (from another builder). */
  addPrebuilt(geo: THREE.BufferGeometry): this {
    const g = geo.clone();
    // honour `place()`: a lofted car stamped into a street chunk must land where it was put
    g.applyMatrix4(this.base);
    this.parts.push(g);
    return this;
  }

  isEmpty(): boolean {
    return this.parts.length === 0;
  }

  /** Merges everything (lit + glow) into one geometry and frees the parts. */
  build(): THREE.BufferGeometry {
    // The glow channel has nothing of its own: it was built together with its owner.
    if (this.owner || this.parts.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
}

/** Joins a lit geometry and its glowing counterpart into one draw call. */
export function mergePair(std: THREE.BufferGeometry, glow: THREE.BufferGeometry): THREE.BufferGeometry {
  const list = [std, glow].filter((g) => g.attributes.position && g.attributes.position.count > 0);
  if (list.length === 1) return list[0];
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}
