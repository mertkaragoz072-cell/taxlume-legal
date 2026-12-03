import * as THREE from 'three';
import { CFG } from '../core/config';
import { iceAt, tunnelPiece } from '../core/world';
import { Rng } from '../core/rng';
import { mergePair } from './geom';
import { LAYOUT } from './layout';
import { mats, nightUniform, withSparkle } from './materials';
import { asphaltMaps, snowMaps, snowTexture, snowyPavementTexture, tireTrackTexture, wallMaps, wetRoadMap } from './textures';
import { buildGroundPlanes, buildRoadParts, buildSide, type RoadParts, type SideGeo, type Theme } from './models/street';
import { buildTunnel, type TunnelPiece } from './models/scenery';
import { PlacedLayer, type Placement } from './placed';

const L = LAYOUT.chunk;
const SIDE_VARIANTS = 4;
const ROAD_VARIANTS = 3;
/** Chunks kept ahead of the one under the rider: (AHEAD + 1) * 40 m must cover the fog distance. */
const AHEAD = 4;
const BEHIND = 2;

interface ThemeSet {
  right: SideGeo[];
  left: SideGeo[];
  /** The same streets without parked cars, for a stretch where a shop or a customer stands at the kerb. */
  kerbRight: SideGeo[];
  kerbLeft: SideGeo[];
  road: RoadParts[];
}
const KERB_VARIANTS = 2;

/** The scenery changes every zone, in this order. */
const ZONES: readonly Theme[] = ['village', 'downtown', 'lake', 'harbor'];

/** The endless street: recycles a ring of pre-built chunks, swapping themes every zone. */
export class Environment {
  readonly group = new THREE.Group();
  /** The Tripo buildings, cars, trees and lamps of every chunk, instanced. */
  private placed = new PlacedLayer();
  /** The camera that looks at the street: the placed models it cannot see are not drawn. */
  camera?: THREE.Camera;
  private chunks = new Map<number, THREE.Group>();
  /** Which kerb of each chunk is kept clear (bit 1: left, bit 2: right). */
  private masks = new Map<number, number>();
  /** Tells which kerbs of chunk k must be clear of parked cars (see StopsView), as a bit mask. */
  kerbAt?: (k: number) => number;
  private sets = {} as Record<Theme, ThemeSet>;
  private tunnel = {} as Record<TunnelPiece, SideGeo[]>;
  private tunnelRoad: RoadParts[] = [];
  private groundMats: Record<Theme, THREE.MeshStandardMaterial>;
  private planes!: ReturnType<typeof buildGroundPlanes>;
  private roadMat: Record<Theme, THREE.MeshStandardMaterial>;
  private paverMat: THREE.MeshStandardMaterial;
  private groundMat: THREE.MeshStandardMaterial;
  private iceMat: THREE.MeshStandardMaterial;
  private tracksMat: THREE.MeshBasicMaterial;
  /** Clapboard siding for the village houses, brickwork for the downtown buildings. */
  private wallMats: Partial<Record<Theme, THREE.MeshStandardMaterial>> = {};
  /** Meshes that were built from the pooled geometry (disposed with the environment). */
  triangleCount = 0;

