// Usage: node tools/process-building.mjs in.glb out.glb <yawDegrees> <size> [tris] [texturePx]   (CENTER=base centres on the foot)
// <size> is the width along z, or "y:5.2" (height), "x:2.1" (width across) to size by another axis.
// Turns a raw Tripo export of a shop or a house into a game model: simplified, 1024 px texture, turned about the
// vertical axis by <yawDegrees> so that its front faces -X (the road, for a building on the right of the street), scaled so
// that it is <widthMetres> wide along z, standing on the ground (y = 0) and centred on the origin.
// Env: CENTER=base, ERR=<error>, NOTEX=1 (geometry only), SY / SZ (squash along y / z), BRIGHT=<factor> (lighten the texture), POSONLY=1 (simplify on positions only).
// Needs @gltf-transform/core, @gltf-transform/functions, meshoptimizer and sharp (install them in a scratch folder).
import { NodeIO, Document } from '@gltf-transform/core';
import { weld, simplify, textureCompress, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, outp, yawArg = '0', widthArg = '6', trisArg = '6000', texArg = '1024'] = process.argv.slice(2);
const yaw = (Number(yawArg) * Math.PI) / 180;
// <size> is a number (the width along z) or "axis:metres", e.g. "y:5.2" (a tree's height) or "x:4.4" (a car's length).
const [SIZE_AXIS, SIZE_VALUE] = /^[xyz]:/.test(widthArg) ? [widthArg[0], Number(widthArg.slice(2))] : ['z', Number(widthArg)];
const WIDTH = SIZE_VALUE;
const TARGET_TRIS = Number(trisArg);

const io = new NodeIO();
const doc = await io.read(inp);
await MeshoptSimplifier.ready;
// POSONLY=1 (env): for boxy models whose texture seams stop the simplifier early: simplify on the positions alone,
// then give every new vertex the normal and UV of the nearest original vertex (fine for a plain, evenly textured thing)
let orig = null;
if (process.env.POSONLY) {
  const p0 = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  orig = { P: Float32Array.from(p0.getAttribute('POSITION').getArray()), N: Float32Array.from(p0.getAttribute('NORMAL').getArray()), T: Float32Array.from(p0.getAttribute('TEXCOORD_0').getArray()) };
  p0.setAttribute('NORMAL', null);
  p0.setAttribute('TEXCOORD_0', null);
}
const srcMesh = doc.getRoot().listMeshes()[0];
const srcTris = srcMesh.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TARGET_TRIS / srcTris), error: Number(process.env.ERR ?? 0.05), lockBorder: false }));

const root = doc.getRoot();
const prim = root.listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION').getArray();
let N, T;
if (orig) {
  N = new Float32Array(P.length);
  T = new Float32Array((P.length / 3) * 2);
  for (let i = 0; i < P.length; i += 3) {
    let best = 0, bd = Infinity;
    for (let j = 0; j < orig.P.length; j += 3) {
      const d = (P[i] - orig.P[j]) ** 2 + (P[i + 1] - orig.P[j + 1]) ** 2 + (P[i + 2] - orig.P[j + 2]) ** 2;
      if (d < bd) { bd = d; best = j / 3; }
    }
    N.set(orig.N.subarray(best * 3, best * 3 + 3), i);
    T.set(orig.T.subarray(best * 2, best * 2 + 2), (i / 3) * 2);
  }
} else {
  N = prim.getAttribute('NORMAL').getArray();
  T = prim.getAttribute('TEXCOORD_0').getArray();
}
const I = prim.getIndices().getArray();
console.log('source tris', srcTris, '-> after simplify', I.length / 3);

