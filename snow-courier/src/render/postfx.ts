import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { nightUniform } from './materials';

/**
 * The "camera" of the game: the scene is drawn in high dynamic range into an off-screen picture, and a last pass
 * turns it into what the player sees, the way a film camera and a colourist would:
 *
 *  - bloom: lamps, bulbs, tail lights and the glints on the snow spill soft light around themselves,
 *  - tone mapping and a gentle S-curve: deeper shadows and brighter highlights, instead of a flat, even picture,
 *  - colour grade: cool blue shadows, warm sunlit highlights, a little more saturation,
 *  - sharpening, a hint of colour fringing at the corners, a vignette and fine film grain,
 *  - a radial blur at the edges that grows with speed.
 *
 * It is the most expensive thing in the renderer, so it is a rung of the quality ladder: 'full' on strong phones,
 * 'lite' (grade and vignette only) a step down, 'off' (the scene is drawn straight to the screen) below that.
 */
export type FxMode = 'full' | 'lite' | 'off';

/** Bright parts above this (linear, before tone mapping) glow. Sunlit snow stays below it; lamps and glints do not. */
const BLOOM_THRESHOLD = 1.55;
const BLOOM_KNEE = 0.7;
const LEVELS = 5;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** First step of the glow chain: keep only what is bright, and shrink it by half (a soft 4x4 average). */
const PREFILTER = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
vec3 bright(vec3 c) {
  float l = max(c.r, max(c.g, c.b));
  float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float w = max(soft, l - uThreshold) / max(l, 1e-4);
  return c * w;
}
void main() {
  vec3 a = bright(texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb);
  vec3 b = bright(texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb);
  vec3 c = bright(texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb);
  vec3 d = bright(texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb);
  // a single very bright pixel (a sparkle) must not flash the whole screen: damp it by its brightness
  float wa = 1.0 / (1.0 + dot(a, vec3(0.333)));
  float wb = 1.0 / (1.0 + dot(b, vec3(0.333)));
  float wc = 1.0 / (1.0 + dot(c, vec3(0.333)));
  float wd = 1.0 / (1.0 + dot(d, vec3(0.333)));
  vec3 o = (a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd);
  gl_FragColor = vec4(min(o, vec3(24.0)), 1.0);
}`;

const DOWN = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  gl_FragColor = vec4(s * 0.125, 1.0);
}`;

