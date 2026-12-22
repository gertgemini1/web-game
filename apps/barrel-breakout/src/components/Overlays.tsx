import { motion } from 'framer-motion';
import { Play, RotateCcw, ChevronRight, Trophy, Settings, Swords, Home } from 'lucide-react';

export interface EndInfo { victory: boolean; score: number; squad: number; weapon: string; best: number; stage: number; mode: 'run' | 'duel' }

const Shell = ({ children, dim = true }: { children: React.ReactNode; dim?: boolean }) => (
  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
    className={`absolute inset-0 z-30 flex items-center justify-center p-6 text-center ${dim ? 'bg-black/55 backdrop-blur-sm' : 'bg-gradient-to-b from-black/30 via-transparent to-black/80'}`}>
    {children}
  </motion.div>
);

export function LoadingScreen({ progress, error }: { progress: number; error: string | null }) {
  return (
    <Shell>
      <div className="w-full max-w-xs">
        <div className="font-display text-3xl font-bold uppercase tracking-[0.2em]">Barrel <span className="text-primary">Breakout</span></div>
        {error ? <p className="mt-6 text-sm text-destructive">{error}</p> : (
          <>
            <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-gradient-to-r from-accent to-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Forging the battlefield… {Math.round(progress * 100)}%</p>
          </>
        )}
      </div>
    </Shell>
  );
}

export function StartScreen({ best, onPlay, onDuel, onOptions }: { best: number; onPlay: () => void; onDuel: () => void; onOptions: () => void }) {
  return (
    <Shell dim={false}>
      <div className="flex max-w-xl flex-col items-center">
        <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 }}
          className="mb-4 rounded-full border border-accent/40 bg-black/50 px-4 py-1 text-xs font-bold uppercase tracking-[0.3em] text-accent backdrop-blur">
          Squad Lane Shooter
        </motion.div>
        <motion.h1 initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}
          className="font-display text-6xl font-bold uppercase leading-[0.9] tracking-tight drop-shadow-[0_8px_24px_rgba(0,0,0,0.8)] sm:text-8xl">
          Barrel<br /><span className="bg-gradient-to-b from-accent to-primary bg-clip-text text-transparent">Breakout</span>
        </motion.h1>
        <p className="mt-5 max-w-md text-sm font-medium text-foreground/90 drop-shadow sm:text-base">
          Drag, or use <Kbd>A</Kbd>/<Kbd>D</Kbd> or <Kbd>◀</Kbd>/<Kbd>▶</Kbd> to steer. Every 8 soldiers forge a stronger rank. Pick your route at each fork, and slay the Archdemon. <Kbd>Esc</Kbd> pauses.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={onPlay} className="btn-forge flex items-center gap-3"><Play className="h-5 w-5 fill-current" /> Deploy</button>
          <button type="button" onClick={onDuel} className="flex items-center gap-3 rounded-xl border border-accent/50 bg-black/50 px-6 py-4 font-display text-xl font-bold uppercase tracking-widest text-accent backdrop-blur transition hover:bg-accent/15"><Swords className="h-5 w-5" /> 1v1 Deathmatch</button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground drop-shadow">Deathmatch: <Kbd>WASD</Kbd> move · <Kbd>Mouse</Kbd> aim · <Kbd>LMB</Kbd> fire · <Kbd>RMB</Kbd> jump · <Kbd>Space</Kbd> dash</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {best > 0 && <span className="flex items-center gap-1.5 text-accent"><Trophy className="h-4 w-4" /> Best {best.toLocaleString()}</span>}
          <button type="button" onClick={onOptions} className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 hover:bg-white/10"><Settings className="h-4 w-4" /> Options</button>
        </div>
      </div>
    </Shell>
  );
}

const Kbd = ({ children }: { children: React.ReactNode }) => <span className="rounded bg-white/20 px-1.5 py-0.5 font-bold">{children}</span>;

