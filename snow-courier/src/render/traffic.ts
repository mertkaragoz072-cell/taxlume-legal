import * as THREE from 'three';
import type { Game } from '../core/game';
import type { Obstacle, Pickup } from '../core/types';
import { mergePair } from './geom';
import { mats } from './materials';
import { PAL } from './palette';
import { glbModel, modelMaterial } from './models/glb';
import { vehicleGeometry, type CarKind } from './models/vehicles';
import { obstacleGeo } from './models/props';
import { coinFaceTexture } from './textures';

const CAR_KINDS = new Set(['sedan', 'suv', 'van', 'truck', 'crosscar', 'plow']);

/** The Tripo model that stands in for an obstacle, with its material, when there is one (the built-in shape is the fallback). */
function modelFor(o: Obstacle): { geometry: THREE.BufferGeometry; material: THREE.Material } | undefined {
  let key: string | undefined;
  let color = 0xffffff;
  if (o.kind === 'crosscar') key = o.variant % 2 ? 'car-suv' : 'car-sedan';
  else if (CAR_KINDS.has(o.kind) && o.kind !== 'plow') key = `car-${o.kind}`;
  else if (o.kind === 'snowman') key = 'obs-snowman';
  else if (o.kind === 'grandma') key = 'obs-grandma';
  else if (o.kind === 'dog') key = 'obs-dog';
  if (key?.startsWith('car-')) color = PAL.carBodies[o.variant % PAL.carBodies.length];
  const model = key ? glbModel(key) : undefined;
  const material = key ? modelMaterial(key, color) : undefined;
  return model && material ? { geometry: model.body, material } : undefined;
}

function geometryFor(o: Obstacle): THREE.BufferGeometry {
  if (o.kind === 'crosscar') {
    // the car pulling out: a sedan or an SUV, turned across the road by the view
    const v = vehicleGeometry(o.variant % 2 ? 'suv' : 'sedan', o.variant);
    return mergeOnce(v.std, v.glow);
  }
  if (o.kind === 'plow') {
    const g = obstacleGeo.plow();
    return mergeOnce(g.std, g.glow);
  }
  if (CAR_KINDS.has(o.kind)) {
    const v = vehicleGeometry(o.kind as CarKind, o.variant);
    return mergeOnce(v.std, v.glow);
  }
  switch (o.kind) {
    case 'barrier': {
      const g = obstacleGeo.barrier(o.variant);
      return mergeOnce(g.std, g.glow);
    }
    case 'snowman': {
      const g = obstacleGeo.snowman(o.variant);
      return mergeOnce(g.std, g.glow);
    }
    case 'arch': {
      const g = obstacleGeo.arch();
      return mergeOnce(g.std, g.glow);
    }
    case 'ramp': {
      const g = obstacleGeo.ramp();
      return mergeOnce(g.std, g.glow);
    }
    case 'megaramp': {
      const g = obstacleGeo.megaramp();
      return mergeOnce(g.std, g.glow);
    }
    case 'sled': {
      const g = obstacleGeo.sled(o.variant);
      return mergeOnce(g.std, g.glow);
    }
    case 'snowball': {
      const g = obstacleGeo.snowball();
      return mergeOnce(g.std, g.glow);
    }
    case 'grandma': {
      const g = obstacleGeo.grandma(o.variant);
      return mergeOnce(g.std, g.glow);
    }
    case 'dog': {
      const g = obstacleGeo.dog(o.variant);
      return mergeOnce(g.std, g.glow);
    }
    default: {
      const g = obstacleGeo.crosswalk();
      return mergeOnce(g.std, g.glow);
    }
  }
}

const merged = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function mergeOnce(std: THREE.BufferGeometry, glow: THREE.BufferGeometry): THREE.BufferGeometry {
  let m = merged.get(std);
  if (!m) {
    m = mergePair(std, glow);
    merged.set(std, m);
    merged.set(m, m);
  }
  return m;
}

/** Pre-builds every obstacle geometry so nothing is generated mid-run. */
export function prewarmTraffic(): void {
  const kinds: CarKind[] = ['sedan', 'suv', 'van', 'truck'];
  for (const k of kinds) for (let v = 0; v < 8; v++) mergeOnce(vehicleGeometry(k, v).std, vehicleGeometry(k, v).glow);
  for (let v = 0; v < 2; v++) {
    for (const g of [obstacleGeo.barrier(v), obstacleGeo.snowman(v), obstacleGeo.grandma(v)]) mergeOnce(g.std, g.glow);
  }
  for (const g of [obstacleGeo.arch(), obstacleGeo.ramp(), obstacleGeo.megaramp(), obstacleGeo.crosswalk(), obstacleGeo.snowball()]) mergeOnce(g.std, g.glow);
  for (let v = 0; v < 4; v++) {
    mergeOnce(obstacleGeo.sled(v).std, obstacleGeo.sled(v).glow);
    mergeOnce(obstacleGeo.dog(v).std, obstacleGeo.dog(v).glow);
  }
  mergeOnce(obstacleGeo.plow().std, obstacleGeo.plow().glow);
}

