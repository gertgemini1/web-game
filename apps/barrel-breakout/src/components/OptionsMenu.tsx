import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Volume2, VolumeX, MonitorCog, Skull, User } from 'lucide-react';
import { DIFFICULTIES, HEROES, type Difficulty } from '../game/data';
import type { Game } from '../game/engine';
import { Slider } from '@project/components/ui/slider';
import { CATEGORIES, type AudioManager, type Category } from '../game/audio';

type Quality = 'high' | 'low';

export function OptionsMenu({ game, audio, quality, onQuality, onClose }: {
  game: Game; audio: AudioManager; quality: Quality; onQuality: (q: Quality) => void; onClose: () => void;
}) {
  const [vol, setVol] = useState(() => ({ ...audio.volumes }));
  const [muted, setMuted] = useState(audio.muted);
  const [diff, setDiff] = useState<Difficulty>(game.difficulty);
  const [hero, setHero] = useState(game.heroIdx);
  const change = (c: Category, v: number) => { audio.setVolume(c, v); setVol(prev => ({ ...prev, [c]: v })); };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <motion.div initial={{ y: 20, scale: 0.96 }} animate={{ y: 0, scale: 1 }} className="hud-panel max-h-[90vh] w-full max-w-lg overflow-y-auto p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-3xl font-bold uppercase tracking-widest">Options</h2>
          <button type="button" aria-label="Close options" onClick={onClose} className="rounded-lg p-2 hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>

        <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-accent"><Skull className="h-4 w-4" /> Difficulty</h3>
        <div className="grid grid-cols-2 gap-2">
          {DIFFICULTIES.map(d => (
            <button key={d.id} type="button" onClick={() => { game.setDifficulty(d.id); setDiff(d.id); }}
              className={`rounded-xl border p-3 text-left transition ${d.id === diff ? 'border-primary bg-primary/15' : 'border-white/10 hover:bg-white/5'}`}>
              <div className="font-display text-lg uppercase tracking-wide">{d.label}</div>
              <div className="text-xs text-muted-foreground">{d.hint}</div>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Threat level {game.skill.toFixed(1)}: the enemy learns. Win easily and they dodge, flank and return fire; struggle and they ease off. Applies from the next stage or round.</p>

        <h3 className="mb-3 mt-7 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-accent"><User className="h-4 w-4" /> Your character</h3>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {HEROES.map((h, i) => (
            <button key={h.name} type="button" onClick={() => { game.setHero(i); setHero(i); }} title={`${h.name}, ${h.title}`}
              className={`min-w-0 rounded-xl border p-2 text-center transition ${i === hero ? 'border-primary bg-primary/15' : 'border-white/10 hover:bg-white/5'}`}>
              <div className="mx-auto h-7 w-7 rounded-full border-2" style={{ background: h.tint, borderColor: h.accent, boxShadow: `0 0 8px ${h.accent}` }} />
              <div className="mt-1 truncate font-display text-xs uppercase">{h.name}</div>
              <div className="truncate text-[9px] text-muted-foreground">{h.title}</div>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">You lead the squad and fight duels as this character. New recruits arrive wearing all 20 looks.</p>

        <div className="mb-3 mt-7 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-accent">Audio</h3>
          <button type="button" onClick={() => setMuted(audio.toggleMute())}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold uppercase tracking-widest hover:bg-white/10">
            {muted ? <VolumeX className="h-4 w-4 text-destructive" /> : <Volume2 className="h-4 w-4" />} {muted ? 'Muted' : 'Sound on'}
          </button>
        </div>
        <div className="space-y-4">
          {CATEGORIES.map(c => (
            <div key={c.id} className={muted ? 'opacity-50' : ''}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{c.label}</div>
                  <div className="truncate text-xs text-muted-foreground">{c.hint}</div>
                </div>
                <div className="font-display w-10 shrink-0 text-right tabular-nums text-accent">{Math.round(vol[c.id] * 100)}</div>
              </div>
              <Slider value={[vol[c.id] * 100]} max={100} step={1} onValueChange={([v]) => change(c.id, v / 100)} aria-label={`${c.label} volume`} />
            </div>
          ))}
        </div>

        <h3 className="mb-3 mt-7 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-accent"><MonitorCog className="h-4 w-4" /> Graphics</h3>
        <div className="grid grid-cols-2 gap-2">
          {([['high', 'Ultra', 'Full resolution, 4× anti-aliasing, dense grass, sharp shadows'], ['low', 'Performance', 'For phones and older laptops']] as const).map(([q, label, hint]) => (
            <button key={q} type="button" onClick={() => q !== quality && onQuality(q)}
              className={`rounded-xl border p-3 text-left transition ${q === quality ? 'border-primary bg-primary/15' : 'border-white/10 hover:bg-white/5'}`}>
              <div className="font-display text-lg uppercase tracking-wide">{label}</div>
              <div className="text-xs text-muted-foreground">{hint}</div>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Resolution also adapts automatically during heavy fights to keep the frame rate smooth.</p>
      </motion.div>
    </motion.div>
  );
}
