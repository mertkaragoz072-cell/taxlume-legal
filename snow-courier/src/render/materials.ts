import * as THREE from 'three';

/**
 * Vertex alpha doubles as a "glow" channel: alpha 1 = a normal lit surface,
 * alpha 0 = an emissive light (lamp, Christmas bulb, tail light) that ignores
 * lighting. That lets lit and glowing parts live in ONE geometry / draw call.
 */
/** 0 by day, 1 deep at night. Windows tagged with alpha 0.5 light up as it rises. */
export const nightUniform = { value: 0 };

function withGlow<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = nightUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += glowRGB * 1.1;');
  };
  m.customProgramCacheKey = () => 'glow-std';
  return m;
}

/**
 * A tiny, shared material set. Nearly everything in the game is one of these
 * with baked vertex colours, so the GPU state barely changes between draws.
 */
export const mats = {
  /** Lit, soft, slightly glossy "plastic toy" look (+ glow channel). */
  std: withGlow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.0 })),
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
