import * as THREE from 'three';

const MAX = 900;

const vert = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
uniform float uScale;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // fade out as a puff gets close to the lens instead of filling the screen
  vAlpha = aAlpha * smoothstep(1.2, 4.5, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, aSize * uScale / max(0.5, -mv.z));
}`;

const frag = /* glsl */ `
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p) * 2.0;
  float a = smoothstep(1.0, 0.35, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}`;

interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
  drag: number;
  /** Opacity multiplier: soft powder clouds are see-through, sparks are not. */
  a: number;
}

/** CPU particle pool rendered as one Points draw call: snow spray, coin sparkles, crash puffs. */
export class Particles {
  readonly points: THREE.Points;
  private ps: P[] = [];
  private pos = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private col = new Float32Array(MAX * 3);
  private material: THREE.ShaderMaterial;
  private tmp = new THREE.Color();

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    geo.setDrawRange(0, 0);
  }

  /** Pixels per world unit at distance 1 (call on resize / fov change). */
  setScale(heightPx: number, fovDeg: number): void {
    this.material.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  emit(o: Partial<P> & { x: number; y: number; z: number; color?: THREE.ColorRepresentation }): void {
    if (this.ps.length >= MAX) this.ps.shift();
    this.tmp.set(o.color ?? 0xffffff);
    this.ps.push({
      x: o.x,
      y: o.y,
      z: o.z,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      vz: o.vz ?? 0,
      life: o.max ?? 0.6,
      max: o.max ?? 0.6,
      size: o.size ?? 0.3,
      grow: o.grow ?? 0,
      gravity: o.gravity ?? 0,
      drag: o.drag ?? 0,
      a: o.a ?? 1,
      r: this.tmp.r,
      g: this.tmp.g,
      b: this.tmp.b,
    });
  }

  /** `scroll` moves the world towards the camera (m this frame) so effects stay glued to the road. */
  update(dt: number, scroll: number): void {
    let n = 0;
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.ps.splice(i, 1);
      }
    }
    for (const p of this.ps) {
      p.vy -= p.gravity * dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt + scroll;
      if (p.y < 0.05 && p.gravity > 0) {
        p.y = 0.05;
        p.vy *= -0.2;
      }
      const t = 1 - p.life / p.max;
      this.pos[n * 3] = p.x;
      this.pos[n * 3 + 1] = p.y;
      this.pos[n * 3 + 2] = p.z;
      this.size[n] = p.size * (1 + p.grow * t);
      this.alpha[n] = Math.min(1, (1 - t) * 1.6) * p.a;
      this.col[n * 3] = p.r;
      this.col[n * 3 + 1] = p.g;
      this.col[n * 3 + 2] = p.b;
      n++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const name of ['position', 'aSize', 'aAlpha', 'aColor']) g.getAttribute(name).needsUpdate = true;
  }

  clear(): void {
    this.ps.length = 0;
  }
}

const snowVert = /* glsl */ `
attribute vec4 aSeed; // x,y,z start, w = id (0..1)
uniform float uTime;
uniform float uDist;
uniform float uScale;
uniform float uSize;
uniform float uDensity;
uniform float uWind;
uniform float uSizeMul;
varying float vAlpha;
varying float vSoft;
void main() {
  if (aSeed.w > uDensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; vSoft = 0.0; return; }
  float id = aSeed.w;
  float kind = fract(id * 91.7);           // 0..1: most flakes are small, a few are big and out of focus
  float ph = id * 6.2831;
  vec3 p = aSeed.xyz;
  // big flakes sink slower and flutter more, like real ones
  float fall = uTime * (1.5 + fract(id * 7.31) * 1.5) * (1.1 - 0.35 * kind);
  p.y = mod(p.y - fall, 26.0) - 2.0;
  p.x += sin(uTime * (0.55 + kind) + ph) * (0.3 + kind * 0.55) + uTime * uWind * (0.55 + kind * 0.7);
  p.z += cos(uTime * (0.45 + kind * 0.8) + ph * 1.7) * 0.45;
  p.x = mod(p.x + 16.0, 32.0) - 16.0;
  p.z = mod(p.z + uDist, 80.0) - 70.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float s = uSize * uSizeMul * (0.4 + kind * kind * 2.4);
  gl_PointSize = clamp(s * uScale / max(0.5, -mv.z), 1.0, 44.0);
  vSoft = smoothstep(0.55, 1.0, kind);
  vAlpha = smoothstep(80.0, 28.0, -mv.z) * smoothstep(0.2, 1.4, -mv.z) * (0.5 + 0.5 * kind) ;
}`;

const snowFrag = /* glsl */ `
uniform float uStreak;
varying float vAlpha;
varying float vSoft;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  // flying fast, the flakes smear into short streaks
  q.y *= mix(1.0, 0.5, uStreak);
  float d = length(q) * 2.0;
  float crisp = smoothstep(1.0, 0.15, d);
  crisp = crisp * crisp * (0.55 + 0.6 * smoothstep(0.5, 0.0, d)); // soft disc with a brighter heart
  float blur = smoothstep(1.0, 0.0, d) * 0.45;                       // out-of-focus flakes: a faint wide glow
  float a = mix(crisp, blur, vSoft) * vAlpha;
  if (a < 0.015) discard;
  gl_FragColor = vec4(1.0, 1.0, 1.0, min(a, 0.95));
}`;

/** Falling snow: animated entirely on the GPU, wrapped around the camera. */
export class Snowfall {
  readonly points: THREE.Points;
  private material: THREE.ShaderMaterial;

  constructor(count = 5200) {
    const seeds = new Float32Array(count * 4);
    let s = 12345;
    const rnd = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = (rnd() - 0.5) * 32;
      seeds[i * 4 + 1] = rnd() * 26 - 2;
      seeds[i * 4 + 2] = rnd() * 80 - 70;
      seeds[i * 4 + 3] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    this.material = new THREE.ShaderMaterial({
      vertexShader: snowVert,
      fragmentShader: snowFrag,
      uniforms: {
        uTime: { value: 0 },
        uDist: { value: 0 },
        uScale: { value: 600 },
        uSize: { value: 0.16 },
        uDensity: { value: 0.58 },
        uWind: { value: 0.4 },
        uSizeMul: { value: 1 },
        uStreak: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  setScale(heightPx: number, fovDeg: number): void {
    this.material.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  /** density 0..1 of the flakes shown, sideways wind (m/s) and a size multiplier. */
  setCondition(density: number, wind: number, sizeMul: number): void {
    const u = this.material.uniforms;
    u.uDensity.value = density;
    u.uWind.value = wind;
    u.uSizeMul.value = sizeMul;
  }

  private lastTime = 0;
  private lastDist = 0;
  private smoothSpeed = 0;

  update(time: number, dist: number): void {
    const u = this.material.uniforms;
    u.uTime.value = time;
    u.uDist.value = dist;
    // How fast the rider moves through the flakes decides how much they smear (ignoring restarts and teleports).
    const dt = time - this.lastTime;
    const dd = dist - this.lastDist;
    if (dt > 0.001 && dd >= 0 && dd < 5) this.smoothSpeed += (dd / dt - this.smoothSpeed) * Math.min(1, dt * 4);
    else if (dd < 0 || dd >= 5) this.smoothSpeed = 0;
    this.lastTime = time;
    this.lastDist = dist;
    u.uStreak.value = Math.min(1, Math.max(0, (this.smoothSpeed - 12) / 30));
  }
}


const driftVert = /* glsl */ `
attribute vec4 aSeed; // x, y, z start, w = id
uniform float uTime;
uniform float uDist;
uniform float uScale;
uniform float uWind;
uniform float uStrength;
varying float vAlpha;
void main() {
  float id = aSeed.w;
  if (id > uStrength) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return; }
  vec3 p = aSeed.xyz;
  // gusts: the wind pushes the snow across the road in waves
  float gust = 0.55 + 0.45 * sin(uTime * 0.8 + p.z * 0.11 + id * 3.0);
  float speed = (1.2 + fract(id * 5.3) * 2.6) * (0.5 + uWind * 0.18) * (0.6 + gust);
  p.x = mod(p.x + uTime * speed + 18.0, 36.0) - 18.0;
  p.y = 0.04 + fract(id * 9.1) * 0.55 + sin(uTime * 1.7 + id * 40.0) * 0.07;
  p.z = mod(p.z + uDist, 64.0) - 52.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((0.2 + fract(id * 17.3) * 0.5) * uScale / max(0.5, -mv.z), 1.0, 30.0);
  vAlpha = smoothstep(55.0, 14.0, -mv.z) * smoothstep(0.6, 2.2, -mv.z) * (0.18 + 0.25 * gust) * (0.5 + 0.5 * fract(id * 3.7));
}`;

const driftFrag = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  q.x *= 0.38; // long wisps, stretched along the wind
  float d = length(q) * 2.0;
  float a = smoothstep(1.0, 0.0, d) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(1.0, 1.0, 1.0, a);
}`;

/** Snow blown low across the road by the wind: the thing that makes a snowy road feel cold and alive. */
export class GroundDrift {
  readonly points: THREE.Points;
  private material: THREE.ShaderMaterial;

  constructor(count = 900) {
    const seeds = new Float32Array(count * 4);
    let s = 987654;
    const rnd = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = (rnd() - 0.5) * 36;
      seeds[i * 4 + 1] = 0;
      seeds[i * 4 + 2] = rnd() * 64 - 52;
      seeds[i * 4 + 3] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    this.material = new THREE.ShaderMaterial({
      vertexShader: driftVert,
      fragmentShader: driftFrag,
      uniforms: { uTime: { value: 0 }, uDist: { value: 0 }, uScale: { value: 600 }, uWind: { value: 1 }, uStrength: { value: 0.4 } },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  setScale(heightPx: number, fovDeg: number): void {
    this.material.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  }

  /** strength 0..1: how much snow is on the move (0 = none), wind in m/s. */
  setCondition(strength: number, wind: number): void {
    this.material.uniforms.uStrength.value = strength;
    this.material.uniforms.uWind.value = wind;
  }

  update(time: number, dist: number): void {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uDist.value = dist;
  }
}
