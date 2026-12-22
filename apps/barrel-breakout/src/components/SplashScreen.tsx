import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/** Rising embers drawn on a canvas behind the title. */
function Embers() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const ctx = c.getContext('2d')!;
    let raf = 0;
    const resize = () => { c.width = innerWidth; c.height = innerHeight; };
    resize(); addEventListener('resize', resize);
    const ps = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 2.2, v: 0.0006 + Math.random() * 0.0018, p: Math.random() * 6 }));
    const draw = (t: number) => {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const p of ps) {
        p.y -= p.v; if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        const x = (p.x + Math.sin(t / 1400 + p.p) * 0.015) * c.width, y = p.y * c.height;
        const a = Math.min(1, (1 - p.y) * 1.6) * (0.5 + 0.5 * Math.sin(t / 300 + p.p));
        const g = ctx.createRadialGradient(x, y, 0, x, y, p.s * 4);
        g.addColorStop(0, `rgba(255,190,90,${a})`); g.addColorStop(1, 'rgba(255,80,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, p.s * 4, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 mix-blend-screen" />;
}

const TITLE = 'BARREL';
const TITLE2 = 'BREAKOUT';

export function SplashScreen({ progress, ready, error, onEnter }: { progress: number; ready: boolean; error: string | null; onEnter: () => void }) {
  const [act, setAct] = useState<'studio' | 'title'>('studio');
  useEffect(() => { const t = setTimeout(() => setAct('title'), 2600); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (!ready || act !== 'title') return;
    const go = () => onEnter();
    addEventListener('keydown', go, { once: true });
    return () => removeEventListener('keydown', go);
  }, [ready, act, onEnter]);

  return (
    <motion.div exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.9, ease: 'easeInOut' }}
      onClick={() => ready && act === 'title' && onEnter()}
      className="absolute inset-0 z-50 cursor-pointer overflow-hidden bg-black">
      <AnimatePresence mode="wait">
        {act === 'studio' ? (
          <motion.div key="studio" className="absolute inset-0 flex flex-col items-center justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, filter: 'blur(8px)' }} transition={{ duration: 0.8 }}>
            <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
              className="mb-6 h-px w-64 bg-gradient-to-r from-transparent via-accent to-transparent" />
            <motion.p initial={{ letterSpacing: '0.2em', opacity: 0 }} animate={{ letterSpacing: '0.6em', opacity: 1 }} transition={{ duration: 2, ease: 'easeOut' }}
              className="font-display pl-[0.6em] text-sm uppercase text-foreground/80 sm:text-base">Vanguard Forge</motion.p>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 0.55 }} transition={{ delay: 0.9, duration: 1 }}
              className="mt-3 text-[10px] uppercase tracking-[0.5em] text-muted-foreground">presents</motion.p>
          </motion.div>
        ) : (
          <motion.div key="title" className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.4 }}>
            <motion.img src="https://images.fillout.com/963202/vz7mrlqsxe/generated-images/vFQLFn9SRPYXyM1TA469uB/img_ALtqYiOgMKssKOPW.jpg" alt=""
              className="absolute inset-0 h-full w-full object-cover"
              initial={{ scale: 1.18, x: '2%' }} animate={{ scale: 1.04, x: '0%' }} transition={{ duration: 14, ease: 'easeOut' }} />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/30" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.75)_100%)]" />
            <Embers />
            {/* light sweep */}
            <motion.div className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent mix-blend-overlay"
              initial={{ x: '-120%' }} animate={{ x: '420%' }} transition={{ delay: 1.6, duration: 2.2, ease: 'easeInOut', repeat: Infinity, repeatDelay: 5 }} />
            <div className="absolute inset-x-0 bottom-[16%] flex flex-col items-center px-6 text-center">
              <h1 className="font-display font-bold uppercase leading-[0.85] tracking-tight drop-shadow-[0_10px_30px_rgba(0,0,0,0.9)]">
                <span className="block text-6xl text-foreground sm:text-8xl lg:text-9xl">
                  {TITLE.split('').map((ch, i) => (
                    <motion.span key={i} className="inline-block" initial={{ opacity: 0, y: 40, filter: 'blur(12px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.4 + i * 0.07, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>{ch}</motion.span>
                  ))}
                </span>
                <span className="block bg-gradient-to-b from-[hsl(45_100%_75%)] via-accent to-primary bg-clip-text text-6xl text-transparent sm:text-8xl lg:text-9xl">
                  {TITLE2.split('').map((ch, i) => (
                    <motion.span key={i} className="inline-block" initial={{ opacity: 0, y: 40, filter: 'blur(12px)', scale: 1.3 }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 }} transition={{ delay: 0.9 + i * 0.06, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>{ch}</motion.span>
                  ))}
                </span>
              </h1>
              <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 1.7, duration: 1 }} className="mt-5 h-px w-72 bg-gradient-to-r from-transparent via-accent to-transparent" />
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2, duration: 1 }}
                className="mt-4 text-xs font-semibold uppercase tracking-[0.45em] text-foreground/80 sm:text-sm">March · Multiply · Annihilate</motion.p>
              <div className="mt-10 h-10">
                {error ? <p className="text-sm text-destructive">{error}</p> : ready ? (
                  <motion.p animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 2.2, repeat: Infinity }}
                    className="font-display text-base uppercase tracking-[0.4em] text-accent">Press any key to begin</motion.p>
                ) : (
                  <div className="w-64">
                    <div className="h-[3px] overflow-hidden rounded-full bg-white/10">
                      <div className="h-full bg-gradient-to-r from-accent to-primary transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
                    </div>
                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.35em] text-muted-foreground">Forging the battlefield · {Math.round(progress * 100)}%</p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
