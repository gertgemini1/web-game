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
  const w = WEAPONS[idx]; const k = 0.6 + w.gen * 0.06; const g = w.gen;
  const body: THREE.BufferGeometry[] = []; const glow: THREE.BufferGeometry[] = [];
  switch (w.shape) {
    case 'bullet': body.push(...ogiveBullet(0.32 * k, 0.045 * k, g > 3 ? 0x9a5a2a : COPPER)); glow.push(streak(0.9 * k, 0.03 * k, 0.15 * k)); break;
    case 'tracer': body.push(...ogiveBullet(0.26 * k, 0.035 * k)); glow.push(streak(1.6 * k + g * 0.1, 0.05 * k, 0.1), new THREE.SphereGeometry(0.05 * k, 8, 6).translate(0, 0, 0.1 * k)); break;
    case 'slug': {
      const n = 6 + (g % 3) * 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = i % 2 ? 0.07 : 0.11; body.push(part(new THREE.IcosahedronGeometry(0.035, 1), LEAD, q => q.translate(Math.cos(a) * r, Math.sin(a) * r, (i % 3) * 0.04))); }
      body.push(part(new THREE.CylinderGeometry(0.06, 0.08, 0.08, 10), 0xb22222, q => { alongZ(q); q.translate(0, 0, 0.18); }));
      glow.push(new THREE.SphereGeometry(0.16, 10, 8).scale(1, 1, 2).translate(0, 0, 0.1)); break;
    }
    case 'sabot': {
      const L = 0.6 + g * 0.1;
      body.push(part(new THREE.CylinderGeometry(0.022, 0.03, L, 10), g >= 5 ? DARK : TUNGSTEN, alongZ));
      body.push(part(new THREE.ConeGeometry(0.022, 0.12, 10), STEEL, q => { alongZ(q); q.translate(0, 0, -L / 2 - 0.06); }));
      body.push(...fins(4, L / 2 - 0.05, 0.06, 0.14, g >= 5 ? 0x6b4aa0 : STEEL));
      glow.push(streak(2.4 + g * 0.2, 0.05, L / 2));
      if (g >= 4) for (let i = 0; i < 3; i++) glow.push(new THREE.TorusGeometry(0.08, 0.008, 6, 20).translate(0, 0, -0.1 + i * 0.25));
      break;
    }
    case 'lance': {
      body.push(part(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 6), DARK, alongZ));
      glow.push(new THREE.OctahedronGeometry(0.12, 0).scale(0.6, 0.6, 3.4));
      for (let i = 0; i < 4; i++) glow.push(new THREE.BoxGeometry(0.012, 0.012, 0.3).rotateY((i - 1.5) * 0.4).translate(Math.sin(i * 2) * 0.1, Math.cos(i * 2) * 0.1, 0.25));
      glow.push(streak(1.4, 0.05, 0.3)); break;
    }
    case 'grenade': {
      body.push(part(new THREE.SphereGeometry(0.1, 14, 10).scale(1, 1, 1.35), OLIVE));
      body.push(part(new THREE.CylinderGeometry(0.102, 0.102, 0.04, 14), 0xd4a017, alongZ));
      body.push(part(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 8), DARK, q => { alongZ(q); q.translate(0, 0, -0.14); }));
      glow.push(new THREE.SphereGeometry(0.035, 8, 6).translate(0, 0, -0.17)); break;
    }
    case 'rocket': case 'missile': {
      const m = w.shape === 'missile'; const L = m ? 0.62 : 0.5; const r = m ? 0.045 : 0.07;
      body.push(part(new THREE.CylinderGeometry(r, r, L, 12), m ? 0xe5e7eb : OLIVE, alongZ));
      body.push(part(new THREE.ConeGeometry(r, 0.18, 12), m ? 0xef4444 : DARK, q => { alongZ(q); q.translate(0, 0, -L / 2 - 0.09); }));
      body.push(...fins(4, L / 2 - 0.06, r * 1.4, 0.14, m ? 0x9ca3af : DARK));
      glow.push(new THREE.ConeGeometry(r * 1.1, 0.9, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, L / 2 + 0.45));
      glow.push(new THREE.SphereGeometry(r * 1.2, 8, 6).translate(0, 0, L / 2 + 0.05)); break;
    }
    case 'mortar': {
      body.push(part(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 14), OLIVE, alongZ));
      body.push(part(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), OLIVE, q => { q.rotateX(-Math.PI / 2); q.translate(0, 0, -0.13); }));
      body.push(part(new THREE.CylinderGeometry(0.03, 0.06, 0.16, 10), DARK, q => { alongZ(q); q.translate(0, 0, 0.2); }));
      body.push(...fins(6, 0.26, 0.07, 0.1, DARK));
      glow.push(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 0, 0.3), streak(0.6, 0.06, 0.3)); break;
    }
    case 'plasma': {
      body.push(part(new THREE.IcosahedronGeometry(0.05, 1), 0xffffff));
      glow.push(new THREE.IcosahedronGeometry(0.13 + g * 0.012, 2).scale(1, 1, 1.5));
      glow.push(new THREE.TorusGeometry(0.17, 0.012, 6, 28), new THREE.TorusGeometry(0.17, 0.012, 6, 28).rotateY(Math.PI / 2), streak(1.1, 0.1, 0.12)); break;
    }
    case 'orb': {
      body.push(part(new THREE.SphereGeometry(0.08 + g * 0.006, 16, 12), 0x050508));
      glow.push(new THREE.TorusGeometry(0.2, 0.014, 6, 36), new THREE.TorusGeometry(0.2, 0.014, 6, 36).rotateX(Math.PI / 2), new THREE.TorusGeometry(0.26, 0.01, 6, 36).rotateY(Math.PI / 3));
      glow.push(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1, 1.3)); break;
    }
  }
  const s = w.size;
  const b = merge(body); const gl = merge(glow.map(q => (q.index ? q.toNonIndexed() : q)).map(q => { q.deleteAttribute('uv'); return q; }));
  b?.scale(s, s, s); gl?.scale(s, s, s);
  return { body: b, glow: gl };
}

