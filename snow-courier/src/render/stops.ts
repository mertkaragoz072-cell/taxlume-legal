import * as THREE from 'three';
import { laneX } from '../core/config';
import type { Game } from '../core/game';
import type { Stop } from '../core/types';
import { mats } from './materials';
import { beamGeometry, beamMaterial, customerGeometry, deliveryStripGeometry, itemGeometry, padGeometry, stallGeometry } from './models/shop';

const SHOP_COLOR = 0xffb12e;
const CUSTOMER_COLOR = 0x35e08a;
/** Pavement position of stalls and customers (m from the centre line). */
const STALL_X = 9.2;
const CUSTOMER_X = 8.7;

interface StopObj {
  root: THREE.Group;
  /** Floating goods icon. */
  bubble: THREE.Mesh;
  beam: THREE.Mesh;
  pad?: THREE.Mesh;
  strip?: THREE.Mesh;
  arm?: THREE.Group;
  figure?: THREE.Object3D;
  born: number;
}

const itemCache = new Map<number, THREE.BufferGeometry>();
const item = (i: number): THREE.BufferGeometry => {
  let g = itemCache.get(i);
  if (!g) itemCache.set(i, (g = itemGeometry(i)));
  return g;
};

/** Everything of the delivery loop that is standing in the world: stalls, pads, light pillars, customers. */
export class StopsView {
  readonly group = new THREE.Group();
  private live = new Map<number, StopObj>();
  private beams = {
    shop: beamGeometry(SHOP_COLOR, 1.15, 18),
    customer: beamGeometry(CUSTOMER_COLOR, 0.9, 18),
  };
  private pads = padGeometry(SHOP_COLOR);
  private strip = deliveryStripGeometry();
  private stalls = new Map<number, THREE.BufferGeometry>();
  private customers = new Map<number, ReturnType<typeof customerGeometry>>();

  /** Builds every shape up front so the first shop does not cost a frame. */
  prewarm(): void {
    for (let i = 0; i < 5; i++) {
      item(i);
      this.stalls.set(i, stallGeometry(i));
    }
    for (let i = 0; i < 4; i++) this.customers.set(i, customerGeometry(i));
  }

  private make(stop: Stop, time: number): StopObj {
    const root = new THREE.Group();
    const bubble = new THREE.Mesh(item(stop.item), mats.std);
    bubble.scale.setScalar(stop.kind === 'shop' ? 2.4 : 2.0);
    bubble.castShadow = false;
    root.add(bubble);
    const obj: StopObj = { root, bubble, beam: new THREE.Mesh(), born: time };

    if (stop.kind === 'shop') {
      let sg = this.stalls.get(stop.id % 5);
      if (!sg) this.stalls.set(stop.id % 5, (sg = stallGeometry(stop.id % 5)));
      const stall = new THREE.Mesh(sg, mats.std);
      stall.castShadow = true;
      stall.scale.setScalar(1.2);
      stall.position.x = stop.side * STALL_X;
      stall.rotation.y = stop.side > 0 ? 0 : Math.PI;
      root.add(stall);
      bubble.position.set(stop.side * (STALL_X - 0.4), 5.6, 0);
      const pad = new THREE.Mesh(this.pads, mats.std);
      pad.position.set(laneX(stop.lane), 0, 0);
      root.add(pad);
      obj.pad = pad;
      obj.beam = new THREE.Mesh(this.beams.shop, beamMaterial);
      obj.beam.position.set(laneX(stop.lane), 0, 0);
    } else {
      const v = stop.id % 4;
      let cg = this.customers.get(v);
      if (!cg) this.customers.set(v, (cg = customerGeometry(v)));
      const figure = new THREE.Group();
      const body = new THREE.Mesh(cg.body, mats.std);
      body.castShadow = true;
      const arm = new THREE.Group();
      arm.position.set(0.36, 1.05, 0.02); // shoulder
      arm.add(new THREE.Mesh(cg.arm, mats.std));
      figure.add(body, arm);
      figure.scale.setScalar(1.25);
      figure.position.x = stop.side * CUSTOMER_X;
      root.add(figure);
      bubble.position.set(stop.side * (CUSTOMER_X - 0.2), 4.7, 0);
      const strip = new THREE.Mesh(this.strip, mats.decal);
      strip.renderOrder = 2;
      root.add(strip);
      obj.strip = strip;
      obj.arm = arm;
      obj.figure = figure;
      obj.beam = new THREE.Mesh(this.beams.customer, beamMaterial);
      obj.beam.position.set(stop.side * CUSTOMER_X, 0, 0);
    }
    obj.beam.renderOrder = 3;
    root.add(obj.beam);
    return obj;
  }

  sync(game: Game, time: number): void {
    const ps = game.p.s;
    const carrying = game.order !== null;
    const seen = new Set<number>();
    for (const stop of game.stops) {
      const dz = stop.s - ps;
      if (dz > 215 || dz < -30) continue;
      seen.add(stop.id);
      let o = this.live.get(stop.id);
      if (!o) {
        o = this.make(stop, time);
        this.live.set(stop.id, o);
        this.group.add(o.root);
      }
      o.root.position.z = -dz;
      const t = time - o.born;
      // An active shop invites you in; one that is used up (or while you are busy) goes quiet.
      const active = stop.kind === 'shop' ? !stop.done && !carrying : !stop.done;
      o.bubble.visible = active;
      o.beam.visible = active;
      if (o.pad) o.pad.visible = active;
      if (o.strip) o.strip.visible = !stop.done;
      if (active) {
        o.bubble.rotation.y = t * 1.6;
        o.bubble.position.y = (stop.kind === 'shop' ? 5.6 : 4.7) + Math.sin(t * 2.4) * 0.22;
        const pulse = 1 + Math.sin(t * 4) * 0.04;
        o.beam.scale.set(pulse, 1, pulse);
      }
      if (o.arm && o.figure) {
        // Waving; when the order has been handed over, jumping for joy.
        o.arm.rotation.z = -0.25 + Math.sin(t * (stop.done ? 14 : 7)) * (stop.done ? 0.7 : 0.45);
        o.figure.position.y = stop.done ? Math.abs(Math.sin(t * 7)) * 0.5 : Math.abs(Math.sin(t * 3)) * 0.06;
      }
    }
    for (const [id, o] of this.live) {
      if (!seen.has(id)) {
        this.group.remove(o.root);
        this.live.delete(id);
      }
    }
  }
}
