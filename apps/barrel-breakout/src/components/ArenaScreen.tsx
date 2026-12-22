import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Coins, Gift, LogOut, MousePointer2, RotateCcw, Trophy, Zap } from 'lucide-react';
import { Arena, type ArenaHud, type ArenaResult } from '../game/arena';
import type { Game } from '../game/engine';
import { WEAPONS } from '../game/data';

type Feed = { id: number; text: string; tone: 'good' | 'bad' | 'info' };

export function ArenaScreen({ game, mapId, onExit }: { game: Game; mapId: string; onExit: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const arenaRef = useRef<Arena | null>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hud, setHud] = useState<ArenaHud | null>(null);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [result, setResult] = useState<ArenaResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    setReady(false); setResult(null); setHud(null); setFeed([]); setLocked(false);
    const a = new Arena(canvasRef.current!, game, mapId, e => {
      if (e.type === 'loading') setProgress(e.progress);
      else if (e.type === 'ready') setReady(true);
      else if (e.type === 'hud') setHud(e.hud);
      else if (e.type === 'lock') setLocked(e.locked);
      else if (e.type === 'end') { setResult(e.result); setLocked(false); }
      else if (e.type === 'feed') {
        const id = Date.now() + Math.random();
        setFeed(f => [...f.slice(-4), { id, text: e.text, tone: e.tone }]);
        setTimeout(() => setFeed(f => f.filter(x => x.id !== id)), 3500);
      }
    });
    arenaRef.current = a;
    a.load().catch(err => { console.error(err); setError('The arena could not load. Refresh and try again.'); });
    return () => a.dispose();
  }, [game, mapId, run]);

  return (
    <div className={`fixed inset-0 z-40 overflow-hidden bg-background select-none ${locked ? 'cursor-none' : ''}`}>
      <canvas ref={canvasRef} className="block h-full w-full" />
      {ready && hud && !result && <Hud hud={hud} />}
      <div className="pointer-events-none absolute right-3 top-20 z-20 flex flex-col items-end gap-1.5 sm:right-5">
        <AnimatePresence>
          {feed.map(f => (
            <motion.div key={f.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
              className={`hud-panel px-3 py-1 font-display text-sm uppercase tracking-wide ${f.tone === 'good' ? 'text-accent' : f.tone === 'bad' ? 'text-destructive' : 'text-foreground'}`}>
              {f.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {!ready && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-background">
          <div className="w-full max-w-xs text-center">
            <div className="font-display text-2xl uppercase tracking-[0.2em]">Building the arena</div>
            {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : (
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-gradient-to-r from-accent to-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
            )}
          </div>
        </div>
      )}
      {ready && !locked && !result && <PausePanel started={!!hud && hud.countdown < 3} arena={arenaRef.current} onQuit={onExit} />}
      {result && <ResultPanel result={result} onRematch={() => setRun(r => r + 1)} onExit={onExit} />}
    </div>
  );
}

function Hud({ hud }: { hud: ArenaHud }) {
  const hit = performance.now() - hud.hitAt < 160;
  const mm = Math.floor(hud.timeLeft / 60), ss = Math.floor(hud.timeLeft % 60).toString().padStart(2, '0');
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {hud.hurt > 0 && <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 ${120 + hud.hurt * 140}px rgba(220,30,30,${hud.hurt * 0.75})` }} />}
      {hud.quad > 0 && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 160px rgba(168,85,247,0.45)' }} />}
      {hud.hurtDir !== null && hud.hurt > 0.05 && (
        <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2" style={{ transform: `translate(-50%,-50%) rotate(${-hud.hurtDir}rad)` }}>
          <div className="absolute left-1/2 top-0 h-3 w-14 -translate-x-1/2 rounded-full bg-destructive" style={{ opacity: hud.hurt }} />
        </div>
      )}
      {/* Crosshair */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative h-8 w-8">
          {[['left-1/2 top-0 h-2.5 w-0.5 -translate-x-1/2'], ['left-1/2 bottom-0 h-2.5 w-0.5 -translate-x-1/2'], ['top-1/2 left-0 w-2.5 h-0.5 -translate-y-1/2'], ['top-1/2 right-0 w-2.5 h-0.5 -translate-y-1/2']].map(([c]) => (
            <span key={c} className={`absolute ${c} bg-white shadow-[0_0_3px_rgba(0,0,0,0.9)]`} />
          ))}
          <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: hud.weaponCss }} />
          {hit && <span className="absolute inset-[-6px] rotate-45 rounded-sm border-2 border-destructive" />}
        </div>
      </div>
      {/* Score */}
      <div className="absolute inset-x-0 top-3 flex justify-center px-3">
        <div className="hud-panel flex items-center gap-3 px-4 py-1.5 font-display uppercase">
          <span className="text-2xl text-accent tabular-nums">{hud.frags}</span>
          <div className="text-center leading-tight"><div className="text-[10px] tracking-widest text-muted-foreground">First to {hud.fragLimit}</div><div className="text-sm tabular-nums">{mm}:{ss}</div></div>
          <span className="text-2xl tabular-nums" style={{ color: hud.foeCss }}>{hud.foeFrags}</span>
        </div>
      </div>
      {hud.foeHp !== null && (
        <div className="absolute left-1/2 top-[58%] w-40 -translate-x-1/2 text-center">
          <div className="font-display text-xs uppercase tracking-widest" style={{ color: hud.foeCss }}>{hud.foeName}</div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-black/50"><div className="h-full bg-destructive" style={{ width: `${Math.min(100, hud.foeHp)}%` }} /></div>
        </div>
      )}
      {hud.countdown > 0 && <div className="absolute inset-x-0 top-[30%] text-center font-display text-7xl font-bold text-accent drop-shadow-[0_6px_20px_rgba(0,0,0,0.8)]">{Math.ceil(hud.countdown)}</div>}
      {hud.dead > 0 && (
        <div className="absolute inset-x-0 top-[34%] text-center">
          <div className="font-display text-4xl uppercase text-destructive drop-shadow">Fragged by {hud.killer}</div>
          <div className="mt-1 text-xs uppercase tracking-[0.3em] text-muted-foreground">Respawning in {Math.ceil(hud.dead)}</div>
        </div>
      )}
      <Vitals hud={hud} />
    </div>
  );
}

function Vitals({ hud }: { hud: ArenaHud }) {
  return (
    <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3 sm:p-5">
      <div className="hud-panel flex items-end gap-5 px-4 py-2">
        <Stat label="Health" value={hud.hp} className={hud.hp <= 30 ? 'text-destructive' : hud.hp > 100 ? 'text-sky-300' : 'text-foreground'} />
        <Stat label="Armor" value={hud.armor} className="text-accent" />
      </div>
      <div className="flex flex-col items-center gap-1">
        {hud.quad > 0 && <Power label="Quad" t={hud.quad} className="text-purple-300" />}
        {hud.haste > 0 && <Power label="Haste" t={hud.haste} className="text-cyan-300" />}
      </div>
      <div className="hud-panel min-w-0 max-w-[60vw] px-4 py-2 text-right">
        <div className="flex items-center justify-end gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: hud.weaponCss, boxShadow: `0 0 10px ${hud.weaponCss}` }} />
          <span className="truncate font-display text-lg uppercase">{hud.weapon}</span>
        </div>
        <div className="mt-1 flex items-center justify-end gap-3">
          <div className="flex gap-0.5">{Array.from({ length: 5 }, (_, i) => <span key={i} className={`h-1.5 w-3 rounded-sm ${i < hud.level ? 'bg-primary' : 'bg-white/15'}`} />)}</div>
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-widest text-muted-foreground"><Zap className="h-3 w-3" />
            <div className="h-1 w-14 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-accent" style={{ width: `${hud.dash * 100}%` }} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
const Stat = ({ label, value, className }: { label: string; value: number; className: string }) => (
  <div><div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</div><div className={`font-display text-4xl leading-none tabular-nums ${className}`}>{value}</div></div>
);
const Power = ({ label, t, className }: { label: string; t: number; className: string }) => (
  <div className={`hud-panel px-3 py-1 font-display text-sm uppercase tracking-widest ${className}`}>{label} {Math.ceil(t)}s</div>
);

function PausePanel({ started, arena, onQuit }: { started: boolean; arena: Arena | null; onQuit: () => void }) {
  const [sens, setSens] = useState(arena?.sens ?? 0.0022);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-6 backdrop-blur-sm">
      <div className="w-full max-w-md text-center">
        <div className="font-display text-5xl uppercase">{started ? 'Paused' : 'Deathmatch'}</div>
        <div className="mx-auto mt-5 grid max-w-sm grid-cols-2 gap-x-4 gap-y-1.5 text-left text-sm">
          {[['W A S D', 'Move'], ['Mouse', 'Aim'], ['Left click', 'Fire'], ['Right click', 'Jump'], ['Space', 'Dash'], ['Esc', 'Pause']].map(([k, v]) => (
            <div key={k} className="contents"><span className="font-display uppercase tracking-wide text-accent">{k}</span><span className="text-muted-foreground">{v}</span></div>
          ))}
        </div>
        <label className="mx-auto mt-5 block max-w-sm text-left text-xs uppercase tracking-widest text-muted-foreground">
          Mouse sensitivity
          <input type="range" min={0.0008} max={0.006} step={0.0002} value={sens} className="mt-2 w-full accent-[hsl(var(--primary))]"
            onChange={e => { const v = Number(e.target.value); setSens(v); arena?.setSensitivity(v); }} />
        </label>
        <button type="button" onClick={() => arena?.lock()} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-4 font-display text-xl uppercase tracking-widest text-primary-foreground transition hover:brightness-110">
          <MousePointer2 className="h-5 w-5" /> {started ? 'Resume' : 'Click to fight'}
        </button>
        <button type="button" onClick={onQuit} className="mt-3 inline-flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground"><LogOut className="h-4 w-4" /> Leave match</button>
        <p className="mt-4 text-[11px] text-muted-foreground">Grab weapons, upgrades, armor and power-ups around the map. Mega health waits on top of the central keep.</p>
      </div>
    </div>
  );
}

function ResultPanel({ result, onRematch, onExit }: { result: ArenaResult; onRematch: () => void; onExit: () => void }) {
  const reward = result.reward !== null ? WEAPONS[result.reward] : null;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm">
      <div className="w-full max-w-md text-center">
        <Trophy className={`mx-auto h-10 w-10 ${result.victory ? 'text-accent' : 'text-muted-foreground'}`} />
        <div className="mt-2 font-display text-5xl uppercase">{result.victory ? 'Victory' : result.draw ? 'Draw' : 'Defeated'}</div>
        <div className="mt-1 text-sm uppercase tracking-widest text-muted-foreground">{result.map} · You {result.frags} — {result.foeFrags} {result.foeName}</div>
        <div className="mt-6 flex flex-col gap-2">
          <div className="hud-panel flex items-center justify-between px-4 py-3"><span className="flex items-center gap-2 text-sm uppercase tracking-widest"><Coins className="h-4 w-4 text-accent" /> Credits earned</span><span className="font-display text-2xl text-accent">+{result.credits}</span></div>
          {reward && (
            <div className="hud-panel flex items-center justify-between px-4 py-3"><span className="flex items-center gap-2 text-sm uppercase tracking-widest"><Gift className="h-4 w-4 text-primary" /> Weapon unlocked</span>
              <span className="font-display text-lg uppercase" style={{ color: reward.css }}>{reward.name}</span></div>
          )}
        </div>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onRematch} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-display text-lg uppercase tracking-widest text-primary-foreground hover:brightness-110"><RotateCcw className="h-5 w-5" /> Rematch</button>
          <button type="button" onClick={onExit} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/20 bg-black/40 px-4 py-3 font-display text-lg uppercase tracking-widest hover:bg-white/10">Lobby &amp; Shop</button>
        </div>
      </div>
    </motion.div>
  );
}
