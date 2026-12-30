import React, { useRef } from 'react';
import { DeckId } from '../types/dj';

interface VerticalFaderProps {
  deckId: DeckId;
  value: number; // 0 to 1
  onChange: (val: number) => void;
  onDoubleClick?: () => void;
  label?: string;
  compact?: boolean;
  ariaLabel: string;
}

export const VerticalFader: React.FC<VerticalFaderProps> = ({
  deckId,
  value,
  onChange,
  onDoubleClick,
  label,
  compact = false,
  ariaLabel,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const isBlue = deckId === 'A';
  const accent = isBlue ? '#15a6ff' : '#ff294c';

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const frac = 1 - (clientY - rect.top) / rect.height;
    onChange(Math.max(0, Math.min(1, frac)));
  };

  return (
    <div className="flex flex-col items-center justify-between h-full select-none">
      {label && (
        <span className="text-[11px] font-bold text-slate-200 leading-none mb-0.5">+</span>
      )}
      <div
        ref={trackRef}
        role="slider"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) updateFromClientY(e.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        onDoubleClick={onDoubleClick}
        className={`relative flex-1 ${compact ? 'w-7' : 'w-8'} flex items-center justify-center cursor-ns-resize touch-none`}
      >
        {/* Scale tick marks */}
        <div className="absolute inset-y-1 inset-x-0 flex flex-col justify-between pointer-events-none px-0.5">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between w-full">
              <span className={`h-[1px] ${i === 4 ? 'w-2.5 bg-white/60' : 'w-1.5 bg-slate-500/60'}`} />
              <span className={`h-[1px] ${i === 4 ? 'w-2.5 bg-white/60' : 'w-1.5 bg-slate-500/60'}`} />
            </div>
          ))}
        </div>

        {/* Recessed fader slot */}
        <div className="relative h-full w-1.5 rounded-full bg-[#04060b] border border-slate-700/70 shadow-inner">
          <div
            className="absolute bottom-0 left-0 right-0 rounded-full"
            style={{
              height: `${Math.round(value * 100)}%`,
              background: `linear-gradient(180deg, ${accent}, ${isBlue ? '#0246a8' : '#8c0018'})`,
              boxShadow: `0 0 6px ${accent}`,
            }}
          />
        </div>

        {/* Hardware slider cap */}
        <div
          className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-[3px] pointer-events-none flex items-center justify-center"
          style={{
            bottom: `${value * 100}%`,
            width: compact ? '24px' : '28px',
            height: compact ? '13px' : '15px',
            background: 'linear-gradient(180deg, #94a3b8 0%, #f1f5f9 30%, #334155 55%, #0f172a 100%)',
            border: '1px solid #020617',
            boxShadow: `0 2px 8px rgba(0,0,0,0.85), 0 0 6px ${accent}`,
          }}
        >
          <span
            className="w-[76%] h-[2px] rounded-full"
            style={{ backgroundColor: label ? accent : '#0f172a' }}
          />
        </div>
      </div>
      {label && (
        <span className="font-display font-bold tracking-wider text-[10px] text-slate-200 uppercase mt-1 leading-none">
          {label}
        </span>
      )}
    </div>
  );
};
