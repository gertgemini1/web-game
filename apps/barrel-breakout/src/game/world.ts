// @ts-nocheck
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Biome } from './data';

export const LANE_WIDTH = 9.2;
const SPAN = 170; // props live between z=+20 and z=-150 and wrap by exactly this span
const FRONT = 20;

function loadPbr(tl: THREE.TextureLoader, name: string, repeat: [number, number], aniso: number) {
  const t = (s: string, srgb = false) => {
    const tex = tl.load(`/assets/tex/${name}_${s}.jpg`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(...repeat);
    tex.anisotropy = aniso;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: t('diff', true), normalMap: t('nor'), roughnessMap: t('rough'), aoMap: t('ao') };
}

function makeTreeGeometry() {
  const layers: THREE.BufferGeometry[] = [];
  const tiers = [[1.0, 2.2, 1.9], [2.0, 2.0, 1.6], [3.0, 1.8, 1.3], [3.9, 1.6, 1.0], [4.7, 1.3, 0.7]];
  for (const [y, h, r] of tiers) {
    const g = new THREE.ConeGeometry(r, h, 14, 4, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), yy = p.getY(i);
      const d = Math.hypot(x, z);
      if (d > 0.05) {
        const n = 0.78 + Math.random() * 0.4;
        p.setXYZ(i, x * n, yy - (d / r) * 0.25 * Math.random(), z * n);
      }
    }
    g.translate(0, y + h / 2, 0);
    layers.push(g);
  }
  const merged = mergeGeometries(layers);
  merged.computeVertexNormals();
  return merged;
}

interface Prop { x: number; z: number; s: number; r: number }

/** Road, terrain, forest, rocks, lanterns and weather. Everything scrolls and wraps on one consistent span. */
export class World {
  group = new THREE.Group();
  roadMat: THREE.MeshStandardMaterial;
  groundMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshStandardMaterial;
  trees: Prop[] = []; rocks: Prop[] = []; lamps: Prop[] = [];
  trunkIM!: THREE.InstancedMesh; leafIM!: THREE.InstancedMesh; rockIM!: THREE.InstancedMesh;
  postIM!: THREE.InstancedMesh; lampIM!: THREE.InstancedMesh;
  weather: THREE.Points; weatherMat: THREE.PointsMaterial; weatherVel: Float32Array;
  mode: 'none' | 'embers' | 'snow' = 'none';
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private sv = new THREE.Vector3();

  constructor(tl: THREE.TextureLoader, aniso: number, rock: { geometry: THREE.BufferGeometry; material: THREE.Material }) {
    const road = loadPbr(tl, 'brown_mud_leaves_01', [2, 36], aniso);
    this.roadMat = new THREE.MeshStandardMaterial({ ...road, normalScale: new THREE.Vector2(1.4, 1.4) });
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(LANE_WIDTH, 200), this.roadMat);
    roadMesh.rotation.x = -Math.PI / 2; roadMesh.position.set(0, 0.01, -80); roadMesh.receiveShadow = true;

