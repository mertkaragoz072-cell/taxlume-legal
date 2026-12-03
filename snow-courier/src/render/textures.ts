import * as THREE from 'three';
import { Rng } from '../core/rng';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

function finish(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Draws a soft blob that wraps around the tile edges so the texture tiles seamlessly. */
function wrapBlob(ctx: CanvasRenderingContext2D, size: number, x: number, y: number, r: number, color: string, a: number): void {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      const cx = x + ox;
      const cy = y + oy;
      if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color.replace('A', String(a)));
      g.addColorStop(1, color.replace('A', '0'));
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
}

/** Fine sparkle/grain so large snow areas never look flat. */
function grain(ctx: CanvasRenderingContext2D, size: number, rng: Rng, amount: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng.next() - 0.5) * amount;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n * 0.9));
  }
  ctx.putImageData(img, 0, 0);
}

/** Tileable snow: powder-blue base, soft drifts, a sprinkle of glitter. */
export function snowTexture(seed = 3): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size, size);
  const rng = new Rng(seed);
  ctx.fillStyle = '#eef5ff';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(30, 110), 'rgba(255,255,255,A)', rng.range(0.35, 0.8));
  }
  for (let i = 0; i < 55; i++) {
    wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(24, 90), 'rgba(176,205,238,A)', rng.range(0.18, 0.4));
  }
  grain(ctx, size, rng, 9);
  // Glitter
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(255,255,255,${rng.range(0.5, 1)})`;
    const s = rng.range(0.8, 1.8);
    ctx.fillRect(rng.range(0, size), rng.range(0, size), s, s);
  }
  return finish(c);
}

/** Tileable cleared asphalt with slush and a dusting of snow, for the downtown zone. */
export function asphaltTexture(seed = 5): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size, size);
  const rng = new Rng(seed);
  ctx.fillStyle = '#6f788c';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 80; i++) {
    wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(30, 120), 'rgba(88,96,114,A)', rng.range(0.25, 0.6));
  }
  for (let i = 0; i < 40; i++) {
    wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(18, 70), 'rgba(205,220,240,A)', rng.range(0.15, 0.4));
  }
  grain(ctx, size, rng, 26);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,255,255,${rng.range(0.25, 0.7)})`;
    const s = rng.range(0.8, 2.2);
    ctx.fillRect(rng.range(0, size), rng.range(0, size), s, s);
  }
  return finish(c);
}

/**
 * Tileable worn asphalt with its relief: coarse aggregate, hairline cracks, tar seams, patched repairs, oil, a dusting of
 * road salt and slush. The normal map is made from the same drawing (cracks and seams are low, grit is high), so what
 * you see is what catches the light.
 */
