import React, { useEffect, useRef, useState } from 'react';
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
  liteMode?: boolean;
  onScratchStateChange: (active: boolean) => void;
}

const SEC_PER_REV_BY_FEEL: Record<ScratchFeel, number> = {
  tight: 1.15,    // Battle scratch / quick chirps
  balanced: 1.8,  // Classic 33.3 RPM club feel
  loose: 2.55,    // Wide smooth sweep
};

export const JogWheel: React.FC<JogWheelProps> = ({
  deckId,
  isPlaying,
  bpm,
  tempo,
  progress,
  scratchSensitivity,
  scratchFeel,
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
  const accentHex = isBlue ? '#009dff' : '#ff1f44';
  const isTouching = touchIndicator !== 'none';
  const accentGlow = liteMode
    ? 'none'
    : isBlue
      ? isTouching
        ? '0 0 32px rgba(0, 195, 255, 0.95), inset 0 0 24px rgba(0, 180, 255, 0.55)'
        : '0 0 22px rgba(0, 157, 255, 0.72), inset 0 0 18px rgba(0, 157, 255, 0.35)'
      : isTouching
        ? '0 0 32px rgba(255, 46, 85, 0.95), inset 0 0 24px rgba(255, 46, 85, 0.55)'
        : '0 0 22px rgba(255, 31, 68, 0.72), inset 0 0 18px rgba(255, 31, 68, 0.35)';

  // Smooth hardware platter rotation locked to playback speed
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (isPlaying && dragModeRef.current !== 'scratch') {
        const rate = Math.max(0.5, 1 + tempo);
        // Classic 33.3 RPM feel scaled subtly by BPM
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

    // Outer 18% neon rim acts as beat-nudge / pitch-bend when playing; inner vinyl scratches directly
    if (normRadius >= 0.82 && isPlaying) {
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
    // Normalized speed ratio: 1.0 == moving hand at natural 33.3 RPM record speed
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

  const arcRadius = 46;
  const arcCircumference = 2 * Math.PI * arcRadius;
  const dashOffset = arcCircumference * (1 - Math.max(0.04, Math.min(1, progress)));

  return (
    <div className="relative flex items-center justify-center w-full h-full select-none">
      {/* Outer decorative pitch/level arc */}
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ transform: 'rotate(-90deg)' }}
      >
        <circle
          cx="50"
          cy="50"
          r={arcRadius}
          fill="none"
          stroke={isBlue ? 'rgba(0,157,255,0.16)' : 'rgba(255,31,68,0.16)'}
          strokeWidth="2.2"
        />
        <circle
          cx="50"
          cy="50"
          r={arcRadius}
          fill="none"
          stroke={accentHex}
          strokeWidth={isTouching ? '3.4' : '2.6'}
          strokeLinecap="round"
          strokeDasharray={arcCircumference}
          strokeDashoffset={dashOffset}
          style={{
            filter: liteMode ? 'none' : `drop-shadow(0 0 4px ${accentHex})`,
          }}
        />
      </svg>

      {/* Main touchable vinyl platter */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative aspect-square h-[88%] max-h-[250px] max-w-[250px] rounded-full cursor-grab active:cursor-grabbing touch-none flex items-center justify-center transition-shadow duration-100"
        style={{
          background: 'radial-gradient(circle, #111827 58%, #04070e 100%)',
          border: `3px solid ${accentHex}`,
          boxShadow: accentGlow,
        }}
        role="slider"
        aria-label={`Deck ${deckId} Vinyl Jog Wheel`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        {/* Rotating vinyl disc */}
        <div
          ref={discRef}
          className="relative w-[92%] h-[92%] rounded-full vinyl-disc overflow-hidden flex items-center justify-center will-change-transform"
        >
          {/* Specular sheen */}
          <div className="absolute inset-0 rounded-full vinyl-sheen pointer-events-none" />

          {/* Subtle slipmat marker line so rotation/scratch position is crystal clear */}
          <div
            className="absolute top-1.5 left-1/2 -translate-x-1/2 w-[3px] h-[22%] rounded-full opacity-90"
            style={{
              backgroundColor: isTouching ? '#ffffff' : accentHex,
              boxShadow: `0 0 8px ${accentHex}`,
            }}
          />

          {/* Center label ring */}
          <div
            className="relative w-[42%] h-[42%] rounded-full bg-gradient-to-br from-[#0e1422] via-[#050810] to-[#0b101c] flex flex-col items-center justify-center border-2"
            style={{
              borderColor: isTouching
                ? '#ffffff'
                : isBlue
                  ? 'rgba(56,189,248,0.55)'
                  : 'rgba(251,113,133,0.55)',
              boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.85)',
            }}
          >
            <span className="font-display italic font-extrabold text-sm sm:text-base leading-none tracking-wide text-white">
              VDS
            </span>
            <div className="flex items-center gap-0.5 leading-none mt-0.5">
              <span className="font-display italic font-extrabold text-xs sm:text-sm text-white">DJ</span>
              <span
                className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] text-[7px] text-white font-bold"
                style={{ backgroundColor: '#ff1f3d' }}
              >
                ▶
              </span>
            </div>
          </div>
        </div>

        {/* Live tactile scratch direction readout */}
        {isTouching && (
          <div
            className="pointer-events-none absolute -bottom-1.5 px-2 py-0.5 rounded text-[8px] font-mono font-bold tracking-wider uppercase border text-white"
            style={{
              backgroundColor: 'rgba(4,7,15,0.92)',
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
