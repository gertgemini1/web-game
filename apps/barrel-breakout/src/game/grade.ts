// @ts-nocheck
import * as THREE from 'three';

/** Filmic grade after tone mapping: contrast, saturation, tint, vignette, subtle chromatic fringe and grain. */
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 },
    uContrast: { value: 1.06 }, uSaturation: { value: 1.08 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
    uVignette: { value: 0.32 }, uFringe: { value: 0.0016 }, uGrain: { value: 0.012 }, uFlash: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uContrast, uSaturation, uVignette, uFringe, uGrain, uFlash; uniform vec3 uTint;
    varying vec2 vUv;
    float rand(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 dir = vUv - 0.5; float d = length(dir);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + dir * uFringe * d * 4.0).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - dir * uFringe * d * 4.0).b;
      col *= uTint;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      col *= 1.0 - smoothstep(0.35, 0.95, d) * uVignette;
      col += (rand(vUv * 731.0 + uTime) - 0.5) * uGrain;
      col += vec3(1.0, 0.85, 0.7) * uFlash;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};