export function asphaltMaps(seed = 5, size = 1024): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const [c, ctx] = canvas(size, size);
  const rng = new Rng(seed);
  const s = size / 512;
  ctx.fillStyle = '#69728a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(30, 130) * s, 'rgba(80,88,108,A)', rng.range(0.25, 0.6));
  for (let i = 0; i < 40; i++) wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(20, 80) * s, 'rgba(150,160,182,A)', rng.range(0.12, 0.3));
  // patched repairs: a rectangle of fresher, darker asphalt with a seam of tar round it
  for (let i = 0; i < 5; i++) {
    const w = rng.range(50, 150) * s;
    const h = rng.range(40, 120) * s;
    const x = rng.range(0, size - w);
    const y = rng.range(0, size - h);
    ctx.fillStyle = 'rgba(52,58,74,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(30,34,46,0.8)';
    ctx.lineWidth = 2.2 * s;
    ctx.strokeRect(x, y, w, h);
  }
  // oil and slush stains
  for (let i = 0; i < 14; i++) wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(12, 34) * s, 'rgba(34,38,52,A)', rng.range(0.25, 0.5));
  grain(ctx, size, rng, 30);
  // aggregate: pale and dark stones
  for (let i = 0; i < 2600 * s * s; i++) {
    const light = rng.chance(0.55);
    ctx.fillStyle = light ? `rgba(196,206,226,${rng.range(0.18, 0.5)})` : `rgba(30,34,46,${rng.range(0.2, 0.5)})`;
    const r = rng.range(0.7, 2.0) * s;
    ctx.fillRect(rng.range(0, size), rng.range(0, size), r, r);
  }
  // hairline cracks: wandering lines, drawn at every wrap offset so the tile still joins
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    let x = rng.range(0, size);
    let y = rng.range(0, size);
    let a = rng.range(0, Math.PI * 2);
    const segs = Math.floor(rng.range(14, 40));
    const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < segs; k++) {
      a += rng.range(-0.7, 0.7);
      x += Math.cos(a) * rng.range(4, 11) * s;
      y += Math.sin(a) * rng.range(4, 11) * s;
      pts.push([x, y]);
    }
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        pts.forEach(([px, py], k) => (k ? ctx.lineTo(px + ox, py + oy) : ctx.moveTo(px + ox, py + oy)));
        ctx.strokeStyle = 'rgba(22,26,38,0.75)';
        ctx.lineWidth = rng.range(0.9, 1.7) * s;
        ctx.stroke();
      }
    }
  }
  // long tar seams across the lane
  for (let i = 0; i < 3; i++) {
    const y = rng.range(0, size);
    ctx.fillStyle = 'rgba(26,30,42,0.6)';
    ctx.fillRect(0, y, size, 2.4 * s);
  }
  // road salt: white dust that gathers in the wheel paths
  for (let i = 0; i < 1100 * s * s; i++) {
    ctx.fillStyle = `rgba(240,246,255,${rng.range(0.12, 0.55)})`;
    const r = rng.range(0.6, 1.8) * s;
    ctx.fillRect(rng.range(0, size), rng.range(0, size), r, r);
  }
  for (let i = 0; i < 26; i++) wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(24, 70) * s, 'rgba(226,236,250,A)', rng.range(0.08, 0.22));

  // relief from the drawing: brightness is height
  const img = ctx.getImageData(0, 0, size, size);
  const h = new Float32Array(size * size);
  for (let i = 0; i < h.length; i++) h[i] = (img.data[i * 4] * 0.3 + img.data[i * 4 + 1] * 0.59 + img.data[i * 4 + 2] * 0.11) / 255;
  const [cN, ctxN] = canvas(size, size);
  const nimg = ctxN.createImageData(size, size);
  const k = 5.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (h[y * size + ((x + size - 1) % size)] - h[y * size + ((x + 1) % size)]) * k;
      const ny = (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * k;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      nimg.data[i] = (nx / len * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
    }
  }
  ctxN.putImageData(nimg, 0, 0);
  return { map: finish(c), normal: finish(cN, true, false) };
}

/** Soft, irregular double groove: tyre tracks pressed into the snow. Alpha-blended decal. */
export function tireTrackTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 512;
  const [c, ctx] = canvas(w, h);
  ctx.clearRect(0, 0, w, h);
  const rng = new Rng(11);
  for (const cx of [40, 88]) {
    let drift = 0;
    for (let y = 0; y < h; y += 2) {
      drift += (rng.next() - 0.5) * 0.25;
      drift *= 0.96;
      const wob = Math.sin(y * 0.015 + cx) * 1.6 + drift;
      const width = 9 + Math.sin(y * 0.05 + cx * 2) * 2.5;
      const a = 0.15 + Math.sin(y * 0.011 + cx) * 0.05 + rng.range(-0.015, 0.015);
      const grad = ctx.createLinearGradient(cx + wob - width, 0, cx + wob + width, 0);
      grad.addColorStop(0, 'rgba(110,140,185,0)');
      grad.addColorStop(0.5, `rgba(110,140,185,${a})`);
      grad.addColorStop(1, 'rgba(110,140,185,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx + wob - width, y, width * 2, 2);
    }
  }
  const t = finish(c, true, true);
  t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
}

/** Big soft cloud puff for the sky sprites. */
export function cloudTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 128);
  ctx.clearRect(0, 0, 256, 128);
  const puffs = [
    [70, 74, 40],
    [112, 60, 46],
    [160, 68, 42],
    [196, 80, 30],
    [40, 86, 26],
    [128, 86, 44],
  ];
  for (const [x, y, r] of puffs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return finish(c, false, true);
}

