import * as THREE from 'three';

/**
 * Vertex alpha doubles as a "glow" channel: alpha 1 = a normal lit surface,
 * alpha 0 = an emissive light (lamp, Christmas bulb, tail light) that ignores
 * lighting. That lets lit and glowing parts live in ONE geometry / draw call.
 */
/** 0 by day, 1 deep at night. Windows tagged with alpha 0.5 light up as it rises. */
export const nightUniform = { value: 0 };
/**
 * How bright glowing parts (lamps, bulbs, tail lights, lit windows) are drawn. With the post-processing camera on they
 * go well beyond white so that they bloom; drawn straight to the screen they stay close to their own colour.
 */
export const glowUniform = { value: 1.1 };

function withGlow<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = nightUniform;
    shader.uniforms.uGlow = glowUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uGlow;')
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR_ALPHA )
          // alpha 1: lit surface · ~0.5: a window that glows warm at night · 0: always glowing
          float aG = vColor.a;
          float isGlow = 1.0 - step(0.25, aG);
          float isWin = step(0.25, aG) * (1.0 - step(0.75, aG));
          diffuseColor.rgb *= vColor.rgb * (1.0 - isGlow) * (1.0 - isWin * uNight * 0.75);
          vec3 glowRGB = vColor.rgb * isGlow + mix(vColor.rgb, vec3(1.0, 0.8, 0.42), 0.85) * isWin * uNight;
        #else
          vec3 glowRGB = vec3(0.0);
        #endif`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += glowRGB * uGlow;');
  };
  m.customProgramCacheKey = () => 'glow-std';
  return m;
}

/** Makes a material's alpha follow the night: nothing by day, full at night. */
function nightPool<T extends THREE.MeshBasicMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNightP = nightUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNightP;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= smoothstep(0.1, 0.8, uNightP);');
  };
  m.customProgramCacheKey = () => 'pool-night';
  return m;
}

/**
 * A tiny, shared material set. Nearly everything in the game is one of these
 * with baked vertex colours, so the GPU state barely changes between draws.
 */
export const mats = {
  /** Lit, soft, slightly glossy "plastic toy" look (+ glow channel). */
  std: withGlow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.0 })),
  /** Car paint and glass: glossier than the toy-like world around it, so the sky and the snow slide over the bodywork. */
  car: withGlow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.3, envMapIntensity: 1.25 })),
  /** Opaque painted-on-the-road details (lane dashes, curbs). */
  ground: withGlow(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  ),
  /** Pools of lamp light on the ground: additive, so they only add light; they show up at night (see `nightPool`). */
  pool: nightPool(
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  ),
  /** The same, always on (inside the tunnel). */
  poolAlways: new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  }),
  /** Soft translucent ground decals (building shadows). */
  decal: new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }),
};

/**
 * Snow that glitters: a standard material whose lit surface gets small bright flashes from a crystal map. The flash of
 * a crystal depends on the angle you look at it from, so as the camera races over the snow the glints twinkle;
 * they only appear where the sun reaches the snow (not in shadow), and fade at night.
 */
export function withSparkle<T extends THREE.MeshStandardMaterial>(m: T, sparkle: THREE.Texture, strength = 1): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSparkle = { value: sparkle };
    shader.uniforms.uSparkleK = { value: strength };
    shader.uniforms.uNightS = nightUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSparkle;\nuniform float uSparkleK;\nuniform float uNightS;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #ifdef USE_MAP
        {
          vec4 sp = texture2D(uSparkle, vMapUv * 2.4);
          vec3 vd = normalize(vViewPosition);
          // each crystal catches the light for a short range of viewing angles
          float tw = sin(dot(vd.xy, vec2(73.0, 119.0)) + sp.g * 37.0 + vViewPosition.z * 0.7);
          tw = pow(max(tw, 0.0), 10.0);
          float lit = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) * 1.4, 0.0, 1.0);
          float glint = sp.r * tw * lit * uSparkleK * (1.0 - 0.75 * uNightS);
          reflectedLight.directSpecular += vec3(1.0, 0.96, 0.9) * glint * 2.4;
          // snow scatters light forwards: at grazing angles it takes on a soft, cool glow (sky light in the surface)
          float graze = pow(1.0 - clamp(dot(geometryViewDir, geometryNormal), 0.0, 1.0), 3.0);
          reflectedLight.indirectSpecular += vec3(0.62, 0.78, 1.0) * graze * 0.3 * (1.0 - 0.6 * uNightS);
        }
        #endif`,
      );
  };
  m.customProgramCacheKey = () => 'snow-sparkle';
  return m;
}
