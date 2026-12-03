// Usage: node tools/process-building.mjs in.glb out.glb <yawDegrees> <size> [tris] [texturePx]   (CENTER=base centres on the foot)
// <size> is the width along z, or "y:5.2" (height), "x:2.1" (width across) to size by another axis.
// Turns a raw Tripo export of a shop or a house into a game model: simplified, 1024 px texture, turned about the
// vertical axis by <yawDegrees> so that its front faces -X (the road, for a building on the right of the street), scaled so
// that it is <widthMetres> wide along z, standing on the ground (y = 0) and centred on the origin.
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
const srcMesh = doc.getRoot().listMeshes()[0];
const srcTris = srcMesh.listPrimitives().reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, TARGET_TRIS / srcTris), error: Number(process.env.ERR ?? 0.05), lockBorder: false }));

const root = doc.getRoot();
const prim = root.listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION').getArray(), N = prim.getAttribute('NORMAL').getArray(), T = prim.getAttribute('TEXCOORD_0').getArray();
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

const pos = [], nor = [];
for (let n = 0; n < turned.length; n++) {
  const p = turned[n];
  pos.push((p[0] - cx) * k, (p[1] - minY) * k, (p[2] - cz) * k);
  nor.push(...rot(N[n * 3], N[n * 3 + 1], N[n * 3 + 2]));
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
  const tex = out.createTexture('building_color').setImage(srcTex.getImage()).setMimeType(srcTex.getMimeType());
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
await out.transform(
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [Number(texArg), Number(texArg)], quality: 72 }),
  prune(), dedup(),
);
await io.write(outp, out);
