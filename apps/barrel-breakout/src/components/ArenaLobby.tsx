import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Coins, Lock, Map as MapIcon, ShoppingCart, Swords, X } from 'lucide-react';
import { ARENA_MAPS } from '../game/arenaLevel';
import { WEAPONS } from '../game/data';
import { arenaDps, priceOf, saveProfile, type Profile } from '../game/profile';

export function ArenaLobby({ profile, setProfile, onStart, onBack }: {
  profile: Profile; setProfile: (p: Profile) => void; onStart: (mapId: string) => void; onBack: () => void;
}) {
  const [mapId, setMapId] = useState(() => localStorage.getItem('bb-arena-map') ?? ARENA_MAPS[0].id);
  const [shop, setShop] = useState(false);
  const eq = WEAPONS[profile.equipped];
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:p-8">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={onBack} className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Main menu</button>
          <div className="hud-panel flex items-center gap-2 px-3 py-1.5 font-display text-lg text-accent"><Coins className="h-4 w-4" /> {profile.credits.toLocaleString()}</div>
        </div>
        <h1 className="mt-4 font-display text-5xl uppercase leading-none sm:text-6xl">1v1 <span className="text-primary">Deathmatch</span></h1>
        <p className="mt-2 text-sm text-muted-foreground">First to 10 frags. Big open maps full of cover, weapon crates, upgrades, armor, Quad Damage and Haste. Mouse and keyboard required.</p>

        <div className="mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><MapIcon className="h-4 w-4" /> Choose a map</div>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {ARENA_MAPS.map(m => (
            <button key={m.id} type="button" onClick={() => { setMapId(m.id); localStorage.setItem('bb-arena-map', m.id); }}
              className={`hud-panel p-4 text-left transition ${mapId === m.id ? 'ring-2 ring-primary' : 'hover:bg-white/5'}`}>
              <div className="flex items-center justify-between"><span className="font-display text-xl uppercase">{m.name}</span>{mapId === m.id && <Check className="h-4 w-4 text-primary" />}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{m.sub} · {m.size}m across</div>
            </button>
          ))}
        </div>

        <div className="mt-6 hud-panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Spawn weapon</div>
            <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: eq.css, boxShadow: `0 0 8px ${eq.css}` }} /><span className="truncate font-display text-xl uppercase">{eq.name}</span></div>
            <div className="text-xs text-muted-foreground">{Math.round(arenaDps(profile.equipped))} DPS · {profile.owned.length} of {WEAPONS.length} owned · {profile.wins} wins</div>
          </div>
          <button type="button" onClick={() => setShop(true)} className="flex items-center gap-2 rounded-xl border border-accent/50 bg-black/40 px-4 py-2.5 font-display uppercase tracking-widest text-accent hover:bg-accent/15"><ShoppingCart className="h-4 w-4" /> Armory</button>
        </div>

        <button type="button" onClick={() => onStart(mapId)} className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl bg-primary px-6 py-4 font-display text-2xl uppercase tracking-widest text-primary-foreground hover:brightness-110">
          <Swords className="h-6 w-6" /> Enter the arena
        </button>
        <p className="mt-3 text-center text-xs text-muted-foreground">WASD move · Mouse aim · Left click fire · Right click jump · Space dash · Esc pause. Difficulty and character are in Options.</p>
      </div>
      {shop && <Shop profile={profile} setProfile={setProfile} onClose={() => setShop(false)} />}
    </div>
  );
}

const FAMILIES = [...new Set(WEAPONS.map(w => w.family))];

function Shop({ profile, setProfile, onClose }: { profile: Profile; setProfile: (p: Profile) => void; onClose: () => void }) {
  const [family, setFamily] = useState<string>('All');
  const list = useMemo(() => WEAPONS.map((w, i) => ({ w, i })).filter(({ w, i }) => family === 'All' || (family === 'Owned' ? profile.owned.includes(i) : w.family === family)), [family, profile.owned]);
  const maxDps = arenaDps(WEAPONS.length - 1);
  const update = (p: Profile) => { saveProfile(p); setProfile(p); };
  const buy = (i: number) => { if (profile.credits < priceOf(i)) return; update({ ...profile, credits: profile.credits - priceOf(i), owned: [...profile.owned, i], equipped: i }); };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur sm:p-6">
      <div className="flex max-h-full w-full max-w-4xl flex-col rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between gap-3 border-b border-border p-4">
          <div><div className="font-display text-3xl uppercase">Armory</div><div className="text-xs text-muted-foreground">Buy and equip the weapon you spawn with. Win matches to unlock more for free.</div></div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-display text-lg text-accent"><Coins className="h-4 w-4" /> {profile.credits.toLocaleString()}</span>
            <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-2 hover:bg-white/10"><X className="h-5 w-5" /></button>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto border-b border-border p-3">
          {['All', 'Owned', ...FAMILIES].map(f => (
            <button key={f} type="button" onClick={() => setFamily(f)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${family === f ? 'bg-primary text-primary-foreground' : 'bg-white/5 text-muted-foreground hover:bg-white/10'}`}>{f}</button>
          ))}
        </div>
        <div className="grid gap-2 overflow-y-auto p-3 sm:grid-cols-2">
          {list.map(({ w, i }) => {
            const owned = profile.owned.includes(i), eq = profile.equipped === i, price = priceOf(i), dps = arenaDps(i);
            return (
              <div key={i} className={`flex items-center gap-3 rounded-xl border p-3 ${eq ? 'border-primary bg-primary/10' : 'border-border bg-black/20'}`}>
                <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: w.css, boxShadow: `0 0 10px ${w.css}` }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-base uppercase">{w.name}</div>
                  <div className="text-[11px] text-muted-foreground">{Math.round(dps)} DPS · {w.shots > 1 ? `${w.shots} rounds · ` : ''}{w.path === 'straight' ? (w.splash ? 'explosive' : 'direct') : w.path}{w.pierce ? ' · piercing' : ''}</div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-gradient-to-r from-accent to-primary" style={{ width: `${(dps / maxDps) * 100}%` }} /></div>
                </div>
                {eq ? <span className="text-xs font-semibold uppercase text-primary">Equipped</span>
                  : owned ? <button type="button" onClick={() => update({ ...profile, equipped: i })} className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold uppercase hover:bg-white/10">Equip</button>
                    : <button type="button" disabled={profile.credits < price} onClick={() => buy(i)} className="flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground disabled:bg-white/10 disabled:text-muted-foreground">
                      {profile.credits < price ? <Lock className="h-3 w-3" /> : <Coins className="h-3 w-3" />}{price.toLocaleString()}</button>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
