import React, { useRef } from 'react';
import { DeckId } from '../types/dj';

interface EqKnobProps {
  deckId: DeckId;
  label: string;
  value: number; // -1 to 1
  onChange: (value: number) => void;
}

export const EqKnob: React.FC<EqKnobProps> = ({ deckId, label, value, onChange }) => {
  const startYRef = useRef(0);
  const startValRef = useRef(0);
  const isBlue = deckId === 'A';
  const accent = isBlue ? '#15b8ff' : '#ff294c';

  const deg = value * 135; // -135 to +135 degrees
  const pct = (value + 1) / 2;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    startValRef.current = value;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!e.buttons && e.pointerType === 'mouse') return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      const dy = startYRef.current - e.clientY;
      const next = Math.max(-1, Math.min(1, startValRef.current + dy / 90));
      onChange(next);
    }
  };

  const r = 16;
  const circ = 2 * Math.PI * r;
  const arcSpan = circ * 0.75;
  const dash = arcSpan * pct;

  return (
    <div className={`flex items-center gap-1.5 ${isBlue ? 'flex-row' : 'flex-row-reverse'}`}>
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onDoubleClick={() => onChange(0)}
        title={`${label} EQ: ${Math.round(value * 100)}% (Double-tap to reset)`}
        className="relative w-9 h-9 flex items-center justify-center rounded-full touch-none cursor-ns-resize focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {/* Glowing ring track */}
        <svg viewBox="0 0 40 40" className="absolute inset-0 w-full h-full" style={{ transform: 'rotate(135deg)' }}>
          <circle
            cx="20"
            cy="20"
            r={r}
            fill="none"
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="2.8"
            strokeDasharray={`${arcSpan} ${circ}`}
            strokeLinecap="round"
          />
          <circle
            cx="20"
            cy="20"
            r={r}
            fill="none"
            stroke={accent}
            strokeWidth="2.8"
            strokeDasharray={`${dash} ${circ}`}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 4px ${accent})` }}
          />
        </svg>

        {/* Metallic rotary cap */}
        <span
          className="relative w-6 h-6 rounded-full flex items-start justify-center border border-slate-500/70"
          style={{
            background: 'radial-gradient(circle at 35% 30%, #3b465e, #0c101a 75%)',
            transform: `rotate(${deg}deg)`,
            boxShadow: '0 2px 5px rgba(0,0,0,0.85)',
          }}
        >
          <span
            className="w-[2.5px] h-2 rounded-full mt-0.5"
            style={{ backgroundColor: '#ffffff', boxShadow: `0 0 4px ${accent}` }}
          />
        </span>
      </button>
      <span className="font-display font-bold tracking-wider text-[10px] sm:text-[11px] text-slate-200 uppercase w-7 text-center">
        {label}
      </span>
    </div>
  );
};
