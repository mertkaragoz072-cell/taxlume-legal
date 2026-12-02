import * as THREE from 'three';

const LAMP = new THREE.Color(0xfff0cc);
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The bike's headlight at night and in the tunnel: a soft beam of light lying on the road ahead and a faint cone of
 * light in the falling snow. Both are additive and nothing but a few dozen triangles (no real light is added to the
 * scene, which would cost every pixel of every material).
 */
export class Headlight {
  readonly group = new THREE.Group();
  private pool: THREE.Mesh;
  private cone: THREE.Mesh;
  private pivot = new THREE.Group();
  private poolMat: THREE.MeshBasicMaterial;
  private coneMat: THREE.MeshBasicMaterial;

  constructor() {
    const mat = (side: THREE.Side): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side, opacity: 0 });
    this.poolMat = mat(THREE.FrontSide);
    this.poolMat.polygonOffset = true;
    this.poolMat.polygonOffsetFactor = -4;
    this.poolMat.polygonOffsetUnits = -4;
    this.coneMat = mat(THREE.DoubleSide);

    // The beam on the ground: a strip that widens and fades with distance, brightest along its axis.
    const N = 14;
    const z0 = -1.6;
    const z1 = -27;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const z = z0 + (z1 - z0) * t;
      const w = 0.5 + 3.1 * t;
      const a = 0.62 * Math.pow(1 - t, 1.25) * smooth(0, 0.1, t + 0.02);
      for (const [x, al] of [[-w, 0], [0, a], [w, 0]] as const) {
        pos.push(x, 0.07, z);
        col.push(LAMP.r, LAMP.g, LAMP.b, al);
      }
      if (i > 0) {
        const o = i * 3;
        for (const k of [0, 1]) idx.push(o - 3 + k, o - 3 + k + 1, o + k, o - 3 + k + 1, o + k + 1, o + k);
      }
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    pg.setIndex(idx);
    this.pool = new THREE.Mesh(pg, this.poolMat);
    this.pool.frustumCulled = false;
    this.pool.renderOrder = 4;

    // The cone of light in the air: narrow at the lamp, wide and faint far away.
    const len = 24;
    const cg = new THREE.CylinderGeometry(0.06, 3.2, len, 16, 8, true);
    cg.rotateX(Math.PI / 2); // +y -> +z: the narrow end now faces the rider
    cg.translate(0, 0, -len / 2 - 0.9);
    const cp = cg.attributes.position;
    const cc = new Float32Array(cp.count * 4);
    for (let i = 0; i < cp.count; i++) {
      const t = Math.min(1, Math.max(0, (-0.9 - cp.getZ(i)) / len));
      const a = 0.2 * Math.pow(1 - t, 1.6) * smooth(0, 0.06, t);
      cc.set([LAMP.r, LAMP.g, LAMP.b, a], i * 4);
    }
    cg.setAttribute('color', new THREE.BufferAttribute(cc, 4));
    this.cone = new THREE.Mesh(cg, this.coneMat);
    this.cone.frustumCulled = false;
    this.cone.renderOrder = 4;
    this.pivot.position.y = 0.95;
    this.pivot.rotation.x = -0.05; // aimed a little down at the road
    this.pivot.add(this.cone);
    this.group.add(this.pool, this.pivot);
    this.group.visible = false;
  }

  /** Follows the rider; `level` (0..1) is how dark it is (night, tunnel). */
  update(anchor: THREE.Object3D, level: number): void {
    this.group.visible = level > 0.02;
    if (!this.group.visible) return;
    this.group.position.set(anchor.position.x, 0, 0);
    this.group.rotation.y = anchor.rotation.y * 0.8;
    // the cone rides with the bike (jumps), the pool stays on the road
    this.pivot.position.y = 0.95 + anchor.position.y;
    this.poolMat.opacity = level;
    this.coneMat.opacity = level;
  }
}