const CAP = 400;
export const GRAVITY = 30;
export interface Shot {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; damage: number; tier: number; spin: number; alive: boolean;
  t: number; bx: number; phase: number; target: any; trail: number; hitIds: Set<any> | null;
}

/** All live projectiles, drawn as two instanced meshes per weapon. Each weapon's path decides how its rounds fly. */
export class Projectiles {
  group = new THREE.Group(); shots: Shot[] = []; free: Shot[] = [];
  sets = new Map<number, { body: THREE.InstancedMesh | null; glow: THREE.InstancedMesh | null }>();
  bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.28 });
  m = new THREE.Matrix4(); q = new THREE.Quaternion(); e = new THREE.Euler(); p = new THREE.Vector3(); s = new THREE.Vector3(1, 1, 1);

  set(tier: number) {
    let set = this.sets.get(tier);
    if (set) return set;
    const d = design(tier); const w = WEAPONS[tier];
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(w.color).multiplyScalar(3), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const mk = (g, m) => { if (!g) return null; const im = new THREE.InstancedMesh(g, m, CAP); im.count = 0; im.frustumCulled = false; this.group.add(im); return im; };
    set = { body: mk(d.body, this.bodyMat), glow: mk(d.glow, glowMat) };
    this.sets.set(tier, set); return set;
  }

  /** Build the designs a stage can award up front so the GPU never stalls compiling mid-fight. */
  warm(lo = 0, hi = 14) { for (let i = lo; i <= hi && i < WEAPONS.length; i++) this.set(i); }

  /** range: distance to the aim point (arcing rounds land there). target: an enemy for homing rounds. */
  fire(tier: number, x: number, y: number, z: number, vx: number, damage: number, range = 20, target: any = null) {
    const w = WEAPONS[tier]; const s = this.free.pop() ?? ({} as Shot);
    let vy = 0, vz = -w.speed;
    if (w.path === 'arc' || w.path === 'lob') {
      const sp = w.path === 'lob' ? w.speed * 0.8 : w.speed; const T = Math.max(0.35, range / sp);
      vz = -sp; vy = (GRAVITY * T) / 2 - y / T;
    } else if (w.path === 'rocket') { vz = -w.speed * 0.2; vy = 2.2; }
    else if (w.path === 'homing') { vz = -w.speed * 0.55; vy = 4; vx *= 3; }
    Object.assign(s, { x, y, z, vx, vy, vz, damage, tier, spin: Math.random() * 6, alive: true, t: 0, bx: x, phase: Math.random() * 6, target, trail: 0, hitIds: w.pierce ? new Set() : null });
    this.shots.push(s);
  }

  /** Advance one round along its path. Returns true when an arcing round hits the ground. */
  step(s: Shot, dt: number) {
    const w = WEAPONS[s.tier]; s.t += dt;
    switch (w.path) {
      case 'wave': s.bx += s.vx * dt; s.x = s.bx + Math.sin(s.t * 15 + s.phase) * 0.55; s.y += Math.cos(s.t * 11 + s.phase) * dt * 1.5; break;
      case 'arc': case 'lob': s.vy -= GRAVITY * dt; s.x += s.vx * dt; s.y += s.vy * dt; break;
      case 'rocket': {
        s.vz = Math.max(-w.speed * 1.4, s.vz - w.speed * 3.2 * dt); s.vy += (1.3 - s.y) * 6 * dt - s.vy * 3 * dt;
        s.x += (s.vx + Math.sin(s.t * 30 + s.phase) * 0.6) * dt; s.y += s.vy * dt; break;
      }
      case 'homing': {
        const tg = s.target;
        if (tg && !tg.dead && s.t > 0.15) {
          const p = tg.pos; const dx = p.x - s.x, dz = p.z - s.z; const d = Math.hypot(dx, dz) || 1; const sp = w.speed;
          const turn = Math.min(1, dt * 5);
          s.vx += ((dx / d) * sp - s.vx) * turn; s.vz += (Math.min(-4, (dz / d) * sp) - s.vz) * turn;
          s.vy += ((tg.h ?? 1.2) - s.y) * 4 * dt - s.vy * 2 * dt;
        } else { s.vz = Math.max(-w.speed, s.vz - w.speed * 2 * dt); s.vy -= s.vy * 2 * dt + (s.y - 1.2) * 3 * dt; }
        s.x += s.vx * dt; s.y += s.vy * dt; break;
      }
      default: s.x += s.vx * dt;
    }
    s.z += s.vz * dt;
    return (w.path === 'arc' || w.path === 'lob') && s.y <= 0.15 && s.vy < 0;
  }

  kill(i: number) { const s = this.shots[i]; s.alive = false; s.target = null; this.shots[i] = this.shots[this.shots.length - 1]; this.shots.pop(); this.free.push(s); }

  render(dt: number) {
    const counts = new Map<number, number>();
    for (const s of this.shots) {
      const set = this.set(s.tier); const n = counts.get(s.tier) ?? 0;
      if (n >= CAP) continue;
      const w = WEAPONS[s.tier]; s.spin += dt * (w.shape === 'orb' || w.shape === 'lance' || w.shape === 'plasma' ? 10 : w.shape === 'slug' ? 0 : w.shape === 'grenade' || w.shape === 'mortar' ? 4 : 30);
      const hs = Math.hypot(s.vx, s.vz) || 1;
      this.q.setFromEuler(this.e.set(Math.atan2(s.vy, hs), Math.atan2(-s.vx, -s.vz), s.spin, 'YXZ'));
      this.m.compose(this.p.set(s.x, s.y, s.z), this.q, this.s);
      set.body?.setMatrixAt(n, this.m); set.glow?.setMatrixAt(n, this.m);
      counts.set(s.tier, n + 1);
    }
    for (const [tier, set] of this.sets) {
      const n = counts.get(tier) ?? 0;
      for (const im of [set.body, set.glow]) if (im) { im.visible = n > 0; im.count = n; if (n) im.instanceMatrix.needsUpdate = true; }
    }
  }

  clear() { while (this.shots.length) this.kill(this.shots.length - 1); this.render(0); }
}
