import * as THREE from 'three';
import { laneX } from '../core/config';
import type { Game } from '../core/game';
import type { Stop } from '../core/types';
import { mats } from './materials';
import { buildingMaterial, glbModel } from './models/glb';
import { SHOULDER, RAISED_HAND } from './models/people';
import { beamGeometry, beamMaterial, customerGeometry, deliveryStripGeometry, itemGeometry, padGeometry, parcelGeometry, stallGeometry, vendorGeometry } from './models/shop';

const SHOP_COLOR = 0xffb12e;
const CUSTOMER_COLOR = 0x35e08a;
/** Pavement position of stalls and customers (m from the centre line). */
const STALL_X = 7.2;
/** The shop made by Tripo for each kind of order (the order's item): its front stands at this distance from the centre line. */
const SHOP_MODELS = ['shop-pizza', 'shop-tea', 'shop-cake', 'shop-bagel', 'shop-gift'];
const SHOP_FRONT_X = 6.9;
/** The customers' houses (one of four, by the stop's number) stand a little further back, behind the customer. */
const HOUSE_MODELS = ['house-a', 'house-b', 'house-c', 'house-d'];
const HOUSE_FRONT_X = 7.5;
/** Where the customer stands, in the parking strip right beside the edge lane (exported: the confetti goes there). */
export const CUSTOMER_X = 6.2;
/** The shopkeeper waits in front of the counter, at the kerb, so the order is handed over right beside the lane. */
const VENDOR_X = 5.6;
/** The raised hand of a figure (scale 1.25): out to the side and up, from its feet. */
const FIG = 1.25;
const HAND = { x: (SHOULDER.x + RAISED_HAND.x) * FIG, y: (SHOULDER.y + RAISED_HAND.y) * FIG };
/** Where the order sits on the bike: in the crate behind the rider. */
const CRATE = { y: 1.75, z: 0.98 };

interface StopObj {
  root: THREE.Group;
  /** Floating goods icon. */
  bubble: THREE.Mesh;
  beam: THREE.Mesh;
  pad?: THREE.Mesh;
  strip?: THREE.Mesh;
  arm?: THREE.Group;
  figure?: THREE.Object3D;
  /** The parcel in the shopkeeper's hand, until it is tossed. */
  holding?: THREE.Mesh;
  /** Time of the toss (shop) / of the throw that is on its way (customer). */
  tossAt?: number;
  thrown?: boolean;
  born: number;
  /** Height of the floating icon above the ground (it rides above the building). */
  bubbleY: number;
}

/** A parcel in the air: from one hand to another, both of which may be moving with the road. */
interface Flight {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  arc: number;
  a: () => THREE.Vector3;
  b: () => THREE.Vector3;
  spin: number;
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
  private vendors = new Map<number, ReturnType<typeof vendorGeometry>>();
  private parcel = parcelGeometry();
  private flights: Flight[] = [];
  private spare: THREE.Mesh[] = [];
  private lastTime = -1;
  /** Called when the rider reaches out to hand something over or take it: the side (-1 left, +1 right). */
  onReach?: (side: -1 | 1) => void;

  /** Builds every shape up front so the first shop does not cost a frame. */
  prewarm(): void {
    for (let i = 0; i < 5; i++) {
      item(i);
      this.stalls.set(i, stallGeometry(i));
    }
    for (let i = 0; i < 4; i++) {
      this.customers.set(i, customerGeometry(i));
      this.vendors.set(i, vendorGeometry(i));
    }
  }

  /** A shop or a house made by Tripo, its front on the pavement side `frontX` m from the centre line, facing the road. */
  private building(key: string, side: -1 | 1, frontX: number): { mesh: THREE.Mesh; height: number } | null {
    const model = glbModel(key);
    const mat = buildingMaterial(key);
    if (!model || !mat) return null;
    const geo = model.body;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.x = side * (frontX + (box.max.x - box.min.x) / 2);
    mesh.rotation.y = side > 0 ? 0 : Math.PI;
    return { mesh, height: box.max.y };
  }

