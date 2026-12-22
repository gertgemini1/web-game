import type { SoundStyle } from './data';

const SFX = {
  pistol: 'pistol.wav', shot: 'shot1.wav', shotgun: 'shotgun.wav', lazer: 'lazer.wav', blaster: 'blaster.mp3',
  explosion: 'explosion.mp3', explode: 'explode1.wav', bossHit: 'boss_hit.wav', death: 'alien_death1.wav',
  sword: 'sword.mp3', pickup: 'pickup.wav', playerDeath: 'player_death.wav', bigBoom: 'sentry_explode.wav',
  growl: 'growl1.mp3', roar: 'growl10.mp3',
} as const;
export type SfxName = keyof typeof SFX;

const SHOT_FOR: Record<SoundStyle, SfxName> = {
  light: 'pistol', heavy: 'shot', shotgun: 'shotgun', cannon: 'shotgun', laser: 'lazer', plasma: 'blaster', beam: 'lazer',
};

/** Real recorded samples through Web Audio, with voice limiting, per-sound throttling and pitch variation. */
export class AudioManager {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfxBus!: GainNode;
  buffers = new Map<SfxName, AudioBuffer>();
  lastPlayed = new Map<string, number>();
  voices = 0;
  muted = typeof localStorage !== 'undefined' && localStorage.getItem('bb-muted') === '1';
  music: Record<'menu' | 'battle', HTMLAudioElement> | null = null;
  current: 'menu' | 'battle' | null = null;

  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp).connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 0.55; this.sfxBus.connect(this.master);
    this.music = { menu: new Audio('/assets/music/menu.mp3'), battle: new Audio('/assets/music/battle.mp3') };
    for (const m of Object.values(this.music)) { m.loop = true; m.volume = 0; m.muted = this.muted; }
    await Promise.all((Object.entries(SFX) as [SfxName, string][]).map(async ([k, f]) => {
      try {
        const res = await fetch(`/assets/sfx/${f}`);
        this.buffers.set(k, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
      } catch { /* a missing sample just stays silent */ }
    }));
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
    src.connect(g).connect(this.sfxBus);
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
      t = Math.min(1, t + 0.05);
      if (prev) prev.volume = 0.45 * (1 - t);
      if (next) next.volume = 0.45 * t;
      if (t >= 1) { clearInterval(id); prev?.pause(); }
    }, 60);
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('bb-muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
    if (this.music) for (const m of Object.values(this.music)) m.muted = this.muted;
    return this.muted;
  }

  suspend(paused: boolean) {
    if (!this.ctx) return;
    void (paused ? this.ctx.suspend() : this.ctx.resume());
    if (this.music && this.current) void (paused ? this.music[this.current].pause() : this.music[this.current].play().catch(() => {}));
  }
}
