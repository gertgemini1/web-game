// @ts-nocheck
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { WEAPONS, ENEMIES, BIOMES, tierRange, type Archetype } from './data';
import { AudioManager } from './audio';
import { World, LANE_WIDTH } from './world';
import { Effects, LabelSprite, flashTex } from './fx';

export interface Hud {
  score: number; squad: number; fusion: string; weapon: string; tier: number; weaponCss: string;
  biome: string; stage: number; progress: number; bossHp: number | null; best: number;
}
export type GameEvent =
  | { type: 'loading'; progress: number }
  | { type: 'ready' }
  | { type: 'hud'; hud: Hud }
  | { type: 'end'; victory: boolean; score: number; squad: number; weapon: string; best: number; stage: number }
  | { type: 'pause'; paused: boolean };

const MAX_X = 3.55;
const MAX_VISIBLE = 18;
const MAX_SQUAD = 150;
const _v = new THREE.Vector3();

type Mode = 'menu' | 'playing' | 'paused' | 'ended';

export class Game {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  composer: EffectComposer; bloom: UnrealBloomPass; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  audio = new AudioManager(); world!: World; fx!: Effects; clock = new THREE.Clock();
  assets: any = {}; envCache = new Map<string, THREE.Texture>();
  mode: Mode = 'menu'; raf = 0; time = 0;
  stage = 1; score = 0; squadCount = 1; tier = 0; maxTier = 0; heroX = 0; targetX = 0;
  distance = 0; stageLength = 800; shake = 0; hudTimer = 0;
  best = Number(typeof localStorage !== 'undefined' ? localStorage.getItem('bb-best') ?? 0 : 0);
  squadRoot = new THREE.Group(); squad: any[] = []; fusion = 0;
  bullets: any[] = []; bulletPool: THREE.Mesh[] = []; bulletMats = new Map<number, THREE.Material>(); bulletGeos: Record<string, THREE.BufferGeometry>;
  barrels: any[] = []; gates: any[] = []; enemies: any[] = []; fireballs: any[] = []; boss: any = null;
  keys = { left: false, right: false }; drag: { x: number; start: number } | null = null;
  cleanup: (() => void)[] = [];