/** A soft glowing moon disc with a few craters. */
export function moonTexture(): THREE.CanvasTexture {
  const s = 128;
  const [c, ctx] = canvas(s, s);
  const halo = ctx.createRadialGradient(s / 2, s / 2, s * 0.18, s / 2, s / 2, s / 2);
  halo.addColorStop(0, 'rgba(235,242,255,0.55)');
  halo.addColorStop(1, 'rgba(235,242,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, s, s);
  const disc = ctx.createRadialGradient(s * 0.45, s * 0.42, 4, s / 2, s / 2, s * 0.22);
  disc.addColorStop(0, '#ffffff');
  disc.addColorStop(1, '#dfe8ff');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,175,215,0.35)';
  for (const [x, y, r] of [[0.46, 0.46, 0.04], [0.56, 0.54, 0.05], [0.5, 0.38, 0.025]]) {
    ctx.beginPath();
    ctx.arc(s * x, s * y, s * r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finish(c, false, true);
}

/** Embossed gold star for the coin faces. */
export function coinFaceTexture(): THREE.CanvasTexture {
  const s = 128;
  const [c, ctx] = canvas(s, s);
  const g = ctx.createRadialGradient(s * 0.4, s * 0.38, 4, s / 2, s / 2, s * 0.52);
  g.addColorStop(0, '#fff2a8');
  g.addColorStop(0.55, '#ffc92e');
  g.addColorStop(1, '#e8960c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  ctx.translate(s / 2, s / 2);
  ctx.strokeStyle = '#d58a0a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.37, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffe27a';
  ctx.strokeStyle = '#d58a0a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? s * 0.26 : s * 0.11;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  return finish(c, false, true);
}

/** Radial falloff for blob shadows under objects. */
export function blobShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(30,50,110,0.55)');
  g.addColorStop(0.6, 'rgba(30,50,110,0.25)');
  g.addColorStop(1, 'rgba(30,50,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finish(c, false, true);
}

/** Pale paving slabs with a light dusting of snow, for the sidewalks. */
export function paverTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size, size);
  const rng = new Rng(21);
  ctx.fillStyle = '#b3b9d2';
  ctx.fillRect(0, 0, size, size);
  const n = 4;
  const cell = size / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const t = rng.range(-10, 10);
      ctx.fillStyle = `rgb(${186 + t},${192 + t},${214 + t})`;
      ctx.fillRect(i * cell + 3, j * cell + 3, cell - 6, cell - 6);
    }
  }
  ctx.strokeStyle = 'rgba(120,128,160,0.55)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, size);
    ctx.moveTo(0, i * cell);
    ctx.lineTo(size, i * cell);
    ctx.stroke();
  }
  for (let i = 0; i < 46; i++) {
    wrapBlob(ctx, size, rng.range(0, size), rng.range(0, size), rng.range(20, 80), 'rgba(255,255,255,A)', rng.range(0.4, 0.85));
  }
  grain(ctx, size, rng, 8);
  return finish(c);
}


// ---------------------------------------------------------------------------
// Realistic snow: albedo + relief + glitter, from one tileable height field
// ---------------------------------------------------------------------------

/** Tileable value noise on a `cx` × `cy` lattice, bilinear with smoothstep, values 0..1 in a size×size grid. */
function tileNoise(size: number, cx: number, cy: number, rng: Rng): Float32Array {
  const lat = new Float32Array(cx * cy);
  for (let i = 0; i < lat.length; i++) lat[i] = rng.next();
  const out = new Float32Array(size * size);
  const sm = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cy;
    const y0 = Math.floor(fy);
    const ty = sm(fy - y0);
    const ya = (y0 % cy) * cx;
    const yb = ((y0 + 1) % cy) * cx;
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cx;
      const x0 = Math.floor(fx);
      const tx = sm(fx - x0);
      const xa = x0 % cx;
      const xb = (x0 + 1) % cx;
      const top = lat[ya + xa] * (1 - tx) + lat[ya + xb] * tx;
      const bot = lat[yb + xa] * (1 - tx) + lat[yb + xb] * tx;
      out[y * size + x] = top * (1 - ty) + bot * ty;
    }
  }
  return out;
}

export interface SnowMaps {
  /** Colour: blue in the hollows, bright on the crests, fine grain. */
  map: THREE.CanvasTexture;
  /** Relief: drifts, wind ripples and grain, lit by the low sun. */
  normal: THREE.CanvasTexture;
  /** Glitter: R = how strongly a crystal flashes, G = its phase. Read by the snow shader. */
  sparkle: THREE.CanvasTexture;
}

