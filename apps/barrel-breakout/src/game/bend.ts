// @ts-nocheck
import * as THREE from 'three';

/**
 * Curved-world projection: every vertex ahead of the squad is bent sideways (curves) and
 * vertically (crests and dips) by a quadratic of its distance. The bend happens in world space
 * inside the shared shader chunks, so the main camera, shadows and sprites all agree, and
 * gameplay stays on a straight lane.
 */
export const BEND = { value: new THREE.Vector3(0, 0, 0) };

let installed = false;
export function installBend() {
  if (installed) return; installed = true;
  const fn = `
#define BEND_WORLD 1
uniform highp vec3 uBend;
vec3 bendWorld( vec3 p ) { float d = max( 0.0, -p.z - 3.0 ); p.x += uBend.x * d * d; p.y -= uBend.y * d * d; return p; }
`;
  THREE.ShaderChunk.common += fn;
  THREE.ShaderChunk.project_vertex = `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bentWorld = modelMatrix * mvPosition;
#ifdef BEND_WORLD
bentWorld.xyz = bendWorld( bentWorld.xyz );
#endif
mvPosition = viewMatrix * bentWorld;
gl_Position = projectionMatrix * mvPosition;
`;
  THREE.ShaderChunk.worldpos_vertex = THREE.ShaderChunk.worldpos_vertex.replace(
    'worldPosition = modelMatrix * worldPosition;',
    'worldPosition = modelMatrix * worldPosition;\n#ifdef BEND_WORLD\n\tworldPosition.xyz = bendWorld( worldPosition.xyz );\n#endif',
  );
  THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace(
    'vec4 mvPosition = modelViewMatrix[ 3 ];',
    'vec4 spriteWorld = modelMatrix[ 3 ]; spriteWorld.xyz = bendWorld( spriteWorld.xyz ); vec4 mvPosition = viewMatrix * spriteWorld;',
  );
  // Hand every built-in material the shared uniform.
  THREE.Material.prototype.onBeforeCompile = function (shader) { shader.uniforms.uBend = BEND; };
}

/** For materials that need their own onBeforeCompile: call this inside it. */
export const bendHook = (shader: any) => { shader.uniforms.uBend = BEND; };
