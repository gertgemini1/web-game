// @ts-nocheck
import * as THREE from 'three';
import type { Archetype, Hero } from './data';

/** Body parts bolted onto the rigged bones, so every enemy and hero has its own silhouette. */
const geo = new Map<string, THREE.BufferGeometry>();
const G = (key: string, make: () => THREE.BufferGeometry) => { let g = geo.get(key); if (!g) { g = make(); geo.set(key, g); } return g; };

export function bone(root: THREE.Object3D, name: string) {
  return root.getObjectByName(`mixamorig:${name}`) ?? root.getObjectByName(`mixamorig${name}`);
}
/** Bones in these rigs are scaled; returns a factor that turns metres into bone-local units. */
const unit = (b: THREE.Object3D) => 1 / b.getWorldScale(new THREE.Vector3()).x;

function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, k: number, pos: number[], rot: number[] = [0, 0, 0], scale: number[] = [1, 1, 1], shadow = true) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(pos[0] * k, pos[1] * k, pos[2] * k); mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.scale.set(scale[0] * k, scale[1] * k, scale[2] * k); mesh.castShadow = shadow; parent.add(mesh); return mesh;
}

const cone = () => G('cone', () => new THREE.ConeGeometry(0.035, 0.24, 10).translate(0, 0.12, 0));
const curved = () => G('curved', () => new THREE.TorusGeometry(0.11, 0.022, 6, 14, Math.PI * 0.9));
const box = () => G('box', () => new THREE.BoxGeometry(1, 1, 1));
const sphere = () => G('sphere', () => new THREE.SphereGeometry(1, 16, 12));
const dome = () => G('dome', () => new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
const ring = () => G('ring', () => new THREE.TorusGeometry(0.16, 0.012, 8, 32));
const oct = () => G('oct', () => new THREE.OctahedronGeometry(0.06, 0).scale(0.7, 1.8, 0.7));
const cyl = () => G('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 14, 1, true));

export function decorateEnemy(root: THREE.Object3D, arch: Archetype, mats: THREE.Material[]) {
  const head = bone(root, 'Head'), chest = bone(root, 'Spine2'), ls = bone(root, 'LeftShoulder'), rs = bone(root, 'RightShoulder');
  if (!head || !chest) return;
  const glowCol = new THREE.Color(arch.glow);
  const glow = new THREE.MeshBasicMaterial({ color: glowCol.clone().multiplyScalar(3), toneMapped: false });
  const horn = new THREE.MeshStandardMaterial({ color: arch.kind === 'demon' ? 0x1a1210 : 0xd8d0bc, roughness: 0.4, metalness: 0.15 });
  const metal = new THREE.MeshStandardMaterial({ color: new THREE.Color(arch.skin).lerp(new THREE.Color(0x8a9099), 0.5), roughness: 0.3, metalness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({ color: new THREE.Color(arch.skin).multiplyScalar(0.55), roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.25, metalness: 1 });
  mats.push(glow, horn, metal, cloth, gold);
  const kh = unit(head), kc = unit(chest);

  if (arch.kind !== 'human') {
    const eyes = G('eye', () => new THREE.SphereGeometry(0.022, 8, 6));
    for (const sx of [-1, 1]) add(head, eyes, glow, kh, [sx * 0.035, 0.07, 0.085], [0, 0, 0], [1, 1, 1], false);
  }
  for (const sx of [-1, 1]) {
    if (arch.horns === 1) add(head, cone(), horn, kh, [sx * 0.07, 0.15, 0.02], [-0.5, 0, -sx * 0.7]);
    if (arch.horns === 2) add(head, curved(), horn, kh, [sx * 0.06, 0.16, -0.04], [0, Math.PI / 2, sx > 0 ? 0.3 : Math.PI - 0.3], [1.2, 1.2, 1.2]);
    if (arch.horns === 3) { add(head, cone(), horn, kh, [sx * 0.06, 0.16, 0.03], [-0.2, 0, -sx * 0.4], [1.3, 1.6, 1.3]); add(head, cone(), horn, kh, [sx * 0.1, 0.1, -0.02], [-1.0, 0, -sx * 1.1]); }
  }
  for (const g of arch.gear) {
    if (g === 'spikes') for (let i = 0; i < 5; i++) add(chest, cone(), horn, kc, [(i % 2 ? 0.05 : -0.05) * (i > 2 ? 1.4 : 1), 0.02 + i * 0.05, -0.12], [-1.9, 0, 0], [1, 0.8 + (i % 3) * 0.2, 1]);
    if (g === 'crystals') for (const [b, sx] of [[ls, 1], [rs, -1]] as const) if (b) for (let i = 0; i < 3; i++) add(b, oct(), glow, unit(b), [sx * 0.02 * i, 0.1 + i * 0.03, (i - 1) * 0.05], [0.3 * i, 0, sx * (0.3 + i * 0.3)], [1, 1, 1], false);
    if (g === 'plates') {
      for (const b of [ls, rs]) if (b) add(b, sphere(), metal, unit(b), [0, 0.12, 0], [0, 0, 0], [0.1, 0.06, 0.11]);
      add(chest, box(), metal, kc, [0, 0.08, 0.1], [0.15, 0, 0], [0.26, 0.2, 0.05]);
    }
    if (g === 'crest') add(head, box(), arch.kind === 'human' ? cloth : glow, kh, [0, 0.21, -0.02], [0, 0, 0], [0.02, 0.09, 0.26], false);
    if (g === 'halo') add(head, ring(), glow, kh, [0, 0.34, -0.03], [Math.PI / 2 - 0.2, 0, 0], [1, 1, 1], false);
    if (g === 'crown') { add(head, cyl(), gold, kh, [0, 0.19, 0], [0, 0, 0], [0.1, 0.05, 0.1]); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(head, cone(), gold, kh, [Math.cos(a) * 0.095, 0.2, Math.sin(a) * 0.095], [0, 0, 0], [0.6, 0.4, 0.6]); } }
    if (g === 'tusks') for (const sx of [-1, 1]) add(head, cone(), horn, kh, [sx * 0.04, 0.0, 0.1], [0.6, 0, sx * 0.3], [0.6, 0.5, 0.6]);
    if (g === 'hood') add(head, dome(), cloth, kh, [0, 0.07, -0.01], [-0.25, 0, 0], [0.135, 0.17, 0.15]);
    if (g === 'antlers') for (const sx of [-1, 1]) { add(head, cone(), horn, kh, [sx * 0.06, 0.16, -0.02], [-0.3, 0, -sx * 0.5], [0.6, 1.5, 0.6]); add(head, cone(), horn, kh, [sx * 0.12, 0.27, -0.06], [-0.2, 0, -sx * 1.2], [0.5, 0.8, 0.5]); }
    if (g === 'flames') for (const b of [ls, rs]) if (b) for (let i = 0; i < 3; i++) add(b, cone(), glow, unit(b), [(i - 1) * 0.04, 0.14, (i - 1) * 0.03], [0, 0, (i - 1) * 0.3], [1.1, 0.9 + i * 0.25, 1.1], false);
  }
}

export function decorateHero(root: THREE.Object3D, hero: Hero, mats: THREE.Material[]) {
  const head = bone(root, 'Head'), chest = bone(root, 'Spine2'), ls = bone(root, 'LeftShoulder'), rs = bone(root, 'RightShoulder');
  if (!head || !chest) return;
  const tint = new THREE.Color(hero.tint);
  const gearMat = new THREE.MeshStandardMaterial({ color: tint.clone().lerp(new THREE.Color(0x3a3f2a), 0.35), roughness: 0.6, metalness: 0.2 });
  const accent = new THREE.MeshBasicMaterial({ color: new THREE.Color(hero.accent).multiplyScalar(2.5), toneMapped: false });
  const strap = new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: 0.85 });
  mats.push(gearMat, accent, strap);
  const kh = unit(head), kc = unit(chest);
  if (hero.head === 'helmet') add(head, dome(), gearMat, kh, [0, 0.085, 0.0], [-0.1, 0, 0], [0.125, 0.13, 0.14]);
  if (hero.head === 'beret') add(head, sphere(), gearMat, kh, [0.02, 0.17, -0.01], [0, 0, -0.25], [0.11, 0.035, 0.12]);
  if (hero.head === 'hood') add(head, dome(), gearMat, kh, [0, 0.07, -0.015], [-0.3, 0, 0], [0.135, 0.17, 0.15]);
  if (hero.head === 'visor') { add(head, dome(), gearMat, kh, [0, 0.085, 0], [-0.1, 0, 0], [0.125, 0.13, 0.14]); add(head, box(), accent, kh, [0, 0.075, 0.1], [0, 0, 0], [0.17, 0.035, 0.03], false); }
  if (hero.head === 'mohawk') for (let i = 0; i < 5; i++) add(head, box(), accent, kh, [0, 0.18 + Math.sin(i / 4 * Math.PI) * 0.02, 0.06 - i * 0.04], [0, 0, 0], [0.02, 0.07, 0.035], false);
  if (hero.pack) { add(chest, box(), gearMat, kc, [0, 0.05, -0.15], [0, 0, 0], [0.24, 0.28, 0.12]); add(chest, box(), accent, kc, [0, 0.12, -0.215], [0, 0, 0], [0.14, 0.02, 0.01], false); }
  if (hero.pads) for (const b of [ls, rs]) if (b) add(b, sphere(), gearMat, unit(b), [0, 0.12, 0], [0, 0, 0], [0.09, 0.05, 0.1]);
  add(chest, box(), strap, kc, [0, 0.05, 0.095], [0, 0, 0.6], [0.04, 0.34, 0.02]);
}
