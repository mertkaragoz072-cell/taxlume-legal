import * as THREE from 'three';
import type { Game } from '../core/game';
import type { PowerKind } from '../core/types';
import { mats } from './materials';
import { powerGeometry } from './models/powerups';

const KINDS: PowerKind[] = ['magnet', 'shield', 'turbo'];

/** The floating power-up pickups: pooled meshes that bob and spin. */
export class PowerupView {
  readonly group = new THREE.Group();
  private geo = new Map<PowerKind, THREE.BufferGeometry>();
  private live = new Map<number, THREE.Mesh>();
  private pool: THREE.Mesh[] = [];
  private seen = new Set<number>();

  prewarm(): void {
    for (const k of KINDS) this.geo.set(k, powerGeometry(k));
  }

  sync(game: Game, time: number): void {
    const ps = game.p.s;
    const seen = this.seen;
    seen.clear();
    for (const c of game.pickups) {
      if (!c.power || c.taken) continue;
      const dz = c.s - ps;
      if (dz > 200 || dz < -8) continue;
      seen.add(c.id);
      let m = this.live.get(c.id);
      if (!m) {
        m = this.pool.pop() ?? new THREE.Mesh(undefined, mats.std);
        let g = this.geo.get(c.power);
        if (!g) this.geo.set(c.power, (g = powerGeometry(c.power)));
        m.geometry = g;
        m.scale.setScalar(1.25);
        this.live.set(c.id, m);
        this.group.add(m);
      }
      m.position.set(c.x, c.y + Math.sin(time * 3 + c.id) * 0.12, -dz);
      m.rotation.y = time * 2.2 + c.id;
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
