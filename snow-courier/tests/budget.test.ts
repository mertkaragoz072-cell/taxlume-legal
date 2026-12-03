import { describe, expect, it } from 'vitest';
import { GeoBuilder } from '../src/render/geom';
import { buildRoadParts, buildSide } from '../src/render/models/street';
import { buildTunnel } from '../src/render/models/scenery';
import { companionParts, droneParts } from '../src/render/models/creatures';
import { createRider } from '../src/render/models/rider';
import { GLB_DATA } from '../src/render/models/glb-data';
import { vehicleGeometry } from '../src/render/models/vehicles';
import { obstacleGeo } from '../src/render/models/props';
import { stallGeometry, itemGeometry, customerGeometry, padGeometry } from '../src/render/models/shop';
import { powerGeometry } from '../src/render/models/powerups';
import { SKINS } from '../src/skins';
import type * as THREE from 'three';

const tris = (g: THREE.BufferGeometry): number =>
  g.index ? g.index.count / 3 : g.attributes.position ? g.attributes.position.count / 3 : 0;

/**
 * Mobile performance guard: geometry budgets are asserted so a careless
 * "just add 5000 windows" change fails CI instead of the player's phone.
 */
describe('geometry budgets (triangles)', () => {
  it('every street-side variant stays light enough to show ~6 at once', () => {
    const limit = { village: 20000, downtown: 25500 };
    for (const theme of ['village', 'downtown'] as const) {
      let worst = 0;
      for (const seed of [1, 2, 3, 4, 101, 102, 103, 104]) {
        const s = buildSide(theme, seed, seed < 100);
        worst = Math.max(worst, tris(s.std) + tris(s.glow) + (s.wall ? tris(s.wall) : 0));
      }
      console.info(`${theme} side, worst of 8 variants: ${worst}`);
      expect(worst).toBeLessThan(limit[theme]);
    }
  });

  it('road parts are small', () => {
    const r = buildRoadParts('village', 1);
    expect(tris(r.std) + tris(r.glow) + tris(r.paint)).toBeLessThan(5000);
  });

  it('vehicles and obstacles are cheap enough to have a dozen on screen', () => {
    for (const kind of ['sedan', 'suv', 'van', 'truck'] as const) {
      const v = vehicleGeometry(kind, 0);
      // lofted bodies, glass, alloy wheels, lamps, door seams: a real car is worth ~3k triangles (a truck 4k)
      expect(tris(v.std) + tris(v.glow), kind).toBeLessThan(kind === 'truck' ? 4000 : 3100);
    }
    for (const g of [obstacleGeo.barrier(0), obstacleGeo.snowman(0), obstacleGeo.ramp(), obstacleGeo.grandma(0), obstacleGeo.sled(0), obstacleGeo.snowball(), obstacleGeo.dog(0), obstacleGeo.dog(1), obstacleGeo.plow()]) {
      expect(tris(g.std) + tris(g.glow)).toBeLessThan(2500);
    }
    // The festive arch is large and appears one at a time.
    expect(tris(obstacleGeo.arch().std) + tris(obstacleGeo.arch().glow)).toBeLessThan(4200);
  });

  it('the delivery props are cheap: stall, goods, customer, pad', () => {
    expect(tris(stallGeometry(0))).toBeLessThan(3500);
    for (let i = 0; i < 5; i++) expect(tris(itemGeometry(i)), `item ${i}`).toBeLessThan(900);
    const c = customerGeometry(0);
    expect(tris(c.body) + tris(c.arm)).toBeLessThan(2500);
    expect(tris(padGeometry(0xffb12e))).toBeLessThan(400);
  });

  it('power-ups are light', () => {
    for (const k of ['magnet', 'shield', 'turbo'] as const) expect(tris(powerGeometry(k)), k).toBeLessThan(900);
  });

  it('every outfit and machine is detailed but bounded', () => {
    for (const [i, k] of SKINS.entries()) {
      const r = createRider({ teal: k.bike, tealDark: k.bikeDark, jacket: k.jacket, jacketShade: k.jacketShade, helmet: k.helmet, vehicle: k.vehicle, hat: k.hat });
      let n = 0;
      r.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) n += tris(m.geometry);
      });
      expect(n, `${k.id} (#${i})`).toBeLessThan(19_000);
      expect(r.wheelR).toBeGreaterThan(0.2);
    }
  });

  it('the rider is detailed but bounded', () => {
    const r = createRider();
    let n = 0;
    r.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) n += tris(m.geometry);
    });
    console.info(`rider: ${n}`);
    expect(n).toBeLessThan(18_000);
    // the wardrobe is built lazily and only one is ever drawn
  });

  it('the Tripo models stay within their triangle and size budgets', () => {
    // [file, max triangles, max bytes] — the game is one inlined HTML file, so every model counts twice (base64); the textures are the exported 2048 px JPEGs, kept as they are
    const limits: [string, number, number][] = [['scooter', 16_500, 1_600_000], ['moto', 16_500, 1_600_000], ['snowmobile', 16_500, 1_600_000], ['rider', 19_500, 2_400_000]];
    // the shops and the customers' houses: one body each, nothing else
    for (const n of ['shop-pizza', 'shop-tea', 'shop-cake', 'shop-bagel', 'shop-gift', 'house-a', 'house-b', 'house-c', 'house-d']) if (GLB_DATA[n]) limits.push([n, 12_500, 1_700_000]);
    // the street: buildings, cars, trees, lamps and the three obstacles that have a model (drawn instanced, so many at once)
    for (const n of Object.keys(GLB_DATA)) if (/^(street|car|prop|obs)-/.test(n)) limits.push([n, 10_000, 1_700_000]);
    for (const [name, maxTris, maxBytes] of limits) {
      // the embedded copy (npm run models writes it from public/models), so this also checks that it is there
      const bin = Uint8Array.from(atob(GLB_DATA[name]), (c) => c.charCodeAt(0));
      const jsonLen = new DataView(bin.buffer).getUint32(12, true);
      const json = JSON.parse(new TextDecoder().decode(bin.subarray(20, 20 + jsonLen)));
      let n = 0;
      for (const m of json.meshes) for (const p of m.primitives) n += json.accessors[p.indices].count / 3;
      console.info(`${name}.glb: ${n} triangles, ${bin.length} bytes`);
      expect(n, `${name} triangles`).toBeLessThanOrEqual(maxTris);
      expect(bin.length, `${name} bytes`).toBeLessThan(maxBytes);
      // the wheels are separate nodes so they can spin (the snowmobile has skis and a track instead: one body);
      // the courier is body + jacket + helmet (tinted per outfit) + an empty "head" marker for the hats
      const names = json.nodes.map((x: { name: string }) => x.name);
      expect(names, name).toContain('body');
      if (name === 'rider') expect(names, name).toEqual(expect.arrayContaining(['jacket', 'helmet', 'head']));
      else if (/^(shop|house|street|car|prop|obs)-/.test(name)) expect(names, name).toEqual(['body']);
      else if (name !== 'snowmobile') expect(names, name).toEqual(expect.arrayContaining(['wheel_front', 'wheel_rear']));
    }
  }, 60_000); // the embedded models are tens of megabytes of base64

  it('an empty builder does not crash', () => {
    expect(new GeoBuilder().build().attributes.position).toBeUndefined();
  });
});

