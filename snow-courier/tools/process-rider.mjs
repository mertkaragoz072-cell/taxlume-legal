// Usage: node tools/process-rider.mjs in.glb out.glb
// Turns the raw Tripo courier (faces +Z, 1.0 high) into the game's rider: faces -Z, 1.7 m high, origin at the hip,
// simplified, 1024 px texture. The jacket and the helmet become separate nodes ("jacket", "helmet") whose texture
// regions are turned grey, so the game can tint them with each outfit's colours (grey x colour = shaded colour);
// everything else is "body". An empty node "head" marks the middle of the helmet (its scale is the helmet radius
// relative to 0.36 m) so the procedural hats can sit on it.
// Needs @gltf-transform/core, @gltf-transform/functions, meshoptimizer and sharp (install them in a scratch folder).
import { NodeIO, Document } from '@gltf-transform/core';
import { weld, simplify, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
// texture size in pixels (TEX=2048 for a sharper model, a bigger file)
const TEX = Number(process.env.TEX ?? 1024);

const [inp, outp] = process.argv.slice(2);
const SCALE = 1.7;
const HIP = [0, 0.3, -0.15]; // the pelvis in the raw file
// TRIS=<n> (env): triangle target (the raw Tripo export has ~19 000)
const TARGET_TRIS = Number(process.env.TRIS ?? 4800);
const FACE = [-0.041, 0.818, -0.038, 0.2]; // head centre and radius in the raw file
const GREY = 0.85; // brightness of the greyed regions (so a tint of 1.0 is near the original brightness)

const io = new NodeIO();
const doc = await io.read(inp);
await MeshoptSimplifier.ready;
const srcTris = doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3;
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: TARGET_TRIS / srcTris, error: 0.05, lockBorder: false }));
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const P = prim.getAttribute('POSITION').getArray();
const N = prim.getAttribute('NORMAL').getArray();
const T = prim.getAttribute('TEXCOORD_0').getArray();
const I = prim.getIndices().getArray();
console.log('after simplify: tris', I.length / 3);

const srcTex = doc.getRoot().listTextures()[0];
const { data, info } = await sharp(Buffer.from(srcTex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;
const px = (u, v) => {
  const x = Math.min(W - 1, Math.max(0, Math.floor(u * W)));
  const y = Math.min(H - 1, Math.max(0, Math.floor(v * H)));
  const o = (y * W + x) * 3;
  return [data[o], data[o + 1], data[o + 2]];
};
const hsv = ([r, g, b]) => {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx / 255];
};

// classify triangles (raw coordinates): red = helmet, saturated yellow/orange below the head = jacket, the rest = body
const groups = { jacket: [], helmet: [], body: [] };
for (let t = 0; t < I.length; t += 3) {
  const ids = [I[t], I[t + 1], I[t + 2]];
  let u = 0;
  let v = 0;
  let y = 0, x = 0, z = 0;
  for (const i of ids) {
    u += T[i * 2] / 3;
    v += T[i * 2 + 1] / 3;
    x += P[i * 3] / 3;
    y += P[i * 3 + 1] / 3;
    z += P[i * 3 + 2] / 3;
  }
  // the face is skin-yellow like the jacket: whatever lies inside the head sphere (raw units) stays 'body' so its lower edge is not ragged
  const inFace = Math.hypot(x - FACE[0], y - FACE[1], z - FACE[2]) < FACE[3];
  const [h, s] = hsv(px(u, v));
  let g = 'body';
  if ((h < 14 || h > 340) && s > 0.6 && y > 0.6) g = 'helmet';
  else if (!inFace && h >= 14 && h < 70 && s > 0.75 && y > 0.2 && y < 0.58) g = 'jacket';
  groups[g].push(ids);
}
console.log('jacket', groups.jacket.length, 'helmet', groups.helmet.length, 'body', groups.body.length);

// grey out the texture where the jacket / helmet triangles are
const mask = { jacket: new Uint8Array(W * H), helmet: new Uint8Array(W * H) };
for (const name of ['jacket', 'helmet']) {
  for (const ids of groups[name]) {
    const q = ids.map((i) => [T[i * 2] * W, T[i * 2 + 1] * H]);
    const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0])));
    const x1 = Math.min(W - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1])));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
    const [a, b, c] = q;
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const qx = x + 0.5;
        const qy = y + 0.5;
        const l1 = ((b[1] - c[1]) * (qx - c[0]) + (c[0] - b[0]) * (qy - c[1])) / den;
        const l2 = ((c[1] - a[1]) * (qx - c[0]) + (a[0] - c[0]) * (qy - c[1])) / den;
        const l3 = 1 - l1 - l2;
        if (l1 >= -0.02 && l2 >= -0.02 && l3 >= -0.02) mask[name][y * W + x] = 1;
      }
    }
  }
}
// Grow each mask over the pixels around it that look like the same cloth: the triangles are classified by one pixel at
// their centre, so hairlines (seams, bleed between islands, thin triangles) were left in their old colour and showed as
// scratches once the outfit tinted the rest.
const likes = {
  helmet: ([h, s]) => (h < 18 || h > 335) && s > 0.4,
  jacket: ([h, s]) => h >= 14 && h < 75 && s > 0.5,
};
for (const name of ['jacket', 'helmet']) {
  for (let pass = 0; pass < 4; pass++) {
    const add = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const k = y * W + x;
        if (mask[name][k]) continue;
        if (!(mask[name][k - 1] || mask[name][k + 1] || mask[name][k - W] || mask[name][k + W])) continue;
        const o = k * 3;
        if (likes[name](hsv([data[o], data[o + 1], data[o + 2]]))) add.push(k);
      }
    }
    for (const k of add) mask[name][k] = 1;
  }
}
for (const name of ['jacket', 'helmet']) {
  let sum = 0;
  let n = 0;
  for (let k = 0; k < W * H; k++) {
    if (mask[name][k]) {
      sum += 0.299 * data[k * 3] + 0.587 * data[k * 3 + 1] + 0.114 * data[k * 3 + 2];
      n++;
    }
  }
  const mean = sum / Math.max(1, n);
  console.log(name, 'mask pixels', n, 'mean luma', mean.toFixed(1));
  for (let k = 0; k < W * H; k++) {
    if (!mask[name][k]) continue;
    const l = ((0.299 * data[k * 3] + 0.587 * data[k * 3 + 1] + 0.114 * data[k * 3 + 2]) / mean) * GREY * 255;
    const v = Math.max(0, Math.min(255, Math.round(l)));
    data[k * 3] = data[k * 3 + 1] = data[k * 3 + 2] = v;
  }
}
const jpg = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).resize(TEX, TEX).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer();

