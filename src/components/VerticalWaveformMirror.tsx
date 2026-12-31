import React, { useEffect, useRef } from 'react';
import { DeckId } from '../types/dj';
import { djEngine } from '../audio/djEngine';

interface VerticalWaveformMirrorProps {
  deckAPeaks: number[];
  deckBPeaks: number[];
  progressA: number;
  progressB: number;
  durationA: number;
  durationB: number;
  isPlayingA: boolean;
  isPlayingB: boolean;
  liteMode?: boolean;
  onSeek: (deckId: DeckId, fraction: number) => void;
}

/**
 * Dual vertical scrolling waveforms in the central mixer column matching the approved layout:
 * Deck A (cyan/emerald left) and Deck B (violet/magenta right) with top LED spectrum blocks
 * and a horizontal red playhead bar across the center.
 */
export const VerticalWaveformMirror: React.FC<VerticalWaveformMirrorProps> = ({
  deckAPeaks,
  deckBPeaks,
  progressA,
  progressB,
  durationA,
  durationB,
  isPlayingA,
  isPlayingB,
  liteMode = false,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragDeckRef = useRef<DeckId | null>(null);
  const dragStartYRef = useRef(0);
  const dragStartProgRef = useRef(0);
  const smoothSpecRef = useRef<number[]>(new Array(16).fill(0));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastDraw = 0;

    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      if (document.hidden) return;
      if (liteMode && now - lastDraw < 45) return;
      lastDraw = now;

      const dpr = liteMode ? 1 : Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(90, canvas.clientWidth || 180);
      const h = Math.max(90, canvas.clientHeight || 220);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#040610';
      ctx.fillRect(0, 0, w, h);

      const halfW = w / 2;
      const specH = Math.min(34, h * 0.16);
      const waveTop = specH + 4;
      const waveH = h - waveTop - 2;
      const centerY = waveTop + waveH / 2;

      // Top dual LED spectrum bars (blue left, magenta right)
      const cols = 8;
      const rawSpec = djEngine.getSpectrumData(16);
      const cellW = (halfW - 10) / cols;
      for (let side = 0; side < 2; side++) {
        for (let c = 0; c < cols; c++) {
          const idx = side === 0 ? c : cols + c;
          const isActive = side === 0 ? isPlayingA : isPlayingB;
          const target = isActive
            ? Math.max(0.12, rawSpec[idx] || 0)
            : 0.12 + 0.08 * Math.abs(Math.sin(now * 0.002 + idx * 0.5));
          const prev = smoothSpecRef.current[idx] || 0;
          const val = target > prev ? prev + (target - prev) * 0.5 : prev * 0.86;
          smoothSpecRef.current[idx] = val;

          const blocks = Math.max(1, Math.min(7, Math.round(val * 7)));
          const x = (side === 0 ? 4 : halfW + 6) + c * cellW;
          for (let b = 0; b < blocks; b++) {
            const by = specH - (b + 1) * ((specH - 4) / 7);
            ctx.fillStyle = side === 0 ? (b > 4 ? '#5bf0ff' : '#00b4ff') : b > 4 ? '#ff8ee6' : '#f21bb8';
            ctx.fillRect(x, by, Math.max(2, cellW - 2), 2.5);
          }
        }
      }

      // Draw scrolling vertical lane
      const drawLane = (
        peaks: number[],
        prog: number,
        dur: number,
        centerX: number,
        isA: boolean
      ) => {
        const safePeaks =
          peaks.length > 0
            ? peaks
            : Array.from({ length: 180 }, (_, i) => 0.25 + 0.5 * Math.abs(Math.sin(i * 0.3)));
        const safeDur = Math.max(1, dur);
        const curSec = prog * safeDur;
        const windowSec = 9;
        const pxPerSec = waveH / windowSec;
        const step = 3;
        const count = Math.floor(waveH / step);

        for (let i = 0; i < count; i++) {
          const y = waveTop + i * step;
          const sampleSec = curSec + (y - centerY) / pxPerSec;
          if (sampleSec < 0 || sampleSec > safeDur) continue;
          const idx = Math.min(
            safePeaks.length - 1,
            Math.max(0, Math.floor((sampleSec / safeDur) * safePeaks.length))
          );
          const amp = Math.max(0.08, Math.min(1, safePeaks[idx]));
          const halfSpan = amp * (halfW * 0.44);

          if (isA) {
            const below = y > centerY;
            ctx.fillStyle = below
              ? amp > 0.65
                ? '#34f5a1'
                : '#00c8d4'
              : amp > 0.65
                ? '#00e5ff'
                : '#0288ff';
          } else {
            ctx.fillStyle = amp > 0.65 ? '#ff34b8' : '#8e2eff';
          }
          ctx.fillRect(centerX - halfSpan, y, halfSpan * 2, 1.8);
        }
      };

      // Subtle vertical center divider
      ctx.fillStyle = 'rgba(148,163,184,0.28)';
      ctx.fillRect(halfW - 0.5, 0, 1, h);

      drawLane(deckAPeaks, progressA, durationA, halfW / 2, true);
      drawLane(deckBPeaks, progressB, durationB, halfW + halfW / 2, false);

      // Horizontal red playhead line across both lanes
      ctx.fillStyle = '#ff2442';
      if (!liteMode) {
        ctx.shadowColor = '#ff2442';
        ctx.shadowBlur = 6;
      }
      ctx.fillRect(2, centerY - 1, halfW - 4, 2);
      ctx.fillRect(halfW + 2, centerY - 1, halfW - 4, 2);
      ctx.shadowBlur = 0;

      ctx.restore();
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [deckAPeaks, deckBPeaks, progressA, progressB, durationA, durationB, isPlayingA, isPlayingB, liteMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const isLeft = e.clientX - rect.left < rect.width / 2;
    const deckId: DeckId = isLeft ? 'A' : 'B';
    dragDeckRef.current = deckId;
    dragStartYRef.current = e.clientY;
    dragStartProgRef.current = deckId === 'A' ? progressA : progressB;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const deckId = dragDeckRef.current;
    const canvas = canvasRef.current;
    if (!deckId || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dy = e.clientY - dragStartYRef.current;
    const dur = Math.max(1, deckId === 'A' ? durationA : durationB);
    const secDelta = -(dy / Math.max(1, rect.height)) * 9;
    onSeek(deckId, Math.max(0, Math.min(0.995, dragStartProgRef.current + secDelta / dur)));
  };

  const handlePointerUp = () => {
    dragDeckRef.current = null;
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="w-full h-full block cursor-ns-resize touch-none rounded-md border border-slate-700/60"
      aria-label="Center vertical dual waveforms for Deck A and Deck B"
    />
  );
};
