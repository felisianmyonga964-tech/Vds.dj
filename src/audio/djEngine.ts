import { AudioFxState, BuiltinSamplerId, DeckEq, DeckId, JingleId, MediaTrack, SamplerPadId, ScratchFeel, ScratchFxType } from '../types/dj';
import {
  BuiltinPreset,
  createReverbImpulse,
  detectBpmFromBuffer,
  extractWaveformPeaks,
  synthesizeDemoTrack,
  synthesizeSamplerBuffer,
} from './synthGenerator';

interface DeckAudioGraph {
  id: DeckId;
  inputGain: GainNode;
  lowEq: BiquadFilterNode;
  midEq: BiquadFilterNode;
  highEq: BiquadFilterNode;
  volumeGain: GainNode;
  xfadeGain: GainNode;
  analyser: AnalyserNode;
  timeData: Uint8Array<ArrayBuffer>;
  freqData: Uint8Array<ArrayBuffer>;

  // Buffer-backed audio (built-in or decoded MP3/WAV)
  buffer: AudioBuffer | null;
  reverseBuffer: AudioBuffer | null;
  bufferSource: AudioBufferSourceNode | null;
  loopBuffer: boolean;
  isBufferMode: boolean;

  // Video element backing (MP4/WebM local video)
  videoEl: HTMLVideoElement | null;
  videoNode: MediaElementAudioSourceNode | null;
  videoUrl: string | null;

  // Timing & scratch state
  isPlaying: boolean;
  isScratching: boolean;
  wasPlayingBeforeScratch: boolean;
  scratchPos: number;
  lastGrainAtCtx: number;
  playbackRate: number;
  baseRate: number;
  offsetSec: number; // position at last start/pause
  startedAtCtxTime: number; // ctx.currentTime at last start
  duration: number;
  bpm: number;
  cuePoint: number;
  volume: number;
  eq: DeckEq;
}

export interface MetersSnapshot {
  deckA: number;
  deckB: number;
  masterL: number;
  masterR: number;
  bassEnergy: number;
  timeA: number;
  timeB: number;
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private decks: Record<DeckId, DeckAudioGraph> | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;
  private masterSplitter: ChannelSplitterNode | null = null;
  private masterDataL: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private masterDataR: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordStartTime = 0;

  // FX Bus
  private fxInput: GainNode | null = null;
  private fxFilter: BiquadFilterNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private slapDelay: DelayNode | null = null;
  private slapFeedback: GainNode | null = null;
  private slapWet: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private flangerDelay: DelayNode | null = null;
  private flangerFeedback: GainNode | null = null;
  private flangerWet: GainNode | null = null;
  private flangerLfo: OscillatorNode | null = null;
  private flangerDepth: GainNode | null = null;
  private fxHpf: BiquadFilterNode | null = null;
  private gateGain: GainNode | null = null;
  private gateLfo: OscillatorNode | null = null;
  private gateDepth: GainNode | null = null;
  private crushShaper: WaveShaperNode | null = null;
  private crushWet: GainNode | null = null;
  private phaserA1: BiquadFilterNode | null = null;
  private phaserA2: BiquadFilterNode | null = null;
  private phaserWet: GainNode | null = null;
  private phaserLfo: OscillatorNode | null = null;
  private phaserDepth: GainNode | null = null;
  private chorusDelay: DelayNode | null = null;
  private chorusWet: GainNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusDepth: GainNode | null = null;

  // Sampler & Phone Jingles
  private samplerGain: GainNode | null = null;
  private jingleVolume = 0.92;
  private builtinSamples: Partial<Record<BuiltinSamplerId, AudioBuffer>> = {};
  private customSamples: Partial<Record<JingleId, AudioBuffer>> = {};
  private activeJingleNodes: Partial<Record<JingleId, AudioBufferSourceNode>> = {};
  private scratchFeel: ScratchFeel = 'balanced';
  private lastVideoSeekAt: Partial<Record<DeckId, number>> = {};
  private scratchMacroTimers: number[] = [];

  // Crossfader & curve
  private crossfader = 0; // -1 (A) to +1 (B)
  private crossfaderCurve: 'smooth' | 'sharp' = 'smooth';
  private masterVolume = 0.88;
  private fxState: AudioFxState = {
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
    wetMix: 0.45,
    filterFreq: 0.35,
  };

  private attachedVideoEls: Partial<Record<DeckId, HTMLVideoElement>> = {};
  private scratchRestoreTimer: Partial<Record<DeckId, number>> = {};
  private latencyHint: AudioContextLatencyCategory = 'interactive';

  public setLatencyHint(mode: 'interactive' | 'balanced') {
    this.latencyHint = mode;
  }

