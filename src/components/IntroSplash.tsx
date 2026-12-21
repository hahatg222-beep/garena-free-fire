import { useEffect, useRef, useState } from 'react';
import { Flame } from 'lucide-react';

interface IntroSplashProps {
  onFinish: () => void;
}

const INTRO_DURATION_MS = 3600;

export function IntroSplash({ onFinish }: IntroSplashProps) {
  const [fading, setFading] = useState(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    let fadeTimer = 0;
    let doneTimer = 0;
    const raf = window.requestAnimationFrame(() => {
      fadeTimer = window.setTimeout(() => setFading(true), INTRO_DURATION_MS - 450);
      doneTimer = window.setTimeout(() => onFinishRef.current(), INTRO_DURATION_MS);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      data-testid="intro-splash"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 select-none"
      style={{
        opacity: fading ? 0 : 1,
        background:
          'radial-gradient(circle at 50% 42%, #1f2e42 0%, #0d1622 48%, #060b11 100%)',
      }}
    >
      {/* Expanding amber & cyan energy shockwaves (GPU transform/opacity only) */}
      <div
        className="anim-intro-shockwave pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 rounded-full border-2 border-[#f59e0b]/75"
        style={{ animationDelay: '0s' }}
      />
      <div
        className="anim-intro-shockwave pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 rounded-full border border-sky-400/60"
        style={{ animationDelay: '0.55s' }}
      />

      {/* Subtle diagonal tactical pattern */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-28deg, #fde047 0px, #fde047 2px, transparent 2px, transparent 28px)',
        }}
      />

      {/* Center Emblem */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div
          className="mb-3.5 flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border-2 border-[#fde047] shadow-2xl"
          style={{
            background: 'linear-gradient(145deg, #f59e0b 0%, #b45309 100%)',
            boxShadow: '0 0 42px rgba(245, 158, 11, 0.6)',
          }}
        >
          <Flame className="h-9 w-9 sm:h-11 sm:w-11 text-[#090f17]" strokeWidth={2.5} />
        </div>

        <div className="relative overflow-hidden py-1">
          <h1
            className="anim-intro-logo font-display text-4xl sm:text-6xl font-bold tracking-widest text-white"
            style={{
              textShadow: '0 4px 28px rgba(245, 158, 11, 0.58), 0 2px 4px rgba(0, 0, 0, 0.85)',
            }}
          >
            LỬA <span className="text-[#fde047]">TỰ DO</span>
          </h1>
          {/* Metallic scan shine streak */}
          <div
            className="anim-intro-scan pointer-events-none absolute inset-y-0 left-0 w-24"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.48) 50%, rgba(255,255,255,0) 100%)',
            }}
          />
        </div>

        <div className="mt-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.28em] text-sky-300">
          Đảo Sinh Tồn 3D
        </div>
        <div
          data-testid="intro-credit"
          className="mt-2 font-display text-sm sm:text-base font-bold tracking-[0.18em] text-[#fde047]"
          style={{ textShadow: '0 2px 14px rgba(245, 158, 11, 0.55)' }}
        >
          free fire by tien
        </div>

        {/* Sleek horizontal load progress bar synced to 3.6s intro */}
        <div className="mt-6 h-1.5 w-56 sm:w-72 overflow-hidden rounded-full bg-white/15">
          <div
            className="anim-intro-bar h-full w-full rounded-full"
            style={{
              animationDuration: `${INTRO_DURATION_MS - 120}ms`,
              background: 'linear-gradient(90deg, #f59e0b 0%, #fde047 58%, #38bdf8 100%)',
            }}
          />
        </div>

        <div className="mt-2.5 text-[11px] font-semibold tracking-wider text-white/65">
          Đang vào sảnh chiến đấu...
        </div>
      </div>
    </div>
  );
}
