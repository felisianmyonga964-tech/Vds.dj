import React, { useEffect, useRef } from 'react';
import { djEngine } from '../audio/djEngine';

interface CenterDotVisualizerProps {
  isPlaying: boolean;
  liteMode?: boolean;
}

/**
 * Compact audio-reactive dual blue/magenta dot matrix cluster in the top center bridge,
 * matching the approved VDS.LEGA.DJ controller layout.
 */
export const CenterDotVisualizer: React.FC<CenterDotVisualizerProps> = ({
  isPlaying,
  liteMode = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
      if (liteMode && now - lastDraw < 55) return;
      lastDraw = now;

      const dpr = liteMode ? 1 : Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(90, canvas.clientWidth || 160);
      const h = Math.max(40, canvas.clientHeight || 64);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#03050d';
      ctx.fillRect(0, 0, w, h);

      const spec = djEngine.getSpectrumData(16);
      const cx = w / 2;
      const cy = h / 2;
      const t = now * 0.0025;

      // Two curved wings of glowing dots: cyan left, magenta right
      const rows = 5;
      const cols = 4;
      for (let side = -1; side <= 1; side += 2) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = (r * cols + c) % spec.length;
            const amp = isPlaying ? Math.max(0.25, spec[idx] || 0) : 0.25 + 0.2 * Math.sin(t + r + c);
            const curve = Math.sin((r / (rows - 1)) * Math.PI);
            const x = cx + side * (12 + c * (w * 0.075) + curve * 8 + amp * 3);
            const y = cy + (r - (rows - 1) / 2) * (h * 0.16);
            const rad = 1.6 + amp * 1.9;
            ctx.fillStyle =
              side === -1
                ? amp > 0.6
                  ? '#5bf0ff'
                  : '#00aaff'
                : amp > 0.6
                  ? '#ff85df'
                  : '#f21bb8';
            ctx.beginPath();
            ctx.arc(x, y, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.restore();
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, liteMode]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block rounded-md"
      aria-hidden="true"
    />
  );
};
