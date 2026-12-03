import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// The files in public/models are embedded as base64 (npm run models), so the production build stays one offline HTML file.
import { GLB_DATA } from './glb-data';
import { nightUniform } from '../materials';

/**
 * A machine made by Tripo: the body and (when the file has them) the two wheels as separate pieces. Facing -Z, standing
 * on the ground at the origin, 1 unit = 1 m. The wheel pieces are built around their own axle (`frontPos`, `rearPos`
 * are where the axles sit), so they can spin.
 */
export interface GlbModel {
  body: THREE.BufferGeometry;
  front: THREE.BufferGeometry | null;
  rear: THREE.BufferGeometry | null;
  frontPos: THREE.Vector3;
  rearPos: THREE.Vector3;
  map: THREE.Texture | null;
  /** The courier only: the jacket and the helmet are separate (tinted by the outfit), and "head" is the middle of the helmet. */
  jacket: THREE.BufferGeometry | null;
  helmet: THREE.BufferGeometry | null;
  headPos: THREE.Vector3 | null;
  /** Helmet radius relative to 0.36 m (the size the hats are built for). */
  headScale: number;
}

const cache = new Map<string, GlbModel>();

function decode(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function load(key: string, b64: string): Promise<void> {
  const buf = decode(b64);
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  const find = (name: string): THREE.Mesh | null => {
    const o = gltf.scene.getObjectByName(name);
    return o && (o as THREE.Mesh).isMesh ? (o as THREE.Mesh) : null;
  };
  const body = find('body');
  if (!body) throw new Error(`${key}.glb has no "body" mesh`);
  const front = find('wheel_front');
  const rear = find('wheel_rear');
  const map = ((body.material as THREE.MeshStandardMaterial).map ?? null) as THREE.Texture | null;
  if (map) map.anisotropy = 16;
  const head = gltf.scene.getObjectByName('head');
  cache.set(key, {
    body: body.geometry,
    front: front?.geometry ?? null,
    rear: rear?.geometry ?? null,
    frontPos: front ? front.position.clone() : new THREE.Vector3(),
    rearPos: rear ? rear.position.clone() : new THREE.Vector3(),
    map,
    jacket: find('jacket')?.geometry ?? null,
    helmet: find('helmet')?.geometry ?? null,
    headPos: head ? head.position.clone() : null,
    headScale: head ? head.scale.x : 1,
  });
}

/**
 * Loads the Tripo models once, before the game builds anything. A file that fails to load is just left out: the
 * machine is then built in code, as before, so the game always works.
 */
export async function preloadModels(): Promise<void> {
  await Promise.all(
    Object.entries(GLB_DATA).map(([key, b64]) =>
      load(key, b64).catch((e) => {
        console.warn(`model ${key} not loaded, using the built-in one:`, e);
      }),
    ),
  );
}

/** The loaded model for a machine, or undefined when there is none (not loaded yet, in tests, or the file is missing). */
export function glbModel(key: string): GlbModel | undefined {
  return cache.get(key);
}

const buildingMats = new Map<string, THREE.MeshStandardMaterial>();

/**
 * The material of a shop or a house made by Tripo: its own texture, lit by the scene. At night the bright warm parts of
 * the texture (the lit windows, the string lights) glow, like the windows of the buildings built in code.
 */
export function buildingMaterial(key: string): THREE.MeshStandardMaterial | undefined {
  const model = cache.get(key);
  if (!model) return undefined;
  let m = buildingMats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: model.map, roughness: 0.85, metalness: 0 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = nightUniform;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
          #ifdef USE_MAP
            vec3 tc = texture2D( map, vMapUv ).rgb;
            float mx = max(tc.r, max(tc.g, tc.b));
            float sat = mx - min(tc.r, min(tc.g, tc.b));
            // bright and warm: a lit window or a bulb (snow is bright but hardly saturated)
            float lit = smoothstep(0.62, 0.9, mx) * smoothstep(0.28, 0.5, sat) * step(tc.b, tc.r * 0.75);
            totalEmissiveRadiance += tc * lit * uNight * 1.3;
          #endif`,
      );
    };
    m.customProgramCacheKey = () => 'building-glow';
    buildingMats.set(key, m);
  }
  return m;
}

const plainMats = new Map<string, THREE.MeshStandardMaterial>();

/**
 * A plain lit material with the model's own texture, for the cars, the obstacles and anything else that does not glow.
 * `color` multiplies the texture: the cars are painted white in the model, so it is their paint.
 */
export function modelMaterial(key: string, color = 0xffffff): THREE.MeshStandardMaterial | undefined {
  const model = cache.get(key);
  if (!model) return undefined;
  const id = `${key}:${color}`;
  let m = plainMats.get(id);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: model.map, color, roughness: 0.7, metalness: 0.05 });
    plainMats.set(id, m);
  }
  return m;
}

/** Width (z), depth (x) and height (y) of a street model in metres, as it stands in the game (front towards -x). */
export function modelSize(key: string): { w: number; d: number; h: number } | undefined {
  const model = cache.get(key);
  if (!model) return undefined;
  if (!model.body.boundingBox) model.body.computeBoundingBox();
  const b = model.body.boundingBox!;
  return { w: b.max.z - b.min.z, d: b.max.x - b.min.x, h: b.max.y - b.min.y };
}
