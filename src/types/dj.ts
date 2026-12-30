export type DeckId = 'A' | 'B';

export type AppTab = 'home' | 'music' | 'videos' | 'playlist' | 'settings' | 'more';

export type MediaKind = 'audio' | 'video';

export interface MediaTrack {
  id: string;
  title: string;
  artist: string;
  kind: MediaKind;
  duration: number; // seconds
  bpm: number;
  source: 'builtin' | 'local';
  builtinPreset?: 'amapiano_vibe' | 'siyajabula' | 'afro_tech' | 'sunset_log';
  url?: string; // blob URL for local files
  fileName?: string;
  fileSize?: number;
  peaks?: number[];
  addedAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
}

export interface RecordingItem {
  id: string;
  name: string;
  duration: number;
  size: number;
  url: string;
  mimeType: string;
  createdAt: number;
}

export interface DeckEq {
  high: number; // -1 to 1 (maps to -18dB to +12dB)
  mid: number;
  low: number;
}

export interface DeckState {
  trackId: string | null;
  title: string;
  artist: string;
  kind: MediaKind;
  videoUrl: string | null;
  isPlaying: boolean;
  isScratching: boolean;
  currentTime: number;
  duration: number;
  baseBpm: number;
  tempo: number; // -0.25 to +0.25 (playbackRate = 1 + tempo)
  cuePoint: number;
  volume: number; // 0 to 1
  eq: DeckEq;
  headphoneCue: boolean;
  hotCues: (number | null)[];
  peaks: number[];
  isLoaded: boolean;
}

export type AudioFxKey =
  | 'echo'
  | 'reverb'
  | 'flanger'
  | 'filter'
  | 'delay'
  | 'bitcrush'
  | 'gate'
  | 'phaser'
  | 'chorus'
  | 'hpf'
  | 'brake';

export interface AudioFxState {
  echo: boolean;
  reverb: boolean;
  flanger: boolean;
  filter: boolean;
  delay: boolean;
  bitcrush: boolean;
  gate: boolean;
  phaser: boolean;
  chorus: boolean;
  hpf: boolean;
  brake: boolean;
  wetMix: number; // 0 to 1
  filterFreq: number; // 0 to 1 normalized
}

export type ScratchFxType = 'baby' | 'chirp' | 'crab' | 'spin';
export type AppSkin = 'hardware' | 'djay';

export type VideoFxMode = 'fade' | 'zoom' | 'mirror' | 'blur';

export interface VideoFxState {
  fade: boolean; // crossfade vs hard switch
  zoom: boolean; // audio-reactive zoom pulse
  mirror: boolean; // horizontal mirror
  blur: boolean; // dreamy blur
  focusDeck: 'auto' | 'A' | 'B';
}

export type BuiltinSamplerId = 'applause' | 'horn' | 'siren' | 'boom';
export type JingleId = 'jingle1' | 'jingle2' | 'jingle3' | 'jingle4';
export type SamplerPadId = BuiltinSamplerId | JingleId;
export type ScratchFeel = 'tight' | 'balanced' | 'loose';

export interface CustomSample {
  id: JingleId;
  label: string;
  duration?: number;
  size?: number;
  loaded?: boolean;
  url?: string;
}

export interface DjSettings {
  masterVolume: number;
  jingleVolume: number;
  headphonesEnabled: boolean;
  autoSyncOnLoad: boolean;
  crossfaderCurve: 'smooth' | 'sharp';
  waveformStyle: 'mirror' | 'bars';
  scratchSensitivity: number;
  scratchFeel: ScratchFeel;
  audioLatencyMode: 'interactive' | 'balanced';
  liteMode: boolean;
  djLogoName: string;
  skin: AppSkin;
}
