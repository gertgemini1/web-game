import { useEffect, useRef, useState } from 'react';
import { Game, type GameEvent, type Hud } from '../game/engine';
import { HudBar } from './HudBar';
import { StartScreen, EndScreen, PauseScreen, LoadingScreen, type EndInfo } from './Overlays';

type Quality = 'high' | 'low';
const defaultQuality = (): Quality =>
  (localStorage.getItem('bb-quality') as Quality | null) ?? (matchMedia('(pointer: coarse)').matches ? 'low' : 'high');

export function GameScreen() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [quality, setQuality] = useState<Quality>(defaultQuality);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<'loading' | 'menu' | 'playing' | 'ended'>('loading');
  const [hud, setHud] = useState<Hud | null>(null);
  const [end, setEnd] = useState<EndInfo | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem('bb-muted') === '1');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const onEvent = (e: GameEvent) => {
      if (e.type === 'loading') setProgress(e.progress);
      else if (e.type === 'ready') setPhase('menu');
      else if (e.type === 'hud') setHud(e.hud);
      else if (e.type === 'pause') setPaused(e.paused);
      else if (e.type === 'end') { setEnd(e); setPhase('ended'); }
    };
    const game = new Game(canvas, onEvent, quality);
    gameRef.current = game;
    game.load().catch(err => { console.error(err); setError('The game could not load. Check your connection and refresh.'); });
    return () => game.dispose();
  }, [quality]);

  const play = async (fn: (g: Game) => Promise<void>) => {
    const g = gameRef.current; if (!g) return;
    setEnd(null); setPhase('playing'); await fn(g);
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-background select-none" style={{ touchAction: 'none' }}>
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="game-vignette pointer-events-none absolute inset-0" />
      {phase === 'playing' && hud && (
        <HudBar hud={hud} muted={muted}
          onMute={() => setMuted(gameRef.current?.audio.toggleMute() ?? false)}
          onPause={() => gameRef.current?.setPaused(true)} />
      )}
      {phase === 'loading' && <LoadingScreen progress={progress} error={error} />}
      {phase === 'menu' && (
        <StartScreen best={gameRef.current?.best ?? 0} quality={quality}
          onQuality={q => { localStorage.setItem('bb-quality', q); setPhase('loading'); setProgress(0); setQuality(q); }}
          onPlay={() => play(g => g.start(true))} />
      )}
      {paused && phase === 'playing' && <PauseScreen onResume={() => gameRef.current?.setPaused(false)} />}
      {phase === 'ended' && end && (
        <EndScreen info={end} onRetry={() => play(g => g.start(true))} onNext={() => play(g => g.nextStage())} />
      )}
    </div>
  );
}
