import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, GripVertical, Maximize2, Minimize2, Pencil, Video, X } from 'lucide-react';
import { DeckId, VideoFxState } from '../types/dj';
import { djEngine } from '../audio/djEngine';

export type VideoDockPos = 'left' | 'center' | 'right';

interface VideoCenterProps {
  deckAVideoUrl: string | null;
  deckBVideoUrl: string | null;
  deckAPlaying: boolean;
  deckBPlaying: boolean;
  crossfader: number; // -1 (A) to +1 (B)
  bassEnergy: number; // 0..1
  videoFx: VideoFxState;
  isFullscreen: boolean;
  dockPos: VideoDockPos;
  isDragging?: boolean;
  djLogoName: string;
  liteMode?: boolean;
  onChangeDjLogoName: (name: string) => void;
  onMoveDock: (pos: VideoDockPos) => void;
  onDragStart?: (e: React.PointerEvent<HTMLElement>) => void;
  onDragMove?: (e: React.PointerEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
  onResetDrag?: () => void;
  onToggleFullscreen: () => void;
  onCycleFocus: () => void;
  onImportVideo: (deckId: DeckId) => void;
  onVideoScratchStart?: (deckId: DeckId) => void;
  onVideoScratchMove?: (deckId: DeckId, deltaSec: number, velocity: number) => void;
  onVideoScratchEnd?: (deckId: DeckId) => void;
}

export const VideoCenter: React.FC<VideoCenterProps> = ({
  deckAVideoUrl,
  deckBVideoUrl,
  deckAPlaying,
  deckBPlaying,
  crossfader,
  bassEnergy,
  videoFx,
  isFullscreen,
  dockPos,
  isDragging = false,
  djLogoName,
  liteMode = false,
  onChangeDjLogoName,
  onMoveDock,
  onDragStart,
  onDragMove,
  onDragEnd,
  onResetDrag,
  onToggleFullscreen,
  onCycleFocus,
  onImportVideo,
  onVideoScratchStart,
  onVideoScratchMove,
  onVideoScratchEnd,
}) => {
  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scratchActiveRef = useRef<DeckId | null>(null);
  const scratchLastXRef = useRef(0);
  const scratchLastTRef = useRef(0);
  const [videoScratchBadge, setVideoScratchBadge] = useState<'none' | 'fwd' | 'rev'>('none');
  const [editingLogo, setEditingLogo] = useState(false);
  const [draftLogo, setDraftLogo] = useState(djLogoName);

  useEffect(() => {
    setDraftLogo(djLogoName);
  }, [djLogoName]);

  useEffect(() => {
    if (editingLogo) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingLogo]);

  const commitLogo = () => {
    const cleaned = draftLogo.trim().slice(0, 22);
    onChangeDjLogoName(cleaned || 'VDS.LEGA.DJ');
    setEditingLogo(false);
  };

  // Attach real video DOM elements to the Web Audio mixer graph
  useEffect(() => {
    if (videoARef.current) djEngine.attachVideoElement('A', videoARef.current);
    if (videoBRef.current) djEngine.attachVideoElement('B', videoBRef.current);
  }, []);

  // Compute opacity blend between Deck A video and Deck B video
  let weightB = (crossfader + 1) / 2;
  if (videoFx.focusDeck === 'A') weightB = 0;
  else if (videoFx.focusDeck === 'B') weightB = 1;
  else if (!videoFx.fade) weightB = crossfader >= 0 ? 1 : 0;

  const weightA = 1 - weightB;
  const activeIsB = weightB > 0.5;
  const activePlaying = activeIsB ? deckBPlaying : deckAPlaying;
  const hasAnyVideo = Boolean(deckAVideoUrl || deckBVideoUrl);

  // Animated club VJ visual canvas when no local MP4 is loaded (pulses to real bass FFT!)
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

      const w = Math.max(120, canvas.clientWidth || 320);
      const h = Math.max(80, canvas.clientHeight || 160);
      const scale = liteMode ? 0.75 : 1;
      const cw = Math.floor(w * scale);
      const ch = Math.floor(h * scale);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      ctx.save();
      ctx.scale(scale, scale);

      const t = now * 0.001;
      const energy = (deckAPlaying || deckBPlaying ? 0.25 : 0.06) + bassEnergy * 0.75;

      // Rich midnight club atmosphere transitioning with crossfader
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, `rgba(2, 18, 52, 1)`);
      bg.addColorStop(0.5, `rgba(${Math.round(16 + weightB * 65)}, 8, ${Math.round(58 - weightB * 18)}, 1)`);
      bg.addColorStop(1, `rgba(${Math.round(12 + weightB * 72)}, 4, 24, 1)`);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Sweeping blue & red club laser beams
      const beams = liteMode
        ? [
            { x: w * 0.2, color: 'rgba(0,174,255,0.36)', phase: 0.7 },
            { x: w * 0.8, color: 'rgba(255,20,68,0.38)', phase: 0.2 },
          ]
        : [
            { x: w * 0.14, color: 'rgba(0,174,255,0.42)', phase: 0.7 },
            { x: w * 0.34, color: 'rgba(56,189,248,0.28)', phase: 1.9 },
            { x: w * 0.66, color: 'rgba(255,40,85,0.32)', phase: 2.5 },
            { x: w * 0.86, color: 'rgba(255,20,68,0.45)', phase: 0.2 },
          ];
      beams.forEach((b) => {
        const swing = Math.sin(t * (activePlaying ? 1.65 : 0.45) + b.phase) * w * 0.28;
        ctx.beginPath();
        ctx.moveTo(b.x, 0);
        ctx.lineTo(b.x + swing - 28 - energy * 18, h);
        ctx.lineTo(b.x + swing + 28 + energy * 18, h);
        ctx.closePath();
        ctx.fillStyle = b.color;
        ctx.fill();
      });

