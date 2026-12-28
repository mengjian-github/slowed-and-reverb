"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { track } from "@/lib/shipsite-events";

// The attempt is one page load's try at the core job: kept in memory, never in a
// cookie or storage, so the site's event record groups a first start with its
// complete or error and counts a later start as a retry.
let attemptCount = 0;
let attemptId = "";
function attemptIdForLoad(): string {
  if (!attemptId) {
    const bytes = new Uint8Array(8);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
    attemptId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return attemptId;
}
import type { UiStrings } from "@/lib/ui-strings";
import { LimitCard, OfferCard, type PaywallOffer } from "../Paywall";

// The in-tool entry offer: the pricing contract's intro price, straight to the
// plan's checkout. The trust line is the exp_trust_refund_1212 variant, shipped
// on every entry-offer button (here and on the pricing page's plan cards).
const VARIANT = "exp_trust_refund_1212";
const PRO_OFFER: PaywallOffer = {
  id: "pro-intro",
  tierId: "pro",
  button: "Get Pro — $2.99 first month",
  terms: "then $6.49/month · cancel anytime",
  href: "/api/pay/checkout?plan=pro",
};
import {
  PITCH,
  REVERB,
  SPEED,
  encodeWav16,
  encodeWav24,
  formatBytes,
  formatClock,
  pitchShiftChannel,
  renderReverb,
  renderSpeed,
  scaleToPeak,
  waveformPeaks,
  type SlowSettings,
} from "@/lib/audio/engine";

type Phase = "arrive" | "working" | "result" | "error";

type Preset = {
  id: string;
  value: string;
  label: string;
  settings: SlowSettings;
};

const LIMIT_BYTES = 40 * 1024 * 1024;
const MONTHLY_EXPORTS = 3;
/** The free plan's longest track, in minutes — the number the Worker enforces (worker.mjs free plan). */
const FREE_MINUTES = 10;
const EXPORT_KEY = "slowed-and-reverb-exports";

/** The calendar month, YYYY-MM: the free counter resets on the 1st, like the Worker's counter. */
function monthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function readExportCount(): number {
  try {
    const raw = window.localStorage.getItem(EXPORT_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; count?: number };
    if (parsed.date !== monthKey()) return 0;
    return typeof parsed.count === "number" ? parsed.count : 0;
  } catch {
    return 0;
  }
}

function writeExportCount(count: number): void {
  try {
    window.localStorage.setItem(EXPORT_KEY, JSON.stringify({ date: monthKey(), count }));
  } catch {
    /* a browser with storage off still renders; the count simply is not kept */
  }
}

function tick(ms = 24): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isAudioName(name: string): boolean {
  return /\.(mp3|wav|wave|m4a|aac|ogg|oga|opus|flac|webm)$/i.test(name);
}

export function SlowTool({
  strings,
  // The preset the panel opens on: the homepage and the guide open on the
  // site's slowed start; a variant page (daycore, nightcore) opens on its own.
  // "space" is the reverb-adder variant: speed pinned at 1× and pitch at 0,
  // so only the reverb moves — the job that page exists for. "sped" opens on
  // the sped-up page's 1.15× preset with the pitch control left at 0 st.
  // "chopped" opens the panel on the chopped-and-screwed preset's own
  // 0.75× / −4 st / 45% settings, for that preset's page.
  initialPreset = "slowed",
  // The tool-spec id QA's real-use script finds the tool surface by: the
  // preset-and-guide pages load the same panel under that loader's id.
  capability = "slowed-reverb-engine",
}: {
  strings: UiStrings;
  initialPreset?: "slowed" | "daycore" | "nightcore" | "space" | "sped" | "chopped";
  capability?: string;
}) {
  const openedOnNightcore = initialPreset === "nightcore";
  const openedOnDaycore = initialPreset === "daycore";
  const openedOnChopped = initialPreset === "chopped";
  const openedOnSped = initialPreset === "sped";
  const spaceOnly = initialPreset === "space";
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("arrive");
  const [settings, setSettings] = useState<SlowSettings>(
    spaceOnly
      ? { speed: 1, pitch: 0, reverb: 30 }
      : openedOnNightcore
        ? { speed: 1, pitch: 5, reverb: 15 }
        : openedOnDaycore
          ? { speed: 0.7, pitch: -3, reverb: 35 }
          : openedOnChopped
            ? { speed: 0.75, pitch: -4, reverb: 45 }
            : openedOnSped
              ? { speed: 1.15, pitch: 0, reverb: 15 }
              : { speed: 0.85, pitch: -2, reverb: 35 },
  );
  const [presetId, setPresetId] = useState(
    openedOnNightcore
      ? "nightcore"
      : openedOnDaycore
        ? "daycore"
        : openedOnChopped
          ? "chopped"
          : openedOnSped
            ? "sped"
            : spaceOnly
              ? "space"
              : "slowed",
  );
  const [status, setStatus] = useState<string>(strings.statusArrive);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ buffer: AudioBuffer; peaks: number[]; seconds: number; settings: SlowSettings } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  // Once the visitor has typed or slid their own speed, a preset chip must not
  // overwrite it (the preset then only brings pitch and reverb).
  const touchedRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exported, setExported] = useState(false);
  // Which free limit was just met ("daily_export" | "length_limit"): its LimitCard
  // (the funnel's limit-moment paywall) renders under the error line.
  const [limitHit, setLimitHit] = useState<"monthly_limit" | "length_limit" | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playStartRef = useRef(0);
  const playWallRef = useRef(0);
  const playOffsetRef = useRef(0);
  const runTokenRef = useRef(0);
  const decodeRef = useRef<Promise<AudioBuffer | null> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const presets = useMemo<Preset[]>(
    () => [
      // `value` is the option value the tool spec's acceptance samples set
      // ("slowed-and-reverb", "sped-up", "chopped-and-screwed"); the internal
      // id stays as the panel's own open-on key.
      ...(openedOnSped
        ? [{ id: "sped", value: "sped-up", label: "Sped up", settings: { speed: 1.15, pitch: 0, reverb: 15 } }]
        : []),
      { id: "slowed", value: "slowed-and-reverb", label: strings.presetSlowed, settings: { speed: 0.85, pitch: -2, reverb: 35 } },
      { id: "daycore", value: "daycore", label: strings.presetDaycore, settings: { speed: 0.7, pitch: -3, reverb: 35 } },
      { id: "chopped", value: "chopped-and-screwed", label: strings.presetChopped, settings: { speed: 0.75, pitch: -4, reverb: 45 } },
      { id: "nightcore", value: "nightcore", label: strings.presetNightcore, settings: { speed: 1, pitch: 5, reverb: 15 } },
      { id: "deep", value: "deep", label: strings.presetDeep, settings: { speed: 0.6, pitch: -1, reverb: 80 } },
      ...(spaceOnly
        ? [{ id: "space", value: "space", label: strings.presetSpace ?? "Reverb only", settings: { speed: 1, pitch: 0, reverb: 30 } }]
        : []),
    ],
    [openedOnSped, spaceOnly, strings],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      sourceRef.current?.stop();
      if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close();
    };
  }, []);

  const audioContext = useCallback((): AudioContext => {
    if (!contextRef.current) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      contextRef.current = new Ctor();
    }
    return contextRef.current;
  }, []);

  const stopPlayback = useCallback(() => {
    const context = contextRef.current;
    if (!context) return;
    if (sourceRef.current) {
      playOffsetRef.current = Math.min(
        playOffsetRef.current + (performance.now() - playWallRef.current) / 1000,
        result?.seconds ?? 0,
      );
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
      } catch {
        /* already stopped */
      }
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setPlaying(false);
  }, [result]);

  const startPlayback = useCallback(
    async (from: number) => {
      const context = audioContext();
      await context.resume();
      if (!result) return;
      stopPlayback();
      const node = context.createBufferSource();
      node.buffer = result.buffer;
      node.connect(context.destination);
      const offset = Math.max(0, Math.min(from, Math.max(0, result.seconds - 0.05)));
      node.start(0, offset);
      sourceRef.current = node;
      playOffsetRef.current = offset;
      playStartRef.current = context.currentTime;
      playWallRef.current = performance.now();
      setPlaying(true);
      track("preview_play", { tool: "slow-a-song" });
      setStatus(strings.statusPlaying);
      node.onended = () => {
        if (sourceRef.current === node) {
          sourceRef.current = null;
          playOffsetRef.current = 0;
          setPlaying(false);
          setPosition(0);
          setStatus(strings.statusDone);
        }
      };
      const loop = () => {
        if (sourceRef.current !== node) return;
        const next = playOffsetRef.current + (performance.now() - playWallRef.current) / 1000;
        if (next >= result.seconds - 0.02) {
          stopPlayback();
          playOffsetRef.current = 0;
          setPosition(0);
          setStatus(strings.statusDone);
          return;
        }
        setPosition(next);
        rafRef.current = window.requestAnimationFrame(loop);
      };
      rafRef.current = window.requestAnimationFrame(loop);
    },
    [audioContext, result, stopPlayback, strings],
  );

  const togglePlay = useCallback(async () => {
    if (!result) return;
    if (playing) {
      stopPlayback();
      setStatus(strings.statusPaused);
      return;
    }
    await startPlayback(position >= result.seconds - 0.05 ? 0 : position);
  }, [playing, position, result, startPlayback, stopPlayback, strings]);

  const seekTo = useCallback(
    async (value: number) => {
      if (!result) return;
      setPosition(value);
      if (playing) await startPlayback(value);
      else if (sourceRef.current) stopPlayback();
    },
    [playing, result, startPlayback],
  );

  const decodeFile = useCallback(
    (chosen: File): Promise<AudioBuffer | null> => {
      const promise = (async () => {
        try {
          setStatus(strings.statusDecode);
          setProgress(6);
          const context = audioContext();
          const bytes = await chosen.arrayBuffer();
          const decoded = await context.decodeAudioData(bytes.slice(0));
          setProgress(18);
          return decoded;
        } catch {
          track("task_error", { tool: "slow-a-song", reason: "unsupported_format", attempt_id: attemptIdForLoad() });
          setError(strings.errorNotAudio);
          setStatus(strings.statusArrive);
          setProgress(0);
          setPhase("error");
          return null;
        }
      })();
      decodeRef.current = promise;
      return promise;
    },
    [audioContext, strings],
  );

  const chooseFile = useCallback(
    async (chosen: File | null | undefined) => {
      if (!chosen) return;
      setError(null);
      setResult(null);
      setPosition(0);
      stopPlayback();
      setExported(false);
      if (!isAudioName(chosen.name) && !chosen.type.startsWith("audio/")) {
        setFile(chosen);
        decodeRef.current = null;
        setDecodeFailed(strings.errorNotAudio);
        return;
      }
      if (chosen.size > LIMIT_BYTES) {
        setFile(chosen);
        decodeRef.current = null;
        setDecodeFailed(strings.errorTooLarge);
        return;
      }
      runTokenRef.current += 1;
      const token = runTokenRef.current;
      setFile(chosen);
      setPhase("working");
      const decoded = await decodeFile(chosen);
      if (decoded && runTokenRef.current === token) {
        setPhase("arrive");
        setStatus(strings.statusLoaded);
      }
    },
    [decodeFile, stopPlayback, strings],
  );

  function setDecodeFailed(message: string) {
    setError(message);
    setProgress(0);
    setPhase("error");
    setStatus(strings.statusArrive);
  }

  const run = useCallback(async () => {
    if (!Number.isFinite(settings.speed) || settings.speed < SPEED.min || settings.speed > SPEED.max) {
      setError(strings.errorRange);
      setPhase("error");
      setProgress(0);
      setStatus(strings.statusArrive);
      return;
    }
    if (!file) {
      setError(strings.errorNoSong);
      fileInputRef.current?.focus();
      return;
    }
    if (!isAudioName(file.name) && !file.type.startsWith("audio/")) {
      setError(strings.errorNotAudio);
      setPhase("error");
      setProgress(0);
      setStatus(strings.statusArrive);
      return;
    }
    if (file.size > LIMIT_BYTES) {
      setError(strings.errorTooLarge);
      setPhase("error");
      setProgress(0);
      setStatus(strings.statusArrive);
      return;
    }
    setError(null);
    runTokenRef.current += 1;
    const token = runTokenRef.current;
    stopPlayback();
    setPhase("working");
    const retry = attemptCount > 0;
    attemptCount += 1;
    track("task_start", {
      tool: "slow-a-song",
      attempt_id: attemptIdForLoad(),
      file_type: file.type,
      file_bytes: file.size,
      ...(retry ? { retry: true } : {}),
    });
    // The last result stays on screen until a new run succeeds: a failed
    // render keeps the visitor's previous output instead of erasing it.
    setPosition(0);
    setExported(false);
    try {
      const source = decodeRef.current ? await decodeRef.current : await decodeFile(file);
      if (!source) return;
      setProgress(24);
      setStatus(strings.statusSpeed);
      await tick();
      const sped = await renderSpeed(source, settings.speed);
      setProgress(40);
      let channels: Float32Array[] = [];
      for (let channel = 0; channel < sped.numberOfChannels; channel += 1) {
        channels.push(new Float32Array(sped.getChannelData(channel)));
      }
      if (channels.length === 1) channels = [channels[0], channels[0].slice()];
      setStatus(strings.statusPitch);
      setProgress(48);
      await tick();
      if (Math.abs(settings.pitch) > 0.01) {
        for (let channel = 0; channel < channels.length; channel += 1) {
          channels[channel] = await pitchShiftChannel(channels[channel], settings.pitch, tick);
          setProgress(48 + Math.round((24 * (channel + 1)) / channels.length));
        }
      }
      setStatus(strings.statusReverb);
      setProgress(76);
      await tick();
      const reverbed = await renderReverb(channels, sped.sampleRate, settings.reverb);
      setProgress(92);
      const finalChannels: Float32Array[] = [];
      for (let channel = 0; channel < reverbed.numberOfChannels; channel += 1) {
        finalChannels.push(new Float32Array(reverbed.getChannelData(channel)));
      }
      scaleToPeak(finalChannels);
      setStatus(strings.statusWave);
      await tick();
      const seconds = Math.round((finalChannels[0].length / reverbed.sampleRate) * 100) / 100;
      const peaks = waveformPeaks(finalChannels, 96);
      if (runTokenRef.current !== token) return;
      setResult({ buffer: reverbed, peaks, seconds, settings: { ...settings } });
      setPhase("result");
      track("task_complete", { tool: "slow-a-song", seconds, attempt_id: attemptIdForLoad() });
      // The conversion funnel's first real step: the visitor used the tool and
      // holds a result. Recorded once per finished run, beside task_complete.
      track("tool_used", { tool: "slow-a-song", seconds, attempt_id: attemptIdForLoad() });
      setProgress(100);
      setStatus(strings.statusDone);
    } catch {
      track("task_error", { tool: "slow-a-song", reason: "render_failed", attempt_id: attemptIdForLoad() });
      setError(strings.errorRender);
      setPhase(file ? "arrive" : "arrive");
      setProgress(0);
      setStatus(strings.statusLoaded);
    }
  }, [decodeFile, file, settings, stopPlayback, strings]);

  const changeSetting = useCallback(
    (patch: Partial<SlowSettings>) => {
      if (patch.speed !== undefined) touchedRef.current = true;
      setSettings((current) => ({ ...current, ...patch }));
      setPresetId("custom");
      if (result) setStatus(strings.statusAgain);
    },
    [result, strings],
  );

  const exportWav = useCallback(async () => {
    if (!result) return;
    setLimitHit(null);
    // The plan the visitor holds decides the daily export count. The Worker
    // counts exports per visitor cookie, so a purchase made in this browser
    // unlocks the tool without a sign-in. When the Worker cannot answer (a
    // static copy of the site) the local counter keeps the free allowance.
    let claimed = false;
    let paid = false;
    try {
      const response = await fetch("/api/export/claim", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ seconds: result.seconds, jobId: crypto.randomUUID() }),
      });
      if (response.ok) {
        const payload = (await response.json()) as { allowed?: boolean; reason?: string; plan?: string };
        if (payload.allowed === false) {
          const reason = payload.reason === "length_limit" ? "length_limit" : "monthly_limit";
          track("limit_reached", { tool: "slow-a-song", limit: reason });
          setLimitHit(reason);
          setError(reason === "length_limit" ? strings.limitTooLong : strings.limitReached);
          return;
        }
        claimed = payload.allowed === true;
        paid = payload.plan === "pro" || payload.plan === "studio";
      }
    } catch {
      claimed = false;
    }
    let used = 0;
    if (!claimed) {
      used = readExportCount();
      if (used >= MONTHLY_EXPORTS) {
        track("limit_reached", { tool: "slow-a-song", limit: "monthly_limit" });
        setLimitHit("monthly_limit");
        setError(strings.limitReached);
        return;
      }
    }
    // The free plan waits out a short countdown before its export starts
    // (the pricing contract's countdownSeconds: 3); a paid plan starts at once
    // and exports at 24 bits instead of 16.
    if (!paid) {
      for (let n = 3; n >= 1; n -= 1) {
        setCountdown(n);
        await new Promise((r) => setTimeout(r, 1000));
      }
      setCountdown(null);
    }
    setStatus(strings.statusExporting);
    await tick(30);
    const buffer = result.buffer;
    try {
      const channels: Float32Array[] = [];
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        channels.push(buffer.getChannelData(channel));
      }
      const blob = paid ? encodeWav24(channels, buffer.sampleRate) : encodeWav16(channels, buffer.sampleRate);
      const base = (file?.name ?? "song").replace(/\.[^.]+$/, "").replace(/[^a-z0-9-_]+/gi, "-").slice(0, 60);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${base || "song"}-${result.settings.speed > 1 ? "sped-up" : result.settings.speed === 1 ? "effects" : "slowed"}-${Math.round(result.settings.speed * 100)}pct.wav`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 20000);
      if (!claimed) writeExportCount(used + 1);
      setExported(true);
      track("export", { tool: "slow-a-song", format: "wav", seconds: result.seconds });
      setStatus(strings.statusExported);
    } catch {
      // Encoding or saving failed: the result, file and settings all stay in
      // place, the error shows here, and pressing Export WAV retries in place.
      track("task_error", { tool: "slow-a-song", reason: "export_failed", attempt_id: attemptIdForLoad() });
      setError(strings.errorExport);
      setStatus(strings.statusDone);
    }
  }, [file, result, strings]);

  const ready = Boolean(file);
  /** A semitone value with a real minus sign (U+2212) or a plus: an ASCII hyphen next to the "·" separator reads as a second dot at 13px. */
  const signedSt = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : `${v}`);
  const settingsText = (speed: number) => `${speed.toFixed(2)}×`;
const describeSettings = (settings: SlowSettings) => `${settingsText(settings.speed)} · ${signedSt(settings.pitch)} st · ${settings.reverb}%`;
  const settingsSummary = describeSettings(settings);
  const actionLabel = ready
    ? settings.speed > 1 ? "Speed it up" : settings.speed === 1 ? "Apply effects" : strings.startReady
    : strings.startNotReady;
  const workingLabel = settings.speed > 1 ? "Speeding it up" : settings.speed === 1 ? "Applying effects" : strings.startWorking;
  const againLabel = settings.speed > 1 ? "Speed up again" : settings.speed === 1 ? "Apply again" : strings.startAgain;
  const prompt = result ? againLabel : actionLabel;
  const activePreset = presets.find((preset) => preset.id === presetId);
  const wavBytes = result ? (44 + result.buffer.length * 2 * Math.min(2, result.buffer.numberOfChannels)) : 0;
  const playhead = result && result.seconds > 0 ? Math.min(100, (position / result.seconds) * 100) : 0;

return (
    <div
      className="console"
      data-state={
        phase === "error"
          ? "error"
          : phase === "working"
            ? "working"
            : result
              ? "result"
              : phase === "arrive"
                ? "ready"
                : "idle"
      }
      data-playing={playing ? "true" : "false"}
      data-capability={capability}
      data-operation="tool-spec"
      id="tool"
    >
      <div className="console-top">
        <input
          ref={fileInputRef}
          id="song-file"
          className="native-file"
          type="file"
          name="source"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
          aria-label={strings.chooseFile}
          aria-describedby={file ? undefined : "song-formats"}
          data-tool-input="source"
          onChange={(event) => void chooseFile(event.target.files?.[0])}
        />
        {file ? (
          <div
            className="filerow"
            data-drag={dragOver ? "true" : "false"}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              void chooseFile(event.dataTransfer.files?.[0]);
            }}
          >
            <span className="file-dot" aria-hidden="true" />
            <span className="fileline">
              <span className="file-name">{file.name}</span>
              <span className="file-meta">{formatBytes(file.size)}</span>
            </span>
            <label className="file-pick file-pick-small" htmlFor="song-file">
              {strings.chooseAnother}
            </label>
          </div>
        ) : (
          <div
            className="drop"
            data-drag={dragOver ? "true" : "false"}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              void chooseFile(event.dataTransfer.files?.[0]);
            }}
          >
            <svg className="drop-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                d="M12 16V4m0 0L7 9m5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <p className="drop-title">{strings.dropHere}</p>
            <label className="file-pick" htmlFor="song-file">
              {strings.chooseFile}
            </label>
            <p id="song-formats" className="hint">{strings.fileHint}</p>
          </div>
        )}
        {file && <p className="file-note">{strings.filePrivacy}</p>}
      </div>

      <details
        className="settings"
        open={settingsOpen}
        onToggle={(event) => setSettingsOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="settings-summary">
          <span>{strings.settings}</span>
          <span className="settings-value">{settingsSummary}</span>
        </summary>
        <div className="settings-body">
          <p className="tool-flow">Drop a song → press {prompt} → export WAV</p>
          <div className="presets" role="radiogroup" aria-label={strings.presets} data-tool-input="preset">
            {presets.map((preset) => (
              <label
                key={preset.id}
                className="chip"
              >
                <input
                  type="radio"
                  name="preset"
                  value={preset.value}
                  className="chip-radio"
                  checked={presetId === preset.id}
                  onChange={() => {
                    // The reverb-adder variant pins speed at 1×: a preset
                    // there only brings pitch and reverb.
                    const speed = spaceOnly
                      ? 1
                      : touchedRef.current
                        ? settings.speed
                        : preset.settings.speed;
                    setSettings({ ...preset.settings, speed });
                    setPresetId(preset.id);
                    if (result) setStatus(strings.statusAgain);
                  }}
                />
                <span className="chip-name">{preset.label}</span>
                <span className="chip-value">
                  {preset.settings.speed}× · {signedSt(preset.settings.pitch)} st
                </span>
              </label>
            ))}
          </div>
          <div className="sliders">
            <div className="slider">
              <label htmlFor="speed">
                <span>{strings.speedLabel}</span>
                <output htmlFor="speed" id="speed-out">
                  {settingsText(settings.speed)}
                </output>
              </label>
              <div className="sliderrow">
              <input
                id="speed"
                type="range"
                min={SPEED.min}
                max={SPEED.max}
                step={SPEED.step}
                value={settings.speed}
                onChange={(event) => changeSetting({ speed: Number(event.target.value) })}
              />
              <input
                className="num"
                type="number"
                min={SPEED.min}
                max={SPEED.max}
                step={SPEED.step}
                value={settings.speed}
                aria-label={strings.speedLabel}
                data-tool-input="speed"
                onChange={(event) => changeSetting({ speed: Number(event.target.value) })}
              />
              </div>
            </div>
            <div className="slider">
              <label htmlFor="pitch">
                <span>{strings.pitchLabel}</span>
                <output htmlFor="pitch" id="pitch-out">
                  {signedSt(settings.pitch)} st
                </output>
              </label>
              <div className="sliderrow">
              <input
                id="pitch"
                type="range"
                min={PITCH.min}
                max={PITCH.max}
                step={PITCH.step}
                value={settings.pitch}
                onChange={(event) => changeSetting({ pitch: Number(event.target.value) })}
              />
              <input
                className="num"
                type="number"
                min={PITCH.min}
                max={PITCH.max}
                step={PITCH.step}
                value={settings.pitch}
                aria-label={strings.pitchLabel}
                data-tool-input="pitch"
                onChange={(event) =>
                  changeSetting({
                    pitch: Math.min(PITCH.max, Math.max(PITCH.min, Number(event.target.value))),
                  })
                }
              />
              </div>
            </div>
            <div className="slider">
              <label htmlFor="reverb">
                <span>{strings.reverbLabel}</span>
                <output htmlFor="reverb" id="reverb-out">
                  {settings.reverb}%
                </output>
              </label>
              <div className="sliderrow">
              <input
                id="reverb"
                type="range"
                min={REVERB.min}
                max={REVERB.max}
                step={REVERB.step}
                value={settings.reverb}
                onChange={(event) => changeSetting({ reverb: Number(event.target.value) })}
              />
              <input
                className="num"
                type="number"
                min={REVERB.min}
                max={REVERB.max}
                step={REVERB.step}
                value={settings.reverb}
                aria-label={strings.reverbLabel}
                data-tool-input="reverb"
                onChange={(event) =>
                  changeSetting({
                    reverb: Math.min(REVERB.max, Math.max(REVERB.min, Number(event.target.value))),
                  })
                }
              />
              </div>
            </div>
          </div>
        </div>
      </details>

      <div className="go">
        <button
          type="button"
          className="start"
          onClick={() => {
            run().catch(() => setError(strings.errorRender));
          }}
          aria-disabled={ready ? "false" : "true"}
          aria-busy={phase === "working" ? "true" : "false"}
          data-tool-primary=""
          data-jtbd-action=""
        >
          {phase === "working" ? workingLabel : prompt}
        </button>
        {phase === "working" ? (
          <div
            className="progress"
            role="progressbar"
            aria-label={strings.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="tool-error" role="alert" data-tool-status>
          {error === strings.errorNoSong ? "Pick a song first." : error}
        </p>
      ) : null}

      {countdown !== null ? (
        <p className="status" role="status">
          Exporting in {countdown}…
        </p>
      ) : null}

      {limitHit ? (
        <LimitCard
          variant={VARIANT}
          offer={PRO_OFFER}
          title={limitHit === "length_limit" ? strings.limitTooLong : strings.limitReached}
          limit={
            limitHit === "length_limit"
              ? { free: FREE_MINUTES, paid: 30, unit: "minute" }
              : { free: MONTHLY_EXPORTS, paid: 100, unit: "export" }
          }
          freeLabel="Free"
          paidLabel="Pro"
          unlimitedLabel="Unlimited"
          formatValue={(value) => (limitHit === "length_limit" ? `${value} min` : `${value}/month`)}
          workaround={strings.limitReached}
        />
      ) : null}

      <p
        className={result ? "status" : "status result-empty"}
        data-state={result ? undefined : "empty"}
        role="status"
        aria-live="polite"
      >
        {status === strings.statusLoaded
          ? `Ready. Press ${prompt} to render this song in this tab.`
          : status === strings.statusAgain
            ? `Settings changed. Press ${prompt} to render the new version.`
            : status}
      </p>

      {result ? (
        <section className="result" data-tool-output="" data-state="result" aria-label={strings.resultRuntime}>
          <div className="result-head">
            <div className="result-figure">
              <p className="label">{strings.resultRuntime}</p>
              <p className="runtime">{formatClock(result.seconds)}</p>
            </div>
            <div className="result-figure">
              <p className="label">{strings.resultSettingsLabel}</p>
              <p className="used">{describeSettings(result.settings)}</p>
            </div>
          </div>
          <div className="wave" role="img" aria-label={strings.waveformLabel}>
            {result.peaks.map((peak, index) => (
              <span key={index} style={{ height: `${Math.round(peak * 100)}%` }} />
            ))}
            <span className="playhead" style={{ left: `${playhead}%` }} />
          </div>
          <div className="transport">
            <button
              type="button"
              className="play"
              onClick={() => void togglePlay()}
              aria-label={playing ? strings.pause : strings.play}
              data-tool-play=""
              data-play-toggle=""
            >
              <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
              {playing ? strings.pause : strings.play}
            </button>
            <input
              className="seek"
              type="range"
              min={0}
              max={Math.max(0.1, result.seconds)}
              step={0.01}
              value={Math.min(position, result.seconds)}
              aria-label={strings.seek}
              data-tool-input="seek"
              onChange={(event) => void seekTo(Number(event.target.value))}
              onPointerDown={() => setDragging(true)}
              onPointerUp={() => setDragging(false)}
            />
            <span className="clock" aria-hidden={dragging ? "true" : undefined}>
              {formatClock(position)}
            </span>
            <button
              type="button"
              className="export"
              onClick={() => void exportWav()}
              aria-label={`${strings.exportWav} — save this track as a WAV file`}
              data-tool-export=""
              aria-describedby="export-duration-note"
            >
              {strings.exportWav}
            </button>
          </div>
          <p id="export-duration-note" className="file-meta result-file">
            Export limits apply to the finished track. Free allows up to {FREE_MINUTES} minutes, Pro 30 minutes.
          </p>
          <p className="file-meta result-file">
            {strings.resultFile} · {formatBytes(wavBytes)} · {formatClock(result.seconds)}
            {exported ? ` · ${strings.statusExported}` : ""}
          </p>
        </section>
      ) : null}

      {/* The result moment: the visitor has just heard the value, so this is where the
          entry offer lands — one strong card, the intro price only (owner, orq_r8m9495425). */}
      {result ? (
        <OfferCard
          moment="result"
          variant={VARIANT}
          offer={PRO_OFFER}
          title="Your track is ready. Pro gives you 100 of these a month."
          bullets={["3 exports a month on Free — 100 on Pro", "30-minute tracks (Free stops at 10)", "24-bit WAV plus MP3, and 50 saved presets"]}
        />
      ) : null}

      {exported && result ? (
        <OfferCard
          moment="export"
          variant={VARIANT}
          offer={PRO_OFFER}
          title="Your WAV is saved. Pro gives you 100 of these a month."
          bullets={["3 exports a month on Free — 100 on Pro", "30-minute tracks (Free stops at 10)", "24-bit WAV plus MP3, and 50 saved presets"]}
        />
      ) : null}
    </div>
  );
}