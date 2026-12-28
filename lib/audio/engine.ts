/**
 * The slowed-and-reverb engine: everything runs on the visitor's own machine
 * with the Web Audio API. Speed is a resampled render, pitch is a WSOLA
 * phase-aligned time stretch of the resampled signal, and reverb is a
 * convolution with a generated impulse. No audio ever leaves the tab.
 */

export type SlowSettings = { speed: number; pitch: number; reverb: number };

export const SPEED = { min: 0.5, max: 2.0, step: 0.01 };
/** Speeds the engine actually renders; the slider shows the wider span so an out-of-range pick can be rejected with a message. */
export const SPEED_ALLOWED = { min: 0.5, max: 1.5 };
export const PITCH = { min: -6, max: 6, step: 1 };
export const REVERB = { min: 0, max: 100, step: 1 };

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
}

/** PCM WAV at 16 or 24 bits: the free plan exports 16-bit, Pro exports 24-bit. */
function encodeWav(channels: Float32Array[], sampleRate: number, bits: 16 | 24): Blob {
  const channelCount = Math.max(1, Math.min(2, channels.length));
  const frames = channels[0]?.length ?? 0;
  const bytesPerSample = bits / 8;
  const dataBytes = frames * channelCount * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channelCount * bytesPerSample, true);
  view.setUint16(32, channelCount * bytesPerSample, true);
  view.setUint16(34, bits, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < channelCount; c += 1) {
      let sample = channels[c][i] ?? 0;
      if (!Number.isFinite(sample)) sample = 0;
      sample = Math.max(-1, Math.min(1, sample));
      if (bits === 16) {
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      } else {
        view.setInt32(offset, Math.round(sample < 0 ? sample * 0x800000 : sample * 0x7fffff), true);
        offset += 3;
      }
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** 16-bit PCM WAV, the format the free plan exports. */
export function encodeWav16(channels: Float32Array[], sampleRate: number): Blob {
  return encodeWav(channels, sampleRate, 16);
}

/** 24-bit PCM WAV, the depth a paid plan exports. */
export function encodeWav24(channels: Float32Array[], sampleRate: number): Blob {
  return encodeWav(channels, sampleRate, 24);
}

function hann(length: number): Float32Array {
  const w = new Float32Array(length);
  for (let i = 0; i < length; i += 1) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1));
  return w;
}

/**
 * WSOLA time stretch: keeps the pitch and changes the length by `factor`
 * (2 = twice as long). Each output grain is aligned to the previous one by
 * cross-correlation so the seams do not comb.
 */
const YIELD_EVERY = 1 << 20;

/**
 * Runs `body` over `total` units of work, awaiting `yieldNow` (which lets the
 * browser paint and answer input) every YIELD_EVERY units, so a whole song can
 * be processed on the main thread without freezing the page.
 */
async function withYields(
  total: number,
  yieldNow: (() => Promise<void>) | undefined,
  body: (from: number, to: number) => void,
): Promise<void> {
  if (!yieldNow) {
    body(0, total);
    return;
  }
  for (let from = 0; from < total; from += YIELD_EVERY) {
    body(from, Math.min(total, from + YIELD_EVERY));
    await yieldNow();
  }
}

export async function timeStretch(
  input: Float32Array,
  factor: number,
  yieldNow?: () => Promise<void>,
): Promise<Float32Array> {
  const grain = 2048;
  const hop = grain >> 1;
  const outLength = Math.max(1, Math.floor(input.length * factor));
  const out = new Float32Array(outLength + grain);
  const weight = new Float32Array(outLength + grain);
  const window = hann(grain);
  const analysisHop = hop / factor;
  const tolerance = 96;
  let previousStart = -1;

  const grains = Math.ceil(outLength / hop);
  for (let k = 0; ; k += 1) {
    const outPos = k * hop;
    if (outPos >= outLength) break;
    if (yieldNow && k % 512 === 0) await yieldNow();
    let nominal = Math.round(k * analysisHop);
    if (nominal + grain > input.length) nominal = Math.max(0, input.length - grain);
    let start = nominal;
    if (previousStart >= 0) {
      const target = previousStart + hop;
      let bestScore = -Infinity;
      for (let offset = -tolerance; offset <= tolerance; offset += 3) {
        const candidate = nominal + offset;
        if (candidate < 0 || candidate + grain > input.length) continue;
        let score = 0;
        for (let j = 0; j < hop; j += 4) score += input[candidate + j] * input[target + j];
        if (score > bestScore) {
          bestScore = score;
          start = candidate;
        }
      }
    }
    for (let j = 0; j < grain; j += 1) {
      const index = outPos + j;
      if (index >= out.length) break;
      out[index] += (input[start + j] ?? 0) * window[j];
      weight[index] += window[j];
    }
    previousStart = start;
  }
  await withYields(outLength, yieldNow, (from, to) => {
    for (let i = from; i < to; i += 1) {
      const w = weight[i];
      if (w > 1e-4) out[i] /= w;
    }
  });
  return out.subarray(0, outLength);
}