      // Center pulsing subwoofer neon ring
      const cx = w / 2;
      const cy = h / 2 + 2;
      const ringR = Math.min(w, h) * (0.28 + energy * 0.16);
      const rad = ctx.createRadialGradient(cx, cy, ringR * 0.15, cx, cy, ringR * 1.45);
      rad.addColorStop(0, `rgba(255, 255, 255, ${0.18 + energy * 0.25})`);
      rad.addColorStop(0.45, activeIsB ? 'rgba(255, 31, 68, 0.38)' : 'rgba(0, 157, 255, 0.38)');
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Stereo spectrum bars pulsing across the floor
      const bars = liteMode ? 16 : 26;
      const bw = (w * 0.82) / bars;
      const startX = w * 0.09;
      for (let i = 0; i < bars; i++) {
        const dist = Math.abs(i - bars / 2) / (bars / 2);
        const wave = Math.abs(Math.sin(t * (activePlaying ? 6.5 : 1.5) + i * 0.55));
        const barH = Math.max(4, (1 - dist * 0.55) * (0.22 + wave * 0.78) * energy * h * 0.62);
        ctx.fillStyle = i < bars / 2 ? 'rgba(0, 184, 255, 0.85)' : 'rgba(255, 36, 76, 0.85)';
        ctx.fillRect(startX + i * bw + 1, h - barH - 6, Math.max(2, bw - 2.5), barH);
      }

      // Stylized DJ booth ring emblem
      ctx.strokeStyle = activeIsB ? '#ff2a54' : '#1cb5ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, ringR * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, ringR * 0.44, t * (activePlaying ? 2 : 0.3), t * (activePlaying ? 2 : 0.3) + Math.PI * 1.35);
      ctx.stroke();

      // Custom DJ name watermark inside the ring when no video is playing
      if (!hasAnyVideo) {
        ctx.font = `800 ${Math.max(9, Math.min(16, Math.round(w * 0.045)))}px "Barlow Condensed", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText((djLogoName || 'VDS.LEGA.DJ').toUpperCase(), cx, cy - 4);
      }

      ctx.restore();
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [deckAPlaying, deckBPlaying, bassEnergy, weightB, activeIsB, activePlaying, liteMode, hasAnyVideo, djLogoName]);

  // Apply real-time Video FX transforms
  const scaleAmt = videoFx.zoom ? 1 + (deckAPlaying || deckBPlaying ? bassEnergy * 0.14 : 0.04) : 1;
  const fxTransform = `${videoFx.mirror ? 'scaleX(-1) ' : ''}scale(${scaleAmt.toFixed(3)})`;
  const fxFilter = videoFx.blur ? 'blur(4px) saturate(1.25)' : 'none';

  return (
    <div
      className={`relative overflow-hidden bg-black border border-slate-400/55 shadow-[inset_0_0_16px_rgba(0,0,0,0.9),0_0_18px_rgba(0,0,0,0.6)] ${
        isFullscreen ? 'fixed inset-0 z-50 border-0 rounded-none' : 'w-full h-full rounded-[6px]'
      }`}
    >
      {/* Live reactive stage visual canvas underneath / fallback */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full transition-opacity duration-300 ${
          hasAnyVideo && ((activeIsB && deckBVideoUrl) || (!activeIsB && deckAVideoUrl))
            ? 'opacity-20'
            : 'opacity-100'
        }`}
        style={{ transform: fxTransform, filter: fxFilter }}
      />

