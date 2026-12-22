import type { SoundStyle } from './data';

export type Category = 'master' | 'music' | 'weapons' | 'impacts' | 'creatures' | 'interface';
export const CATEGORIES: { id: Category; label: string; hint: string }[] = [
  { id: 'master', label: 'Master', hint: 'Everything' },
  { id: 'music', label: 'Music', hint: 'Menu and battle soundtrack' },
  { id: 'weapons', label: 'Weapons', hint: 'Gunfire and energy weapons' },
  { id: 'impacts', label: 'Explosions & Impacts', hint: 'Barrels, blasts, fireballs' },
  { id: 'creatures', label: 'Creatures', hint: 'Roars, growls and death cries' },
  { id: 'interface', label: 'Pickups & Gates', hint: 'Upgrades, recruits, gate chimes' },
];
const DEFAULT_VOL: Record<Category, number> = { master: 0.9, music: 0.5, weapons: 0.6, impacts: 0.8, creatures: 0.75, interface: 0.8 };

const SFX = {
  pistol: ['pistol.wav', 'weapons'], shot: ['shot1.wav', 'weapons'], shotgun: ['shotgun.wav', 'weapons'], lazer: ['lazer.wav', 'weapons'], blaster: ['blaster.mp3', 'weapons'],
  explosion: ['explosion.mp3', 'impacts'], explode: ['explode1.wav', 'impacts'], bossHit: ['boss_hit.wav', 'impacts'], bigBoom: ['sentry_explode.wav', 'impacts'], sword: ['sword.mp3', 'impacts'],
  death: ['alien_death1.wav', 'creatures'], growl: ['growl1.mp3', 'creatures'], roar: ['growl10.mp3', 'creatures'], playerDeath: ['player_death.wav', 'creatures'],
  pickup: ['pickup.wav', 'interface'],
} as const satisfies Record<string, readonly [string, Exclude<Category, 'master' | 'music'>]>;
export type SfxName = keyof typeof SFX;

const SHOT_FOR: Record<SoundStyle, SfxName> = {
  light: 'pistol', heavy: 'shot', shotgun: 'shotgun', cannon: 'shotgun', laser: 'lazer', plasma: 'blaster', beam: 'lazer',
};

export function loadVolumes(): Record<Category, number> {
  try { return { ...DEFAULT_VOL, ...JSON.parse(localStorage.getItem('bb-volumes') ?? '{}') }; } catch { return { ...DEFAULT_VOL }; }
}

/** Recorded samples through per-category Web Audio buses, with voice limiting and pitch variation. */
export class AudioManager {
  ctx: AudioContext | null = null;
  master!: GainNode;
  buses = new Map<Category, GainNode>();
  buffers = new Map<SfxName, AudioBuffer>();
  lastPlayed = new Map<string, number>();
  voices = 0;
  volumes = loadVolumes();
  muted = typeof localStorage !== 'undefined' && localStorage.getItem('bb-muted') === '1';
  music: Record<'menu' | 'battle', HTMLAudioElement> | null = null;
  current: 'menu' | 'battle' | null = null;
  fade = 1;
  private loading: Promise<void> | null = null;

  init() { return (this.loading ??= this.setup()); }

  private async setup() {
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp).connect(this.ctx.destination);
    for (const c of ['weapons', 'impacts', 'creatures', 'interface'] as Category[]) {
      const g = this.ctx.createGain(); g.connect(this.master); this.buses.set(c, g);
    }
    this.music = { menu: new Audio('/assets/music/menu.mp3'), battle: new Audio('/assets/music/battle.mp3') };
    for (const m of Object.values(this.music)) { m.loop = true; m.volume = 0; m.preload = 'auto'; }
    this.applyVolumes();
    await Promise.all((Object.entries(SFX) as [SfxName, readonly [string, Category]][]).map(async ([k, [f]]) => {
      try {
        const res = await fetch(`/assets/sfx/${f}`);
        this.buffers.set(k, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
      } catch { /* a missing sample stays silent */ }
    }));
  }

  async resume() { await this.init(); if (this.ctx?.state === 'suspended') await this.ctx.resume(); }

  setVolume(c: Category, v: number) {
    this.volumes[c] = v;
    localStorage.setItem('bb-volumes', JSON.stringify(this.volumes));
    this.applyVolumes();
  }

  private musicLevel() { return this.muted ? 0 : this.volumes.master * this.volumes.music; }

  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.muted ? 0 : this.volumes.master;
    for (const [c, g] of this.buses) g.gain.value = this.volumes[c];
    if (this.music && this.current) this.music[this.current].volume = this.musicLevel() * this.fade;
  }

  play(name: SfxName, { volume = 1, rate = 1, jitter = 0.08, throttle = 0.04 } = {}) {
    if (!this.ctx || this.muted) return;
    const buf = this.buffers.get(name); if (!buf) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -1) < throttle || this.voices > 24) return;
    this.lastPlayed.set(name, now);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * jitter);
    const g = this.ctx.createGain(); g.gain.value = volume;
    src.connect(g).connect(this.buses.get(SFX[name][1])!);
    this.voices++; src.onended = () => { this.voices--; };
    src.start();
  }

  shot(style: SoundStyle, tier: number) {
    const rate = style === 'beam' ? 0.8 : style === 'cannon' ? 0.7 : 1 + tier * 0.004;
    this.play(SHOT_FOR[style], { volume: style === 'cannon' ? 0.7 : 0.45, rate, throttle: 0.07 });
  }

  setMusic(track: 'menu' | 'battle' | null) {
    if (!this.music || track === this.current) return;
    const prev = this.current ? this.music[this.current] : null;
    this.current = track;
    const next = track ? this.music[track] : null;
    if (next) { next.currentTime = 0; void next.play().catch(() => {}); }
    let t = 0;
    const id = setInterval(() => {
      t = Math.min(1, t + 0.05); this.fade = t;
      const lvl = this.musicLevel();
      if (prev) prev.volume = lvl * (1 - t);
      if (next) next.volume = lvl * t;
      if (t >= 1) { clearInterval(id); prev?.pause(); }
    }, 60);
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('bb-muted', this.muted ? '1' : '0');
    this.applyVolumes();
    if (this.music) for (const m of Object.values(this.music)) m.volume = m === (this.current && this.music[this.current]) ? this.musicLevel() : 0;
    return this.muted;
  }

  suspend(paused: boolean) {
    if (!this.ctx) return;
    void (paused ? this.ctx.suspend() : this.ctx.resume());
    if (this.music && this.current) void (paused ? this.music[this.current].pause() : this.music[this.current].play().catch(() => {}));
  }
}
