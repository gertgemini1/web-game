import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Game, type GameEvent, type Hud, type Upgrade } from '../game/engine';
import { DuelHud, UpgradeScreen } from './DuelHud';
import { HudBar } from './HudBar';
import { StartScreen, EndScreen, PauseScreen, LoadingScreen, type EndInfo } from './Overlays';
import { OptionsMenu } from './OptionsMenu';
import { SplashScreen } from './SplashScreen';
import { ArenaLobby } from './ArenaLobby';
import { ArenaScreen } from './ArenaScreen';
import { loadProfile } from '../game/profile';

type Quality = 'high' | 'low';
const defaultQuality = (): Quality =>
  (localStorage.getItem('bb-quality') as Quality | null) ?? (matchMedia('(pointer: coarse)').matches ? 'low' : 'high');

export function GameScreen() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [quality, setQuality] = useState<Quality>(defaultQuality);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [splash, setSplash] = useState(true);
  const [phase, setPhase] = useState<'menu' | 'playing' | 'ended' | 'lobby' | 'arena'>('menu');
  const [arenaMap, setArenaMap] = useState('quarry');
  const [profile, setProfile] = useState(loadProfile);
  const [hud, setHud] = useState<Hud | null>(null);
  const [end, setEnd] = useState<EndInfo | null>(null);
  const [paused, setPaused] = useState(false);
  const [options, setOptions] = useState(false);
  const [banner, setBanner] = useState<{ id: number; title: string; sub: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<{ round: number; choices: Upgrade[] } | null>(null);

  useEffect(() => {
    const onEvent = (e: GameEvent) => {
      if (e.type === 'loading') setProgress(e.progress);
      else if (e.type === 'ready') setReady(true);
      else if (e.type === 'hud') setHud(e.hud);
      else if (e.type === 'pause') setPaused(e.paused);
      else if (e.type === 'banner') setBanner({ id: Date.now(), title: e.title, sub: e.sub });
      else if (e.type === 'end') { setEnd(e); setUpgrade(null); setPhase('ended'); }
      else if (e.type === 'upgrade') setUpgrade({ round: e.round, choices: e.choices });
    };
    setReady(false); setProgress(0);
    const game = new Game(canvasRef.current!, onEvent, quality);
    gameRef.current = game;
    game.load().catch(err => { console.error(err); setError('The game could not load. Check your connection and refresh.'); });
    return () => game.dispose();
  }, [quality]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 2600);
    return () => clearTimeout(t);
  }, [banner]);

  const enter = useCallback(() => {
    setSplash(false);
    const a = gameRef.current?.audio;
    void a?.resume().then(() => a.setMusic('menu'));
  }, []);

  const play = async (fn: (g: Game) => Promise<void>) => {
    const g = gameRef.current; if (!g) return;
    setEnd(null); setUpgrade(null); setHud(null); setPhase('playing'); await fn(g);
  };
  const changeQuality = (q: Quality) => { localStorage.setItem('bb-quality', q); setOptions(false); setPhase('menu'); setQuality(q); };

  return (
    <div className="fixed inset-0 overflow-hidden bg-background select-none" style={{ touchAction: 'none' }}>
      <canvas ref={canvasRef} className="block h-full w-full" />
      {phase === 'playing' && hud?.duel && (
        <DuelHud duel={hud.duel} weapon={hud.weapon} weaponCss={hud.weaponCss} onDash={() => gameRef.current?.dash()}
          onPause={() => gameRef.current?.setPaused(true)} onOptions={() => { gameRef.current?.setPaused(true); setOptions(true); }} />
      )}
      {upgrade && phase === 'playing' && (
        <UpgradeScreen round={upgrade.round} choices={upgrade.choices} onPick={id => { gameRef.current?.applyUpgrade(id); setUpgrade(null); }} />
      )}
      {phase === 'playing' && hud && !hud.duel && (
        <HudBar hud={hud} onPause={() => gameRef.current?.setPaused(true)} onOptions={() => { gameRef.current?.setPaused(true); setOptions(true); }} />
      )}
      <AnimatePresence>
        {banner && phase === 'playing' && (
          <motion.div key={banner.id} initial={{ opacity: 0, y: -10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}
            className="pointer-events-none absolute inset-x-0 top-[22%] z-20 text-center">
            <div className="font-display text-4xl font-bold uppercase tracking-wide text-foreground drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] sm:text-5xl">{banner.title}</div>
            <div className="mt-1 text-xs font-semibold uppercase tracking-[0.35em] text-accent drop-shadow">{banner.sub}</div>
          </motion.div>
        )}
      </AnimatePresence>
      {!splash && !ready && <LoadingScreen progress={progress} error={error} />}
      {!splash && ready && phase === 'menu' && (
        <StartScreen best={gameRef.current?.best ?? 0} onOptions={() => setOptions(true)} onPlay={() => play(g => g.start(true))} onDuel={() => setPhase('lobby')} />
      )}
      {paused && phase === 'playing' && !options && <PauseScreen onResume={() => gameRef.current?.setPaused(false)} onOptions={() => setOptions(true)} />}
      {phase === 'ended' && end && (
        <EndScreen info={end} onRetry={() => play(g => (end.mode === 'duel' ? g.startDuel() : g.start(true)))} onMenu={() => { setEnd(null); setPhase('menu'); }} onNext={() => play(g => g.nextStage())} />
      )}
      {phase === 'lobby' && (
        <ArenaLobby profile={profile} setProfile={setProfile} onBack={() => setPhase('menu')}
          onStart={id => { gameRef.current?.suspend(); setArenaMap(id); setPhase('arena'); }} />
      )}
      {phase === 'arena' && gameRef.current && (
        <ArenaScreen game={gameRef.current} mapId={arenaMap}
          onExit={() => { setProfile(loadProfile()); const g = gameRef.current; g?.resume(); g?.audio.suspend(false); g?.audio.setMusic('menu'); setPhase('lobby'); }} />
      )}
      {options && gameRef.current && (
        <OptionsMenu game={gameRef.current} audio={gameRef.current.audio} quality={quality} onQuality={changeQuality} onClose={() => setOptions(false)} />
      )}
      <AnimatePresence>{splash && <SplashScreen key="splash" progress={progress} ready={ready} error={error} onEnter={enter} />}</AnimatePresence>
    </div>
  );
}
