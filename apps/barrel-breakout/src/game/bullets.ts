// @ts-nocheck
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WEAPONS } from './data';

// Every projectile is modelled pointing down -Z: a metal/body part (lit PBR, vertex coloured)
// and a glow part (HDR additive, picked up by bloom). Each weapon gets its own pair of instanced meshes.
const BRASS = 0xc9a227, COPPER = 0xb87333, LEAD = 0x6e6e72, STEEL = 0x8a9099, DARK = 0x22252a, TUNGSTEN = 0x4a4f57, OLIVE = 0x4b5320;

function part(g: THREE.BufferGeometry, color: number, t: (g: THREE.BufferGeometry) => void = () => {}) {
  t(g);
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  const c = new THREE.Color(color); const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
const alongZ = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2); // cylinder/cone axis Y → -Z (tip forward)
const merge = (parts: THREE.BufferGeometry[]) => (parts.length ? mergeGeometries(parts) : null);

function ogiveBullet(len: number, cal: number, jacket = COPPER) {
  return [
    part(new THREE.CylinderGeometry(cal, cal * 0.85, len * 0.6, 12), jacket, g => { alongZ(g); g.translate(0, 0, len * 0.1); }),
    part(new THREE.ConeGeometry(cal, len * 0.45, 12), jacket, g => { alongZ(g); g.translate(0, 0, -len * 0.42); }),
  ];
}
function streak(len: number, w: number, offset = 0) {
  return new THREE.CylinderGeometry(w * 0.2, w, len, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, len / 2 + offset);
}
function fins(n: number, z: number, span: number, len: number, color: number) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(part(new THREE.BoxGeometry(0.008, span, len), color, g => { g.translate(0, span / 2, z); g.rotateZ((i / n) * Math.PI * 2); }));
  return out;
}

function design(idx: number) {
  const w = WEAPONS[idx]; const k = 0.55 + idx * 0.012; // later weapons fire bigger rounds
  const body: THREE.BufferGeometry[] = []; const glow: THREE.BufferGeometry[] = [];
  switch (w.shape) {
    case 'bullet': {
      body.push(...ogiveBullet(0.32 * k, 0.045 * k, idx > 3 ? 0x9a5a2a : COPPER));
      glow.push(streak(0.9 * k, 0.03 * k, 0.15 * k));
      break;
    }
    case 'tracer': {
      body.push(...ogiveBullet(0.26 * k, 0.035 * k));
      glow.push(streak(1.8 * k + idx * 0.04, 0.05 * k, 0.1), new THREE.SphereGeometry(0.05 * k, 8, 6).translate(0, 0, 0.1 * k));
      break;
    }
    case 'slug': {
      if (idx === 9) { // Drum Striker fires flechette bundles
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; body.push(part(new THREE.CylinderGeometry(0.008, 0.012, 0.3, 5), STEEL, g => { alongZ(g); g.translate(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0); }), ...fins(3, 0.15, 0.025, 0.06, STEEL).map(f => f.translate(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0))); }
      } else {
        const n = idx === 7 ? 6 : 8;
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = i % 2 ? 0.07 : 0.11; body.push(part(new THREE.IcosahedronGeometry(0.035 * (idx === 8 ? 1.15 : 1), 1), LEAD, g => g.translate(Math.cos(a) * r, Math.sin(a) * r, (i % 3) * 0.04))); }
        body.push(part(new THREE.CylinderGeometry(0.06, 0.08, 0.08, 10), 0xb22222, g => { alongZ(g); g.translate(0, 0, 0.18); })); // wad
      }
      glow.push(new THREE.SphereGeometry(0.16, 10, 8).scale(1, 1, 2).translate(0, 0, 0.1));
      break;
    }
    case 'sabot': {
      const L = 0.6 + (idx - 10) * 0.12;
      body.push(part(new THREE.CylinderGeometry(0.022, 0.03, L, 10), idx >= 26 ? DARK : TUNGSTEN, alongZ));
      body.push(part(new THREE.ConeGeometry(0.022, 0.12, 10), STEEL, g => { alongZ(g); g.translate(0, 0, -L / 2 - 0.06); }));
      body.push(...fins(4, L / 2 - 0.05, 0.06, 0.14, idx >= 26 ? 0x6b4aa0 : STEEL));
      glow.push(streak(2.4 + (idx - 10) * 0.15, 0.05, L / 2));
      if (idx >= 26) for (let i = 0; i < 3; i++) glow.push(new THREE.TorusGeometry(0.08, 0.008, 6, 20).translate(0, 0, -0.1 + i * 0.25));
      break;
    }
    case 'lance': {
      body.push(part(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 6), DARK, alongZ));
      glow.push(new THREE.OctahedronGeometry(0.12, 0).scale(0.6, 0.6, 3.4));
      glow.push(new THREE.TorusGeometry(0.11, 0.01, 6, 24).translate(0, 0, 0.15), new THREE.TorusGeometry(0.08, 0.008, 6, 24).translate(0, 0, 0.42));
      if (idx === 21) for (let i = 0; i < 4; i++) glow.push(new THREE.BoxGeometry(0.012, 0.012, 0.3).rotateY((i - 1.5) * 0.4).translate(Math.sin(i * 2) * 0.1, Math.cos(i * 2) * 0.1, 0.25)); // tesla arcs
      glow.push(streak(1.6, 0.05, 0.3));
      break;
    }
    case 'mortar': {
      const bodyCol = idx === 16 ? 0x5a5a48 : OLIVE;
      body.push(part(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 14), bodyCol, alongZ));
      body.push(part(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), bodyCol, g => { g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.13); }));
      body.push(part(new THREE.CylinderGeometry(0.092, 0.092, 0.03, 14), idx === 16 ? 0xd4a017 : 0xc0c0c0, g => { alongZ(g); g.translate(0, 0, -0.06); }));
      body.push(part(new THREE.CylinderGeometry(0.03, 0.06, 0.16, 10), DARK, g => { alongZ(g); g.translate(0, 0, 0.2); }));
      body.push(...fins(idx === 18 ? 6 : 4, 0.26, 0.07, 0.1, DARK));
      glow.push(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 0, 0.3), streak(0.6, 0.06, 0.3));
      break;
    }
    case 'plasma': {
      body.push(part(new THREE.IcosahedronGeometry(0.05, 1), 0xffffff));
      glow.push(new THREE.IcosahedronGeometry(0.13 + (idx - 19) * 0.015, 2).scale(1, 1, 1.5));
      glow.push(new THREE.TorusGeometry(0.17, 0.012, 6, 28), new THREE.TorusGeometry(0.17, 0.012, 6, 28).rotateY(Math.PI / 2));
      glow.push(streak(1.1, 0.1, 0.12));
      if (idx === 25) glow.push(new THREE.TorusGeometry(0.24, 0.016, 6, 32).rotateX(Math.PI / 4));
      break;
    }
    case 'orb': {
      body.push(part(new THREE.SphereGeometry(idx === 30 ? 0.13 : 0.08, 16, 12), 0x050508));
      glow.push(new THREE.TorusGeometry(0.2, 0.014, 6, 36), new THREE.TorusGeometry(0.2, 0.014, 6, 36).rotateX(Math.PI / 2), new THREE.TorusGeometry(0.26, 0.01, 6, 36).rotateY(Math.PI / 3));
      glow.push(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1, 1.3));
      if (idx === 31) glow.push(streak(3.2, 0.12, 0.1));
      break;
    }
  }
  const s = w.size;
  const b = merge(body); const gl = merge(glow.map(g => (g.index ? g.toNonIndexed() : g)).map(g => { g.deleteAttribute('uv'); return g; }));
  b?.scale(s, s, s); gl?.scale(s, s, s);
  return { body: b, glow: gl };
}

