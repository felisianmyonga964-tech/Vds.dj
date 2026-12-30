import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Crown,
  FolderOpen,
  GripVertical,
  Headphones,
  Home,
  ListMusic,
  Maximize,
  Menu,
  Mic,
  MoreHorizontal,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCw,
  Settings,
  Upload,
  Video,
  Volume2,
} from 'lucide-react';
import {
  AppTab,
  AudioFxKey,
  AudioFxState,
  CustomSample,
  DeckEq,
  DeckId,
  DeckState,
  DjSettings,
  JingleId,
  MediaTrack,
  Playlist,
  RecordingItem,
  SamplerPadId,
  ScratchFxType,
  VideoFxMode,
  VideoFxState,
} from './types/dj';
import { djEngine } from './audio/djEngine';
import { deleteJingleFromDb, loadAllJinglesFromDb, saveJingleToDb, updateJingleLabelInDb } from './storage/jingleStore';
import { JogWheel } from './components/JogWheel';
import { DjayRgbWaveform } from './components/DjayRgbWaveform';
import { EqKnob } from './components/EqKnob';
import { VerticalFader } from './components/VerticalFader';
import { VuMeter } from './components/VuMeter';
import { RgbSpectrum } from './components/RgbSpectrum';
import { VideoCenter, VideoDockPos } from './components/VideoCenter';
import { LibraryView } from './components/LibraryView';
import { SettingsView } from './components/SettingsView';
import { MoreView } from './components/MoreView';

const BUILTIN_TRACKS: MediaTrack[] = [
  {
    id: 'builtin-amapiano-vibe',
    title: 'Amapiano Vibe - January Mix',
    artist: 'VDS.LEGA.DJ Studio',
    kind: 'audio',
    duration: 16.84,
    bpm: 114.0,
    source: 'builtin',
    builtinPreset: 'amapiano_vibe',
    addedAt: 1,
  },
  {
    id: 'builtin-siyajabula',
    title: 'Siyajabula Amapiano Remix',
    artist: 'VDS.LEGA.DJ Studio',
    kind: 'audio',
    duration: 16.27,
    bpm: 118.0,
    source: 'builtin',
    builtinPreset: 'siyajabula',
    addedAt: 2,
  },
  {
    id: 'builtin-afro-tech',
    title: 'Midnight Afro Tech Club Cut',
    artist: 'VDS.LEGA.DJ Studio',
    kind: 'audio',
    duration: 15.48,
    bpm: 124.0,
    source: 'builtin',
    builtinPreset: 'afro_tech',
    addedAt: 3,
  },
  {
    id: 'builtin-sunset-log',
    title: 'Deep Sunset Log Drum Session',
    artist: 'VDS.LEGA.DJ Studio',
    kind: 'audio',
    duration: 17.14,
    bpm: 112.0,
    source: 'builtin',
    builtinPreset: 'sunset_log',
    addedAt: 4,
  },
];

const DEFAULT_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-opening-set',
    name: 'Amapiano Opening Set',
    trackIds: ['builtin-amapiano-vibe', 'builtin-siyajabula', 'builtin-sunset-log'],
    createdAt: 1,
  },
  {
    id: 'pl-peak-hour',
    name: 'Peak Hour Club Mix',
    trackIds: ['builtin-afro-tech', 'builtin-siyajabula'],
    createdAt: 2,
  },
];

const detectLowRamDevice = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return typeof mem === 'number' && mem <= 4;
};

const DEFAULT_SETTINGS: DjSettings = {
  masterVolume: 0.88,
  jingleVolume: 0.92,
  headphonesEnabled: false,
  autoSyncOnLoad: false,
  crossfaderCurve: 'smooth',
  waveformStyle: 'mirror',
  scratchSensitivity: 1.0,
  scratchFeel: 'balanced',
  audioLatencyMode: detectLowRamDevice() ? 'balanced' : 'interactive',
  liteMode: detectLowRamDevice(),
  djLogoName: 'VDS.LEGA.DJ',
  skin: 'hardware',
};

