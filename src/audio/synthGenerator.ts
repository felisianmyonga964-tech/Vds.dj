import { SamplerPadId } from '../types/dj';

export type BuiltinPreset = 'amapiano_vibe' | 'siyajabula' | 'afro_tech' | 'sunset_log';

/**
 * Generates an array of normalized waveform peak magnitudes from an AudioBuffer
 */
export function extractWaveformPeaks(buffer: AudioBuffer, bars = 280): number[] {
  const raw = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(raw.length / bars));
  const peaks: number[] = [];
  let maxVal = 0.001;

  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    let sum = 0;
    let peak = 0;
    for (let j = 0; j < blockSize && start + j < raw.length; j += Math.max(1, Math.floor(blockSize / 64))) {
      const v = Math.abs(raw[start + j]);
      sum += v;
      if (v > peak) peak = v;
    }
    const mixed = peak * 0.72 + (sum / Math.min(64, blockSize)) * 0.28;
    peaks.push(mixed);
    if (mixed > maxVal) maxVal = mixed;
  }

  return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxVal)));
}

/**
 * Real lightweight onset-based BPM estimator for imported audio files
 */
export function detectBpmFromBuffer(buffer: AudioBuffer): number {
  try {
    const sampleRate = buffer.sampleRate;
    const data = buffer.getChannelData(0);
    // Analyze up to 35 seconds starting at 10% into the track
    const startSample = Math.min(data.length - 1, Math.floor(data.length * 0.1));
    const maxSamples = Math.min(data.length - startSample, sampleRate * 35);
    const frameSize = Math.floor(sampleRate * 0.02); // 20ms frames
    const energies: number[] = [];

    for (let i = startSample; i < startSample + maxSamples - frameSize; i += frameSize) {
      let e = 0;
      for (let j = 0; j < frameSize; j += 4) {
        const s = data[i + j];
        e += s * s;
      }
      energies.push(e);
    }

    if (energies.length < 100) return 120;

    // Onset detection via positive energy flux
    const flux: number[] = [];
    let mean = 0;
    for (let i = 1; i < energies.length; i++) {
      const diff = Math.max(0, energies[i] - energies[i - 1]);
      flux.push(diff);
      mean += diff;
    }
    mean /= flux.length;

    const threshold = mean * 2.1;
    const peaks: number[] = [];
    const minPeakGap = Math.floor(0.28 / 0.02); // ~214 BPM max

    for (let i = 1; i < flux.length - 1; i++) {
      if (flux[i] > threshold && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) {
        if (peaks.length === 0 || i - peaks[peaks.length - 1] >= minPeakGap) {
          peaks.push(i);
        }
      }
    }

    if (peaks.length < 4) return 122;

    const intervals: Record<number, number> = {};
    for (let i = 1; i < peaks.length; i++) {
      // Compare against last 4 peaks so syncopated hats/log-drums don't fool BPM detection
      for (let back = 1; back <= 4 && i - back >= 0; back++) {
        const sec = (peaks[i] - peaks[i - back]) * 0.02;
        if (sec < 0.25 || sec > 2.2) continue;
        let bpm = 60 / sec;
        while (bpm < 80) bpm *= 2;
        while (bpm > 165) bpm /= 2;
        const bucket = Math.round(bpm);
        const weight = back === 1 ? 1.0 : back === 2 ? 0.75 : 0.45;
        intervals[bucket] = (intervals[bucket] || 0) + weight;
      }
    }

    let bestBpm = 122;
    let bestScore = 0;
    for (const key of Object.keys(intervals)) {
      const bpm = Number(key);
      // Smooth adjacent ±1 BPM buckets for tighter tempo lock
      const score =
        (intervals[bpm] || 0) +
        (intervals[bpm - 1] || 0) * 0.45 +
        (intervals[bpm + 1] || 0) * 0.45;
      if (score > bestScore) {
        bestScore = score;
        bestBpm = bpm;
      }
    }
    return bestBpm;
  } catch {
    return 120;
  }
}

/**
 * Generates rich musical club loops offline using Web Audio DSP
 * (kick, log drum bass, shaker percussion, chords, and leads)
 */
