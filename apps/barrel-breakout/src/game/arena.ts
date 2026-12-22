// @ts-nocheck
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { WEAPONS, HEROES, DIFFICULTIES } from './data';
import type { Game } from './engine';
import { BEND } from './bend';
import { flashTex } from './fx';
import { Level, ARENA_MAPS, rayBox, STEP } from './arenaLevel';
import { arenaShotDamage, loadProfile, rewardMatch } from './profile';

export const FRAG_LIMIT = 10;
const TIME_LIMIT = 480;
const GRAV = 24, JUMP = 8.6, EYE = 1.6, RESPAWN = 3;
const SHOT_SFX = { light: 'pistol', heavy: 'shot', shotgun: 'shotgun', cannon: 'shotgun', laser: 'lazer', plasma: 'blaster', beam: 'lazer' };

export type PowerKind = 'health' | 'mega' | 'armor' | 'quad' | 'haste' | 'upgrade' | 'weapon';
const POWER: Record<PowerKind, { color: number; respawn: number; label: string }> = {
  health: { color: 0x4ade80, respawn: 20, label: '+25 Health' }, mega: { color: 0x38bdf8, respawn: 40, label: 'Mega Health' },
  armor: { color: 0xfacc15, respawn: 25, label: '+50 Armor' }, quad: { color: 0xc084fc, respawn: 60, label: 'QUAD DAMAGE' },
  haste: { color: 0x22d3ee, respawn: 45, label: 'Haste' }, upgrade: { color: 0xfb923c, respawn: 30, label: 'Weapon Upgrade' },
  weapon: { color: 0xffffff, respawn: 30, label: 'Weapon' },
};

export interface ArenaHud {
  hp: number; armor: number; weapon: string; weaponCss: string; level: number; frags: number; foeFrags: number; foeName: string; foeCss: string;
  fragLimit: number; timeLeft: number; dash: number; quad: number; haste: number; dead: number; killer: string; hurt: number; hurtDir: number | null;
  hitAt: number; foeHp: number | null; countdown: number;
}
export interface ArenaResult { victory: boolean; draw: boolean; frags: number; foeFrags: number; foeName: string; credits: number; reward: number | null; map: string }
export type ArenaEvent =
  | { type: 'loading'; progress: number } | { type: 'ready' } | { type: 'hud'; hud: ArenaHud }
  | { type: 'feed'; text: string; tone: 'good' | 'bad' | 'info' } | { type: 'lock'; locked: boolean } | { type: 'end'; result: ArenaResult };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

function makeBody(name: string, isBot: boolean) {
  return { name, isBot, pos: new THREE.Vector3(), vel: new THREE.Vector3(), r: 0.42, h: 1.78, ground: false, yaw: 0, pitch: 0,
    hp: 100, armor: 0, weapon: 0, base: 0, level: 0, cool: 0, quad: 0, haste: 0, dashCd: 0, dashT: 0, dead: 0, frags: 0, killer: '' };
}

export class Arena {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; composer: EffectComposer;
  sun: THREE.DirectionalLight; level!: Level; map; raf = 0; clock = new THREE.Timer(); time = 0;
  player = makeBody('You', false); bot = makeBody('Foe', true); botAI: any = {}; botUnit: any = null; botIdle: any = null; botRun: any = null;
  shots: any[] = []; fx: any[] = []; pickups: any[] = []; matCache = new Map<number, THREE.Material>(); shotGeo = new THREE.SphereGeometry(1, 10, 8);
  flashT = flashTex(); boom = new THREE.PointLight(0xffaa55, 0, 18, 2);
  vm: any = {}; keys: Record<string, boolean> = {}; firing = false; jumpQ = false; active = false; fallback = false; started = false; ended = false;
  countdown = 3; timeLeft = TIME_LIMIT; hudT = 0; hurt = 0; hurtDir: number | null = null; hitAt = 0; shake = 0; lastPlayerShot = -9; bob = 0; recoil = 0;
  sens = Number(localStorage.getItem('bb-sens') ?? 0.0022); cleanup: (() => void)[] = []; diffIdx = 1; profile = loadProfile();

