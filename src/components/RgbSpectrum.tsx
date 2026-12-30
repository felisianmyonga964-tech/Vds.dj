import React, { useEffect, useRef } from 'react';
import { djEngine } from '../audio/djEngine';

interface RgbSpectrumProps {
  isPlaying: boolean;
  bars?: number;
  liteMode?: boolean;
}

/**
 * Real-time vertical rising RGB Spectrum Waveform Analyzer
 * Driven by Web Audio AnalyserNode FFT frequency bins with smooth peak-hold caps.
 */
export const RgbSpectrum: React.FC<RgbSpectrumProps> = ({ isPlaying, bars = 36, liteMode = false }) => {
  const effectiveBars = liteMode ? Math.min(20, bars) : bars;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<number[]>(new Array(bars).fill(0));
  const peaksRef = useRef<number[]>(new Array(bars).fill(0));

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
      if (liteMode && now - lastDraw < 34) return;
      lastDraw = now;

      const dpr = liteMode ? 1 : Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 38;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Deep dark studio strip backing
      ctx.fillStyle = 'rgba(4, 7, 14, 0.96)';
      ctx.fillRect(0, 0, w, h);

      // Subtle horizontal LED gridlines
      if (!liteMode) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.lineWidth = 1;
        for (let gy = 6; gy < h; gy += 6) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }
      }

      const raw = djEngine.getSpectrumData(effectiveBars);
      const t = now * 0.004;
      const step = w / effectiveBars;
      const barW = Math.max(2, step - 1.6);

      for (let i = 0; i < effectiveBars; i++) {
        // Gentle idle breathing ripple when paused so the center RGB strip stays stylish
        const idle = isPlaying
          ? 0.06
          : 0.08 + 0.06 * Math.abs(Math.sin(t + i * 0.32));
        const target = Math.max(idle, raw[i] || 0);
        const cur = smoothedRef.current[i] || 0;
        const next = target > cur ? cur + (target - cur) * 0.55 : cur * 0.84;
        smoothedRef.current[i] = next;

        const peak = peaksRef.current[i] || 0;
        peaksRef.current[i] = next >= peak ? next : Math.max(0, peak - 0.015);

        const barH = Math.max(2, next * (h - 4));
        const x = i * step + (step - barW) / 2;
        const y = h - barH - 1;

        // Rising RGB spectrum color across frequency range + vertical neon brightness
        const hue = (i / effectiveBars) * 320 + ((now * 0.02) % 360);
        const hueBottom = hue % 360;
        const hueTop = (hue + 55) % 360;
        const grad = ctx.createLinearGradient(0, h, 0, Math.max(0, y - 2));
        grad.addColorStop(0, `hsl(${hueBottom}, 100%, 48%)`);
        grad.addColorStop(0.6, `hsl(${(hueBottom + 28) % 360}, 100%, 58%)`);
        grad.addColorStop(1, `hsl(${hueTop}, 100%, 66%)`);

        ctx.fillStyle = grad;
        if (!liteMode) {
          ctx.shadowColor = `hsl(${hueTop}, 100%, 55%)`;
          ctx.shadowBlur = next > 0.35 ? 8 : 3;
        }

        // Segmented upward-rising bar blocks
        const segH = liteMode ? 4 : 3;
        const segGap = liteMode ? 1.5 : 1.2;
        for (let sy = h - 2; sy > y; sy -= segH + segGap) {
          const drawH = Math.min(segH, sy - y);
          if (drawH > 0.5) {
            ctx.fillRect(x, sy - drawH, barW, drawH);
          }
        }

        // Crisp white peak-hold cap
        const peakY = Math.max(1, h - peaksRef.current[i] * (h - 4) - 2);
        ctx.shadowBlur = liteMode ? 0 : 4;
        if (!liteMode) ctx.shadowColor = '#ffffff';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillRect(x, peakY, barW, 1.8);
      }

      ctx.restore();
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, effectiveBars, liteMode]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block rounded-[5px] border border-slate-600/60"
      aria-label="Live RGB Spectrum Waveform Analyzer"
    />
  );
};