  constructor(public canvas: HTMLCanvasElement, public emit: (e: GameEvent) => void, public quality: 'high' | 'low') {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : 1));
    r.setSize(innerWidth, innerHeight, false);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.2, 400);
    this.camera.position.set(0, 7.2, 12.5);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x3a3024, 0.35);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.position.set(14, 26, 10); this.sun.castShadow = true;
    const sz = quality === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sz, sz);
    Object.assign(this.sun.shadow.camera, { near: 1, far: 90, left: -22, right: 22, top: 30, bottom: -30 });
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    this.sun.target.position.set(0, 0, -10);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.squadRoot);
    this.scene.fog = new THREE.FogExp2(0xcfd8dc, 0.011);

    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 2 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.bulletGeos = {
      bullet: new THREE.CapsuleGeometry(0.05, 0.5, 2, 6), tracer: new THREE.CapsuleGeometry(0.035, 1.3, 2, 6),
      slug: new THREE.CapsuleGeometry(0.09, 0.3, 2, 6), sabot: new THREE.CapsuleGeometry(0.06, 1.6, 2, 6),
      lance: new THREE.OctahedronGeometry(0.16, 0), mortar: new THREE.SphereGeometry(0.18, 10, 8),
      plasma: new THREE.IcosahedronGeometry(0.18, 1), orb: new THREE.TorusKnotGeometry(0.12, 0.04, 32, 6),
    };
    for (const k of ['bullet', 'tracer', 'slug', 'sabot']) this.bulletGeos[k].rotateX(Math.PI / 2);
    this.bindInput();
  }

  // ---------------------------------------------------------------- loading
  async load() {
    const mgr = new THREE.LoadingManager();
    mgr.onProgress = (_u, done, total) => this.emit({ type: 'loading', progress: done / total });
    const gltf = new GLTFLoader(mgr); const tl = new THREE.TextureLoader(mgr);
    await document.fonts?.load?.("700 64px 'Oswald'").catch(() => {});
    const [soldier, xbot, barrel, boulder] = await Promise.all(
      ['Soldier.glb', 'Xbot.glb', 'wine_barrel_01/wine_barrel_01.gltf', 'boulder_01/boulder_01.gltf'].map(f => gltf.loadAsync(`/assets/models/${f}`)),
    );
    this.assets = { soldier, xbot, barrel: this.normalise(barrel.scene, 2.1), flash: flashTex() };
    soldier.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    xbot.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    let rock: any = null;
    boulder.scene.traverse(o => { if (o.isMesh && !rock) rock = o; });
    const rg = rock.geometry.clone(); rg.computeBoundingBox();
    const bb = rg.boundingBox; const s = 1 / Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
    rg.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y - (bb.max.y - bb.min.y) * 0.15, -(bb.min.z + bb.max.z) / 2).scale(s, s, s);
    this.world = new World(tl, this.renderer.capabilities.getMaxAnisotropy(), { geometry: rg, material: rock.material });
    this.scene.add(this.world.group);
    let wood: any = null; this.assets.barrel.traverse(o => { if (o.isMesh && !wood) wood = o.material; });
    this.fx = new Effects(wood ?? new THREE.MeshStandardMaterial({ color: 0x6b4423 }));
    this.scene.add(this.fx.group);
    await this.applyBiome(0);
    this.setSquad(1);
    this.buildStage(1);
    this.emit({ type: 'ready' });
    this.clock.start();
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
      env.mapping = THREE.EquirectangularReflectionMapping; this.envCache.set(b.hdr, env);
    }
    this.scene.background = env; this.scene.environment = env;
    this.scene.environmentIntensity = b.envIntensity; this.scene.backgroundIntensity = b.envIntensity;
    this.scene.fog.color.setHex(b.fog); this.scene.fog.density = b.fogDensity;
    this.sun.color.setHex(b.sun); this.sun.intensity = b.sunIntensity;
    this.renderer.toneMappingExposure = b.exposure;
    this.world.applyBiome(b);
  }

  // ---------------------------------------------------------------- characters
  makeSoldier(champion: boolean) {
    const root = skClone(this.assets.soldier.scene);
    if (champion) root.traverse(o => {
      if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(o.material.name.includes('Visor') ? 0x38bdf8 : 0x0c2a4a); o.material.emissiveIntensity = o.material.name.includes('Visor') ? 4 : 0.6; o.material.metalness = 0.6; }
    });
    const mixer = new THREE.AnimationMixer(root);
    const run = mixer.clipAction(THREE.AnimationClip.findByName(this.assets.soldier.animations, 'Run'));
    run.play(); run.time = Math.random();
    // Rifle held at chest height, pointing forward
    const gun = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.85, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.72), steel);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8).rotateX(Math.PI / 2), steel); barrel.position.z = -0.55;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.1), steel); mag.position.set(0, -0.14, -0.05);
    gun.add(body, barrel, mag); gun.position.set(0.2, 1.22, -0.32); gun.traverse(o => (o.castShadow = true));
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.assets.flash, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
    flash.material.color.setScalar(4); flash.position.set(0.2, 1.22, -1.05); flash.scale.setScalar(0.6);
    root.add(gun, flash);
    return { root, mixer, flash, cool: Math.random() * 0.3, flashT: 0 };
  }

  makeEnemy(arch: Archetype, hp: number) {
    const human = arch.kind === 'human';
    const src = human ? this.assets.soldier : this.assets.xbot;
    const root = skClone(src.scene);
    const mats: THREE.MeshStandardMaterial[] = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const joints = o.material.name.includes('Joints') || o.material.name.includes('Visor');
      let m: THREE.MeshStandardMaterial;
      if (human) { m = o.material.clone(); if (!joints) m.color.set(arch.skin).lerp(new THREE.Color(1, 1, 1), 0.35); else { m.emissive = new THREE.Color(arch.glow); m.emissiveIntensity = 5; } }
      else if (joints) m = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(arch.glow), emissiveIntensity: arch.kind === 'demon' ? 3.5 : 1.6, roughness: 0.4 });
      else m = new THREE.MeshStandardMaterial({ color: arch.skin, roughness: arch.kind === 'demon' ? 0.38 : 0.7, metalness: arch.kind === 'demon' ? 0.25 : 0.05, emissive: new THREE.Color(arch.glow), emissiveIntensity: arch.kind === 'demon' ? 0.08 : 0 });
      m.userData.baseEmissive = m.emissiveIntensity; o.material = m; mats.push(m);
    });
    root.updateMatrixWorld(true);
    const head = root.getObjectByName('mixamorig:Head') ?? root.getObjectByName('mixamorigHead');
    if (head && !human) {
      const ws = head.getWorldScale(new THREE.Vector3()).x; const k = 1 / ws;
      const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(arch.glow).multiplyScalar(5), toneMapped: false });
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022 * k, 8, 6), glow);
        eye.position.set(sx * 0.035 * k, 0.07 * k, 0.085 * k); head.add(eye);
        if (arch.horns) {
          const hornMat = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.35, metalness: 0.2 });
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035 * k, 0.24 * k, 10).translate(0, 0.12 * k, 0), hornMat);
          horn.position.set(sx * 0.07 * k, 0.15 * k, 0.02 * k); horn.rotation.set(-0.5, 0, -sx * 0.7); horn.castShadow = true; head.add(horn); mats.push(hornMat);
        }
      }
    }
    const mixer = new THREE.AnimationMixer(root);
    const clip = THREE.AnimationClip.findByName(src.animations, human ? 'Run' : arch.speed > 2.6 ? 'run' : 'walk');
    const act = mixer.clipAction(clip); act.play(); act.time = Math.random() * 2; act.timeScale = 0.9 + arch.speed * 0.1;
    const g = new THREE.Group(); g.add(root); root.rotation.y = human ? Math.PI : 0; g.scale.setScalar(arch.scale);
    let hpBar = null, name = null;
    if (arch.elite || hp >= 6) {
      const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x0a0a0f, depthTest: false })); bg.scale.set(1.2, 0.11, 1); bg.position.y = 2.15; bg.renderOrder = 9;
      const fill = new THREE.Sprite(new THREE.SpriteMaterial({ color: new THREE.Color(arch.glow).multiplyScalar(1.4), depthTest: false, toneMapped: false })); fill.scale.set(1.14, 0.07, 1); fill.position.y = 2.15; fill.renderOrder = 10;
      fill.center.set(0, 0.5); fill.position.x = -0.57; g.add(bg, fill); hpBar = { bg, fill };
      if (arch.scale >= 1.4) { name = new LabelSprite(512, 96, 2.2, { bg: 'rgba(8,8,12,0.75)', accent: arch.glow, size: 46 }); name.set(arch.name.toUpperCase()); name.sprite.position.y = 2.45; g.add(name.sprite); }
    }
    return { group: g, mixer, mats, hpBar, name, flashT: 0 };
  }

  setSquad(count: number) {
    this.squadCount = Math.max(0, Math.min(MAX_SQUAD, Math.round(count)));
    const fusion = this.squadCount > 60 ? 2 : this.squadCount > 20 ? 1 : 0;
    const visible = Math.min(MAX_VISIBLE, fusion ? Math.ceil(this.squadCount / (fusion + 1)) : this.squadCount);
    if (fusion !== this.fusion) { for (const s of this.squad) this.disposeChar(s, this.squadRoot); this.squad = []; this.fusion = fusion; }
    while (this.squad.length < visible) { const s = this.makeSoldier(fusion > 0); this.squadRoot.add(s.root); this.squad.push(s); }
    while (this.squad.length > visible) this.disposeChar(this.squad.pop(), this.squadRoot);
    const sc = fusion === 2 ? 1.5 : fusion === 1 ? 1.28 : 1;
    this.squad.forEach((s, i) => {
      s.root.scale.setScalar(i === 0 ? sc * 1.08 : sc);
      const a = i * 2.39996, r = 0.62 * sc * Math.sqrt(i);
      s.root.position.set(Math.cos(a) * r, 0, i === 0 ? 0 : Math.sin(a) * r * 0.6 + 0.5);
    });
  }

  disposeChar(c: any, parent: THREE.Object3D) {
    parent.remove(c.root ?? c.group); c.mixer.stopAllAction();
    c.mats?.forEach(m => m.dispose()); c.name?.dispose();
    if (c.hpBar) { c.hpBar.bg.material.dispose(); c.hpBar.fill.material.dispose(); }
    c.flash?.material.dispose();
  }

  // ---------------------------------------------------------------- stage
  clearStage() {
    for (const b of this.barrels) this.removeBarrel(b); this.barrels = [];
    for (const g of this.gates) this.removeGate(g); this.gates = [];
    for (const e of this.enemies) this.disposeChar(e.model, this.scene); this.enemies = []; this.boss = null;
    for (const b of this.bullets) this.releaseBullet(b); this.bullets = [];
    for (const f of this.fireballs) { this.scene.remove(f.mesh); } this.fireballs = [];
    this.fx.clear();
  }

  buildStage(stage: number) {
    this.clearStage();
    const hpScale = 1 + (stage - 1) * 0.6;
    const { lo, hi } = tierRange(stage);
    const segs = 22;
    let z = -40;
    for (let seg = 0; seg < segs; seg++) {
      const esc = 1 + (seg / segs) * 0.8;
      if (seg % 3 === 1) {
        const good = seg % 6 === 4 ? ['mul', 2] : ['add', 4 + seg];
        const bad = Math.random() < 0.45 ? (Math.random() < 0.5 ? ['sub', 3 + Math.floor(seg / 3)] : ['div', 2]) : ['add', 2 + Math.floor(seg / 4)];
        const left = Math.random() < 0.5;
        this.spawnGate(-2.25, z, ...(left ? good : bad)); this.spawnGate(2.25, z, ...(left ? bad : good));
        z -= 22;
      }
      const hp = Math.round((7 + seg * 6) * hpScale * esc);
      const tier = Math.min(hi, lo + Math.floor((seg / segs) * (hi - lo + 1)) + 1);
      const wLeft = Math.random() < 0.5;
      this.spawnBarrel(wLeft ? -2.35 : 2.35, z, hp, { kind: 'weapon', tier });
      this.spawnBarrel(wLeft ? 2.35 : -2.35, z - 5, Math.round(hp * 0.8), { kind: 'recruits', n: 2 + Math.floor(seg / 3) });
      if (seg % 2 === 1) {
        const base = Math.min(27, Math.floor(seg * 0.55 + (stage - 1) * 5));
        for (let i = 0; i < 3 + Math.min(seg, 8); i++) {
          const arch = ENEMIES[Math.min(30, base + Math.floor(Math.random() * 4))];
          this.spawnEnemy(arch, Math.max(1, Math.round(arch.hp * hpScale * esc)), (Math.random() - 0.5) * 6.4, z - 14 - Math.random() * 7);
        }
      }
      z -= 32;
    }
    const bossArch = ENEMIES[31];
    this.boss = this.spawnEnemy(bossArch, Math.round(bossArch.hp * 7 * hpScale), 0, z - 16, true);
    this.stageLength = Math.abs(z) + 4;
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
    group.rotation.y = Math.random() * Math.PI;
    label.sprite.position.applyAxisAngle(_v.set(0, 1, 0), -group.rotation.y);
    this.scene.add(group);
    this.barrels.push({ group, model, mats, label, badge, hp, reward, r: this.assets.barrel.userData.radius + 0.1, flashT: 0, shakeT: 0, labelT: 0 });
  }
  removeBarrel(b: any) { this.scene.remove(b.group); b.mats.forEach(m => m.dispose()); b.label.dispose(); b.badge.dispose(); }

  spawnGate(x: number, z: number, op: string, val: number) {
    const color = op === 'mul' ? 0x2b9cff : op === 'add' ? 0x22e07a : 0xff2d3d;
    const group = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x5a5a60, roughness: 0.8, metalness: 0.1 });
    for (const sx of [-1.9, 1.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.1, 0.38), stone); p.position.set(sx, 1.55, 0); p.castShadow = true; group.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 0.42), stone); beam.position.y = 3.1; beam.castShadow = true; group.add(beam);
    const field = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color).multiplyScalar(1.6) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uTime; uniform vec3 uColor; varying vec2 vUv; void main(){ float edge = pow(abs(vUv.x-0.5)*2.0, 3.0); float scan = 0.5+0.5*sin(vUv.y*60.0 - uTime*6.0); float base = 0.18 + edge*0.8 + scan*0.12 + (1.0-vUv.y)*0.15; gl_FragColor = vec4(uColor*base, base*0.85); }',
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.95), field); plane.position.y = 1.5; group.add(plane);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.06, 0.44), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(4), toneMapped: false })); trim.position.y = 2.94; group.add(trim);
    const sym = op === 'add' ? `+${val}` : op === 'sub' ? `−${val}` : op === 'mul' ? `×${val}` : `÷${val}`;
    const label = new LabelSprite(256, 128, 2.2, { size: 96 }); label.set(sym); label.sprite.position.set(0, 1.6, 0.3); group.add(label.sprite);
    group.position.set(x, 0, z); this.scene.add(group);
    this.gates.push({ group, field, label, x, op, val, used: false, mats: [stone, field, trim.material] });
  }
  removeGate(g: any) { this.scene.remove(g.group); g.mats.forEach(m => m.dispose()); g.label.dispose(); g.group.traverse(o => o.geometry?.dispose()); }

  spawnEnemy(arch: Archetype, hp: number, x: number, z: number, isBoss = false) {
    const model = this.makeEnemy(arch, hp);
    model.group.position.set(x, 0, z); this.scene.add(model.group);
    const e = { model, hp, max: hp, arch, isBoss, fireT: 3, r: 0.55 * arch.scale };
    this.enemies.push(e); return e;
  }

  // ---------------------------------------------------------------- flow
  async start(reset: boolean) {
    await this.audio.init();
    if (reset) { this.stage = 1; this.score = 0; this.tier = 0; this.maxTier = 0; this.setSquad(1); }
    else this.setSquad(Math.max(5, Math.ceil(this.squadCount * 0.5)));
    this.heroX = this.targetX = 0; this.distance = 0; this.shake = 0;
    this.squadRoot.position.set(0, 0, 0);
    await this.applyBiome(this.stage - 1);
    this.buildStage(this.stage);
    this.mode = 'playing'; this.audio.setMusic('battle'); this.pushHud();
  }
  nextStage() { this.stage++; return this.start(false); }

  setPaused(p: boolean) {
    if (p && this.mode === 'playing') this.mode = 'paused';
    else if (!p && this.mode === 'paused') { this.mode = 'playing'; this.clock.getDelta(); }
    else return;
    this.audio.suspend(p); this.emit({ type: 'pause', paused: p });
  }

  finish(victory: boolean) {
    this.mode = 'ended';
    if (victory) { this.audio.play('bigBoom', { volume: 1, throttle: 0 }); this.audio.play('pickup', { rate: 0.7, throttle: 0 }); }
    else this.audio.play('playerDeath', { volume: 1, throttle: 0 });
    this.audio.setMusic('menu');
    if (this.score > this.best) { this.best = Math.floor(this.score); localStorage.setItem('bb-best', String(this.best)); }
    this.emit({ type: 'end', victory, score: Math.floor(this.score), squad: this.squadCount, weapon: `T${this.maxTier + 1} ${WEAPONS[this.maxTier].name}`, best: this.best, stage: this.stage });
  }

  pushHud() {
    const w = WEAPONS[this.tier];
    this.emit({ type: 'hud', hud: {
      score: Math.floor(this.score), squad: this.squadCount, fusion: this.fusion === 2 ? 'Overcharged Champions' : this.fusion === 1 ? 'Fused Champions' : 'Standard',
      weapon: w.name, tier: this.tier + 1, weaponCss: w.css, biome: BIOMES[(this.stage - 1) % BIOMES.length].name, stage: this.stage,
      progress: Math.min(1, this.distance / this.stageLength), bossHp: this.boss && this.boss.model.group.position.z > -60 ? Math.max(0, this.boss.hp / this.boss.max) : null, best: this.best,
    } });
  }

  loseSquad(n: number) {
    this.setSquad(this.squadCount - n); this.shake = Math.max(this.shake, 0.35);
    this.audio.play('death', { volume: 0.7 });
    if (this.squadCount <= 0) { this.finish(false); return true; }
    return false;
  }

  // ---------------------------------------------------------------- bullets
  fireBullet(x: number, z: number, vx: number, w: any, damage: number) {
    let mesh = this.bulletPool.pop();
    if (!mesh) mesh = new THREE.Mesh();
    let mat = this.bulletMats.get(w.color);
    if (!mat) { mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(w.color).multiplyScalar(4), toneMapped: false }); this.bulletMats.set(w.color, mat); }
    mesh.geometry = this.bulletGeos[w.shape]; mesh.material = mat; mesh.scale.setScalar(w.size);
    mesh.position.set(x, 1.22, z); mesh.rotation.set(0, -vx * 0.03, 0); this.scene.add(mesh);
    this.bullets.push({ mesh, vx, vz: -w.speed, damage, spin: w.shape === 'orb' || w.shape === 'lance', color: new THREE.Color(w.color) });
  }
  releaseBullet(b: any) { this.scene.remove(b.mesh); this.bulletPool.push(b.mesh); }

  hitBarrel(b: any, dmg: number, at: THREE.Vector3, color: THREE.Color) {
    b.hp -= dmg; b.flashT = 0.06; b.shakeT = 0.1;
    this.fx.sparks.emit(at.x, at.y, at.z + 0.3, 2, 6, 0.3, color, 3);
    this.fx.splinters.emit(at.x, at.y, at.z + 0.3, 1, 5, 0.6, undefined, 3);
    if (b.hp > 0) return false;
    _v.copy(b.group.position).setY(1);
    this.fx.splinters.emit(_v.x, 1, _v.z, 26, 12, 1.2, undefined, 8);
    this.fx.explosion(_v, 1.6);
    this.audio.play('explode', { volume: 0.8, throttle: 0.05 });
    this.shake = Math.max(this.shake, 0.18); this.score += 180;
    if (b.reward.kind === 'weapon' && b.reward.tier > this.tier) {
      this.tier = b.reward.tier; this.maxTier = Math.max(this.maxTier, this.tier); this.audio.play('pickup', { volume: 0.9, throttle: 0 });
    } else if (b.reward.kind === 'recruits') { this.setSquad(this.squadCount + b.reward.n); this.audio.play('pickup', { rate: 1.3, throttle: 0 }); }
    return true;
  }

  hitEnemy(e: any, dmg: number, at: THREE.Vector3) {
    e.hp -= dmg; e.model.flashT = 0.07;
    this.fx.sparks.emit(at.x, at.y, at.z + 0.2, 3, 7, 0.35, e.arch.kind === 'human' ? new THREE.Color(0.7, 0.05, 0.05) : new THREE.Color(e.arch.glow), 3);
    if (e.isBoss) this.audio.play('bossHit', { volume: 0.35, throttle: 0.12 });
    if (e.model.hpBar) e.model.hpBar.fill.scale.x = 1.14 * Math.max(0.02, e.hp / e.max);
    if (e.hp > 0) return false;
    _v.copy(e.model.group.position).setY(1.2 * e.arch.scale);
    this.fx.sparks.emit(_v.x, _v.y, _v.z, e.isBoss ? 120 : 18, e.isBoss ? 18 : 9, 0.9, new THREE.Color(e.arch.glow), 6);
    this.fx.explosion(_v, e.isBoss ? 5 : 0.9 + e.arch.scale * 0.5);
    this.audio.play(e.arch.kind === 'human' ? 'death' : 'growl', { volume: 0.6, throttle: 0.06 });
    this.score += e.isBoss ? 5000 : Math.round(60 * e.arch.scale * e.arch.scale);
    return true;
  }

  // ---------------------------------------------------------------- frame
  loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.mode === 'paused') return;
    this.time += dt;
    const playing = this.mode === 'playing';
    const progress = Math.min(1, this.distance / this.stageLength);
    const bossNear = this.boss && this.boss.model.group.position.z > -18;
    const speed = playing ? (bossNear ? 0 : 6 + progress * 4) : this.mode === 'menu' ? 3 : 0;

    this.world.update(dt, speed, this.time);
    for (const s of this.squad) {
      s.mixer.update(dt * (playing && speed > 0 ? 1.15 : this.mode === 'menu' ? 0.8 : 0.4));
      if (s.flashT > 0) { s.flashT -= dt; s.flash.material.opacity = Math.max(0, s.flashT / 0.06); s.flash.material.rotation = Math.random() * 6; }
    }
    for (const g of this.gates) g.field.uniforms.uTime.value = this.time;

    if (playing) this.tick(dt, speed);
    else for (const e of this.enemies) e.model.mixer.update(dt * 0.5);

    this.fx.update(dt, speed);
    this.updateCamera(dt);
    this.composer.render();
  };

  tick(dt: number, speed: number) {
    if (this.keys.left) this.targetX -= 10 * dt;
    if (this.keys.right) this.targetX += 10 * dt;
    this.targetX = THREE.MathUtils.clamp(this.targetX, -MAX_X, MAX_X);
    this.heroX = THREE.MathUtils.lerp(this.heroX, this.targetX, Math.min(1, dt * 12));
    this.squadRoot.position.x = this.heroX;
    this.squadRoot.rotation.z = (this.heroX - this.targetX) * 0.04;
    this.distance += speed * dt;

    // Each visible soldier carries its share of the whole squad's firepower
    const w = WEAPONS[this.tier];
    const per = (this.squadCount / Math.max(1, this.squad.length)) * (this.fusion ? 1.15 : 1);
    let shot = false;
    for (let i = 0; i < this.squad.length; i++) {
      const s = this.squad[i]; s.cool -= dt;
      if (s.cool > 0) continue;
      s.cool = w.fireRate * (0.9 + Math.random() * 0.2); s.flashT = 0.06; s.flash.material.color.set(w.color).multiplyScalar(4);
      const sc = s.root.scale.x;
      const x = this.heroX + s.root.position.x + 0.2 * sc, z = s.root.position.z - 1.05 * sc;
      for (let k = 0; k < w.shots; k++) {
        const off = w.shots === 1 ? (Math.random() - 0.5) * w.spread * 0.4 : (k / (w.shots - 1) - 0.5) * w.spread;
        this.fireBullet(x, z, off * 14, w, w.damage * per);
      }
      if (w.shell && i < 5) this.fx.shells.emit(x + 0.1, 1.2, z + 0.5, 1, 3, 0.7, undefined, 4);
      shot = true;
    }
    if (shot) this.audio.shot(w.sound, this.tier);

    // Bullets with swept collision (fast rounds can no longer tunnel through targets)
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]; const p = b.mesh.position;
      const z0 = p.z; p.x += b.vx * dt; p.z += b.vz * dt; const z1 = p.z;
      if (b.spin) b.mesh.rotation.z += 14 * dt;
      let hit = false;
      for (let j = this.barrels.length - 1; j >= 0 && !hit; j--) {
        const br = this.barrels[j]; const bz = br.group.position.z;
        if (bz > z1 - br.r && bz < z0 + br.r && Math.abs(p.x - br.group.position.x) < br.r + 0.1) {
          hit = true; p.z = bz + br.r;
          if (this.hitBarrel(br, b.damage, p, b.color)) { this.removeBarrel(br); this.barrels.splice(j, 1); }
        }
      }
      for (let j = this.enemies.length - 1; j >= 0 && !hit; j--) {
        const e = this.enemies[j]; const ez = e.model.group.position.z;
        if (ez > z1 - e.r && ez < z0 + e.r && Math.abs(p.x - e.model.group.position.x) < e.r + 0.1) {
          hit = true; p.z = ez + e.r; p.y = 1.1 * e.arch.scale;
          if (this.hitEnemy(e, b.damage, p)) {
            this.disposeChar(e.model, this.scene); this.enemies.splice(j, 1);
            if (e.isBoss) { this.boss = null; this.shake = 1; this.pushHud(); this.finish(true); return; }
          }
        }
      }
      if (hit || p.z < -90) { this.releaseBullet(b); this.bullets.splice(i, 1); }
    }

    // Barrels
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i]; b.group.position.z += speed * dt;
      if (b.flashT > 0) { b.flashT -= dt; const k = b.flashT > 0 ? 0.35 : 0; for (const m of b.mats) m.emissiveIntensity = k; }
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

    // Gates
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i]; g.group.position.z += speed * dt;
      if (!g.used && g.group.position.z > -0.5 && g.group.position.z < 0.9 && Math.abs(g.x - this.heroX) < 1.95) {
        g.used = true; g.group.visible = false;
        const c = this.squadCount;
        const next = g.op === 'add' ? c + g.val : g.op === 'sub' ? c - g.val : g.op === 'mul' ? c * g.val : Math.floor(c / g.val);
        const good = next >= c;
        this.audio.play(good ? 'pickup' : 'death', { volume: 0.9, throttle: 0, rate: good ? 1.1 : 0.8 });
        if (good) this.score += 250;
        this.fx.sparks.emit(this.heroX, 1.4, 0, 40, 10, 0.8, new THREE.Color(good ? 0x38bdf8 : 0xff2d3d), 6);
        if (next <= 0) { this.setSquad(0); this.finish(false); return; }
        this.setSquad(next);
      }
      if (g.group.position.z > 14) { this.removeGate(g); this.gates.splice(i, 1); }
    }

    // Enemies & boss
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]; const gp = e.model.group.position;
      e.model.mixer.update(dt);
      if (e.model.flashT > 0) { e.model.flashT -= dt; for (const m of e.model.mats) { m.emissive?.setRGB(1, 1, 1); m.emissiveIntensity = e.model.flashT > 0 ? 0.6 : m.userData.baseEmissive ?? 0; if (e.model.flashT <= 0) m.emissive.set(e.arch.glow); } }
      if (e.isBoss) {
        gp.z = Math.min(-16, gp.z + (speed + 1.2) * dt);
        gp.x = THREE.MathUtils.lerp(gp.x, this.heroX * 0.6, dt * 0.6);
        if (gp.z >= -16.5) {
          e.fireT -= dt;
          if (e.fireT <= 0) { e.fireT = e.hp < e.max * 0.5 ? 0.9 : 1.6; this.bossFire(e); }
        }
        continue;
      }
      gp.z += (speed + e.arch.speed) * dt;
      gp.x += Math.sign(this.heroX - gp.x) * Math.min(Math.abs(this.heroX - gp.x), 0.8 * dt) * (gp.z > -20 ? 1 : 0);
      if (gp.z > -0.7 && gp.z < 1.1 && Math.abs(gp.x - this.heroX) < e.r + 0.6) {
        this.fx.explosion(gp.clone().setY(1), 0.9);
        this.disposeChar(e.model, this.scene); this.enemies.splice(i, 1);
        this.audio.play('sword', { volume: 0.8 });
        if (this.loseSquad(Math.max(1, Math.round(e.arch.scale * 1.5)))) return;
        continue;
      }
      if (gp.z > 14) { this.disposeChar(e.model, this.scene); this.enemies.splice(i, 1); }
    }

    // Boss fireballs
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i]; const p = f.mesh.position;
      f.t += dt; p.addScaledVector(f.vel, dt); p.y = 1 + Math.sin(Math.min(1, f.t / f.dur) * Math.PI) * 4;
      f.mesh.rotation.x += dt * 8;
      if (Math.random() < 0.5) this.fx.puff(p, 0.9, true, 0.3);
      if (f.t >= f.dur) {
        this.fx.explosion(p.clone(), 2.2); this.audio.play('explosion', { volume: 0.9, throttle: 0 }); this.shake = 0.5;
        const hitSquad = Math.abs(p.x - this.heroX) < 1.9;
        this.scene.remove(f.mesh); this.fireballs.splice(i, 1);
        if (hitSquad && this.loseSquad(Math.max(2, Math.ceil(this.squadCount * 0.12)))) return;
      }
    }

    this.score += speed * dt * 2;
    this.hudTimer -= dt; if (this.hudTimer <= 0) { this.hudTimer = 0.1; this.pushHud(); }
  }

  bossFire(e: any) {
    if (!this.fireMat) this.fireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4a10).multiplyScalar(6), toneMapped: false });
    const mesh = new THREE.Mesh(this.bulletGeos.plasma, this.fireMat); mesh.scale.setScalar(4);
    const from = e.model.group.position.clone().setY(3);
    const target = new THREE.Vector3(this.heroX + (Math.random() - 0.5) * 2.5, 1, 0.3);
    const dur = 1.3; mesh.position.copy(from); this.scene.add(mesh);
    this.fireballs.push({ mesh, vel: target.sub(from).divideScalar(dur), t: 0, dur });
    this.audio.play('roar', { volume: 0.7, throttle: 0.5, rate: 0.7 });
  }

  updateCamera(dt: number) {
    this.shake = THREE.MathUtils.lerp(this.shake, 0, dt * 8);
    const c = this.camera; const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    if (this.mode === 'menu') { c.position.set(Math.sin(this.time * 0.25) * 2.2, 3.2, 7.5); c.lookAt(0, 1.4, -6); return; }
    const pull = Math.min(3, this.squad.length * 0.12) + (this.fusion ? 1.2 : 0);
    c.position.x = THREE.MathUtils.lerp(c.position.x, this.heroX * 0.4, dt * 5) + sx;
    c.position.y = THREE.MathUtils.lerp(c.position.y, 6.4 + pull * 0.6, dt * 3) + sy;
    c.position.z = THREE.MathUtils.lerp(c.position.z, 10.5 + pull, dt * 3);
    c.lookAt(this.heroX * 0.25, 1.4, -12);
  }

  // ---------------------------------------------------------------- input & lifecycle
  bindInput() {
    const on = (t: any, ev: string, fn: any) => { t.addEventListener(ev, fn); this.cleanup.push(() => t.removeEventListener(ev, fn)); };
    on(this.canvas, 'pointerdown', (e: PointerEvent) => { if (this.mode === 'playing') this.drag = { x: e.clientX, start: this.targetX }; });
    on(window, 'pointermove', (e: PointerEvent) => { if (this.drag && this.mode === 'playing') this.targetX = this.drag.start + ((e.clientX - this.drag.x) / innerWidth) * 13; });
    on(window, 'pointerup', () => { this.drag = null; });
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) this.keys.left = down;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) this.keys.right = down;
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
