import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Disc3,
  FolderOpen,
  Headphones,
  Menu,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Settings,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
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
import {
  deleteJingleFromDb,
  loadAllJinglesFromDb,
  saveJingleToDb,
  updateJingleLabelInDb,
} from './storage/jingleStore';
import { JogWheel } from './components/JogWheel';
import { DeckWaveform } from './components/DeckWaveform';
import { VerticalWaveformMirror } from './components/VerticalWaveformMirror';
import { CenterDotVisualizer } from './components/CenterDotVisualizer';
import { EqKnob } from './components/EqKnob';
import { VerticalFader } from './components/VerticalFader';
import { VuMeter } from './components/VuMeter';
import { VideoCenter, VideoDockPos } from './components/VideoCenter';
import { LibraryView } from './components/LibraryView';
import { SettingsView } from './components/SettingsView';
import { MoreView } from './components/MoreView';
import { FxPanel, MenuDrawer, RecordingPanel, SamplerPanel } from './components/ControllerPanels';

type ActivePanel =
  | null
  | 'menu'
  | 'fx'
  | 'sampler'
  | 'rec'
  | 'music'
  | 'videos'
  | 'playlist'
  | 'settings'
  | 'more';

type CenterMode = 'wave' | 'mixer' | 'video';

const MUSICAL_KEYS = ['C', 'Cm', 'D', 'Dm', 'E', 'Em', 'F', 'G', 'Gm', 'A', 'Am', 'B'];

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
  skin: 'djay',
};

