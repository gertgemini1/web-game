// @ts-nocheck
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { WEAPONS, ENEMIES, BOSS, BIOMES, RANKS, HEROES, DIFFICULTIES, MAX_SQUAD, tierRange, rankBreakdown, type Archetype, type Difficulty } from './data';
import { decorateEnemy, decorateHero } from './gear';
import { GRAVITY } from './bullets';
import { AudioManager } from './audio';
import { World } from './world';
import { Effects, LabelSprite, flashTex } from './fx';
import { Projectiles } from './bullets';
import { BEND, installBend } from './bend';
import { GradeShader } from './grade';

installBend();

export type Route = 'normal' | 'gauntlet' | 'supply';
export interface DuelHud { hp: number; maxHp: number; round: number; foes: { name: string; hp: number; glow: string }[]; dash: number }
export interface Hud {
  score: number; squad: number; ranks: number[]; weapon: string; tier: number; weaponCss: string;
  biome: string; stage: number; progress: number; bossHp: number | null; best: number; route: Route;
  threat: number; duel: DuelHud | null;
}
export interface Upgrade { id: string; title: string; sub: string }
export type GameEvent =
  | { type: 'loading'; progress: number }
  | { type: 'ready' }
  | { type: 'hud'; hud: Hud }
  | { type: 'banner'; title: string; sub: string }
  | { type: 'end'; victory: boolean; score: number; squad: number; weapon: string; best: number; stage: number; mode: 'run' | 'duel' }
  | { type: 'upgrade'; round: number; choices: Upgrade[] }
  | { type: 'pause'; paused: boolean };

const MAX_X = 3.55;
const VISIBLE_PER_RANK = [7, 7, 7, 6];
const SEGMENTS = 44; // twice the previous stage length
const LOOKAHEAD = 150;
const _v = new THREE.Vector3();

type Mode = 'menu' | 'playing' | 'paused' | 'ended' | 'upgrade';
const ARENA_X = 5.2;
const TACTICS = [[1.3, 'Enemies are dodging your fire'], [1.6, 'Enemies are flanking your squad'], [2.0, 'Enemies are coordinating volleys'], [2.4, 'Enemies are charging your lines']] as const;

export class Game {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  composer: EffectComposer; bloom: UnrealBloomPass; grade: ShaderPass; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  audio = new AudioManager(); world!: World; fx!: Effects; shots = new Projectiles(); timer = new THREE.Timer();
  assets: any = {}; envCache = new Map<string, THREE.Texture>(); rankMats: any[] = [];
  mode: Mode = 'menu'; raf = 0; time = 0; frame = 0;
  stage = 1; score = 0; squadCount = 1; tier = 0; maxTier = 0; heroX = 0; targetX = 0;
  distance = 0; stageLength = 1500; shake = 0; hudTimer = 0; flash = 0;
  best = Number(typeof localStorage !== 'undefined' ? localStorage.getItem('bb-best') ?? 0 : 0);
  squadRoot = new THREE.Group(); squad: any[] = []; ranks = [1, 0, 0, 0]; valueFactor = 1;
  barrels: any[] = []; gates: any[] = []; enemies: any[] = []; fireballs: any[] = []; dividers: any[] = []; boss: any = null;
  gen = { d: 40, seg: 0, route: 'normal' as Route, routeLeft: 0, bossSpawned: false };
  bendTarget = new THREE.Vector3(); bendTimer = 0;
  basePR = 1; prScale = 1; frameAvg = 16;
  keys = { left: false, right: false, up: false, down: false }; drag: any = null; pendingTier = 0; fireMat: any; fireGeo: any;
  cleanup: (() => void)[] = [];
  kind: 'run' | 'duel' = 'run'; hostile: any[] = []; hostileMats = new Map<string, THREE.Material>(); hostileGeo = new THREE.IcosahedronGeometry(0.16, 1);
  difficulty: Difficulty = (typeof localStorage !== 'undefined' && (localStorage.getItem('bb-difficulty') as Difficulty)) || 'soldier';
  heroIdx = Number(typeof localStorage !== 'undefined' ? localStorage.getItem('bb-hero') ?? 0 : 0) % HEROES.length;
  skill = 1; stat = { t: 0, kills: 0, killZ: 0, lost: 0 }; tactic = 0; heroMats = new Map<number, Map<string, any>>(); lastRes = 0;
  aimList: any[] = [];
  duel = { round: 1, hp: 100, maxHp: 100, dmg: 1, rate: 1, move: 1, tier: 0, dashCd: 0, dashT: 0, dx: 0, dz: 0, heroZ: 0, vx: 0, vz: 0, hurt: 0, best: 0 };
  get diff() { return DIFFICULTIES.find(d => d.id === this.difficulty) ?? DIFFICULTIES[1]; }

