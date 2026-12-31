import React, { useEffect, useRef, useState } from 'react';
import { Crown } from 'lucide-react';
import { DeckId, ScratchFeel } from '../types/dj';
import { djEngine } from '../audio/djEngine';

interface JogWheelProps {
  deckId: DeckId;
  isPlaying: boolean;
  bpm: number;
  tempo: number;
  progress: number; // 0..1
  scratchSensitivity: number;
  scratchFeel: ScratchFeel;
  skin?: 'hardware' | 'djay';
  liteMode?: boolean;
  onScratchStateChange: (active: boolean) => void;
}

const SEC_PER_REV_BY_FEEL: Record<ScratchFeel, number> = {
  tight: 1.15,
  balanced: 1.8,
  loose: 2.55,
};

export const JogWheel: React.FC<JogWheelProps> = ({
  deckId,
  isPlaying,
  bpm,
  tempo,
  progress,
  scratchSensitivity,
  scratchFeel,
  skin = 'djay',
  liteMode = false,
  onScratchStateChange,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const discRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef(0);
  const dragModeRef = useRef<'none' | 'scratch' | 'bend'>('none');
  const lastAngleRef = useRef(0);
  const lastTimeRef = useRef(0);
  const smoothedVelRef = useRef(0);
  const [touchIndicator, setTouchIndicator] = useState<'none' | 'fwd' | 'rev' | 'bend'>('none');

  const isBlue = deckId === 'A';
  const accentHex = isBlue
    ? skin === 'djay' ? '#00c8ff' : '#009dff'
    : skin === 'djay' ? '#ff24b2' : '#ff1f44';
  const accentSoft = isBlue
    ? skin === 'djay' ? 'rgba(0, 200, 255, 0.28)' : 'rgba(0, 157, 255, 0.25)'
    : skin === 'djay' ? 'rgba(255, 36, 178, 0.28)' : 'rgba(255, 31, 68, 0.25)';
  const isTouching = touchIndicator !== 'none';

  const accentGlow = liteMode
    ? 'none'
    : isTouching
      ? `0 0 36px ${accentHex}, inset 0 0 26px ${accentSoft}`
      : `0 0 22px ${accentHex}aa, inset 0 0 18px ${accentSoft}`;

  // Smooth hardware platter rotation locked to playback speed
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (isPlaying && dragModeRef.current !== 'scratch') {
        const rate = Math.max(0.5, 1 + tempo);
        const degPerSec = 200 * rate * (bpm / 120);
        angleRef.current = (angleRef.current + degPerSec * dt) % 360;
        if (discRef.current) {
          discRef.current.style.transform = `rotate(${angleRef.current}deg)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, tempo, bpm]);

  const getPointerPolar = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return { angle: 0, normRadius: 0 };
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const radius = Math.max(1, rect.width / 2);
    return {
      angle: Math.atan2(dy, dx),
      normRadius: Math.hypot(dx, dy) / radius,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    djEngine.ensureContext();
    const { angle, normRadius } = getPointerPolar(e.clientX, e.clientY);
    lastAngleRef.current = angle;
    lastTimeRef.current = performance.now();
    smoothedVelRef.current = 0;

    if (normRadius >= 0.84 && isPlaying) {
      dragModeRef.current = 'bend';
      setTouchIndicator('bend');
    } else {
      dragModeRef.current = 'scratch';
      djEngine.scratchStart(deckId);
      setTouchIndicator('fwd');
      onScratchStateChange(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const mode = dragModeRef.current;
    if (mode === 'none') return;

    const now = performance.now();
    const { angle: nextAngle } = getPointerPolar(e.clientX, e.clientY);
    let deltaRad = nextAngle - lastAngleRef.current;
    if (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
    if (deltaRad < -Math.PI) deltaRad += Math.PI * 2;

    const dt = Math.max(0.006, (now - lastTimeRef.current) / 1000);
    const deltaDeg = (deltaRad * 180) / Math.PI;
    angleRef.current = (angleRef.current + deltaDeg) % 360;
    if (discRef.current) {
      discRef.current.style.transform = `rotate(${angleRef.current}deg)`;
    }

    const secPerRev = SEC_PER_REV_BY_FEEL[scratchFeel] * scratchSensitivity;
    const deltaSeconds = (deltaRad / (Math.PI * 2)) * secPerRev;
    const instVelRatio = deltaSeconds / dt;
    smoothedVelRef.current = smoothedVelRef.current * 0.45 + instVelRatio * 0.55;

    if (mode === 'bend') {
      const bend = Math.max(-0.22, Math.min(0.22, smoothedVelRef.current * 0.14));
      djEngine.pitchBend(deckId, bend);
      setTouchIndicator('bend');
    } else {
      djEngine.scratchMove(deckId, deltaSeconds, smoothedVelRef.current);
      if (Math.abs(deltaRad) > 0.004) {
        setTouchIndicator(deltaRad < 0 ? 'rev' : 'fwd');
      }
    }

    lastAngleRef.current = nextAngle;
    lastTimeRef.current = now;
  };

  const handlePointerUp = () => {
    const mode = dragModeRef.current;
    if (mode === 'none') return;
    dragModeRef.current = 'none';
    smoothedVelRef.current = 0;
    setTouchIndicator('none');

    if (mode === 'bend') {
      djEngine.pitchBend(deckId, 0);
    } else {
      djEngine.scratchEnd(deckId);
      onScratchStateChange(false);
    }
  };

  // Tonearm gently pivots inward onto the vinyl as the track plays
  const tonearmDeg = isPlaying ? 24 + Math.min(1, progress) * 14 : 6;

  return (
    <div className="relative flex items-center justify-center w-full h-full select-none">
      {/* Main touchable vinyl platter */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative aspect-square w-auto h-[92%] max-w-full max-h-[340px] rounded-full cursor-grab active:cursor-grabbing touch-none flex items-center justify-center transition-shadow duration-150"
        style={{
          background: 'radial-gradient(circle, #0d1322 62%, #03050c 100%)',
          border: `3px solid ${accentHex}`,
          boxShadow: accentGlow,
        }}
        role="slider"
        aria-label={`Deck ${deckId} Vinyl Jog Wheel`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        {/* Outer classic Technics-style silver strobe dot ring */}
        <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full pointer-events-none">
          <circle
            cx="60"
            cy="60"
            r="56.5"
            fill="none"
            stroke="rgba(226,232,240,0.42)"
            strokeWidth="2.4"
            strokeDasharray="1.4 2.8"
          />
          <circle
            cx="60"
            cy="60"
            r="53.5"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
            strokeDasharray="0.9 2.1"
          />
          {/* Live playback progress arc */}
          <circle
            cx="60"
            cy="60"
            r="58.8"
            fill="none"
            stroke={accentHex}
            strokeWidth="1.6"
            strokeDasharray={`${Math.PI * 2 * 58.8}`}
            strokeDashoffset={`${Math.PI * 2 * 58.8 * (1 - Math.max(0.02, Math.min(1, progress)))}`}
            transform="rotate(-90 60 60)"
          />
        </svg>

        {/* Rotating vinyl disc */}
        <div
          ref={discRef}
          className="relative w-[84%] h-[84%] rounded-full vinyl-disc overflow-hidden flex items-center justify-center will-change-transform border border-white/10"
        >
          {/* Rich metallic specular sheen */}
          <div className="absolute inset-0 rounded-full vinyl-sheen pointer-events-none" />

          {/* Bright marker dot for unmistakable spin & scratch feedback */}
          <div
            className="absolute top-1.5 left-1/2 -translate-x-1/2 w-[3.5px] h-[18%] rounded-full opacity-95"
            style={{
              backgroundColor: isTouching ? '#ffffff' : accentHex,
              boxShadow: `0 0 8px ${accentHex}`,
            }}
          />

          {/* Center label ring matching approved crown + VDS DJ emblem */}
          <div
            className="relative w-[42%] h-[42%] rounded-full flex flex-col items-center justify-center border-2"
            style={{
              background: isBlue
                ? 'radial-gradient(circle, #06285a 0%, #030712 72%)'
                : 'radial-gradient(circle, #3d0944 0%, #040712 72%)',
              borderColor: isTouching ? '#ffffff' : accentHex,
              boxShadow: liteMode ? 'none' : `0 0 18px ${accentSoft}, inset 0 0 12px ${accentSoft}`,
            }}
          >
            <Crown
              className="w-4 h-4 sm:w-5 sm:h-5 mb-0.5"
              style={{
                color: accentHex,
                fill: accentHex,
                filter: liteMode ? 'none' : `drop-shadow(0 0 6px ${accentHex})`,
              }}
            />
            <span className="font-display italic font-extrabold text-sm sm:text-lg leading-none tracking-wider text-white">
              VDS
            </span>
            <span className="font-display italic font-extrabold text-[11px] sm:text-sm leading-none tracking-wider text-white mt-0.5">
              DJ
            </span>
          </div>
        </div>

        {/* Realistic metallic turntable tonearm SVG on the right shoulder of each platter */}
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute -top-[4%] -right-[6%] w-[44%] h-[92%] overflow-visible"
          style={{ filter: liteMode ? 'none' : 'drop-shadow(0 4px 6px rgba(0,0,0,0.8))' }}
          aria-hidden="true"
        >
          {/* Pivot gimbal housing */}
          <circle cx="72" cy="14" r="10.5" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
          <circle cx="72" cy="14" r="6" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="72" cy="14" r="2.2" fill="#e2e8f0" />
          {/* Rotating chrome S-arm + headshell */}
          <g
            style={{
              transformOrigin: '72px 14px',
              transform: `rotate(${tonearmDeg}deg)`,
              transition: 'transform 350ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Counterweight */}
            <rect x="66" y="0" width="12" height="6" rx="2" fill="#94a3b8" stroke="#0f172a" strokeWidth="0.8" />
            {/* Main chrome tube */}
            <path
              d="M72 14 L72 48 Q72 64 56 76"
              fill="none"
              stroke="url(#armChrome)"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            <path
              d="M72 14 L72 48 Q72 64 56 76"
              fill="none"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="1"
              strokeLinecap="round"
            />
            {/* Headshell cartridge */}
            <rect
              x="46"
              y="72"
              width="12"
              height="6"
              rx="1.5"
              transform="rotate(-38 52 75)"
              fill="#cbd5e1"
              stroke="#0f172a"
              strokeWidth="0.9"
            />
          </g>
          <defs>
            <linearGradient id="armChrome" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="45%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
          </defs>
        </svg>

        {/* Live tactile scratch direction readout */}
        {isTouching && (
          <div
            className="pointer-events-none absolute -bottom-2 px-2.5 py-0.5 rounded text-[9px] font-mono font-bold tracking-wider uppercase border text-white"
            style={{
              backgroundColor: 'rgba(4,7,15,0.94)',
              borderColor: accentHex,
              boxShadow: `0 0 10px ${accentHex}`,
            }}
          >
            {touchIndicator === 'rev' ? '◀ REV' : touchIndicator === 'fwd' ? 'FWD ▶' : 'NUDGE'}
          </div>
        )}
      </div>
    </div>
  );
};
