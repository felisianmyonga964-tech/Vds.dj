import React, { useEffect, useRef } from 'react';
import { DeckId } from '../types/dj';

interface WaveformDisplayProps {
  deckId: DeckId;
  peaks: number[];
  progress: number; // 0..1
  styleMode?: 'mirror' | 'bars';
  onSeek: (fraction: number) => void;
}

export const WaveformDisplay: React.FC<WaveformDisplayProps> = ({
  deckId,
  peaks,
  progress,
  styleMode = 'mirror',
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const isBlue = deckId === 'A';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 44;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Subtle dark hardware grid backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, isBlue ? '#041226' : '#1f0610');
    bgGrad.addColorStop(0.5, '#03060d');
    bgGrad.addColorStop(1, isBlue ? '#041226' : '#1f0610');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Center hairline
    const midY = height / 2;
    ctx.strokeStyle = isBlue ? 'rgba(0, 174, 255, 0.25)' : 'rgba(255, 46, 84, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    const safePeaks = peaks.length > 0 ? peaks : Array.from({ length: 160 }, (_, i) => 0.25 + 0.35 * Math.abs(Math.sin(i * 0.25)));
    const count = safePeaks.length;
    const barW = width / count;
    const playX = Math.max(0, Math.min(width, progress * width));

    for (let i = 0; i < count; i++) {
      const x = i * barW;
      const amp = Math.max(0.08, Math.min(1, safePeaks[i]));
      const h = amp * (height * 0.44);
      const passed = x <= playX;

      if (isBlue) {
        ctx.fillStyle = passed ? '#38e8ff' : '#0b8cff';
      } else {
        ctx.fillStyle = passed ? '#ff6a85' : '#ff1442';
      }
      ctx.globalAlpha = passed ? 0.98 : 0.78;

      const drawW = Math.max(1.2, barW - 0.65);
      if (styleMode === 'bars') {
        ctx.fillRect(x, height - h * 2, drawW, h * 2);
      } else {
        ctx.fillRect(x, midY - h, drawW, h * 2);
      }
    }

    // Glowing playhead line
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.shadowColor = isBlue ? '#00b7ff' : '#ff1f44';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, height);
    ctx.stroke();
    ctx.restore();
  }, [peaks, progress, isBlue, styleMode]);

  const seekFromClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(frac);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) seekFromClientX(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      className="w-full h-full cursor-pointer touch-none block"
      aria-label={`Deck ${deckId} waveform scrubber`}
    />
  );
};
