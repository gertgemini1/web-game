import { motion } from 'framer-motion';
import { Heart, Pause, Settings, Zap, Swords } from 'lucide-react';
import type { DuelHud as DuelState, Upgrade } from '../game/engine';

export function DuelHud({ duel, weapon, weaponCss, onPause, onOptions, onDash }: {
  duel: DuelState; weapon: string; weaponCss: string; onPause: () => void; onOptions: () => void; onDash: () => void;
}) {
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 sm:p-5">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-start justify-between gap-2">
          <div className="hud-panel min-w-0 flex-1 px-3 py-2 sm:max-w-xs">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              <span className="flex items-center gap-1"><Heart className="h-3 w-3 text-destructive" /> You</span>
              <span className="tabular-nums">{Math.ceil(duel.hp)} / {duel.maxHp}</span>
            </div>
            <Bar value={duel.hp / duel.maxHp} className="from-destructive to-chart-3" />
            <div className="mt-1.5 flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: weaponCss, boxShadow: `0 0 8px ${weaponCss}` }} />
              <span className="font-display truncate text-xs uppercase tracking-wide">{weapon}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <div className="hud-panel flex items-center gap-2 px-3 py-2">
              <Swords className="h-4 w-4 text-accent" />
              <div className="font-display text-lg uppercase">Round {duel.round}</div>
            </div>
            <IconBtn label="Options" onClick={onOptions}><Settings className="h-5 w-5" /></IconBtn>
            <IconBtn label="Pause" onClick={onPause}><Pause className="h-5 w-5" /></IconBtn>
          </div>
        </div>
        <div className="mx-auto mt-2 flex w-full max-w-md flex-col gap-1.5 px-2">
          {duel.foes.map((f, i) => (
            <div key={i} className={i === 0 ? '' : 'mx-auto w-2/3'}>
              <div className="mb-0.5 truncate text-center font-display text-[11px] uppercase tracking-[0.2em] drop-shadow" style={{ color: f.glow }}>{f.name}</div>
              <Bar value={f.hp} className="from-destructive to-primary" />
            </div>
          ))}
        </div>
      </div>
      <button type="button" onPointerDown={e => { e.stopPropagation(); onDash(); }} aria-label="Dash"
        className="hud-panel absolute bottom-6 right-6 z-20 flex h-20 w-20 flex-col items-center justify-center rounded-full transition active:scale-95">
        <Zap className={`h-7 w-7 ${duel.dash >= 1 ? 'text-accent' : 'text-muted-foreground'}`} />
        <span className="text-[10px] font-bold uppercase tracking-widest">{duel.dash >= 1 ? 'Dash' : `${Math.round(duel.dash * 100)}%`}</span>
      </button>
    </>
  );
}

export function UpgradeScreen({ round, choices, onPick }: { round: number; choices: Upgrade[]; onPick: (id: string) => void }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl text-center">
        <div className="text-xs font-bold uppercase tracking-[0.3em] text-accent">Round {round} won</div>
        <h2 className="font-display mt-1 text-4xl font-bold uppercase tracking-wide">Choose an upgrade</h2>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {choices.map((c, i) => (
            <motion.button key={c.id} type="button" onClick={() => onPick(c.id)} initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08 * i }}
              className="hud-panel p-5 text-left transition hover:-translate-y-1 hover:border-primary hover:bg-primary/15">
              <div className="font-display text-xl uppercase leading-tight">{c.title}</div>
              <div className="mt-1 text-sm text-muted-foreground">{c.sub}</div>
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="hud-panel pointer-events-auto flex h-11 w-11 items-center justify-center transition hover:bg-white/15">
      {children}
    </button>
  );
}

function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="hud-panel mt-1 h-3 w-full overflow-hidden rounded-full p-0.5">
      <div className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-150 ${className}`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}
