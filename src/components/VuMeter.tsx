import React from 'react';

interface VuMeterProps {
  leftLevel: number; // 0..1
  rightLevel: number; // 0..1
}

const SEGMENTS = 14;

export const VuMeter: React.FC<VuMeterProps> = ({ leftLevel, rightLevel }) => {
  const renderColumn = (level: number, keyPrefix: string) => {
    const litCount = Math.round(Math.max(0, Math.min(1, level)) * SEGMENTS);
    return (
      <div className="flex flex-col-reverse gap-[2px] h-full w-2.5">
        {Array.from({ length: SEGMENTS }).map((_, i) => {
          const active = i < litCount;
          const color =
            i >= 11 ? '#ff243c' : i >= 8 ? '#facc15' : '#22c55e';
          return (
            <div
              key={`${keyPrefix}-${i}`}
              className="flex-1 rounded-[1px]"
              style={{
                backgroundColor: active ? color : 'rgba(30, 41, 59, 0.55)',
                boxShadow: active ? `0 0 5px ${color}` : 'none',
              }}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex items-stretch justify-center gap-1 h-full py-0.5 px-1 rounded bg-black/70 border border-slate-700/60">
      {renderColumn(leftLevel, 'L')}
      {renderColumn(rightLevel, 'R')}
    </div>
  );
};