const CAP = 700;
export interface Shot { x: number; y: number; z: number; vx: number; vz: number; damage: number; tier: number; spin: number; alive: boolean }

/** All live projectiles, drawn as two instanced meshes per weapon type. */
export class Projectiles {
  group = new THREE.Group(); shots: Shot[] = []; free: Shot[] = [];
  sets = new Map<number, { body: THREE.InstancedMesh | null; glow: THREE.InstancedMesh | null }>();
  bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.28 });
  m = new THREE.Matrix4(); q = new THREE.Quaternion(); e = new THREE.Euler(); p = new THREE.Vector3(); s = new THREE.Vector3(1, 1, 1);

  set(tier: number) {
    let set = this.sets.get(tier);
    if (set) return set;
    const d = design(tier); const w = WEAPONS[tier];
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(w.color).multiplyScalar(4), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const mk = (g, m) => { if (!g) return null; const im = new THREE.InstancedMesh(g, m, CAP); im.count = 0; im.frustumCulled = false; this.group.add(im); return im; };
    set = { body: mk(d.body, this.bodyMat), glow: mk(d.glow, glowMat) };
    if (set.body) set.body.castShadow = false;
    this.sets.set(tier, set); return set;
  }

  /** Build every design up front so the GPU never stalls compiling mid-fight. */
  warm() { for (let i = 0; i < WEAPONS.length; i++) this.set(i); }

  fire(tier: number, x: number, y: number, z: number, vx: number, damage: number) {
    const s = this.free.pop() ?? ({} as Shot);
    Object.assign(s, { x, y, z, vx, vz: -WEAPONS[tier].speed, damage, tier, spin: Math.random() * 6, alive: true });
    this.shots.push(s);
  }

  kill(i: number) { const s = this.shots[i]; s.alive = false; this.shots[i] = this.shots[this.shots.length - 1]; this.shots.pop(); this.free.push(s); }

  render(dt: number) {
    const counts = new Map<number, number>();
    for (const s of this.shots) {
      const set = this.set(s.tier); const n = counts.get(s.tier) ?? 0;
      if (n >= CAP) continue;
      const w = WEAPONS[s.tier]; s.spin += dt * (w.shape === 'orb' || w.shape === 'lance' || w.shape === 'plasma' ? 10 : w.shape === 'slug' ? 0 : 30);
      this.q.setFromEuler(this.e.set(0, Math.atan2(-s.vx, -s.vz), s.spin, 'YXZ'));
      this.m.compose(this.p.set(s.x, s.y, s.z), this.q, this.s);
      set.body?.setMatrixAt(n, this.m); set.glow?.setMatrixAt(n, this.m);
      counts.set(s.tier, n + 1);
    }
    for (const [tier, set] of this.sets) {
      const n = counts.get(tier) ?? 0;
      for (const im of [set.body, set.glow]) if (im) { im.count = n; if (n) im.instanceMatrix.needsUpdate = true; }
    }
  }

  clear() { while (this.shots.length) this.kill(this.shots.length - 1); this.render(0); }
}
