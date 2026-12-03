// Usage: node tools/decimate.mjs hi.glb lo.glb <triangles>   (hi.glb is the finished near model: its UVs are used)
// Makes the far ("-lo") version of a finished model: no texture of its own (the game puts the near texture on it), but with UVs. The simplifier works on the positions alone (a texture seam
// stops it early otherwise: a tree stays at 3 600 triangles), and every new vertex takes the normal and UV of the nearest
// old one. Fine for something seen 40 m away; not for anything close.
// Needs @gltf-transform/core, @gltf-transform/functions and meshoptimizer (install them in a scratch folder).
import { NodeIO } from '@gltf-transform/core';
import { weld, simplify, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [inp, outp, trisArg = '800'] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(inp);
await MeshoptSimplifier.ready;
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const o = { P: Float32Array.from(prim.getAttribute('POSITION').getArray()), N: Float32Array.from(prim.getAttribute('NORMAL').getArray()), T: Float32Array.from(prim.getAttribute('TEXCOORD_0').getArray()) };
const before = prim.getIndices().getCount() / 3;
prim.setAttribute('NORMAL', null);
prim.setAttribute('TEXCOORD_0', null);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, Number(trisArg) / before), error: 0.3, lockBorder: false }));
const p2 = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = p2.getAttribute('POSITION').getArray();
const N = new Float32Array(P.length), T = new Float32Array((P.length / 3) * 2);
for (let i = 0; i < P.length; i += 3) {
  let best = 0, bd = Infinity;
  for (let j = 0; j < o.P.length; j += 3) {
    const d = (P[i] - o.P[j]) ** 2 + (P[i + 1] - o.P[j + 1]) ** 2 + (P[i + 2] - o.P[j + 2]) ** 2;
    if (d < bd) { bd = d; best = j / 3; }
  }
  N.set(o.N.subarray(best * 3, best * 3 + 3), i);
  T.set(o.T.subarray(best * 2, best * 2 + 2), (i / 3) * 2);
}
const buf = doc.getRoot().listBuffers()[0];
p2.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf));
p2.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(T).setBuffer(buf));
// the far version carries no texture of its own
for (const m of doc.getRoot().listMaterials()) {
  const t = m.getBaseColorTexture();
  m.setBaseColorTexture(null);
  t?.dispose();
}
await doc.transform(prune({ keepAttributes: true }));
console.log(inp.split('/').pop(), before, '->', p2.getIndices().getCount() / 3);
await io.write(outp, doc);