  constructor() {
    const snow = snowTexture();
    const sm = snowMaps();
    // Snow with relief and glints for the road and the open ground; the old soft texture stays for ice.
    const snowMat = (extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
      withSparkle(new THREE.MeshStandardMaterial({ map: sm.map, normalMap: sm.normal, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.92, ...extra }), sm.sparkle);
    const asphalt = asphaltMaps();
    // the road's snow carries wheel ruts; the open ground does not
    const roadMaps = snowMaps(11, 1024, { ruts: true });
    const snowRoad = withSparkle(new THREE.MeshStandardMaterial({ map: roadMaps.map, normalMap: roadMaps.normal, normalScale: new THREE.Vector2(1, 1), roughness: 0.92, color: 0xffffff }), roadMaps.sparkle);
    // damp asphalt with puddles that mirror the sky (and, at night, the glow of the lamps and the windows)
    const asphaltRoad = new THREE.MeshStandardMaterial({ map: asphalt.map, normalMap: asphalt.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: wetRoadMap(), roughness: 1, metalness: 0.05, envMapIntensity: 1.5, color: 0xffffff });
    this.roadMat = { village: snowRoad, downtown: asphaltRoad, lake: snowRoad, harbor: asphaltRoad };
    this.groundMat = snowMat();
    this.groundMats = {
      village: this.groundMat,
      downtown: this.groundMat,
      // The frozen lake: pale, glossy ice. The harbour's water: deep and a little glassy under the floes.
      lake: new THREE.MeshStandardMaterial({ map: snow, color: 0xbfe0ff, roughness: 0.18, metalness: 0.1, envMapIntensity: 1.4 }),
      harbor: new THREE.MeshStandardMaterial({ color: 0x2a6f8f, roughness: 0.12, metalness: 0.15, envMapIntensity: 1.6 }),
    };
    // Black-ice blue and glossy: it mirrors the sky so an icy stretch reads at a glance.
    this.iceMat = new THREE.MeshStandardMaterial({ map: snow, color: 0x9fd0ff, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.8 });
    // the pavement under snow: a shovelled strip, the rest covered, with the same relief and glints as the open ground
    this.paverMat = withSparkle(new THREE.MeshStandardMaterial({ map: snowyPavementTexture(sm.map.image as HTMLCanvasElement), normalMap: sm.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.9 }), sm.sparkle, 0.8);
    const wallMaterial = (m: ReturnType<typeof wallMaps>): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ map: m.map, normalMap: m.normal, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, roughness: 0.9, metalness: 0 });
    this.wallMats = { village: wallMaterial(wallMaps('siding', 9)), downtown: wallMaterial(wallMaps('brick', 5)), harbor: wallMaterial(wallMaps('metal', 13)) };
    this.group.add(this.placed.group);
    this.tracksMat = new THREE.MeshBasicMaterial({
      map: tireTrackTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
  }

  /** Builds all geometry variants, yielding to the browser between steps so a loader can animate. */
  async prepare(onProgress: (t: number) => void): Promise<void> {
    this.planes = buildGroundPlanes();
    const themes: Theme[] = [...ZONES];
    const total = themes.length * (SIDE_VARIANTS * 2 + ROAD_VARIANTS + KERB_VARIANTS * 2) + 5;
    let done = 0;
    const tick = async (): Promise<void> => {
      done++;
      onProgress(done / total);
      await new Promise<void>((r) => setTimeout(r, 0));
    };
    for (const theme of themes) {
      const set: ThemeSet = { right: [], left: [], kerbRight: [], kerbLeft: [], road: [] };
      for (let i = 0; i < SIDE_VARIANTS; i++) {
        set.right.push(buildSide(theme, i + 1, true));
        await tick();
        set.left.push(buildSide(theme, i + 101, false));
        await tick();
      }
      for (let i = 0; i < KERB_VARIANTS; i++) {
        // only the streets with parked cars need a clear version; the lake and the harbour have none
        if (theme === 'village' || theme === 'downtown') {
          set.kerbRight.push(buildSide(theme, i + 1, true, true));
          set.kerbLeft.push(buildSide(theme, i + 101, false, true));
        }
        await tick();
        await tick();
      }
      for (let i = 0; i < ROAD_VARIANTS; i++) {
        set.road.push(buildRoadParts(theme, i + 1));
        await tick();
      }
      this.sets[theme] = set;
    }
    for (const piece of ['in', 'mid', 'out'] as const) {
      this.tunnel[piece] = [];
      for (let i = 0; i < (piece === 'mid' ? 2 : 1); i++) {
        this.tunnel[piece].push(buildTunnel(piece, i + 1));
        await tick();
      }
    }
    this.tunnelRoad.push(buildRoadParts('tunnel', 1));
    await tick();
  }

  themeAt(chunkIndex: number): Theme {
    const zone = Math.floor((Math.max(0, chunkIndex) * L) / CFG.track.zoneLength);
    return ZONES[zone % ZONES.length];
  }

  /** 0..1 how far into the current zone: used for scenery cross-fades if wanted. */
  update(playerS: number): void {
    const k0 = Math.floor(playerS / L);
    const night = nightUniform.value > 0.08;
    for (let k = k0 - BEHIND; k <= k0 + AHEAD; k++) {
      let c = this.chunks.get(k);
      const want = this.kerbAt?.(k) ?? 0;
      // a shop or a customer appeared in this stretch: swap in the street without its parked cars
      if (c && this.masks.get(k) !== want) {
        this.group.remove(c);
        c = undefined;
      }
      if (!c) {
        c = this.makeChunk(k, want);
        this.chunks.set(k, c);
        this.masks.set(k, want);
        this.group.add(c);
      }
      c.position.z = -(k * L - playerS);
      for (const m of (c.userData.poolMeshes as THREE.Mesh[] | undefined) ?? []) m.visible = night;
    }
    this.placed.begin(this.camera);
    for (const c of this.chunks.values()) {
      for (const side of (c.userData.placed as { list: Placement[]; mirror: boolean }[] | undefined) ?? []) {
        for (const p of side.list) this.placed.add(p, side.mirror, c.position.z);
      }
    }
    this.placed.end();
    for (const [k, c] of this.chunks) {
      if (k < k0 - BEHIND || k > k0 + AHEAD) {
        this.group.remove(c);
        this.chunks.delete(k);
        this.masks.delete(k);
        // Geometry is shared between chunks: only the (cheap) mesh objects are dropped.
      }
    }
  }

  private makeChunk(k: number, mask = 0): THREE.Group {
    const theme = this.themeAt(k);
    const set = this.sets[theme];
    const rng = new Rng(Math.imul(k, 2654435761) >>> 0);
    const chunk = new THREE.Group();

    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, receive = false): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = receive;
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      return m;
    };

