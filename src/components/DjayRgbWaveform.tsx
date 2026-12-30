import React, { useEffect, useRef } from 'react';
import { DeckId } from '../types/dj';
import { djEngine } from '../audio/djEngine';

interface DjayRgbWaveformProps {
  deckAPeaks: number[];
  deckBPeaks: number[];
  progressA: number;
  progressB: number;
  durationA: number;
  durationB: number;
  bpmA: number;
  bpmB: number;
  isPlayingA: boolean;
  isPlayingB: boolean;
  waveformStyle?: 'mirror' | 'bars';
  liteMode?: boolean;
  onSeek: (deckId: DeckId, fraction: number) => void;
}

/**
 * Algoriddim djay-style dual stacked RGB scrolling waveforms meeting at a center white playhead
 * with upward-rising live FFT RGB spectrum bars pulsing subtly behind the center bridge.
 */
export const DjayRgbWaveform: React.FC<DjayRgbWaveformProps> = ({
  deckAPeaks,
  deckBPeaks,
  progressA,
  progressB,
  durationA,
  durationB,
  bpmA,
  bpmB,
  isPlayingA,
  isPlayingB,
  waveformStyle = 'mirror',
  liteMode = false,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragDeckRef = useRef<DeckId | null>(null);
  const dragStartXRef = useRef(0);
  const dragStartProgRef = useRef(0);
  const smoothSpecRef = useRef<number[]>(new Array(44).fill(0));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const drawLane = (
      peaks: number[],
      progress: number,
      duration: number,
      bpm: number,
      yTop: number,
      laneH: number,
      isDeckA: boolean,
      w: number,
      centerX: number
    ) => {
      const safePeaks =
        peaks.length > 0
          ? peaks
          : Array.from({ length: 180 }, (_, i) => 0.3 + 0.5 * Math.abs(Math.sin(i * 0.25)));
      const midY = yTop + laneH / 2;
      const barStep = liteMode ? 4.4 : 3.2;
      const barW = liteMode ? 2.8 : 2.1;
      // Show ~10 seconds across the full width so beat-matching feels like djay Pro
      const windowSec = 10;
      const curSec = Math.max(0, progress * Math.max(1, duration));
      const pixelsPerSec = w / windowSec;

      // Subtle lane backing
      ctx.fillStyle = isDeckA ? 'rgba(0, 26, 56, 0.52)' : 'rgba(48, 6, 20, 0.52)';
      ctx.fillRect(0, yTop, w, laneH);

      // Draw scrolling RGB frequency-colored waveform bars
      const count = Math.floor(w / barStep);
      for (let i = 0; i < count; i++) {
        const x = i * barStep;
        const secOffset = (x - centerX) / pixelsPerSec;
        const sampleSec = curSec + secOffset;
        if (sampleSec < 0 || (duration > 0 && sampleSec > duration)) continue;

        const norm = duration > 0 ? sampleSec / duration : 0;
        const idx = Math.min(safePeaks.length - 1, Math.max(0, Math.floor(norm * safePeaks.length)));
        const amp = Math.max(0.08, Math.min(1, safePeaks[idx]));
        const energy = amp;

        // Classic Serato/djay RGB frequency color mapping:
        let r = 0;
        let g = 180;
        let b = 255;
        if (energy > 0.78) {
          r = 255;
          g = isDeckA ? 45 : 25;
          b = isDeckA ? 140 : 90;
        } else if (energy > 0.58) {
          r = isDeckA ? 0 : 255;
          g = isDeckA ? 235 : 155;
          b = isDeckA ? 150 : 35;
        } else if (energy > 0.36) {
          r = isDeckA ? 30 : 255;
          g = isDeckA ? 155 : 65;
          b = isDeckA ? 255 : 120;
        } else {
          r = isDeckA ? 14 : 185;
          g = isDeckA ? 95 : 20;
          b = isDeckA ? 245 : 145;
        }

        const passed = x <= centerX;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${passed ? 0.96 : 0.68})`;
        if (waveformStyle === 'bars') {
          const barH = energy * (laneH - 2);
          ctx.fillRect(x, yTop + laneH - barH, barW, barH);
        } else {
          const drawH = energy * (laneH * 0.46);
          ctx.fillRect(x, midY - drawH, barW, drawH * 2);
        }
      }

      // Crisp scrolling beat-grid vertical tick markers
      const beatSec = 60 / Math.max(60, bpm);
      const firstBeat = Math.floor((curSec - windowSec / 2) / beatSec);
      const lastBeat = Math.ceil((curSec + windowSec / 2) / beatSec);
      for (let b = firstBeat; b <= lastBeat; b++) {
        if (b < 0) continue;
        const bx = centerX + (b * beatSec - curSec) * pixelsPerSec;
        if (bx < 0 || bx > w) continue;
        const isBar = b % 4 === 0;
        ctx.fillStyle = isBar ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.22)';
        ctx.fillRect(bx - 0.5, isBar ? yTop : midY - 4, isBar ? 1.5 : 1, isBar ? laneH : 8);
      }
    };

    let lastDraw = 0;
    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      if (document.hidden) return;
      if (liteMode && now - lastDraw < 33) return;
      lastDraw = now;

      const dpr = liteMode ? 1 : Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 640;
      const h = canvas.clientHeight || 64;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Pure black djay-style waveform stage
      ctx.fillStyle = '#03050c';
      ctx.fillRect(0, 0, w, h);

      const centerX = w / 2;
      const laneH = (h - 2) / 2;

      // Subtle rising RGB Spectrum bars behind the center waveform lanes
      const bins = liteMode ? 24 : 44;
      const rawSpec = djEngine.getSpectrumData(bins);
      const step = w / bins;
      for (let i = 0; i < bins; i++) {
        const idle = isPlayingA || isPlayingB ? 0.04 : 0.05 + 0.03 * Math.abs(Math.sin(now * 0.003 + i * 0.3));
        const target = Math.max(idle, rawSpec[i] || 0);
        const cur = smoothSpecRef.current[i] || 0;
        const next = target > cur ? cur + (target - cur) * 0.5 : cur * 0.85;
        smoothSpecRef.current[i] = next;
        const bh = next * h * 0.72;
        const hue = (i / bins) * 320 + ((now * 0.025) % 360);
        ctx.fillStyle = `hsla(${hue % 360}, 100%, 55%, 0.18)`;
        ctx.fillRect(i * step + 1, h - bh, Math.max(2, step - 2), bh);
      }

      // Deck A (Top lane) & Deck B (Bottom lane)
      drawLane(deckAPeaks, progressA, durationA, bpmA, 0, laneH, true, w, centerX);
      // Hairline divider between A & B
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(0, laneH, w, 2);
      drawLane(deckBPeaks, progressB, durationB, bpmB, laneH + 2, laneH, false, w, centerX);

      // Iconic djay bright white center vertical playhead line + top/bottom triangles
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      if (!liteMode) {
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.moveTo(centerX, 0);
      ctx.lineTo(centerX, h);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(centerX - 5, 0);
      ctx.lineTo(centerX + 5, 0);
      ctx.lineTo(centerX, 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(centerX - 5, h);
      ctx.lineTo(centerX + 5, h);
      ctx.lineTo(centerX, h - 6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [deckAPeaks, deckBPeaks, progressA, progressB, durationA, durationB, bpmA, bpmB, isPlayingA, isPlayingB, waveformStyle, liteMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const isTop = e.clientY - rect.top < rect.height / 2;
    const deckId: DeckId = isTop ? 'A' : 'B';
    dragDeckRef.current = deckId;
    dragStartXRef.current = e.clientX;
    dragStartProgRef.current = deckId === 'A' ? progressA : progressB;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const deckId = dragDeckRef.current;
    const canvas = canvasRef.current;
    if (!deckId || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dx = e.clientX - dragStartXRef.current;
    const dur = Math.max(1, deckId === 'A' ? durationA : durationB);
    // Drag left advances track forward, drag right pulls track backward (natural djay touch feel)
    const secDelta = -(dx / Math.max(1, rect.width)) * 10;
    const nextProg = Math.max(0, Math.min(0.995, dragStartProgRef.current + secDelta / dur));
    onSeek(deckId, nextProg);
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
      className="w-full h-full block cursor-ew-resize touch-none border-y border-slate-600/60"
      aria-label="Center dual RGB scrolling waveforms for Deck A and Deck B"
    />
  );
};