// turn about y: x' = x cos + z sin, z' = -x sin + z cos (the same convention as the game's rotation.y)
const c = Math.cos(yaw), s = Math.sin(yaw);
const rot = (x, y, z) => [x * c + z * s, y, -x * s + z * c];
const turned = [];
let minY = Infinity, minZ = Infinity, maxZ = -Infinity, minX = Infinity, maxX = -Infinity;
for (let i = 0; i < P.length; i += 3) {
  const p = rot(P[i], P[i + 1], P[i + 2]);
  turned.push(p);
  minY = Math.min(minY, p[1]); minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]); minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
}
let maxY = -Infinity;
for (const p of turned) maxY = Math.max(maxY, p[1]);
const extent = { x: maxX - minX, y: maxY - minY, z: maxZ - minZ }[SIZE_AXIS];
const k = WIDTH / extent;
let cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
// CENTER=base: centre on the footprint of the lowest part (a lamp post stands on its pole, not on its arm)
if (process.env.CENTER === 'base') {
  const low = turned.filter((p) => p[1] < minY + (maxY - minY) * 0.04);
  cx = low.reduce((a, p) => a + p[0], 0) / low.length;
  cz = low.reduce((a, p) => a + p[2], 0) / low.length;
}
console.log('scale', k.toFixed(3), 'size (m): x', ((maxX - minX) * k).toFixed(2), 'y', ((maxY - minY) * k).toFixed(2), 'z', ((maxZ - minZ) * k).toFixed(2));

// SY / SZ (env): squash the model along y / z after sizing (a rock arch that is to fit a tunnel mouth)
const SY = Number(process.env.SY ?? 1), SZ = Number(process.env.SZ ?? 1);
const pos = [], nor = [];
for (let n = 0; n < turned.length; n++) {
  const p = turned[n];
  pos.push((p[0] - cx) * k, (p[1] - minY) * k * SY, (p[2] - cz) * k * SZ);
  const nn = rot(N[n * 3], N[n * 3 + 1], N[n * 3 + 2]);
  const nl = Math.hypot(nn[0], nn[1] / SY, nn[2] / SZ) || 1;
  nor.push(nn[0] / nl, nn[1] / SY / nl, nn[2] / SZ / nl);
}
let maxH = 0;
for (let i = 1; i < pos.length; i += 3) maxH = Math.max(maxH, pos[i]);
console.log('height (m)', maxH.toFixed(2));

const out = new Document();
const buffer = out.createBuffer();
const sceneN = out.createScene('building');
const mat = out.createMaterial('building').setRoughnessFactor(0.8).setMetallicFactor(0);
// NOTEX=1: geometry only, for the far version of a model (the game puts the near version's texture on it)
if (!process.env.NOTEX) {
  const srcTex = root.listMaterials()[0].getBaseColorTexture();
  let img = srcTex.getImage(), mime = srcTex.getMimeType();
  // BRIGHT=1.5 (env): a texture that came out too dark (the grey containers)
  if (process.env.BRIGHT) {
    img = await sharp(img).modulate({ brightness: Number(process.env.BRIGHT), saturation: 1.15 }).jpeg({ quality: 95 }).toBuffer();
    mime = 'image/jpeg';
  }
  const tex = out.createTexture('building_color').setImage(img).setMimeType(mime);
  mat.setBaseColorTexture(tex);
}
const mk = (arr, type, Ctor) => out.createAccessor().setType(type).setArray(new Ctor(arr)).setBuffer(buffer);
const pr = out.createPrimitive()
  .setAttribute('POSITION', mk(pos, 'VEC3', Float32Array))
  .setAttribute('NORMAL', mk(nor, 'VEC3', Float32Array))
  .setAttribute('TEXCOORD_0', mk(Array.from(T), 'VEC2', Float32Array))
  .setIndices(mk(Array.from(I), 'SCALAR', Uint32Array))
  .setMaterial(mat);
sceneN.addChild(out.createNode('body').setMesh(out.createMesh('body').addPrimitive(pr)));
// texturePx >= 2048 (and no BRIGHT): keep the exported JPEG bytes as they are (no second lossy pass)
const keepTex = Number(texArg) >= 2048;
await out.transform(...(keepTex ? [] : [textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [Number(texArg), Number(texArg)], quality: 93 })]), prune({ keepAttributes: !!process.env.NOTEX }), dedup());
await io.write(outp, out);
