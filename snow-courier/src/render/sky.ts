import * as THREE from 'three';
import { PAL } from './palette';
import { cloudTexture } from './textures';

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

/** Gradient sky dome plus a few drifting clouds. Follows the camera. */
export class Sky {
  readonly group = new THREE.Group();
  private clouds: THREE.Sprite[] = [];

  constructor() {
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uTop: { value: new THREE.Color(PAL.skyTop) },
        uMid: { value: new THREE.Color(PAL.skyMid) },
        uHorizon: { value: new THREE.Color(PAL.skyHorizon) },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), mat);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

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

  update(dt: number, cameraPos: THREE.Vector3): void {
    this.group.position.copy(cameraPos);
    for (const [i, c] of this.clouds.entries()) {
      c.position.x += dt * (1.2 + (i % 3) * 0.6);
      if (c.position.x > 260) c.position.x = -260;
    }
  }
}