/** Shows the game's obstacles: pooled meshes positioned relative to the rider. */
export class TrafficView {
  readonly group = new THREE.Group();
  private live = new Map<number, THREE.Mesh>();
  private pool: THREE.Mesh[] = [];
  private seen = new Set<number>();

  sync(game: Game, time: number): void {
    const ps = game.p.s;
    const seen = this.seen;
    seen.clear();
    for (const o of game.obstacles) {
      const dz = o.s - ps;
      if (dz > 215 || dz < -30) continue;
      seen.add(o.id);
      let m = this.live.get(o.id);
      const sig = `${o.kind}:${o.variant}`;
      if (m && m.userData.sig !== sig) {
        // The id was recycled for a different obstacle (hand-built scenes, replays): rebuild.
        this.group.remove(m);
        this.pool.push(m);
        m = undefined;
      }
      if (!m) {
        m = this.pool.pop() ?? new THREE.Mesh(undefined, mats.std);
        m.userData.sig = sig;
        m.rotation.set(0, 0, 0); // pooled meshes must not inherit a snowman's / grandma's pose
        const model = modelFor(o);
        m.geometry = model?.geometry ?? geometryFor(o);
        m.material = model?.material ?? (CAR_KINDS.has(o.kind) ? mats.car : mats.std);
        m.castShadow = o.kind !== 'crosswalk' && o.kind !== 'ramp' && o.kind !== 'megaramp';
        m.receiveShadow = o.kind !== 'crosswalk';
        this.live.set(o.id, m);
        this.group.add(m);
      }
      m.position.set(o.x, 0, -dz);
      m.visible = true;
      if (o.smashed !== undefined) {
        // Knocked away: the obstacle flies off to the side, spinning, and is gone after a second.
        const t = game.time - o.smashed;
        if (t > 1.1) {
          m.visible = false;
          continue;
        }
        const dir = o.x >= game.p.x ? 1 : -1;
        m.position.x += dir * (3 + t * 15);
        m.position.y = Math.max(0, 3 + t * 9 - 24 * t * t);
        m.position.z -= t * 8;
        m.rotation.set(t * 5, dir * t * 3, dir * t * 9);
        continue;
      }
      if (o.kind === 'grandma') {
        // Idle fidget: sway side to side, as if she is waiting for the traffic to clear.
        m.rotation.z = Math.sin(time * 2.2 + o.id) * 0.04;
        m.rotation.y = Math.sin(time * 0.9 + o.id) * 0.25;
      } else if (o.kind === 'snowman') {
        m.rotation.y = Math.sin(o.id) * 0.2;
      } else if (o.kind === 'sled' && o.dyn) {
        // Faces the way it is sliding.
        m.rotation.y = o.dyn.dx < 0 ? -Math.PI / 2 : Math.PI / 2;
        m.position.y = Math.abs(Math.sin(o.s * 0.9)) * 0.04;
      } else if (o.kind === 'dog' && o.dyn) {
        // Runs the way it is going, with a bounding gait.
        m.rotation.y = o.dyn.dx < 0 ? -Math.PI / 2 : Math.PI / 2;
        m.position.y = Math.abs(Math.sin(time * 14 + o.id)) * 0.12;
        m.rotation.z = Math.sin(time * 14 + o.id) * 0.06;
      } else if (o.kind === 'crosscar' && o.dyn) {
        // Turned across the road, facing the way it is pulling out.
        m.rotation.y = o.dyn.dx < 0 ? -Math.PI / 2 : Math.PI / 2;
      } else if (o.kind === 'snowball') {
        m.rotation.x = o.s / 1.05;
      }
    }
    for (const [id, m] of this.live) {
      if (!seen.has(id)) {
        this.group.remove(m);
        this.live.delete(id);
        this.pool.push(m);
      }
    }
  }
}

const MAX_COINS = 220;

/** All coins in one InstancedMesh: a single draw call however many are on screen. */
export class CoinView {
  readonly mesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  constructor() {
    const geo = new THREE.CylinderGeometry(0.44, 0.44, 0.13, 22, 1);
    geo.rotateX(Math.PI / 2); // face towards +Z, spin around Y
    const face = new THREE.MeshStandardMaterial({
      map: coinFaceTexture(),
      color: 0xffffff,
      metalness: 0.55,
      roughness: 0.28,
      emissive: 0xff9a00,
      emissiveIntensity: 0.22,
    });
    const rim = new THREE.MeshStandardMaterial({ color: 0xffb81a, metalness: 0.6, roughness: 0.3, emissive: 0xff8a00, emissiveIntensity: 0.25 });
    this.mesh = new THREE.InstancedMesh(geo, [rim, face, face], MAX_COINS);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  sync(pickups: Pickup[], playerS: number, time: number): void {
    let n = 0;
    const d = this.dummy;
    for (const c of pickups) {
      if (c.taken || c.power) continue;
      const dz = c.s - playerS;
      if (dz < -6 || dz > 200) continue;
      if (n >= MAX_COINS) break;
      d.position.set(c.x, c.y, -dz);
      d.rotation.set(0, time * 3.2 + c.s * 0.45, 0);
      d.scale.setScalar(1);
      d.updateMatrix();
      this.mesh.setMatrixAt(n++, d.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
