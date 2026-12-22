// @ts-nocheck
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface ArenaMap {
  id: string; name: string; sub: string; hdr: string; ground: string; wall: string; crate: string;
  fog: number; fogD: number; sun: number; sunI: number; exposure: number; env: number; size: number; seed: number;
  style: { walls: number; crates: number; pillars: number; rocks: number; barrels: number; houses: number };
}
export const ARENA_MAPS: ArenaMap[] = [
  { id: 'quarry', name: 'The Quarry', sub: 'Rock pits around a central keep', hdr: 'kloofendal_48d_partly_cloudy_puresky', ground: 'rocky_terrain_02', wall: 'rock_ground_02', crate: '#8a5a2b', fog: 0xc9d3d8, fogD: 0.006, sun: 0xfff1dc, sunI: 3.2, exposure: 0.95, env: 0.9, size: 150, seed: 7, style: { walls: 26, crates: 22, pillars: 10, rocks: 22, barrels: 8, houses: 4 } },
  { id: 'depot', name: 'Frozen Depot', sub: 'Snowbound container yard, long sightlines', hdr: 'snow_field_2_puresky', ground: 'snow_02', wall: 'rock_ground', crate: '#3b5b78', fog: 0xdbe5ec, fogD: 0.008, sun: 0xffffff, sunI: 2.6, exposure: 0.85, env: 1, size: 160, seed: 19, style: { walls: 16, crates: 46, pillars: 8, rocks: 8, barrels: 12, houses: 4 } },
  { id: 'ember', name: 'Ember Wastes', sub: 'Scorched ruins under a burning sky', hdr: 'the_sky_is_on_fire', ground: 'burned_ground_01', wall: 'rocky_trail', crate: '#5a2a1a', fog: 0x6e4434, fogD: 0.01, sun: 0xffb070, sunI: 2.8, exposure: 1.0, env: 0.8, size: 140, seed: 31, style: { walls: 34, crates: 14, pillars: 18, rocks: 16, barrels: 10, houses: 4 } },
  { id: 'dusk', name: 'Dusk Ruins', sub: 'Overgrown courtyards and tight corners', hdr: 'qwantani_dusk_2_puresky', ground: 'forest_ground_04', wall: 'rock_ground_02', crate: '#4a5a2a', fog: 0x8a7a88, fogD: 0.009, sun: 0xffc890, sunI: 2.4, exposure: 1.05, env: 0.85, size: 150, seed: 43, style: { walls: 40, crates: 18, pillars: 14, rocks: 12, barrels: 8, houses: 6 } },
];

export interface Box { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number; kind: string }
export const CELL = 1.5;
export const STEP = 0.55;

function mulberry(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Slab test: distance along the ray to the box, or -1. */
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, b: any, pad = 0) {
  let t0 = 0, t1 = maxT;
  const o = [ox, oy, oz], d = [dx, dy, dz], mn = [b.minX - pad, b.minY - pad, b.minZ - pad], mx = [b.maxX + pad, b.maxY + pad, b.maxZ + pad];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mx[i]) return -1; continue; }
    let a = (mn[i] - o[i]) / d[i], c = (mx[i] - o[i]) / d[i];
    if (a > c) { const s = a; a = c; c = s; }
    if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1;
  }
  return t0;
}

/** The arena's geometry, colliders and the walk grid bots path over. */
export class Level {
  boxes: Box[] = []; group = new THREE.Group(); N: number; H: number; blocked: Uint8Array;
  spawns: THREE.Vector3[] = []; spots: { pos: THREE.Vector3; reach: boolean }[] = [];
  rocks: { x: number; z: number; s: number; r: number }[] = []; barrels: { x: number; z: number }[] = [];
  private stamp = 0; private g: Float32Array; private from: Int32Array; private seen: Uint32Array; private closed: Uint32Array;

  constructor(public map: ArenaMap) {
    this.H = map.size / 2; this.N = Math.ceil(map.size / CELL);
    const n = this.N * this.N;
    this.blocked = new Uint8Array(n); this.g = new Float32Array(n); this.from = new Int32Array(n); this.seen = new Uint32Array(n); this.closed = new Uint32Array(n);
    this.layout(); this.buildGrid(); this.placeSpots();
  }

