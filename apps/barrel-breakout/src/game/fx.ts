// @ts-nocheck
import * as THREE from 'three';

export const FONT = "'Oswald', 'Arial Narrow', sans-serif";

function radialTexture(stops: [number, string][]) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const flashTex = () => radialTexture([[0, 'rgba(255,255,245,1)'], [0.25, 'rgba(255,210,120,0.9)'], [0.6, 'rgba(255,110,20,0.3)'], [1, 'rgba(255,60,0,0)']]);
const smokeTex = () => radialTexture([[0, 'rgba(70,64,60,0.55)'], [0.5, 'rgba(60,56,52,0.25)'], [1, 'rgba(40,40,40,0)']]);

/** Rounded rect without relying on ctx.roundRect (missing in older Safari). */
function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** A sprite whose canvas is redrawn in place, never re-allocated. */
export class LabelSprite {
  canvas = document.createElement('canvas'); ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; sprite: THREE.Sprite; last = '';
  constructor(w: number, h: number, scale: number, public style: { bg?: string; accent?: string; size: number }) {
    this.canvas.width = w; this.canvas.height = h; this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true }));
    this.sprite.scale.set(scale, scale * (h / w), 1); this.sprite.renderOrder = 10;
  }
  set(text: string) {
    if (text === this.last) return; this.last = text;
    const { ctx, canvas: c } = this; const { bg, accent, size } = this.style;
    ctx.clearRect(0, 0, c.width, c.height);
    if (bg) { rrect(ctx, 6, 6, c.width - 12, c.height - 12, 18); ctx.fillStyle = bg; ctx.fill(); if (accent) { ctx.lineWidth = 5; ctx.strokeStyle = accent; ctx.stroke(); } }
    ctx.font = `700 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.16; ctx.strokeStyle = 'rgba(8,8,12,0.9)'; ctx.strokeText(text, c.width / 2, c.height / 2 + 2);
    ctx.fillStyle = '#fff'; ctx.fillText(text, c.width / 2, c.height / 2 + 2);
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.sprite.material.dispose(); }
}

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s: number; rx: number; ry: number }

/** Pooled instanced particle system: one draw call, zero allocations per frame. */
class Pool {
  im: THREE.InstancedMesh; items: P[] = []; m = new THREE.Matrix4(); q = new THREE.Quaternion(); e = new THREE.Euler(); v = new THREE.Vector3(); s = new THREE.Vector3();
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, public cap: number, public gravity: number, colored: boolean) {
    this.im = new THREE.InstancedMesh(geo, mat, cap); this.im.count = 0; this.im.frustumCulled = false;
    if (colored) this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
  }
  colors: THREE.Color[] = [];
  emit(x: number, y: number, z: number, n: number, speed: number, life: number, color?: THREE.Color, up = 6) {
    for (let i = 0; i < n && this.items.length < this.cap; i++) {
      this.items.push({ x, y, z, vx: (Math.random() - 0.5) * speed, vy: up * (0.4 + Math.random()), vz: (Math.random() - 0.5) * speed, life: life * (0.6 + Math.random() * 0.6), max: life, s: 0.6 + Math.random() * 0.8, rx: Math.random() * 6, ry: Math.random() * 6 });
      this.colors.push(color ?? null);
    }
  }
  update(dt: number, scroll: number) {
    let n = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i]; p.life -= dt;
      if (p.life <= 0) { this.items.splice(i, 1); this.colors.splice(i, 1); continue; }
      p.vy -= this.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += (p.vz + scroll) * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.rx += 9 * dt; p.ry += 7 * dt;
    }
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i]; const k = Math.min(1, p.life / (p.max * 0.4));
      this.q.setFromEuler(this.e.set(p.rx, p.ry, 0));
      this.m.compose(this.v.set(p.x, p.y, p.z), this.q, this.s.setScalar(p.s * k));
      this.im.setMatrixAt(n, this.m);
      if (this.im.instanceColor && this.colors[i]) this.im.setColorAt(n, this.colors[i]);
      n++;
    }
    this.im.count = n; this.im.instanceMatrix.needsUpdate = true;
    if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true;
  }
  clear() { this.items.length = 0; this.colors.length = 0; this.im.count = 0; }
}

interface Puff { sp: THREE.Sprite; life: number; max: number; grow: number; vy: number }

export class Effects {
  sparks: Pool; splinters: Pool; shells: Pool; puffs: Puff[] = []; group = new THREE.Group();
  fireTex = flashTex(); smoke = smokeTex();
  constructor(woodMat: THREE.Material) {
    const sparkMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.sparks = new Pool(new THREE.BoxGeometry(0.07, 0.07, 0.22), sparkMat, 900, 14, true);
    this.splinters = new Pool(new THREE.BoxGeometry(0.1, 0.42, 0.05), woodMat, 400, 22, false);
    this.shells = new Pool(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 1, roughness: 0.25 }), 80, 20, false);
    for (const p of [this.sparks, this.splinters, this.shells]) { p.im.castShadow = p !== this.sparks; this.group.add(p.im); }
  }
  puff(pos: THREE.Vector3, size: number, fire: boolean, life = 0.7) {
    if (this.puffs.length > 80) return;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fire ? this.fireTex : this.smoke, transparent: true, depthWrite: false, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !fire }));
    if (fire) sp.material.color.setScalar(3);
    sp.position.copy(pos); sp.scale.setScalar(size * 0.4); this.group.add(sp);
    this.puffs.push({ sp, life, max: life, grow: size, vy: fire ? 0.5 : 1.4 });
  }
  explosion(pos: THREE.Vector3, size: number) {
    this.puff(pos, size * 2.2, true, 0.35);
    for (let i = 0; i < 4; i++) this.puff(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * size, Math.random() * size * 0.5, (Math.random() - 0.5) * size)), size * 1.6, false, 1.1);
  }
  update(dt: number, scroll: number) {
    this.sparks.update(dt, scroll); this.splinters.update(dt, scroll); this.shells.update(dt, scroll);
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]; p.life -= dt;
      if (p.life <= 0) { this.group.remove(p.sp); p.sp.material.dispose(); this.puffs.splice(i, 1); continue; }
      const t = 1 - p.life / p.max;
      p.sp.scale.setScalar(p.grow * (0.4 + t)); p.sp.material.opacity = 1 - t;
      p.sp.position.y += p.vy * dt; p.sp.position.z += scroll * dt;
    }
  }
  clear() { this.sparks.clear(); this.splinters.clear(); this.shells.clear(); for (const p of this.puffs) { this.group.remove(p.sp); p.sp.material.dispose(); } this.puffs.length = 0; }
}