export function synthesizeDemoTrack(ctx: AudioContext, preset: BuiltinPreset): { buffer: AudioBuffer; bpm: number; peaks: number[] } {
  const configs: Record<
    BuiltinPreset,
    { bpm: number; bars: number; rootHz: number; chordOffsets: number[]; swing: number; logDrum: boolean; kickGain: number }
  > = {
    amapiano_vibe: {
      bpm: 114,
      bars: 8,
      rootHz: 65.41, // C2
      chordOffsets: [0, 3, 7, 10],
      swing: 0.025,
      logDrum: true,
      kickGain: 0.85,
    },
    siyajabula: {
      bpm: 118,
      bars: 8,
      rootHz: 73.42, // D2
      chordOffsets: [0, 3, 7, 14],
      swing: 0.03,
      logDrum: true,
      kickGain: 0.9,
    },
    afro_tech: {
      bpm: 124,
      bars: 8,
      rootHz: 55.0, // A1
      chordOffsets: [0, 7, 12, 15],
      swing: 0.01,
      logDrum: false,
      kickGain: 0.95,
    },
    sunset_log: {
      bpm: 112,
      bars: 8,
      rootHz: 61.74, // B1
      chordOffsets: [0, 4, 7, 11],
      swing: 0.02,
      logDrum: true,
      kickGain: 0.8,
    },
  };

  const cfg = configs[preset];
  const sampleRate = ctx.sampleRate;
  const beatDur = 60 / cfg.bpm;
  const totalBeats = cfg.bars * 4;
  const duration = totalBeats * beatDur;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const semitone = (base: number, semi: number) => base * Math.pow(2, semi / 12);

  // Deterministic pseudo-random for shaker texture
  let seed = preset.length * 98765;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Render four-on-the-floor kick + syncopated groove
  for (let beat = 0; beat < totalBeats; beat++) {
    const startIdx = Math.floor(beat * beatDur * sampleRate);
    const kickLen = Math.floor(0.28 * sampleRate);
    for (let i = 0; i < kickLen && startIdx + i < length; i++) {
      const t = i / sampleRate;
      const freq = 48 + 115 * Math.exp(-t * 28);
      const env = Math.exp(-t * 11) * cfg.kickGain;
      const s = Math.sin(2 * Math.PI * freq * t) * env;
      left[startIdx + i] += s;
      right[startIdx + i] += s;
    }

    // Crisp offbeat shaker / hat
    const subSteps = 4;
    for (let step = 0; step < subSteps; step++) {
      const isOff = step === 1 || step === 3;
      const swingOffset = isOff ? cfg.swing * beatDur : 0;
      const hatStart = Math.floor((beat + step / subSteps) * beatDur * sampleRate + swingOffset * sampleRate);
      const hatLen = Math.floor((step === 2 ? 0.11 : 0.048) * sampleRate);
      const hatGain = step === 2 ? 0.24 : step === 0 ? 0.08 : 0.15;
      for (let i = 0; i < hatLen && hatStart + i < length; i++) {
        const t = i / sampleRate;
        const n = (rand() * 2 - 1) * Math.exp(-t * (step === 2 ? 26 : 55)) * hatGain;
        const pan = step % 2 === 0 ? 0.65 : 0.35;
        left[hatStart + i] += n * pan;
        right[hatStart + i] += n * (1 - pan);
      }
    }

    // Clap on beats 2 & 4
    if (beat % 2 === 1) {
      const clapStart = startIdx;
      const clapLen = Math.floor(0.14 * sampleRate);
      for (let i = 0; i < clapLen && clapStart + i < length; i++) {
        const t = i / sampleRate;
        const env = (Math.exp(-t * 36) + 0.4 * Math.exp(-Math.max(0, t - 0.015) * 48)) * 0.22;
        const n = (rand() * 2 - 1) * env;
        left[clapStart + i] += n;
        right[clapStart + i] += n;
      }
    }

    // Warm Amapiano log drum or Afro-Tech rolling bassline
    if (cfg.logDrum) {
      const pattern = [0, 0.75, 1.5, 2.25, 3, 3.5];
      const bar = Math.floor(beat / 4);
      const rootSemi = bar % 4 === 2 ? -2 : bar % 4 === 3 ? -4 : bar % 4 === 1 ? 3 : 0;
      if (beat % 4 === 0) {
        for (const offset of pattern) {
          const idxStart = Math.floor((beat + offset) * beatDur * sampleRate);
          const noteSemi = rootSemi + (offset === 1.5 ? 7 : offset === 3.5 ? 12 : offset === 2.25 ? 3 : 0);
          const f0 = semitone(cfg.rootHz, noteSemi);
          const noteLen = Math.floor(0.32 * sampleRate);
          for (let i = 0; i < noteLen && idxStart + i < length; i++) {
            const t = i / sampleRate;
            const pitchDrop = 1 + 0.85 * Math.exp(-t * 34);
            const env = Math.exp(-t * 7.5) * 0.44;
            const tone = Math.sin(2 * Math.PI * f0 * pitchDrop * t) + 0.25 * Math.sin(4 * Math.PI * f0 * t);
            left[idxStart + i] += tone * env;
            right[idxStart + i] += tone * env;
          }
        }
      }
    } else {
      // Rolling tech bass 16th groove
      for (const offset of [0.25, 0.5, 0.75]) {
        const idxStart = Math.floor((beat + offset) * beatDur * sampleRate);
        const f0 = semitone(cfg.rootHz, beat % 8 >= 4 ? 3 : 0);
        const noteLen = Math.floor(0.11 * sampleRate);
        for (let i = 0; i < noteLen && idxStart + i < length; i++) {
          const t = i / sampleRate;
          const env = Math.exp(-t * 22) * 0.36;
          const saw = ((t * f0) % 1) * 2 - 1;
          const sine = Math.sin(2 * Math.PI * f0 * t);
          const s = (sine * 0.7 + saw * 0.3) * env;
          left[idxStart + i] += s;
          right[idxStart + i] += s;
        }
      }
    }

    // Lush chord stab every 2 beats
    if (beat % 2 === 0) {
      const bar = Math.floor(beat / 4);
      const rootSemi = bar % 4 === 2 ? -2 : bar % 4 === 3 ? -4 : bar % 4 === 1 ? 3 : 0;
      const stabLen = Math.floor(beatDur * 1.45 * sampleRate);
      for (let i = 0; i < stabLen && startIdx + i < length; i++) {
        const t = i / sampleRate;
        const env = (1 - Math.exp(-t * 35)) * Math.exp(-t * 2.2) * 0.08;
        let chordL = 0;
        let chordR = 0;
        cfg.chordOffsets.forEach((semi, cIdx) => {
          const freq = semitone(cfg.rootHz * 4, rootSemi + semi);
          const osc = Math.sin(2 * Math.PI * freq * t);
          const shimmer = 0.25 * Math.sin(2 * Math.PI * freq * 2.004 * t);
          const val = (osc + shimmer) * env;
          if (cIdx % 2 === 0) {
            chordL += val * 0.85;
            chordR += val * 0.55;
          } else {
            chordL += val * 0.55;
            chordR += val * 0.85;
          }
        });
        left[startIdx + i] += chordL;
        right[startIdx + i] += chordR;
      }
    }
  }

  // Soft-clip master normalization so built-in tracks sound warm and punchy
  for (let i = 0; i < length; i++) {
    left[i] = Math.tanh(left[i] * 0.92) * 0.86;
    right[i] = Math.tanh(right[i] * 0.92) * 0.86;
  }

  return { buffer, bpm: cfg.bpm, peaks: extractWaveformPeaks(buffer, 280) };
}

