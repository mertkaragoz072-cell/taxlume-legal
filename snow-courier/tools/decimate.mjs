// Usage: node tools/decimate.mjs hi.glb lo.glb <triangles>   (hi.glb is the finished near model: its texture and UVs are used)
// Makes the far ("-lo") version of a finished model: no texture of its own (the game puts the near texture on it).
// The simplifier works on the positions alone (a texture seam stops it early otherwise: a tree stays at 3 600 triangles),
// which means a far triangle can span several islands of the texture atlas. Interpolating UVs across those smears the
// atlas over the wall (zebra stripes), so every far triangle gets ONE UV for all three corners: the colour found at the
// near model's surface around it (the median of the seven nearest near triangles), i.e. a flat-coloured low-poly
// version, which is what a house 80 m away looks like anyway. Normals come from the nearest near vertex (smooth shading).
// Needs @gltf-transform/core, @gltf-transform/functions, meshoptimizer and sharp (install them in a scratch folder).
import { NodeIO } from '@gltf-transform/core';
import { weld, simplify, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [inp, outp, trisArg = '800'] = process.argv.slice(2);
const io = new NodeIO();
const doc = await io.read(inp);
await MeshoptSimplifier.ready;
const mat0 = doc.getRoot().listMaterials()[0];
const tex = mat0.getBaseColorTexture();
const { data, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const colour = (u, v) => {
  const x = Math.min(info.width - 1, Math.max(0, Math.floor(u * info.width)));
  const y = Math.min(info.height - 1, Math.max(0, Math.floor(v * info.height)));
  const o = (y * info.width + x) * 3;
  return 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
};
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const o = { P: Float32Array.from(prim.getAttribute('POSITION').getArray()), N: Float32Array.from(prim.getAttribute('NORMAL').getArray()), T: Float32Array.from(prim.getAttribute('TEXCOORD_0').getArray()), I: Uint32Array.from(prim.getIndices().getArray()) };
const before = o.I.length / 3;
// the near model's triangles: centre and the UV of the centre
const nt = before;
const C = new Float32Array(nt * 3), U = new Float32Array(nt * 2);
for (let t = 0; t < nt; t++) {
  for (let k = 0; k < 3; k++) {
    const i = o.I[t * 3 + k];
    for (let a = 0; a < 3; a++) C[t * 3 + a] += o.P[i * 3 + a] / 3;
    for (let a = 0; a < 2; a++) U[t * 2 + a] += o.T[i * 2 + a] / 3;
  }
}
prim.setAttribute('NORMAL', null);
prim.setAttribute('TEXCOORD_0', null);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, Number(trisArg) / before), error: 0.3, lockBorder: false }));
const p2 = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = p2.getAttribute('POSITION').getArray();
const I = p2.getIndices().getArray();
const nTri = I.length / 3;
const nearestVertex = (x, y, z) => {
  let best = 0, bd = Infinity;
  for (let j = 0; j < o.P.length; j += 3) {
    const d = (x - o.P[j]) ** 2 + (y - o.P[j + 1]) ** 2 + (z - o.P[j + 2]) ** 2;
    if (d < bd) { bd = d; best = j / 3; }
  }
  return best;
};
const pos = new Float32Array(nTri * 9), nor = new Float32Array(nTri * 9), uv = new Float32Array(nTri * 6);
for (let t = 0; t < nTri; t++) {
  const c = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const i = I[t * 3 + k];
    for (let a = 0; a < 3; a++) {
      pos[t * 9 + k * 3 + a] = P[i * 3 + a];
      c[a] += P[i * 3 + a] / 3;
    }
    const nv = nearestVertex(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (let a = 0; a < 3; a++) nor[t * 9 + k * 3 + a] = o.N[nv * 3 + a];
  }
  // the seven near triangles closest to this one's centre; their median colour (by brightness) gives the UV
  const near = [];
  for (let s = 0; s < nt; s++) {
    const d = (c[0] - C[s * 3]) ** 2 + (c[1] - C[s * 3 + 1]) ** 2 + (c[2] - C[s * 3 + 2]) ** 2;
    if (near.length < 7) near.push([d, s]);
    else {
      let w = 0;
      for (let q = 1; q < 7; q++) if (near[q][0] > near[w][0]) w = q;
      if (d < near[w][0]) near[w] = [d, s];
    }
  }
  const lum = near.map(([, s]) => [colour(U[s * 2], U[s * 2 + 1]), s]).sort((a, b) => a[0] - b[0]);
  const pick = lum[Math.floor(lum.length / 2)][1];
  for (let k = 0; k < 3; k++) { uv[t * 6 + k * 2] = U[pick * 2]; uv[t * 6 + k * 2 + 1] = U[pick * 2 + 1]; }
}
const buf = doc.getRoot().listBuffers()[0];
const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
const seq = new Uint32Array(nTri * 3);
for (let i = 0; i < seq.length; i++) seq[i] = i;
p2.setAttribute('POSITION', acc('VEC3', pos));
p2.setAttribute('NORMAL', acc('VEC3', nor));
p2.setAttribute('TEXCOORD_0', acc('VEC2', uv));
p2.setIndices(acc('SCALAR', seq));
// the far version carries no texture of its own
for (const m of doc.getRoot().listMaterials()) {
  const t = m.getBaseColorTexture();
  m.setBaseColorTexture(null);
  t?.dispose();
}
await doc.transform(prune({ keepAttributes: true }));
console.log(inp.split('/').pop(), before, '->', nTri);
await io.write(outp, doc);