      {/* Deck A Real Video Layer */}
      <video
        ref={videoARef}
        playsInline
        loop
        crossOrigin="anonymous"
        className="absolute inset-0 w-full h-full object-cover transition-opacity"
        style={{
          opacity: deckAVideoUrl ? weightA : 0,
          transitionDuration: videoFx.fade ? '220ms' : '0ms',
          transform: fxTransform,
          filter: fxFilter,
        }}
      />

      {/* Deck B Real Video Layer */}
      <video
        ref={videoBRef}
        playsInline
        loop
        crossOrigin="anonymous"
        className="absolute inset-0 w-full h-full object-cover transition-opacity"
        style={{
          opacity: deckBVideoUrl ? weightB : 0,
          transitionDuration: videoFx.fade ? '220ms' : '0ms',
          transform: fxTransform,
          filter: fxFilter,
        }}
      />

      {/* Subtle vignette scrim + direct Video Scratch touch surface */}
      <div
        onPointerDown={(e) => {
          if (!onVideoScratchStart) return;
          const targetDeck: DeckId =
            videoFx.focusDeck === 'A' ? 'A' : videoFx.focusDeck === 'B' ? 'B' : activeIsB ? 'B' : 'A';
          e.currentTarget.setPointerCapture(e.pointerId);
          scratchActiveRef.current = targetDeck;
          scratchLastXRef.current = e.clientX;
          scratchLastTRef.current = performance.now();
          setVideoScratchBadge('fwd');
          onVideoScratchStart(targetDeck);
        }}
        onPointerMove={(e) => {
          const d = scratchActiveRef.current;
          if (!d || !onVideoScratchMove) return;
          const now = performance.now();
          const dx = e.clientX - scratchLastXRef.current;
          const dt = Math.max(0.008, (now - scratchLastTRef.current) / 1000);
          const dSec = (dx / 140) * 1.4;
          const vel = dSec / dt;
          setVideoScratchBadge(dx < 0 ? 'rev' : 'fwd');
          onVideoScratchMove(d, dSec, vel);
          scratchLastXRef.current = e.clientX;
          scratchLastTRef.current = now;
        }}
        onPointerUp={() => {
          const d = scratchActiveRef.current;
          if (!d) return;
          scratchActiveRef.current = null;
          setVideoScratchBadge('none');
          onVideoScratchEnd?.(d);
        }}
        onPointerCancel={() => {
          const d = scratchActiveRef.current;
          if (!d) return;
          scratchActiveRef.current = null;
          setVideoScratchBadge('none');
          onVideoScratchEnd?.(d);
        }}
        title="Buruta kushoto/kulia hapa kuscratch sauti na video"
        className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/60 cursor-ew-resize touch-none"
      />