  constructor(public canvas: HTMLCanvasElement, public emit: (e: GameEvent) => void, public quality: 'high' | 'low') {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    this.basePR = Math.min(devicePixelRatio, quality === 'high' ? 1.75 : 1);
    r.setPixelRatio(this.basePR); r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = true;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.2, 420);
    this.camera.position.set(0, 7.2, 12.5);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x3a3024, 0.3);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const sz = quality === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sz, sz);
    Object.assign(this.sun.shadow.camera, { near: 1, far: 120, left: -20, right: 20, top: 34, bottom: -30 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 2;
    this.sun.target.position.set(0, 0, -12);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.squadRoot);
    this.scene.fog = new THREE.FogExp2(0xcfd8dc, 0.011);

    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.45, 0.5, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.scene.add(this.shots.group);
    this.bindInput();
    this.skill = this.loadSkill();
  }

  // ---------------------------------------------------------------- loading
  async load() {
    const mgr = new THREE.LoadingManager();
    mgr.onProgress = (_u, done, total) => this.emit({ type: 'loading', progress: Math.min(0.95, done / total) });
    const gltf = new GLTFLoader(mgr); const tl = new THREE.TextureLoader(mgr);
    await document.fonts?.load?.("700 64px 'Oswald'").catch(() => {});
    const [soldier, xbot, barrel, boulder] = await Promise.all(
      ['Soldier.glb', 'Xbot.glb', 'wine_barrel_01/wine_barrel_01.gltf', 'boulder_01/boulder_01.gltf'].map(f => gltf.loadAsync(`/assets/models/${f}`)),
    );
    this.assets = { soldier, xbot, barrel: this.normalise(barrel.scene, 2.1), flash: flashTex() };
    for (const s of [soldier.scene, xbot.scene]) s.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    let rock: any = null;
    boulder.scene.traverse(o => { if (o.isMesh && !rock) rock = o; });
    const rg = rock.geometry.clone(); rg.computeBoundingBox();
    const bb = rg.boundingBox; const s = 1 / Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
    rg.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y - (bb.max.y - bb.min.y) * 0.15, -(bb.min.z + bb.max.z) / 2).scale(s, s, s);
    this.assets.rock = { geometry: rg, material: rock.material };
    this.world = new World(tl, this.renderer.capabilities.getMaxAnisotropy(), this.assets.rock, this.quality === 'high');
    this.scene.add(this.world.group);
    let wood: any = null; this.assets.barrel.traverse(o => { if (o.isMesh && !wood) wood = o.material; });
    this.fx = new Effects(wood ?? new THREE.MeshStandardMaterial({ color: 0x6b4423 }));
    this.scene.add(this.fx.group);
    this.buildRankMaterials();
    this.shots.warm(0, 14);
    await this.applyBiome(0);
    this.setSquad(1);
    this.resetGen(); this.generate();
    // Compile every shader now so the first fight never hitches
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
    this.emit({ type: 'loading', progress: 1 });
    this.emit({ type: 'ready' });
    this.timer.update();
    this.loop();
  }

  normalise(obj: THREE.Object3D, height: number) {
    const box = new THREE.Box3().setFromObject(obj); const size = box.getSize(new THREE.Vector3());
    const wrap = new THREE.Group(); const s = height / size.y;
    obj.scale.setScalar(s); obj.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s);
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    wrap.add(obj); wrap.userData.radius = Math.max(size.x, size.z) * s / 2; return wrap;
  }

  async applyBiome(i: number) {
    const b = BIOMES[i % BIOMES.length];
    let env = this.envCache.get(b.hdr);
    if (!env) {
      env = await new HDRLoader().loadAsync(`/assets/hdr/${b.hdr}.hdr`);
      env.mapping = THREE.EquirectangularReflectionMapping;
      for (const [k, old] of this.envCache) { if (k !== b.hdr) { old.dispose(); this.envCache.delete(k); } } // keep GPU memory flat
      this.envCache.set(b.hdr, env);
    }
    this.scene.background = env; this.scene.environment = env;
    this.scene.environmentIntensity = b.envIntensity; this.scene.backgroundIntensity = b.envIntensity;
    this.scene.fog.color.setHex(b.fog); this.scene.fog.density = b.fogDensity;
    this.sun.color.setHex(b.sun); this.sun.intensity = b.sunIntensity;
    this.sun.position.set(b.sunDir[0], Math.max(12, b.sunDir[1]), b.sunDir[2] * 0.5);
    this.renderer.toneMappingExposure = b.exposure;
    const g = this.grade.uniforms; g.uContrast.value = b.grade.contrast; g.uSaturation.value = b.grade.saturation; g.uTint.value.set(...b.grade.tint);
    this.world.applyBiome(b);
    this.renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- squad
  buildRankMaterials() {
    this.rankMats = RANKS.map((rank, ri) => {
      const src = rank.model === 'soldier' ? this.assets.soldier.scene : this.assets.xbot.scene;
      const map = new Map();
      src.traverse(o => {
        if (!o.isMesh || map.has(o.material.uuid)) return;
        const isGlow = /Visor|Joints/.test(o.material.name);
        let m;
        if (ri === 0) m = o.material;
        else if (rank.model === 'xbot') m = isGlow
          ? new THREE.MeshStandardMaterial({ color: 0x111111, emissive: rank.emissive, emissiveIntensity: rank.glow, roughness: 0.3 })
          : new THREE.MeshStandardMaterial({ color: rank.tint, metalness: rank.metal, roughness: 0.32 });
        else {
          m = o.material.clone();
          if (isGlow) { m.emissive = new THREE.Color(rank.emissive); m.emissiveIntensity = rank.glow; }
          else { m.color = new THREE.Color(rank.tint).lerp(new THREE.Color(1, 1, 1), 0.45); m.metalness = rank.metal; m.roughness = 0.35; m.emissive = new THREE.Color(rank.emissive); m.emissiveIntensity = 0.05; }
        }
        map.set(o.material.uuid, m);
      });
      return map;
    });
  }

  /** Materials for one of the 20 playable characters, made once and shared by every unit wearing them. */
  heroMaterials(hi: number) {
    let map = this.heroMats.get(hi); if (map) return map;
    const hero = HEROES[hi]; map = new Map();
    const src = hero.model === 'xbot' ? this.assets.xbot.scene : this.assets.soldier.scene;
    src.traverse(o => {
      if (!o.isMesh || map.has(o.material.uuid)) return;
      const glow = /Visor|Joints/.test(o.material.name);
      let m;
      if (hero.model === 'xbot') m = glow ? new THREE.MeshStandardMaterial({ color: 0x111111, emissive: hero.accent, emissiveIntensity: 2.2, roughness: 0.3 })
        : new THREE.MeshStandardMaterial({ color: hero.tint, metalness: 0.75, roughness: 0.35 });
      else { m = o.material.clone(); if (glow) { m.emissive = new THREE.Color(hero.accent); m.emissiveIntensity = 1.5; } else if (hero.tint !== '#ffffff') m.color = new THREE.Color(hero.tint).lerp(new THREE.Color(1, 1, 1), 0.4); }
      map.set(o.material.uuid, m);
    });
    this.heroMats.set(hi, map); return map;
  }

  makeSquadUnit(ri: number, heroIdx = -1) {
    const rank = RANKS[ri]; const titan = ri === 3;
    const hero = ri === 0 ? HEROES[heroIdx >= 0 ? heroIdx : Math.floor(Math.random() * HEROES.length)] : null;
    const hi = hero ? HEROES.indexOf(hero) : -1;
    const bot = hero ? hero.model === 'xbot' : rank.model === 'xbot';
    const src = bot ? this.assets.xbot : this.assets.soldier;
    const root = skClone(src.scene);
    const matMap = hero ? this.heroMaterials(hi) : this.rankMats[ri];
    root.traverse(o => { if (o.isMesh) o.material = matMap.get(o.material.uuid) ?? o.material; });
    const gearMats: any[] = [];
    if (hero) { root.updateMatrixWorld(true); decorateHero(root, hero, gearMats); }
    const mixer = new THREE.AnimationMixer(root);
    const act = mixer.clipAction(THREE.AnimationClip.findByName(src.animations, bot ? 'run' : 'Run'));
    act.play(); act.time = Math.random(); if (bot) act.timeScale = 0.8;
    const holder = new THREE.Group(); holder.add(root); if (bot) root.rotation.y = Math.PI;
    const steel = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.85, roughness: 0.35 });
    const gun = new THREE.Group();
    const L = titan ? 1.2 : 0.72 + ri * 0.12;
    gun.add(new THREE.Mesh(new THREE.BoxGeometry(titan ? 0.22 : 0.09, titan ? 0.26 : 0.13, L), steel));
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(titan ? 0.07 : 0.025, titan ? 0.07 : 0.025, 0.45, 10).rotateX(Math.PI / 2), steel); brl.position.z = -L / 2 - 0.2; gun.add(brl);
    if (ri >= 2) { const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(rank.emissive).multiplyScalar(5), toneMapped: false })); core.position.y = 0.1; gun.add(core); }
    gun.position.set(titan ? 0.45 : 0.2, titan ? 1.35 : 1.22, -0.32); gun.traverse(o => (o.castShadow = true));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.assets.flash, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    flash.material.color.setScalar(4); flash.position.set(gun.position.x, gun.position.y, -L - 0.55); flash.scale.setScalar(titan ? 0.9 : 0.6);
    // Shoulder launcher, shown when the current weapon fires from the shoulder
    const pod = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 12).rotateX(Math.PI / 2), steel); pod.add(tube);
    const tube2 = tube.clone(); tube2.position.x = 0.15; pod.add(tube2);
    pod.position.set(-0.22, 1.62, 0); pod.visible = false; pod.traverse(o => (o.castShadow = true));
    holder.add(gun, flash, pod);
    holder.scale.setScalar(rank.scale);
    return { root: holder, mixer, flash, pod, rank: ri, hero: hi, cool: Math.random() * 0.3, flashT: 0, gunMats: [steel, ...gearMats], podSide: 1 };
  }

  setSquad(count: number) {
    const prev = this.ranks;
    this.squadCount = Math.max(0, Math.min(MAX_SQUAD, Math.round(count)));
    this.ranks = rankBreakdown(this.squadCount);
    if (this.ranks[1] > prev[1] || this.ranks[2] > prev[2] || this.ranks[3] > prev[3]) {
      const up = this.ranks[3] > prev[3] ? 3 : this.ranks[2] > prev[2] ? 2 : 1;
      if (this.mode === 'playing') { this.emit({ type: 'banner', title: `${RANKS[up].name} forged`, sub: `8 ${RANKS[up - 1].name}s merged into 1 ${RANKS[up].name}` }); this.flash = 0.25; this.audio.play('pickup', { rate: 0.6, throttle: 0 }); }
    }
    const want = this.ranks.map((n, i) => Math.min(n, VISIBLE_PER_RANK[i]));
    let visibleValue = 0;
    for (let ri = 0; ri < 4; ri++) {
      const have = this.squad.filter(s => s.rank === ri);
      for (let k = have.length; k < want[ri]; k++) {
        const lead = ri === 0 && !this.squad.some(u => u.hero === this.heroIdx);
        const s = this.makeSquadUnit(ri, lead ? this.heroIdx : -1); this.squadRoot.add(s.root); this.squad.push(s);
      }
      for (let k = have.length; k > want[ri]; k--) { const s = have[k - 1]; this.disposeUnit(s); this.squad.splice(this.squad.indexOf(s), 1); }
      visibleValue += want[ri] * RANKS[ri].value;
    }
    this.valueFactor = this.squadCount / Math.max(1, visibleValue);
    // Formation: strongest ranks at the front and centre
    this.squad.sort((a, b) => b.rank - a.rank);
    let ring = 0;
    this.squad.forEach((s, i) => {
      const sc = RANKS[s.rank].scale; const a = i * 2.39996; const r = 0.7 * Math.sqrt(i) * (0.85 + ring * 0.0) * Math.max(1, sc * 0.9);
      s.root.position.set(Math.cos(a) * r, 0, i === 0 ? 0 : Math.sin(a) * r * 0.6 + 0.5 + (3 - s.rank) * 0.25);
    });
  }

  disposeUnit(s: any) { this.squadRoot.remove(s.root); s.mixer.stopAllAction(); s.flash.material.dispose(); s.gunMats.forEach(m => m.dispose()); }

  setHero(i: number) {
    this.heroIdx = i; localStorage.setItem('bb-hero', String(i));
    if (this.mode === 'menu' || this.mode === 'ended') { for (const s of [...this.squad]) this.disposeUnit(s); this.squad = []; this.setSquad(this.squadCount || 1); }
  }
  setDifficulty(d: Difficulty) { this.difficulty = d; localStorage.setItem('bb-difficulty', d); this.skill = this.loadSkill(); }
  loadSkill() { const v = Number(localStorage.getItem(`bb-skill-${this.difficulty}`)); return v > 0 ? v : this.diff.skill; }

  // ---------------------------------------------------------------- enemies
  makeEnemy(arch: Archetype, hp: number) {
    const human = arch.kind === 'human';
    const src = human ? this.assets.soldier : this.assets.xbot;
    const root = skClone(src.scene);
    const mats: THREE.Material[] = []; const geos: THREE.BufferGeometry[] = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const joints = /Joints|Visor/.test(o.material.name);
      let m: THREE.MeshStandardMaterial;
      if (human) { m = o.material.clone(); if (!joints) m.color.set(arch.skin).lerp(new THREE.Color(1, 1, 1), 0.35); else { m.emissive = new THREE.Color(arch.glow); m.emissiveIntensity = 2.5; } }
      else if (joints) m = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(arch.glow), emissiveIntensity: arch.kind === 'demon' ? 2.2 : 1.2, roughness: 0.4 });
      else m = new THREE.MeshStandardMaterial({ color: arch.skin, roughness: arch.kind === 'demon' ? 0.4 : 0.7, metalness: arch.kind === 'demon' ? 0.25 : 0.05, emissive: new THREE.Color(arch.glow), emissiveIntensity: arch.kind === 'demon' ? 0.05 : 0 });
      m.userData.baseEmissive = m.emissiveIntensity; m.userData.baseColor = m.emissive.clone(); m.userData.flash = true; o.material = m; mats.push(m);
    });
    root.scale.set(...arch.bulk);
    root.updateMatrixWorld(true);
    decorateEnemy(root, arch, mats);
    const mixer = new THREE.AnimationMixer(root);
    const clip = THREE.AnimationClip.findByName(src.animations, human ? 'Run' : arch.speed > 2.6 ? 'run' : 'walk');
    const act = mixer.clipAction(clip); act.play(); act.time = Math.random() * 2; act.timeScale = 0.9 + arch.speed * 0.1;
    const g = new THREE.Group(); g.add(root); root.rotation.y = human ? Math.PI : 0; g.scale.setScalar(arch.scale);
    let hpBar = null, name = null;
    if (arch.elite || hp >= 6) {
      const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0a0f, depthTest: false })); bg.scale.set(1.2, 0.11, 1); bg.position.y = 2.15; bg.renderOrder = 9;
      const fill = new THREE.Sprite(new THREE.SpriteMaterial({ color: new THREE.Color(arch.glow).multiplyScalar(1.4), depthTest: false, toneMapped: false })); fill.scale.set(1.14, 0.07, 1); fill.position.y = 2.15; fill.renderOrder = 10;
      fill.center.set(0, 0.5); fill.position.x = -0.57; g.add(bg, fill); hpBar = { bg, fill }; mats.push(bg.material, fill.material);
      if (arch.scale >= 1.4) { name = new LabelSprite(512, 96, 2.2, { bg: 'rgba(8,8,12,0.75)', accent: arch.glow, size: 46 }); name.set(arch.name.toUpperCase()); name.sprite.position.y = 2.45; g.add(name.sprite); }
    }
    return { group: g, mixer, mats, geos, hpBar, name, flashT: 0 };
  }

  disposeEnemy(e: any) { e.dead = true; this.scene.remove(e.model.group); e.model.mixer.stopAllAction(); e.model.mats.forEach(m => m.dispose()); e.model.geos.forEach(g => g.dispose()); e.model.name?.dispose(); }

  // ---------------------------------------------------------------- level generation (streamed in as you advance)
  resetGen() {
    this.gen = { d: 40, seg: 0, route: 'normal', routeLeft: 0, bossSpawned: false };
    let d = 40; for (let s = 0; s < SEGMENTS; s++) d += (s % 9 === 4 ? 30 : s % 3 === 1 ? 22 : 0) + 32;
    this.stageLength = d + 16;
  }

  /** Spawns whatever lies within LOOKAHEAD of the squad. Nothing further away exists yet, which keeps draw calls low. */
  generate() {
    const g = this.gen; const stage = this.stage;
    const D = this.diff; const sk = this.skill;
    const hpScale = (1 + (stage - 1) * 0.6) * D.hp * (0.7 + 0.3 * sk); const { lo, hi } = tierRange(stage);
    while (g.d < this.distance + LOOKAHEAD && g.seg < SEGMENTS) {
      const seg = g.seg; const p = seg / SEGMENTS;
      const esc = 1 + p * 1.25; // the closer to the end, the tougher everything gets
      const zAt = (d: number) => -(d - this.distance);
      if (seg % 9 === 4) { this.spawnFork(zAt(g.d)); g.d += 30; }
      else if (seg % 3 === 1) {
        const good = seg % 6 === 4 ? ['mul', 2] : ['add', 4 + seg];
        const bad = Math.random() < 0.5 + p * 0.25 ? (Math.random() < 0.5 ? ['sub', 3 + Math.floor(seg / 3)] : ['div', 2]) : ['add', 2 + Math.floor(seg / 4)];
        const left = Math.random() < 0.5;
        this.spawnGate(-2.25, zAt(g.d), ...(left ? good : bad)); this.spawnGate(2.25, zAt(g.d), ...(left ? bad : good));
        g.d += 22;
      }
      const route = g.routeLeft > 0 ? g.route : 'normal';
      const hp = Math.round((7 + seg * 4) * hpScale * esc * (route === 'gauntlet' ? 1.2 : 1));
      const tier = Math.min(WEAPONS.length - 1, Math.min(hi, lo + Math.floor(p * (hi - lo + 1)) + Math.floor(Math.random() * 3)) + (route === 'gauntlet' ? 3 : 0));
      const wLeft = Math.random() < 0.5;
      this.spawnBarrel(wLeft ? -2.35 : 2.35, zAt(g.d), hp, { kind: 'weapon', tier });
      this.spawnBarrel(wLeft ? 2.35 : -2.35, zAt(g.d + 5), Math.round(hp * 0.8), { kind: 'recruits', n: Math.round((2 + seg / 3) * (route === 'supply' ? 2.2 : 1)) });
      if (seg % 2 === 1 || route === 'gauntlet') {
        const base = Math.min(ENEMIES.length - 12, Math.floor(p * 45 + (stage - 1) * 28 + (sk - 1) * 10));
        const n = Math.round((4 + p * 11) * (route === 'gauntlet' ? 1.6 : route === 'supply' ? 0.6 : 1) * D.count * (0.8 + 0.2 * sk));
        for (let i = 0; i < n; i++) {
          const arch = ENEMIES[Math.max(0, Math.min(ENEMIES.length - 1, base + Math.floor(Math.random() * 12) + (route === 'gauntlet' ? 6 : 0)))];
          this.spawnEnemy(arch, Math.max(1, Math.round(arch.hp * hpScale * esc * 1.3)), (Math.random() - 0.5) * 6.4, zAt(g.d + 14 + Math.random() * 10), false, (1 + p * 0.4) * D.speed);
        }
      }
      if (g.routeLeft > 0) g.routeLeft--;
      g.d += 32; g.seg++;
    }
    if (g.seg >= SEGMENTS && !g.bossSpawned) {
      g.bossSpawned = true; this.stageLength = g.d + 16;
      if (-(this.stageLength - this.distance) > -LOOKAHEAD - 40) {
        const a = BOSS;
        this.boss = this.spawnEnemy(a, Math.round(a.hp * 9 * hpScale), 0, -(this.stageLength - this.distance), true);
      } else g.bossSpawned = false;
    }
  }

  spawnFork(z: number) {
    // A rock spine splits the road; each side is a different route
    const group = new THREE.Group();
    const n = 9;
    const im = new THREE.InstancedMesh(this.assets.rock.geometry, this.assets.rock.material, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { q.setFromAxisAngle(_v.set(0, 1, 0), i * 1.7); m.compose(_v.set((Math.random() - 0.5) * 0.3, 0, 3 + i * 3.2), q, new THREE.Vector3(1.3, 1.1 + Math.random() * 0.8, 1.3)); im.setMatrixAt(i, m); }
    im.castShadow = true; im.receiveShadow = true; group.add(im);
    const mk = (x: number, title: string, sub: string, color: string) => {
      const l = new LabelSprite(512, 160, 3.9, { bg: 'rgba(8,8,12,0.85)', accent: color, size: 54 }); l.set(title); l.sprite.position.set(x, 3.9, 0); group.add(l.sprite);
      const s = new LabelSprite(512, 96, 3.6, { size: 34 }); s.set(sub); s.sprite.position.set(x, 3.05, 0); group.add(s.sprite);
      return [l, s];
    };
    const labels = [...mk(-2.3, 'GAUNTLET', 'MORE FOES · BETTER GUNS', '#ef4444'), ...mk(2.3, 'SUPPLY ROAD', 'RECRUITS · FEWER FOES', '#4ade80')];
    group.position.z = z; this.scene.add(group);
    this.dividers.push({ group, labels, im, decided: false, start: 3, end: 3 + n * 3.2 });
  }

  spawnBarrel(x: number, z: number, hp: number, reward: any) {
    const group = new THREE.Group();
    const model = this.assets.barrel.clone(true);
    const mats: any[] = [];
    model.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xffffff); o.material.emissiveIntensity = 0; mats.push(o.material); } });
    group.add(model);
    const label = new LabelSprite(256, 128, 1.5, { size: 84 }); label.set(String(hp)); label.sprite.position.set(0, 1.2, 1.0);
    const w = reward.kind === 'weapon' ? WEAPONS[reward.tier] : null;
    const badge = new LabelSprite(512, 96, 2.9, { bg: 'rgba(8,8,12,0.82)', accent: w ? w.css : '#4ade80', size: 40 });
    badge.set(w ? `T${reward.tier + 1} ${w.name.toUpperCase()}` : `+${reward.n} RECRUITS`); badge.sprite.position.set(0, 2.75, 0);
    group.add(label.sprite, badge.sprite); group.position.set(x, 0, z);
    model.rotation.y = Math.random() * Math.PI;
    this.scene.add(group);
    this.barrels.push({ group, model, mats, label, badge, hp, reward, r: this.assets.barrel.userData.radius + 0.1, flashT: 0, shakeT: 0, labelT: 0, pos: group.position, h: 1, dead: false });
  }
  removeBarrel(b: any) { b.dead = true; this.scene.remove(b.group); b.mats.forEach(m => m.dispose()); b.label.dispose(); b.badge.dispose(); }

  spawnGate(x: number, z: number, op: string, val: number) {
    const color = op === 'mul' ? 0x2b9cff : op === 'add' ? 0x22e07a : 0xff2d3d;
    const group = new THREE.Group();
    const stone = this.assets.rock.material;
    const pillarG = this.assets.rock.geometry;
    for (const sx of [-1.9, 1.9]) for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(pillarG, stone); p.scale.set(0.55, 0.9, 0.55); p.position.set(sx, k * 1.0, 0); p.rotation.y = k * 2; p.castShadow = true; group.add(p); }
    const field = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color).multiplyScalar(1.6) }, uBend: BEND },
      vertexShader: '#include <common>\nvarying vec2 vUv; void main(){ vUv=uv; vec4 w = modelMatrix*vec4(position,1.0); w.xyz = bendWorld(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float uTime; uniform vec3 uColor; varying vec2 vUv; void main(){ float edge = pow(abs(vUv.x-0.5)*2.0, 3.0); float scan = 0.5+0.5*sin(vUv.y*60.0 - uTime*6.0); float base = 0.16 + edge*0.8 + scan*0.12 + (1.0-vUv.y)*0.15; gl_FragColor = vec4(uColor*base, base*0.85); }',
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.9, 1, 8), field); plane.position.y = 1.5; group.add(plane);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(4), toneMapped: false })); trim.position.y = 3.0; group.add(trim);
    const sym = op === 'add' ? `+${val}` : op === 'sub' ? `−${val}` : op === 'mul' ? `×${val}` : `÷${val}`;
    const label = new LabelSprite(256, 128, 2.2, { size: 96 }); label.set(sym); label.sprite.position.set(0, 1.6, 0.3); group.add(label.sprite);
    group.position.set(x, 0, z); this.scene.add(group);
    this.gates.push({ group, field, label, x, op, val, used: false, mats: [field, trim.material], geos: [plane.geometry, trim.geometry] });
  }
  removeGate(g: any) { this.scene.remove(g.group); g.mats.forEach(m => m.dispose()); g.geos.forEach(x => x.dispose()); g.label.dispose(); }

  spawnEnemy(arch: Archetype, hp: number, x: number, z: number, isBoss = false, speedMul = 1) {
    const model = this.makeEnemy(arch, hp);
    model.group.position.set(x, 0, z); this.scene.add(model.group);
    const e = { model, hp, max: hp, arch, isBoss, fireT: 1.5 + Math.random() * 2.5, r: 0.55 * arch.scale, speed: arch.speed * speedMul, pos: model.group.position, h: 1.1 * arch.scale, dead: false,
      dodgeV: 0, dodgeCd: Math.random() * 0.3, flank: (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 1.6), goalX: x, goalZ: z, strafeT: 0, minion: false };
    this.enemies.push(e); return e;
  }

  clearStage() {
    for (const b of this.barrels) this.removeBarrel(b); this.barrels = [];
    for (const g of this.gates) this.removeGate(g); this.gates = [];
    for (const e of this.enemies) this.disposeEnemy(e); this.enemies = []; this.boss = null;
    for (const d of this.dividers) { this.scene.remove(d.group); d.labels.forEach(l => l.dispose()); d.im.dispose(); } this.dividers = [];
    for (const f of this.fireballs) this.scene.remove(f.mesh); this.fireballs = [];
    for (const h of this.hostile) this.scene.remove(h.mesh); this.hostile = [];
    this.shots.clear(); this.fx.clear();
  }

  // ---------------------------------------------------------------- flow
  async start(reset: boolean) {
    await this.audio.resume();
    this.kind = 'run';
    if (reset) { this.stage = 1; this.score = 0; this.tier = 0; this.maxTier = 0; this.setSquad(1); }
    else this.setSquad(Math.max(5, Math.ceil(this.squadCount * 0.5)));
    this.heroX = this.targetX = 0; this.distance = 0; this.shake = 0;
    this.squadRoot.position.set(0, 0, 0); this.squadRoot.rotation.set(0, 0, 0);
    this.clearStage();
    await this.applyBiome(this.stage - 1);
    const { lo, hi } = tierRange(this.stage); this.shots.warm(lo, Math.min(hi, lo + 12));
    this.resetGen(); this.generate();
    this.stat = { t: 0, kills: 0, killZ: 0, lost: 0 }; this.tactic = this.tacticLevel();
    this.mode = 'playing'; this.audio.setMusic('battle'); this.pushHud();
    const b = BIOMES[(this.stage - 1) % BIOMES.length];
    this.emit({ type: 'banner', title: `Stage ${this.stage} · ${b.name}`, sub: `${b.tagline} · ${this.diff.label}` });
  }
  nextStage() { this.stage++; return this.start(false); }

  /** Stop rendering while the deathmatch arena has the screen. */
  suspend() { cancelAnimationFrame(this.raf); this.raf = 0; this.suspended = true; }
  resume() { if (!this.suspended) return; this.suspended = false; this.timer.update(); this.loop(); }
  suspended = false;
  setPaused(p: boolean) {
    if (p && this.mode === 'playing') this.mode = 'paused';
    else if (!p && this.mode === 'paused') { this.mode = 'playing'; this.timer.update(); }
    else return;
    this.audio.suspend(p); this.emit({ type: 'pause', paused: p });
  }

  finish(victory: boolean) {
    this.mode = 'ended';
    if (victory) { this.audio.play('bigBoom', { volume: 1, throttle: 0 }); this.audio.play('pickup', { rate: 0.7, throttle: 0 }); this.flash = 0.3; }
    else this.audio.play('playerDeath', { volume: 1, throttle: 0 });
    this.audio.setMusic('menu');
    if (this.kind === 'duel') {
      const best = Number(localStorage.getItem('bb-best-duel') ?? 0);
      if (this.duel.round > best) localStorage.setItem('bb-best-duel', String(this.duel.round));
      this.emit({ type: 'end', victory: false, score: Math.floor(this.score), squad: this.duel.round - 1, weapon: WEAPONS[this.duel.tier].name, best: Math.max(best, this.duel.round), stage: this.duel.round, mode: 'duel' });
      return;
    }
    if (this.score > this.best) { this.best = Math.floor(this.score); localStorage.setItem('bb-best', String(this.best)); }
    this.emit({ type: 'end', victory, score: Math.floor(this.score), squad: this.squadCount, weapon: `T${this.maxTier + 1} ${WEAPONS[this.maxTier].name}`, best: this.best, stage: this.stage, mode: 'run' });
  }

  pushHud() {
    const duel = this.kind === 'duel';
    const w = WEAPONS[duel ? this.duel.tier : this.tier];
    this.emit({ type: 'hud', hud: {
      score: Math.floor(this.score), squad: this.squadCount, ranks: this.ranks,
      weapon: w.name, tier: (duel ? this.duel.tier : this.tier) + 1, weaponCss: w.css, biome: BIOMES[(this.stage - 1) % BIOMES.length].name, stage: this.stage,
      progress: Math.min(1, this.distance / this.stageLength), bossHp: this.boss && this.boss.model.group.position.z > -70 ? Math.max(0, this.boss.hp / this.boss.max) : null,
      best: this.best, route: this.gen.routeLeft > 0 ? this.gen.route : 'normal', threat: Math.round(this.skill * 10) / 10,
      duel: duel ? { hp: Math.max(0, this.duel.hp), maxHp: this.duel.maxHp, round: this.duel.round, dash: this.duel.dashCd <= 0 ? 1 : 1 - this.duel.dashCd / this.dashCooldown(),
        foes: this.enemies.map(e => ({ name: e.arch.name, hp: Math.max(0, e.hp / e.max), glow: e.arch.glow })) } : null,
    } });
  }

  loseSquad(n: number) {
    this.stat.lost += n;
    this.setSquad(this.squadCount - n); this.shake = Math.max(this.shake, 0.35);
    this.audio.play('death', { volume: 0.7 });
    if (this.squadCount <= 0) { this.finish(false); return true; }
    return false;
  }

  hitBarrel(b: any, dmg: number, at: THREE.Vector3, color: THREE.Color) {
    b.hp -= dmg; b.flashT = 0.06; b.shakeT = 0.1;
    this.fx.sparks.emit(at.x, at.y, at.z + 0.3, 2, 6, 0.3, color, 3);
    this.fx.splinters.emit(at.x, at.y, at.z + 0.3, 1, 5, 0.6, undefined, 3);
    if (b.hp > 0) return false;
    _v.copy(b.group.position).setY(1);
    this.fx.splinters.emit(_v.x, 1, _v.z, 30, 12, 1.4, undefined, 8);
    this.fx.explosion(_v, 1.6);
    this.audio.play('explode', { volume: 0.8, throttle: 0.05 });
    this.shake = Math.max(this.shake, 0.18); this.score += 180;
    if (b.reward.kind === 'weapon' && b.reward.tier > this.tier) {
      this.tier = b.reward.tier; this.maxTier = Math.max(this.maxTier, this.tier); this.audio.play('pickup', { volume: 0.9, throttle: 0 });
      const w = WEAPONS[this.tier];
      this.emit({ type: 'banner', title: w.name, sub: `Weapon ${this.tier + 1} of ${WEAPONS.length}${w.mount === 'shoulder' ? ' · shoulder mounted' : ''}` });
    } else if (b.reward.kind === 'recruits') { this.setSquad(this.squadCount + b.reward.n); this.audio.play('pickup', { rate: 1.3, throttle: 0 }); }
    return true;
  }

  hitEnemy(e: any, dmg: number, at: THREE.Vector3, color: THREE.Color) {
    e.hp -= dmg; e.model.flashT = 0.07;
    this.fx.sparks.emit(at.x, at.y, at.z + 0.2, 3, 7, 0.35, e.arch.kind === 'human' ? new THREE.Color(0.7, 0.05, 0.05) : new THREE.Color(e.arch.glow), 3);
    if (e.isBoss) this.audio.play('bossHit', { volume: 0.35, throttle: 0.12 });
    if (e.model.hpBar) e.model.hpBar.fill.scale.x = 1.14 * Math.max(0.02, e.hp / e.max);
    if (e.hp > 0) return false;
    _v.copy(e.model.group.position).setY(1.2 * e.arch.scale);
    this.fx.sparks.emit(_v.x, _v.y, _v.z, e.isBoss ? 160 : 18, e.isBoss ? 18 : 9, 0.9, new THREE.Color(e.arch.glow), 6);
    this.fx.explosion(_v, e.isBoss ? 5 : 0.9 + e.arch.scale * 0.5);
    this.audio.play(e.arch.kind === 'human' ? 'death' : 'growl', { volume: 0.6, throttle: 0.06 });
    this.score += e.isBoss ? 5000 * this.stage : Math.round(60 * e.arch.scale * e.arch.scale * this.diff.hp);
    this.stat.kills++; this.stat.killZ += e.pos.z;
    return true;
  }

  /** Kills an enemy and tidies it away. Returns true if that ended the game. */
  killEnemy(e: any) {
    const j = this.enemies.indexOf(e); if (j < 0) return false;
    this.disposeEnemy(e); this.enemies.splice(j, 1);
    if (e.isBoss) { this.boss = null; this.shake = 1; this.pushHud(); this.finish(true); return true; }
    if (this.kind === 'duel' && this.enemies.length === 0) { this.roundWon(); return true; }
    return false;
  }

  /** Explosive rounds: hurt everything inside the blast radius. */
  splash(x: number, z: number, radius: number, dmg: number, col: THREE.Color) {
    _v.set(x, 0.6, z); this.fx.explosion(_v.clone(), Math.min(2.4, radius * 0.6));
    this.audio.play('explode', { volume: 0.5, throttle: 0.08 });
    for (const e of [...this.enemies]) {
      const d = Math.hypot(e.pos.x - x, e.pos.z - z);
      if (d < radius + e.r) { _v.set(e.pos.x, e.h, e.pos.z); if (this.hitEnemy(e, dmg * (1 - (d / (radius + e.r)) * 0.5), _v, col) && this.killEnemy(e)) return true; }
    }
    for (const b of [...this.barrels]) {
      if (Math.hypot(b.pos.x - x, b.pos.z - z) < radius + b.r) { _v.set(b.pos.x, 1, b.pos.z); if (this.hitBarrel(b, dmg * 0.6, _v, col)) { this.removeBarrel(b); this.barrels.splice(this.barrels.indexOf(b), 1); } }
    }
    return false;
  }

  // ---------------------------------------------------------------- adaptive difficulty
  tacticLevel() { return TACTICS.filter(([t]) => this.skill >= t).length; }

  /** Every few seconds, read how the fight is going and tune enemy tactics to match the player. */
  learn(dt: number) {
    const st = this.stat; st.t += dt; if (st.t < 5) return;
    const avgZ = st.kills ? st.killZ / st.kills : 0;
    const crushing = st.lost === 0 && st.kills >= 4 && avgZ < -14;
    const hurting = st.lost >= Math.max(3, this.squadCount * 0.2);
    const D = this.diff;
    if (crushing) this.skill += 0.14 * D.skill;
    else if (hurting) this.skill -= 0.12;
    else if (st.lost === 0 && st.kills > 0) this.skill += 0.05;
    this.skill = THREE.MathUtils.clamp(this.skill, 0.6, 3.2);
    localStorage.setItem(`bb-skill-${this.difficulty}`, this.skill.toFixed(2));
    const lvl = this.tacticLevel();
    if (lvl > this.tactic) this.emit({ type: 'banner', title: 'The enemy adapts', sub: TACTICS[lvl - 1][1] });
    this.tactic = lvl;
    this.stat = { t: 0, kills: 0, killZ: 0, lost: 0 };
  }

  // ---------------------------------------------------------------- enemy fire
  fireHostile(from: THREE.Vector3, to: THREE.Vector3, speed: number, dmg: number, color: string, arc = false) {
    let mat = this.hostileMats.get(color);
    if (!mat) { mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), toneMapped: false }); this.hostileMats.set(color, mat); }
    const mesh = new THREE.Mesh(this.hostileGeo, mat); mesh.position.copy(from); this.scene.add(mesh);
    const d = to.clone().sub(from); const flat = Math.hypot(d.x, d.z); const T = Math.max(0.3, flat / speed);
    const vel = arc ? new THREE.Vector3(d.x / T, (GRAVITY * 0.5 * T) / 2 + (to.y - from.y) / T, d.z / T) : d.normalize().multiplyScalar(speed);
    this.hostile.push({ mesh, vel, arc, dmg, t: 0 });
  }

  /** Moves enemy bolts; returns true if one ended the game. */
  updateHostile(dt: number, scroll: number) {
    const duel = this.kind === 'duel';
    for (let i = this.hostile.length - 1; i >= 0; i--) {
      const h = this.hostile[i]; const p = h.mesh.position; h.t += dt;
      if (h.arc) h.vel.y -= GRAVITY * 0.5 * dt;
      p.addScaledVector(h.vel, dt); p.z += scroll * dt;
      let hit = false;
      if (duel) hit = Math.hypot(p.x - this.heroX, p.z - this.duel.heroZ) < 0.6 && p.y < 2.2;
      else hit = p.z > -0.8 && p.z < 1.0 && Math.abs(p.x - this.heroX) < 1.3 && p.y < 2.6;
      const gone = hit || p.y < 0 || p.z > 16 || h.t > 6;
      if (!gone) continue;
      this.scene.remove(h.mesh); this.hostile.splice(i, 1);
      if (!hit) { if (p.y < 0.1 && p.z > -40) this.fx.puff(p.clone().setY(0.3), 0.5, true, 0.3); continue; }
      this.fx.sparks.emit(p.x, p.y, p.z, 10, 6, 0.4, new THREE.Color(1, 0.3, 0.1), 4);
      if (duel) {
        if (this.duel.dashT > 0) continue; // dashing through fire is the point of the dash
        this.duel.hp -= h.dmg; this.duel.hurt = 0.25; this.shake = Math.max(this.shake, 0.25); this.flash = 0.06;
        this.audio.play('sword', { volume: 0.6, throttle: 0.05 });
        if (this.duel.hp <= 0) { this.finish(false); return true; }
      } else if (this.loseSquad(Math.max(1, Math.round(h.dmg)))) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- frame
  loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.timer.update();
    const raw = this.timer.getDelta(); const dt = Math.min(raw, 0.05);
    if (this.mode === 'paused') return;
    this.adaptResolution(raw);
    this.time += dt; this.frame++;
    const playing = this.mode === 'playing';
    const duel = this.kind === 'duel';
    const progress = Math.min(1, this.distance / this.stageLength);
    const bossNear = this.boss && this.boss.model.group.position.z > -18;
    const speed = duel ? 0 : playing ? (bossNear ? 0 : 6.5 + progress * 4.5) : this.mode === 'menu' ? 3 : 0;

    this.updateBend(dt, speed, bossNear || duel);
    this.world.update(dt, speed, this.time);
    const moving = duel ? Math.hypot(this.duel.vx, this.duel.vz) > 0.5 : speed > 0;
    for (const s of this.squad) {
      s.mixer.update(dt * (playing && moving ? 1.15 : this.mode === 'menu' ? 0.8 : 0.3));
      if (s.flashT > 0) { s.flashT -= dt; s.flash.material.opacity = Math.max(0, s.flashT / 0.06) * 0.8; s.flash.material.rotation = Math.random() * 6; }
    }
    for (const g of this.gates) g.field.uniforms.uTime.value = this.time;

    if (playing) { if (duel) this.duelTick(dt); else this.tick(dt, speed); }
    else for (const e of this.enemies) e.model.mixer.update(dt * 0.5);

    this.shots.render(dt);
    this.fx.update(dt, speed);
    this.updateCamera(dt);
    this.flash = Math.max(0, this.flash - dt * 2);
    this.grade.uniforms.uTime.value = this.time; this.grade.uniforms.uFlash.value = Math.min(0.12, this.flash);
    this.composer.render();
  };

  /** Trims internal resolution under sustained load. Changes are rare and spaced out, since each one rebuilds the render targets. */
  adaptResolution(raw: number) {
    this.frameAvg = this.frameAvg * 0.97 + raw * 1000 * 0.03;
    if (this.frame % 90 !== 0 || this.time - this.lastRes < 5) return;
    let next = this.prScale;
    if (this.frameAvg > 26) next = Math.max(0.65, this.prScale - 0.1);
    else if (this.frameAvg < 12 && this.prScale < 1) next = Math.min(1, this.prScale + 0.1);
    if (next !== this.prScale) { this.lastRes = this.time; this.prScale = next; this.renderer.setPixelRatio(this.basePR * next); this.composer.setPixelRatio?.(this.basePR * next); this.composer.setSize(innerWidth, innerHeight); }
  }

  updateBend(dt: number, speed: number, flat: boolean) {
    this.bendTimer -= speed * dt;
    if (this.bendTimer <= 0) {
      this.bendTimer = 90 + Math.random() * 80;
      const amt = this.mode === 'menu' ? 0.0012 : 0.0022;
      this.bendTarget.set((Math.random() - 0.5) * 2 * amt, (Math.random() - 0.35) * 0.0009, 0);
    }
    if (flat) this.bendTarget.set(0, 0.0003, 0);
    BEND.value.lerp(this.bendTarget, Math.min(1, dt * 0.35));
  }

  /** Nearest enemies ahead, for aiming arcing rounds and homing missiles. */
  refreshAim(originZ: number) {
    this.aimList = this.enemies.filter(e => e.pos.z < originZ - 2 && e.pos.z > originZ - 60).sort((a, b) => b.pos.z - a.pos.z).slice(0, 5);
  }

  /** Fires one volley of the given weapon from a shooter. */
  volley(tier: number, x: number, y: number, z: number, dmg: number, s: any) {
    const w = WEAPONS[tier];
    const shoulder = w.mount === 'shoulder';
    if (shoulder) { s.podSide = -s.podSide; x += -0.22 * s.root.scale.x + s.podSide * 0.08; y = 1.65 * s.root.scale.x; }
    for (let k = 0; k < w.shots; k++) {
      const off = w.shots === 1 ? (Math.random() - 0.5) * w.spread * 0.4 : (k / (w.shots - 1) - 0.5) * w.spread;
      const tg = this.aimList.length ? this.aimList[Math.floor(Math.random() * Math.min(3, this.aimList.length))] : null;
      let vx = off * 14, range = 20;
      if (this.kind === 'duel' && tg) { const dz = Math.max(2, z - tg.pos.z); vx = ((tg.pos.x - x) / dz) * w.speed + off * 10; range = dz; }
      else if (tg) range = Math.max(6, z - tg.pos.z);
      this.shots.fire(tier, x, y, z, vx, dmg, range, tg);
    }
    if (shoulder && Math.random() < 0.15) this.fx.puff(new THREE.Vector3(x, y, z + 0.6), 0.5, false, 0.4);
  }

  /** Moves player rounds and resolves hits. Returns true if the game ended. */
  updateShots(dt: number) {
    const list = this.shots.shots; let trails = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]; const w = WEAPONS[b.tier];
      const z0 = b.z; const landed = this.shots.step(b, dt); const z1 = b.z;
      const col = new THREE.Color(w.color);
      if (w.path === 'rocket' || w.path === 'homing') { b.trail -= dt; if (b.trail <= 0 && trails++ < 8) { b.trail = 0.05; this.fx.puff(new THREE.Vector3(b.x, b.y, b.z + 0.4), 0.3, false, 0.35); } }
      if (landed) { this.shots.kill(i); if (w.splash > 0 && this.splash(b.x, b.z, w.splash, b.damage, col)) return true; continue; }
      let hit = false; const lofted = w.path === 'arc' || w.path === 'lob';
      for (let j = this.barrels.length - 1; j >= 0 && !hit; j--) {
        const br = this.barrels[j]; const bz = br.pos.z;
        if (bz > z1 - br.r && bz < z0 + br.r && Math.abs(b.x - br.pos.x) < br.r + 0.1 && (!lofted || b.y < 2.2)) {
          hit = true; _v.set(b.x, Math.min(b.y, 1.5), bz + br.r);
          if (w.splash > 0) { if (this.splash(b.x, bz, w.splash, b.damage, col)) return true; }
          else if (this.hitBarrel(br, b.damage, _v, col)) { this.removeBarrel(br); this.barrels.splice(j, 1); }
        }
      }
      for (let j = this.enemies.length - 1; j >= 0 && !hit; j--) {
        const e = this.enemies[j]; const ez = e.pos.z;
        if (ez > z1 - e.r && ez < z0 + e.r && Math.abs(b.x - e.pos.x) < e.r + 0.1 && (!lofted || b.y < e.h * 1.8)) {
          if (b.hitIds?.has(e)) continue;
          _v.set(b.x, e.h, ez + e.r);
          if (w.splash > 0) { hit = true; if (this.splash(b.x, ez, w.splash, b.damage, col)) return true; continue; }
          if (b.hitIds) { b.hitIds.add(e); if (b.hitIds.size >= 4) hit = true; } else hit = true;
          if (this.hitEnemy(e, b.damage, _v, col) && this.killEnemy(e)) return true;
        }
      }
      if (hit || b.z < -LOOKAHEAD || b.z > 20 || Math.abs(b.x) > 30) this.shots.kill(i);
    }
    return false;
  }

  tick(dt: number, speed: number) {
    if (this.keys.left) this.targetX -= 10 * dt;
    if (this.keys.right) this.targetX += 10 * dt;
    this.targetX = THREE.MathUtils.clamp(this.targetX, -MAX_X, MAX_X);
    for (const d of this.dividers) { const z = d.group.position.z; if (z + d.end > -1 && z + d.start < 1 && Math.abs(this.targetX) < 1.1) this.targetX = this.heroX >= 0 ? 1.1 : -1.1; }
    this.heroX = THREE.MathUtils.lerp(this.heroX, this.targetX, Math.min(1, dt * 12));
    this.squadRoot.position.x = this.heroX;
    this.squadRoot.rotation.z = (this.heroX - this.targetX) * 0.04;
    this.distance += speed * dt;
    this.generate();
    this.learn(dt);

    const w = WEAPONS[this.tier];
    if (this.frame % 4 === 0) this.refreshAim(0);
    let shot = false;
    for (let i = 0; i < this.squad.length; i++) {
      const s = this.squad[i]; s.cool -= dt; s.pod.visible = w.mount === 'shoulder';
      if (s.cool > 0) continue;
      s.cool = w.fireRate * (0.9 + Math.random() * 0.2); s.flashT = 0.06; s.flash.material.color.set(w.color).multiplyScalar(2);
      const sc = s.root.scale.x; const titan = s.rank === 3;
      const x = this.heroX + s.root.position.x + (titan ? 0.45 : 0.2) * sc, z = s.root.position.z - 1.0 * sc;
      this.volley(this.tier, x, (titan ? 1.35 : 1.22) * sc, z, w.damage * RANKS[s.rank].value * this.valueFactor, s);
      if (w.shell && i < 5) this.fx.shells.emit(x + 0.1, 1.2, z + 0.5, 1, 3, 0.7, undefined, 4);
      shot = true;
    }
    if (shot) this.audio.shot(w.sound, this.tier);
    if (this.updateShots(dt)) return;

    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i]; b.group.position.z += speed * dt;
      if (b.flashT > 0) { b.flashT -= dt; const k = b.flashT > 0 ? 0.2 : 0; for (const m of b.mats) m.emissiveIntensity = k; }
      if (b.shakeT > 0) { b.shakeT -= dt; b.model.position.x = Math.sin(b.shakeT * 90) * 0.04; }
      b.labelT -= dt; if (b.labelT <= 0) { b.label.set(String(Math.max(1, Math.ceil(b.hp)))); b.labelT = 0.08; }
      const z = b.group.position.z;
      if (z > -0.6 && z < 1.2 && Math.abs(b.group.position.x - this.heroX) < b.r + 0.55) {
        this.fx.splinters.emit(b.group.position.x, 1, z, 20, 10, 1, undefined, 7); this.fx.explosion(b.group.position.clone().setY(1), 1.4);
        this.removeBarrel(b); this.barrels.splice(i, 1);
        if (this.loseSquad(3)) return; continue;
      }
      if (z > 14) { this.removeBarrel(b); this.barrels.splice(i, 1); }
    }

    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i]; g.group.position.z += speed * dt;
      if (!g.used && g.group.position.z > -0.5 && g.group.position.z < 0.9 && Math.abs(g.x - this.heroX) < 1.95) {
        g.used = true; g.group.visible = false;
        const c = this.squadCount;
        const next = g.op === 'add' ? c + g.val : g.op === 'sub' ? c - g.val : g.op === 'mul' ? c * g.val : Math.floor(c / g.val);
        const good = next >= c;
        this.audio.play(good ? 'pickup' : 'death', { volume: 0.9, throttle: 0, rate: good ? 1.1 : 0.8 });
        if (good) this.score += 250; else this.stat.lost += c - next;
        this.fx.sparks.emit(this.heroX, 1.4, 0, 40, 10, 0.8, new THREE.Color(good ? 0x38bdf8 : 0xff2d3d), 6);
        if (next <= 0) { this.setSquad(0); this.finish(false); return; }
        this.setSquad(next);
      }
      if (g.group.position.z > 14) { this.removeGate(g); this.gates.splice(i, 1); }
    }

    for (let i = this.dividers.length - 1; i >= 0; i--) {
      const d = this.dividers[i]; d.group.position.z += speed * dt;
      if (!d.decided && d.group.position.z > 0) {
        d.decided = true; const route: Route = this.heroX < 0 ? 'gauntlet' : 'supply';
        this.gen.route = route; this.gen.routeLeft = 5;
        this.emit({ type: 'banner', title: route === 'gauntlet' ? 'The Gauntlet' : 'Supply Road', sub: route === 'gauntlet' ? 'Heavier resistance, stronger weapons ahead' : 'Reinforcements ahead, fewer enemies' });
        this.audio.play('pickup', { rate: 0.8, throttle: 0 });
      }
      if (d.group.position.z > 50) { this.scene.remove(d.group); d.labels.forEach(l => l.dispose()); d.im.dispose(); this.dividers.splice(i, 1); }
    }

    const D = this.diff, sk = this.skill;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]; const gp = e.pos;
      if (gp.z > -60 || (this.frame + i) % 2 === 0) e.model.mixer.update(gp.z > -60 ? dt : dt * 2);
      this.updateFlash(e, dt);
      if (e.isBoss) {
        gp.z = Math.min(-16, gp.z + (speed + 1.2) * dt);
        gp.x = THREE.MathUtils.lerp(gp.x, this.heroX * 0.6, dt * 0.6);
        if (gp.z >= -16.5) { e.fireT -= dt; if (e.fireT <= 0) { e.fireT = (e.hp < e.max * 0.5 ? 0.85 : 1.5) / Math.sqrt(D.fire * sk); this.bossFire(e); } }
        continue;
      }
      gp.z += (speed + e.speed) * dt;
      if (sk >= 2.4 && gp.z > -9) gp.z += e.speed * 0.9 * dt; // charge the line
      // Flank: approach off to one side, then close in from the angle
      const flank = sk >= 1.6 ? e.flank * THREE.MathUtils.clamp(-(gp.z + 4) / 18, 0, 1) : 0;
      const track = (1.4 + sk * 0.7) * D.track;
      if (gp.z > -34) gp.x += THREE.MathUtils.clamp(this.heroX + flank - gp.x, -track * dt, track * dt);
      this.tryDodge(e, dt, D.dodge * Math.min(1.6, sk), 10);
      gp.x = THREE.MathUtils.clamp(gp.x + e.dodgeV * dt, -MAX_X - 0.4, MAX_X + 0.4); e.dodgeV *= Math.exp(-6 * dt);
      if (e.arch.ranged && gp.z > -45 && gp.z < -6) {
        e.fireT -= dt * D.fire * (0.7 + sk * 0.3) * (sk >= 2 ? 1.3 : 1);
        if (e.fireT <= 0) {
          e.fireT = 2.4 + Math.random() * 1.6;
          const from = gp.clone().setY(e.h * 1.1);
          const to = new THREE.Vector3(this.heroX + (Math.random() - 0.5) * (2.2 - Math.min(1.6, sk * 0.5)), 1, 0);
          this.fireHostile(from, to, 15 + sk * 3, 1 + e.arch.hp * 0.12 * D.hp, e.arch.glow, e.arch.kind === 'monster');
        }
      }
      if (gp.z > -0.7 && gp.z < 1.1 && Math.abs(gp.x - this.heroX) < e.r + 0.6) {
        this.fx.explosion(gp.clone().setY(1), 0.9);
        this.disposeEnemy(e); this.enemies.splice(i, 1);
        this.audio.play('sword', { volume: 0.8 });
        if (this.loseSquad(Math.max(1, Math.round(e.arch.scale * 1.5 * D.hp)))) return;
        continue;
      }
      if (gp.z > 14) { this.disposeEnemy(e); this.enemies.splice(i, 1); }
    }
    if (this.updateHostile(dt, speed)) return;

    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i]; const p = f.mesh.position;
      f.t += dt; p.addScaledVector(f.vel, dt); p.y = 1 + Math.sin(Math.min(1, f.t / f.dur) * Math.PI) * 4;
      f.mesh.rotation.x += dt * 8;
      if (this.frame % 2 === 0) this.fx.puff(p, 0.9, true, 0.3);
      if (f.t >= f.dur) {
        this.fx.explosion(p.clone(), 2.2); this.audio.play('explosion', { volume: 0.9, throttle: 0 }); this.shake = 0.5; this.flash = 0.08;
        const hitSquad = Math.abs(p.x - this.heroX) < 1.9;
        this.scene.remove(f.mesh); this.fireballs.splice(i, 1);
        if (hitSquad && this.loseSquad(Math.max(2, Math.ceil(this.squadCount * 0.1)))) return;
      }
    }

    this.score += speed * dt * 2;
    this.hudTimer -= dt; if (this.hudTimer <= 0) { this.hudTimer = 0.1; this.pushHud(); }
  }

  updateFlash(e: any, dt: number) {
    if (e.model.flashT <= 0) return;
    e.model.flashT -= dt; const on = e.model.flashT > 0;
    for (const m of e.model.mats) if (m.userData?.flash) { if (on) { m.emissive.setRGB(1, 0.85, 0.75); m.emissiveIntensity = 0.25; } else { m.emissive.copy(m.userData.baseColor); m.emissiveIntensity = m.userData.baseEmissive ?? 0; } }
  }

  /** Sidestep a round that is about to hit, if the enemy is agile enough and sees it coming. */
  tryDodge(e: any, dt: number, skill: number, power: number) {
    e.dodgeCd -= dt; if (e.dodgeCd > 0) return false;
    e.dodgeCd = 0.2;
    const gp = e.pos; let threat = null;
    for (const s of this.shots.shots) { const dz = s.z - gp.z; if (dz > 0.5 && dz < 9 && Math.abs(s.x - gp.x) < e.r + 0.35) { threat = s; break; } }
    if (!threat || Math.random() > e.arch.agility * skill * 0.75) return false;
    const dir = Math.abs(gp.x) > (this.kind === 'duel' ? ARENA_X : MAX_X) - 0.8 ? -Math.sign(gp.x) : Math.sign(gp.x - threat.x) || (Math.random() < 0.5 ? -1 : 1);
    e.dodgeV = dir * power * (0.6 + e.arch.agility * 0.6); e.dodgeCd = Math.max(0.35, 1.3 - e.arch.agility * 0.6) / Math.max(0.6, skill);
    return true;
  }

  bossFire(e: any) {
    if (!this.fireMat) { this.fireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4a10).multiplyScalar(4), toneMapped: false }); this.fireGeo = new THREE.IcosahedronGeometry(0.7, 2); }
    const mesh = new THREE.Mesh(this.fireGeo, this.fireMat);
    const from = e.model.group.position.clone().setY(3);
    const target = new THREE.Vector3(this.heroX + (Math.random() - 0.5) * 2.5, 1, 0.3);
    const dur = 1.3; mesh.position.copy(from); this.scene.add(mesh);
    this.fireballs.push({ mesh, vel: target.sub(from).divideScalar(dur), t: 0, dur });
    this.audio.play('roar', { volume: 0.7, throttle: 0.5, rate: 0.7 });
  }

  // ---------------------------------------------------------------- duel arena
  dashCooldown() { return 0.95 / (0.85 + this.duel.move * 0.15); }

  async startDuel() {
    await this.audio.resume();
    this.kind = 'duel'; this.score = 0;
    this.duel = { round: 1, hp: 100, maxHp: 100, dmg: 1, rate: 1, move: 1, tier: 4, dashCd: 0, dashT: 0, dx: 0, dz: 0, heroZ: 0, vx: 0, vz: 0, hurt: 0, best: 0 };
    for (const s of [...this.squad]) this.disposeUnit(s); this.squad = []; this.setSquad(1);
    this.heroX = this.targetX = 0; this.distance = 0; this.shake = 0;
    this.clearStage();
    await this.applyBiome(Math.floor(Math.random() * BIOMES.length));
    this.shots.warm(this.duel.tier, this.duel.tier);
    this.spawnRound();
    this.mode = 'playing'; this.audio.setMusic('battle'); this.pushHud();
  }

  spawnRound() {
    const r = this.duel.round, D = this.diff, sk = this.skill;
    const idx = Math.min(ENEMIES.length - 1, Math.floor(r * 9 + Math.random() * 8 + (sk - 1) * 6));
    const champ = ENEMIES[idx];
    const team = r < 2 ? 0 : Math.min(3, Math.floor((r - 1) / 2) + (D.id === 'nightmare' ? 1 : 0) - (Math.random() < 0.35 ? 1 : 0));
    const hpBase = (36 + champ.hp * 12) * Math.pow(1.24, r - 1) * D.hp;
    const mk = (a: Archetype, hp: number, x: number, z: number, minion: boolean) => {
      const e = this.spawnEnemy(a, Math.round(hp), x, z, false, 1);
      e.minion = minion; e.speed = 6.4 * D.speed * (0.85 + a.agility * 0.35) * (minion ? 0.9 : 1); e.fireT = 1 + Math.random();
      e.model.group.rotation.y = 0; return e;
    };
    mk(champ, hpBase, 0, -16, false);
    for (let i = 0; i < team; i++) { const a = ENEMIES[Math.max(0, idx - 20 - Math.floor(Math.random() * 25))]; mk(a, hpBase * 0.32, (i % 2 ? 1 : -1) * (2 + i), -13 - Math.random() * 6, true); }
    this.emit({ type: 'banner', title: `Round ${r} · ${champ.name}`, sub: team ? `With ${team} ${team === 1 ? 'ally' : 'allies'} · ${D.label}` : `One on one · ${D.label}` });
  }

  roundWon() {
    this.score += 1000 * this.duel.round;
    this.audio.play('pickup', { volume: 0.9, throttle: 0 });
    for (const h of this.hostile) this.scene.remove(h.mesh); this.hostile = []; this.shots.clear();
    this.skill = THREE.MathUtils.clamp(this.skill + (this.duel.hp > this.duel.maxHp * 0.7 ? 0.15 : this.duel.hp < this.duel.maxHp * 0.3 ? -0.1 : 0.04) * this.diff.skill, 0.6, 3.2);
    localStorage.setItem(`bb-skill-${this.difficulty}`, this.skill.toFixed(2));
    const nextTier = Math.min(WEAPONS.length - 1, this.duel.tier + 5 + Math.floor(Math.random() * 4));
    const pool: Upgrade[] = [
      { id: 'weapon', title: WEAPONS[nextTier].name, sub: `New weapon · tier ${nextTier + 1} of ${WEAPONS.length}` },
      { id: 'dmg', title: 'Hollow Points', sub: '+25% damage' },
      { id: 'rate', title: 'Hair Trigger', sub: '+18% fire rate' },
      { id: 'hp', title: 'Plate Carrier', sub: '+30 max health, fully healed' },
      { id: 'move', title: 'Sprint Boots', sub: '+12% speed, faster dash recharge' },
      { id: 'heal', title: 'Field Medic', sub: 'Restore 60% health' },
    ];
    const choices = [pool[0], ...pool.slice(1).sort(() => Math.random() - 0.5).slice(0, 2)];
    this.pendingTier = nextTier;
    this.mode = 'upgrade'; this.pushHud();
    this.emit({ type: 'upgrade', round: this.duel.round, choices });
  }

  applyUpgrade(id: string) {
    const d = this.duel;
    if (id === 'weapon') { d.tier = this.pendingTier; this.shots.warm(d.tier, d.tier); }
    if (id === 'dmg') d.dmg *= 1.25;
    if (id === 'rate') d.rate *= 1.18;
    if (id === 'hp') { d.maxHp += 30; d.hp = d.maxHp; }
    if (id === 'move') d.move *= 1.12;
    if (id === 'heal') d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.6);
    d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.2);
    d.round++; this.spawnRound(); this.mode = 'playing'; this.pushHud();
  }

  dash() {
    const d = this.duel; if (this.kind !== 'duel' || this.mode !== 'playing' || d.dashCd > 0) return;
    let dx = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0), dz = (this.keys.down ? 1 : 0) - (this.keys.up ? 1 : 0);
    if (!dx && !dz) { dx = Math.sign(d.vx) || 1; dz = Math.abs(d.vz) > 1 ? Math.sign(d.vz) : 0; }
    const l = Math.hypot(dx, dz); d.dx = dx / l; d.dz = dz / l; d.dashT = 0.22; d.dashCd = this.dashCooldown();
    this.audio.play('sword', { volume: 0.4, rate: 1.6, throttle: 0 });
  }

  duelTick(dt: number) {
    const d = this.duel, D = this.diff, sk = this.skill;
    const sp = 7 * d.move;
    // Player movement: keys, or drag the pointer to steer
    let ix = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0), iz = (this.keys.down ? 1 : 0) - (this.keys.up ? 1 : 0);
    if (this.drag) { const dx = this.targetX - this.heroX, dz = (this.drag.z ?? d.heroZ) - d.heroZ; if (Math.abs(dx) > 0.15) ix = THREE.MathUtils.clamp(dx, -1, 1); if (Math.abs(dz) > 0.15) iz = THREE.MathUtils.clamp(dz, -1, 1); }
    const il = Math.hypot(ix, iz) || 1;
    d.vx = THREE.MathUtils.lerp(d.vx, (ix / il) * sp, Math.min(1, dt * 14)); d.vz = THREE.MathUtils.lerp(d.vz, (iz / il) * sp, Math.min(1, dt * 14));
    d.dashCd = Math.max(0, d.dashCd - dt);
    let mx = d.vx, mz = d.vz;
    if (d.dashT > 0) { d.dashT -= dt; mx = d.dx * 21; mz = d.dz * 21; if (this.frame % 2 === 0) this.fx.puff(new THREE.Vector3(this.heroX, 0.5, d.heroZ), 0.5, false, 0.3); }
    this.heroX = THREE.MathUtils.clamp(this.heroX + mx * dt, -ARENA_X, ARENA_X); d.heroZ = THREE.MathUtils.clamp(d.heroZ + mz * dt, -7, 3);
    if (!this.drag) this.targetX = this.heroX;
    this.squadRoot.position.set(this.heroX, 0, d.heroZ);
    this.squadRoot.rotation.z = -mx * 0.012; this.squadRoot.rotation.x = d.dashT > 0 ? -0.15 : 0;
    d.hurt = Math.max(0, d.hurt - dt);

    // Auto-fire at the nearest foe
    const w = WEAPONS[d.tier]; const s = this.squad[0];
    if (this.frame % 3 === 0) this.refreshAim(d.heroZ);
    if (s) {
      s.pod.visible = w.mount === 'shoulder'; s.cool -= dt;
      if (s.cool <= 0 && this.aimList.length) {
        s.cool = (w.fireRate / d.rate) * (0.9 + Math.random() * 0.2); s.flashT = 0.06; s.flash.material.color.set(w.color).multiplyScalar(2);
        this.volley(d.tier, this.heroX + 0.2, 1.22, d.heroZ - 1, w.damage * 2.2 * d.dmg, s);
        this.audio.shot(w.sound, d.tier);
      }
    }
    if (this.updateShots(dt)) return;
    if (this.mode !== 'playing') return;

    // Foes: strafe to new positions, dodge incoming fire, lead their shots at you
    for (const e of this.enemies) {
      const gp = e.pos; e.model.mixer.update(dt); this.updateFlash(e, dt);
      e.strafeT -= dt;
      if (e.strafeT <= 0) {
        e.strafeT = (0.6 + Math.random() * 1.1) / Math.min(1.8, Math.max(0.7, sk));
        const press = sk >= 1.6 ? 4 : 0; // smarter foes press in to cut your dodge room
        e.goalX = THREE.MathUtils.clamp(this.heroX + (Math.random() - 0.5) * 7 + (e.minion ? (Math.random() < 0.5 ? -3 : 3) : 0), -ARENA_X, ARENA_X);
        e.goalZ = THREE.MathUtils.clamp(d.heroZ - 9 - Math.random() * 8 + press, -24, -6);
      }
      const dx = e.goalX - gp.x, dz = e.goalZ - gp.z, dl = Math.hypot(dx, dz);
      const step = Math.min(dl, e.speed * dt);
      if (dl > 0.05) { gp.x += (dx / dl) * step; gp.z += (dz / dl) * step; }
      this.tryDodge(e, dt, D.dodge * Math.min(1.8, sk) * 1.25, 18);
      gp.x = THREE.MathUtils.clamp(gp.x + e.dodgeV * dt, -ARENA_X, ARENA_X); e.dodgeV *= Math.exp(-7 * dt);
      e.model.group.rotation.y = Math.atan2(this.heroX - gp.x, d.heroZ - gp.z) * (e.arch.kind === 'human' ? 1 : 1);
      e.fireT -= dt * D.fire * (0.8 + sk * 0.25);
      if (e.fireT <= 0) {
        e.fireT = (e.minion ? 1.9 : 1.15) + Math.random() * 0.7;
        const from = gp.clone().setY(e.h * 1.05);
        const speed = 17 + sk * 3; const t = Math.hypot(this.heroX - gp.x, d.heroZ - gp.z) / speed;
        const lead = Math.min(1, Math.max(0, sk - 0.6));
        const to = new THREE.Vector3(this.heroX + d.vx * t * lead, 1, d.heroZ + d.vz * t * lead);
        const dmg = (7 + this.duel.round * 1.6) * Math.sqrt(D.hp) * (e.minion ? 0.55 : 1);
        const arc = e.arch.kind === 'monster' && Math.random() < 0.4;
        this.fireHostile(from, to, speed, dmg, e.arch.glow, arc);
        if (!e.minion && sk >= 2 && Math.random() < 0.5) { const side = to.clone(); side.x += (Math.random() < 0.5 ? -1.4 : 1.4); this.fireHostile(from, side, speed, dmg * 0.6, e.arch.glow); }
      }
    }
    if (this.updateHostile(dt, 0)) return;
    this.hudTimer -= dt; if (this.hudTimer <= 0) { this.hudTimer = 0.08; this.pushHud(); }
  }

  updateCamera(dt: number) {
    this.shake = THREE.MathUtils.lerp(this.shake, 0, dt * 8);
    const c = this.camera; const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    if (this.mode === 'menu') { c.position.set(Math.sin(this.time * 0.25) * 2.2, 3.0, 7.5); c.lookAt(0, 1.4, -6); return; }
    if (this.kind === 'duel') {
      const z = this.duel.heroZ;
      c.position.x = THREE.MathUtils.lerp(c.position.x, this.heroX * 0.55, dt * 5) + sx;
      c.position.y = THREE.MathUtils.lerp(c.position.y, 5.6, dt * 3) + sy;
      c.position.z = THREE.MathUtils.lerp(c.position.z, z + 9.5, dt * 4);
      c.lookAt(this.heroX * 0.3, 1.3, z - 11);
      return;
    }
    const big = Math.max(0, ...this.squad.map(s => s.rank));
    const pull = Math.min(3, this.squad.length * 0.1) + big * 0.9;
    c.position.x = THREE.MathUtils.lerp(c.position.x, this.heroX * 0.4, dt * 5) + sx;
    c.position.y = THREE.MathUtils.lerp(c.position.y, 6.2 + pull * 0.6, dt * 3) + sy;
    c.position.z = THREE.MathUtils.lerp(c.position.z, 10.5 + pull, dt * 3);
    c.lookAt(this.heroX * 0.25 + BEND.value.x * 120, 1.4, -12);
    c.rotation.z += -BEND.value.x * 18;
  }

  setQualityLabel() { return this.quality; }

  bindInput() {
    const on = (t: any, ev: string, fn: any) => { t.addEventListener(ev, fn); this.cleanup.push(() => t.removeEventListener(ev, fn)); };
    on(this.canvas, 'pointerdown', (e: PointerEvent) => { if (this.mode === 'playing') this.drag = { x: e.clientX, y: e.clientY, start: this.targetX, startZ: this.duel.heroZ, z: this.duel.heroZ }; });
    on(window, 'pointermove', (e: PointerEvent) => {
      if (!this.drag || this.mode !== 'playing') return;
      this.targetX = this.drag.start + ((e.clientX - this.drag.x) / innerWidth) * 13;
      if (this.kind === 'duel') { this.targetX = THREE.MathUtils.clamp(this.targetX, -ARENA_X, ARENA_X); this.drag.z = THREE.MathUtils.clamp(this.drag.startZ + ((e.clientY - this.drag.y) / innerHeight) * 14, -7, 3); }
    });
    on(window, 'pointerup', () => { this.drag = null; });
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) this.keys.left = down;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) this.keys.right = down;
      if (['ArrowUp', 'w', 'W'].includes(e.key)) this.keys.up = down;
      if (['ArrowDown', 's', 'S'].includes(e.key)) this.keys.down = down;
      if (down && (e.key === ' ' || e.key === 'Shift') && this.kind === 'duel') { e.preventDefault(); this.dash(); }
      if (down && (e.key === 'Escape' || e.key === 'p' || e.key === 'P')) this.setPaused(this.mode === 'playing');
    };
    on(window, 'keydown', key(true)); on(window, 'keyup', key(false));
    on(document, 'visibilitychange', () => { if (document.hidden) this.setPaused(true); });
    on(window, 'resize', () => {
      this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight, false); this.composer.setSize(innerWidth, innerHeight);
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.cleanup.forEach(f => f());
    this.audio.setMusic(null); void this.audio.ctx?.close();
    this.renderer.dispose(); this.composer.dispose?.();
  }
}