/** Adds the blurred smaller level onto the bigger one (a tent filter), which widens the glow with every step. */
const UP = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uWeight;
varying vec2 vUv;
void main() {
  vec3 s = texture2D(tSrc, vUv + uTexel * vec2(-2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb * 2.0;
  s += texture2D(tSrc, vUv + uTexel * vec2( 0.0, 2.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0, 1.0)).rgb * 2.0;
  s += texture2D(tSrc, vUv + uTexel * vec2( 2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2( 1.0,-1.0)).rgb * 2.0;
  s += texture2D(tSrc, vUv + uTexel * vec2( 0.0,-2.0)).rgb;
  s += texture2D(tSrc, vUv + uTexel * vec2(-1.0,-1.0)).rgb * 2.0;
  gl_FragColor = vec4(s * (uWeight / 12.0), 1.0);
}`;

const GRADE = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform vec2 uTexel;
uniform float uBloom;
uniform float uBlur;
uniform float uTime;
uniform float uNight;
uniform float uGrain;
uniform float uVignette;
uniform float uSharp;
/* the sun on the screen: xy in picture coordinates, z how strongly its glare shows (0 when it is out of view or dark) */
uniform vec3 uSun;
varying vec2 vUv;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 q = vUv - 0.5;
  float r2 = dot(q, q);
  vec3 c;
  #ifdef FX_FULL
    // colour fringing grows towards the corners, like a real lens
    vec2 ca = q * (0.0014 * r2 * 4.0);
    float vr = texture2D(tScene, vUv + ca).r;
    float vg = texture2D(tScene, vUv).g;
    float vb = texture2D(tScene, vUv - ca).b;
    c = vec3(vr, vg, vb);
    // speed: blur along the line to the centre, only near the edges
    if (uBlur > 0.001) {
      vec2 dir = q * (uBlur * r2 * 0.5);
      vec3 acc = c;
      for (int i = 1; i < 5; i++) acc += texture2D(tScene, vUv - dir * float(i)).rgb;
      c = acc * 0.2;
    }
    // unsharp mask: crisp edges and snow grain
    vec3 n = texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb
           + texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
    c += clamp((c - n * 0.25) * uSharp, -0.35, 0.35);
    c = max(c, vec3(0.0));
    c += texture2D(tBloom, vUv).rgb * uBloom;
    if (uSun.z > 0.001) {
      // lens flare: a warm glare round the sun, and two faint ghosts on the line through the middle of the picture
      float asp = uTexel.y / uTexel.x;
      vec2 dv = (vUv - uSun.xy) * vec2(asp, 1.0);
      float rr = dot(dv, dv);
      vec3 fl = vec3(1.0, 0.9, 0.7) * (0.05 / (rr * 40.0 + 0.05));
      vec2 axis = vec2(0.5) - uSun.xy;
      for (int i = 0; i < 2; i++) {
        vec2 gp = uSun.xy + axis * (0.55 + float(i) * 0.75);
        float gr = length((vUv - gp) * vec2(asp, 1.0));
        fl += mix(vec3(0.5, 0.8, 1.0), vec3(1.0, 0.7, 0.4), float(i)) * smoothstep(0.075, 0.0, gr) * 0.05;
      }
      c += fl * uSun.z;
    }
  #else
    c = texture2D(tScene, vUv).rgb;
  #endif

  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  c = gl_FragColor.rgb; // from here on: display values (sRGB), 0..1

  // contrast: an S-curve, so shadows deepen and highlights keep their punch
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.34);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // split toning: cool, blue shadows and warm, sunlit highlights
  c *= mix(vec3(1.0), vec3(0.90, 0.97, 1.10), (1.0 - l) * (0.5 + 0.35 * uNight));
  c += vec3(0.030, 0.016, -0.012) * smoothstep(0.55, 1.0, l) * (1.0 - uNight);
  // a touch more colour
  float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l2), c, 1.13), vec3(0.0));
  // vignette: darker, bluer corners pull the eye to the rider
  float vig = smoothstep(0.18, 0.62, r2 * uVignette);
  c = mix(c, c * vec3(0.55, 0.62, 0.78), vig * 0.55);
  // film grain (and a dither that hides banding in the sky gradient)
  float gn = hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5;
  c += gn * (uGrain + 0.004);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/**
 * A picture buffer for high dynamic range: 16-bit floats, packed as 11+11+10 bits per pixel (4 bytes instead of 8, no
 * alpha), which is all the picture needs and halves the memory and the bandwidth.
 */
function target(w: number, h: number, samples: number, depth: boolean): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBFormat, samples, depthBuffer: depth, stencilBuffer: false });
  t.texture.internalFormat = 'R11F_G11F_B10F';
  return t;
}

/** What the frame loop tells the pass every frame. */
export interface FxFrame {
  /** Where the sun is on the screen (picture coordinates) and how strong its glare is (0: none). */
  sun?: THREE.Vector3;
  /** Seconds, for the grain. */
  time: number;
  /** 0..1: how fast the rider goes (drives the edge blur). */
  speed: number;
  /** Settings: no blur, no grain. */
  calm: boolean;
}

/** The high dynamic range picture, the glow chain and the last pass, and the work of drawing a frame with them. */
export class PostFx {
  mode: FxMode = 'off';
  /** True when the device can draw into a half-float texture; otherwise the scene is drawn straight to the screen. */
  readonly supported: boolean;
  /** Draw calls / triangles of the scene pass of the last frame (the numbers the performance budget is about). */
  sceneCalls = 0;
  sceneTriangles = 0;

  private scene: THREE.WebGLRenderTarget | null = null;
  private chain: THREE.WebGLRenderTarget[] = [];
  private readonly quad = new FullScreenQuad();
  private readonly pre: THREE.ShaderMaterial;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly grade: THREE.ShaderMaterial;
  private width = 2;
  private height = 2;
  private samples = 4;
  private blur = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.supported = renderer.extensions.has('EXT_color_buffer_float');
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    const tex = (): THREE.IUniform => ({ value: null });
    this.pre = mat(PREFILTER, { tSrc: tex(), uTexel: { value: new THREE.Vector2() }, uThreshold: { value: BLOOM_THRESHOLD }, uKnee: { value: BLOOM_KNEE } });
    this.down = mat(DOWN, { tSrc: tex(), uTexel: { value: new THREE.Vector2() } });
    // the "up" pass adds onto the level that is already there
    this.up = mat(
      UP,
      { tSrc: tex(), uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } },
      { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor },
    );
    this.grade = mat(
      GRADE,
      {
        tScene: tex(),
        tBloom: tex(),
        uTexel: { value: new THREE.Vector2() },
        uBloom: { value: 0.5 },
        uBlur: { value: 0 },
        uTime: { value: 0 },
        uNight: nightUniform,
        uGrain: { value: 0.03 },
        uVignette: { value: 1 },
        uSharp: { value: 0.32 },
        uSun: { value: new THREE.Vector3(0.5, 0.5, 0) },
      },
      { toneMapped: true },
    );
  }

  /** Switches the look. Cheap if nothing changes; rebuilds the picture buffers (and one shader) when it does. */
  setMode(mode: FxMode): void {
    const m = this.supported ? mode : 'off';
    if (m === this.mode) return;
    this.mode = m;
    if (m === 'off') {
      this.disposeTargets();
      return;
    }
    this.samples = m === 'full' ? 4 : 2;
    this.grade.defines = m === 'full' ? { FX_FULL: '' } : {};
    this.grade.needsUpdate = true;
    this.build();
  }

  get active(): boolean {
    return this.mode !== 'off';
  }

  /** Call with the size of the drawing buffer (pixels, not CSS pixels). */
  resize(width: number, height: number): void {
    this.width = Math.max(2, Math.floor(width));
    this.height = Math.max(2, Math.floor(height));
    if (this.active) this.build();
  }

  private build(): void {
    this.disposeTargets();
    const w = this.width;
    const h = this.height;
    // Very large screens get fewer MSAA samples: the picture buffer is the biggest thing the GPU holds.
    const samples = w * h > 2_600_000 ? Math.min(this.samples, 2) : this.samples;
    this.scene = target(w, h, samples, true);
    this.scene.texture.name = 'fx.scene';
    this.grade.uniforms.tScene.value = this.scene.texture;
    this.grade.uniforms.uTexel.value.set(1 / w, 1 / h);
    if (this.mode !== 'full') return;
    let cw = w;
    let ch = h;
    for (let i = 0; i < LEVELS; i++) {
      cw = Math.max(2, Math.round(cw / 2));
      ch = Math.max(2, Math.round(ch / 2));
      const t = target(cw, ch, 0, false);
      t.texture.name = `fx.bloom${i}`;
      this.chain.push(t);
    }
    this.grade.uniforms.tBloom.value = this.chain[0].texture;
  }

  private disposeTargets(): void {
    this.scene?.dispose();
    this.scene = null;
    for (const t of this.chain) t.dispose();
    this.chain = [];
  }

  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    const r = this.renderer;
    r.setRenderTarget(target);
    this.quad.material = material;
    this.quad.render(r);
  }

  /** Draws the scene and everything after it. */
  render(scene: THREE.Scene, camera: THREE.Camera, f: FxFrame): void {
    const r = this.renderer;
    const target = this.scene;
    if (!target) return;
    r.setRenderTarget(target);
    r.render(scene, camera);
    this.sceneCalls = r.info.render.calls;
    this.sceneTriangles = r.info.render.triangles;
    // the full-screen passes below add onto what is there: nothing may clear it
    const clear = r.autoClear;
    r.autoClear = false;

    const full = this.mode === 'full' && this.chain.length === LEVELS;
    const night = nightUniform.value;
    if (full) {
      // 1. keep the bright parts at half size, 2. shrink them step by step, 3. add them back up again, widening
      const c = this.chain;
      const pre = this.pre.uniforms;
      pre.tSrc.value = target.texture;
      pre.uTexel.value.set(1 / this.width, 1 / this.height);
      this.pass(this.pre, c[0]);
      for (let i = 1; i < LEVELS; i++) {
        const d = this.down.uniforms;
        d.tSrc.value = c[i - 1].texture;
        d.uTexel.value.set(1 / c[i - 1].width, 1 / c[i - 1].height);
        this.pass(this.down, c[i]);
      }
      for (let i = LEVELS - 1; i >= 1; i--) {
        const u = this.up.uniforms;
        u.tSrc.value = c[i].texture;
        u.uTexel.value.set(0.5 / c[i].width, 0.5 / c[i].height);
        u.uWeight.value = 0.9;
        this.pass(this.up, c[i - 1]);
      }
    }
    // Wider, stronger glow at night, when lights matter most.
    const g = this.grade.uniforms;
    g.uBloom.value = 0.42 + 0.34 * night;
    this.blur += ((f.calm ? 0 : f.speed) - this.blur) * 0.12;
    g.uBlur.value = this.blur;
    if (f.sun) (g.uSun.value as THREE.Vector3).copy(f.sun);
    g.uTime.value = f.time;
    g.uGrain.value = f.calm ? 0 : 0.028;
    g.uSharp.value = 0.3;
    this.pass(this.grade, null);
    r.autoClear = clear;
  }

  dispose(): void {
    this.disposeTargets();
    for (const m of [this.pre, this.down, this.up, this.grade]) m.dispose();
    this.quad.dispose();
  }
}
