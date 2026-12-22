// @ts-nocheck
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Biome } from './data';
import { bendHook } from './bend';

export const LANE_WIDTH = 9.2;
const SPAN = 170; // props live between z=+20 and z=-150 and wrap by exactly this span
const FRONT = 20;
const ROAD_REPEAT = 36, ROAD_LEN = 200, GROUND_REPEAT = 50, GROUND_LEN = 420;

function makeTreeGeometry() {
  const layers: THREE.BufferGeometry[] = [];
  const tiers = [[1.0, 2.2, 1.9], [2.0, 2.0, 1.6], [3.0, 1.8, 1.3], [3.9, 1.6, 1.0], [4.7, 1.3, 0.7]];
  for (const [y, h, r] of tiers) {
    const g = new THREE.ConeGeometry(r, h, 16, 5, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), yy = p.getY(i); const d = Math.hypot(x, z);
      if (d > 0.05) { const n = 0.72 + Math.random() * 0.5; p.setXYZ(i, x * n, yy - (d / r) * 0.35 * Math.random(), z * n); }
    }
    g.translate(0, y + h / 2, 0); layers.push(g);
  }
  const merged = mergeGeometries(layers); merged.computeVertexNormals(); return merged;
}

function makeBlade() {
  const g = new THREE.BufferGeometry();
  const w = 0.07, h = 0.65;
  const pos = [-w, 0, 0, w, 0, 0, -w * 0.7, h * 0.4, 0.02, w * 0.7, h * 0.4, 0.02, -w * 0.35, h * 0.75, 0.06, w * 0.35, h * 0.75, 0.06, 0, h, 0.12];
  const idx = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6];
  const col: number[] = []; for (let i = 0; i < 7; i++) { const t = pos[i * 3 + 1] / h; col.push(0.25 + t * 0.75, 0.3 + t * 0.7, 0.2 + t * 0.6); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

const CLOUD_VS = `
varying vec3 vDir;
void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; }`;
const CLOUD_FS = `
uniform float uTime; uniform vec3 uColor; uniform float uCover; uniform float uOpacity; uniform vec3 uSun;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<6;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
void main(){
  if (vDir.y < 0.0) discard;
  vec2 uv = vDir.xz / (vDir.y + 0.18) * 1.4;
  uv += vec2(uTime*0.012, uTime*0.02);
  float n = fbm(uv) * 0.65 + fbm(uv*2.7 + 13.0) * 0.35;
  float c = smoothstep(1.0 - uCover, 1.0 - uCover + 0.35, n);
  float shade = fbm(uv*1.6 + vec2(0.3)) ;
  float sunAmt = pow(max(dot(normalize(vDir), normalize(uSun)), 0.0), 8.0);
  vec3 col = uColor * (0.62 + shade*0.45) + vec3(1.0,0.85,0.6) * sunAmt * 0.6;
  float horizon = smoothstep(0.0, 0.18, vDir.y);
  gl_FragColor = vec4(col, c * uOpacity * horizon);
}`;

interface Prop { x: number; z: number; s: number; r: number }

/** Road, terrain, grass, forest, rocks, lanterns, cloud layer and weather. Everything scrolls and wraps on one consistent span. */
export class World {
  group = new THREE.Group();
  tl: THREE.TextureLoader; aniso: number; texCache = new Map<string, any>();
  roadMat: THREE.MeshStandardMaterial; groundMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial; barkMat: THREE.MeshStandardMaterial; lampMat: THREE.MeshStandardMaterial;
  trees: Prop[] = []; rocks: Prop[] = []; lamps: Prop[] = [];
  trunkIM!: THREE.InstancedMesh; leafIM!: THREE.InstancedMesh; rockIM!: THREE.InstancedMesh; postIM!: THREE.InstancedMesh; lampIM!: THREE.InstancedMesh;
  grassTiles: THREE.InstancedMesh[] = []; grassMat: THREE.MeshStandardMaterial; grassLen = 60;
  clouds: THREE.Mesh; cloudU: any; timeU = { value: 0 };
  weather: THREE.Points; weatherMat: THREE.PointsMaterial; weatherVel: Float32Array; mode: Biome['weather'] = 'none';
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private sv = new THREE.Vector3();

  constructor(tl: THREE.TextureLoader, aniso: number, rock: { geometry: THREE.BufferGeometry; material: THREE.Material }, high: boolean) {
    this.tl = tl; this.aniso = aniso;
    this.roadMat = new THREE.MeshStandardMaterial({ normalScale: new THREE.Vector2(1.5, 1.5) });
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(LANE_WIDTH, ROAD_LEN, 8, 80), this.roadMat);
    roadMesh.rotation.x = -Math.PI / 2; roadMesh.position.set(0, 0.01, -80); roadMesh.receiveShadow = true;
    this.groundMat = new THREE.MeshStandardMaterial({ normalScale: new THREE.Vector2(1.2, 1.2) });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_LEN, GROUND_LEN, 40, 80), this.groundMat);
    groundMesh.rotation.x = -Math.PI / 2; groundMesh.position.set(0, -0.02, -120); groundMesh.receiveShadow = true;
    // dense vertices so the curved-world bend stays smooth
    this.group.add(roadMesh, groundMesh);

    // Forest
    this.barkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });
    this.foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f4a24, roughness: 0.86, side: THREE.DoubleSide });
    for (let i = 0; i < 160; i++) {
      const side = i % 2 ? 1 : -1;
      this.trees.push({ x: side * (LANE_WIDTH / 2 + 3.5 + Math.random() * 28), z: FRONT - Math.random() * SPAN, s: 0.9 + Math.random() * 1.2, r: Math.random() * 6.28 });
    }
    this.trunkIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.34, 5.8, 7).translate(0, 2.9, 0), this.barkMat, this.trees.length);
    this.leafIM = new THREE.InstancedMesh(makeTreeGeometry(), this.foliageMat, this.trees.length);

    for (let i = 0; i < 80; i++) {
      const side = i % 2 ? 1 : -1; const near = i % 3 !== 0;
      this.rocks.push({ x: side * (LANE_WIDTH / 2 + (near ? 0.5 + Math.random() * 1.4 : 4 + Math.random() * 20)), z: FRONT - Math.random() * SPAN, s: near ? 0.35 + Math.random() * 0.5 : 0.8 + Math.random() * 2, r: Math.random() * 6.28 });
    }
    this.rockIM = new THREE.InstancedMesh(rock.geometry, rock.material, this.rocks.length);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.9 });
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb347, emissiveIntensity: 7 });
    const postGeo = mergeGeometries([new THREE.BoxGeometry(0.22, 3.8, 0.22).translate(0, 1.9, 0), new THREE.BoxGeometry(0.9, 0.14, 0.14).translate(-0.4, 3.6, 0)]);
    for (let z = FRONT; z > FRONT - SPAN; z -= 17) for (const side of [-1, 1]) this.lamps.push({ x: side * (LANE_WIDTH / 2 + 1), z, s: 1, r: side > 0 ? 0 : Math.PI });
    this.postIM = new THREE.InstancedMesh(postGeo, woodMat, this.lamps.length);
    this.lampIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.42, 0.3).translate(-0.8, 3.25, 0), this.lampMat, this.lamps.length);
    for (const im of [this.trunkIM, this.leafIM, this.rockIM, this.postIM]) { im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; }
    this.lampIM.frustumCulled = false;
    this.group.add(this.trunkIM, this.leafIM, this.rockIM, this.postIM, this.lampIM);

    // Wind-swept grass: three leap-frogging tiles of instanced blades
    this.grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
    this.grassMat.onBeforeCompile = shader => {
      bendHook(shader); shader.uniforms.uTime = this.timeU;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float gh = position.y / 0.65;
        vec3 ip = instanceMatrix[3].xyz;
        transformed.x += sin(uTime * 2.2 + ip.z * 0.35 + ip.x * 0.2) * 0.16 * gh * gh;
        transformed.z += cos(uTime * 1.7 + ip.x * 0.3) * 0.08 * gh * gh;`);
    };
    this.grassMat.customProgramCacheKey = () => 'grass';
    const blade = makeBlade(); const per = high ? 9000 : 4000;
    for (let t = 0; t < 3; t++) {
      const im = new THREE.InstancedMesh(blade, this.grassMat, per);
      for (let i = 0; i < per; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (LANE_WIDTH / 2 + 0.2 + Math.pow(Math.random(), 1.6) * 20);
        this.q.setFromAxisAngle(this.v.set(0, 1, 0), Math.random() * 6.28);
        this.m.compose(this.v.set(x, 0, -Math.random() * this.grassLen), this.q, this.sv.set(1, 0.6 + Math.random() * 0.9, 1));
        im.setMatrixAt(i, this.m);
      }
      im.receiveShadow = true; im.frustumCulled = false; im.position.z = FRONT - t * this.grassLen + 0;
      this.grassTiles.push(im); this.group.add(im);
    }

    // Animated cloud layer over the photographed sky
    this.cloudU = { uTime: this.timeU, uColor: { value: new THREE.Color(1, 1, 1) }, uCover: { value: 0.45 }, uOpacity: { value: 0.7 }, uSun: { value: new THREE.Vector3(0.4, 0.6, 0.3) } };
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(320, 48, 24), new THREE.ShaderMaterial({ uniforms: this.cloudU, vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false }));
    this.clouds.renderOrder = -1; this.clouds.frustumCulled = false;
    this.group.add(this.clouds);

    // Weather particles
    const N = high ? 1400 : 700;
    const pos = new Float32Array(N * 3); this.weatherVel = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 60; pos[i * 3 + 1] = Math.random() * 18; pos[i * 3 + 2] = FRONT - Math.random() * 90; this.weatherVel[i] = 0.5 + Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.weatherMat = new THREE.PointsMaterial({ size: 0.12, transparent: true, depthWrite: false });
    this.weather = new THREE.Points(g, this.weatherMat); this.weather.frustumCulled = false; this.weather.visible = false;
    this.group.add(this.weather);
    this.writeAll();
  }

  private pbr(name: string, repeat: number) {
    const key = `${name}:${repeat}`;
    if (this.texCache.has(key)) return this.texCache.get(key);
    const t = (s: string, srgb = false) => {
      const tex = this.tl.load(`/assets/tex/${name}_${s}.jpg`);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat === ROAD_REPEAT ? 2 : repeat, repeat);
      tex.anisotropy = this.aniso; if (srgb) tex.colorSpace = THREE.SRGBColorSpace; return tex;
    };
    const set = { map: t('diff', true), normalMap: t('nor'), roughnessMap: t('rough') };
    this.texCache.set(key, set); return set;
  }

  applyBiome(b: Biome) {
    Object.assign(this.roadMat, this.pbr(b.road, ROAD_REPEAT)); this.roadMat.needsUpdate = true;
    Object.assign(this.groundMat, this.pbr(b.side, GROUND_REPEAT)); this.groundMat.needsUpdate = true;
    this.groundMat.color.setHex(b.groundTint); this.roadMat.color.setHex(b.roadTint);
    this.foliageMat.color.setHex(b.foliage);
    const dead = b.name === 'Infernal Wastes';
    this.leafIM.visible = !dead; this.barkMat.color.setHex(dead ? 0x161210 : 0x3b2a1e);
    this.lampMat.emissive.setHex(b.lamp);
    for (const t of this.grassTiles) t.visible = b.grass !== null;
    if (b.grass !== null) this.grassMat.color.setHex(b.grass);
    this.cloudU.uColor.value.setHex(b.clouds.color); this.cloudU.uCover.value = b.clouds.cover; this.cloudU.uOpacity.value = b.clouds.opacity;
    this.cloudU.uSun.value.set(...b.sunDir).normalize(); this.cloudSpeed = b.clouds.speed;
    this.mode = b.weather; this.weather.visible = b.weather !== 'none';
    const look = { snow: [0xffffff, 0.16, false], embers: [0xff6a1a, 0.1, true], ash: [0x9a8a80, 0.1, false], fireflies: [0xd9ff6a, 0.14, true], rain: [0xa8c0d8, 0.05, false], none: [0xffffff, 0.1, false] }[b.weather];
    this.weatherMat.color.setHex(look[0]); this.weatherMat.size = look[1];
    if (look[2]) this.weatherMat.color.multiplyScalar(3);
    this.weatherMat.blending = look[2] ? THREE.AdditiveBlending : THREE.NormalBlending; this.weatherMat.toneMapped = !look[2];
    this.weatherMat.needsUpdate = true;
  }

  private write(im: THREE.InstancedMesh, list: Prop[], i: number) {
    const p = list[i];
    this.q.setFromAxisAngle(this.v.set(0, 1, 0), p.r);
    this.m.compose(this.v.set(p.x, 0, p.z), this.q, this.sv.setScalar(p.s));
    im.setMatrixAt(i, this.m);
  }
  private writeAll() {
    this.trees.forEach((_, i) => { this.write(this.trunkIM, this.trees, i); this.write(this.leafIM, this.trees, i); });
    this.rocks.forEach((_, i) => this.write(this.rockIM, this.rocks, i));
    this.lamps.forEach((_, i) => { this.write(this.postIM, this.lamps, i); this.write(this.lampIM, this.lamps, i); });
    for (const im of [this.trunkIM, this.leafIM, this.rockIM, this.postIM, this.lampIM]) im.instanceMatrix.needsUpdate = true;
  }

  cloudSpeed = 0.6; cloudTime = 0;
  update(dt: number, speed: number, time: number) {
    const d = speed * dt;
    this.timeU.value = time; this.cloudTime += dt * this.cloudSpeed; this.cloudU.uTime = this.cloudU.uTime; // shared
    (this.clouds.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    for (const list of [this.trees, this.rocks, this.lamps]) for (const p of list) { p.z += d; if (p.z > FRONT) p.z -= SPAN; }
    if (d > 0) this.writeAll();
    for (const t of this.grassTiles) { t.position.z += d; if (t.position.z > FRONT + this.grassLen) t.position.z -= this.grassLen * 3; }
    for (const k of ['map', 'normalMap', 'roughnessMap']) {
      if (this.roadMat[k]) this.roadMat[k].offset.y += d * (ROAD_REPEAT / ROAD_LEN);
      if (this.groundMat[k]) this.groundMat[k].offset.y += d * (GROUND_REPEAT / GROUND_LEN);
    }
    if (!this.weather.visible) return;
    const arr = this.weather.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < this.weatherVel.length; i++) {
      const v = this.weatherVel[i]; const j = i * 3;
      switch (this.mode) {
        case 'snow': arr[j + 1] -= v * 1.6 * dt; arr[j] += Math.sin(time + i) * 0.4 * dt; break;
        case 'rain': arr[j + 1] -= (14 + v * 6) * dt; arr[j] += 1.5 * dt; break;
        case 'ash': arr[j + 1] -= v * 0.6 * dt; arr[j] += Math.sin(time * 0.7 + i) * 0.5 * dt; break;
        case 'fireflies': arr[j + 1] += Math.sin(time * 1.3 + i) * 0.5 * dt; arr[j] += Math.cos(time * 0.9 + i * 1.7) * 0.6 * dt; if (arr[j + 1] > 4) arr[j + 1] = 0.3; break;
        default: arr[j + 1] += v * 1.4 * dt; arr[j] += Math.sin(time * 2 + i) * 0.6 * dt;
      }
      arr[j + 2] += d;
      if (arr[j + 1] < 0) arr[j + 1] = this.mode === 'fireflies' ? 3 : 18;
      if (arr[j + 1] > 18) arr[j + 1] = 0;
      if (arr[j + 2] > FRONT) arr[j + 2] -= 90;
    }
    this.weather.geometry.attributes.position.needsUpdate = true;
  }
}
