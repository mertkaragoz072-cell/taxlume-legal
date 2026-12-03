// Usage: node tools/process-model.mjs <scooter|moto|snowmobile> in.glb out.glb
// Turns a raw Tripo export (forward = -X) into a game model: simplified, 1024 px texture, facing -Z, scaled to metres,
// standing on the ground, with the two wheels split off as separate nodes built around their axles.
// Needs @gltf-transform/core, @gltf-transform/functions, meshoptimizer and sharp (install them in a scratch folder).
import { NodeIO, Document } from '@gltf-transform/core';
import { weld, simplify, textureCompress, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
// texture size in pixels (TEX=2048 for a sharper model, a bigger file)
const TEX = Number(process.env.TEX ?? 1024);

const CONFIGS = {
  // SCALE: file units -> metres. Axles are (x, y) in file space; TYRE_R / TYRE_HALF pick the triangles that spin with a wheel.
  // FRONT_Z_TARGET: where the game wants the front axle (m).
  scooter: { SCALE: 1.95, FRONT_AXLE: [-0.39, 0.117], REAR_AXLE: [0.344, 0.11], TYRE_R: 0.122, TYRE_HALF: 0.075, FRONT_Z_TARGET: -0.82 },
  // A machine without wheels (skis and a track): everything stays in one body. DZ shifts it along z (m).
  snowmobile: { SCALE: 3.0, SPLIT: false, DZ: -0.15, FRONT_AXLE: [0, 0], REAR_AXLE: [0, 0], TYRE_R: 0, TYRE_HALF: 0, FRONT_Z_TARGET: 0 },
  moto: { SCALE: 2.5, FRONT_AXLE: [-0.328, 0.172], REAR_AXLE: [0.339, 0.167], TYRE_R: 0.178, TYRE_HALF: 0.07, FRONT_Z_TARGET: -0.95 },
};
const [name, inp, outp] = process.argv.slice(2);
const { SCALE, FRONT_AXLE, REAR_AXLE, TYRE_R, TYRE_HALF, FRONT_Z_TARGET, SPLIT = true, DZ } = CONFIGS[name];
// TRIS=<n> (env): triangle target (the raw Tripo export has ~19 000)
const TARGET_TRIS = Number(process.env.TRIS ?? 5800);

const io = new NodeIO();
const doc = await io.read(inp);
await MeshoptSimplifier.ready;
const srcTris = doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3;
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: TARGET_TRIS / srcTris, error: 0.05, lockBorder: false }));

const root = doc.getRoot();
const prim = root.listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION').getArray(), N = prim.getAttribute('NORMAL').getArray(), T = prim.getAttribute('TEXCOORD_0').getArray();
const I = prim.getIndices().getArray();
console.log('after simplify: tris', I.length / 3, 'verts', P.length / 3);

// file space -> game space: (x,y,z) -> (-z, y, x) * SCALE, shifted along z so the front axle sits at FRONT_Z_TARGET
const dz = DZ ?? FRONT_Z_TARGET - FRONT_AXLE[0] * SCALE;
const tp = (x, y, z) => [-z * SCALE, y * SCALE, x * SCALE + dz];
const tn = (x, y, z) => [-z, y, x];
const front = [0, FRONT_AXLE[1] * SCALE, FRONT_AXLE[0] * SCALE + dz];
const rear = [0, REAR_AXLE[1] * SCALE, REAR_AXLE[0] * SCALE + dz];

const groups = { body: [], wheel_front: [], wheel_rear: [] };
const inWheel = (cx, cy, cz, ax) => Math.hypot(cx - ax[0], cy - ax[1]) < TYRE_R && Math.abs(cz) < TYRE_HALF;
for (let t = 0; t < I.length; t += 3) {
  const ids = [I[t], I[t + 1], I[t + 2]];
  let cx = 0, cy = 0, cz = 0;
  for (const i of ids) { cx += P[i * 3] / 3; cy += P[i * 3 + 1] / 3; cz += P[i * 3 + 2] / 3; }
  const g = !SPLIT ? 'body' : inWheel(cx, cy, cz, FRONT_AXLE) ? 'wheel_front' : inWheel(cx, cy, cz, REAR_AXLE) ? 'wheel_rear' : 'body';
  groups[g].push(ids);
}

const out = new Document();
const buffer = out.createBuffer();
const sceneN = out.createScene(name);
const mat = out.createMaterial(name).setRoughnessFactor(0.7).setMetallicFactor(0);
// copy the (single) texture over
const srcMat = root.listMaterials()[0];
const srcTex = srcMat.getBaseColorTexture();
const tex = out.createTexture(name + '_color').setImage(srcTex.getImage()).setMimeType(srcTex.getMimeType());
mat.setBaseColorTexture(tex);

for (const [gname, tris] of Object.entries(groups)) {
  const remap = new Map(); const pos = [], nor = [], uv = [], idx = [];
  const origin = gname === 'wheel_front' ? front : gname === 'wheel_rear' ? rear : [0, 0, 0];
  for (const tri of tris) for (const i of tri) {
    if (!remap.has(i)) {
      remap.set(i, pos.length / 3);
      const p = tp(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      pos.push(p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]);
      nor.push(...tn(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]));
      uv.push(T[i * 2], T[i * 2 + 1]);
    }
    idx.push(remap.get(i));
  }
  console.log(gname, 'tris', tris.length, 'verts', pos.length / 3);
  if (!tris.length) continue;
  const mk = (arr, type, Ctor) => out.createAccessor().setType(type).setArray(new Ctor(arr)).setBuffer(buffer);
  const pr = out.createPrimitive()
    .setAttribute('POSITION', mk(pos, 'VEC3', Float32Array))
    .setAttribute('NORMAL', mk(nor, 'VEC3', Float32Array))
    .setAttribute('TEXCOORD_0', mk(uv, 'VEC2', Float32Array))
    .setIndices(mk(idx, 'SCALAR', Uint32Array))
    .setMaterial(mat);
  const node = out.createNode(gname).setMesh(out.createMesh(gname).addPrimitive(pr)).setTranslation(origin);
  sceneN.addChild(node);
}
// TEX >= 2048: keep the exported JPEG bytes as they are (no second lossy pass)
await out.transform(...(TEX >= 2048 ? [] : [textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [TEX, TEX], quality: 90 })]), prune(), dedup());
await io.write(outp, out);
console.log('written', outp);