      {videoScratchBadge !== 'none' && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-black/85 border border-amber-400 text-[10px] font-mono font-bold text-amber-300 tracking-wider">
          {videoScratchBadge === 'rev' ? '◀ SCRATCH REV' : 'SCRATCH FWD ▶'}
        </div>
      )}

      {/* Top-left Editable DJ Name Badge + Move Left / Drag / Move Right controls */}
      <div className="absolute top-1 left-1 flex items-center gap-0.5 bg-black/82 border border-white/25 rounded px-1 py-0.5 max-w-[68%]">
        {!isFullscreen && !editingLogo && (
          <div className="flex items-center gap-0.5 pr-1 mr-0.5 border-r border-white/20 shrink-0">
            <button
              type="button"
              onClick={() => onMoveDock(dockPos === 'right' ? 'center' : 'left')}
              disabled={dockPos === 'left'}
              title="Hamisha video kushoto"
              aria-label="Move video left"
              className="p-0.5 rounded hover:bg-sky-600 disabled:opacity-30 text-white cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
              onDoubleClick={onResetDrag}
              title="Shika na buruta box la video (double-tap kurudisha katikati)"
              aria-label="Drag video box"
              className={`p-0.5 rounded cursor-grab active:cursor-grabbing touch-none ${
                isDragging ? 'text-amber-300 bg-white/15' : 'text-slate-300 hover:text-amber-300'
              }`}
            >
              <GripVertical className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => onMoveDock(dockPos === 'left' ? 'center' : 'right')}
              disabled={dockPos === 'right'}
              title="Hamisha video kulia"
              aria-label="Move video right"
              className="p-0.5 rounded hover:bg-rose-600 disabled:opacity-30 text-white cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-2.5 h-2.5" />
            </button>
          </div>
        )}

        {editingLogo ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitLogo();
            }}
            className="flex items-center gap-0.5 min-w-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={draftLogo}
              onChange={(e) => setDraftLogo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDraftLogo(djLogoName);
                  setEditingLogo(false);
                }
              }}
              maxLength={22}
              placeholder="Jina la DJ..."
              aria-label="Edit DJ logo name"
              className="w-24 sm:w-28 bg-[#0b1220] border border-sky-400/70 rounded px-1 py-0.5 text-[9.5px] font-bold text-white focus:outline-none"
            />
            <button
              type="submit"
              className="p-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-black cursor-pointer shrink-0"
              title="Hifadhi jina"
              aria-label="Save DJ name"
            >
              <Check className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftLogo(djLogoName);
                setEditingLogo(false);
              }}
              className="p-0.5 rounded bg-slate-700 hover:bg-slate-600 text-white cursor-pointer shrink-0"
              title="Ghairi"
              aria-label="Cancel editing DJ name"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setEditingLogo(true)}
            title="Bonyeza kubadilisha jina la nembo ya DJ"
            aria-label="Edit DJ logo name"
            className="flex items-center gap-1 min-w-0 px-0.5 rounded hover:bg-white/10 cursor-pointer group"
          >
            <span className="font-display italic font-extrabold text-[10px] leading-none text-white truncate max-w-[90px] sm:max-w-[125px] uppercase">
              {djLogoName || 'VDS.LEGA.DJ'}
            </span>
            <span className="inline-flex items-center justify-center w-2.5 h-2.5 rounded-[2px] bg-[#ff1f3d] text-[6px] text-white shrink-0">
              ▶
            </span>
            <Pencil className="w-2.5 h-2.5 text-slate-400 group-hover:text-amber-300 shrink-0" />
          </button>
        )}
      </div>

      {/* Top-right HD VIDEO badge & fullscreen toggle */}
      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={onCycleFocus}
          title="Switch central video output (Auto / Deck A / Deck B)"
          className="bg-black/75 hover:bg-black border border-white/25 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white cursor-pointer"
        >
          {videoFx.focusDeck === 'auto' ? (activeIsB ? 'AUTO·B' : 'AUTO·A') : `DECK ${videoFx.focusDeck}`}
        </button>
        <span className="bg-amber-400 text-black font-display font-extrabold text-[9px] leading-none px-1 py-0.5 rounded-[2px]">
          HD
        </span>
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? 'Exit Full-Screen Video' : 'Full-Screen Video Output'}
          className="bg-black/75 hover:bg-black border border-white/25 rounded p-1 text-white cursor-pointer"
          aria-label="Toggle fullscreen video output"
        >
          {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        </button>
      </div>

      {/* Center prompt only when no MP4 is loaded (subtle, non-intrusive) */}
      {!hasAnyVideo && (
        <div className="absolute inset-x-0 bottom-1.5 flex items-center justify-center gap-2 px-2">
          <button
            type="button"
            onClick={() => onImportVideo('A')}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-sky-600/85 hover:bg-sky-500 text-white text-[9px] font-bold border border-sky-300/60 cursor-pointer"
          >
            <Video className="w-2.5 h-2.5" /> Video A
          </button>
          <button
            type="button"
            onClick={() => onImportVideo('B')}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600/85 hover:bg-rose-500 text-white text-[9px] font-bold border border-rose-300/60 cursor-pointer"
          >
            <Video className="w-2.5 h-2.5" /> Video B
          </button>
        </div>
      )}
    </div>
  );
};
