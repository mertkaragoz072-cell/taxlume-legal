import * as THREE from 'three';
import { PAL } from './palette';
import { cloudTexture, moonTexture } from './textures';

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the far plane
}`;

const frag = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y, -0.1, 1.0);
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
  c = mix(c, uTop, smoothstep(0.22, 0.85, h));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const ridgeVert = /* glsl */ `
attribute float aShade;
varying float vShade;
void main() {
  vShade = aShade;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // part of the sky: always behind the world
}`;

const ridgeFrag = /* glsl */ `
uniform vec3 uValley;
uniform vec3 uSnow;
uniform vec3 uHaze;
varying float vShade;
void main() {
  vec3 rock = mix(uValley, uSnow, smoothstep(0.25, 0.85, vShade));
  // the foot of the mountains dissolves into the haze of the horizon
  vec3 c = mix(uHaze, rock, smoothstep(0.02, 0.3, vShade));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** A ring of snowy mountains around the horizon: jagged, periodic in the angle so it closes without a seam. */
function ridgeGeometry(radius: number, peak: number, seed: number, segs = 160): THREE.BufferGeometry {
  const pos: number[] = [];
  const shade: number[] = [];
  const idx: number[] = [];
  const f = [
    [3, 0.3, 1.0 + seed],
    [7, 0.2, 2.3 + seed * 2],
    [13, 0.14, 0.4 + seed * 3],
    [29, 0.08, 1.7 + seed],
    [47, 0.05, 0.9 + seed * 5],
  ];
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    let h = 0.42;
    for (const [k, a, ph] of f) h += a * Math.sin(k * th + ph);
    // sharp tops: fold the noise so the summits are peaks, not hills
    h += 0.1 * Math.abs(Math.sin(19 * th + seed * 4)) + 0.06 * Math.abs(Math.sin(61 * th + seed));
    h = Math.max(0.05, h);
    const top = peak * h;
    const x = Math.cos(th) * radius;
    const z = Math.sin(th) * radius;
    pos.push(x, -8, z, x, top * 0.45, z, x, top, z);
    shade.push(0, 0.38, 1);
    if (i < segs) {
      const a = i * 3;
      const b = a + 3;
      idx.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Gradient sky dome plus a few drifting clouds. Follows the camera. */
export class Sky {
  readonly group = new THREE.Group();
  private clouds: THREE.Sprite[] = [];
  private uniforms = {
    uTop: { value: new THREE.Color(PAL.skyTop) },
    uMid: { value: new THREE.Color(PAL.skyMid) },
    uHorizon: { value: new THREE.Color(PAL.skyHorizon) },
  };
  private stars: THREE.Points;
  private moon: THREE.Sprite;
  /** The two mountain rings (far and near) and how much of the horizon haze each one takes on. */
  private ridges: { mat: THREE.ShaderMaterial; haze: number; dark: number }[] = [];

  constructor() {
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), mat);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    // Snowy mountains on the horizon: two rings, the far one paler and hazier than the near one.
    for (const [radius, peak, seed, haze, dark] of [[290, 78, 1.1, 0.55, 0.97], [270, 40, 3.7, 0.3, 0.9]] as const) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: ridgeVert,
        fragmentShader: ridgeFrag,
        uniforms: { uValley: { value: new THREE.Color() }, uSnow: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() } },
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Mesh(ridgeGeometry(radius, peak, seed), mat);
      mesh.renderOrder = -8;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.ridges.push({ mat, haze, dark });
    }

    // Stars and a moon that fade in with the night.
    const starPos: number[] = [];
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 260; i++) {
      const th = rnd() * Math.PI * 2;
      const y = 0.12 + rnd() * 0.88;
      const r = Math.sqrt(1 - y * y);
      starPos.push(Math.cos(th) * r * 280, y * 280, Math.sin(th) * r * 280);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      sg,
      new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    );
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    this.group.add(this.stars);
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.moon.position.set(-70, 95, -255);
    this.moon.scale.set(46, 46, 1);
    this.moon.renderOrder = -8;
    this.group.add(this.moon);

    const tex = cloudTexture();
    const spots: [number, number, number, number][] = [
      [-120, 52, -270, 46],
      [90, 78, -285, 58],
      [-30, 40, -300, 38],
      [190, 46, -240, 44],
      [-210, 74, -170, 50],
      [20, 96, -230, 40],
    ];
    for (const [x, y, z, s] of spots) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.7, depthWrite: false, fog: false }),
      );
      sp.position.set(x, y, z);
      sp.scale.set(s * 2, s, 1);
      sp.renderOrder = -9;
      this.group.add(sp);
      this.clouds.push(sp);
    }
  }

  /** Sets the three gradient colours of the dome. */
  setPalette(top: THREE.Color, mid: THREE.Color, horizon: THREE.Color): void {
    this.uniforms.uTop.value.copy(top);
    this.uniforms.uMid.value.copy(mid);
    this.uniforms.uHorizon.value.copy(horizon);
    // Mountains take the colours of the sky: rock in the sky's shadow, snow lit by it, hazier the further away.
    for (const r of this.ridges) {
      const u = r.mat.uniforms;
      u.uHaze.value.copy(horizon);
      u.uValley.value.copy(mid).lerp(horizon, r.haze).multiplyScalar(r.dark * 0.9);
      u.uSnow.value.copy(horizon).lerp(new THREE.Color(1, 1, 1), 0.45 * (1 - r.haze * 0.5)).multiplyScalar(r.dark);
    }
  }

  /** Night 0..1: stars and moon fade in, clouds darken. */
  setNight(n: number, cloudTint: THREE.Color): void {
    (this.stars.material as THREE.PointsMaterial).opacity = Math.min(1, Math.max(0, (n - 0.35) / 0.5));
    (this.moon.material as THREE.SpriteMaterial).opacity = Math.min(0.95, Math.max(0, (n - 0.4) / 0.4));
    for (const c of this.clouds) (c.material as THREE.SpriteMaterial).color.copy(cloudTint);
  }

  update(dt: number, cameraPos: THREE.Vector3): void {
    this.group.position.copy(cameraPos);
    for (const [i, c] of this.clouds.entries()) {
      c.position.x += dt * (1.2 + (i % 3) * 0.6);
      if (c.position.x > 260) c.position.x = -260;
    }
  }
}