// raw -> game space: face -Z (rotate 180 deg about Y), scale, origin at the hip
const HR = [-HIP[0], HIP[1], -HIP[2]];
const tp = (x, y, z) => [(-x - HR[0]) * SCALE, (y - HR[1]) * SCALE, (-z - HR[2]) * SCALE];
const tn = (x, y, z) => [-x, y, -z];

const out = new Document();
const buffer = out.createBuffer();
const scene = out.createScene('rider');
const mat = out.createMaterial('rider').setRoughnessFactor(0.8).setMetallicFactor(0);
mat.setBaseColorTexture(out.createTexture('rider_color').setImage(new Uint8Array(jpg)).setMimeType('image/jpeg'));
let helmetBox = null;
for (const [name, tris] of Object.entries(groups)) {
  const remap = new Map();
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  for (const tri of tris) {
    for (const i of tri) {
      if (!remap.has(i)) {
        remap.set(i, pos.length / 3);
        pos.push(...tp(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
        nor.push(...tn(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]));
        uv.push(T[i * 2], T[i * 2 + 1]);
      }
      idx.push(remap.get(i));
    }
  }
  if (name === 'helmet') {
    helmetBox = [[9, -9], [9, -9], [9, -9]];
    for (let k = 0; k < pos.length; k += 3) {
      for (let a = 0; a < 3; a++) {
        helmetBox[a][0] = Math.min(helmetBox[a][0], pos[k + a]);
        helmetBox[a][1] = Math.max(helmetBox[a][1], pos[k + a]);
      }
    }
  }
  const mk = (arr, type, C) => out.createAccessor().setType(type).setArray(new C(arr)).setBuffer(buffer);
  const pr = out
    .createPrimitive()
    .setAttribute('POSITION', mk(pos, 'VEC3', Float32Array))
    .setAttribute('NORMAL', mk(nor, 'VEC3', Float32Array))
    .setAttribute('TEXCOORD_0', mk(uv, 'VEC2', Float32Array))
    .setIndices(mk(idx, 'SCALAR', Uint32Array))
    .setMaterial(mat);
  scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(pr)));
  console.log(name, 'tris', tris.length);
}
const c = helmetBox.map(([lo, hi]) => (lo + hi) / 2);
const half = helmetBox.map(([lo, hi]) => (hi - lo) / 2);
const radius = (half[0] + half[1] + half[2]) / 3;
console.log('helmet centre', c.map((n) => n.toFixed(3)).join(','), 'half extents', half.map((n) => n.toFixed(3)).join(','), 'radius', radius.toFixed(3));
const k = radius / 0.36;
scene.addChild(out.createNode('head').setTranslation(c).setScale([k, k, k]));
await out.transform(prune({ keepLeaves: true }), dedup());
await io.write(outp, out);
console.log('written', outp);
