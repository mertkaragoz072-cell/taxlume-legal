import * as THREE from 'three';
import { duskAt, nightAt, stormAt, tunnelAt } from '../core/world';
import { PAL } from './palette';
import { nightUniform } from './materials';
import type { GroundDrift, Snowfall } from './particles';
import type { Stage } from './stage';

const c = (hex: number): THREE.Color => new THREE.Color(hex);

const DAY = { top: c(PAL.skyTop), mid: c(PAL.skyMid), hor: c(PAL.skyHorizon), sun: c(0xfff0d4), sunI: 2.6, env: 1.0, cloud: c(0xffffff) };
const DUSK = { top: c(0x3d4fa6), mid: c(0xe98a6c), hor: c(0xffc9a0), sun: c(0xffa868), sunI: 1.7, cloud: c(0xffc4a8) };
const NIGHT = { top: c(0x070e33), mid: c(0x14246a), hor: c(0x2f4b8f), sun: c(0x93aaff), sunI: 0.5, env: 0.32, cloud: c(0x4b5f9c) };
const STORM = { top: c(0x93a9bd), mid: c(0xbccbd8), hor: c(0xdde7ef), sun: c(0xe6eefa), sunI: 1.5, env: 0.85, cloud: c(0xdfe6ee) };

const TUNNEL_FOG = new THREE.Color(0x1d2740);
const tmpA = new THREE.Color();

/**
 * Drives the look of the world from the distance travelled: sky colours, fog, sun, ambient light,
 * stars, the glow of windows and the strength of the snowfall (see core/world.ts for the cycle).
 */
export class Atmosphere {
  private top = new THREE.Color();
  private mid = new THREE.Color();
  private hor = new THREE.Color();
  private cloud = new THREE.Color();
  night = 0;
  storm = 0;
  /** 0..1: inside the mountain tunnel. */
  tunnel = 0;
  /** Settings (reduce motion): fewer flakes. */
  calm = false;
  /** 1 on a strong phone; the quality ladder lowers it, and with it the number of flakes drawn. */
  detail = 1;

  constructor(
    private stage: Stage,
    private snow: Snowfall,
    private drift: GroundDrift,
  ) {}

  update(playerS: number): void {
    const n = nightAt(playerS);
    const d = duskAt(playerS);
    const st = stormAt(playerS);
    const tn = tunnelAt(playerS);
    this.tunnel = tn;
    this.night = n;
    this.storm = st;
    nightUniform.value = n;

    this.top.copy(DAY.top).lerp(NIGHT.top, n).lerp(DUSK.top, d * 0.75).lerp(STORM.top, st * 0.85);
    this.mid.copy(DAY.mid).lerp(NIGHT.mid, n).lerp(DUSK.mid, d * 0.8).lerp(STORM.mid, st * 0.85);
    this.hor.copy(DAY.hor).lerp(NIGHT.hor, n).lerp(DUSK.hor, d * 0.85).lerp(STORM.hor, st * 0.9);
    this.cloud.copy(DAY.cloud).lerp(NIGHT.cloud, n).lerp(DUSK.cloud, d * 0.7).lerp(STORM.cloud, st * 0.5);
    const { sky, scene, sun } = this.stage;
    sky.setPalette(this.top, this.mid, this.hor);
    sky.setNight(n * (1 - st * 0.9), this.cloud);

    // Fog follows the horizon so the road dissolves into the sky; a blizzard closes it in.
    const fog = scene.fog as THREE.Fog;
    fog.color.copy(this.hor).lerp(TUNNEL_FOG, tn * 0.9);
    fog.near = 50 - st * 28 - tn * 8;
    fog.far = 200 - st * 80 - tn * 50;
    (scene.background as THREE.Color).copy(fog.color);
    this.stage.renderer.setClearColor(fog.color);

    // Light
    sun.color.copy(DAY.sun).lerp(NIGHT.sun, n).lerp(DUSK.sun, d * 0.8).lerp(STORM.sun, st * 0.6);
    const sunI = DAY.sunI + (NIGHT.sunI - DAY.sunI) * n + (DUSK.sunI - DAY.sunI) * d * 0.6 + (STORM.sunI - DAY.sunI) * st * 0.6;
    sun.intensity = Math.max(0.35, sunI) * (1 - tn * 0.4);
    scene.environmentIntensity = (DAY.env + (NIGHT.env - DAY.env) * n + (STORM.env - DAY.env) * st * 0.5) * (1 - tn * 0.3);
    // The sun's glare in the lens: only in clear daylight outside the tunnel
    this.stage.sunGlare = (1 - n) * (1 - st * 0.85) * (1 - tn) * (this.calm ? 0.4 : 1);
    // The grade of the post-processing camera adds punch, so the picture can be exposed a little lower.
    this.stage.renderer.toneMappingExposure = (this.stage.fx.active ? 0.93 : 1.0) + n * 0.12;
    tmpA.set(0);

    // Snow: a steady fall, heavier and wind-blown in a blizzard.
    // Wind sweeps loose snow across the road: a little always, a lot in the blizzard (and none in the tunnel).
    this.drift.setCondition((0.3 + st * 0.7) * (1 - tn) * (this.calm ? 0.4 : 1) * this.detail, 1 + st * 5);
    this.snow.setCondition((0.62 + st * 0.38) * (1 - tn) * (this.calm ? 0.45 : 1) * this.detail, (0.4 + st * 5.5) * (this.calm ? 0.4 : 1), 1 + st * 0.6);
  }
}
