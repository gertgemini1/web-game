import { Pause, Settings, Star, Skull, Route as RouteIcon } from 'lucide-react';
import type { Hud } from '../game/engine';
import { RANKS } from '../game/data';

const RANK_STYLE = ['text-foreground', 'text-accent', 'text-chart-4', 'text-primary'];

export function HudBar({ hud, onPause, onOptions }: { hud: Hud; onPause: () => void; onOptions: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 p-3 sm:p-5">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <div className="hud-panel flex items-center gap-2 px-3 py-2">
            <Star className="h-4 w-4 text-accent" />
            <div className="leading-tight">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Score</div>
              <div className="font-display text-lg tabular-nums">{hud.score.toLocaleString()}</div>
            </div>
          </div>
          <div className="hud-panel px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Squad · {hud.squad}</div>
            <div className="mt-0.5 flex gap-2.5">
              {RANKS.map((r, i) => (hud.ranks[i] > 0 || i === 0) && (
                <div key={r.name} className="leading-none" title={`${r.name}: worth ${r.value}`}>
                  <span className={`font-display text-lg tabular-nums ${RANK_STYLE[i]}`}>{hud.ranks[i]}</span>
                  <span className="ml-1 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{r.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <div className="hud-panel hidden px-3 py-2 md:block">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Stage {hud.stage}</div>
            <div className="font-display text-sm uppercase tracking-wide text-accent">{hud.biome}</div>
          </div>
          <div className="hud-panel flex min-w-0 items-center gap-2 px-3 py-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: hud.weaponCss, boxShadow: `0 0 10px ${hud.weaponCss}` }} />
            <div className="min-w-0 leading-tight">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Weapon {hud.tier}/120</div>
              <div className="font-display max-w-[9rem] truncate text-sm uppercase tracking-wide">{hud.weapon}</div>
            </div>
          </div>
          <IconBtn label="Options" onClick={onOptions}><Settings className="h-5 w-5" /></IconBtn>
          <IconBtn label="Pause" onClick={onPause}><Pause className="h-5 w-5" /></IconBtn>
        </div>
      </div>
      <div className="mx-auto w-full max-w-md px-2">
        {hud.bossHp !== null ? (
          <>
            <div className="mb-1 flex items-center justify-center gap-2 font-display text-xs uppercase tracking-[0.25em] text-destructive drop-shadow"><Skull className="h-4 w-4" /> Archdemon Malgoroth</div>
            <Bar value={hud.bossHp} className="from-destructive to-primary" />
          </>
        ) : (
          <>
            <Bar value={hud.progress} className="from-accent to-primary" />
            <div className="mt-1 flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-foreground drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {Math.floor(hud.progress * 100)}% to the Archdemon
              {hud.route !== 'normal' && (
                <span className={`flex items-center gap-1 ${hud.route === 'gauntlet' ? 'text-destructive' : 'text-chart-3'}`}>
                  <RouteIcon className="h-3 w-3" /> {hud.route === 'gauntlet' ? 'Gauntlet' : 'Supply Road'}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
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
    <div className="hud-panel h-3 w-full overflow-hidden rounded-full p-0.5">
      <div className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-150 ${className}`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}
