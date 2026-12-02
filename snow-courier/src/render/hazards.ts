import * as THREE from 'three';
import type { Game } from '../core/game';
import { SPECS, isRamp } from '../core/types';

type Sign = 'stop' | 'jump' | 'duck';
const MAX = 24;

function signTexture(kind: Sign): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // A warning triangle: bright yellow with a heavy dark border, so it reads on any background and without colour.
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(64, 8);
  g.lineTo(120, 112);
  g.lineTo(8, 112);
  g.closePath();
  g.fillStyle = '#ffd54d';
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = '#17407f';
  g.stroke();
  g.fillStyle = '#17407f';
  g.strokeStyle = '#17407f';
  g.lineWidth = 11;
  g.lineCap = 'round';
  if (kind === 'stop') {
    g.fillRect(58, 42, 12, 34);
    g.beginPath();
    g.arc(64, 92, 7, 0, Math.PI * 2);
    g.fill();
  } else {
    const up = kind === 'jump';
    g.beginPath();
    g.moveTo(64, up ? 40 : 94);
    g.lineTo(64, up ? 92 : 40);
    g.stroke();
    g.beginPath();
    g.moveTo(44, up ? 60 : 74);
    g.lineTo(64, up ? 38 : 96);
    g.lineTo(84, up ? 60 : 74);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Colour-blind help: a warning sign floats over every obstacle, and its shape (not its colour) says how to pass it:
 * "!" go around, an up arrow jump over, a down arrow duck under. One draw call per shape.
 */
export class HazardSigns {
  readonly group = new THREE.Group();
  enabled = false;
  private meshes = {} as Record<Sign, THREE.InstancedMesh>;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor() {
    const plane = new THREE.PlaneGeometry(1, 1);
    for (const kind of ['stop', 'jump', 'duck'] as const) {
      const mat = new THREE.MeshBasicMaterial({ map: signTexture(kind), transparent: true, depthWrite: false, fog: false });
      const mesh = new THREE.InstancedMesh(plane, mat, MAX);
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      mesh.count = 0;
      this.meshes[kind] = mesh;
      this.group.add(mesh);
    }
    this.group.visible = false;
  }

  sync(game: Game, time: number): void {
    this.group.visible = this.enabled;
    if (!this.enabled) return;
    const counts: Record<Sign, number> = { stop: 0, jump: 0, duck: 0 };
    const ps = game.p.s;
    for (const o of game.obstacles) {
      const sp = SPECS[o.kind];
      if (!sp.solid || isRamp(o.kind) || o.smashed !== undefined) continue;
      const dz = o.s - ps;
      if (dz < 1 || dz > 85) continue;
      const kind: Sign = o.kind === 'arch' ? 'duck' : sp.jumpable ? 'jump' : 'stop';
      const mesh = this.meshes[kind];
      if (counts[kind] >= MAX) continue;
      const size = 0.9 + Math.min(0.9, dz * 0.012);
      this.v.set(o.x, sp.h + 0.55 + size * 0.5 + Math.sin(time * 5 + o.id) * 0.1, -dz);
      this.s.set(size, size, 1);
      this.m.compose(this.v, this.q, this.s);
      mesh.setMatrixAt(counts[kind]++, this.m);
    }
    for (const kind of ['stop', 'jump', 'duck'] as const) {
      const mesh = this.meshes[kind];
      mesh.count = counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