/**
 * Snow that behaves like snow: soft drifts with wind ripples, hollows tinted blue by the sky, crests bright and
 * slightly warm, a fine grain, a normal map so the low sun rakes across the relief, and a sparse crystal map that the
 * material turns into glints. Everything tiles seamlessly.
 */
export function snowMaps(seed = 7, size = 512, opts: { ruts?: boolean } = {}): SnowMaps {
  const rng = new Rng(seed);
  const n = size * size;
  const h = new Float32Array(n);
  // large drifts → small mounds
  const octaves: [number, number][] = [[3, 1], [6, 0.55], [12, 0.3], [24, 0.16], [48, 0.08]];
  let norm = 0;
  for (const [cells, amp] of octaves) {
    const nz = tileNoise(size, cells, cells, rng);
    for (let i = 0; i < n; i++) h[i] += nz[i] * amp;
    norm += amp;
  }
  // wind ripples: long, low ridges that run mostly along the road
  const ripple = tileNoise(size, 34, 5, rng);
  const ripple2 = tileNoise(size, 22, 3, rng);
  for (let i = 0; i < n; i++) h[i] = h[i] / norm + (ripple[i] - 0.5) * 0.07 + (ripple2[i] - 0.5) * 0.05;
  // fine grain
  const grainN = tileNoise(size, size / 2, size / 2, rng);
  for (let i = 0; i < n; i++) h[i] += (grainN[i] - 0.5) * 0.045;

  // The road: cars have pressed two wheel ruts into every lane, with a ridge of pushed-aside snow beside each. The
  // texture is 6 m wide (two lanes), so the middle lane sits at u = 0.27 and the outer lanes at u = 0.77.
  const rut = new Float32Array(n);
  if (opts.ruts) {
    // each wheel of each lane has its own life: ruts come and go along the road, wobble sideways, and snow blown or
    // thrown back fills them in patches. No two ruts look alike, so the road never reads as stripes.
    const wheels: { u: number; str: Float32Array; shift: Float32Array }[] = [];
    for (const lane of [0.27, 0.77]) {
      for (const wheel of [-0.125, 0.125]) {
        wheels.push({ u: lane + wheel + (rng.next() - 0.5) * 0.02, str: tileNoise(size, 1, 6 + Math.floor(rng.next() * 4), rng), shift: tileNoise(size, 1, 5, rng) });
      }
    }
    const broken = tileNoise(size, 3, 24, rng);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        let depth = 0;
        let ridge = 0;
        for (const w of wheels) {
          const str = Math.max(0, Math.min(1, (w.str[y * size] - 0.28) * 2.1));
          let d = Math.abs(u - (w.u + (w.shift[y * size] - 0.5) * 0.04));
          d = Math.min(d, 1 - d);
          depth += Math.exp(-((d / 0.03) ** 2)) * str;
          ridge += Math.exp(-(((d - 0.058) / 0.022) ** 2)) * str;
        }
        const i = y * size + x;
        rut[i] = Math.min(1, depth) * (0.5 + 0.5 * Math.min(1, broken[i] * 1.8));
        h[i] += -rut[i] * 0.17 + Math.min(1, ridge) * 0.035;
      }
    }
  }

  // colour
  const [cA, ctxA] = canvas(size, size);
  const img = ctxA.createImageData(size, size);
  for (let i = 0; i < n; i++) {
    // remap the height to 0..1 with a gentle S so crests and hollows read
    let t = (h[i] - 0.28) / 0.5;
    t = Math.min(1, Math.max(0, t));
    t = t * t * (3 - 2 * t);
    const g = (rng.next() - 0.5) * 5;
    // hollows: sky-blue shadow  ·  crests: bright, a breath of warmth from the sun
    // pressed, dirtier snow in a rut: darker and a little grey-blue
    const dark = 1 - rut[i] * 0.14;
    img.data[i * 4] = Math.min(255, (196 + t * 58 + g) * dark);
    img.data[i * 4 + 1] = Math.min(255, (214 + t * 41 + g) * (1 - rut[i] * 0.16));
    img.data[i * 4 + 2] = Math.min(255, (240 + t * 14 + g * 0.8) * (1 - rut[i] * 0.07));
    img.data[i * 4 + 3] = 255;
  }
  ctxA.putImageData(img, 0, 0);

  // relief
  const [cN, ctxN] = canvas(size, size);
  const nimg = ctxN.createImageData(size, size);
  const k = 7.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xl = h[y * size + ((x + size - 1) % size)];
      const xr = h[y * size + ((x + 1) % size)];
      const yu = h[((y + size - 1) % size) * size + x];
      const yd = h[((y + 1) % size) * size + x];
      let nx = (xl - xr) * k;
      let ny = (yd - yu) * k;
      const len = Math.hypot(nx, ny, 1);
      nx /= len;
      ny /= len;
      const i = (y * size + x) * 4;
      nimg.data[i] = (nx * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
    }
  }
  ctxN.putImageData(nimg, 0, 0);

  // glitter: a few percent of the texels are crystals
  const ssize = 256;
  const [cS, ctxS] = canvas(ssize, ssize);
  const simg = ctxS.createImageData(ssize, ssize);
  for (let i = 0; i < ssize * ssize; i++) {
    const crystal = rng.next() < 0.03;
    simg.data[i * 4] = crystal ? 120 + rng.next() * 135 : 0;
    simg.data[i * 4 + 1] = rng.next() * 255;
    simg.data[i * 4 + 2] = 0;
    simg.data[i * 4 + 3] = 255;
  }
  ctxS.putImageData(simg, 0, 0);

  const map = finish(cA);
  const normal = finish(cN, true, false);
  const sparkle = finish(cS, true, false);
  // crisp points: no mip-mapping, or they would blur into a faint haze before they could glint
  sparkle.generateMipmaps = false;
  sparkle.minFilter = THREE.NearestFilter;
  sparkle.magFilter = THREE.NearestFilter;
  sparkle.anisotropy = 1;
  return { map, normal, sparkle };
}


