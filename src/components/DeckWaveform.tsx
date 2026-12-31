import React, { useEffect, useRef } from 'react';
import { DeckId } from '../types/dj';

interface DeckWaveformProps {
  deckId: DeckId;
  peaks: number[];
  progress: number; // 0..1
  duration: number;
  bpm: number;
  isPlaying: boolean;
  liteMode?: boolean;
  onSeek: (fraction: number) => void;
}

export const DeckWaveform: React.FC<DeckWaveformProps> = ({
  deckId,
  peaks,
  progress,
  duration,
  bpm,
  liteMode = false,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartProgRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = liteMode ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(80, canvas.clientWidth || 320);
    const h = Math.max(24, canvas.clientHeight || 36);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const isBlue = deckId === 'A';
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, isBlue ? 'rgba(0, 28, 56, 0.72)' : 'rgba(54, 6, 40, 0.72)');
    bgGrad.addColorStop(1, 'rgba(3, 6, 16, 0.92)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const safePeaks =
      peaks.length > 0
        ? peaks
        : Array.from({ length: 180 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.27)));

    const centerX = w / 2;
    const midY = h / 2;
    const windowSec = 10;
    const safeDur = Math.max(1, duration);
    const curSec = progress * safeDur;
    const pxPerSec = w / windowSec;
    const step = liteMode ? 3.5 : 2.6;
    const barW = liteMode ? 2.2 : 1.7;

    // Subtle center baseline
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, midY - 0.5, w, 1);

    const count = Math.floor(w / step);
    for (let i = 0; i < count; i++) {
      const x = i * step;
      const sampleSec = curSec + (x - centerX) / pxPerSec;
      if (sampleSec < 0 || sampleSec > safeDur) continue;
      const idx = Math.min(safePeaks.length - 1, Math.max(0, Math.floor((sampleSec / safeDur) * safePeaks.length)));
      const amp = Math.max(0.1, Math.min(1, safePeaks[idx]));
      const halfH = amp * (h * 0.45);
      const passed = x <= centerX;

      if (isBlue) {
        if (amp > 0.78) {
          ctx.fillStyle = passed ? '#7afcff' : 'rgba(110, 246, 255, 0.76)';
        } else if (amp > 0.48) {
          ctx.fillStyle = passed ? '#00d4ff' : 'rgba(0, 198, 255, 0.68)';
        } else {
          ctx.fillStyle = passed ? '#0a88ff' : 'rgba(18, 120, 245, 0.55)';
        }
      } else {
        if (amp > 0.78) {
          ctx.fillStyle = passed ? '#ff9ee6' : 'rgba(255, 130, 224, 0.76)';
        } else if (amp > 0.48) {
          ctx.fillStyle = passed ? '#ff29b2' : 'rgba(240, 32, 165, 0.68)';
        } else {
          ctx.fillStyle = passed ? '#b825ff' : 'rgba(176, 36, 240, 0.55)';
        }
      }
      ctx.fillRect(x, midY - halfH, barW, halfH * 2);
    }

    // Subtle beat markers
    const beatSec = 60 / Math.max(60, bpm);
    const firstBeat = Math.floor((curSec - windowSec / 2) / beatSec);
    const lastBeat = Math.ceil((curSec + windowSec / 2) / beatSec);
    for (let b = firstBeat; b <= lastBeat; b++) {
      if (b < 0) continue;
      const bx = centerX + (b * beatSec - curSec) * pxPerSec;
      if (bx < 0 || bx > w) continue;
      const isBar = b % 4 === 0;
      ctx.fillStyle = isBar ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(bx - 0.5, isBar ? 0 : h - 5, 1, isBar ? h : 5);
    }

    // Signature red vertical playhead bar from the approved layout
    ctx.fillStyle = '#ff2244';
    if (!liteMode) {
      ctx.shadowColor = '#ff2244';
      ctx.shadowBlur = 8;
    }
    ctx.fillRect(centerX - 1.5, 0, 3, h);
    ctx.shadowBlur = 0;

    ctx.restore();
  }, [deckId, peaks, progress, duration, bpm, liteMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    draggingRef.current = true;
    dragStartXRef.current = e.clientX;
    dragStartProgRef.current = progress;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = e.clientX - dragStartXRef.current;
    const secDelta = -(dx / Math.max(1, rect.width)) * 10;
    const next = Math.max(0, Math.min(0.995, dragStartProgRef.current + secDelta / Math.max(1, duration)));
    onSeek(next);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="w-full h-full block cursor-ew-resize touch-none rounded-[4px]"
      aria-label={`Deck ${deckId} scrolling audio waveform`}
    />
  );
};