  public ensureContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: this.latencyHint });
    this.ctx = ctx;

    // Master bus + safety limiter
    const masterGain = ctx.createGain();
    masterGain.gain.value = this.masterVolume;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 256;
    analyserR.fftSize = 256;
    analyserL.smoothingTimeConstant = 0.65;
    analyserR.smoothingTimeConstant = 0.65;

    const recordDest = ctx.createMediaStreamDestination();

    // FX chain sits before masterGain
    const fxInput = ctx.createGain();
    const fxFilter = ctx.createBiquadFilter();
    fxFilter.type = 'lowpass';
    fxFilter.frequency.value = 22000;
    fxFilter.Q.value = 3.2;

    // Echo (longer rhythmic delay)
    const echoDelay = ctx.createDelay(1.5);
    echoDelay.delayTime.value = 0.375;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.48;
    const echoWet = ctx.createGain();
    echoWet.gain.value = 0;
    fxFilter.connect(echoDelay);
    echoDelay.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoDelay.connect(echoWet);
    echoWet.connect(masterGain);

    // Delay (short punchy slapback / dub delay)
    const slapDelay = ctx.createDelay(1.0);
    slapDelay.delayTime.value = 0.185;
    const slapFeedback = ctx.createGain();
    slapFeedback.gain.value = 0.38;
    const slapWet = ctx.createGain();
    slapWet.gain.value = 0;
    fxFilter.connect(slapDelay);
    slapDelay.connect(slapFeedback);
    slapFeedback.connect(slapDelay);
    slapDelay.connect(slapWet);
    slapWet.connect(masterGain);

    // Reverb
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = createReverbImpulse(ctx, 2.2, 2.4);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0;
    fxFilter.connect(reverbNode);
    reverbNode.connect(reverbWet);
    reverbWet.connect(masterGain);

    // Flanger
    const flangerDelay = ctx.createDelay(0.05);
    flangerDelay.delayTime.value = 0.006;
    const flangerFeedback = ctx.createGain();
    flangerFeedback.gain.value = 0.65;
    const flangerWet = ctx.createGain();
    flangerWet.gain.value = 0;
    const flangerLfo = ctx.createOscillator();
    flangerLfo.type = 'sine';
    flangerLfo.frequency.value = 0.55;
    const flangerDepth = ctx.createGain();
    flangerDepth.gain.value = 0.004;
    flangerLfo.connect(flangerDepth);
    flangerDepth.connect(flangerDelay.delayTime);
    flangerLfo.start();
    fxFilter.connect(flangerDelay);
    flangerDelay.connect(flangerFeedback);
    flangerFeedback.connect(flangerDelay);
    flangerDelay.connect(flangerWet);
    flangerWet.connect(masterGain);

    // High-Pass Filter (club bass killer)
    const fxHpf = ctx.createBiquadFilter();
    fxHpf.type = 'highpass';
    fxHpf.frequency.value = 10;
    fxHpf.Q.value = 1.4;

    // Rhythmic Trance Gate chopper
    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;
    const gateLfo = ctx.createOscillator();
    gateLfo.type = 'square';
    gateLfo.frequency.value = 8;
    const gateDepth = ctx.createGain();
    gateDepth.gain.value = 0;
    gateLfo.connect(gateDepth);
    gateDepth.connect(gateGain.gain);
    gateLfo.start();

    // Bitcrush / Lo-Fi Quantizer WaveShaper
    const crushShaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    const steps = 6;
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      curve[i] = Math.round(x * steps) / steps;
    }
    crushShaper.curve = curve;
    const crushWet = ctx.createGain();
    crushWet.gain.value = 0;

    // Phaser (2-stage allpass sweep)
    const phaserA1 = ctx.createBiquadFilter();
    phaserA1.type = 'allpass';
    phaserA1.frequency.value = 700;
    const phaserA2 = ctx.createBiquadFilter();
    phaserA2.type = 'allpass';
    phaserA2.frequency.value = 1400;
    const phaserWet = ctx.createGain();
    phaserWet.gain.value = 0;
    const phaserLfo = ctx.createOscillator();
    phaserLfo.type = 'sine';
    phaserLfo.frequency.value = 0.8;
    const phaserDepth = ctx.createGain();
    phaserDepth.gain.value = 520;
    phaserLfo.connect(phaserDepth);
    phaserDepth.connect(phaserA1.frequency);
    phaserDepth.connect(phaserA2.frequency);
    phaserLfo.start();
    fxHpf.connect(phaserA1);
    phaserA1.connect(phaserA2);
    phaserA2.connect(phaserWet);
    phaserWet.connect(gateGain);

    // Chorus (warm modulated short delay)
    const chorusDelay = ctx.createDelay(0.05);
    chorusDelay.delayTime.value = 0.018;
    const chorusWet = ctx.createGain();
    chorusWet.gain.value = 0;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = 1.4;
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = 0.004;
    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorusDelay.delayTime);
    chorusLfo.start();
    fxHpf.connect(chorusDelay);
    chorusDelay.connect(chorusWet);
    chorusWet.connect(gateGain);

    // Bitcrush send
    fxHpf.connect(crushShaper);
    crushShaper.connect(crushWet);
    crushWet.connect(gateGain);

    // Dry path through LPF -> HPF -> Gate -> Master
    fxInput.connect(fxFilter);
    fxFilter.connect(fxHpf);
    fxHpf.connect(gateGain);
    gateGain.connect(masterGain);

    // Sampler directly into master limiter
    const samplerGain = ctx.createGain();
    samplerGain.gain.value = 0.9;
    samplerGain.connect(masterGain);

    // Connect master to output, splitter meters & recorder
    masterGain.connect(limiter);
    limiter.connect(ctx.destination);
    limiter.connect(recordDest);
    limiter.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    this.masterGain = masterGain;
    this.masterLimiter = limiter;
    this.masterSplitter = splitter;
    this.masterAnalyserL = analyserL;
    this.masterAnalyserR = analyserR;
    this.masterDataL = new Uint8Array(new ArrayBuffer(analyserL.frequencyBinCount));
    this.masterDataR = new Uint8Array(new ArrayBuffer(analyserR.frequencyBinCount));
    this.recordDest = recordDest;

    this.fxInput = fxInput;
    this.fxFilter = fxFilter;
    this.echoDelay = echoDelay;
    this.echoFeedback = echoFeedback;
    this.echoWet = echoWet;
    this.slapDelay = slapDelay;
    this.slapFeedback = slapFeedback;
    this.slapWet = slapWet;
    this.reverbNode = reverbNode;
    this.reverbWet = reverbWet;
    this.flangerDelay = flangerDelay;
    this.flangerFeedback = flangerFeedback;
    this.flangerWet = flangerWet;
    this.flangerLfo = flangerLfo;
    this.flangerDepth = flangerDepth;
    this.fxHpf = fxHpf;
    this.gateGain = gateGain;
    this.gateLfo = gateLfo;
    this.gateDepth = gateDepth;
    this.crushShaper = crushShaper;
    this.crushWet = crushWet;
    this.phaserA1 = phaserA1;
    this.phaserA2 = phaserA2;
    this.phaserWet = phaserWet;
    this.phaserLfo = phaserLfo;
    this.phaserDepth = phaserDepth;
    this.chorusDelay = chorusDelay;
    this.chorusWet = chorusWet;
    this.chorusLfo = chorusLfo;
    this.chorusDepth = chorusDepth;
    this.samplerGain = samplerGain;

    this.decks = {
      A: this.createDeckGraph(ctx, 'A', fxInput),
      B: this.createDeckGraph(ctx, 'B', fxInput),
    };

    // Re-attach video elements if registered before context creation
    (['A', 'B'] as DeckId[]).forEach((id) => {
      if (this.attachedVideoEls[id]) {
        this.attachVideoElement(id, this.attachedVideoEls[id]!);
      }
    });

    this.applyCrossfader();
    this.applyFxState();
    return ctx;
  }

  private createDeckGraph(ctx: AudioContext, id: DeckId, destination: AudioNode): DeckAudioGraph {
    const inputGain = ctx.createGain();
    inputGain.gain.value = 1;

    const lowEq = ctx.createBiquadFilter();
    lowEq.type = 'lowshelf';
    lowEq.frequency.value = 250;
    lowEq.gain.value = 0;

    const midEq = ctx.createBiquadFilter();
    midEq.type = 'peaking';
    midEq.frequency.value = 1200;
    midEq.Q.value = 1.05;
    midEq.gain.value = 0;

    const highEq = ctx.createBiquadFilter();
    highEq.type = 'highshelf';
    highEq.frequency.value = 4400;
    highEq.gain.value = 0;

    const volumeGain = ctx.createGain();
    volumeGain.gain.value = 0.85;

    const xfadeGain = ctx.createGain();
    xfadeGain.gain.value = 1;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.6;

    inputGain.connect(lowEq);
    lowEq.connect(midEq);
    midEq.connect(highEq);
    highEq.connect(volumeGain);
    volumeGain.connect(analyser);
    analyser.connect(xfadeGain);
    xfadeGain.connect(destination);

    return {
      id,
      inputGain,
      lowEq,
      midEq,
      highEq,
      volumeGain,
      xfadeGain,
      analyser,
      timeData: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      freqData: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      buffer: null,
      reverseBuffer: null,
      bufferSource: null,
      loopBuffer: true,
      isBufferMode: true,
      videoEl: null,
      videoNode: null,
      videoUrl: null,
      isPlaying: false,
      isScratching: false,
      wasPlayingBeforeScratch: false,
      scratchPos: 0,
      lastGrainAtCtx: 0,
      playbackRate: 1,
      baseRate: 1,
      offsetSec: 0,
      startedAtCtxTime: 0,
      duration: 0,
      bpm: 120,
      cuePoint: 0,
      volume: 0.85,
      eq: { high: 0, mid: 0, low: 0 },
    };
  }

  public attachVideoElement(id: DeckId, el: HTMLVideoElement | null) {
    this.attachedVideoEls[id] = el ?? undefined;
    if (!this.ctx || !this.decks || !el) return;
    const deck = this.decks[id];
    if (deck.videoEl === el && deck.videoNode) return;
    try {
      const node = this.ctx.createMediaElementSource(el);
      node.connect(deck.inputGain);
      deck.videoEl = el;
      deck.videoNode = node;
    } catch {
      // Element may already be attached
      deck.videoEl = el;
    }
  }

  public async loadTrack(id: DeckId, track: MediaTrack): Promise<{ duration: number; bpm: number; peaks: number[] }> {
    const ctx = this.ensureContext();
    const deck = this.decks![id];
    this.stopDeckPlayback(deck);

    deck.offsetSec = 0;
    deck.cuePoint = 0;
    deck.isPlaying = false;

    if (track.source === 'builtin' && track.builtinPreset) {
      const synth = synthesizeDemoTrack(ctx, track.builtinPreset as BuiltinPreset);
      deck.buffer = synth.buffer;
      deck.reverseBuffer = this.createReversedBuffer(ctx, synth.buffer);
      deck.isBufferMode = true;
      deck.loopBuffer = true;
      deck.duration = synth.buffer.duration;
      deck.bpm = synth.bpm;
      deck.videoUrl = null;
      if (deck.videoEl) {
        deck.videoEl.pause();
        deck.videoEl.removeAttribute('src');
        deck.videoEl.load();
      }
      return { duration: synth.buffer.duration, bpm: synth.bpm, peaks: synth.peaks };
    }

    if (track.kind === 'video' && track.url) {
      deck.isBufferMode = false;
      deck.buffer = null;
      deck.videoUrl = track.url;
      if (deck.videoEl) {
        deck.videoEl.src = track.url;
        deck.videoEl.loop = true;
        deck.videoEl.playbackRate = deck.baseRate;
        await new Promise<void>((resolve) => {
          const v = deck.videoEl!;
          const done = () => {
            v.removeEventListener('loadedmetadata', done);
            v.removeEventListener('error', done);
            resolve();
          };
          if (v.readyState >= 1) {
            resolve();
          } else {
            v.addEventListener('loadedmetadata', done);
            v.addEventListener('error', done);
            v.load();
          }
        });
        deck.duration = Number.isFinite(deck.videoEl.duration) && deck.videoEl.duration > 0 ? deck.videoEl.duration : track.duration || 180;
      } else {
        deck.duration = track.duration || 180;
      }
      deck.bpm = track.bpm || 120;
      return {
        duration: deck.duration,
        bpm: deck.bpm,
        peaks: track.peaks || this.createPlaceholderPeaks(280),
      };
    }

    if (track.kind === 'audio' && track.url) {
      const resp = await fetch(track.url);
      const arr = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      const peaks = extractWaveformPeaks(decoded, 280);
      const bpm = detectBpmFromBuffer(decoded);
      deck.buffer = decoded;
      deck.reverseBuffer = this.createReversedBuffer(ctx, decoded);
      deck.isBufferMode = true;
      deck.loopBuffer = false;
      deck.duration = decoded.duration;
      deck.bpm = bpm;
      deck.videoUrl = null;
      if (deck.videoEl) {
        deck.videoEl.pause();
        deck.videoEl.removeAttribute('src');
        deck.videoEl.load();
      }
      return { duration: decoded.duration, bpm, peaks };
    }

    // Fallback safe empty peaks
    return { duration: 180, bpm: 120, peaks: this.createPlaceholderPeaks(280) };
  }

  /**
   * Builds a reversed AudioBuffer for authentic backward vinyl scratching.
   * Caps at 90s for low memory on Android smartphones.
   */
  private createReversedBuffer(ctx: AudioContext, src: AudioBuffer): AudioBuffer {
    // Cap at 90 seconds so long mixes don't exhaust RAM on 4GB Android 11 phones
    const maxSamples = Math.min(src.length, Math.floor(src.sampleRate * 90));
    const rev = ctx.createBuffer(src.numberOfChannels, maxSamples, src.sampleRate);
    for (let ch = 0; ch < src.numberOfChannels; ch++) {
      const inData = src.getChannelData(ch);
      const outData = rev.getChannelData(ch);
      const last = maxSamples - 1;
      for (let i = 0; i <= last; i++) {
        outData[i] = inData[last - i];
      }
    }
    return rev;
  }

  private createPlaceholderPeaks(bars: number): number[] {
    return Array.from({ length: bars }, (_, i) => {
      const wave = 0.45 + 0.35 * Math.sin(i * 0.27) + 0.2 * Math.sin(i * 1.1);
      return Math.max(0.12, Math.min(0.98, wave));
    });
  }

  private stopDeckPlayback(deck: DeckAudioGraph) {
    if (deck.bufferSource) {
      try {
        deck.bufferSource.onended = null;
        deck.bufferSource.stop();
        deck.bufferSource.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
      deck.bufferSource = null;
    }
    if (deck.videoEl && !deck.isBufferMode) {
      deck.videoEl.pause();
    }
  }

  public getCurrentTime(id: DeckId): number {
    if (!this.ctx || !this.decks) return 0;
    const deck = this.decks[id];
    if (deck.isScratching) return deck.scratchPos;
    if (!deck.isBufferMode && deck.videoEl) {
      return deck.videoEl.currentTime || 0;
    }
    if (!deck.isPlaying) return deck.offsetSec;
    const elapsed = (this.ctx.currentTime - deck.startedAtCtxTime) * deck.playbackRate;
    const t = deck.offsetSec + elapsed;
    if (deck.duration <= 0) return 0;
    return deck.loopBuffer ? ((t % deck.duration) + deck.duration) % deck.duration : Math.min(deck.duration, Math.max(0, t));
  }

  public play(id: DeckId) {
    const ctx = this.ensureContext();
    const deck = this.decks![id];
    if (deck.isPlaying) return;

    if (deck.isBufferMode) {
      if (!deck.buffer) return;
      this.stopDeckPlayback(deck);
      const src = ctx.createBufferSource();
      src.buffer = deck.buffer;
      src.loop = deck.loopBuffer;
      src.playbackRate.value = Math.max(0.1, Math.min(3, deck.baseRate));
      src.connect(deck.inputGain);
      const startOffset = Math.max(0, Math.min(deck.duration - 0.01, deck.offsetSec));
      src.start(0, startOffset);
      src.onended = () => {
        if (!deck.loopBuffer && deck.bufferSource === src && deck.isPlaying) {
          deck.isPlaying = false;
          deck.offsetSec = 0;
        }
      };
      deck.bufferSource = src;
      deck.startedAtCtxTime = ctx.currentTime;
      deck.playbackRate = deck.baseRate;
      deck.isPlaying = true;
    } else if (deck.videoEl) {
      deck.videoEl.playbackRate = Math.max(0.25, Math.min(2.5, deck.baseRate));
      void deck.videoEl.play().catch(() => {});
      deck.isPlaying = true;
    }
  }

  public pause(id: DeckId) {
    if (!this.ctx || !this.decks) return;
    const deck = this.decks[id];
    if (!deck.isPlaying) return;
    deck.offsetSec = this.getCurrentTime(id);
    this.stopDeckPlayback(deck);
    deck.isPlaying = false;
  }

  public togglePlayPause(id: DeckId): boolean {
    this.ensureContext();
    const deck = this.decks![id];
    if (deck.isPlaying) {
      this.pause(id);
      return false;
    }
    this.play(id);
    return true;
  }

  public seek(id: DeckId, seconds: number) {
    if (!this.decks) return;
    const deck = this.decks[id];
    const clamped = Math.max(0, Math.min(Math.max(0.01, deck.duration - 0.05), seconds));
    deck.offsetSec = clamped;
    if (!deck.isBufferMode && deck.videoEl) {
      deck.videoEl.currentTime = clamped;
      return;
    }
    if (deck.isPlaying && this.ctx) {
      this.stopDeckPlayback(deck);
      deck.isPlaying = false;
      this.play(id);
    }
  }

  public triggerCue(id: DeckId) {
    const deck = this.decks?.[id];
    if (!deck) return;
    if (deck.isPlaying) {
      this.pause(id);
      this.seek(id, deck.cuePoint);
    } else {
      deck.cuePoint = this.getCurrentTime(id);
    }
  }

  public jumpToCue(id: DeckId) {
    const deck = this.decks?.[id];
    if (!deck) return;
    this.seek(id, deck.cuePoint);
  }

  public setScratchFeel(feel: ScratchFeel) {
    this.scratchFeel = feel;
  }

  /**
   * Outer jog-rim pitch bend / beat nudge (smooth speed nudge without stopping track)
   */
  public pitchBend(id: DeckId, amount: number) {
    if (!this.ctx || !this.decks) return;
    const deck = this.decks[id];
    if (!deck.isPlaying || deck.isScratching) return;
    const targetRate = Math.max(0.55, Math.min(1.65, deck.baseRate + amount));
    deck.offsetSec = this.getCurrentTime(id);
    deck.startedAtCtxTime = this.ctx.currentTime;
    deck.playbackRate = targetRate;
    if (deck.bufferSource) {
      deck.bufferSource.playbackRate.setTargetAtTime(targetRate, this.ctx.currentTime, 0.02);
    }
    if (deck.videoEl && !deck.isBufferMode) {
      deck.videoEl.playbackRate = targetRate;
    }
  }

  /**
   * Called the instant the DJ touches the vinyl platter (locks needle position)
   */
  public scratchStart(id: DeckId) {
    const ctx = this.ensureContext();
    const deck = this.decks![id];
    if (this.scratchRestoreTimer[id]) {
      window.clearTimeout(this.scratchRestoreTimer[id]);
    }
    const anchor = this.getCurrentTime(id);
    deck.wasPlayingBeforeScratch = deck.isPlaying;
    deck.scratchPos = anchor;
    deck.offsetSec = anchor;
    deck.isScratching = true;
    deck.lastGrainAtCtx = 0;

    if (deck.isBufferMode && deck.bufferSource) {
      try {
        deck.bufferSource.playbackRate.setTargetAtTime(0.05, ctx.currentTime, 0.006);
        deck.bufferSource.onended = null;
        deck.bufferSource.stop(ctx.currentTime + 0.018);
      } catch {
        // Already stopped
      }
      deck.bufferSource = null;
    } else if (deck.videoEl && !deck.isBufferMode) {
      deck.videoEl.pause();
    }
  }

  /**
   * Bidirectional forward & backward vinyl scratch audio synthesis.
   * Uses the cached reverseBuffer when dragging counter-clockwise for authentic reverse chirps.
   */
  public scratchMove(id: DeckId, deltaSeconds: number, velocityRatio: number) {
    if (!this.ctx || !this.decks) return;
    const ctx = this.ctx;
    const deck = this.decks[id];
    if (!deck.isScratching) {
      this.scratchStart(id);
    }

    const prevPos = deck.scratchPos;
    const dur = Math.max(0.1, deck.duration);
    const rawNext = prevPos + deltaSeconds;
    const nextPos = deck.loopBuffer
      ? ((rawNext % dur) + dur) % dur
      : Math.max(0, Math.min(dur - 0.05, rawNext));

    deck.scratchPos = nextPos;
    deck.offsetSec = nextPos;

    if (!deck.isBufferMode && deck.videoEl) {
      const nowMs = performance.now();
      const prevMs = this.lastVideoSeekAt[id] || 0;
      // Gentle throttle keeps video frame scrubbing silky on Android 11 / 4GB RAM
      if (nowMs - prevMs >= 26) {
        this.lastVideoSeekAt[id] = nowMs;
        deck.videoEl.currentTime = nextPos;
      }
      if (this.scratchRestoreTimer[id]) {
        window.clearTimeout(this.scratchRestoreTimer[id]);
      }
      this.scratchRestoreTimer[id] = window.setTimeout(() => this.scratchEnd(id), 180);
      return;
    }

    if (!deck.buffer) return;

    const absSpeed = Math.abs(velocityRatio);
    // Ignore microscopic jitter while finger rests completely still on vinyl
    if (absSpeed < 0.04 && Math.abs(deltaSeconds) < 0.002) return;

    // Rate-limit overlapping micro-grains for silky clean texture (every ~18–26ms)
    const minInterval = this.scratchFeel === 'tight' ? 0.016 : this.scratchFeel === 'loose' ? 0.026 : 0.02;
    const now = ctx.currentTime;
    if (now - deck.lastGrainAtCtx < minInterval) return;
    deck.lastGrainAtCtx = now;

    const isReverse = deltaSeconds < 0;
    const useRev = Boolean(isReverse && deck.reverseBuffer && nextPos < deck.reverseBuffer.duration - 0.08);
    const targetBuffer = useRev ? deck.reverseBuffer! : deck.buffer;
    const startOffset = useRev
      ? Math.max(0, Math.min(targetBuffer.duration - 0.08, targetBuffer.duration - nextPos))
      : Math.max(0, Math.min(targetBuffer.duration - 0.08, prevPos));

    // Musical pitch scaling mapped smoothly from finger velocity
    const rate = Math.max(0.28, Math.min(2.9, absSpeed));
    const grainLen = this.scratchFeel === 'tight' ? 0.052 : this.scratchFeel === 'loose' ? 0.088 : 0.068;

    const src = ctx.createBufferSource();
    src.buffer = targetBuffer;
    src.playbackRate.value = rate;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.92, now + 0.007);
    env.gain.setValueAtTime(0.88, now + grainLen * 0.58);
    env.gain.exponentialRampToValueAtTime(0.001, now + grainLen);

    src.connect(env);
    env.connect(deck.inputGain);
    src.start(now, startOffset, Math.min(targetBuffer.duration - startOffset, grainLen * rate + 0.02));

    if (this.scratchRestoreTimer[id]) {
      window.clearTimeout(this.scratchRestoreTimer[id]);
    }
    this.scratchRestoreTimer[id] = window.setTimeout(() => this.scratchEnd(id), 160);
  }

  /**
   * Release vinyl platter with natural turntable motor spin-up inertia
   */
  public scratchEnd(id: DeckId) {
    if (!this.ctx || !this.decks) return;
    if (this.scratchRestoreTimer[id]) {
      window.clearTimeout(this.scratchRestoreTimer[id]);
      this.scratchRestoreTimer[id] = undefined;
    }
    const deck = this.decks[id];
    if (!deck.isScratching) return;

    const releasePos = deck.scratchPos;
    const resume = deck.wasPlayingBeforeScratch;
    deck.isScratching = false;
    deck.offsetSec = releasePos;

    if (!resume) {
      deck.isPlaying = false;
      return;
    }

    if (deck.isBufferMode && deck.buffer) {
      this.stopDeckPlayback(deck);
      const src = this.ctx.createBufferSource();
      src.buffer = deck.buffer;
      src.loop = deck.loopBuffer;
      const startRate = this.scratchFeel === 'tight' ? deck.baseRate * 0.92 : this.scratchFeel === 'loose' ? Math.max(0.25, deck.baseRate * 0.58) : deck.baseRate * 0.78;
      const rampSec = this.scratchFeel === 'tight' ? 0.028 : this.scratchFeel === 'loose' ? 0.095 : 0.052;
      src.playbackRate.setValueAtTime(startRate, this.ctx.currentTime);
      src.playbackRate.exponentialRampToValueAtTime(deck.baseRate, this.ctx.currentTime + rampSec);
      src.connect(deck.inputGain);
      src.start(0, Math.max(0, Math.min(deck.duration - 0.02, releasePos)));
      src.onended = () => {
        if (!deck.loopBuffer && deck.bufferSource === src && deck.isPlaying) {
          deck.isPlaying = false;
          deck.offsetSec = 0;
        }
      };
      deck.bufferSource = src;
      deck.startedAtCtxTime = this.ctx.currentTime;
      deck.playbackRate = deck.baseRate;
      deck.isPlaying = true;
    } else if (deck.videoEl) {
      deck.videoEl.currentTime = releasePos;
      deck.videoEl.playbackRate = deck.baseRate;
      void deck.videoEl.play().catch(() => {});
      deck.isPlaying = true;
    }
  }

  /**
   * Perform authentic DJ scratch routines (Baby / Chirp / Crab / Backspin)
   * synchronized on both audio buffers AND video elements.
   */
  public triggerScratchFx(id: DeckId, fx: ScratchFxType) {
    this.ensureContext();
    const deck = this.decks?.[id];
    if (!deck) return;

    this.scratchMacroTimers.forEach((t) => window.clearTimeout(t));
    this.scratchMacroTimers = [];

    this.scratchStart(id);

    const patterns: Record<ScratchFxType, Array<{ dt: number; dSec: number; vel: number }>> = {
      baby: [
        { dt: 0, dSec: 0.14, vel: 1.8 },
        { dt: 80, dSec: -0.14, vel: -1.8 },
        { dt: 160, dSec: 0.14, vel: 1.9 },
        { dt: 240, dSec: -0.14, vel: -1.9 },
      ],
      chirp: [
        { dt: 0, dSec: 0.11, vel: 2.3 },
        { dt: 55, dSec: -0.11, vel: -2.4 },
        { dt: 130, dSec: 0.12, vel: 2.4 },
        { dt: 185, dSec: -0.12, vel: -2.2 },
      ],
      crab: [
        { dt: 0, dSec: 0.08, vel: 2.6 },
        { dt: 40, dSec: -0.06, vel: -2.2 },
        { dt: 80, dSec: 0.08, vel: 2.6 },
        { dt: 120, dSec: -0.06, vel: -2.3 },
        { dt: 160, dSec: 0.10, vel: 2.5 },
        { dt: 210, dSec: -0.10, vel: -2.5 },
      ],
      spin: [
        { dt: 0, dSec: -0.18, vel: -2.6 },
        { dt: 45, dSec: -0.26, vel: -2.8 },
        { dt: 95, dSec: -0.32, vel: -2.4 },
        { dt: 155, dSec: -0.36, vel: -1.9 },
        { dt: 225, dSec: -0.30, vel: -1.3 },
        { dt: 300, dSec: -0.20, vel: -0.8 },
      ],
    };

    const steps = patterns[fx];
    steps.forEach((step) => {
      const tid = window.setTimeout(() => {
        this.scratchMove(id, step.dSec, step.vel);
      }, step.dt);
      this.scratchMacroTimers.push(tid);
    });

    const endMs = fx === 'spin' ? 380 : 320;
    const endTid = window.setTimeout(() => this.scratchEnd(id), endMs);
    this.scratchMacroTimers.push(endTid);
  }

  public setTempo(id: DeckId, tempo: number) {
    const rate = Math.max(0.75, Math.min(1.25, 1 + tempo));
    if (!this.decks || !this.ctx) return;
    const deck = this.decks[id];
    if (deck.isPlaying) {
      deck.offsetSec = this.getCurrentTime(id);
      deck.startedAtCtxTime = this.ctx.currentTime;
    }
    deck.baseRate = rate;
    deck.playbackRate = rate;
    if (deck.bufferSource && !deck.isScratching) {
      deck.bufferSource.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.02);
    }
    if (deck.videoEl && !deck.isBufferMode) {
      deck.videoEl.playbackRate = rate;
    }
  }

  public setDeckVolume(id: DeckId, volume: number) {
    if (!this.decks || !this.ctx) return;
    const deck = this.decks[id];
    deck.volume = Math.max(0, Math.min(1, volume));
    deck.volumeGain.gain.setTargetAtTime(deck.volume, this.ctx.currentTime, 0.015);
  }

  public setEq(id: DeckId, eq: DeckEq) {
    if (!this.decks || !this.ctx) return;
    const deck = this.decks[id];
    deck.eq = eq;
    // Map -1..1 -> -18dB..+10dB (dramatic hardware kill style)
    const mapDb = (v: number) => (v < 0 ? v * 20 : v * 10);
    deck.lowEq.gain.setTargetAtTime(mapDb(eq.low), this.ctx.currentTime, 0.02);
    deck.midEq.gain.setTargetAtTime(mapDb(eq.mid), this.ctx.currentTime, 0.02);
    deck.highEq.gain.setTargetAtTime(mapDb(eq.high), this.ctx.currentTime, 0.02);
  }

  public setCrossfader(pos: number, curve?: 'smooth' | 'sharp') {
    this.crossfader = Math.max(-1, Math.min(1, pos));
    if (curve) this.crossfaderCurve = curve;
    this.applyCrossfader();
  }

  private applyCrossfader() {
    if (!this.decks || !this.ctx) return;
    const norm = (this.crossfader + 1) / 2; // 0 = A, 1 = B
    let gainA: number;
    let gainB: number;
    if (this.crossfaderCurve === 'sharp') {
      gainA = norm < 0.85 ? 1 : (1 - norm) / 0.15;
      gainB = norm > 0.15 ? 1 : norm / 0.15;
    } else {
      // Equal-power cosine curve
      gainA = Math.cos(norm * Math.PI * 0.5);
      gainB = Math.sin(norm * Math.PI * 0.5);
    }
    this.decks.A.xfadeGain.gain.setTargetAtTime(gainA, this.ctx.currentTime, 0.015);
    this.decks.B.xfadeGain.gain.setTargetAtTime(gainB, this.ctx.currentTime, 0.015);
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setFxState(next: AudioFxState) {
    this.fxState = next;
    this.applyFxState();
  }

  private applyFxState() {
    if (!this.ctx || !this.fxFilter) return;
    const now = this.ctx.currentTime;
    const wet = Math.max(0.15, Math.min(0.85, this.fxState.wetMix));

    // Echo
    this.echoWet?.gain.setTargetAtTime(this.fxState.echo ? wet : 0, now, 0.03);
    // Delay
    this.slapWet?.gain.setTargetAtTime(this.fxState.delay ? wet * 0.85 : 0, now, 0.03);
    // Reverb
    this.reverbWet?.gain.setTargetAtTime(this.fxState.reverb ? wet * 0.9 : 0, now, 0.05);
    // Flanger
    this.flangerWet?.gain.setTargetAtTime(this.fxState.flanger ? wet * 0.75 : 0, now, 0.03);
    // Resonant lowpass filter sweep
    const targetFreq = this.fxState.filter ? 320 + Math.pow(this.fxState.filterFreq, 2) * 3200 : 22000;
    this.fxFilter.frequency.setTargetAtTime(targetFreq, now, 0.04);
    this.fxFilter.Q.setTargetAtTime(this.fxState.filter ? 5.2 : 0.7, now, 0.04);
    // High-pass club bass killer
    this.fxHpf?.frequency.setTargetAtTime(this.fxState.hpf ? 320 + this.fxState.filterFreq * 1100 : 10, now, 0.04);
    // Bitcrush / Lo-Fi
    this.crushWet?.gain.setTargetAtTime(this.fxState.bitcrush ? wet * 0.72 : 0, now, 0.03);
    // Trance Gate chopper
    this.gateDepth?.gain.setTargetAtTime(this.fxState.gate ? 0.5 : 0, now, 0.02);
    // Phaser
    this.phaserWet?.gain.setTargetAtTime(this.fxState.phaser ? wet * 0.85 : 0, now, 0.03);
    // Chorus
    this.chorusWet?.gain.setTargetAtTime(this.fxState.chorus ? wet * 0.72 : 0, now, 0.03);
    // Vinyl Brake power-down speed effect
    if (this.decks) {
      (['A', 'B'] as DeckId[]).forEach((id) => {
        const deck = this.decks![id];
        const targetRate = this.fxState.brake ? 0.18 : deck.baseRate;
        if (deck.bufferSource && deck.isPlaying && !deck.isScratching) {
          deck.bufferSource.playbackRate.setTargetAtTime(targetRate, now, this.fxState.brake ? 0.25 : 0.08);
        }
        if (deck.videoEl && !deck.isBufferMode && deck.isPlaying && !deck.isScratching) {
          deck.videoEl.playbackRate = Math.max(0.25, targetRate);
        }
      });
    }
  }

  public setJingleVolume(vol: number) {
    this.jingleVolume = Math.max(0, Math.min(1.2, vol));
    if (this.samplerGain && this.ctx) {
      this.samplerGain.gain.setTargetAtTime(this.jingleVolume, this.ctx.currentTime, 0.02);
    }
  }

  public triggerSampler(padId: SamplerPadId) {
    const ctx = this.ensureContext();
    const isJingle = padId.startsWith('jingle');
    if (isJingle) {
      const jid = padId as JingleId;
      // Stop previous playback of the same jingle for crisp DJ re-triggering
      const prev = this.activeJingleNodes[jid];
      if (prev) {
        try {
          prev.stop();
          prev.disconnect();
        } catch {
          // Ignore
        }
        delete this.activeJingleNodes[jid];
      }
      const buf = this.customSamples[jid];
      if (!buf || !this.samplerGain) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.samplerGain);
      src.onended = () => {
        if (this.activeJingleNodes[jid] === src) delete this.activeJingleNodes[jid];
      };
      this.activeJingleNodes[jid] = src;
      src.start(0);
      return;
    }

    const bid = padId as BuiltinSamplerId;
    if (!this.builtinSamples[bid]) {
      this.builtinSamples[bid] = synthesizeSamplerBuffer(ctx, bid);
    }
    const buf = this.builtinSamples[bid];
    if (!buf || !this.samplerGain) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.samplerGain);
    src.start(0);
  }

  public stopJingle(id: JingleId) {
    const prev = this.activeJingleNodes[id];
    if (prev) {
      try {
        prev.stop();
        prev.disconnect();
      } catch {
        // Ignore
      }
      delete this.activeJingleNodes[id];
    }
  }

  public async loadCustomSample(id: JingleId, file: File): Promise<{ duration: number; rawBuffer: ArrayBuffer }> {
    const ctx = this.ensureContext();
    const arr = await file.arrayBuffer();
    const copyForDb = arr.slice(0);
    const buf = await ctx.decodeAudioData(arr);
    this.customSamples[id] = buf;
    return { duration: buf.duration, rawBuffer: copyForDb };
  }

  public async restoreCustomSample(id: JingleId, rawBuffer: ArrayBuffer): Promise<number> {
    const ctx = this.ensureContext();
    const buf = await ctx.decodeAudioData(rawBuffer.slice(0));
    this.customSamples[id] = buf;
    return buf.duration;
  }

  public removeCustomSample(id: JingleId) {
    this.stopJingle(id);
    delete this.customSamples[id];
  }

  public startRecording(): boolean {
    const ctx = this.ensureContext();
    if (!this.recordDest || this.mediaRecorder?.state === 'recording') return false;
    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(this.recordDest.stream, { mimeType })
        : new MediaRecorder(this.recordDest.stream);
      this.recordedChunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
      };
      recorder.start(250);
      this.mediaRecorder = recorder;
      this.recordStartTime = ctx.currentTime;
      return true;
    } catch {
      return false;
    }
  }

  public async stopRecording(): Promise<{ blob: Blob; duration: number; mimeType: string } | null> {
    if (!this.mediaRecorder || !this.ctx) return null;
    const recorder = this.mediaRecorder;
    const duration = Math.max(0.5, this.ctx.currentTime - this.recordStartTime);
    const mimeType = recorder.mimeType || 'audio/webm';
    return new Promise((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve({ blob, duration, mimeType });
      };
      recorder.stop();
    });
  }

  public getMetersSnapshot(): MetersSnapshot {
    if (!this.decks || !this.masterAnalyserL || !this.masterAnalyserR) {
      return { deckA: 0, deckB: 0, masterL: 0, masterR: 0, bassEnergy: 0, timeA: 0, timeB: 0 };
    }

    const rms = (arr: Uint8Array<ArrayBuffer>) => {
      let sum = 0;
      for (let i = 0; i < arr.length; i++) {
        const n = (arr[i] - 128) / 128;
        sum += n * n;
      }
      return Math.min(1, Math.sqrt(sum / arr.length) * 2.75);
    };

    this.decks.A.analyser.getByteTimeDomainData(this.decks.A.timeData);
    this.decks.B.analyser.getByteTimeDomainData(this.decks.B.timeData);
    this.masterAnalyserL.getByteTimeDomainData(this.masterDataL);
    this.masterAnalyserR.getByteTimeDomainData(this.masterDataR);
    this.masterAnalyserL.getByteFrequencyData(this.decks.A.freqData);

    let bassSum = 0;
    for (let i = 0; i < 8; i++) bassSum += this.decks.A.freqData[i];
    const bassEnergy = Math.min(1, bassSum / (8 * 255));

    return {
      deckA: rms(this.decks.A.timeData),
      deckB: rms(this.decks.B.timeData),
      masterL: rms(this.masterDataL),
      masterR: rms(this.masterDataR),
      bassEnergy,
      timeA: this.getCurrentTime('A'),
      timeB: this.getCurrentTime('B'),
    };
  }

  public getSpectrumData(targetBins = 40): number[] {
    if (!this.decks || !this.masterAnalyserL) {
      return new Array(targetBins).fill(0);
    }
    const freq = this.decks.A.freqData;
    this.masterAnalyserL.getByteFrequencyData(freq);
    const out: number[] = new Array(targetBins).fill(0);
    const maxIdx = Math.min(freq.length, 96);
    for (let i = 0; i < targetBins; i++) {
      // Logarithmic-ish mapping so bass, mids & highs all dance vibrantly
      const start = Math.floor(Math.pow(i / targetBins, 1.35) * maxIdx);
      const end = Math.max(start + 1, Math.floor(Math.pow((i + 1) / targetBins, 1.35) * maxIdx));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end && j < freq.length; j++) {
        sum += freq[j];
        count++;
      }
      out[i] = count > 0 ? Math.min(1, sum / (count * 240)) : 0;
    }
    return out;
  }
}

export const djEngine = new DjAudioEngine();