/**
 * A pavement under snow: the pavers show only along a shovelled strip and where the snow has thinned; everywhere
 * else it is covered, with the same crisp grain as the open ground. `snow` is the albedo canvas of `snowMaps`.
 */
export function snowyPavementTexture(snow: HTMLCanvasElement): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = canvas(size, size);
  const rng = new Rng(33);
  // the pavers underneath, darker and damp
  ctx.fillStyle = '#9aa1ba';
  ctx.fillRect(0, 0, size, size);
  const n = 4;
  const cell = size / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const t = rng.range(-9, 9);
      ctx.fillStyle = `rgb(${160 + t},${166 + t},${188 + t})`;
      ctx.fillRect(i * cell + 3, j * cell + 3, cell - 6, cell - 6);
    }
  }
  ctx.strokeStyle = 'rgba(86,94,124,0.6)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, size);
    ctx.moveTo(0, i * cell);
    ctx.lineTo(size, i * cell);
    ctx.stroke();
  }
  // the snow cover: the snow texture, masked by soft blobs and cut by a shovelled path
  const [layer, lctx] = canvas(size, size);
  lctx.drawImage(snow, 0, 0, size, size);
  const [mask, mctx] = canvas(size, size);
  for (let i = 0; i < 90; i++) wrapBlob(mctx, size, rng.range(0, size), rng.range(0, size), rng.range(40, 120), 'rgba(255,255,255,A)', rng.range(0.55, 1));
  mctx.fillStyle = 'rgba(255,255,255,0.55)';
  mctx.fillRect(0, 0, size, size);
  // the path: a strip along the length of the pavement where only thin remnants of snow are left
  mctx.globalCompositeOperation = 'destination-out';
  const path = mctx.createLinearGradient(size * 0.1, 0, size * 0.5, 0);
  path.addColorStop(0, 'rgba(0,0,0,0)');
  path.addColorStop(0.25, 'rgba(0,0,0,0.92)');
  path.addColorStop(0.75, 'rgba(0,0,0,0.92)');
  path.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = path;
  mctx.fillRect(size * 0.1, 0, size * 0.4, size);
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask, 0, 0);
  ctx.drawImage(layer, 0, 0);
  grain(ctx, size, rng, 7);
  return finish(c);
}


export interface WallMaps {
  map: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
}

/** How many metres one repeat of a wall texture covers. */
export const WALL_TILE = 2.4;

/**
 * Wall surfaces as seen at street level: brickwork (staggered courses, mortar, every brick a little different) or
 * clapboard siding (overlapping boards with a bright upper edge and a shadow line). Nearly grey, so that the colour
 * of each building (its vertex colour) decides the hue; a normal map gives the joints their depth. One tile is
 * `WALL_TILE` metres square: 12 courses of 0.2 m.
 */