    const piece = tunnelPiece(k, L);
    chunk.add(mesh(this.planes.road, iceAt(k * L + L / 2) ? this.iceMat : this.roadMat[piece ? 'downtown' : theme], true));
    chunk.add(mesh(this.planes.sidewalk, this.paverMat, true));
    chunk.add(mesh(theme === 'lake' || theme === 'harbor' ? this.planes.ground : this.planes.snowfield, this.groundMats[theme], true));
    if (piece) {
      // Inside the mountain: no sidewalks, no sky, just walls, ceiling lights and the road.
      const t = mesh(this.planes.tracks, this.tracksMat);
      t.renderOrder = 1;
      chunk.add(t);
      chunk.add(mesh(mergeCached(this.tunnelRoad[0], 'road'), mats.ground, true));
      const geo = rng.pick(this.tunnel[piece]);
      chunk.add(mesh(mergeCached(geo, 'side'), mats.std, true));
      if (geo.pool && geo.pool.attributes.position && geo.pool.attributes.position.count > 0) {
        const lp = mesh(geo.pool, mats.poolAlways);
        lp.renderOrder = 3;
        chunk.add(lp);
      }
      return chunk;
    }
    // Snowy roads (village, lake) carry their wheel ruts in the texture itself; plain roads get faint track decals.
    const wantTracks = rng.chance(0.6);
    if (wantTracks && (theme === 'downtown' || theme === 'harbor')) {
      const t = mesh(this.planes.tracks, this.tracksMat);
      t.renderOrder = 1;
      chunk.add(t);
    }

    const road = rng.pick(set.road);
    chunk.add(mesh(mergeCached(road, 'road'), mats.ground, true));

    // the pools of lamp light only count at night: they are not drawn at all by day (see update)
    const poolMeshes: THREE.Mesh[] = [];
    chunk.userData.poolMeshes = poolMeshes;
    const placedSides: { list: Placement[]; mirror: boolean }[] = [];
    chunk.userData.placed = placedSides;
    const addSide = (side: SideGeo, mirror: boolean): void => {
      const g = new THREE.Group();
      g.add(mesh(mergeCached(side, 'side'), mats.std, true));
      const wallMat = this.wallMats[theme];
      if (wallMat && side.wall && side.wall.attributes.position && side.wall.attributes.position.count > 0) g.add(mesh(side.wall, wallMat, true));
      if (side.pool && side.pool.attributes.position && side.pool.attributes.position.count > 0) {
        const lp = mesh(side.pool, mats.pool);
        lp.renderOrder = 3;
        g.add(lp);
        poolMeshes.push(lp);
      }
      if (side.decal.attributes.position && side.decal.attributes.position.count > 0) {
        const d = mesh(side.decal, mats.decal);
        d.renderOrder = 2;
        g.add(d);
      }
      if (side.placed?.length) placedSides.push({ list: side.placed, mirror });
      if (mirror) g.scale.x = -1;
      chunk.add(g);
    };
    const right = rng.pick(set.right);
    const left = rng.pick(set.left);
    // (the picks above are always made, so the rest of the chunk is the same with or without clear kerbs)
    addSide(mask & 2 && set.kerbRight.length ? set.kerbRight[Math.abs(k) % set.kerbRight.length] : right, false);
    addSide(mask & 1 && set.kerbLeft.length ? set.kerbLeft[Math.abs(k) % set.kerbLeft.length] : left, true);
    return chunk;
  }

  dispose(): void {
    this.group.clear();
  }
}

const mergedCache = new WeakMap<object, THREE.BufferGeometry>();
function mergeCached(parts: SideGeo | RoadParts, kind: 'side' | 'road'): THREE.BufferGeometry {
  let g = mergedCache.get(parts);
  if (!g) {
    if (kind === 'side') {
      const p = parts as SideGeo;
      g = mergePair(p.std, p.glow);
    } else {
      const p = parts as RoadParts;
      g = mergePair(mergePair(p.std, p.paint), p.glow);
    }
    mergedCache.set(parts, g);
  }
  return g;
}