    const ground = loadPbr(tl, 'forest_ground_04', [50, 50], aniso);
    this.groundMat = new THREE.MeshStandardMaterial({ ...ground });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), this.groundMat);
    groundMesh.rotation.x = -Math.PI / 2; groundMesh.position.set(0, -0.02, -120); groundMesh.receiveShadow = true;
    this.group.add(roadMesh, groundMesh);

    // Forest
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });
    this.foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f4a24, roughness: 0.86, side: THREE.DoubleSide });
    for (let i = 0; i < 150; i++) {
      const side = i % 2 ? 1 : -1;
      this.trees.push({ x: side * (LANE_WIDTH / 2 + 3 + Math.random() * 26), z: FRONT - Math.random() * SPAN, s: 0.9 + Math.random() * 1.1, r: Math.random() * 6.28 });
    }
    this.trunkIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.32, 5.6, 7).translate(0, 2.8, 0), barkMat, this.trees.length);
    this.leafIM = new THREE.InstancedMesh(makeTreeGeometry(), this.foliageMat, this.trees.length);

    // Photo-scanned boulders lining the road
    for (let i = 0; i < 70; i++) {
      const side = i % 2 ? 1 : -1;
      const near = i % 3 !== 0;
      this.rocks.push({ x: side * (LANE_WIDTH / 2 + (near ? 0.6 + Math.random() * 1.4 : 4 + Math.random() * 18)), z: FRONT - Math.random() * SPAN, s: near ? 0.35 + Math.random() * 0.5 : 0.8 + Math.random() * 1.6, r: Math.random() * 6.28 });
    }
    this.rockIM = new THREE.InstancedMesh(rock.geometry, rock.material, this.rocks.length);

    // Lantern posts
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.9 });
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb347, emissiveIntensity: 6 });
    const postGeo = mergeGeometries([
      new THREE.BoxGeometry(0.22, 3.8, 0.22).translate(0, 1.9, 0),
      new THREE.BoxGeometry(0.9, 0.14, 0.14).translate(-0.4, 3.6, 0),
    ]);
    for (let z = FRONT; z > FRONT - SPAN; z -= 17) for (const side of [-1, 1]) this.lamps.push({ x: side * (LANE_WIDTH / 2 + 1), z, s: 1, r: side > 0 ? 0 : Math.PI });
    this.postIM = new THREE.InstancedMesh(postGeo, woodMat, this.lamps.length);
    this.lampIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.42, 0.3).translate(-0.8, 3.25, 0), this.lampMat, this.lamps.length);

    for (const im of [this.trunkIM, this.leafIM, this.rockIM, this.postIM]) { im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; }
    this.lampIM.frustumCulled = false;
    this.group.add(this.trunkIM, this.leafIM, this.rockIM, this.postIM, this.lampIM);

    // Weather: embers or snow
    const N = 700;
    const pos = new Float32Array(N * 3); this.weatherVel = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 60; pos[i * 3 + 1] = Math.random() * 18; pos[i * 3 + 2] = FRONT - Math.random() * 90; this.weatherVel[i] = 0.5 + Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.weatherMat = new THREE.PointsMaterial({ size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xff7a1a });
    this.weather = new THREE.Points(g, this.weatherMat); this.weather.frustumCulled = false; this.weather.visible = false;
    this.group.add(this.weather);
    this.writeAll();
  }

  applyBiome(b: Biome) {
    this.groundMat.color.setHex(b.groundTint);
    this.roadMat.color.setHex(b.roadTint);
    this.foliageMat.color.setHex(b.foliage);
    this.lampMat.emissive.setHex(b.lamp);
    this.mode = b.snow ? 'snow' : b.embers ? 'embers' : 'none';
    this.weather.visible = this.mode !== 'none';
    this.weatherMat.color.setHex(b.snow ? 0xffffff : 0xff6a1a);
    this.weatherMat.size = b.snow ? 0.16 : 0.1;
    this.weatherMat.blending = b.snow ? THREE.NormalBlending : THREE.AdditiveBlending;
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

  update(dt: number, speed: number, time: number) {
    const d = speed * dt;
    for (const list of [this.trees, this.rocks, this.lamps]) for (const p of list) { p.z += d; if (p.z > FRONT) p.z -= SPAN; }
    if (d > 0) this.writeAll();
    // world-space metres → texture units: road repeats 36 times over 200 units
    for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) {
      this.roadMat[k].offset.y += d * (36 / 200);
      this.groundMat[k].offset.y += d * (50 / 420);
    }
    if (this.weather.visible) {
      const p = this.weather.geometry.attributes.position;
      const arr = p.array as Float32Array;
      for (let i = 0; i < this.weatherVel.length; i++) {
        const v = this.weatherVel[i];
        if (this.mode === 'snow') { arr[i * 3 + 1] -= v * 1.6 * dt; arr[i * 3] += Math.sin(time + i) * 0.4 * dt; }
        else { arr[i * 3 + 1] += v * 1.4 * dt; arr[i * 3] += Math.sin(time * 2 + i) * 0.6 * dt; }
        arr[i * 3 + 2] += d;
        if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 18;
        if (arr[i * 3 + 1] > 18) arr[i * 3 + 1] = 0;
        if (arr[i * 3 + 2] > FRONT) arr[i * 3 + 2] -= 90;
      }
      p.needsUpdate = true;
    }
  }
}