  add(x: number, z: number, w: number, d: number, h: number, kind: string, y = 0) {
    const b = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: y, maxY: y + h, kind };
    this.boxes.push(b); return b;
  }
  free(x: number, z: number, w: number, d: number, m: number) {
    if (Math.abs(x) + w / 2 > this.H - 4 || Math.abs(z) + d / 2 > this.H - 4) return false;
    if (Math.abs(x) < 17 + w / 2 && Math.abs(z) < 17 + d / 2) return false; // keep the keep clear
    return !this.boxes.some(b => x + w / 2 + m > b.minX && x - w / 2 - m < b.maxX && z + d / 2 + m > b.minZ && z - d / 2 - m < b.maxZ);
  }

  layout() {
    const rng = mulberry(this.map.seed); const H = this.H, S = this.map.size; const st = this.map.style;
    const r = (a: number, b: number) => a + rng() * (b - a);
    // Perimeter
    this.add(0, -H - 1.5, S + 6, 3, 9, 'stone'); this.add(0, H + 1.5, S + 6, 3, 9, 'stone');
    this.add(-H - 1.5, 0, 3, S, 9, 'stone'); this.add(H + 1.5, 0, 3, S, 9, 'stone');
    // Central keep with stairs and parapets — the mega health lives on top
    this.add(0, 0, 12, 12, 4, 'stone');
    this.add(-4, -5.6, 4, 0.8, 1.1, 'stone', 4); this.add(4, -5.6, 4, 0.8, 1.1, 'stone', 4);
    this.add(-4, 5.6, 4, 0.8, 1.1, 'stone', 4); this.add(4, 5.6, 4, 0.8, 1.1, 'stone', 4);
    this.add(-5.6, 0, 0.8, 5, 1.1, 'stone', 4); this.add(5.6, 0, 0.8, 5, 1.1, 'stone', 4);
    for (let k = 1; k <= 8; k++) for (const s of [-1, 1]) this.add(0, s * (6 + (8 - k) + 0.5), 3, 1, k * 0.5, 'stone');
    // Corner towers you can climb by crates
    for (const [sx, sz] of [[-1, -1], [1, 1]]) {
      const cx = sx * (H - 12), cz = sz * (H - 12);
      this.add(cx, cz, 6, 6, 3.2, 'stone');
      this.add(cx - sx * 4.2, cz, 2, 2, 1.1, 'crate'); this.add(cx - sx * 4.2, cz - sz * 2.2, 2, 2, 2.15, 'crate');
    }
    // Ruined houses with door gaps
    const houses = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].slice(0, st.houses);
    for (const [sx, sz] of houses) {
      const w = r(13, 19), d = r(10, 15), h = r(3.6, 5);
      const cx = sx * H * 0.5 + r(-6, 6), cz = sz * H * (sx === 0 ? 0.62 : 0.48) + r(-5, 5);
      const gap = 3.2, t = 0.9;
      const wallX = (z: number) => { const g = r(-w / 2 + 3, w / 2 - 3);
        const l1 = g - gap / 2 + w / 2, l2 = w / 2 - (g + gap / 2);
        if (l1 > 0.5) this.add(cx - w / 2 + l1 / 2, z, l1, t, h, 'stone'); if (l2 > 0.5) this.add(cx + w / 2 - l2 / 2, z, l2, t, h, 'stone'); };
      const wallZ = (x: number, door: boolean) => {
        if (!door) { this.add(x, cz, t, d, h, 'stone'); return; }
        const g = r(-d / 2 + 3, d / 2 - 3); const l1 = g - gap / 2 + d / 2, l2 = d / 2 - (g + gap / 2);
        if (l1 > 0.5) this.add(x, cz - d / 2 + l1 / 2, t, l1, h, 'stone'); if (l2 > 0.5) this.add(x, cz + d / 2 - l2 / 2, t, l2, h, 'stone');
      };
      wallX(cz - d / 2); wallX(cz + d / 2); wallZ(cx - w / 2, rng() < 0.6); wallZ(cx + w / 2, true);
      this.add(cx + r(-2, 2), cz + r(-2, 2), 1.8, 1.8, 1.8, 'crate');
      // Half roof you can reach from a crate stack inside
      this.add(cx - w / 4, cz, w / 2, d, 0.4, 'stone', h);
      this.add(cx + 1.2, cz - d / 2 + 1.6, 1.8, 1.8, 1.8, 'crate'); this.add(cx + 1.2, cz - d / 2 + 1.6, 1.6, 1.6, 1.6, 'crate', 1.8);
    }
    // Scatter cover
    const place = (count: number, make: () => [number, number, number] | null, fn: (x: number, z: number, a: number) => void) => {
      for (let i = 0, tries = 0; i < count && tries < count * 40; tries++) {
        const sz = make(); if (!sz) continue; const [w, d] = sz;
        const x = r(-H + 6, H - 6), z = r(-H + 6, H - 6);
        if (!this.free(x, z, w, d, 2.6)) continue; fn(x, z, sz[2]); i++;
      }
    };
    let wl = [0, 0, 0];
    place(st.walls, () => { const long = r(4, 10), rot = rng() < 0.5; const tall = rng() < 0.45; wl = [rot ? 0.8 : long, rot ? long : 0.8, tall ? r(2.8, 4) : r(1.1, 1.35)]; return [wl[0], wl[1], wl[2]]; },
      (x, z, h) => this.add(x, z, wl[0], wl[1], h, 'stone'));
    place(st.crates, () => { const s = r(1.5, 2.3); return [s, s, s]; }, (x, z, s) => {
      this.add(x, z, s, s, s, 'crate');
      if (rng() < 0.55) this.add(x + r(-0.2, 0.2), z + r(-0.2, 0.2), s * 0.85, s * 0.85, s * 0.85, 'crate', s);
      if (rng() < 0.45) this.add(x + s + 0.05, z + r(-0.3, 0.3), s, s, s, 'crate');
    });
    place(st.pillars, () => [1.6, 1.6, r(5, 7.5)], (x, z, h) => this.add(x, z, 1.6, 1.6, h, 'stone'));
    place(st.rocks, () => { const s = r(2.6, 5); return [s * 0.8, s * 0.8, s]; }, (x, z, s) => { this.rocks.push({ x, z, s, r: rng() * 6 }); this.add(x, z, s * 0.78, s * 0.78, s * 0.5, 'rock'); });
    place(st.barrels, () => [1.3, 1.3, 2.1], (x, z) => { this.barrels.push({ x, z }); this.add(x, z, 1.25, 1.25, 2.1, 'barrel'); });
  }

  /** Builds the meshes: merged boxes per material, instanced rocks, barrel clones. */
  async build(tl: THREE.TextureLoader, aniso: number, assets: any) {
    const load = async (name: string, color = false) => {
      const t = await tl.loadAsync(`/assets/tex/${name}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
      if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const m = this.map;
    const [gd, gn, gr, wd, wn, wr] = await Promise.all([load(`${m.ground}_diff`, true), load(`${m.ground}_nor`), load(`${m.ground}_rough`), load(`${m.wall}_diff`, true), load(`${m.wall}_nor`), load(`${m.wall}_rough`)]);
    const S = m.size + 24;
    const gGeo = new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2); const uv = gGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * S / 6, uv.getY(i) * S / 6);
    const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ map: gd, normalMap: gn, roughnessMap: gr, normalScale: new THREE.Vector2(1.2, 1.2) }));
    ground.receiveShadow = true; this.group.add(ground);
    const stone = new THREE.MeshStandardMaterial({ map: wd, normalMap: wn, roughnessMap: wr, color: 0xd8d2c8 });
    const crate = new THREE.MeshStandardMaterial({ color: m.crate, metalness: 0.45, roughness: 0.55, normalMap: wn, normalScale: new THREE.Vector2(0.5, 0.5) });
    const trim = new THREE.MeshBasicMaterial({ color: new THREE.Color(m.crate).lerp(new THREE.Color(0xffb347), 0.7).multiplyScalar(2.2), toneMapped: false });
    const geos: Record<string, THREE.BufferGeometry[]> = { stone: [], crate: [], trim: [] };
    for (const b of this.boxes) {
      if (b.kind !== 'stone' && b.kind !== 'crate') continue;
      const w = b.maxX - b.minX, h = b.maxY - b.minY, d = b.maxZ - b.minZ; const tile = b.kind === 'stone' ? 3 : 2;
      const g = new THREE.BoxGeometry(w, h, d); const u = g.attributes.uv;
      for (let f = 0; f < 6; f++) { const [su, sv] = f < 2 ? [d, h] : f < 4 ? [w, d] : [w, h]; for (let k = 0; k < 4; k++) { const i = f * 4 + k; u.setXY(i, u.getX(i) * su / tile, u.getY(i) * sv / tile); } }
      g.translate((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2); geos[b.kind].push(g);
      if (b.kind === 'crate') geos.trim.push(new THREE.BoxGeometry(w + 0.04, 0.08, d + 0.04).translate((b.minX + b.maxX) / 2, b.maxY - 0.25, (b.minZ + b.maxZ) / 2));
    }
    for (const [k, mat] of [['stone', stone], ['crate', crate], ['trim', trim]] as const) {
      if (!geos[k].length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(geos[k]), mat); mesh.castShadow = k !== 'trim'; mesh.receiveShadow = k !== 'trim'; this.group.add(mesh);
      geos[k].forEach(g => g.dispose());
    }
    if (this.rocks.length && assets.rock) {
      const im = new THREE.InstancedMesh(assets.rock.geometry, assets.rock.material, this.rocks.length); const o = new THREE.Object3D();
      this.rocks.forEach((rk, i) => { o.position.set(rk.x, 0, rk.z); o.rotation.set(0, rk.r, 0); o.scale.set(rk.s, rk.s * 0.62, rk.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      im.castShadow = im.receiveShadow = true; this.group.add(im);
    }
    for (const b of this.barrels) { const c = assets.barrel.clone(); c.position.set(b.x, 0, b.z); c.rotation.y = b.x; this.group.add(c); }
  }

  // ------------------------------------------------------------ collision helpers
  ray(o: THREE.Vector3, d: THREE.Vector3, maxT: number) {
    let best = maxT;
    if (d.y < -1e-6) { const t = -o.y / d.y; if (t >= 0 && t < best) best = t; }
    for (const b of this.boxes) { const t = rayBox(o.x, o.y, o.z, d.x, d.y, d.z, best, b); if (t >= 0 && t < best) best = t; }
    return best;
  }
  los(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a); const L = d.length(); d.divideScalar(L);
    return this.ray(a, d, L) >= L - 0.05;
  }

  // ------------------------------------------------------------ navigation grid
  cell(x: number, z: number) {
    const i = Math.floor((x + this.H) / CELL), j = Math.floor((z + this.H) / CELL);
    return i < 0 || j < 0 || i >= this.N || j >= this.N ? -1 : j * this.N + i;
  }
  center(c: number) { return new THREE.Vector3(-this.H + (c % this.N + 0.5) * CELL, 0, -this.H + (Math.floor(c / this.N) + 0.5) * CELL); }
  buildGrid() {
    const pad = 0.45;
    for (let c = 0; c < this.N * this.N; c++) {
      const p = this.center(c); const h = CELL / 2 + pad;
      this.blocked[c] = this.boxes.some(b => b.minY < 1.7 && b.maxY > STEP + 0.05 && p.x + h > b.minX && p.x - h < b.maxX && p.z + h > b.minZ && p.z - h < b.maxZ) ? 1 : 0;
    }
  }
  clear(c: number, ring = 1) {
    const i = c % this.N, j = Math.floor(c / this.N);
    for (let dj = -ring; dj <= ring; dj++) for (let di = -ring; di <= ring; di++) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= this.N || b >= this.N || this.blocked[b * this.N + a]) return false;
    }
    return true;
  }
  nearestFree(c: number) {
    if (c < 0) return -1; if (!this.blocked[c]) return c;
    const i0 = c % this.N, j0 = Math.floor(c / this.N);
    for (let r = 1; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = i0 + di, b = j0 + dj; if (a >= 0 && b >= 0 && a < this.N && b < this.N && !this.blocked[b * this.N + a]) return b * this.N + a;
    }
    return -1;
  }
  gridLos(a: THREE.Vector3, b: THREE.Vector3) {
    const L = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.ceil(L / (CELL * 0.5));
    for (let k = 1; k < n; k++) { const c = this.cell(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n); if (c < 0 || this.blocked[c]) return false; }
    return true;
  }
  /** A* over the walk grid; returns waypoints with line-of-sight shortcuts already taken. */
  path(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const N = this.N; const s = this.cell(from.x, from.z); const g = this.nearestFree(this.cell(to.x, to.z));
    if (s < 0 || g < 0) return [];
    const st = ++this.stamp; const heap: number[] = []; const f: number[] = [];
    const push = (c: number, fc: number) => { heap.push(c); f.push(fc); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (f[p] <= f[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [f[p], f[i]] = [f[i], f[p]]; i = p; } };
    const pop = () => { const top = heap[0]; const lc = heap.pop()!, lf = f.pop()!; if (heap.length) { heap[0] = lc; f[0] = lf; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && f[l] < f[m]) m = l; if (r < heap.length && f[r] < f[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [f[m], f[i]] = [f[i], f[m]]; i = m; } } return top; };
    const gx = g % N, gz = Math.floor(g / N);
    const hfn = (c: number) => { const dx = Math.abs(c % N - gx), dz = Math.abs(Math.floor(c / N) - gz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    this.seen[s] = st; this.g[s] = 0; this.from[s] = -1; push(s, hfn(s));
    let iter = 0, found = false;
    while (heap.length && iter++ < 9000) {
      const c = pop(); if (this.closed[c] === st) continue; this.closed[c] = st;
      if (c === g) { found = true; break; }
      const ci = c % N, cj = Math.floor(c / N);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const n = b * N + a; if (this.blocked[n] || this.closed[n] === st) continue;
        if (di && dj && (this.blocked[cj * N + a] || this.blocked[b * N + ci])) continue;
        const ng = this.g[c] + (di && dj ? 1.414 : 1);
        if (this.seen[n] !== st || ng < this.g[n]) { this.seen[n] = st; this.g[n] = ng; this.from[n] = c; push(n, ng + hfn(n)); }
      }
    }
    if (!found) return [];
    const cells: number[] = []; for (let c = g; c !== -1; c = this.from[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map(c => this.center(c)); const out: THREE.Vector3[] = []; let cur = from.clone();
    let i = 0;
    while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 14); while (j > i + 1 && !this.gridLos(cur, pts[j])) j--; out.push(pts[j]); cur = pts[j]; i = j; }
    if (!out.length) out.push(pts[pts.length - 1]);
    return out;
  }

  placeSpots() {
    const rng = mulberry(this.map.seed * 3 + 1); const H = this.H;
    const freeAt = (x: number, z: number) => { const c = this.nearestFree(this.cell(x, z)); return c >= 0 && this.clear(c) ? this.center(c) : null; };
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3;
      for (let t = 0; t < 30; t++) { const rr = H * (0.55 + rng() * 0.3); const p = freeAt(Math.cos(a) * rr + (rng() - 0.5) * 8, Math.sin(a) * rr + (rng() - 0.5) * 8); if (p) { this.spawns.push(p); break; } }
    }
    this.spots.push({ pos: new THREE.Vector3(0, 4, 0), reach: false });
    for (const [sx, sz] of [[-1, -1], [1, 1]]) this.spots.push({ pos: new THREE.Vector3(sx * (H - 12), 3.2, sz * (H - 12)), reach: false });
    for (let t = 0; t < 4000 && this.spots.length < 24; t++) {
      const p = freeAt((rng() * 2 - 1) * (H - 8), (rng() * 2 - 1) * (H - 8)); if (!p) continue;
      if (this.spots.some(s => s.pos.distanceTo(p) < 13) || this.spawns.some(s => s.distanceTo(p) < 5)) continue;
      this.spots.push({ pos: p, reach: true });
    }
  }
}