function createInitialDeck(track: MediaTrack): DeckState {
  const placeholderPeaks = Array.from({ length: 180 }, (_, i) => {
    const v =
      0.28 +
      0.52 * Math.abs(Math.sin(i * 0.24 + (track.id.includes('siya') ? 1.4 : 0))) +
      0.18 * Math.abs(Math.cos(i * 0.9));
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

function formatRemaining(cur: number, dur: number): string {
  const rem = Math.max(0, dur - cur);
  const m = Math.floor(rem / 60);
  const s = Math.floor(rem % 60);
  return `-${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRecClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  // Single collapsible panel system — only ONE panel may be open at a time
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  // Central column defaults to the approved dual vertical waveforms; Video box stays hidden until opened
  const [centerMode, setCenterMode] = useState<CenterMode>('wave');
  const [keyIdxA, setKeyIdxA] = useState(0);
  const [keyIdxB, setKeyIdxB] = useState(0);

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
  const [activeScratchPad, setActiveScratchPad] = useState<string | null>(null);
  const [videoFx, setVideoFx] = useState<VideoFxState>({
    fade: true,
    zoom: false,
    mirror: false,
    blur: false,
    focusDeck: 'auto',
  });
  const [isVideoFullscreen, setIsVideoFullscreen] = useState(false);
  const [videoDockPos, setVideoDockPos] = useState<VideoDockPos>('center');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [customSamples, setCustomSamples] = useState<CustomSample[]>([
    { id: 'jingle1', label: 'Jingle 1', loaded: false },
    { id: 'jingle2', label: 'Jingle 2', loaded: false },
    { id: 'jingle3', label: 'Jingle 3', loaded: false },
    { id: 'jingle4', label: 'Jingle 4', loaded: false },
  ]);
  const [moreInitialSection, setMoreInitialSection] = useState<'recordings' | 'samples' | 'android'>('samples');
  const [activeSamplerPad, setActiveSamplerPad] = useState<SamplerPadId | null>(null);
  const [meters, setMeters] = useState({ masterL: 0, masterR: 0, bassEnergy: 0 });
  const [toast, setToast] = useState<string | null>(null);
  const [dismissPortraitTip, setDismissPortraitTip] = useState(false);

  const deckVideoInputRef = useRef<HTMLInputElement | null>(null);
  const jingleFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingJingleSlotRef = useRef<JingleId>('jingle1');
  const pendingVideoDeckRef = useRef<DeckId>('A');
  const toastTimerRef = useRef<number | null>(null);

  const togglePanel = (panel: Exclude<ActivePanel, null>) => {
    setActivePanel((curr) => (curr === panel ? null : panel));
  };

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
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
      localStorage.setItem('vds_dj_settings', JSON.stringify(settings));
    } catch {
      // Ignore quota errors
    }
    djEngine.setScratchFeel(settings.scratchFeel);
    djEngine.setJingleVolume(settings.jingleVolume);
    djEngine.setLatencyHint(settings.audioLatencyMode);
    djEngine.setMasterVolume(settings.masterVolume);
  }, [settings]);

  // Restore saved offline phone jingles from IndexedDB on boot
  useEffect(() => {
    let active = true;
    void loadAllJinglesFromDb().then(async (rows) => {
      if (!active || rows.length === 0) return;
      const metaMap = new Map(rows.map((r) => [r.id, r]));
      setCustomSamples((prev) =>
        prev.map((slot) => {
          const row = metaMap.get(slot.id);
          if (!row) return slot;
          return { ...slot, label: row.label, duration: row.duration, size: row.size, loaded: true };
        })
      );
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

  // Smooth animation loop polling real Web Audio VU levels + deck timestamps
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
        setMeters({ masterL: snap.masterL, masterR: snap.masterR, bassEnergy: snap.bassEnergy });
        setDeckA((prev) => (prev.isPlaying || prev.isScratching ? { ...prev, currentTime: snap.timeA } : prev));
        setDeckB((prev) => (prev.isPlaying || prev.isScratching ? { ...prev, currentTime: snap.timeB } : prev));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [settings.liteMode]);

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
        if (track.kind === 'video') {
          setCenterMode('video');
        }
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
      if (self.isPlaying && other.isPlaying && self.duration > 0 && targetBpm > 40) {
        const beatSecSelf = 60 / Math.max(40, self.baseBpm);
        const beatSecOther = 60 / Math.max(40, other.baseBpm);
        const otherPhase = (djEngine.getCurrentTime(otherId) % beatSecOther) / beatSecOther;
        const selfTime = djEngine.getCurrentTime(deckId);
        const curBeatIdx = Math.floor(selfTime / beatSecSelf);
        const alignedTime = Math.min(self.duration - 0.05, Math.max(0, (curBeatIdx + otherPhase) * beatSecSelf));
        if (Math.abs(alignedTime - selfTime) > 0.025) djEngine.seek(deckId, alignedTime);
      }
      setter((prev) => ({ ...prev, tempo: nextTempo }));
      showToast(`Deck ${deckId} synced · ${targetBpm.toFixed(1)} BPM`);
    },
    [deckA, deckB, showToast]
  );

  const handleTempoChange = (deckId: DeckId, sliderNorm: number) => {
    const tempo = (sliderNorm - 0.5) * 0.5;
    djEngine.ensureContext();
    djEngine.setTempo(deckId, tempo);
    (deckId === 'A' ? setDeckA : setDeckB)((prev) => ({ ...prev, tempo }));
  };

  const handleEqChange = (deckId: DeckId, band: keyof DeckEq, val: number) => {
    djEngine.ensureContext();
    (deckId === 'A' ? setDeckA : setDeckB)((prev) => {
      const nextEq = { ...prev.eq, [band]: val };
      djEngine.setEq(deckId, nextEq);
      return { ...prev, eq: nextEq };
    });
  };

  const handleVolumeChange = (deckId: DeckId, val: number) => {
    djEngine.ensureContext();
    djEngine.setDeckVolume(deckId, val);
    (deckId === 'A' ? setDeckA : setDeckB)((prev) => ({ ...prev, volume: val }));
  };

  const handleCrossfaderChange = (val: number) => {
    const clamped = Math.max(-1, Math.min(1, val));
    djEngine.ensureContext();
    setCrossfader(clamped);
    djEngine.setCrossfader(clamped, settings.crossfaderCurve);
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

  const updateFx = (patch: Partial<AudioFxState>) => {
    djEngine.ensureContext();
    setFxState((prev) => {
      const next = { ...prev, ...patch };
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
      if (!state.isPlaying) void ensureDeckReadyAndToggle(deckId, true);
    }
  };

  const handleScratchFx = (deckId: DeckId, fx: ScratchFxType) => {
    djEngine.triggerScratchFx(deckId, fx);
    const key = `${deckId}-${fx}`;
    setActiveScratchPad(key);
    window.setTimeout(() => setActiveScratchPad((curr) => (curr === key ? null : curr)), 360);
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
        showToast('Mix saved inside REC panel');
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
    if (autoLoadDeck && added[0]) void loadTrackIntoDeck(autoLoadDeck, added[0], false);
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
        prev.map((s) => (s.id === id ? { ...s, label, duration, size: file.size, loaded: true } : s))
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
      showToast(`Jingle "${label}" saved offline`);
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
      prev.map((s) => (s.id === id ? { id, label: `Jingle ${num}`, loaded: false } : s))
    );
    showToast(`Jingle ${num} removed`);
  };

  const toggleAppFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'q') void ensureDeckReadyAndToggle('A');
      else if (k === 'w') void ensureDeckReadyAndToggle('B');
      else if (k === 'escape') setActivePanel(null);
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
  const anyFxActive = (
    ['echo', 'reverb', 'flanger', 'filter', 'delay', 'bitcrush', 'gate', 'phaser', 'chorus', 'hpf', 'brake'] as AudioFxKey[]
  ).some((k) => fxState[k]);
  const isHardwareSkin = settings.skin === 'hardware';

  return (
    <div
      className={`chassis-bg relative w-screen h-screen flex flex-col overflow-hidden select-none text-white ${
        settings.liteMode ? 'lite-mode' : ''
      } ${isHardwareSkin ? 'skin-hardware' : ''}`}
    >
      {/* Hidden quick video & jingle file importers */}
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

      {/* Soft portrait orientation prompt for narrow phones */}
      {!dismissPortraitTip && (
        <div className="hidden max-[540px]:portrait:flex fixed inset-0 z-[70] bg-[#04060c]/95 backdrop-blur-md flex-col items-center justify-center p-6 text-center gap-4">
          <RotateCw className="w-12 h-12 text-cyan-400 animate-spin" style={{ animationDuration: '4s' }} />
          <h2 className="font-display font-extrabold text-2xl tracking-wide text-white uppercase">
            Rotate to Landscape
          </h2>
          <p className="text-sm text-slate-300 max-w-xs">
            VDS.LEGA.DJ MOBILE PRO is designed for spacious full-screen horizontal dual-deck mixing.
          </p>
          <button
            type="button"
            onClick={() => setDismissPortraitTip(true)}
            className="btn-deck-a-solid px-5 py-2.5 rounded-lg text-xs font-bold text-white cursor-pointer"
          >
            Continue Anyway
          </button>
        </div>
      )}

      {/* 1. CLEAN TOP BAR — 3 ZONES: Brand | Center FX / View / Sampler | Headphones / REC / Settings */}
      <header className="shrink-0 h-[46px] px-2 sm:px-3 flex items-center justify-between gap-2 bg-gradient-to-b from-[#0b1022] to-[#050814] border-b border-slate-700/50">
        {/* Left: Menu + Gold Crown + Brand */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => togglePanel('menu')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              activePanel === 'menu' ? 'bg-white/15 text-cyan-300' : 'text-slate-200 hover:bg-white/10'
            }`}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setActivePanel(null)}
            className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            aria-label="Return to clean DJ controller"
          >
            <Crown className="w-5 h-5 text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.65)] shrink-0" />
            <div className="flex flex-col leading-none text-left">
              <div className="font-display italic font-extrabold text-base sm:text-xl tracking-tight leading-none whitespace-nowrap">
                <span className="text-white">VDS.LEGA</span>
                <span className={isHardwareSkin ? 'text-[#ff233c]' : 'text-[#e024ff]'}>.DJ</span>
              </div>
              <span className="font-display font-bold text-[7.5px] sm:text-[8.5px] tracking-[0.2em] text-amber-300 leading-none mt-0.5">
                MOBILE PRO
              </span>
            </div>
          </button>
        </div>

        {/* Center Segmented Control: FX | Center Switcher (Wave / Mixer / Video) | Sampler */}
        <div className="flex items-center bg-[#0a0f1f] border border-slate-600/60 rounded-lg p-0.5 shrink-0 shadow-inner">
          <button
            type="button"
            onClick={() => togglePanel('fx')}
            className={`h-8 px-3 sm:px-4 rounded-md text-xs font-display font-extrabold tracking-wider cursor-pointer transition-all whitespace-nowrap ${
              activePanel === 'fx' || anyFxActive
                ? 'btn-deck-a-solid text-white'
                : 'text-slate-200 hover:bg-white/8'
            }`}
          >
            FX
          </button>
          <button
            type="button"
            onClick={() =>
              setCenterMode((m) => (m === 'wave' ? 'mixer' : 'wave'))
            }
            title="Toggle Vertical Waveforms / Mixer"
            aria-label="Toggle Vertical Waveforms or Mixer"
            className={`h-8 px-3 sm:px-4 rounded-md flex items-center justify-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
              centerMode === 'wave'
                ? 'btn-deck-a-solid text-white'
                : centerMode === 'mixer'
                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-200 hover:bg-white/8'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => togglePanel('sampler')}
            title="Open Sampler & Phone Jingles"
            aria-label="Open Sampler"
            className={`h-8 px-3 sm:px-4 rounded-md flex items-center justify-center cursor-pointer transition-all whitespace-nowrap ${
              activePanel === 'sampler'
                ? 'bg-amber-500 text-black font-extrabold'
                : 'text-slate-200 hover:bg-white/8'
            }`}
          >
            <Disc3 className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Headphones Cue | REC Panel | Settings | Signal Bars */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleUpdateSettings({ headphonesEnabled: !settings.headphonesEnabled })}
            title="Toggle Headphone Monitoring"
            aria-label="Toggle Headphones"
            className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              settings.headphonesEnabled
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Headphones className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => togglePanel('rec')}
            className={`h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold tracking-wide cursor-pointer transition-all whitespace-nowrap ${
              isRecording
                ? 'bg-rose-600/35 text-rose-100 border border-rose-400 shadow-[0_0_12px_rgba(255,31,68,0.5)]'
                : activePanel === 'rec'
                  ? 'bg-white/15 text-rose-300'
                  : 'text-slate-100 hover:bg-white/10'
            }`}
          >
            <span className={`w-3 h-3 rounded-full bg-[#ff1f3d] shrink-0 ${isRecording ? 'animate-pulse' : ''}`} />
            <span>{isRecording ? formatRecClock(recordingSec) : 'REC'}</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('settings')}
            aria-label="Open Settings"
            className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              activePanel === 'settings' ? 'bg-white/15 text-cyan-300' : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <Settings className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>

          <div className="hidden md:flex items-end gap-[2px] h-4 pl-1">
            {[0.38, 0.58, 0.8, 1].map((h, i) => (
              <span
                key={i}
                className="w-1 rounded-t-[1px] bg-cyan-400"
                style={{
                  height: `${Math.max(28, Math.min(100, h * (36 + meters.bassEnergy * 80)))}%`,
                }}
              />
            ))}
          </div>
        </div>
      </header>

      {/* 2. UPPER DECK INFO + HORIZONTAL WAVEFORMS + CENTER DOT VISUALIZER */}
      <section className="shrink-0 grid grid-cols-[1fr_minmax(150px,22%)_1fr] gap-1 sm:gap-1.5 px-1.5 sm:px-2 pt-1.5 pb-1">
        {/* DECK A INFO & CYAN WAVEFORM */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => togglePanel('music')}
                title="Tap to load track into Deck A"
                aria-label="Load media for Deck A"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-md shrink-0 overflow-hidden border border-cyan-400/70 bg-gradient-to-br from-cyan-500/35 via-blue-900 to-[#040a18] flex items-center justify-center cursor-pointer hover:brightness-125"
              >
                {deckA.kind === 'video' ? (
                  <Video className="w-5 h-5 text-cyan-200" />
                ) : (
                  <Music className="w-5 h-5 text-cyan-200" />
                )}
              </button>
              <div className="min-w-0 leading-tight">
                <div className="text-xs sm:text-sm font-bold text-white truncate">{deckA.title}</div>
                <div className="text-[10px] text-slate-300 truncate flex items-center gap-1.5">
                  <span className="truncate">{deckA.artist}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-cyan-300">{displayedBpmA} BPM</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 text-right leading-tight pr-0.5">
              <button
                type="button"
                onClick={() => setKeyIdxA((k) => (k + 1) % MUSICAL_KEYS.length)}
                className="cursor-pointer hover:text-cyan-300"
                title="Tap to shift displayed track key"
              >
                <div className="text-[8px] font-semibold text-slate-400 uppercase">KEY</div>
                <div className="font-mono text-xs font-bold text-white">{MUSICAL_KEYS[keyIdxA]}</div>
              </button>
              <div>
                <div className="text-[8px] font-semibold text-slate-400 uppercase">TIME</div>
                <div className="font-mono tabular-nums text-xs font-bold text-white">
                  {formatRemaining(deckA.currentTime, deckA.duration)}
                </div>
              </div>
            </div>
          </div>
          <div className="h-[30px] sm:h-[36px] w-full">
            <DeckWaveform
              deckId="A"
              peaks={deckA.peaks}
              progress={progressA}
              duration={deckA.duration}
              bpm={deckA.baseBpm * (1 + deckA.tempo)}
              isPlaying={deckA.isPlaying}
              liteMode={settings.liteMode}
              onSeek={(f) => handleSeek('A', f)}
            />
          </div>
        </div>

        {/* CENTER TOP DOT VISUALIZER (tap to open HD Video inside center stage) */}
        <button
          type="button"
          onClick={() => setCenterMode((m) => (m === 'video' ? 'wave' : 'video'))}
          title="Tap to show or hide HD Video Booth"
          className="relative rounded-lg border border-slate-700/70 bg-[#03050d] overflow-hidden cursor-pointer hover:border-cyan-400/60 transition-colors"
        >
          <CenterDotVisualizer
            isPlaying={deckA.isPlaying || deckB.isPlaying}
            liteMode={settings.liteMode}
          />
          <span className="sr-only">Toggle HD Video Preview</span>
        </button>

        {/* DECK B INFO & MAGENTA WAVEFORM */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0 leading-tight">
              <div className="text-xs sm:text-sm font-bold text-white truncate">{deckB.title}</div>
              <div className="text-[10px] text-slate-300 truncate flex items-center gap-1.5">
                <span className="truncate">{deckB.artist}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums font-semibold text-pink-300">{displayedBpmB} BPM</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-2.5 text-right leading-tight">
                <button
                  type="button"
                  onClick={() => setKeyIdxB((k) => (k + 1) % MUSICAL_KEYS.length)}
                  className="cursor-pointer hover:text-pink-300"
                  title="Tap to shift displayed track key"
                >
                  <div className="text-[8px] font-semibold text-slate-400 uppercase">KEY</div>
                  <div className="font-mono text-xs font-bold text-white">{MUSICAL_KEYS[keyIdxB]}</div>
                </button>
                <div>
                  <div className="text-[8px] font-semibold text-slate-400 uppercase">TIME</div>
                  <div className="font-mono tabular-nums text-xs font-bold text-white">
                    {formatRemaining(deckB.currentTime, deckB.duration)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => togglePanel('videos')}
                title="Tap to load track or video into Deck B"
                aria-label="Load media for Deck B"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-md shrink-0 overflow-hidden border border-pink-400/70 bg-gradient-to-br from-fuchsia-500/35 via-purple-950 to-[#0e0414] flex items-center justify-center cursor-pointer hover:brightness-125"
              >
                {deckB.kind === 'video' ? (
                  <Video className="w-5 h-5 text-pink-200" />
                ) : (
                  <Music className="w-5 h-5 text-pink-200" />
                )}
              </button>
            </div>
          </div>
          <div className="h-[30px] sm:h-[36px] w-full">
            <DeckWaveform
              deckId="B"
              peaks={deckB.peaks}
              progress={progressB}
              duration={deckB.duration}
              bpm={deckB.baseBpm * (1 + deckB.tempo)}
              isPlaying={deckB.isPlaying}
              liteMode={settings.liteMode}
              onSeek={(f) => handleSeek('B', f)}
            />
          </div>
        </div>
      </section>

      {/* 3. SPACIOUS MAIN DUAL DECK STAGE + CENTRAL MIXER / WAVEFORM / VIDEO */}
      <main className="flex-1 min-h-0 grid grid-cols-[1fr_minmax(196px,26%)_1fr] gap-1.5 sm:gap-2 px-1.5 sm:px-2 pb-1">
        {/* DECK A — SPACIOUS CYAN TURNTABLE */}
        <section className="deck-a-panel rounded-xl flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 min-h-0 overflow-hidden">
          <div className="flex flex-col items-center justify-between h-full w-14 sm:w-16 shrink-0 gap-1.5 py-1">
            <button
              type="button"
              onClick={() => handleSync('A')}
              className="btn-deck-a w-full h-9 rounded-lg font-display font-extrabold text-sm tracking-wider text-white cursor-pointer"
            >
              SYNC
            </button>
            <div className="flex-1 min-h-0 w-full flex justify-center">
              <VerticalFader
                deckId="A"
                value={0.5 + deckA.tempo * 2}
                onChange={(v) => handleTempoChange('A', v)}
                onDoubleClick={() => handleTempoChange('A', 0.5)}
                label="TEMPO"
                ariaLabel="Deck A Tempo"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setDeckA((p) => ({ ...p, headphoneCue: !p.headphoneCue }));
                if (!settings.headphonesEnabled) handleUpdateSettings({ headphonesEnabled: true });
                showToast(!deckA.headphoneCue ? 'Deck A Cue → Headphones' : 'Deck A Cue muted');
              }}
              title="Headphone Cue Deck A"
              aria-label="Toggle Headphone Cue Deck A"
              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                deckA.headphoneCue
                  ? 'bg-cyan-500/30 border-cyan-300 text-cyan-200'
                  : 'bg-[#0b1326] border-slate-600/70 text-slate-300 hover:text-white'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 h-full min-w-0 flex items-center justify-center">
            <JogWheel
              deckId="A"
              isPlaying={deckA.isPlaying}
              bpm={deckA.baseBpm}
              tempo={deckA.tempo}
              progress={progressA}
              scratchSensitivity={settings.scratchSensitivity}
              scratchFeel={settings.scratchFeel}
              skin={settings.skin}
              liteMode={settings.liteMode}
              onScratchStateChange={(active) => setDeckA((p) => ({ ...p, isScratching: active }))}
            />
          </div>
        </section>

        {/* CENTER: PURE DUAL VERTICAL WAVEFORMS (default, matching mockup) | MIXER | HIDDEN VIDEO BOOTH */}
        <section className="relative hardware-panel rounded-xl p-1 flex flex-col min-h-0 overflow-hidden">
          <div className="relative flex-1 min-h-0">
            {/* 1. REAL INTERACTIVE CENTRAL MIXER (EQ, Volume Faders, Stereo VU, Master Volume) */}
            <div
              className={`absolute inset-0 flex flex-col justify-between gap-1 transition-opacity duration-150 ${
                centerMode === 'mixer' ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
              }`}
            >
              <div className="flex-1 min-h-0 grid grid-cols-[1fr_auto_auto_auto_1fr] items-center gap-1">
                <div className="flex flex-col justify-between items-start h-full py-0.5">
                  <EqKnob deckId="A" label="HI" value={deckA.eq.high} onChange={(v) => handleEqChange('A', 'high', v)} />
                  <EqKnob deckId="A" label="MD" value={deckA.eq.mid} onChange={(v) => handleEqChange('A', 'mid', v)} />
                  <EqKnob deckId="A" label="LO" value={deckA.eq.low} onChange={(v) => handleEqChange('A', 'low', v)} />
                </div>

                <div className="h-full py-0.5">
                  <VerticalFader
                    deckId="A"
                    value={deckA.volume}
                    onChange={(v) => handleVolumeChange('A', v)}
                    compact
                    ariaLabel="Deck A Volume"
                  />
                </div>

                <div className="h-full py-0.5">
                  <VuMeter leftLevel={meters.masterL} rightLevel={meters.masterR} />
                </div>

                <div className="h-full py-0.5">
                  <VerticalFader
                    deckId="B"
                    value={deckB.volume}
                    onChange={(v) => handleVolumeChange('B', v)}
                    compact
                    ariaLabel="Deck B Volume"
                  />
                </div>

                <div className="flex flex-col justify-between items-end h-full py-0.5">
                  <EqKnob deckId="B" label="HI" value={deckB.eq.high} onChange={(v) => handleEqChange('B', 'high', v)} />
                  <EqKnob deckId="B" label="MD" value={deckB.eq.mid} onChange={(v) => handleEqChange('B', 'mid', v)} />
                  <EqKnob deckId="B" label="LO" value={deckB.eq.low} onChange={(v) => handleEqChange('B', 'low', v)} />
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-1.5 pt-1 border-t border-slate-800">
                <Volume2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={settings.masterVolume}
                  onChange={(e) => handleUpdateSettings({ masterVolume: parseFloat(e.target.value) })}
                  aria-label="Master Volume"
                  className="flex-1 h-1.5 accent-cyan-400 cursor-pointer"
                />
                <span className="font-mono tabular-nums text-[10px] font-bold text-cyan-300 w-8 text-right">
                  {Math.round(settings.masterVolume * 100)}%
                </span>
              </div>
            </div>

            {/* 2. VERTICAL DUAL WAVEFORM MIRROR (matches the approved mockup center visual!) */}
            <div
              className={`absolute inset-0 transition-opacity duration-150 ${
                centerMode === 'wave' ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
              }`}
            >
              <VerticalWaveformMirror
                deckAPeaks={deckA.peaks}
                deckBPeaks={deckB.peaks}
                progressA={progressA}
                progressB={progressB}
                durationA={deckA.duration}
                durationB={deckB.duration}
                isPlayingA={deckA.isPlaying}
                isPlayingB={deckB.isPlaying}
                liteMode={settings.liteMode}
                onSeek={handleSeek}
              />
            </div>

            {/* 3. ALWAYS-MOUNTED HD VIDEO ENGINE (visible when VID selected or fullscreen) */}
            <div
              className={`absolute inset-0 transition-opacity duration-150 ${
                centerMode === 'video' || isVideoFullscreen ? 'opacity-100 z-20' : 'opacity-0 pointer-events-none'
              }`}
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
                djLogoName={settings.djLogoName}
                liteMode={settings.liteMode}
                onChangeDjLogoName={(name) => handleUpdateSettings({ djLogoName: name })}
                onMoveDock={setVideoDockPos}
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
                  (deckId === 'A' ? setDeckA : setDeckB)((p) => ({ ...p, isScratching: true }));
                }}
                onVideoScratchMove={(deckId, dSec, vel) => {
                  djEngine.scratchMove(deckId, dSec, vel);
                }}
                onVideoScratchEnd={(deckId) => {
                  djEngine.scratchEnd(deckId);
                  (deckId === 'A' ? setDeckA : setDeckB)((p) => ({ ...p, isScratching: false }));
                }}
              />
              {centerMode === 'video' && !isVideoFullscreen && (
                <button
                  type="button"
                  onClick={() => setCenterMode('wave')}
                  title="Hide video box"
                  aria-label="Hide video box"
                  className="absolute bottom-1.5 right-1.5 z-30 w-6 h-6 rounded-full bg-black/80 hover:bg-rose-600 border border-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* DECK B — SPACIOUS MAGENTA TURNTABLE */}
        <section className="deck-b-panel rounded-xl flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3 py-1.5 min-h-0 overflow-hidden">
          <div className="flex-1 h-full min-w-0 flex items-center justify-center">
            <JogWheel
              deckId="B"
              isPlaying={deckB.isPlaying}
              bpm={deckB.baseBpm}
              tempo={deckB.tempo}
              progress={progressB}
              scratchSensitivity={settings.scratchSensitivity}
              scratchFeel={settings.scratchFeel}
              skin={settings.skin}
              liteMode={settings.liteMode}
              onScratchStateChange={(active) => setDeckB((p) => ({ ...p, isScratching: active }))}
            />
          </div>

          <div className="flex flex-col items-center justify-between h-full w-14 sm:w-16 shrink-0 gap-1.5 py-1">
            <button
              type="button"
              onClick={() => handleSync('B')}
              className="btn-deck-b w-full h-9 rounded-lg font-display font-extrabold text-sm tracking-wider text-white cursor-pointer"
            >
              SYNC
            </button>
            <div className="flex-1 min-h-0 w-full flex justify-center">
              <VerticalFader
                deckId="B"
                value={0.5 + deckB.tempo * 2}
                onChange={(v) => handleTempoChange('B', v)}
                onDoubleClick={() => handleTempoChange('B', 0.5)}
                label="TEMPO"
                ariaLabel="Deck B Tempo"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setDeckB((p) => ({ ...p, headphoneCue: !p.headphoneCue }));
                if (!settings.headphonesEnabled) handleUpdateSettings({ headphonesEnabled: true });
                showToast(!deckB.headphoneCue ? 'Deck B Cue → Headphones' : 'Deck B Cue muted');
              }}
              title="Headphone Cue Deck B"
              aria-label="Toggle Headphone Cue Deck B"
              className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                deckB.headphoneCue
                  ? 'bg-pink-500/30 border-pink-300 text-pink-200'
                  : 'bg-[#1a0b1f] border-slate-600/70 text-slate-300 hover:text-white'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </main>

      {/* 4. BOTTOM HARDWARE TRANSPORT + CROSSFADER (NO BOTTOM NAVIGATION BAR!) */}
      <footer className="shrink-0 h-[56px] px-1.5 sm:px-2 pb-1.5 pt-0.5 grid grid-cols-[1fr_minmax(156px,24%)_1fr] items-center gap-1.5 sm:gap-2">
        {/* Deck A Transport */}
        <div className="grid grid-cols-3 gap-1.5 h-full">
          <button
            type="button"
            onClick={() => handleCue('A')}
            className="btn-deck-a h-full rounded-xl font-display font-extrabold text-sm sm:text-lg tracking-wider text-white cursor-pointer"
          >
            CUE
          </button>
          <button
            type="button"
            onClick={() => void ensureDeckReadyAndToggle('A')}
            className={`h-full rounded-xl flex items-center justify-center gap-0.5 text-white cursor-pointer ${
              deckA.isPlaying ? 'btn-deck-a-solid' : 'btn-deck-a'
            }`}
            aria-label={deckA.isPlaying ? 'Pause Deck A' : 'Play or Pause Deck A'}
          >
            {deckA.isPlaying ? (
              <Pause className="w-5 h-5 fill-white" />
            ) : (
              <>
                <Pause className="w-4 h-4 fill-white" />
                <Play className="w-4 h-4 fill-white" />
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void ensureDeckReadyAndToggle('A', true)}
            className="btn-deck-a h-full rounded-xl flex items-center justify-center gap-1 font-display font-extrabold text-sm sm:text-base tracking-wider text-white cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-white" /> PLAY
          </button>
        </div>

        {/* Central Crossfader */}
        <div className="h-full hardware-panel rounded-xl px-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleCrossfaderChange(crossfader - 0.2)}
            aria-label="Nudge crossfader left toward Deck A"
            className="p-1 text-cyan-400 hover:text-cyan-200 cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.01}
            value={crossfader}
            onChange={(e) => handleCrossfaderChange(parseFloat(e.target.value))}
            onDoubleClick={() => handleCrossfaderChange(0)}
            className="dj-crossfader flex-1 h-8"
            aria-label="Deck A to Deck B Crossfader"
          />
          <button
            type="button"
            onClick={() => handleCrossfaderChange(crossfader + 0.2)}
            aria-label="Nudge crossfader right toward Deck B"
            className="p-1 text-pink-400 hover:text-pink-200 cursor-pointer shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Deck B Transport */}
        <div className="grid grid-cols-3 gap-1.5 h-full">
          <button
            type="button"
            onClick={() => handleCue('B')}
            className="btn-deck-b h-full rounded-xl font-display font-extrabold text-sm sm:text-lg tracking-wider text-white cursor-pointer"
          >
            CUE
          </button>
          <button
            type="button"
            onClick={() => void ensureDeckReadyAndToggle('B')}
            className={`h-full rounded-xl flex items-center justify-center gap-0.5 text-white cursor-pointer ${
              deckB.isPlaying ? 'btn-deck-b-solid' : 'btn-deck-b'
            }`}
            aria-label={deckB.isPlaying ? 'Pause Deck B' : 'Play or Pause Deck B'}
          >
            {deckB.isPlaying ? (
              <Pause className="w-5 h-5 fill-white" />
            ) : (
              <>
                <Pause className="w-4 h-4 fill-white" />
                <Play className="w-4 h-4 fill-white" />
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => void ensureDeckReadyAndToggle('B', true)}
            className="btn-deck-b h-full rounded-xl flex items-center justify-center gap-1 font-display font-extrabold text-sm sm:text-base tracking-wider text-white cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-white" /> PLAY
          </button>
        </div>
      </footer>

      {/* 5. SINGLE COLLAPSIBLE PANELS (never stacked; close automatically on switch) */}
      {activePanel === 'menu' && (
        <MenuDrawer
          skin={settings.skin}
          onOpenPanel={(p) => setActivePanel(p)}
          onShowVideoInCenter={() => setCenterMode('video')}
          onToggleSkin={() =>
            handleUpdateSettings({ skin: settings.skin === 'djay' ? 'hardware' : 'djay' })
          }
          onToggleFullscreen={toggleAppFullscreen}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'fx' && (
        <FxPanel
          fxState={fxState}
          videoFx={videoFx}
          deckA={deckA}
          deckB={deckB}
          activeScratchPad={activeScratchPad}
          onToggleFx={toggleFx}
          onUpdateFx={updateFx}
          onToggleVideoFx={(key: VideoFxMode) => setVideoFx((prev) => ({ ...prev, [key]: !prev[key] }))}
          onHotCue={handleHotCue}
          onScratchFx={handleScratchFx}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'sampler' && (
        <SamplerPanel
          customSamples={customSamples}
          activeSamplerPad={activeSamplerPad}
          jingleVolume={settings.jingleVolume}
          onTriggerSampler={handleTriggerSampler}
          onPickJingleFile={(id) => {
            pendingJingleSlotRef.current = id;
            jingleFileInputRef.current?.click();
          }}
          onChangeJingleVolume={(vol) => handleUpdateSettings({ jingleVolume: vol })}
          onManageJingles={() => {
            setMoreInitialSection('samples');
            setActivePanel('more');
          }}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'rec' && (
        <RecordingPanel
          isRecording={isRecording}
          recordingSec={recordingSec}
          recordings={recordings}
          onToggleRecording={() => void handleToggleRecording()}
          onDeleteRecording={(id) =>
            setRecordings((prev) => {
              const rec = prev.find((r) => r.id === id);
              if (rec?.url) URL.revokeObjectURL(rec.url);
              return prev.filter((r) => r.id !== id);
            })
          }
          onClose={() => setActivePanel(null)}
        />
      )}

      {(activePanel === 'music' || activePanel === 'videos' || activePanel === 'playlist') && (
        <LibraryView
          mode={activePanel}
          tracks={tracks}
          playlists={playlists}
          activeDeckATrackId={deckA.trackId}
          activeDeckBTrackId={deckB.trackId}
          onImportFiles={(files, kind) => handleImportFiles(files, kind)}
          onLoadToDeck={(deckId, track) => void loadTrackIntoDeck(deckId, track, false)}
          onDeleteTrack={(trackId) =>
            setTracks((prev) => {
              const target = prev.find((t) => t.id === trackId);
              if (target?.source === 'local' && target.url) URL.revokeObjectURL(target.url);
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
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'settings' && (
        <SettingsView
          settings={settings}
          fxState={fxState}
          onUpdateSettings={handleUpdateSettings}
          onUpdateFx={updateFx}
          onClose={() => setActivePanel(null)}
        />
      )}

      {activePanel === 'more' && (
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
          onClose={() => setActivePanel(null)}
        />
      )}

      {/* Subtle transient feedback toast */}
      {toast && (
        <div className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-[60] px-3 py-1.5 rounded-lg bg-[#070d1e]/95 border border-cyan-400/50 text-xs font-semibold text-white shadow-xl flex items-center gap-2">
          <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
          {toast}
        </div>
      )}
    </div>
  );
}
