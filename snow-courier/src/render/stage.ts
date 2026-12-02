import * as THREE from 'three';
import { PAL } from './palette';
import { glowUniform } from './materials';
import { PostFx, type FxFrame, type FxMode } from './postfx';
import { Sky } from './sky';

const SUN_DIR = new THREE.Vector3(0.55, 0.66, -0.5).normalize();

/** Renderer, scene, lights, sky and the shared environment map. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.1, 250);
  readonly sun = new THREE.DirectionalLight(0xfff0d4, 2.6);
  readonly sky = new Sky();
  readonly fx: PostFx;
  /** What the frame loop tells the post-processing camera (speed, grain time, reduced motion). */
  readonly frame: FxFrame = { time: 0, speed: 0, calm: false, sun: new THREE.Vector3(0.5, 0.5, 0) };
  /** 0..1 how bright the day is for the sun's glare (set by the atmosphere). */
  sunGlare = 0;
  /** Draw calls / triangles of the scene pass of the last frame (the budget the tests watch). */
  drawCalls = 0;
  triangles = 0;
  private shadowsOn = true;
  private shadowSize = 1024;

  constructor(canvas: HTMLCanvasElement) {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(PAL.fog);
    // Several passes draw per frame: count them ourselves (see render()).
    renderer.info.autoReset = false;
    this.renderer = renderer;
    this.fx = new PostFx(renderer);

    const scene = this.scene;
    scene.background = new THREE.Color(PAL.fog);
    scene.fog = new THREE.Fog(PAL.fog, 55, 200);
    scene.add(this.sky.group);

    // Image-based ambient light from a hand-made gradient dome: blue above, snow below.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene();
    env.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(50, 32, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: {},
          vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
          fragmentShader: `varying vec3 d; void main(){
            vec3 top = vec3(0.30,0.58,1.0);
            vec3 hor = vec3(0.92,0.97,1.0);
            vec3 gnd = vec3(0.86,0.92,1.0);
            vec3 c = d.y > 0.0 ? mix(hor, top, smoothstep(0.0,0.9,d.y)) : mix(hor, gnd, smoothstep(0.0,0.6,-d.y));
            // a warm patch where the sun is, for soft specular warmth
            float s = max(dot(d, normalize(vec3(0.55,0.66,-0.5))), 0.0);
            c += vec3(1.0,0.85,0.6) * pow(s, 14.0) * 1.4;
            gl_FragColor = vec4(c,1.0);
          }`,
        }),
      ),
    );
    scene.environment = pmrem.fromScene(env, 0.03).texture;
    scene.environmentIntensity = 1.0;
    pmrem.dispose();

    // Sun with a tight shadow box that follows the rider.
    const sun = this.sun;
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -13;
    sc.right = 13;
    sc.top = 38;
    sc.bottom = -26;
    sc.near = 1;
    sc.far = 90;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    scene.add(sun, sun.target);
  }

  get sunDirection(): THREE.Vector3 {
    return SUN_DIR;
  }

  /** Shadows on or off, and how sharp they are (texels of the sun's shadow map per side). */
  setShadows(on: boolean, size = 1024): void {
    if (size !== this.shadowSize) {
      this.shadowSize = size;
      const sh = this.sun.shadow;
      sh.mapSize.set(size, size);
      sh.map?.dispose();
      sh.map = null;
    }
    if (on === this.shadowsOn) return;
    this.shadowsOn = on;
    this.sun.castShadow = on;
    this.renderer.shadowMap.enabled = on;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
  }

  /** How the picture is finished (bloom, colour grade, vignette, grain): the top rungs of the quality ladder. */
  setFx(mode: FxMode): void {
    this.fx.setMode(mode);
    // Glowing parts go beyond white only when something turns that into a soft halo.
    glowUniform.value = this.fx.active ? 2.6 : 1.1;
  }

  /** Keeps the shadow frustum centred on the action, snapped to texels to avoid shimmer. */
  followSun(x: number, z: number): void {
    const sun = this.sun;
    const texel = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
    const sx = Math.round(x / texel) * texel;
    const sz = Math.round(z / texel) * texel;
    sun.target.position.set(sx, 0, sz);
    sun.position.copy(SUN_DIR).multiplyScalar(40).add(sun.target.position);
    sun.target.updateMatrixWorld();
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Keep ~3 lanes in view on tall phones (wide vertical FOV), sane FOV on desktop.
    const hFov = THREE.MathUtils.degToRad(56);
    const v = 2 * Math.atan(Math.tan(hFov / 2) / aspect);
    this.baseFov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(v), 56, 92);
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.fx.resize(size.x, size.y);
  }

  baseFov = 70;

  render(): void {
    const r = this.renderer;
    r.info.reset();
    if (this.fx.active) {
      // the sun's place on the screen, for the lens flare (only while it is in front of the camera and not far outside the frame)
      const sun = this.frame.sun!;
      const v = SUN_DIR.clone().multiplyScalar(100).add(this.camera.position).project(this.camera);
      const inFront = v.z < 1;
      const out = Math.max(Math.abs(v.x), Math.abs(v.y));
      const edge = 1 - Math.min(1, Math.max(0, (out - 0.9) / 0.5));
      sun.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, inFront ? this.sunGlare * edge : 0);
      this.fx.render(this.scene, this.camera, this.frame);
      this.drawCalls = this.fx.sceneCalls;
      this.triangles = this.fx.sceneTriangles;
    } else {
      r.render(this.scene, this.camera);
      this.drawCalls = r.info.render.calls;
      this.triangles = r.info.render.triangles;
    }
  }
}