/**
 * Generates crisp offline sampler buffers (Applause, Horn, Siren, Boom)
 */
export function synthesizeSamplerBuffer(ctx: AudioContext, id: SamplerPadId): AudioBuffer {
  const sr = ctx.sampleRate;
  if (id === 'horn') {
    // Classic DJ air horn chord
    const len = Math.floor(sr * 1.15);
    const buf = ctx.createBuffer(2, len, sr);
    const freqs = [392, 493.88, 587.33, 783.99];
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.min(1, t * 95) * (t < 0.72 ? 1 : Math.exp(-(t - 0.72) * 9));
        let val = 0;
        for (const f of freqs) {
          const detune = ch === 0 ? 1.0 : 1.004;
          const saw = ((t * f * detune) % 1) * 2 - 1;
          val += saw * 0.22;
        }
        d[i] = Math.tanh(val * 1.6) * env * 0.75;
      }
    }
    return buf;
  }

  if (id === 'siren') {
    const len = Math.floor(sr * 1.4);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.min(1, t * 30) * Math.exp(-Math.max(0, t - 1.0) * 8);
        const mod = 640 + 480 * Math.sin(2 * Math.PI * 3.8 * t);
        phase += (2 * Math.PI * mod) / sr;
        d[i] = (Math.sin(phase) * 0.7 + Math.sin(phase * 2) * 0.22) * env * 0.6;
      }
    }
    return buf;
  }

  if (id === 'boom') {
    const len = Math.floor(sr * 1.5);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const freq = 32 + 160 * Math.exp(-t * 14);
        const env = Math.exp(-t * 3.1);
        const sub = Math.sin(2 * Math.PI * freq * t) * 0.95;
        const punch = (Math.random() * 2 - 1) * Math.exp(-t * 36) * 0.35;
        d[i] = Math.tanh((sub + punch) * 1.4) * env * 0.85;
      }
    }
    return buf;
  }

  // Applause / crowd cheer burst
  const len = Math.floor(sr * 2.2);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.min(1, t * 6) * Math.exp(-Math.max(0, t - 0.8) * 2.2);
      const bursts = 0.45 + 0.55 * Math.pow(Math.abs(Math.sin(t * 28 + ch * 1.7 + Math.sin(t * 9) * 2)), 2);
      const white = Math.random() * 2 - 1;
      // Simple bandpass feel
      const bp = (white - last * 0.55) * 0.7;
      last = white;
      d[i] = bp * bursts * env * 0.6;
    }
  }
  return buf;
}

/**
 * Generates procedural stereo impulse response for realistic Reverb FX
 */
export function createReverbImpulse(ctx: AudioContext, duration = 2.1, decay = 2.6): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      data[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
  }
  return impulse;
}
