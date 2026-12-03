import * as THREE from 'three';
import { buildingMaterial, glbModel, modelMaterial } from './models/glb';

/**
 * A Tripo model standing in the street (a building, a parked car, a tree, a lamp), in the coordinates of the right-hand
 * side of one chunk: x is the distance from the middle of the road, z runs from 0 down to -chunk length.
 */
export interface Placement {
  key: string;
  x: number;
  z: number;
  /** Turn about the vertical axis (on the right-hand side). */
  yaw?: number;
  scale?: number;
  /** Height of the model's foot above the ground (m): ice, a quay, a tunnel floor. */
  y?: number;
  /** Paint: multiplies the texture (the cars are white in the model). */
  color?: number;
  /** Faces the road: turned half way round on the left-hand side instead of mirrored. */
  facade?: boolean;
}

/** Models that do not glow at night (cars, containers, the crane, boats, skaters, the ship): the plain lit material. */
const PLAIN = /^(car-|prop-(container|crane|boat|skater|ship))/;

const CAPACITY = 96;
/** Beyond this the model is behind the camera. */
const BEHIND = 24;
/** Further ahead than this a model is drawn with its light version (`<key>-lo`, the same texture), when there is one. */
const NEAR = 48;

/**
 * Every placed model in the scene, one InstancedMesh per kind: a whole street of buildings costs a handful of draw
 * calls. The environment fills it again every frame (the chunks move), so nothing here is stored between frames.
 */
export class PlacedLayer {
  readonly group = new THREE.Group();
  private meshes = new Map<string, THREE.InstancedMesh>();
  private counts = new Map<string, number>();
  private dummy = new THREE.Object3D();
  private tint = new THREE.Color();
  private frustum = new THREE.Frustum();
  private viewProj = new THREE.Matrix4();
  private sphere = new THREE.Sphere();
  private seen = false;

  /** Starts a frame. With a camera, whatever it cannot see is left out (the whole street is one draw call per kind, so this is what keeps the triangle count down). */
  begin(camera?: THREE.Camera): void {
    this.counts.clear();
    this.seen = !!camera;
    if (camera) {
      camera.updateMatrixWorld();
      this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert());
      this.frustum.setFromProjectionMatrix(this.viewProj);
    }
  }

  add(p: Placement, mirror: boolean, dz: number): void {
    const z = p.z + dz;
    if (z > BEHIND) return;
    const model0 = glbModel(p.key);
    if (this.seen && model0) {
      if (!model0.body.boundingSphere) model0.body.computeBoundingSphere();
      const bs = model0.body.boundingSphere!;
      const k = p.scale ?? 1;
      // a margin for the camera having moved since its matrices were last updated
      this.sphere.set(this.dummy.position.set(mirror ? -p.x : p.x, (p.y ?? 0) + bs.center.y * k, z), bs.radius * k * 1.1 + 1.5);
      if (!this.frustum.intersectsSphere(this.sphere)) return;
    }
    const far = z < -NEAR ? glbModel(`${p.key}-lo`) : undefined;
    const id = far ? `${p.key}-lo` : p.key;
    let im = this.meshes.get(id);
    if (!im) {
      const model = far ?? model0;
      const mat = PLAIN.test(p.key) ? modelMaterial(p.key) : buildingMaterial(p.key);
      if (!model || !mat) return;
      im = new THREE.InstancedMesh(model.body, mat, CAPACITY);
      im.frustumCulled = false;
      im.receiveShadow = true;
      im.count = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.set(id, im);
      this.group.add(im);
    }
    const n = this.counts.get(id) ?? 0;
    if (n >= CAPACITY) return;
    const yaw = p.yaw ?? 0;
    const d = this.dummy;
    d.position.set(mirror ? -p.x : p.x, p.y ?? 0, z);
    d.rotation.set(0, mirror ? (p.facade ? Math.PI - yaw : -yaw) : yaw, 0);
    d.scale.setScalar(p.scale ?? 1);
    d.updateMatrix();
    im.setMatrixAt(n, d.matrix);
    if (p.color !== undefined || im.instanceColor) im.setColorAt(n, this.tint.setHex(p.color ?? 0xffffff));
    this.counts.set(id, n + 1);
  }

  end(): void {
    for (const [key, im] of this.meshes) {
      im.count = this.counts.get(key) ?? 0;
      im.visible = im.count > 0;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
}
