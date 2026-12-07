// The slowed-and-reverb engine. Everything runs in the tab on the visitor's
// own file: decode, pitch resample, WSOLA time-stretch, convolution reverb,
// 16-bit WAV. No audio leaves the device.

export const FRAME = 2048;
export const SEARCH = 320;
const SEARCH_STEP = 8;

export type StretchProgress = (ratio: number) => Promise<void>;

function hann(size: number): Float32Array {
  const win = new Float32Array(size);
  for (let i = 0; i < size; i += 1) {
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  }
  return win;
}

const WINDOW = hann(FRAME);

/**
 * Time-stretch with overlap-add and a coarse similarity search (WSOLA), so a
 * slowed track keeps its transients instead of doubling them. Pitch is not
 * touched; the caller resamples for that.
 */
export async function timeStretch(
  input: AudioBuffer,
  stretch: number,
  onProgress?: StretchProgress,
): Promise<{ channelData: Float32Array[]; sampleRate: number; length: number }> {
  const rate = input.sampleRate;
  const channels = input.numberOfChannels;
  const inL = input.getChannelData(0);
  const inR = channels > 1 ? input.getChannelData(1) : inL;

  // A mono guide signal for the similarity search keeps it cheap.
  const guide = new Float32Array(inL.length);
  for (let i = 0; i < inL.length; i += 1) guide[i] = (inL[i] + inR[i]) * 0.5;

  const hopOut = FRAME >> 1;
  const hopIn = Math.max(1, Math.round(hopOut / stretch));
  const outLength = Math.max(FRAME, Math.floor(input.length * stretch));
  const outL = new Float32Array(outLength + FRAME);
  const outR = new Float32Array(outLength + FRAME);

  const frames = Math.ceil(outLength / hopOut);
  let prevSourcePos = 0;
  let bestPrev = 0;

  for (let k = 0; k < frames; k += 1) {
    const target = Math.round(k * hopIn);
    let best = target;
    let bestScore = -Infinity;

    if (k > 0) {
      const naturalStart = prevSourcePos + hopOut - bestPrev;
      for (let delta = -SEARCH; delta <= SEARCH; delta += SEARCH_STEP) {
        const candidate = target + delta;
        if (candidate < 0 || candidate + FRAME >= guide.length) continue;
        let score = 0;
        for (let i = 0; i < 256; i += 1) {
          const a = guide[naturalStart + i] ?? 0;
          const b = guide[candidate + i] ?? 0;
          score += a * b;
        }
        if (score > bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
    }

    prevSourcePos = target;
    bestPrev = best - target;
    const outPos = k * hopOut;
    for (let i = 0; i < FRAME; i += 1) {
      const si = best + i;
      const w = WINDOW[i];
      const l = si < inL.length && si >= 0 ? inL[si] * w : 0;
      const r = si < inR.length && si >= 0 ? inR[si] * w : 0;
      const oi = outPos + i;
      if (oi < outL.length) {
        outL[oi] += l;
        outR[oi] += r;
      }
    }

    if (onProgress && (k & 63) === 0) {
      await onProgress(k / frames);
    }
  }

  return {
    channelData: [outL.subarray(0, outLength), outR.subarray(0, outLength)],
    sampleRate: rate,
    length: outLength,
  };
}

/** Pitch shift by resampling in an offline context (playbackRate). */
export async function resamplePitch(buffer: AudioBuffer, ratio: number): Promise<AudioBuffer> {
  if (Math.abs(ratio - 1) < 0.001) return buffer;
  const length = Math.max(1, Math.ceil(buffer.length / ratio));
  const channels = Math.min(2, buffer.numberOfChannels);
  const Offline: typeof OfflineAudioContext =
    window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const ctx = new Offline(channels, length, buffer.sampleRate);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = ratio;
  source.connect(ctx.destination);
  source.start(0);
  return await ctx.startRendering();
}

function noiseImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(seconds * rate));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let last = 0;
    const preDelay = Math.floor(rate * 0.012);
    for (let i = 0; i < length; i += 1) {
      if (i < preDelay) {
        data[i] = 0;
        continue;
      }
      const t = (i - preDelay) / (length - preDelay);
      const decay = Math.pow(1 - t, 2.6);
      const white = Math.random() * 2 - 1;
      // one-pole low pass: the tail darkens as it decays, like a real room
      last = last * 0.62 + white * 0.38;
      data[i] = last * decay;
    }
  }
  return impulse;
}