export function PauseScreen({ onResume, onOptions }: { onResume: () => void; onOptions: () => void }) {
  return (
    <Shell>
      <div>
        <div className="font-display text-5xl font-bold uppercase tracking-widest">Paused</div>
        <button type="button" onClick={onResume} className="btn-forge mt-8 flex items-center gap-3"><Play className="h-5 w-5 fill-current" /> Resume</button>
        <button type="button" onClick={onOptions} className="mx-auto mt-4 flex items-center gap-1.5 rounded-lg border border-white/15 px-4 py-2 text-xs font-bold uppercase tracking-widest hover:bg-white/10"><Settings className="h-4 w-4" /> Options</button>
      </div>
    </Shell>
  );
}

export function EndScreen({ info, onRetry, onNext, onMenu }: { info: EndInfo; onRetry: () => void; onNext: () => void; onMenu: () => void }) {
  if (info.mode === 'duel') return (
    <Shell>
      <motion.div initial={{ scale: 0.92, y: 16 }} animate={{ scale: 1, y: 0 }} className="hud-panel w-full max-w-sm p-7">
        <div className="mb-2 inline-block rounded-full bg-destructive/20 px-4 py-1 text-xs font-bold uppercase tracking-widest text-destructive">Fallen in the arena</div>
        <h2 className="font-display text-4xl font-bold uppercase tracking-wide">Round {info.stage}</h2>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Tile label="Rounds won" value={String(info.squad)} className="text-chart-3" />
          <Tile label="Best round" value={String(info.best)} className="text-accent" />
        </div>
        <div className="mt-3 rounded-xl bg-white/5 p-2.5 text-xs font-bold uppercase tracking-wider text-chart-4">Weapon: <span className="text-foreground">{info.weapon}</span></div>
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onRetry} className="btn-forge flex w-full items-center justify-center gap-2 px-4 py-3 text-base"><RotateCcw className="h-4 w-4" /> Rematch</button>
          <button type="button" onClick={onMenu} aria-label="Main menu" className="flex items-center justify-center rounded-xl border border-white/15 px-4 hover:bg-white/10"><Home className="h-4 w-4" /></button>
        </div>
      </motion.div>
    </Shell>
  );
  return (
    <Shell>
      <motion.div initial={{ scale: 0.92, y: 16 }} animate={{ scale: 1, y: 0 }} className="hud-panel w-full max-w-sm p-7">
        <div className={`mb-2 inline-block rounded-full px-4 py-1 text-xs font-bold uppercase tracking-widest ${info.victory ? 'bg-chart-3/20 text-chart-3' : 'bg-destructive/20 text-destructive'}`}>
          {info.victory ? 'Archdemon Slain' : 'Squad Overrun'}
        </div>
        <h2 className="font-display text-4xl font-bold uppercase tracking-wide">{info.victory ? `Stage ${info.stage} Clear` : 'Defeated'}</h2>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Tile label="Score" value={info.score.toLocaleString()} className="text-accent" />
          <Tile label="Squad" value={String(info.squad)} className="text-chart-3" />
        </div>
        <div className="mt-3 rounded-xl bg-white/5 p-2.5 text-xs font-bold uppercase tracking-wider text-chart-4">Top weapon: <span className="text-foreground">{info.weapon}</span></div>
        <div className="mt-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Best {info.best.toLocaleString()}</div>
        <div className="mt-5 flex gap-2">
          {info.victory && <button type="button" onClick={onNext} className="btn-forge flex w-full items-center justify-center gap-1 px-4 py-3 text-base">Next <ChevronRight className="h-5 w-5" /></button>}
          <button type="button" onClick={onRetry} aria-label="Play again" className={`${info.victory ? 'rounded-xl border border-white/15 px-4 font-display font-bold uppercase tracking-widest hover:bg-white/10' : 'btn-forge w-full px-4 py-3 text-base'} flex items-center justify-center gap-2`}>
            <RotateCcw className="h-4 w-4" /> {info.victory ? '' : 'Play Again'}
          </button>
          <button type="button" onClick={onMenu} aria-label="Main menu" className="flex items-center justify-center rounded-xl border border-white/15 px-4 hover:bg-white/10"><Home className="h-4 w-4" /></button>
        </div>
      </motion.div>
    </Shell>
  );
}

const Tile = ({ label, value, className }: { label: string; value: string; className: string }) => (
  <div className="rounded-xl bg-white/5 p-3">
    <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</div>
    <div className={`font-display mt-0.5 text-2xl tabular-nums ${className}`}>{value}</div>
  </div>
);