export async function pitchShiftChannel(
  input: Float32Array,
  semitones: number,
  yieldNow?: () => Promise<void>,
): Promise<Float32Array> {
  if (Math.abs(semitones) < 0.01) return input;
  const ratio = Math.pow(2, semitones / 12);
  const length = Math.max(1, Math.floor(input.length / ratio));
  const resampled = new Float32Array(length);
  await withYields(length, yieldNow, (from, to) => {
    for (let i = from; i < to; i += 1) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const frac = pos - i0;
      const a = input[i0] ?? 0;
      const b = input[i0 + 1] ?? a;
      resampled[i] = a * (1 - frac) + b * frac;
    }
  });
  return timeStretch(resampled, ratio, yieldNow);
}

function makeImpulse(context: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.max(1, Math.floor(seconds * rate));
  const impulse = context.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < rate * 0.006 ? 0 : 1);
    }
  }
  return impulse;
}

/** Apply the speed with a resampled render: the run time becomes length / speed. */
export async function renderSpeed(source: AudioBuffer, speed: number): Promise<AudioBuffer> {
  const frames = Math.max(1, Math.ceil(source.length / speed));
  const context = new OfflineAudioContext(source.numberOfChannels, frames, source.sampleRate);
  const node = context.createBufferSource();
  node.buffer = source;
  node.playbackRate.value = speed;
  node.connect(context.destination);
  node.start();
  return context.startRendering();
}

/** Convolve with a generated room and mix it under the dry signal. */
export async function renderReverb(
  channels: Float32Array[],
  sampleRate: number,
  wetPercent: number,
): Promise<AudioBuffer> {
  const wet = Math.max(0, Math.min(100, wetPercent)) / 100;
  const frames = channels[0].length;
  const context = new OfflineAudioContext(channels.length, frames, sampleRate);
  const buffer = context.createBuffer(channels.length, frames, sampleRate);
  channels.forEach((data, index) => buffer.getChannelData(index).set(data));
  const source = context.createBufferSource();
  source.buffer = buffer;
  if (wet > 0.001) {
    const dry = context.createGain();
    dry.gain.value = 1 - wet * 0.35;
    const convolver = context.createConvolver();
    convolver.buffer = makeImpulse(context, 0.6 + 2.4 * wet);
    const wetGain = context.createGain();
    wetGain.gain.value = wet * 1.15;
    source.connect(dry).connect(context.destination);
    source.connect(convolver).connect(wetGain).connect(context.destination);
  } else {
    source.connect(context.destination);
  }
  source.start();
  return context.startRendering();
}

/** Peaks for the result's bar waveform, 0..1 each. */
export function waveformPeaks(channels: Float32Array[], bars: number): number[] {
  const frames = channels[0].length;
  const size = Math.max(1, Math.floor(frames / bars));
  const peaks: number[] = [];
  for (let bar = 0; bar < bars; bar += 1) {
    const start = bar * size;
    let peak = 0;
    for (let i = start; i < start + size && i < frames; i += 8) {
      for (const channel of channels) {
        const value = Math.abs(channel[i]);
        if (value > peak) peak = value;
      }
    }
    peaks.push(peak);
  }
  const max = Math.max(...peaks, 1e-6);
  return peaks.map((p) => Math.max(0.06, p / max));
}

export function scaleToPeak(channels: Float32Array[], ceiling = 0.92): void {
  let peak = 0;
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i += 1) {
      const value = Math.abs(channel[i]);
      if (value > peak) peak = value;
    }
  }
  if (peak <= 0 || peak <= ceiling) return;
  const gain = ceiling / peak;
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i += 1) channel[i] *= gain;
  }
}