  /** Sends the parcel through the air from `a` to `b` in `dur` seconds, rising by `arc` metres on the way. */
  private fly(a: () => THREE.Vector3, b: () => THREE.Vector3, dur: number, arc: number, spin: number): void {
    const mesh = this.spare.pop() ?? new THREE.Mesh(this.parcel, mats.std);
    mesh.visible = true;
    mesh.castShadow = false;
    this.group.add(mesh);
    this.flights.push({ mesh, t: 0, dur, arc, a, b, spin });
  }

  private stepFlights(dt: number): void {
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      const e = 1 - (1 - u) * (1 - u); // fast at the start, settling into the hands
      const a = f.a();
      const b = f.b();
      f.mesh.position.lerpVectors(a, b, Math.min(1, e));
      f.mesh.position.y += Math.sin(Math.PI * u) * f.arc;
      f.mesh.rotation.set(f.t * f.spin, f.t * f.spin * 0.6, f.t * f.spin * 0.4);
      f.mesh.scale.setScalar(1.45 + 0.3 * Math.sin(Math.PI * u));
      if (u >= 1) {
        this.group.remove(f.mesh);
        this.spare.push(f.mesh);
        this.flights.splice(i, 1);
      }
    }
  }

  /** The shopkeeper hands the order over: the parcel flies from their hand into the rider's crate. */
  pickupFlight(stop: Stop, game: Game, time: number): void {
    const o = this.live.get(stop.id);
    if (!o || !o.holding) return;
    o.holding.visible = false;
    o.tossAt = time;
    this.onReach?.(stop.side);
    const p = game.p;
    this.fly(
      () => new THREE.Vector3(stop.side * VENDOR_X + HAND.x * 0.4, HAND.y + 0.25, o.root.position.z + 0.05),
      () => new THREE.Vector3(p.x, p.y + CRATE.y, CRATE.z),
      0.26,
      0.9,
      9,
    );
  }

  private make(stop: Stop, time: number): StopObj {
    const root = new THREE.Group();
    const bubble = new THREE.Mesh(item(stop.item), mats.std);
    bubble.scale.setScalar(stop.kind === 'shop' ? 2.4 : 2.0);
    bubble.castShadow = false;
    root.add(bubble);
    const obj: StopObj = { root, bubble, beam: new THREE.Mesh(), born: time, bubbleY: stop.kind === 'shop' ? 5.6 : 4.7 };

    if (stop.kind === 'shop') {
      const shopKey = SHOP_MODELS[stop.item % SHOP_MODELS.length];
      const shop = this.building(shopKey, stop.side, SHOP_FRONT_X);
      if (shop) {
        root.add(shop.mesh);
        obj.bubbleY = Math.max(5.6, shop.height + 1.4);
      } else {
        // no model for this shop: the market stall built in code
        let sg = this.stalls.get(stop.id % 5);
        if (!sg) this.stalls.set(stop.id % 5, (sg = stallGeometry(stop.id % 5)));
        const stall = new THREE.Mesh(sg, mats.std);
        stall.castShadow = true;
        stall.scale.setScalar(1.2);
        stall.position.x = stop.side * STALL_X;
        stall.rotation.y = stop.side > 0 ? 0 : Math.PI;
        root.add(stall);
      }
      bubble.position.set(stop.side * (STALL_X - 0.4), obj.bubbleY, 0);
      // Someone waits at the counter with the order in their hand.
      const v = stop.id % 4;
      let vg = this.vendors.get(v);
      if (!vg) this.vendors.set(v, (vg = vendorGeometry(v)));
      const keeper = new THREE.Group();
      const kbody = new THREE.Mesh(vg.body, mats.std);
      kbody.castShadow = true;
      const karm = new THREE.Group();
      karm.position.set(SHOULDER.x, SHOULDER.y, SHOULDER.z);
      karm.add(new THREE.Mesh(vg.arm, mats.std));
      const holding = new THREE.Mesh(this.parcel, mats.std);
      holding.position.set(RAISED_HAND.x + 0.04, RAISED_HAND.y + 0.1, 0.1);
      karm.add(holding);
      keeper.add(kbody, karm);
      keeper.scale.setScalar(FIG);
      keeper.position.set(stop.side * VENDOR_X, 0, 0);
      root.add(keeper);
      obj.arm = karm;
      obj.figure = keeper;
      obj.holding = holding;
      // The pad on the road shows the lane; the pillar of light stands over the shop, where the order is.
      const pad = new THREE.Mesh(this.pads, mats.std);
      pad.position.set(laneX(stop.lane), 0, 0);
      root.add(pad);
      obj.pad = pad;
      obj.beam = new THREE.Mesh(this.beams.shop, beamMaterial);
      obj.beam.position.set(stop.side * STALL_X, 0, 0);
    } else {
      const v = stop.id % 4;
      let cg = this.customers.get(v);
      if (!cg) this.customers.set(v, (cg = customerGeometry(v)));
      const figure = new THREE.Group();
      const body = new THREE.Mesh(cg.body, mats.std);
      body.castShadow = true;
      const arm = new THREE.Group();
      arm.position.set(SHOULDER.x, SHOULDER.y, SHOULDER.z);
      arm.add(new THREE.Mesh(cg.arm, mats.std));
      figure.add(body, arm);
      figure.scale.setScalar(FIG);
      figure.position.x = stop.side * CUSTOMER_X;
      root.add(figure);
      // the customer's house stands right behind them
      const house = this.building(HOUSE_MODELS[stop.id % HOUSE_MODELS.length], stop.side, HOUSE_FRONT_X);
      if (house) root.add(house.mesh);
      bubble.position.set(stop.side * (CUSTOMER_X - 0.2), obj.bubbleY, 0);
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
    const dt = this.lastTime < 0 ? 0 : Math.min(0.1, Math.max(0, time - this.lastTime));
    this.lastTime = time;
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
        o.bubble.position.y = o.bubbleY + Math.sin(t * 2.4) * 0.22;
        const pulse = 1 + Math.sin(t * 4) * 0.04;
        o.beam.scale.set(pulse, 1, pulse);
      }
      // The rider is about to pass the customer with an order: throw it, timed to land as they draw level.
      if (stop.kind === 'customer' && !stop.done && carrying && !o.thrown) {
        const v = Math.max(8, game.speed);
        if (dz > 0 && dz <= v * 0.34) {
          o.thrown = true;
          o.tossAt = time;
          this.onReach?.(stop.side);
          const p = game.p;
          const flightT = Math.min(0.34, Math.max(0.14, dz / v));
          this.fly(
            () => new THREE.Vector3(p.x, p.y + CRATE.y, CRATE.z),
            () => new THREE.Vector3(stop.side * CUSTOMER_X + HAND.x * 0.6, HAND.y - 0.1, o.root.position.z),
            flightT,
            1.2,
            11,
          );
        }
      }
      if (o.arm && o.figure) {
        const sinceToss = o.tossAt === undefined ? 99 : time - o.tossAt;
        if (stop.kind === 'shop') {
          // The shopkeeper holds the order up; at the hand-over the arm swings out, then they cheer.
          const swing = sinceToss < 0.4 ? Math.sin(Math.min(1, sinceToss / 0.16) * Math.PI * 0.5) * (1 - Math.min(1, Math.max(0, sinceToss - 0.16) / 0.24)) : 0;
          o.arm.rotation.z = -0.2 + Math.sin(t * 5) * 0.12 - swing * 1.0 + (sinceToss < 90 && sinceToss > 0.4 ? Math.sin(t * 12) * 0.5 : 0);
          o.figure.position.y = sinceToss < 90 && sinceToss > 0.3 ? Math.abs(Math.sin(t * 6)) * 0.2 : Math.abs(Math.sin(t * 3)) * 0.03;
        } else if (o.thrown && !stop.done) {
          // Arms up, ready to catch.
          o.arm.rotation.z = -0.55 + Math.sin(t * 20) * 0.08;
          o.figure.position.y = Math.abs(Math.sin(t * 9)) * 0.12;
        } else {
          // Waving; when the order has been handed over, jumping for joy.
          o.arm.rotation.z = -0.25 + Math.sin(t * (stop.done ? 14 : 7)) * (stop.done ? 0.7 : 0.45);
          o.figure.position.y = stop.done ? Math.abs(Math.sin(t * 7)) * 0.5 : Math.abs(Math.sin(t * 3)) * 0.06;
        }
      }
    }
    this.stepFlights(dt);
    for (const [id, o] of this.live) {
      if (!seen.has(id)) {
        this.group.remove(o.root);
        this.live.delete(id);
      }
    }
  }
}
