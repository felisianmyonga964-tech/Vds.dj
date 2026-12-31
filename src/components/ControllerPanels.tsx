import React from 'react';
import {
  Activity,
  Disc3,
  Download,
  FolderOpen,
  ListMusic,
  Maximize,
  Mic,
  Music,
  Palette,
  Plus,
  Settings,
  Square,
  Trash2,
  Upload,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
  AudioFxKey,
  AudioFxState,
  CustomSample,
  DeckId,
  DeckState,
  JingleId,
  RecordingItem,
  SamplerPadId,
  ScratchFxType,
  VideoFxMode,
  VideoFxState,
} from '../types/dj';

function formatRecClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/* 1. SLIDE-OVER MENU DRAWER */
interface MenuDrawerProps {
  skin: 'hardware' | 'djay';
  onOpenPanel: (panel: 'music' | 'videos' | 'playlist' | 'fx' | 'sampler' | 'rec' | 'settings' | 'more') => void;
  onShowVideoInCenter: () => void;
  onToggleSkin: () => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

export const MenuDrawer: React.FC<MenuDrawerProps> = ({
  skin,
  onOpenPanel,
  onShowVideoInCenter,
  onToggleSkin,
  onToggleFullscreen,
  onClose,
}) => {
  const items = [
    { id: 'music' as const, label: 'Music Library', sub: 'Import & load audio tracks', icon: Music, color: 'text-sky-400' },
    { id: 'videos' as const, label: 'Video Library', sub: 'Import MP4 / WebM videos', icon: Video, color: 'text-pink-400' },
    { id: 'playlist' as const, label: 'Playlists', sub: 'Organize DJ sets offline', icon: ListMusic, color: 'text-amber-400' },
    { id: 'fx' as const, label: 'FX & Scratch Pads', sub: '11 FX, Hot Cues, Auto Scratch', icon: Activity, color: 'text-fuchsia-400' },
    { id: 'sampler' as const, label: 'Sampler & Jingles', sub: 'Sound pads & phone jingles', icon: Volume2, color: 'text-cyan-400' },
    { id: 'rec' as const, label: 'Recording Studio', sub: 'Record & download mixes', icon: Mic, color: 'text-rose-400' },
    { id: 'settings' as const, label: 'Settings', sub: 'Audio, skin, Lite Mode, DJ logo', icon: Settings, color: 'text-slate-200' },
    { id: 'more' as const, label: 'Jingles & APK Files', sub: 'Manage slots & Android starter', icon: FolderOpen, color: 'text-emerald-400' },
  ];

  return (
    <div
      className="fixed top-[46px] bottom-[56px] inset-x-0 z-40 flex bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="w-[270px] max-w-[82vw] h-full bg-[#070b18]/98 border-r border-cyan-500/35 flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800">
          <span className="font-display font-extrabold text-base tracking-wider text-white uppercase">
            Controller Menu
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenPanel(item.id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/8 text-left cursor-pointer transition-colors"
              >
                <Icon className={`w-4 h-4 shrink-0 ${item.color}`} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight">{item.label}</div>
                  <div className="text-[10px] text-slate-400 truncate">{item.sub}</div>
                </div>
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-slate-800 grid grid-cols-1 gap-1.5 px-1">
            <button
              type="button"
              onClick={() => {
                onShowVideoInCenter();
                onClose();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-xs font-bold text-cyan-200 cursor-pointer"
            >
              <Video className="w-4 h-4" /> Show HD Video Booth
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onToggleSkin}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[11px] font-bold text-white cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5 text-fuchsia-400" />
                {skin === 'djay' ? 'Neon' : 'Classic'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleFullscreen();
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[11px] font-bold text-white cursor-pointer"
              >
                <Maximize className="w-3.5 h-3.5 text-sky-400" /> Fullscreen
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

/* 2. COLLAPSIBLE FX, HOT CUE, AUTO-SCRATCH & VIDEO FX PANEL */
interface FxPanelProps {
  fxState: AudioFxState;
  videoFx: VideoFxState;
  deckA: DeckState;
  deckB: DeckState;
  activeScratchPad: string | null;
  onToggleFx: (key: AudioFxKey) => void;
  onUpdateFx: (patch: Partial<AudioFxState>) => void;
  onToggleVideoFx: (key: VideoFxMode) => void;
  onHotCue: (deckId: DeckId, slot: number, clearOnly?: boolean) => void;
  onScratchFx: (deckId: DeckId, fx: ScratchFxType) => void;
  onClose: () => void;
}

const FX_LABELS: Record<AudioFxKey, string> = {
  echo: 'Echo',
  reverb: 'Reverb',
  flanger: 'Flanger',
  filter: 'LPF',
  delay: 'Delay',
  bitcrush: 'Crush',
  gate: 'Gate',
  phaser: 'Phaser',
  chorus: 'Chorus',
  hpf: 'HPF',
  brake: 'Brake',
};

export const FxPanel: React.FC<FxPanelProps> = ({
  fxState,
  videoFx,
  deckA,
  deckB,
  activeScratchPad,
  onToggleFx,
  onUpdateFx,
  onToggleVideoFx,
  onHotCue,
  onScratchFx,
  onClose,
}) => {
  const allKeys = Object.keys(FX_LABELS) as AudioFxKey[];
  const clearAll = () => {
    const patch: Partial<AudioFxState> = {};
    allKeys.forEach((k) => {
      patch[k] = false;
    });
    onUpdateFx(patch);
  };

  return (
    <div
      className="fixed top-[46px] bottom-[56px] inset-x-0 z-40 flex items-start justify-center p-2 sm:p-3 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-full flex flex-col overflow-hidden rounded-xl bg-[#070c1a]/98 border border-cyan-400/40 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-fuchsia-400" />
            <h2 className="font-display font-extrabold text-base tracking-wider text-white uppercase">
              Audio FX, Hot Cues & Scratch
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearAll}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer"
            >
              Clear All
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Close FX panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Audio Effects Grid */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
              11 Live Audio Effects
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {allKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onToggleFx(key)}
                  className={`h-9 rounded-lg text-xs font-bold cursor-pointer transition-all border ${
                    fxState[key]
                      ? 'bg-fuchsia-600 border-fuchsia-300 text-white shadow-[0_0_12px_rgba(217,70,239,0.5)]'
                      : 'bg-[#101628] border-slate-700/70 text-slate-200 hover:border-fuchsia-400/60'
                  }`}
                >
                  {FX_LABELS[key]}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Wet Mix</span>
                  <span className="font-mono tabular-nums text-fuchsia-300">{Math.round(fxState.wetMix * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.95}
                  step={0.01}
                  value={fxState.wetMix}
                  onChange={(e) => onUpdateFx({ wetMix: parseFloat(e.target.value) })}
                  className="w-full accent-fuchsia-400 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Filter Sweep</span>
                  <span className="font-mono tabular-nums text-cyan-300">{Math.round(fxState.filterFreq * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={fxState.filterFreq}
                  onChange={(e) => onUpdateFx({ filterFreq: parseFloat(e.target.value) })}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Video FX toggles */}
            <div className="pt-2 border-t border-slate-800">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-1.5">
                Video FX
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['fade', 'zoom', 'mirror', 'blur'] as VideoFxMode[]).map((vfx) => (
                  <button
                    key={vfx}
                    type="button"
                    onClick={() => onToggleVideoFx(vfx)}
                    className={`h-8 rounded-lg text-[11px] font-bold capitalize cursor-pointer border ${
                      videoFx[vfx]
                        ? 'bg-sky-500 border-sky-200 text-white'
                        : 'bg-[#101628] border-slate-700/70 text-slate-300 hover:border-sky-400/60'
                    }`}
                  >
                    {vfx}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hot Cues & Auto Scratch FX for Deck A & B */}
          <div className="space-y-3">
            {([
              { id: 'A' as DeckId, state: deckA, accent: 'cyan' },
              { id: 'B' as DeckId, state: deckB, accent: 'pink' },
            ]).map(({ id, state, accent }) => (
              <div key={id} className="space-y-1.5 pb-2 border-b last:border-b-0 border-slate-800">
                <div
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    accent === 'cyan' ? 'text-cyan-300' : 'text-pink-300'
                  }`}
                >
                  Deck {id} · Hot Cues & Auto Scratch
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {state.hotCues.map((pt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onHotCue(id, idx, false)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onHotCue(id, idx, true);
                      }}
                      className={`h-8 rounded-lg text-[11px] font-mono font-bold cursor-pointer border ${
                        pt !== null
                          ? accent === 'cyan'
                            ? 'bg-cyan-500 text-black border-cyan-200'
                            : 'bg-pink-500 text-white border-pink-200'
                          : 'bg-[#101628] border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {pt !== null ? `C${idx + 1} ${formatDuration(pt)}` : `Cue ${idx + 1}`}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['baby', 'chirp', 'crab', 'spin'] as ScratchFxType[]).map((fx) => {
                    const active = activeScratchPad === `${id}-${fx}`;
                    return (
                      <button
                        key={fx}
                        type="button"
                        onClick={() => onScratchFx(id, fx)}
                        className={`h-8 rounded-lg text-[11px] font-bold uppercase cursor-pointer border ${
                          active
                            ? 'bg-amber-400 text-black border-white'
                            : 'bg-[#151a2e] border-amber-500/35 text-amber-200 hover:bg-amber-500/20'
                        }`}
                      >
                        {fx}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 3. COLLAPSIBLE SAMPLER & PHONE JINGLES PANEL */
interface SamplerPanelProps {
  customSamples: CustomSample[];
  activeSamplerPad: SamplerPadId | null;
  jingleVolume: number;
  onTriggerSampler: (padId: SamplerPadId) => void;
  onPickJingleFile: (id: JingleId) => void;
  onChangeJingleVolume: (vol: number) => void;
  onManageJingles: () => void;
  onClose: () => void;
}

export const SamplerPanel: React.FC<SamplerPanelProps> = ({
  customSamples,
  activeSamplerPad,
  jingleVolume,
  onTriggerSampler,
  onPickJingleFile,
  onChangeJingleVolume,
  onManageJingles,
  onClose,
}) => (
  <div
    className="fixed top-[46px] bottom-[56px] inset-x-0 z-40 flex items-start justify-center p-2 sm:p-3 bg-black/55 backdrop-blur-[2px]"
    onClick={onClose}
  >
    <div
      className="w-full max-w-2xl max-h-full flex flex-col overflow-hidden rounded-xl bg-[#070c1a]/98 border border-amber-400/40 shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-amber-400" />
          <h2 className="font-display font-extrabold text-base tracking-wider text-white uppercase">
            Sampler & Phone Jingles
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onManageJingles}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[11px] font-bold text-amber-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Manage
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            aria-label="Close sampler panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2">
            Club FX Pads
          </div>
          <div className="grid grid-cols-4 gap-2">
            {([
              { id: 'applause', label: 'Applause' },
              { id: 'horn', label: 'Air Horn' },
              { id: 'siren', label: 'Siren' },
              { id: 'boom', label: 'Sub Boom' },
            ] as const).map((pad) => {
              const lit = activeSamplerPad === pad.id;
              return (
                <button
                  key={pad.id}
                  type="button"
                  onClick={() => onTriggerSampler(pad.id)}
                  className={`h-14 rounded-xl text-xs font-extrabold uppercase tracking-wide cursor-pointer transition-all border ${
                    lit
                      ? 'bg-amber-400 text-black border-white shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                      : 'bg-[#11172a] border-amber-400/35 text-amber-100 hover:bg-amber-500/20'
                  }`}
                >
                  {pad.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              Offline Phone Jingles
            </span>
            <div className="flex items-center gap-2 w-44">
              <span className="text-[10px] text-slate-400">Vol</span>
              <input
                type="range"
                min={0.1}
                max={1.2}
                step={0.05}
                value={jingleVolume}
                onChange={(e) => onChangeJingleVolume(parseFloat(e.target.value))}
                className="flex-1 accent-amber-400 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-[10px] text-amber-300 w-8 text-right">
                {Math.round(jingleVolume * 100)}%
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {customSamples.map((slot) => {
              const lit = activeSamplerPad === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    if (slot.loaded) onTriggerSampler(slot.id);
                    else onPickJingleFile(slot.id);
                  }}
                  className={`h-14 px-2 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer border transition-all ${
                    lit
                      ? 'bg-cyan-400 text-black border-white'
                      : slot.loaded
                        ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100 hover:bg-cyan-500/25'
                        : 'bg-[#101628] border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {!slot.loaded && <Upload className="w-3.5 h-3.5" />}
                  <span className="truncate max-w-full">{slot.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  </div>
);

/* 4. COLLAPSIBLE RECORDING PANEL */
interface RecordingPanelProps {
  isRecording: boolean;
  recordingSec: number;
  recordings: RecordingItem[];
  onToggleRecording: () => void;
  onDeleteRecording: (id: string) => void;
  onClose: () => void;
}

export const RecordingPanel: React.FC<RecordingPanelProps> = ({
  isRecording,
  recordingSec,
  recordings,
  onToggleRecording,
  onDeleteRecording,
  onClose,
}) => (
  <div
    className="fixed top-[46px] bottom-[56px] inset-x-0 z-40 flex items-start justify-end p-2 sm:p-3 bg-black/55 backdrop-blur-[2px]"
    onClick={onClose}
  >
    <div
      className="w-full max-w-md max-h-full flex flex-col overflow-hidden rounded-xl bg-[#070c1a]/98 border border-rose-500/45 shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <Mic className="w-4 h-4 text-rose-400" />
          <h2 className="font-display font-extrabold text-base tracking-wider text-white uppercase">
            Mix Recorder
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          aria-label="Close recording panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div>
          <div className="font-mono tabular-nums text-2xl font-bold text-white leading-none">
            {formatRecClock(recordingSec)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {isRecording ? 'Recording master output live...' : 'Ready to record your live mix'}
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleRecording}
          className={`px-4 h-11 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer border transition-all ${
            isRecording
              ? 'bg-slate-800 border-rose-400 text-rose-200 hover:bg-rose-950'
              : 'bg-rose-600 border-rose-300 text-white hover:bg-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.5)]'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current" /> Stop & Save
            </>
          ) : (
            <>
              <span className="w-2.5 h-2.5 rounded-full bg-white" /> Start REC
            </>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {recordings.length === 0 ? (
          <div className="text-center py-6 space-y-1.5">
            <Disc3 className="w-8 h-8 text-slate-600 mx-auto" />
            <p className="text-xs text-slate-400">Saved recordings will appear here for playback and download.</p>
          </div>
        ) : (
          recordings.map((rec) => (
            <div
              key={rec.id}
              className="p-2.5 rounded-lg bg-[#0d1326] border border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{rec.name}</div>
                  <div className="text-[10px] font-mono tabular-nums text-slate-400">
                    {formatDuration(rec.duration)} · {formatSize(rec.size)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={rec.url}
                    download={`${rec.name}.webm`}
                    className="px-2.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-bold flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> Save
                  </a>
                  <button
                    type="button"
                    onClick={() => onDeleteRecording(rec.id)}
                    className="p-1.5 rounded bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                    aria-label="Delete recording"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <audio controls src={rec.url} className="w-full h-8" />
            </div>
          ))
        )}
      </div>
    </div>
  </div>
);