describe('the second batch of scenery and creatures stays light', () => {
  it('lake and harbour sides', () => {
    for (const theme of ['lake', 'harbor'] as const) {
      let worst = 0;
      for (const seed of [1, 2, 3, 4, 101, 102, 103, 104]) {
        const s = buildSide(theme, seed, true);
        worst = Math.max(worst, tris(s.std) + tris(s.glow));
      }
      console.info(`${theme} side, worst of 8 variants: ${worst}`);
      expect(worst, theme).toBeLessThan(17500);
    }
  });

  it('the tunnel pieces and their road', () => {
    for (const piece of ['in', 'mid', 'out'] as const) {
      const t2 = buildTunnel(piece, 1);
      console.info(`tunnel ${piece}: ${tris(t2.std) + tris(t2.glow)}`);
      expect(tris(t2.std) + tris(t2.glow), piece).toBeLessThan(9000);
    }
    const r = buildRoadParts('tunnel', 1);
    expect(tris(r.std) + tris(r.glow) + tris(r.paint)).toBeLessThan(5000);
  });

  it('the mountain ramp, companions and drone', () => {
    const m = obstacleGeo.megaramp();
    expect(tris(m.std) + tris(m.glow)).toBeLessThan(3500);
    for (const id of ['dog', 'reindeer', 'penguin'] as const) {
      const p = companionParts(id);
      const total = [p.body, p.legA, p.legB, p.tail, p.wingL, p.wingR].reduce((n, g) => n + (g ? tris(g) : 0), 0);
      console.info(`${id}: ${total}`);
      expect(total, id).toBeLessThan(3000);
    }
    const d = droneParts();
    expect(tris(d.body) + tris(d.bomb) + tris(d.rotor) * 4).toBeLessThan(3000);
  });
});