/** Runs the stretched track through a convolution reverb, wet to taste. */
export async function addReverb(
  channelData: Float32Array[],
  sampleRate: number,
  wetPercent: number,
  sizeSeconds: number,
): Promise<AudioBuffer> {
  const wet = Math.min(1, Math.max(0, wetPercent / 100));
  // The export's length is the track's own length (source / speed): the room
  // rings inside it rather than adding a tail after it.
  const length = channelData[0].length;
  const Offline: typeof OfflineAudioContext =
    window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const ctx = new Offline(2, length, sampleRate);

  const buffer = ctx.createBuffer(2, length, sampleRate);
  buffer.getChannelData(0).set(channelData[0]);
  buffer.getChannelData(1).set(channelData[1] ?? channelData[0]);

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const dry = ctx.createGain();
  dry.gain.value = 1 - wet * 0.35;

  const convolver = ctx.createConvolver();
  convolver.buffer = noiseImpulse(ctx, sizeSeconds);

  const wetGain = ctx.createGain();
  wetGain.gain.value = wet * 0.9;

  source.connect(dry);
  source.connect(convolver);
  convolver.connect(wetGain);
  dry.connect(ctx.destination);
  wetGain.connect(ctx.destination);
  source.start(0);

  return await ctx.startRendering();
}

/** PCM WAV (16-bit, or 24-bit for a paid plan), peak-safe (never above -0.2 dBFS). */
export function encodeWav(buffer: AudioBuffer, bitDepth: 16 | 24 = 16): { blob: Blob; peak: number } {
  const channels = Math.min(2, buffer.numberOfChannels);
  const left = buffer.getChannelData(0);
  const right = channels > 1 ? buffer.getChannelData(1) : left;
  const frames = buffer.length;

  let peak = 0;
  for (let i = 0; i < frames; i += 1) {
    const a = Math.abs(left[i]);
    const b = Math.abs(right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  const gain = peak > 0.978 ? 0.978 / peak : 1;

  const bytesPerSample = bitDepth === 24 ? 3 : 2;
  const dataBytes = frames * channels * bytesPerSample;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let ch = 0; ch < channels; ch += 1) {
      const sample = (ch === 0 ? left[i] : right[i]) * gain;
      const clamped = Math.max(-1, Math.min(1, sample));
      if (bitDepth === 24) {
        const value = Math.round(clamped < 0 ? clamped * 0x800000 : clamped * 0x7fffff);
        view.setUint8(offset, value & 0xff);
        view.setUint8(offset + 1, (value >> 8) & 0xff);
        view.setUint8(offset + 2, (value >> 16) & 0xff);
        offset += 3;
      } else {
        view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
        offset += 2;
      }
    }
  }

  return { blob: new Blob([view.buffer], { type: "audio/wav" }), peak };
}

/** Peak envelope for the take card's waveform (real samples, 96 buckets). */
export function peaks(buffer: AudioBuffer, buckets = 96): number[] {
  const data = buffer.getChannelData(0);
  const size = Math.floor(data.length / buckets) || 1;
  const out: number[] = [];
  for (let b = 0; b < buckets; b += 1) {
    let max = 0;
    const start = b * size;
    for (let i = start; i < Math.min(start + size, data.length); i += 16) {
      const v = Math.abs(data[i]);
      if (v > max) max = v;
    }
    out.push(max);
  }
  const top = Math.max(...out, 0.001);
  return out.map((v) => v / top);
}

export function formatLength(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}