export function wallMaps(kind: 'brick' | 'siding' | 'metal', seed = 5, size = 512): WallMaps {
  const rng = new Rng(seed);
  const [cA, ctxA] = canvas(size, size);
  const img = ctxA.createImageData(size, size);
  const h = new Float32Array(size * size);
  const rows = 12;
  const rowH = size / rows;
  const brickW = size / 5;
  const gap = Math.max(2, Math.round(size / 128));
  const toneOf = new Float32Array(rows * 8);
  for (let i = 0; i < toneOf.length; i++) toneOf[i] = rng.next();
  const grainRng = new Rng(seed * 13 + 1);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rowH);
    const by = y - row * rowH;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      let a: number;
      let hh: number;
      const grain = (grainRng.next() - 0.5) * 0.07;
      if (kind === 'metal') {
        // corrugated sheet: ten vertical ribs per tile, lit on one flank and shaded on the other, with faint weathering
        const ph = (x / size) * 10 * Math.PI * 2;
        const rib = Math.sin(ph);
        a = 0.8 + rib * 0.16 + grain * 0.8 - Math.max(0, Math.sin(x * 0.011 + 1.3) * Math.sin(y * 0.004 + x * 0.002)) * 0.05;
        hh = (rib + 1) / 2;
      } else if (kind === 'brick') {
        const off = (row % 2) * brickW * 0.5;
        const xx = (x + off) % size;
        const col = Math.floor(xx / brickW);
        const bx = xx - col * brickW;
        const mortar = bx < gap || by < gap * 0.8;
        const tone = toneOf[(row * 5 + col) % toneOf.length];
        if (mortar) {
          a = 0.6 + grain * 0.6;
          hh = 0;
        } else {
          // a little darker towards the bottom edge, a few darker "burnt" bricks
          a = 0.84 + tone * 0.15 - (by / rowH) * 0.06 + grain - (tone > 0.9 ? 0.1 : 0);
          const edge = Math.min(bx - gap, brickW - bx, by - gap * 0.8, rowH - by) / 5;
          hh = Math.min(1, Math.max(0, edge));
        }
      } else {
        const t = by / rowH;
        // each board: bright where the light catches its top, a shadow line under the overlap
        const line = t > 0.9;
        a = line ? 0.45 : 0.98 - t * 0.14 + grain * 0.7 + Math.sin(x * 0.045 + row * 7.3) * 0.015;
        hh = line ? 0 : 0.35 + (1 - t) * 0.65;
      }
      h[i] = hh;
      const v = Math.max(0, Math.min(1, a)) * 255;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v;
      img.data[i * 4 + 2] = v * 0.99;
      img.data[i * 4 + 3] = 255;
    }
  }
  ctxA.putImageData(img, 0, 0);
  const [cN, ctxN] = canvas(size, size);
  const nimg = ctxN.createImageData(size, size);
  const k = kind === 'brick' ? 2.6 : kind === 'metal' ? 3.4 : 1.6;
  const at = (x: number, y: number): number => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * k;
      const ny = (at(x, y - 1) - at(x, y + 1)) * k;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      nimg.data[i] = (nx / len * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
    }
  }
  ctxN.putImageData(nimg, 0, 0);
  return { map: finish(cA), normal: finish(cN, true, false) };
}


/**
 * What a wet road looks like to a light: mostly the dry, rough asphalt, with irregular puddles and wet patches where
 * it is smooth and mirrors the sky. A roughness map (read from the green channel); tiles seamlessly.
 */
export function wetRoadMap(seed = 21, size = 256): THREE.CanvasTexture {
  const rng = new Rng(seed);
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  const a = tileNoise(size, 3, 3, rng);
  const b = tileNoise(size, 8, 8, rng);
  for (let i = 0; i < size * size; i++) {
    const n = a[i] * 0.72 + b[i] * 0.28;
    const puddle = Math.min(1, Math.max(0, (n - 0.56) / 0.1));
    const sm = puddle * puddle * (3 - 2 * puddle);
    // a damp film everywhere (0.55), puddles nearly mirror-smooth (0.08)
    const rough = 0.62 + (b[i] - 0.5) * 0.18;
    const v = (rough * (1 - sm) + 0.08 * sm) * 255;
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return finish(c, true, false);
}