function createInitialDeck(track: MediaTrack): DeckState {
  const placeholderPeaks = Array.from({ length: 180 }, (_, i) => {
    const v = 0.28 + 0.52 * Math.abs(Math.sin(i * 0.24 + (track.id.includes('siya') ? 1.4 : 0))) + 0.18 * Math.abs(Math.cos(i * 0.9));
    return Math.min(0.98, Math.max(0.12, v));
  });
  return {
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    kind: track.kind,
    videoUrl: null,
    isPlaying: false,
    isScratching: false,
    currentTime: 0,
    duration: track.duration,
    baseBpm: track.bpm,
    tempo: 0,
    cuePoint: 0,
    volume: 0.86,
    eq: { high: 0, mid: 0, low: 0 },
    headphoneCue: false,
    hotCues: [null, null, null, null],
    peaks: placeholderPeaks,
    isLoaded: false,
  };
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRecClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [tracks, setTracks] = useState<MediaTrack[]>(BUILTIN_TRACKS);
  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    try {
      const saved = localStorage.getItem('vds_dj_playlists');
      if (saved) return JSON.parse(saved) as Playlist[];
    } catch {
      // Ignore storage error
    }
    return DEFAULT_PLAYLISTS;
  });
  const [settings, setSettings] = useState<DjSettings>(() => {
    try {
      const saved = localStorage.getItem('vds_dj_settings');
      if (saved) return { ...DEFAULT_SETTINGS, ...(JSON.parse(saved) as Partial<DjSettings>) };
    } catch {
      // Ignore storage error
    }
    return DEFAULT_SETTINGS;
  });

  const [deckA, setDeckA] = useState<DeckState>(() => createInitialDeck(BUILTIN_TRACKS[0]));
  const [deckB, setDeckB] = useState<DeckState>(() => createInitialDeck(BUILTIN_TRACKS[1]));
  const [crossfader, setCrossfader] = useState(0);
  const [fxState, setFxState] = useState<AudioFxState>({
    echo: false,
    reverb: false,
    flanger: false,
    filter: false,
    delay: false,
    bitcrush: false,
    gate: false,
    phaser: false,
    chorus: false,
    hpf: false,
    brake: false,
    wetMix: 0.48,
    filterFreq: 0.35,
  });
  const [fxBank, setFxBank] = useState<'fx1' | 'fx2'>('fx1');
  const [padModeA, setPadModeA] = useState<'cue' | 'scratch'>('cue');
  const [padModeB, setPadModeB] = useState<'cue' | 'scratch'>('cue');
  const [activeScratchPad, setActiveScratchPad] = useState<string | null>(null);
  const [videoFx, setVideoFx] = useState<VideoFxState>({
    fade: true,
    zoom: false,
    mirror: false,
    blur: false,
    focusDeck: 'auto',
  });
  const [isVideoFullscreen, setIsVideoFullscreen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [customSamples, setCustomSamples] = useState<CustomSample[]>([
    { id: 'jingle1', label: 'Jingle 1', loaded: false },
    { id: 'jingle2', label: 'Jingle 2', loaded: false },
    { id: 'jingle3', label: 'Jingle 3', loaded: false },
    { id: 'jingle4', label: 'Jingle 4', loaded: false },
  ]);
  const [samplerBank, setSamplerBank] = useState<'fx' | 'jingles'>('fx');
  type PanelId = 'effects' | 'sampler' | 'crossfader' | 'videofx' | 'record';
  const defaultOrder: PanelId[] = ['effects', 'sampler', 'crossfader', 'videofx', 'record'];
  const [panelOrder, setPanelOrder] = useState<PanelId[]>(() => {
    try {
      const saved = localStorage.getItem('vds_dj_panel_order');
      if (saved) {
        const parsed = JSON.parse(saved) as PanelId[];
        if (Array.isArray(parsed) && parsed.length === 5) return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return defaultOrder;
  });
  const [isDraggingSampler, setIsDraggingSampler] = useState(false);
  const perfRowRef = useRef<HTMLElement | null>(null);
  const [videoDockPos, setVideoDockPos] = useState<VideoDockPos>(() => {
    try {
      const saved = localStorage.getItem('vds_dj_video_dock');
      if (saved === 'left' || saved === 'center' || saved === 'right') return saved;
    } catch {
      // Ignore storage error
    }
    return 'center';
  });
  const [videoDragOffset, setVideoDragOffset] = useState({ x: 0, y: 0 });
  const [isDraggingVideo, setIsDraggingVideo] = useState(false);
  const videoDragStartRef = useRef({ pointerX: 0, pointerY: 0, baseX: 0, baseY: 0 });
  const [moreInitialSection, setMoreInitialSection] = useState<'recordings' | 'samples' | 'android'>('recordings');
  const [activeSamplerPad, setActiveSamplerPad] = useState<SamplerPadId | null>(null);
  const [meters, setMeters] = useState({ masterL: 0, masterR: 0, bassEnergy: 0 });
  const [toast, setToast] = useState<string | null>(null);
  const [dismissPortraitTip, setDismissPortraitTip] = useState(false);

  const deckVideoInputRef = useRef<HTMLInputElement | null>(null);
  const jingleFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingJingleSlotRef = useRef<JingleId>('jingle1');
  const pendingVideoDeckRef = useRef<DeckId>('A');
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Persist playlists & settings offline
  useEffect(() => {
    try {
      localStorage.setItem('vds_dj_playlists', JSON.stringify(playlists));
    } catch {
      // Ignore quota errors
    }
  }, [playlists]);

  useEffect(() => {
    try {
      localStorage.setItem('vds_dj_panel_order', JSON.stringify(panelOrder));
    } catch {
      // Ignore quota errors
    }
  }, [panelOrder]);

  useEffect(() => {
    try {
      localStorage.setItem('vds_dj_video_dock', videoDockPos);
    } catch {
      // Ignore quota errors
    }
  }, [videoDockPos]);

  const handleMoveVideoDock = (pos: VideoDockPos) => {
    setVideoDockPos(pos);
    setVideoDragOffset({ x: 0, y: 0 });
  };

  const handleVideoDragStart = (e: React.PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingVideo(true);
    videoDragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      baseX: videoDragOffset.x,
      baseY: videoDragOffset.y,
    };
  };

  const handleVideoDragMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDraggingVideo) return;
    const dx = e.clientX - videoDragStartRef.current.pointerX;
    const dy = e.clientY - videoDragStartRef.current.pointerY;
    setVideoDragOffset({
      x: Math.max(-380, Math.min(380, videoDragStartRef.current.baseX + dx)),
      y: Math.max(-120, Math.min(240, videoDragStartRef.current.baseY + dy)),
    });
  };

  const handleVideoDragEnd = () => {
    setIsDraggingVideo(false);
  };

  const moveSampler = (dir: -1 | 1) => {
    setPanelOrder((prev) => {
      const idx = prev.indexOf('sampler');
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSamplerDragMove = (clientX: number) => {
    const row = perfRowRef.current;
    if (!row) return;
    const rect = row.getBoundingClientRect();
    const frac = Math.max(0, Math.min(0.999, (clientX - rect.left) / rect.width));
    const targetIdx = Math.floor(frac * 5);
    setPanelOrder((prev) => {
      const currIdx = prev.indexOf('sampler');
      if (currIdx === -1 || currIdx === targetIdx) return prev;
      const next = [...prev];
      const [item] = next.splice(currIdx, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  useEffect(() => {
    try {
      localStorage.setItem('vds_dj_settings', JSON.stringify(settings));
    } catch {
      // Ignore quota errors
    }
    djEngine.setScratchFeel(settings.scratchFeel);
    djEngine.setJingleVolume(settings.jingleVolume);
    djEngine.setLatencyHint(settings.audioLatencyMode);
    djEngine.setMasterVolume(settings.masterVolume);
  }, [settings]);

  // Restore saved user phone jingles from offline IndexedDB on boot
  useEffect(() => {
    let active = true;
    void loadAllJinglesFromDb().then(async (rows) => {
      if (!active || rows.length === 0) return;
      const metaMap = new Map(rows.map((r) => [r.id, r]));
      setCustomSamples((prev) =>
        prev.map((slot) => {
          const row = metaMap.get(slot.id);
          if (!row) return slot;
          return {
            ...slot,
            label: row.label,
            duration: row.duration,
            size: row.size,
            loaded: true,
          };
        })
      );
      // Decode buffers cleanly into Web Audio engine once ready
      for (const row of rows) {
        try {
          await djEngine.restoreCustomSample(row.id, row.data);
        } catch {
          // Ignore individual decode failure
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Smooth animation loop polling real Web Audio VU levels + deck timestamps (throttled in Lite Mode)
  useEffect(() => {
    let raf = 0;
    let lastUiSync = 0;
    const intervalMs = settings.liteMode ? 90 : 50;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      if (now - lastUiSync > intervalMs) {
        lastUiSync = now;
        const snap = djEngine.getMetersSnapshot();
        setMeters({
          masterL: snap.masterL,
          masterR: snap.masterR,
          bassEnergy: snap.bassEnergy,
        });
        setDeckA((prev) =>
          prev.isPlaying || prev.isScratching ? { ...prev, currentTime: snap.timeA } : prev
        );
        setDeckB((prev) =>
          prev.isPlaying || prev.isScratching ? { ...prev, currentTime: snap.timeB } : prev
        );
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [settings.liteMode]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSec(0);
      return;
    }
    const id = window.setInterval(() => setRecordingSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const loadTrackIntoDeck = useCallback(
    async (deckId: DeckId, track: MediaTrack, autoPlay = false) => {
      const setter = deckId === 'A' ? setDeckA : setDeckB;
      const otherDeck = deckId === 'A' ? deckB : deckA;
      try {
        const res = await djEngine.loadTrack(deckId, track);
        let nextTempo = 0;
        if (settings.autoSyncOnLoad && otherDeck.baseBpm > 0 && res.bpm > 0) {
          const targetBpm = otherDeck.baseBpm * (1 + otherDeck.tempo);
          nextTempo = Math.max(-0.25, Math.min(0.25, targetBpm / res.bpm - 1));
          djEngine.setTempo(deckId, nextTempo);
        } else {
          djEngine.setTempo(deckId, 0);
        }

        setter((prev) => ({
          ...prev,
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          kind: track.kind,
          videoUrl: track.kind === 'video' ? track.url ?? null : null,
          duration: res.duration,
          baseBpm: res.bpm,
          tempo: nextTempo,
          currentTime: 0,
          cuePoint: 0,
          hotCues: [null, null, null, null],
          peaks: res.peaks,
          isPlaying: false,
          isLoaded: true,
        }));

        if (autoPlay) {
          djEngine.play(deckId);
          setter((prev) => ({ ...prev, isPlaying: true }));
        }
        showToast(`Loaded "${track.title}" → Deck ${deckId}`);
      } catch {
        showToast(`Could not load audio on Deck ${deckId}`);
      }
    },
    [deckA, deckB, settings.autoSyncOnLoad, showToast]
  );

  const ensureDeckReadyAndToggle = useCallback(
    async (deckId: DeckId, forcePlayOnly = false) => {
      const state = deckId === 'A' ? deckA : deckB;
      const setter = deckId === 'A' ? setDeckA : setDeckB;

      djEngine.ensureContext();
      if (!state.isLoaded) {
        const targetTrack = tracks.find((t) => t.id === state.trackId) ?? BUILTIN_TRACKS[deckId === 'A' ? 0 : 1];
        await loadTrackIntoDeck(deckId, targetTrack, true);
        return;
      }

      if (forcePlayOnly) {
        djEngine.play(deckId);
        setter((prev) => ({ ...prev, isPlaying: true }));
      } else {
        const playing = djEngine.togglePlayPause(deckId);
        setter((prev) => ({ ...prev, isPlaying: playing }));
      }
    },
    [deckA, deckB, tracks, loadTrackIntoDeck]
  );

  const handleCue = useCallback(
    (deckId: DeckId) => {
      const state = deckId === 'A' ? deckA : deckB;
      const setter = deckId === 'A' ? setDeckA : setDeckB;
      djEngine.ensureContext();
      if (state.isPlaying) {
        djEngine.triggerCue(deckId);
        setter((prev) => ({ ...prev, isPlaying: false, currentTime: prev.cuePoint }));
      } else {
        const t = djEngine.getCurrentTime(deckId);
        if (Math.abs(t - state.cuePoint) < 0.08) {
          djEngine.jumpToCue(deckId);
        } else {
          djEngine.triggerCue(deckId);
          setter((prev) => ({ ...prev, cuePoint: t }));
        }
        showToast(`Deck ${deckId} Cue @ ${formatClock(t)}`);
      }
    },
    [deckA, deckB, showToast]
  );

  const handleSync = useCallback(
    (deckId: DeckId) => {
      const self = deckId === 'A' ? deckA : deckB;
      const other = deckId === 'A' ? deckB : deckA;
      const otherId: DeckId = deckId === 'A' ? 'B' : 'A';
      const setter = deckId === 'A' ? setDeckA : setDeckB;
      const targetBpm = other.baseBpm * (1 + other.tempo);
      const nextTempo = Math.max(-0.25, Math.min(0.25, targetBpm / Math.max(40, self.baseBpm) - 1));
      djEngine.ensureContext();
      djEngine.setTempo(deckId, nextTempo);

      // Snap beat phase to the other deck's beat pulse when both are loaded & active
      if (self.isPlaying && other.isPlaying && self.duration > 0 && targetBpm > 40) {
        const beatSecSelf = 60 / Math.max(40, self.baseBpm);
        const beatSecOther = 60 / Math.max(40, other.baseBpm);
        const otherPhase = (djEngine.getCurrentTime(otherId) % beatSecOther) / beatSecOther;
        const selfTime = djEngine.getCurrentTime(deckId);
        const curBeatIdx = Math.floor(selfTime / beatSecSelf);
        const alignedTime = Math.min(
          self.duration - 0.05,
          Math.max(0, (curBeatIdx + otherPhase) * beatSecSelf)
        );
        if (Math.abs(alignedTime - selfTime) > 0.025) {
          djEngine.seek(deckId, alignedTime);
        }
      }

      setter((prev) => ({ ...prev, tempo: nextTempo }));
      showToast(`Deck ${deckId} synced · ${targetBpm.toFixed(1)} BPM`);
    },
    [deckA, deckB, showToast]
  );

  const handleTempoChange = (deckId: DeckId, sliderNorm: number) => {
    // 0..1 -> -0.25..+0.25
    const tempo = (sliderNorm - 0.5) * 0.5;
    djEngine.ensureContext();
    djEngine.setTempo(deckId, tempo);
    const setter = deckId === 'A' ? setDeckA : setDeckB;
    setter((prev) => ({ ...prev, tempo }));
  };

  const handleEqChange = (deckId: DeckId, band: keyof DeckEq, val: number) => {
    djEngine.ensureContext();
    const setter = deckId === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const nextEq = { ...prev.eq, [band]: val };
      djEngine.setEq(deckId, nextEq);
      return { ...prev, eq: nextEq };
    });
  };

  const handleVolumeChange = (deckId: DeckId, val: number) => {
    djEngine.ensureContext();
    djEngine.setDeckVolume(deckId, val);
    const setter = deckId === 'A' ? setDeckA : setDeckB;
    setter((prev) => ({ ...prev, volume: val }));
  };

  const handleCrossfaderChange = (val: number) => {
    djEngine.ensureContext();
    setCrossfader(val);
    djEngine.setCrossfader(val, settings.crossfaderCurve);
  };

  const handleSeek = (deckId: DeckId, fraction: number) => {
    const state = deckId === 'A' ? deckA : deckB;
    const setter = deckId === 'A' ? setDeckA : setDeckB;
    const targetSec = Math.max(0, state.duration * fraction);
    djEngine.ensureContext();
    djEngine.seek(deckId, targetSec);
    setter((prev) => ({ ...prev, currentTime: targetSec }));
  };

  const toggleFx = (key: AudioFxKey) => {
    djEngine.ensureContext();
    setFxState((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      djEngine.setFxState(next);
      return next;
    });
  };

  const handleHotCue = (deckId: DeckId, slot: number, clearOnly = false) => {
    const state = deckId === 'A' ? deckA : deckB;
    const setter = deckId === 'A' ? setDeckA : setDeckB;
    djEngine.ensureContext();
    if (clearOnly) {
      setter((prev) => {
        const next = [...prev.hotCues];
        next[slot] = null;
        return { ...prev, hotCues: next };
      });
      showToast(`Deck ${deckId} Cue ${slot + 1} cleared`);
      return;
    }
    const existing = state.hotCues[slot];
    if (existing === null) {
      const t = djEngine.getCurrentTime(deckId);
      setter((prev) => {
        const next = [...prev.hotCues];
        next[slot] = t;
        return { ...prev, hotCues: next };
      });
      showToast(`Deck ${deckId} Cue ${slot + 1} @ ${formatClock(t)}`);
    } else {
      djEngine.seek(deckId, existing);
      setter((prev) => ({ ...prev, currentTime: existing }));
      if (!state.isPlaying) {
        void ensureDeckReadyAndToggle(deckId, true);
      }
    }
  };

  const handleScratchFx = (deckId: DeckId, fx: ScratchFxType) => {
    djEngine.triggerScratchFx(deckId, fx);
    const key = `${deckId}-${fx}`;
    setActiveScratchPad(key);
    window.setTimeout(() => setActiveScratchPad((curr) => (curr === key ? null : curr)), 360);
  };

  const updateFx = (patch: Partial<AudioFxState>) => {
    djEngine.ensureContext();
    setFxState((prev) => {
      const next = { ...prev, ...patch };
      djEngine.setFxState(next);
      return next;
    });
  };

  const toggleVideoFx = (key: VideoFxMode) => {
    setVideoFx((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleTriggerSampler = (padId: SamplerPadId) => {
    djEngine.triggerSampler(padId);
    setActiveSamplerPad(padId);
    window.setTimeout(() => setActiveSamplerPad((curr) => (curr === padId ? null : curr)), 240);
  };

  const handleToggleRecording = async () => {
    if (!isRecording) {
      const started = djEngine.startRecording();
      if (started) {
        setIsRecording(true);
        showToast('Recording master mix...');
      } else {
        showToast('Recording unavailable on this browser');
      }
    } else {
      const result = await djEngine.stopRecording();
      setIsRecording(false);
      if (result && result.blob.size > 0) {
        const url = URL.createObjectURL(result.blob);
        const now = new Date();
        const item: RecordingItem = {
          id: `rec-${Date.now()}`,
          name: `VDS_Mix_${now.getHours()}h${String(now.getMinutes()).padStart(2, '0')}m${String(now.getSeconds()).padStart(2, '0')}s`,
          duration: result.duration,
          size: result.blob.size,
          url,
          mimeType: result.mimeType,
          createdAt: Date.now(),
        };
        setRecordings((prev) => [item, ...prev]);
        showToast('Mix saved! Open More → Recordings to download.');
      }
    }
  };

  const handleImportFiles = (files: FileList | null, expectedKind: 'audio' | 'video', autoLoadDeck?: DeckId) => {
    if (!files || files.length === 0) return;
    const added: MediaTrack[] = [];
    Array.from(files).forEach((file) => {
      const isVid = file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(file.name);
      const kind = isVid ? 'video' : expectedKind;
      const url = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      added.push({
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: cleanName,
        artist: 'Device Storage',
        kind,
        duration: 180,
        bpm: 120,
        source: 'local',
        url,
        fileName: file.name,
        fileSize: file.size,
        addedAt: Date.now(),
      });
    });

    setTracks((prev) => [...added, ...prev]);
    showToast(`Imported ${added.length} ${expectedKind} file${added.length > 1 ? 's' : ''}`);
    if (autoLoadDeck && added[0]) {
      void loadTrackIntoDeck(autoLoadDeck, added[0], false);
    }
  };

  const handleUpdateSettings = (patch: Partial<DjSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.masterVolume !== undefined) djEngine.setMasterVolume(patch.masterVolume);
      if (patch.jingleVolume !== undefined) djEngine.setJingleVolume(patch.jingleVolume);
      if (patch.scratchFeel !== undefined) djEngine.setScratchFeel(patch.scratchFeel);
      if (patch.crossfaderCurve !== undefined) djEngine.setCrossfader(crossfader, patch.crossfaderCurve);
      return next;
    });
  };

  const handleUploadCustomSample = async (id: JingleId, file: File) => {
    try {
      const { duration, rawBuffer } = await djEngine.loadCustomSample(id, file);
      const label = file.name.replace(/\.[^/.]+$/, '').slice(0, 18) || id;
      setCustomSamples((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, label, duration, size: file.size, loaded: true } : s
        )
      );
      void saveJingleToDb({
        id,
        label,
        mimeType: file.type || 'audio/mpeg',
        duration,
        size: file.size,
        data: rawBuffer,
        updatedAt: Date.now(),
      });
      showToast(`Jingle "${label}" imepakiwa!`);
    } catch {
      showToast('Failed to decode jingle audio file');
    }
  };

  const handleRenameCustomSample = (id: JingleId, label: string) => {
    setCustomSamples((prev) => prev.map((s) => (s.id === id ? { ...s, label } : s)));
    void updateJingleLabelInDb(id, label);
  };

  const handleDeleteCustomSample = (id: JingleId) => {
    djEngine.removeCustomSample(id);
    void deleteJingleFromDb(id);
    const num = id.replace('jingle', '');
    setCustomSamples((prev) =>
      prev.map((s) =>
        s.id === id ? { id, label: `Jingle ${num}`, loaded: false } : s
      )
    );
    showToast(`Jingle ${num} imeondolewa`);
  };

  const toggleAppFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Keyboard shortcuts for smooth desktop performance
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'q') void ensureDeckReadyAndToggle('A');
      else if (k === 'w') void ensureDeckReadyAndToggle('B');
      else if (k === '1') handleTriggerSampler('applause');
      else if (k === '2') handleTriggerSampler('horn');
      else if (k === '3') handleTriggerSampler('siren');
      else if (k === '4') handleTriggerSampler('boom');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ensureDeckReadyAndToggle]);

  const displayedBpmA = (deckA.baseBpm * (1 + deckA.tempo)).toFixed(1);
  const displayedBpmB = (deckB.baseBpm * (1 + deckB.tempo)).toFixed(1);
  const progressA = deckA.duration > 0 ? deckA.currentTime / deckA.duration : 0;
  const progressB = deckB.duration > 0 ? deckB.currentTime / deckB.duration : 0;

  return (
    <div className={`chassis-bg relative w-screen h-screen flex flex-col overflow-hidden select-none text-white ${settings.liteMode ? 'lite-mode' : ''} ${settings.skin === 'djay' ? 'skin-djay' : ''}`}>
      {/* Hidden quick video importer from center preview */}
      <input
        ref={deckVideoInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov"
        className="hidden"
        onChange={(e) => {
          handleImportFiles(e.target.files, 'video', pendingVideoDeckRef.current);
          e.target.value = '';
        }}
      />
      {/* Hidden quick phone jingle importer */}
      <input
        ref={jingleFileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUploadCustomSample(pendingJingleSlotRef.current, file);
          e.target.value = '';
        }}
      />

      {/* Soft portrait orientation prompt for handheld phones */}
      {!dismissPortraitTip && (
        <div className="hidden max-[540px]:portrait:flex fixed inset-0 z-[70] bg-[#04060c]/95 backdrop-blur-md flex-col items-center justify-center p-6 text-center gap-4">
          <RotateCw className="w-12 h-12 text-sky-400 animate-spin" style={{ animationDuration: '4s' }} />
          <h2 className="font-display font-extrabold text-2xl tracking-wide text-white uppercase">
            Rotate to Landscape
          </h2>
          <p className="text-sm text-slate-300 max-w-xs">
            VDS.LEGA.DJ MOBILE PRO is built for horizontal dual-deck mixing and video preview.
          </p>
          <button
            type="button"
            onClick={() => setDismissPortraitTip(true)}
            className="btn-deck-a px-5 py-2.5 rounded-lg text-xs font-bold text-white cursor-pointer"
          >
            Continue Anyway
          </button>
        </div>
      )}

      {/* 1. TOP HARDWARE BAR */}
      <header className="shrink-0 h-[44px] sm:h-[48px] px-2 sm:px-3 flex items-center justify-between gap-2 bg-gradient-to-b from-[#0b101d] to-[#050811] border-b border-slate-700/60">
        {/* Left: Menu + Crown Brand Logo */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'more' ? 'home' : 'more')}
            className="p-1.5 rounded hover:bg-white/10 text-slate-200 cursor-pointer"
            aria-label="Open menu and recordings"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="relative flex flex-col items-center leading-none pr-1">
            <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400 -mb-0.5 drop-shadow-[0_0_6px_rgba(251,191,36,0.65)]" />
            <div className="font-display italic font-extrabold text-lg sm:text-2xl tracking-tight leading-none whitespace-nowrap">
              <span className="text-white">VDS.LEGA</span>
              <span className="text-[#ff233c]">.DJ</span>
            </div>
            <span className="font-display font-bold text-[8px] sm:text-[9px] tracking-[0.22em] text-amber-300 leading-none mt-0.5">
              MOBILE PRO
            </span>
          </div>
        </div>

        {/* Center: Headphones Monitor + REC button */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <button
            type="button"
            onClick={() => handleUpdateSettings({ headphonesEnabled: !settings.headphonesEnabled })}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              settings.headphonesEnabled
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/60'
                : 'text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Headphones className="w-4 h-4" />
            <span className="hidden sm:inline">HEADPHONES</span>
          </button>

          <div className="h-5 w-px bg-slate-700/70 hidden sm:block" />

          <button
            type="button"
            onClick={() => void handleToggleRecording()}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap ${
              isRecording
                ? 'bg-rose-600/30 text-rose-200 border border-rose-400 shadow-[0_0_12px_rgba(255,31,68,0.5)]'
                : 'text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded-full bg-[#ff1f3d] ${isRecording ? 'animate-pulse' : ''}`}
              style={{ boxShadow: '0 0 8px rgba(255,31,68,0.8)' }}
            />
            <span>{isRecording ? formatRecClock(recordingSec) : 'REC'}</span>
          </button>
        </div>

        {/* Right: Skin toggle, Settings, Fullscreen, DJ Vibes meter */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              handleUpdateSettings({ skin: settings.skin === 'hardware' ? 'djay' : 'hardware' })
            }
            title="Badilisha Skin (Hardware / djay Neon)"
            className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold tracking-wide cursor-pointer border whitespace-nowrap ${
              settings.skin === 'djay'
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/70'
                : 'bg-slate-800/80 text-slate-200 border-slate-600/60 hover:bg-slate-700'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{settings.skin === 'djay' ? 'DJAY' : 'SKIN'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'settings' ? 'home' : 'settings')}
            className="p-1.5 rounded hover:bg-white/10 text-slate-200 cursor-pointer"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={toggleAppFullscreen}
            title="Toggle immersive fullscreen"
            className="p-1.5 rounded hover:bg-white/10 text-sky-400 cursor-pointer"
            aria-label="Toggle fullscreen"
          >
            <Maximize className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <div className="hidden md:flex items-center gap-2 pl-1 border-l border-slate-700/70">
            <div className="flex flex-col leading-none text-right">
              <span className="font-display font-extrabold text-[11px] tracking-wider text-sky-400">
                DJ VIBES
              </span>
              <span className="font-display font-extrabold text-[11px] tracking-wider text-sky-300">
                FOREVER
              </span>
            </div>
            <div className="flex items-end gap-[2px] h-5">
              {[0.35, 0.55, 0.78, 1].map((h, i) => (
                <span
                  key={i}
                  className="w-1 rounded-t-[1px] bg-sky-400"
                  style={{
                    height: `${Math.max(25, Math.min(100, h * (35 + meters.bassEnergy * 85)))}%`,
                    boxShadow: '0 0 6px #0ea5e9',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* 2. TRACK INFO + DJAY-STYLE CENTER DUAL RGB SPECTRUM WAVEFORMS */}
      <section className="shrink-0 flex flex-col bg-[#040710]">
        <div className="grid grid-cols-2 border-b border-slate-700/60">
          {/* Deck A Compact Meta */}
          <div className="flex items-center justify-between gap-2 px-2 py-0.5 min-w-0 border-r border-white/40">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-gradient-to-b from-sky-400 to-blue-600 border border-sky-200/70 flex items-center justify-center font-display font-extrabold text-base sm:text-lg text-white shrink-0 shadow-[0_0_8px_rgba(0,157,255,0.55)]">
                A
              </span>
              <div className="min-w-0 leading-tight">
                <div className="text-[10px] sm:text-xs font-bold text-white truncate">
                  {deckA.title}
                </div>
                <div className="font-mono tabular-nums text-[9px] text-slate-300">
                  {formatClock(deckA.currentTime)} / {formatClock(deckA.duration)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDeckA((p) => ({ ...p, headphoneCue: !p.headphoneCue }));
                  if (!settings.headphonesEnabled) handleUpdateSettings({ headphonesEnabled: true });
                  showToast(!deckA.headphoneCue ? 'Deck A sent to Headphones Cue' : 'Deck A Cue muted');
                }}
                title="Headphone Cue Deck A"
                aria-label="Toggle Headphone Cue Deck A"
                className={`p-1 rounded border cursor-pointer transition-colors ${
                  deckA.headphoneCue
                    ? 'bg-sky-500/30 border-sky-300 text-sky-200'
                    : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                <Headphones className="w-3 h-3" />
              </button>
              <div className="text-right leading-none pr-0.5">
                <div className="font-mono tabular-nums font-bold text-xs sm:text-sm text-sky-400">
                  {displayedBpmA}
                </div>
                <div className="font-display font-bold text-[8px] text-sky-300 tracking-wider">BPM</div>
              </div>
            </div>
          </div>

          {/* Deck B Compact Meta */}
          <div className="flex items-center justify-between gap-2 px-2 py-0.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded bg-gradient-to-b from-rose-500 to-red-700 border border-rose-200/70 flex items-center justify-center font-display font-extrabold text-base sm:text-lg text-white shrink-0">
                B
              </span>
              <div className="min-w-0 leading-tight">
                <div className="text-[10px] sm:text-xs font-bold text-white truncate">
                  {deckB.title}
                </div>
                <div className="font-mono tabular-nums text-[9px] text-slate-300">
                  {formatClock(deckB.currentTime)} / {formatClock(deckB.duration)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDeckB((p) => ({ ...p, headphoneCue: !p.headphoneCue }));
                  if (!settings.headphonesEnabled) handleUpdateSettings({ headphonesEnabled: true });
                  showToast(!deckB.headphoneCue ? 'Deck B sent to Headphones Cue' : 'Deck B Cue muted');
                }}
                title="Headphone Cue Deck B"
                aria-label="Toggle Headphone Cue Deck B"
                className={`p-1 rounded border cursor-pointer transition-colors ${
                  deckB.headphoneCue
                    ? 'bg-rose-500/30 border-rose-300 text-rose-200'
                    : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                <Headphones className="w-3 h-3" />
              </button>
              <div className="text-right leading-none pr-0.5">
                <div className="font-mono tabular-nums font-bold text-xs sm:text-sm text-rose-400">
                  {displayedBpmB}
                </div>
                <div className="font-display font-bold text-[8px] text-rose-300 tracking-wider">BPM</div>
              </div>
            </div>
          </div>
        </div>

        {/* Center-aligned djay-style Dual RGB Spectrum Waveforms */}
        <div className="h-[52px] sm:h-[64px] w-full">
          <DjayRgbWaveform
            deckAPeaks={deckA.peaks}
            deckBPeaks={deckB.peaks}
            progressA={progressA}
            progressB={progressB}
            durationA={deckA.duration}
            durationB={deckB.duration}
            bpmA={deckA.baseBpm * (1 + deckA.tempo)}
            bpmB={deckB.baseBpm * (1 + deckB.tempo)}
            isPlayingA={deckA.isPlaying}
            isPlayingB={deckB.isPlaying}
            waveformStyle={settings.waveformStyle}
            liteMode={settings.liteMode}
            onSeek={(deckId, frac) => handleSeek(deckId, frac)}
          />
        </div>
      </section>

      {/* 3. MAIN DUAL DECK + CENTRAL HD VIDEO & MIXER */}
      <main className="flex-1 min-h-0 grid grid-cols-[1fr_minmax(230px,33%)_1fr] gap-1.5 sm:gap-2 p-1.5 sm:p-2">
        {/* DECK A — BLUE */}
        <section className="deck-a-panel rounded-lg flex flex-col justify-between p-1.5 sm:p-2 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 flex items-center gap-1 sm:gap-2">
            {/* Left Tempo Column */}
            <div className="flex flex-col items-center justify-between h-full w-12 sm:w-14 shrink-0 py-0.5 gap-1">
              <button
                type="button"
                onClick={() => handleSync('A')}
                className="btn-deck-a w-full py-1 sm:py-1.5 rounded font-display font-extrabold text-xs sm:text-sm tracking-wider text-white cursor-pointer"
              >
                SYNC
              </button>
              <div className="flex-1 min-h-0 w-full flex justify-center py-0.5">
                <VerticalFader
                  deckId="A"
                  value={0.5 + deckA.tempo * 2}
                  onChange={(v) => handleTempoChange('A', v)}
                  onDoubleClick={() => handleTempoChange('A', 0.5)}
                  label="TEMPO"
                  ariaLabel="Deck A Tempo"
                />
              </div>
            </div>

            {/* Large Rotating Vinyl Platter */}
            <div className="flex-1 h-full min-w-0 flex items-center justify-center">
              <JogWheel
                deckId="A"
                isPlaying={deckA.isPlaying}
                bpm={deckA.baseBpm}
                tempo={deckA.tempo}
                progress={progressA}
                scratchSensitivity={settings.scratchSensitivity}
                scratchFeel={settings.scratchFeel}
                liteMode={settings.liteMode}
                onScratchStateChange={(active) => setDeckA((p) => ({ ...p, isScratching: active }))}
              />
            </div>
          </div>

          {/* Deck A Hot Cues (1-4) & Auto Scratch FX Pads */}
          <div className="shrink-0 flex items-center gap-1 pt-1">
            <button
              type="button"
              onClick={() => setPadModeA((m) => (m === 'cue' ? 'scratch' : 'cue'))}
              className={`px-1.5 h-6 rounded text-[8px] font-display font-extrabold tracking-wider border cursor-pointer shrink-0 ${
                padModeA === 'cue'
                  ? 'bg-sky-500/25 border-sky-400/70 text-sky-200'
                  : 'bg-amber-500/25 border-amber-400/70 text-amber-200'
              }`}
              title="Badilisha Hot Cue / Scratch FX"
            >
              {padModeA === 'cue' ? 'CUE' : 'SCR'}
            </button>
            <div className="flex-1 grid grid-cols-4 gap-1">
              {padModeA === 'cue'
                ? deckA.hotCues.map((pt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleHotCue('A', i, false)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        handleHotCue('A', i, true);
                      }}
                      title={pt !== null ? `Jump Cue ${i + 1} (${formatClock(pt)}) — right-click to clear` : `Set Hot Cue ${i + 1}`}
                      className={`h-6 rounded text-[9px] font-mono font-bold cursor-pointer transition-all ${
                        pt !== null
                          ? 'bg-sky-500 text-white border border-sky-200'
                          : 'btn-pad text-slate-400 hover:text-sky-200'
                      }`}
                    >
                      {pt !== null ? `C${i + 1}` : `${i + 1}`}
                    </button>
                  ))
                : (['baby', 'chirp', 'crab', 'spin'] as ScratchFxType[]).map((fx) => {
                    const active = activeScratchPad === `A-${fx}`;
                    return (
                      <button
                        key={fx}
                        type="button"
                        onClick={() => handleScratchFx('A', fx)}
                        className={`h-6 rounded text-[8.5px] font-bold uppercase cursor-pointer transition-all ${
                          active
                            ? 'bg-amber-400 text-black border border-white'
                            : 'btn-pad text-amber-200 hover:border-amber-400/60'
                        }`}
                      >
                        {fx}
                      </button>
                    );
                  })}
            </div>
          </div>

          {/* Transport Bar */}
          <div className="shrink-0 grid grid-cols-3 gap-1.5 pt-1.5">
            <button
              type="button"
              onClick={() => handleCue('A')}
              className="btn-deck-a h-8 sm:h-10 rounded-md font-display font-extrabold text-xs sm:text-base tracking-wider text-white cursor-pointer"
            >
              CUE
            </button>
            <button
              type="button"
              onClick={() => void ensureDeckReadyAndToggle('A')}
              className="btn-deck-a h-8 sm:h-10 rounded-md flex items-center justify-center gap-0.5 text-white cursor-pointer"
              aria-label={deckA.isPlaying ? 'Pause Deck A' : 'Play Deck A'}
            >
              {deckA.isPlaying ? (
                <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                  <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void ensureDeckReadyAndToggle('A', true)}
              className="btn-deck-a h-8 sm:h-10 rounded-md flex items-center justify-center gap-1 font-display font-extrabold text-xs sm:text-sm tracking-wider text-white cursor-pointer"
            >
              <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-white" /> PLAY
            </button>
          </div>
        </section>

        {/* CENTER: MOVABLE HD VIDEO + RISING RGB SPECTRUM + 3-BAND EQ MIXER */}
        <section className="relative flex flex-col gap-1.5 sm:gap-2 min-h-0 min-w-0">
          {/* Movable HD Video Box — smoothly slides Left / Center / Right or drags freely without pausing video */}
          <div
            className={`relative ${videoDockPos === 'center' ? 'flex-[1.06] min-h-0' : 'h-[42%] shrink-0'} transition-transform duration-150 ${
              isDraggingVideo ? 'z-30 transition-none ring-2 ring-amber-400 rounded-[6px]' : 'z-20'
            }`}
            style={{
              transform: `translate3d(calc(${
                videoDockPos === 'left' ? '-85%' : videoDockPos === 'right' ? '85%' : '0px'
              } + ${videoDragOffset.x}px), ${videoDragOffset.y}px, 0)`,
            }}
          >
            <VideoCenter
              deckAVideoUrl={deckA.videoUrl}
              deckBVideoUrl={deckB.videoUrl}
              deckAPlaying={deckA.isPlaying}
              deckBPlaying={deckB.isPlaying}
              crossfader={crossfader}
              bassEnergy={meters.bassEnergy}
              videoFx={videoFx}
              isFullscreen={isVideoFullscreen}
              dockPos={videoDockPos}
              isDragging={isDraggingVideo}
              djLogoName={settings.djLogoName}
              liteMode={settings.liteMode}
              onChangeDjLogoName={(name) => handleUpdateSettings({ djLogoName: name })}
              onMoveDock={handleMoveVideoDock}
              onDragStart={handleVideoDragStart}
              onDragMove={handleVideoDragMove}
              onDragEnd={handleVideoDragEnd}
              onResetDrag={() => {
                setVideoDockPos('center');
                setVideoDragOffset({ x: 0, y: 0 });
              }}
              onToggleFullscreen={() => setIsVideoFullscreen((v) => !v)}
              onCycleFocus={() =>
                setVideoFx((prev) => ({
                  ...prev,
                  focusDeck: prev.focusDeck === 'auto' ? 'A' : prev.focusDeck === 'A' ? 'B' : 'auto',
                }))
              }
              onImportVideo={(deckId) => {
                pendingVideoDeckRef.current = deckId;
                deckVideoInputRef.current?.click();
              }}
              onVideoScratchStart={(deckId) => {
                djEngine.scratchStart(deckId);
                if (deckId === 'A') setDeckA((p) => ({ ...p, isScratching: true }));
                else setDeckB((p) => ({ ...p, isScratching: true }));
              }}
              onVideoScratchMove={(deckId, dSec, vel) => {
                djEngine.scratchMove(deckId, dSec, vel);
              }}
              onVideoScratchEnd={(deckId) => {
                djEngine.scratchEnd(deckId);
                if (deckId === 'A') setDeckA((p) => ({ ...p, isScratching: false }));
                else setDeckB((p) => ({ ...p, isScratching: false }));
              }}
            />
          </div>

          {/* Center Rising RGB Spectrum Waveform */}
          <div className={`shrink-0 ${videoDockPos === 'center' ? 'h-[32px] sm:h-[40px]' : 'flex-[0.45] min-h-[46px]'} w-full`}>
            <RgbSpectrum isPlaying={deckA.isPlaying || deckB.isPlaying} bars={34} liteMode={settings.liteMode} />
          </div>

          {/* Central 3-Band EQ Mixer, Dual VU Meters & Master Volume */}
          <div className="hardware-panel flex-[0.95] min-h-0 rounded-lg p-1.5 sm:p-2 flex flex-col justify-between gap-1">
            <div className="flex-1 min-h-0 grid grid-cols-[1fr_auto_auto_auto_1fr] items-center gap-1 sm:gap-2">
              {/* Deck A EQ Knobs */}
              <div className="flex flex-col justify-between items-start h-full py-0.5">
                <EqKnob deckId="A" label="HIGH" value={deckA.eq.high} onChange={(v) => handleEqChange('A', 'high', v)} />
                <EqKnob deckId="A" label="MID" value={deckA.eq.mid} onChange={(v) => handleEqChange('A', 'mid', v)} />
                <EqKnob deckId="A" label="LOW" value={deckA.eq.low} onChange={(v) => handleEqChange('A', 'low', v)} />
              </div>

              {/* Deck A Volume Fader */}
              <div className="h-full py-0.5">
                <VerticalFader
                  deckId="A"
                  value={deckA.volume}
                  onChange={(v) => handleVolumeChange('A', v)}
                  compact
                  ariaLabel="Deck A Volume"
                />
              </div>

              {/* Dual Stereo LED VU Meter */}
              <div className="h-full py-0.5">
                <VuMeter leftLevel={meters.masterL} rightLevel={meters.masterR} />
              </div>

              {/* Deck B Volume Fader */}
              <div className="h-full py-0.5">
                <VerticalFader
                  deckId="B"
                  value={deckB.volume}
                  onChange={(v) => handleVolumeChange('B', v)}
                  compact
                  ariaLabel="Deck B Volume"
                />
              </div>

              {/* Deck B EQ Knobs */}
              <div className="flex flex-col justify-between items-end h-full py-0.5">
                <EqKnob deckId="B" label="HIGH" value={deckB.eq.high} onChange={(v) => handleEqChange('B', 'high', v)} />
                <EqKnob deckId="B" label="MID" value={deckB.eq.mid} onChange={(v) => handleEqChange('B', 'mid', v)} />
                <EqKnob deckId="B" label="LOW" value={deckB.eq.low} onChange={(v) => handleEqChange('B', 'low', v)} />
              </div>
            </div>

            {/* Inline Master Volume Control */}
            <div className="shrink-0 flex items-center gap-1.5 pt-1 border-t border-slate-700/50">
              <Volume2 className="w-3 h-3 text-sky-400 shrink-0" />
              <span className="font-display font-bold text-[9px] tracking-wider text-slate-300 uppercase shrink-0">
                MASTER
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={settings.masterVolume}
                onChange={(e) => handleUpdateSettings({ masterVolume: parseFloat(e.target.value) })}
                aria-label="Master Volume"
                className="flex-1 h-1.5 accent-sky-400 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-[9px] font-bold text-sky-300 w-7 text-right shrink-0">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
          </div>
        </section>

        {/* DECK B — RED */}
        <section className="deck-b-panel rounded-lg flex flex-col justify-between p-1.5 sm:p-2 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 flex items-center gap-1 sm:gap-2">
            {/* Large Rotating Vinyl Platter */}
            <div className="flex-1 h-full min-w-0 flex items-center justify-center">
              <JogWheel
                deckId="B"
                isPlaying={deckB.isPlaying}
                bpm={deckB.baseBpm}
                tempo={deckB.tempo}
                progress={progressB}
                scratchSensitivity={settings.scratchSensitivity}
                scratchFeel={settings.scratchFeel}
                liteMode={settings.liteMode}
                onScratchStateChange={(active) => setDeckB((p) => ({ ...p, isScratching: active }))}
              />
            </div>

            {/* Right Tempo Column */}
            <div className="flex flex-col items-center justify-between h-full w-12 sm:w-14 shrink-0 py-0.5 gap-1">
              <button
                type="button"
                onClick={() => handleSync('B')}
                className="btn-deck-b w-full py-1 sm:py-1.5 rounded font-display font-extrabold text-xs sm:text-sm tracking-wider text-white cursor-pointer"
              >
                SYNC
              </button>
              <div className="flex-1 min-h-0 w-full flex justify-center py-0.5">
                <VerticalFader
                  deckId="B"
                  value={0.5 + deckB.tempo * 2}
                  onChange={(v) => handleTempoChange('B', v)}
                  onDoubleClick={() => handleTempoChange('B', 0.5)}
                  label="TEMPO"
                  ariaLabel="Deck B Tempo"
                />
              </div>
            </div>
          </div>

          {/* Deck B Hot Cues (1-4) & Auto Scratch FX Pads */}
          <div className="shrink-0 flex items-center gap-1 pt-1">
            <div className="flex-1 grid grid-cols-4 gap-1">
              {padModeB === 'cue'
                ? deckB.hotCues.map((pt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleHotCue('B', i, false)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        handleHotCue('B', i, true);
                      }}
                      title={pt !== null ? `Jump Cue ${i + 1} (${formatClock(pt)}) — right-click to clear` : `Set Hot Cue ${i + 1}`}
                      className={`h-6 rounded text-[9px] font-mono font-bold cursor-pointer transition-all ${
                        pt !== null
                          ? 'bg-rose-500 text-white border border-rose-200'
                          : 'btn-pad text-slate-400 hover:text-rose-200'
                      }`}
                    >
                      {pt !== null ? `C${i + 1}` : `${i + 1}`}
                    </button>
                  ))
                : (['baby', 'chirp', 'crab', 'spin'] as ScratchFxType[]).map((fx) => {
                    const active = activeScratchPad === `B-${fx}`;
                    return (
                      <button
                        key={fx}
                        type="button"
                        onClick={() => handleScratchFx('B', fx)}
                        className={`h-6 rounded text-[8.5px] font-bold uppercase cursor-pointer transition-all ${
                          active
                            ? 'bg-amber-400 text-black border border-white'
                            : 'btn-pad text-amber-200 hover:border-amber-400/60'
                        }`}
                      >
                        {fx}
                      </button>
                    );
                  })}
            </div>
            <button
              type="button"
              onClick={() => setPadModeB((m) => (m === 'cue' ? 'scratch' : 'cue'))}
              className={`px-1.5 h-6 rounded text-[8px] font-display font-extrabold tracking-wider border cursor-pointer shrink-0 ${
                padModeB === 'cue'
                  ? 'bg-rose-500/25 border-rose-400/70 text-rose-200'
                  : 'bg-amber-500/25 border-amber-400/70 text-amber-200'
              }`}
              title="Badilisha Hot Cue / Scratch FX"
            >
              {padModeB === 'cue' ? 'CUE' : 'SCR'}
            </button>
          </div>

          {/* Transport Bar */}
          <div className="shrink-0 grid grid-cols-3 gap-1.5 pt-1.5">
            <button
              type="button"
              onClick={() => handleCue('B')}
              className="btn-deck-b h-8 sm:h-10 rounded-md font-display font-extrabold text-xs sm:text-base tracking-wider text-white cursor-pointer"
            >
              CUE
            </button>
            <button
              type="button"
              onClick={() => void ensureDeckReadyAndToggle('B')}
              className="btn-deck-b h-8 sm:h-10 rounded-md flex items-center justify-center gap-0.5 text-white cursor-pointer"
              aria-label={deckB.isPlaying ? 'Pause Deck B' : 'Play Deck B'}
            >
              {deckB.isPlaying ? (
                <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                  <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void ensureDeckReadyAndToggle('B', true)}
              className="btn-deck-b h-8 sm:h-10 rounded-md flex items-center justify-center gap-1 font-display font-extrabold text-xs sm:text-sm tracking-wider text-white cursor-pointer"
            >
              <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-white" /> PLAY
            </button>
          </div>
        </section>
      </main>

      {/* 4. BOTTOM PERFORMANCE STRIP (SAMPLER / JINGLES BOX MOVABLE LEFT ↔ RIGHT) */}
      <section
        ref={perfRowRef}
        className="shrink-0 px-1.5 sm:px-2 pb-1.5 grid gap-1.5 sm:gap-2"
        style={{
          gridTemplateColumns: panelOrder
            .map((id) =>
              id === 'crossfader' ? '1.28fr' : id === 'record' ? '0.74fr' : '1.08fr'
            )
            .join(' '),
        }}
      >
        {panelOrder.map((panelId) => {
          if (panelId === 'effects') {
            const fx1Keys: AudioFxKey[] = ['echo', 'reverb', 'flanger', 'filter', 'delay'];
            const fx2Keys: AudioFxKey[] = ['bitcrush', 'gate', 'phaser', 'chorus', 'hpf', 'brake'];
            const fxLabels: Record<AudioFxKey, string> = {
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
            const list = fxBank === 'fx1' ? fx1Keys : fx2Keys;
            return (
              <div key="effects" className="hardware-panel rounded-lg p-1.5 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-between gap-1 leading-none">
                  <div className="flex items-center gap-0.5 text-[9.5px] font-display font-bold tracking-wider text-white uppercase">
                    <Activity className="w-3 h-3 text-fuchsia-400" /> FX
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setFxBank('fx1')}
                      className={`px-1 py-0.5 rounded text-[8px] font-bold cursor-pointer ${
                        fxBank === 'fx1' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      FX1
                    </button>
                    <button
                      type="button"
                      onClick={() => setFxBank('fx2')}
                      className={`px-1 py-0.5 rounded text-[8px] font-bold cursor-pointer ${
                        fxBank === 'fx2' ? 'bg-fuchsia-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      FX2
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {list.map((fx) => {
                    const active = fxState[fx];
                    return (
                      <button
                        key={fx}
                        type="button"
                        onClick={() => toggleFx(fx)}
                        className={`py-1 rounded text-[9px] sm:text-[9.5px] font-bold cursor-pointer transition-all truncate px-0.5 ${
                          active
                            ? 'bg-fuchsia-600 text-white border border-fuchsia-300'
                            : 'btn-pad text-slate-200 hover:border-fuchsia-400/60'
                        }`}
                      >
                        {fxLabels[fx]}
                      </button>
                    );
                  })}
                  {fxBank === 'fx1' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateFx({
                          echo: false,
                          reverb: false,
                          flanger: false,
                          filter: false,
                          delay: false,
                          bitcrush: false,
                          gate: false,
                          phaser: false,
                          chorus: false,
                          hpf: false,
                          brake: false,
                        })
                      }
                      className="btn-pad py-1 rounded text-[9px] sm:text-[9.5px] font-bold text-slate-400 hover:text-white cursor-pointer"
                      title="Clear all audio effects"
                    >
                      Off
                    </button>
                  )}
                </div>
                {(fxState.filter || fxState.hpf) && (
                  <div className="flex items-center gap-1 pt-0.5">
                    <span className="text-[8px] font-mono text-fuchsia-300 uppercase">
                      {fxState.hpf && !fxState.filter ? 'HPF' : 'FLT'}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={fxState.filterFreq}
                      onChange={(e) => updateFx({ filterFreq: parseFloat(e.target.value) })}
                      aria-label="Filter cutoff sweep"
                      className="flex-1 h-1 accent-fuchsia-400 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            );
          }

          if (panelId === 'sampler') {
            const samplerIdx = panelOrder.indexOf('sampler');
            return (
              <div
                key="sampler"
                className={`hardware-panel rounded-lg p-1.5 flex flex-col justify-between gap-1 transition-shadow ${
                  isDraggingSampler ? 'ring-2 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.5)]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1 leading-none">
                  {/* Drag handle + Left/Right move controls */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveSampler(-1)}
                      disabled={samplerIdx === 0}
                      title="Hamisha kushoto"
                      aria-label="Move sampler box left"
                      className="p-0.5 rounded bg-slate-800 hover:bg-sky-600 disabled:opacity-30 text-slate-200 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronLeft className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setIsDraggingSampler(true);
                      }}
                      onPointerMove={(e) => {
                        if (isDraggingSampler) handleSamplerDragMove(e.clientX);
                      }}
                      onPointerUp={() => setIsDraggingSampler(false)}
                      onPointerCancel={() => setIsDraggingSampler(false)}
                      title="Shika na buruta kushoto / kulia"
                      aria-label="Drag sampler box left or right"
                      className="p-0.5 rounded text-slate-400 hover:text-amber-300 cursor-grab active:cursor-grabbing touch-none"
                    >
                      <GripVertical className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSampler(1)}
                      disabled={samplerIdx === panelOrder.length - 1}
                      title="Hamisha kulia"
                      aria-label="Move sampler box right"
                      className="p-0.5 rounded bg-slate-800 hover:bg-sky-600 disabled:opacity-30 text-slate-200 cursor-pointer disabled:cursor-default"
                    >
                      <ChevronRight className="w-2.5 h-2.5" />
                    </button>
                  </div>

                  {/* FX / JINGLES switcher */}
                  <div className="flex items-center gap-0.5 text-[10px] font-display font-bold tracking-wider text-white uppercase">
                    <button
                      type="button"
                      onClick={() => setSamplerBank('fx')}
                      className={`px-1 py-0.5 rounded text-[8.5px] cursor-pointer ${
                        samplerBank === 'fx' ? 'bg-amber-500 text-black font-extrabold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      FX
                    </button>
                    <button
                      type="button"
                      onClick={() => setSamplerBank('jingles')}
                      className={`px-1 py-0.5 rounded text-[8.5px] cursor-pointer ${
                        samplerBank === 'jingles' ? 'bg-amber-500 text-black font-extrabold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      JINGLES
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreInitialSection('samples');
                      setActiveTab('more');
                    }}
                    title="Manage phone sample jingles"
                    className="p-0.5 rounded bg-slate-800 hover:bg-amber-500 text-amber-300 hover:text-black cursor-pointer shrink-0"
                    aria-label="Manage phone jingles"
                  >
                    <Plus className="w-2.5 h-2.5" />
                  </button>
                </div>

                {samplerBank === 'fx' ? (
                  <div className="grid grid-cols-2 gap-1">
                    {([
                      { id: 'applause', label: 'Applause' },
                      { id: 'horn', label: 'Horn' },
                      { id: 'siren', label: 'Siren' },
                      { id: 'boom', label: 'Boom' },
                    ] as const).map((pad) => {
                      const lit = activeSamplerPad === pad.id;
                      return (
                        <button
                          key={pad.id}
                          type="button"
                          onClick={() => handleTriggerSampler(pad.id)}
                          className={`py-1 rounded text-[9px] sm:text-[10px] font-bold cursor-pointer transition-all ${
                            lit
                              ? 'bg-amber-400 text-black border border-white shadow-[0_0_12px_rgba(251,191,36,0.8)]'
                              : 'btn-pad text-slate-100 hover:border-amber-400/60'
                          }`}
                        >
                          {pad.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-1">
                    {customSamples.map((slot) => {
                      const lit = activeSamplerPad === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => {
                            if (slot.loaded) {
                              handleTriggerSampler(slot.id);
                            } else {
                              pendingJingleSlotRef.current = slot.id;
                              jingleFileInputRef.current?.click();
                            }
                          }}
                          title={slot.loaded ? `Play ${slot.label}` : 'Tap to load jingle from phone'}
                          className={`py-1 px-1 rounded text-[9px] sm:text-[10px] font-bold truncate cursor-pointer transition-all flex items-center justify-center gap-0.5 ${
                            lit
                              ? 'bg-amber-400 text-black border border-white shadow-[0_0_12px_rgba(251,191,36,0.8)]'
                              : slot.loaded
                                ? 'bg-amber-500/20 border border-amber-400/55 text-amber-100 hover:bg-amber-500/35'
                                : 'btn-pad text-slate-400 hover:text-amber-200 hover:border-amber-400/50'
                          }`}
                        >
                          {!slot.loaded && <Upload className="w-2.5 h-2.5 shrink-0" />}
                          <span className="truncate">{slot.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          if (panelId === 'crossfader') {
            return (
              <div key="crossfader" className="hardware-panel rounded-lg px-2.5 py-1.5 flex flex-col items-center justify-center gap-1 border border-slate-500/40">
                <div className="w-full flex items-center gap-2">
                  <span className="font-display font-extrabold text-xl sm:text-2xl text-sky-400 leading-none drop-shadow-[0_0_8px_rgba(0,157,255,0.65)]">
                    A
                  </span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.01}
                    value={crossfader}
                    onChange={(e) => handleCrossfaderChange(parseFloat(e.target.value))}
                    onDoubleClick={() => handleCrossfaderChange(0)}
                    className="dj-crossfader flex-1 h-7"
                    aria-label="Deck A to Deck B Crossfader"
                  />
                  <span className="font-display font-extrabold text-xl sm:text-2xl text-rose-500 leading-none drop-shadow-[0_0_8px_rgba(255,31,68,0.65)]">
                    B
                  </span>
                </div>
                <span className="font-display font-bold text-[10px] tracking-[0.2em] text-slate-200 uppercase leading-none">
                  CROSSFADER
                </span>
              </div>
            );
          }

          if (panelId === 'videofx') {
            return (
              <div key="videofx" className="hardware-panel rounded-lg p-1.5 flex flex-col justify-between gap-1">
                <div className="flex items-center justify-center gap-1 text-[10px] font-display font-bold tracking-wider text-white uppercase leading-none">
                  <Video className="w-3 h-3 text-sky-400" /> VIDEO FX
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {([
                    { id: 'fade', label: 'Fade' },
                    { id: 'zoom', label: 'Zoom' },
                    { id: 'mirror', label: 'Mirror' },
                    { id: 'blur', label: 'Blur' },
                  ] as const).map((vfx) => {
                    const active = videoFx[vfx.id];
                    return (
                      <button
                        key={vfx.id}
                        type="button"
                        onClick={() => toggleVideoFx(vfx.id)}
                        className={`py-1 rounded text-[9px] sm:text-[10px] font-bold cursor-pointer transition-all ${
                          active
                            ? 'bg-sky-500 text-white border border-sky-200 shadow-[0_0_10px_rgba(14,165,233,0.65)]'
                            : 'btn-pad text-slate-200 hover:border-sky-400/60'
                        }`}
                      >
                        {vfx.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          return (
            <div key="record" className="hardware-panel rounded-lg p-1.5 flex flex-col items-center justify-between gap-0.5">
              <div className="flex items-center gap-1 text-[10px] font-display font-bold tracking-wider text-white uppercase leading-none">
                <span className={`w-2 h-2 rounded-full bg-[#ff1f3d] ${isRecording ? 'animate-pulse' : ''}`} />
                RECORD
              </div>
              <span className="font-mono tabular-nums text-[10px] sm:text-[11px] font-bold text-slate-100 leading-none">
                {formatRecClock(recordingSec)}
              </span>
              <button
                type="button"
                onClick={() => void handleToggleRecording()}
                className={`w-full py-1 rounded flex items-center justify-center cursor-pointer ${
                  isRecording
                    ? 'btn-deck-b ring-2 ring-white/80'
                    : 'btn-deck-b hover:brightness-110'
                }`}
                aria-label={isRecording ? 'Stop Recording' : 'Start Recording Mix'}
              >
                <Mic className="w-3.5 h-3.5 text-white" />
              </button>
            </div>
          );
        })}
      </section>

      {/* 5. BOTTOM NAVIGATION DOCK */}
      <nav className="shrink-0 h-[44px] sm:h-[50px] grid grid-cols-[1fr_1fr_1fr_1.9fr_1fr_1fr_1fr] items-stretch bg-gradient-to-b from-[#0b101c] to-[#04060c] border-t border-slate-600/60">
        {([
          { id: 'home', label: 'HOME', icon: Home },
          { id: 'music', label: 'MUSIC', icon: Music },
          { id: 'videos', label: 'VIDEOS', icon: Video },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 border-r border-slate-700/50 cursor-pointer transition-all ${
                active
                  ? 'bg-gradient-to-b from-[#1666e8] to-[#023eb8] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_0_14px_rgba(0,136,255,0.5)]'
                  : 'text-slate-200 hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              <span className="font-display font-bold text-[9px] sm:text-[10px] tracking-wider leading-none">
                {item.label}
              </span>
            </button>
          );
        })}

        {/* Center Metallic Brand Plate */}
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="relative flex flex-col items-center justify-center px-2 overflow-hidden border-r border-slate-700/50 bg-gradient-to-b from-[#131926] to-[#060911] cursor-pointer"
        >
          {/* Neon blue left chevron & red right chevron accents */}
          <span className="pointer-events-none absolute left-1 inset-y-0 flex items-center text-sky-400 font-black text-2xl opacity-75">
            »
          </span>
          <span className="pointer-events-none absolute right-1 inset-y-0 flex items-center text-rose-500 font-black text-2xl opacity-75">
            «
          </span>
          <div className="font-display italic font-extrabold text-sm sm:text-xl leading-none tracking-tight whitespace-nowrap">
            <span className="text-white">VDS.LEGA</span>
            <span className="text-[#ff233c]">.DJ</span>
          </div>
          <span className="font-display font-bold text-[7px] sm:text-[8px] tracking-[0.18em] text-amber-300 leading-none mt-0.5 whitespace-nowrap">
            MIX · SCRATCH · ENJOY
          </span>
        </button>

        {([
          { id: 'playlist', label: 'PLAYLIST', icon: ListMusic },
          { id: 'settings', label: 'SETTINGS', icon: Settings },
          { id: 'more', label: 'MORE', icon: MoreHorizontal },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 border-r last:border-r-0 border-slate-700/50 cursor-pointer transition-all ${
                active
                  ? 'bg-gradient-to-b from-[#e0243c] to-[#9b0018] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_0_14px_rgba(255,31,68,0.5)]'
                  : 'text-slate-200 hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              <span className="font-display font-bold text-[9px] sm:text-[10px] tracking-wider leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ACTIVE OVERLAYS */}
      {(activeTab === 'music' || activeTab === 'videos' || activeTab === 'playlist') && (
        <LibraryView
          mode={activeTab}
          tracks={tracks}
          playlists={playlists}
          activeDeckATrackId={deckA.trackId}
          activeDeckBTrackId={deckB.trackId}
          onImportFiles={(files, kind) => handleImportFiles(files, kind)}
          onLoadToDeck={(deckId, track) => void loadTrackIntoDeck(deckId, track, false)}
          onDeleteTrack={(trackId) =>
            setTracks((prev) => {
              const target = prev.find((t) => t.id === trackId);
              if (target?.source === 'local' && target.url) {
                URL.revokeObjectURL(target.url);
              }
              return prev.filter((t) => t.id !== trackId);
            })
          }
          onCreatePlaylist={(name) =>
            setPlaylists((prev) => [...prev, { id: `pl-${Date.now()}`, name, trackIds: [], createdAt: Date.now() }])
          }
          onDeletePlaylist={(id) => setPlaylists((prev) => prev.filter((p) => p.id !== id))}
          onToggleTrackInPlaylist={(playlistId, trackId) =>
            setPlaylists((prev) =>
              prev.map((p) => {
                if (p.id !== playlistId) return p;
                const exists = p.trackIds.includes(trackId);
                return {
                  ...p,
                  trackIds: exists ? p.trackIds.filter((x) => x !== trackId) : [...p.trackIds, trackId],
                };
              })
            )
          }
          onClose={() => setActiveTab('home')}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          settings={settings}
          fxState={fxState}
          onUpdateSettings={handleUpdateSettings}
          onUpdateFx={updateFx}
          onClose={() => setActiveTab('home')}
        />
      )}

      {activeTab === 'more' && (
        <MoreView
          initialSection={moreInitialSection}
          recordings={recordings}
          customSamples={customSamples}
          jingleVolume={settings.jingleVolume}
          onDeleteRecording={(id) =>
            setRecordings((prev) => {
              const rec = prev.find((r) => r.id === id);
              if (rec?.url) URL.revokeObjectURL(rec.url);
              return prev.filter((r) => r.id !== id);
            })
          }
          onUploadCustomSample={(id, file) => void handleUploadCustomSample(id, file)}
          onRenameCustomSample={handleRenameCustomSample}
          onDeleteCustomSample={handleDeleteCustomSample}
          onPreviewJingle={handleTriggerSampler}
          onStopJingle={(id) => djEngine.stopJingle(id)}
          onChangeJingleVolume={(vol) => handleUpdateSettings({ jingleVolume: vol })}
          onClose={() => {
            setMoreInitialSection('recordings');
            setActiveTab('home');
          }}
        />
      )}

      {/* Subtle transient action confirmation toast */}
      {toast && (
        <div className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-[60] px-3 py-1.5 rounded-md bg-black/90 border border-sky-400/50 text-xs font-semibold text-white shadow-xl flex items-center gap-2">
          <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
          {toast}
        </div>
      )}
    </div>
  );
}
