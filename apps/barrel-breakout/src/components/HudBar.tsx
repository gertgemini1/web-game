import { Pause, Star, Users, Volume2, VolumeX, Skull } from 'lucide-react';
import type { Hud } from '../game/engine';

export function HudBar({ hud, muted, onMute, onPause }: { hud: Hud; muted: boolean; onMute: () => void; onPause: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 p-3 sm:p-5">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-start justify-between gap-2">
        <div className="flex gap-2">
          <Stat icon={<Star className="h-4 w-4 text-accent" />} label="Score" value={hud.score.toLocaleString()} />
          <Stat icon={<Users className="h-4 w-4 text-chart-3" />} label="Squad" value={String(hud.squad)} sub={hud.fusion !== 'Standard' ? hud.fusion : undefined} />
        </div>
        <div className="flex gap-2">
          <div className="hud-panel hidden px-3 py-2 md:block">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Stage {hud.stage}</div>
            <div className="font-display text-sm uppercase tracking-wide text-accent">{hud.biome}</div>
          </div>
          <div className="hud-panel flex min-w-0 items-center gap-2 px-3 py-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: hud.weaponCss, boxShadow: `0 0 10px ${hud.weaponCss}` }} />
            <div className="min-w-0 leading-tight">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Tier {hud.tier}/32</div>
              <div className="font-display truncate text-sm uppercase tracking-wide">{hud.weapon}</div>
            </div>
          </div>
          <IconBtn label={muted ? 'Unmute' : 'Mute'} onClick={onMute}>{muted ? <VolumeX className="h-5 w-5 text-destructive" /> : <Volume2 className="h-5 w-5" />}</IconBtn>
          <IconBtn label="Pause" onClick={onPause}><Pause className="h-5 w-5" /></IconBtn>
        </div>
      </div>
      <div className="mx-auto w-full max-w-md px-2">
        {hud.bossHp !== null ? (
          <>
            <div className="mb-1 flex items-center justify-center gap-2 font-display text-xs uppercase tracking-[0.25em] text-destructive drop-shadow">
              <Skull className="h-4 w-4" /> Archdemon Malgoroth
            </div>
            <Bar value={hud.bossHp} className="from-destructive to-primary" />
          </>
        ) : (
          <>
            <Bar value={hud.progress} className="from-accent to-primary" />
            <div className="mt-1 text-center text-[11px] font-semibold uppercase tracking-widest text-foreground drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {Math.floor(hud.progress * 100)}% to the Archdemon
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="hud-panel flex items-center gap-2 px-3 py-2">
      {icon}
      <div className="leading-tight">
        <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</div>
        <div className="font-display text-lg tabular-nums">{value}</div>
        {sub && <div className="text-[9px] font-bold uppercase tracking-wider text-chart-4">{sub}</div>}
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