  constructor(public canvas: HTMLCanvasElement, public game: Game, mapId: string, public emit: (e: ArenaEvent) => void) {
    this.map = ARENA_MAPS.find(m => m.id === mapId) ?? ARENA_MAPS[0];
    this.diffIdx = Math.max(0, DIFFICULTIES.findIndex(d => d.id === game.difficulty));
    const hq = game.quality === 'high';
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.setPixelRatio(Math.min(devicePixelRatio, hq ? 1.5 : 1)); r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping;
    this.camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.05, 500); this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera, this.boom);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3024, 0.35));
    this.sun = new THREE.DirectionalLight(this.map.sun, this.map.sunI); this.sun.castShadow = true;
    const sz = hq ? 4096 : 2048; this.sun.shadow.mapSize.set(sz, sz);
    const half = this.map.size / 2 + 6;
    Object.assign(this.sun.shadow.camera, { near: 1, far: 260, left: -half, right: half, top: half, bottom: -half });
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.06;
    this.sun.position.set(60, 110, 40); this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.FogExp2(this.map.fog, this.map.fogD);
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: hq ? 4 : 0 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.4, 0.5, 1.0));
    this.composer.addPass(new OutputPass());
    BEND.value.set(0, 0, 0);
    this.bind();
  }

  // ---------------------------------------------------------------- setup
  async load() {
    const mgr = new THREE.LoadingManager(); mgr.onProgress = (_u, d, t) => this.emit({ type: 'loading', progress: Math.min(0.95, d / t) });
    this.level = new Level(this.map);
    const [env] = await Promise.all([
      new HDRLoader(mgr).loadAsync(`/assets/hdr/${this.map.hdr}.hdr`),
      this.level.build(new THREE.TextureLoader(mgr), this.renderer.capabilities.getMaxAnisotropy(), this.game.assets),
    ]);
    env.mapping = THREE.EquirectangularReflectionMapping;
    this.scene.background = env; this.scene.environment = env; this.scene.environmentIntensity = this.map.env; this.scene.backgroundIntensity = this.map.env;
    this.renderer.toneMappingExposure = this.map.exposure;
    this.scene.add(this.level.group);
    this.buildViewmodel(); this.buildBot(); this.buildPickups();
    const p = this.player; p.base = p.weapon = this.profile.equipped;
    const top = Math.max(...this.profile.owned);
    this.bot.base = this.bot.weapon = THREE.MathUtils.clamp(this.profile.equipped + Math.floor(Math.random() * 8) - 3 + (this.diffIdx - 1) * 6, 0, Math.min(WEAPONS.length - 1, top + 10));
    this.respawn(p); this.respawn(this.bot); this.setViewWeapon();
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
    this.emit({ type: 'loading', progress: 1 }); this.emit({ type: 'ready' });
    this.game.audio.setMusic('battle');
    this.clock.update(); this.loop();
  }

  buildViewmodel() {
    const g = new THREE.Group(); const steel = new THREE.MeshStandardMaterial({ color: 0x24272c, metalness: 0.85, roughness: 0.32 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.5), steel);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.36, 12).rotateX(Math.PI / 2), steel); barrel.position.set(0, 0.02, -0.38);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.07), steel); grip.position.set(0, -0.1, 0.12); grip.rotation.x = 0.3;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 14).rotateX(Math.PI / 2), steel); tube.position.set(0.02, 0.1, -0.05);
    const glowMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.02, 0.34), glowMat); strip.position.set(0, 0.065, -0.02);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), glowMat); core.position.set(0.05, 0.02, 0.05);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    flash.material.color.setScalar(3); flash.position.set(0, 0.02, -0.62); flash.scale.setScalar(0.28);
    g.add(body, barrel, grip, tube, strip, core, flash); g.position.set(0.24, -0.22, -0.42);
    g.traverse(o => { if (o.isMesh) o.renderOrder = 5; });
    this.camera.add(g); this.vm = { g, glowMat, tube, barrel, flash, base: g.position.clone() };
  }
  setViewWeapon() {
    const w = WEAPONS[this.player.weapon];
    this.vm.glowMat.color.set(w.color).multiplyScalar(2.2);
    this.vm.tube.visible = w.mount === 'shoulder' || w.splash > 0;
    this.vm.barrel.scale.set(w.shots > 2 ? 1.8 : 1, w.shots > 2 ? 1.8 : 1, w.family === 'Railgun' || w.family === 'Marksman Rifle' ? 1.6 : 1);
  }

  buildBot() {
    let hi = Math.floor(Math.random() * HEROES.length); if (hi === this.game.heroIdx) hi = (hi + 1) % HEROES.length;
    const u = this.game.makeSquadUnit(0, hi); const hero = HEROES[hi];
    this.bot.name = hero.name; this.botUnit = u; this.botCss = hero.accent;
    const src = hero.model === 'xbot' ? this.game.assets.xbot : this.game.assets.soldier;
    this.botRun = u.mixer.existingAction?.(THREE.AnimationClip.findByName(src.animations, hero.model === 'xbot' ? 'run' : 'Run'));
    const idle = THREE.AnimationClip.findByName(src.animations, hero.model === 'xbot' ? 'idle' : 'Idle');
    if (idle) { this.botIdle = u.mixer.clipAction(idle); this.botIdle.play(); }
    u.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(u.root);
    this.botAI = { think: 0, path: [], goal: null, mode: 'hunt', seen: false, seenAt: -99, reactAt: 0, lastSeen: new THREE.Vector3(), strafe: 1, noise: new THREE.Vector2(), stuckT: 0, lastPos: new THREE.Vector3(), aimYaw: 0, aimPitch: 0 };
  }

  buildPickups() {
    const spots = this.level.spots; const kinds: PowerKind[] = ['mega', 'armor', 'quad'];
    const order: PowerKind[] = ['haste', 'health', 'health', 'upgrade', 'weapon', 'armor', 'health', 'upgrade', 'weapon', 'health', 'weapon', 'upgrade', 'health', 'armor', 'weapon', 'health', 'upgrade', 'weapon', 'health', 'armor', 'weapon'];
    spots.forEach((s, i) => {
      const kind = i < kinds.length ? kinds[i] : order[(i - kinds.length) % order.length];
      const col = POWER[kind].color;
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.3 });
      const geo = kind === 'health' ? new THREE.BoxGeometry(0.5, 0.5, 0.5) : kind === 'mega' ? new THREE.SphereGeometry(0.45, 20, 14)
        : kind === 'armor' ? new THREE.OctahedronGeometry(0.45, 0) : kind === 'quad' ? new THREE.IcosahedronGeometry(0.45, 0)
          : kind === 'haste' ? new THREE.TorusGeometry(0.32, 0.1, 10, 24) : kind === 'upgrade' ? new THREE.ConeGeometry(0.3, 0.6, 4) : new THREE.BoxGeometry(0.9, 0.3, 0.3);
      const icon = new THREE.Mesh(geo, mat); icon.castShadow = true;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.8 }));
      ring.position.y = 0.03;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashT, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
      glow.scale.setScalar(1.8); glow.position.y = 0.9;
      const g = new THREE.Group(); g.add(icon, ring, glow); g.position.copy(s.pos); this.scene.add(g);
      const pk = { kind, pos: s.pos, reach: s.reach, g, icon, mat, ring, glow, active: true, timer: 0, weapon: 0, phase: i };
      if (kind === 'weapon') this.rollWeapon(pk);
      this.pickups.push(pk);
    });
  }
  rollWeapon(pk: any) {
    const e = this.profile.equipped; pk.weapon = THREE.MathUtils.clamp(e + Math.floor(Math.random() * 18) - 4, 0, WEAPONS.length - 1);
    const c = WEAPONS[pk.weapon].color; pk.mat.color.set(c); pk.mat.emissive.set(c); pk.ring.material.color.set(c).multiplyScalar(1.6); pk.glow.material.color.set(c);
  }

  // ---------------------------------------------------------------- input
  bind() {
    const on = (t: any, ev: string, fn: any, o?: any) => { t.addEventListener(ev, fn, o); this.cleanup.push(() => t.removeEventListener(ev, fn, o)); };
    on(document, 'pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (locked) { this.fallback = false; this.setActive(true); } else if (this.active && !this.fallback) this.setActive(false);
    });
    on(document, 'pointerlockerror', () => this.useFallback());
    on(window, 'mousemove', (e: MouseEvent) => {
      if (!this.active) return;
      this.player.yaw -= e.movementX * this.sens; this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - e.movementY * this.sens, -1.5, 1.5);
    });
    on(window, 'mousedown', (e: MouseEvent) => {
      if (!this.active) return;
      if (e.button === 0) this.firing = true; if (e.button === 2) { e.preventDefault(); this.jumpQ = true; }
    });
    on(window, 'mouseup', (e: MouseEvent) => { if (e.button === 0) this.firing = false; });
    on(window, 'contextmenu', (e: Event) => e.preventDefault());
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (!this.active) return;
      if (e.code === 'Escape' && this.fallback) { this.setActive(false); return; }
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.dash(this.player); }
      this.keys[e.code] = true;
    });
    on(window, 'keyup', (e: KeyboardEvent) => { this.keys[e.code] = false; });
    on(window, 'blur', () => { this.keys = {}; this.firing = false; });
    on(window, 'resize', () => {
      this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight, false); this.composer.setSize(innerWidth, innerHeight);
    });
  }
  /** Captures the mouse. Must be called from a click. */
  lock() {
    if (this.ended) return;
    try {
      const p: any = this.canvas.requestPointerLock?.({ unadjustedMovement: true });
      if (!this.canvas.requestPointerLock) this.useFallback();
      else if (p?.catch) p.catch(() => { try { const q: any = this.canvas.requestPointerLock(); q?.catch?.(() => this.useFallback()); } catch { this.useFallback(); } });
    } catch { this.useFallback(); }
    setTimeout(() => { if (!this.active && !this.ended && document.pointerLockElement !== this.canvas) this.useFallback(); }, 600);
  }
  useFallback() { if (this.ended) return; this.fallback = true; this.setActive(true); }
  setActive(a: boolean) {
    if (this.active === a) return; this.active = a; this.keys = {}; this.firing = false;
    if (a) { this.started = true; this.clock.update(); }
    this.game.audio.suspend(!a);
    this.emit({ type: 'lock', locked: a });
  }
  setSensitivity(s: number) { this.sens = s; localStorage.setItem('bb-sens', String(s)); }

  // ---------------------------------------------------------------- physics
  overlaps(b: any, x: any) { const p = b.pos; return p.x + b.r > x.minX && p.x - b.r < x.maxX && p.z + b.r > x.minZ && p.z - b.r < x.maxZ && p.y + b.h > x.minY && p.y < x.maxY; }
  resolve(b: any, axis: number, wasGround: boolean) {
    for (const x of this.level.boxes) {
      if (!this.overlaps(b, x)) continue;
      if (axis === 1) {
        if (b.vel.y <= 0 || b.pos.y > x.maxY - 0.35) { b.pos.y = x.maxY; if (b.vel.y < 0) b.vel.y = 0; b.ground = true; }
        else { b.pos.y = x.minY - b.h - 0.001; b.vel.y = Math.min(0, b.vel.y); }
        continue;
      }
      if (x.maxY - b.pos.y <= STEP && wasGround) { b.pos.y = x.maxY; continue; }
      const k = axis === 0 ? 'x' : 'z'; const mn = axis === 0 ? x.minX : x.minZ, mx = axis === 0 ? x.maxX : x.maxZ;
      b.pos[k] = b.pos[k] < (mn + mx) / 2 ? mn - b.r - 0.001 : mx + b.r + 0.001; b.vel[k] = 0;
    }
  }
  move(b: any, dt: number) {
    const wasGround = b.ground; const n = Math.max(1, Math.ceil(b.vel.length() * dt / 0.3)); const s = dt / n;
    for (let i = 0; i < n; i++) {
      b.pos.x += b.vel.x * s; this.resolve(b, 0, wasGround);
      b.pos.z += b.vel.z * s; this.resolve(b, 2, wasGround);
      b.pos.y += b.vel.y * s; b.ground = false; this.resolve(b, 1, wasGround);
      if (b.pos.y <= 0) { b.pos.y = 0; if (b.vel.y < 0) b.vel.y = 0; b.ground = true; }
    }
  }
  steer(b: any, wish: THREE.Vector3, dt: number, speed: number) {
    if (b.dashT > 0) { b.dashT -= dt; } else {
      const accel = b.ground ? 12 : 2.5; const k = Math.min(1, accel * dt);
      b.vel.x += (wish.x * speed - b.vel.x) * k; b.vel.z += (wish.z * speed - b.vel.z) * k;
    }
    b.vel.y -= GRAV * dt; b.dashCd = Math.max(0, b.dashCd - dt);
    this.move(b, dt);
  }
  dash(b: any, dir?: THREE.Vector3) {
    if (b.dead || b.dashCd > 0 || (b === this.player && (!this.active || this.countdown > 0))) return;
    const d = dir ?? this.wishDir(b); if (d.lengthSq() < 0.01) d.set(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
    b.vel.x = d.x * 24; b.vel.z = d.z * 24; b.vel.y = Math.max(b.vel.y, 2); b.dashT = 0.2; b.dashCd = 1.1;
    if (b === this.player) { this.game.audio.play('sword', { volume: 0.5, rate: 1.3 }); this.shake = Math.max(this.shake, 0.1); }
  }
  wishDir(b: any) {
    const k = this.keys; const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    return new THREE.Vector3(-s * f + c * r, 0, -c * f - s * r).normalize();
  }

  // ---------------------------------------------------------------- weapons
  eye(b: any, out = new THREE.Vector3()) { return out.set(b.pos.x, b.pos.y + (b.isBot ? 1.45 : EYE), b.pos.z); }
  chest(b: any, out = new THREE.Vector3()) { return out.set(b.pos.x, b.pos.y + 1.1, b.pos.z); }
  foeOf(b: any) { return b === this.player ? this.bot : this.player; }
  bodyBox(b: any) { return { minX: b.pos.x - b.r, maxX: b.pos.x + b.r, minY: b.pos.y, maxY: b.pos.y + b.h, minZ: b.pos.z - b.r, maxZ: b.pos.z + b.r }; }

  fire(b: any, origin: THREE.Vector3, dir: THREE.Vector3) {
    const w = WEAPONS[b.weapon]; b.cool = w.fireRate * (1 - 0.05 * b.level);
    const dmg = arenaShotDamage(b.weapon, b.level) * (b.quad > 0 ? 4 : 1) * (b.isBot ? [0.55, 0.8, 1, 1.25][this.diffIdx] : 1);
    const mat = this.matFor(b.weapon);
    for (let k = 0; k < w.shots; k++) {
      const d = dir.clone(); const sp = w.spread * 0.2;
      if (sp > 0) { d.x += (Math.random() - 0.5) * sp; d.y += (Math.random() - 0.5) * sp * 0.6; d.z += (Math.random() - 0.5) * sp; d.normalize(); }
      const speed = w.speed * (w.path === 'rocket' ? 0.45 : 1);
      const vel = d.multiplyScalar(speed); if (w.path === 'arc') vel.y += 3; if (w.path === 'lob') vel.y += 7;
      const mesh = new THREE.Mesh(this.shotGeo, mat);
      const round = ['grenade', 'mortar', 'orb', 'plasma'].includes(w.shape);
      const s = 0.05 * w.size; mesh.scale.set(round ? s * 2.4 : s, round ? s * 2.4 : s, round ? s * 2.4 : Math.min(1.1, w.speed * 0.01) * w.size * 0.7);
      mesh.position.copy(origin); this.scene.add(mesh);
      this.shots.push({ mesh, pos: origin.clone(), vel, w, owner: b, dmg, age: 0, side: new THREE.Vector3(-vel.z, 0, vel.x).normalize(), trail: 0 });
    }
    if (b === this.player) {
      this.game.audio.shot(w.sound, b.weapon); this.recoil = 1; this.vm.flash.material.opacity = 1; this.lastPlayerShot = this.time;
    } else {
      const d = b.pos.distanceTo(this.player.pos);
      this.game.audio.play(SHOT_SFX[w.sound], { volume: THREE.MathUtils.clamp(1 - d / 80, 0.12, 1) * 0.55, throttle: 0.05 });
      if (this.botUnit) { this.botUnit.flash.material.opacity = 1; }
    }
  }
  matFor(i: number) {
    let m = this.matCache.get(i);
    if (!m) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(WEAPONS[i].color).multiplyScalar(2.6), toneMapped: false }); this.matCache.set(i, m); }
    return m;
  }

  updateShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.age += dt; const w = s.w; const foe = this.foeOf(s.owner);
      if (w.path === 'arc' || w.path === 'lob') s.vel.y -= 16 * dt;
      if (w.path === 'rocket' && s.vel.length() < w.speed) s.vel.multiplyScalar(1 + 4 * dt);
      if (w.path === 'homing' && !foe.dead && s.age > 0.15) {
        const sp = s.vel.length(); this.chest(foe, _a).sub(s.pos).normalize().multiplyScalar(sp);
        s.vel.lerp(_a, Math.min(1, 2.2 * dt)).setLength(sp);
      }
      const L = s.vel.length() * dt; _b.copy(s.vel).normalize();
      let t = this.level.ray(s.pos, _b, L); let hitBody = null;
      for (const b of [this.player, this.bot]) {
        if (b === s.owner || b.dead) continue;
        const tb = rayBox(s.pos.x, s.pos.y, s.pos.z, _b.x, _b.y, _b.z, t, this.bodyBox(b), 0.08);
        if (tb >= 0 && tb <= t) { t = tb; hitBody = b; }
      }
      if (t < L || s.age > 4) {
        const at = s.pos.clone().addScaledVector(_b, Math.min(t, L));
        if (w.splash > 0) this.explode(at, w.splash * 1.5, s.dmg, s.owner, hitBody);
        else {
          if (hitBody) this.damage(hitBody, s.dmg, s.owner, s.pos);
          this.spawnFx(at, w.color, 0.5 + w.size * 0.2, 0.14, false);
        }
        this.scene.remove(s.mesh); this.shots.splice(i, 1); continue;
      }
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      if (w.path === 'wave') s.mesh.position.addScaledVector(s.side, Math.sin(s.age * 18) * 0.25);
      s.mesh.lookAt(_c.copy(s.mesh.position).add(s.vel));
      if ((w.path === 'rocket' || w.path === 'homing' || w.shape === 'grenade') && (s.trail -= dt) <= 0 && this.fx.length < 120) { s.trail = 0.04; this.spawnFx(s.pos, 0x9a9a9a, 0.5, 0.5, true, 0.35); }
    }
  }
  explode(at: THREE.Vector3, radius: number, dmg: number, owner: any, direct: any) {
    this.spawnFx(at, 0xffa040, radius * 1.4, 0.45, true); this.spawnFx(at, 0xffffff, radius * 0.6, 0.15, false);
    this.boom.position.copy(at).y += 1; this.boom.intensity = 60;
    const d = at.distanceTo(this.player.pos); this.shake = Math.max(this.shake, THREE.MathUtils.clamp(1 - d / 25, 0, 0.6));
    this.game.audio.play(d < 30 ? 'explosion' : 'explode', { volume: THREE.MathUtils.clamp(1 - d / 90, 0.15, 1) * 0.8, throttle: 0.05 });
    for (const b of [this.player, this.bot]) {
      if (b.dead) continue;
      const c = this.chest(b, _a); const dist = b === direct ? 0 : c.distanceTo(at); if (dist > radius) continue;
      if (b !== direct && !this.level.los(at.clone().setY(at.y + 0.2), c)) continue;
      const f = 1 - dist / radius;
      const push = _c.copy(c).sub(at).setY(0); if (push.lengthSq() < 0.01) push.set(0, 0, 0); else push.normalize();
      b.vel.addScaledVector(push, f * 13); b.vel.y += f * (b === owner ? 9 : 5);
      this.damage(b, dmg * (0.35 + 0.65 * f) * (b === owner ? 0.35 : 1), owner, at);
    }
  }
  damage(b: any, amount: number, from: any, at: THREE.Vector3) {
    if (b.dead || this.ended) return;
    if (b.dashT > 0 && from !== b) amount *= 0.35;
    const soak = Math.min(b.armor, amount * 0.66); b.armor -= soak; b.hp -= amount - soak;
    if (b === this.player) {
      this.hurt = Math.min(1, this.hurt + amount / 40);
      if (from !== b) { const ang = Math.atan2(at.x - b.pos.x, at.z - b.pos.z); this.hurtDir = ang + b.yaw + Math.PI; }
      this.game.audio.play('bossHit', { volume: 0.35, rate: 1.2, throttle: 0.1 });
    } else if (from === this.player) this.hitAt = performance.now();
    if (b.hp <= 0) this.kill(b, from);
  }
  kill(b: any, by: any) {
    b.dead = RESPAWN; b.hp = 0; b.killer = by === b ? 'yourself' : by.name;
    if (by === b) b.frags -= 1; else by.frags += 1;
    this.spawnFx(this.chest(b), 0xff3b2f, 2.2, 0.6, true);
    if (b === this.player) {
      this.game.audio.play('playerDeath', { volume: 0.8 });
      this.emit({ type: 'feed', text: by === b ? 'You fragged yourself' : `${by.name} fragged you`, tone: 'bad' });
    } else {
      this.game.audio.play('death', { volume: 0.8 }); this.botUnit.root.visible = false;
      this.emit({ type: 'feed', text: by === b ? `${b.name} fragged themselves` : `You fragged ${b.name}`, tone: 'good' });
    }
    if (by.frags >= FRAG_LIMIT) this.finish();
  }
  respawn(b: any) {
    const other = this.foeOf(b); const sp = this.level.spawns;
    let best = sp[0], bd = -1;
    for (const s of sp) { const d = s.distanceTo(other.pos) + Math.random() * 10; if (d > bd) { bd = d; best = s; } }
    b.pos.copy(best); b.vel.set(0, 0, 0); b.hp = 100; b.armor = 0; b.weapon = b.base; b.level = 0; b.quad = 0; b.haste = 0; b.dead = 0; b.dashT = 0; b.cool = 0.5;
    b.yaw = Math.atan2(best.x, best.z); b.pitch = 0;
    if (b === this.player) this.setViewWeapon();
    else if (this.botUnit) { this.botUnit.root.visible = true; this.botAI.path = []; this.botAI.seen = false; }
  }

  // ---------------------------------------------------------------- pickups
  updatePickups(dt: number) {
    for (const pk of this.pickups) {
      pk.icon.rotation.y += dt * 1.6; pk.icon.position.y = 0.9 + Math.sin(this.time * 2 + pk.phase) * 0.15;
      if (!pk.active) { if ((pk.timer -= dt) <= 0) { pk.active = true; pk.icon.visible = pk.glow.visible = true; pk.ring.material.opacity = 0.8; if (pk.kind === 'weapon') this.rollWeapon(pk); } continue; }
      for (const b of [this.player, this.bot]) {
        if (b.dead || Math.hypot(b.pos.x - pk.pos.x, b.pos.z - pk.pos.z) > 1.3 || Math.abs(b.pos.y - pk.pos.y) > 1.6) continue;
        if (!this.grab(b, pk)) continue;
        pk.active = false; pk.timer = POWER[pk.kind].respawn; pk.icon.visible = pk.glow.visible = false; pk.ring.material.opacity = 0.15;
        break;
      }
    }
  }
  grab(b: any, pk: any) {
    const k = pk.kind; let msg = POWER[k].label;
    if (k === 'health') { if (b.hp >= 100) return false; b.hp = Math.min(100, b.hp + 25); }
    else if (k === 'mega') { if (b.hp >= 200) return false; b.hp = Math.min(200, b.hp + 100); }
    else if (k === 'armor') { if (b.armor >= 150) return false; b.armor = Math.min(150, b.armor + 50); }
    else if (k === 'quad') b.quad = 15;
    else if (k === 'haste') b.haste = 15;
    else if (k === 'upgrade') { if (b.level >= 5) return false; b.level++; msg = `Weapon level ${b.level}`; }
    else if (k === 'weapon') { b.weapon = pk.weapon; msg = WEAPONS[pk.weapon].name; if (b === this.player) this.setViewWeapon(); }
    if (b === this.player) { this.game.audio.play('pickup', { volume: 0.7, throttle: 0 }); this.emit({ type: 'feed', text: msg, tone: k === 'quad' ? 'good' : 'info' }); }
    else if (k === 'quad' || k === 'mega') this.emit({ type: 'feed', text: `${b.name} took ${POWER[k].label}`, tone: 'bad' });
    return true;
  }

  // ---------------------------------------------------------------- player
  updatePlayer(dt: number) {
    const p = this.player;
    if (p.dead) { if ((p.dead -= dt) <= 0) this.respawn(p); return; }
    const k = this.keys;
    if (k.ArrowLeft) p.yaw += 2.4 * dt; if (k.ArrowRight) p.yaw -= 2.4 * dt;
    if (this.jumpQ && p.ground) { p.vel.y = JUMP; p.ground = false; }
    this.jumpQ = false;
    this.steer(p, this.wishDir(p), dt, 8.2 * (p.haste > 0 ? 1.35 : 1));
    p.cool -= dt; p.quad = Math.max(0, p.quad - dt); p.haste = Math.max(0, p.haste - dt);
    if (this.firing && p.cool <= 0) {
      const eye = this.eye(p); const fwd = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
      let t = this.level.ray(eye, fwd, 250);
      if (!this.bot.dead) { const tb = rayBox(eye.x, eye.y, eye.z, fwd.x, fwd.y, fwd.z, t, this.bodyBox(this.bot)); if (tb >= 0) t = tb; }
      const aim = eye.clone().addScaledVector(fwd, Math.max(t, 2));
      const right = new THREE.Vector3(1, 0, 0).applyEuler(this.camera.rotation);
      const origin = eye.clone().addScaledVector(fwd, 0.45).addScaledVector(right, 0.14); origin.y -= 0.1;
      this.fire(p, origin, aim.sub(origin).normalize());
    }
  }

  // ---------------------------------------------------------------- bot brain
  updateBot(dt: number) {
    const b = this.bot, p = this.player, ai = this.botAI, lv = this.level; const D = this.diffIdx;
    if (b.dead) { if ((b.dead -= dt) <= 0) this.respawn(b); return; }
    b.cool -= dt; b.quad = Math.max(0, b.quad - dt); b.haste = Math.max(0, b.haste - dt);
    const eye = this.eye(b), pc = this.chest(p);
    const see = !p.dead && eye.distanceTo(pc) < 90 && lv.los(eye, pc);
    if (see) { if (!ai.seen) ai.reactAt = this.time + [0.7, 0.45, 0.32, 0.22][D]; ai.seenAt = this.time; ai.lastSeen.copy(p.pos); }
    ai.seen = see;
    const w = WEAPONS[b.weapon];
    if ((ai.think -= dt) <= 0) {
      ai.think = 0.3 + Math.random() * 0.1;
      const err = [0.11, 0.075, 0.05, 0.032][D]; ai.noise.set((Math.random() - 0.5) * err * 2, (Math.random() - 0.5) * err);
      if (Math.random() < 0.25) ai.strafe *= -1;
      let best = null, bs = 0;
      for (const pk of this.pickups) {
        if (!pk.active || !pk.reach) continue;
        const v = pk.kind === 'health' ? (b.hp < 100 ? (100 - b.hp) / 40 : 0) : pk.kind === 'mega' ? 2.4 : pk.kind === 'armor' ? (b.armor < 120 ? 1.2 : 0)
          : pk.kind === 'quad' ? 3 : pk.kind === 'haste' ? 0.8 : pk.kind === 'upgrade' ? (b.level < 5 ? 1.3 : 0) : pk.weapon > b.weapon ? 1.6 : 0;
        const s = (v / (1 + pk.pos.distanceTo(b.pos) / 14)) * (see && b.hp > 45 ? 0.35 : 1);
        if (s > bs) { bs = s; best = pk; }
      }
      let goal: THREE.Vector3;
      if (see && b.hp > 45 && bs < 0.6) {
        ai.mode = 'fight';
        const want = w.splash > 0 ? 14 : w.shots > 2 ? 7 : w.family === 'Railgun' || w.family === 'Marksman Rifle' ? 26 : 13;
        const a = Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z) + ai.strafe * 0.7;
        goal = new THREE.Vector3(p.pos.x + Math.sin(a) * want, 0, p.pos.z + Math.cos(a) * want);
      } else if (best) { ai.mode = 'item'; goal = best.pos; }
      else { ai.mode = 'hunt'; goal = this.time - ai.seenAt < 7 ? ai.lastSeen.clone() : p.pos.clone(); }
      ai.path = lv.path(b.pos, goal);
      // Stuck: hop and try another way
      if (b.pos.distanceTo(ai.lastPos) < 0.4 && ai.path.length) { ai.stuckT += 0.3; if (ai.stuckT > 0.9 && b.ground) { b.vel.y = JUMP; ai.strafe *= -1; ai.stuckT = 0; } } else ai.stuckT = 0;
      ai.lastPos.copy(b.pos);
      if (see && b.ground && Math.random() < [0.05, 0.12, 0.2, 0.3][D]) b.vel.y = JUMP;
    }
    // Follow the path
    while (ai.path.length && Math.hypot(ai.path[0].x - b.pos.x, ai.path[0].z - b.pos.z) < 0.9) ai.path.shift();
    const wish = ai.path.length ? _a.set(ai.path[0].x - b.pos.x, 0, ai.path[0].z - b.pos.z).normalize() : _a.set(0, 0, 0);
    if (ai.mode === 'fight' && ai.path.length === 0) wish.set(Math.cos(b.yaw) * ai.strafe, 0, -Math.sin(b.yaw) * ai.strafe);
    this.steer(b, wish.clone(), dt, 7.6 * [0.85, 0.95, 1, 1.08][D] * (b.haste > 0 ? 1.3 : 1));
    // Dodge incoming fire
    if (see && this.time - this.lastPlayerShot < 0.25 && Math.random() < [0.2, 0.5, 0.9, 1.4][D] * dt * 3) {
      this.dash(b, new THREE.Vector3(Math.cos(b.yaw) * ai.strafe, 0, -Math.sin(b.yaw) * ai.strafe));
    }
    // Aim: lead the target, lift for lobbed rounds
    let ty: number, tp: number;
    if (see) {
      const dist = eye.distanceTo(pc); const tt = dist / Math.max(10, w.speed);
      const lead = [0.3, 0.6, 0.85, 1][D];
      const tgt = pc.clone().addScaledVector(p.vel, tt * lead);
      if (w.path === 'arc' || w.path === 'lob') tgt.y += 0.5 * 16 * tt * tt - (w.path === 'lob' ? 7 : 3) * tt;
      const d = tgt.sub(eye); ty = Math.atan2(-d.x, -d.z) + ai.noise.x; tp = Math.atan2(d.y, Math.hypot(d.x, d.z)) + ai.noise.y;
    } else {
      const v = b.vel; ty = Math.hypot(v.x, v.z) > 0.5 ? Math.atan2(-v.x, -v.z) : b.yaw; tp = 0;
    }
    const turn = [3, 4.5, 6.5, 9][D] * dt; let dy = ((ty - b.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    b.yaw += THREE.MathUtils.clamp(dy, -turn, turn); b.pitch += THREE.MathUtils.clamp(tp - b.pitch, -turn, turn);
    if (see && this.time > ai.reactAt && Math.abs(dy) < 0.18 && b.cool <= 0) {
      const dir = new THREE.Vector3(-Math.sin(b.yaw) * Math.cos(b.pitch), Math.sin(b.pitch), -Math.cos(b.yaw) * Math.cos(b.pitch));
      this.fire(b, eye.clone().addScaledVector(dir, 0.6), dir);
    }
    // Model
    const u = this.botUnit; u.root.position.copy(b.pos); u.root.rotation.y = b.yaw;
    const sp = Math.min(1, Math.hypot(b.vel.x, b.vel.z) / 6);
    this.botRun?.setEffectiveWeight(sp); this.botIdle?.setEffectiveWeight(1 - sp);
    u.mixer.update(dt * (0.6 + sp * 0.7)); u.flash.material.opacity *= Math.pow(0.0001, dt);
  }

  // ---------------------------------------------------------------- effects
  spawnFx(at: THREE.Vector3, color: number, size: number, life: number, grow: boolean, alpha = 1) {
    if (this.fx.length > 160) { const old = this.fx.shift(); this.scene.remove(old.s); old.s.material.dispose(); }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashT, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    s.position.copy(at); s.scale.setScalar(size); this.scene.add(s);
    this.fx.push({ s, t: 0, life, size, grow, alpha });
  }
  updateFx(dt: number) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t += dt; const k = f.t / f.life;
      if (k >= 1) { this.scene.remove(f.s); f.s.material.dispose(); this.fx.splice(i, 1); continue; }
      f.s.material.opacity = (1 - k) * f.alpha; if (f.grow) f.s.scale.setScalar(f.size * (0.35 + k * 0.9));
    }
    this.boom.intensity *= Math.pow(0.002, dt);
  }

  // ---------------------------------------------------------------- loop
  loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.clock.update(); const dt = Math.min(0.05, this.clock.getDelta());
    if (this.active && !this.ended) this.tick(dt);
    this.updateCamera(dt);
    this.composer.render();
  };
  tick(dt: number) {
    this.time += dt;
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown); this.countdown -= dt;
      if (Math.ceil(this.countdown) !== before && this.countdown > 0) this.game.audio.play('pickup', { volume: 0.4, rate: 0.7, throttle: 0 });
      if (this.countdown <= 0) { this.emit({ type: 'feed', text: 'FIGHT!', tone: 'good' }); this.game.audio.play('roar', { volume: 0.6 }); }
      this.updateBotModelIdle(dt); this.emitHud(dt); return;
    }
    this.timeLeft -= dt; if (this.timeLeft <= 0) { this.finish(); return; }
    this.updatePlayer(dt); this.updateBot(dt);
    // Bodies don't overlap
    const p = this.player, b = this.bot;
    if (!p.dead && !b.dead) { const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.84 && d > 0.001 && Math.abs(b.pos.y - p.pos.y) < 1.7) { const k = (0.84 - d) / 2 / d; p.pos.x -= dx * k; p.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; } }
    this.updateShots(dt); this.updatePickups(dt); this.updateFx(dt);
    this.hurt = Math.max(0, this.hurt - dt * 1.2); if (this.hurt === 0) this.hurtDir = null;
    this.emitHud(dt);
  }
  updateBotModelIdle(dt: number) { const u = this.botUnit; if (!u) return; u.root.position.copy(this.bot.pos); u.root.rotation.y = this.bot.yaw; this.botRun?.setEffectiveWeight(0); this.botIdle?.setEffectiveWeight(1); u.mixer.update(dt); }
  updateCamera(dt: number) {
    const p = this.player; const cam = this.camera;
    this.eye(p, cam.position);
    const moving = p.ground && Math.hypot(p.vel.x, p.vel.z) > 1;
    if (moving && this.active) this.bob += dt * Math.hypot(p.vel.x, p.vel.z) * 1.4;
    cam.position.y += moving ? Math.sin(this.bob) * 0.035 : 0;
    if (p.dead) { cam.position.y = p.pos.y + 0.35; }
    cam.rotation.set(p.pitch, p.yaw, p.dead ? 0.5 : 0);
    if (this.shake > 0) { cam.position.x += (Math.random() - 0.5) * this.shake * 0.3; cam.position.y += (Math.random() - 0.5) * this.shake * 0.3; this.shake = Math.max(0, this.shake - dt * 1.8); }
    const vm = this.vm; vm.g.visible = !p.dead;
    this.recoil = Math.max(0, this.recoil - dt * 9);
    vm.g.position.set(vm.base.x + Math.cos(this.bob * 0.5) * 0.012, vm.base.y + Math.abs(Math.sin(this.bob * 0.5)) * 0.012 - this.recoil * 0.015, vm.base.z + this.recoil * 0.07);
    vm.g.rotation.x = this.recoil * 0.12; vm.flash.material.opacity *= Math.pow(0.00001, dt); vm.flash.material.rotation = Math.random() * 6;
  }
  emitHud(dt: number) {
    if ((this.hudT -= dt) > 0) return; this.hudT = 0.08;
    const p = this.player, b = this.bot; const w = WEAPONS[p.weapon];
    const foeVisible = !b.dead && this.botAI.seen;
    this.emit({ type: 'hud', hud: {
      hp: Math.max(0, Math.ceil(p.hp)), armor: Math.ceil(p.armor), weapon: w.name, weaponCss: w.css, level: p.level, frags: p.frags, foeFrags: b.frags,
      foeName: b.name, foeCss: this.botCss ?? '#f43f5e', fragLimit: FRAG_LIMIT, timeLeft: Math.max(0, this.timeLeft), dash: p.dashCd <= 0 ? 1 : 1 - p.dashCd / 1.1,
      quad: p.quad, haste: p.haste, dead: p.dead, killer: p.killer, hurt: this.hurt, hurtDir: this.hurtDir, hitAt: this.hitAt,
      foeHp: foeVisible ? Math.max(0, b.hp) : null, countdown: Math.max(0, this.countdown),
    } });
  }
  finish() {
    if (this.ended) return; this.ended = true;
    const p = this.player, b = this.bot; const draw = p.frags === b.frags; const victory = p.frags > b.frags;
    const { credits, reward } = rewardMatch(this.profile, victory, Math.max(0, p.frags), this.diffIdx);
    this.game.audio.play(victory ? 'bigBoom' : 'playerDeath', { volume: 0.7 });
    if (document.pointerLockElement) document.exitPointerLock();
    this.active = false; this.game.audio.suspend(false);
    this.emit({ type: 'end', result: { victory, draw, frags: p.frags, foeFrags: b.frags, foeName: b.name, credits, reward, map: this.map.name } });
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.cleanup.forEach(f => f());
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    for (const s of this.shots) this.scene.remove(s.mesh);
    this.scene.environment?.dispose?.();
    this.renderer.dispose(); this.composer.dispose?.();
  }
}
