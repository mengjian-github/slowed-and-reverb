"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import { addReverb, encodeWav, formatLength, peaks, resamplePitch, timeStretch } from "@/lib/audio-render";
import { LimitCard, OfferCard, WaitCompare } from "@/components/Paywall";
import { ENTRY_OFFER, PLANS } from "@/lib/pricing";

type Status = "idle" | "decoding" | "ready" | "working" | "done" | "error";

type Preset = "slowed" | "daycore" | "spedup" | "nightcore" | "custom";

type Take = {
  url: string;
  blob: Blob;
  name: string;
  seconds: number;
  speed: number;
  pitch: number;
  reverb: number;
  size: number;
  wave: number[];
};

const PRESETS: Record<Exclude<Preset, "custom">, { speed: number; pitch: number; reverb: number; size: number }> = {
  slowed: { speed: 0.85, pitch: -2, reverb: 60, size: 2.4 },
  daycore: { speed: 0.8, pitch: 0, reverb: 45, size: 2 },
  spedup: { speed: 1.25, pitch: 4, reverb: 20, size: 1.2 },
  nightcore: { speed: 1.35, pitch: 6, reverb: 15, size: 1 },
};

type Tier = "free" | "pro" | "studio";

/** The contract's numbers for the visitor's plan: length, quality and the pause. */
function planFor(tier: Tier) {
  return PLANS.find((plan) => plan.id === tier) ?? PLANS[0];
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export default function SlowedReverbTool({ strings }: { strings: UiStrings }) {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sourceSeconds, setSourceSeconds] = useState(0);
  const [sourceWave, setSourceWave] = useState<number[]>([]);
  const [preset, setPreset] = useState<Preset>("slowed");
  const [speed, setSpeed] = useState(PRESETS.slowed.speed);
  const [pitch, setPitch] = useState(PRESETS.slowed.pitch);
  const [reverb, setReverb] = useState(PRESETS.slowed.reverb);
  const [size, setSize] = useState(PRESETS.slowed.size);
  const [stage, setStage] = useState("");
  const [percent, setPercent] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [stale, setStale] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [tier, setTier] = useState<Tier>("free");
  const [tooLong, setTooLong] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [dailyLimit, setDailyLimit] = useState<number | null>(null);
  // The time this render has taken so far, for the wait line's own estimate.
  const [elapsedSec, setElapsedSec] = useState(0);

  const bufferRef = useRef<AudioBuffer | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const startedAtRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const takeRef = useRef<Take | null>(null);

  const projectedSeconds = sourceSeconds > 0 ? sourceSeconds / speed : 0;
  const shownSeconds = take && !stale ? take.seconds : projectedSeconds;
  const shownWave = take && !stale ? take.wave : sourceWave;

  useEffect(() => {
    takeRef.current = take;
  }, [take]);

  // The visitor's plan decides the render's depth, the length it takes and the
  // free lane's pause. The free plan needs no account, so a lookup that fails
  // simply leaves the visitor on free.
  useEffect(() => {
    let alive = true;
    type Usage = { tier?: string; remaining?: number; daily_limit?: number };
    fetch("/api/export/usage", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? (res.json() as Promise<Usage>) : null))
      .then((data) => {
        if (!alive || !data) return;
        const id = data.tier;
        if (id === "pro" || id === "studio") setTier(id);
        if (typeof data.remaining === "number") setRemaining(data.remaining);
        if (typeof data.daily_limit === "number") setDailyLimit(data.daily_limit);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (takeRef.current) URL.revokeObjectURL(takeRef.current.url);
      ctxRef.current?.close().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (!take) return;
    setStale(take.speed !== speed || take.pitch !== pitch || take.reverb !== reverb || take.size !== size);
  }, [speed, pitch, reverb, size, take]);

  const applyPreset = (value: Preset) => {
    setPreset(value);
    if (value === "custom") return;
    const next = PRESETS[value];
    setSpeed(next.speed);
    setPitch(next.pitch);
    setReverb(next.reverb);
    setSize(next.size);
    setError(null);
  };

  const audioContext = useCallback(() => {
    if (!ctxRef.current) {
      const Ctor: typeof AudioContext =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new Ctor();
    }
    return ctxRef.current;
  }, []);

  const loadFile = useCallback(
    async (picked: File) => {
      setError(null);
      setStatus("decoding");
      setStage(strings.toolReading);
      setPercent(0);
      setPlaying(false);
      setCurrent(0);
      setSourceSeconds(0);
      setTooLong(false);
      setSourceWave([]);
      bufferRef.current = null;
      setTake((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return null;
      });
      try {
        const bytes = await picked.arrayBuffer();
        const ctx = audioContext();
        const decoded = await ctx.decodeAudioData(bytes);
        if (decoded.duration > planFor(tier).limits.trackMinutes * 60) {
          setFile(picked);
          setSourceSeconds(decoded.duration);
          setStatus("error");
          setTooLong(true);
          setError(formatMessage(strings.toolErrorTooLong, { length: formatLength(decoded.duration) }));
          return;
        }
        bufferRef.current = decoded;
        setFile(picked);
        setSourceSeconds(decoded.duration);
        setSourceWave(peaks(decoded, 96));
        setStatus("ready");
        setStage("");
      } catch {
        setFile(picked);
        setStatus("error");
        setError(strings.toolErrorDecode);
      }
    },
    [audioContext, strings, tier],
  );

  const render = useCallback(async () => {
    const buffer = bufferRef.current;
    if (!buffer || !file) {
      setStatus("error");
      setError(strings.toolErrorNoFile);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setStatus("working");
    setStage(strings.toolPreparing);
    setPercent(0);
    startedAtRef.current = Date.now();
    setElapsedSec(0);
    const started = startedAtRef.current;
    const plan = planFor(tier);
    try {
      // The free plan's three-second pause before a render starts; a paid plan
      // starts at once.
      const pauseMs = plan.limits.waitSeconds * 1000;
      while (Date.now() - started < pauseMs) {
        setPercent(Math.min(9, ((Date.now() - started) / (pauseMs || 1)) * 9));
        await sleep(120);
      }

      const ratio = Math.pow(2, pitch / 12);
      setStage(strings.toolStretchStage);
      const pitched = await resamplePitch(buffer, ratio);
      const stretched = await timeStretch(pitched, ratio / speed, async (progress) => {
        setPercent(10 + progress * 66);
        await sleep(0);
      });

      setStage(strings.toolReverbStage);
      setPercent(78);
      const reverbed = await addReverb(stretched.channelData, stretched.sampleRate, reverb, size);

      setStage(strings.toolEncodeStage);
      setPercent(92);
      const { blob } = encodeWav(reverbed, plan.limits.bitDepth);
      setPercent(100);

      const url = URL.createObjectURL(blob);
      const base = (file.name || "song").replace(/\.[^.]+$/, "");
      const next: Take = {
        url,
        blob,
        name: `${base}-slowed.wav`,
        seconds: reverbed.duration,
        speed,
        pitch,
        reverb,
        size,
        wave: peaks(reverbed, 96),
      };
      setTake((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return next;
      });
      setStale(false);
      setStatus("done");
      setStage(strings.toolReady);
      setPercent(100);
    } catch {
      setStatus("error");
      setError(strings.toolErrorGeneric);
    }
  }, [file, pitch, reverb, size, speed, strings, tier]);

  // The free plan gives ten exports a day; the count lives on the site's own
  // server, one row per visitor per day. A claim that cannot be stored never
  // stops the visitor's download.
  const claimExport = useCallback((seconds: number) => {
    fetch("/api/export/claim", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ seconds }),
    })
      .then((res) => (res.ok ? (res.json() as Promise<{ remaining?: number; daily_limit?: number }>) : null))
      .then((data) => {
        if (!data) return;
        if (typeof data.remaining === "number") setRemaining(data.remaining);
        if (typeof data.daily_limit === "number") setDailyLimit(data.daily_limit);
      })
      .catch(() => undefined);
  }, []);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }, []);

  const busy = status === "working" || status === "decoding";
  const hasSource = Boolean(file) && sourceSeconds > 0;
  const notReady = !hasSource;
  const cardRef = useRef<HTMLDivElement | null>(null);

  // The wait line's estimate is this job's own: the time it has taken so far,
  // projected from the progress the render reported.
  useEffect(() => {
    if (status !== "working") return;
    const timer = setInterval(() => setElapsedSec((Date.now() - startedAtRef.current) / 1000), 400);
    return () => clearInterval(timer);
  }, [status]);

  // On a phone the result lands below the fold: bring it into view the
  // moment it exists, without moving a desktop screen that already holds it.
  useEffect(() => {
    if (!take || typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 900px)").matches) return;
    cardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [take]);

  const rendered = useMemo(() => (take ? take.wave : []), [take]);
  const waveBars = take && !stale ? rendered : sourceWave;

  return (
    <section
      className="console"
      id="tool"
      aria-labelledby="console-title"
      data-capability="slowed-reverb-render"
      data-operation="render"
      data-state={
        status === "done"
          ? "success"
          : status === "error"
            ? "error"
            : status === "working" || status === "decoding"
              ? "working"
              : "idle"
      }
    >
      <div className="console-head">
        <h2 id="console-title" className="console-title">
          {strings.toolTitle}
        </h2>
        {file && status === "done" ? <p className="console-note">{strings.toolFreeLine}</p> : null}
      </div>

      <div className="file-row">
        <input
          ref={inputRef}
          id="song-source"
          className="file-input"
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
          data-tool-input="source"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) void loadFile(picked);
          }}
        />
        <label
          htmlFor="song-source"
          className={`file-drop${file ? " is-loaded" : ""}`}
          data-dropzone
          onDragOver={(event) => {
            event.preventDefault();
            event.currentTarget.classList.add("is-over");
          }}
          onDragLeave={(event) => event.currentTarget.classList.remove("is-over")}
          onDrop={(event) => {
            event.preventDefault();
            event.currentTarget.classList.remove("is-over");
            const dropped = event.dataTransfer.files?.[0];
            if (dropped) void loadFile(dropped);
          }}
        >
          <span className="file-drop-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4" />
              <path d="M7 9l5-5 5 5" />
              <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
          </span>
          <span className="file-drop-text">
            <strong>{file ? strings.toolDropReplace : strings.toolDropTitle}</strong>
            <span className="file-drop-hint">
              {status === "decoding" ? strings.toolReading : file ? file.name : strings.toolDropHint}
            </span>
          </span>
          {hasSource ? <span className="file-length">{formatLength(sourceSeconds)}</span> : null}
        </label>
      </div>


      <div className="console-actions">
        <button
          type="button"
          className={`btn-primary render-btn${take ? " is-secondary" : ""}${notReady ? " is-not-ready" : ""}`}
          data-tool-primary
          data-jtbd-action
          data-not-ready={notReady ? "true" : undefined}
          aria-busy={busy ? "true" : undefined}
          onClick={() => {
            if (busy) return;
            if (notReady) {
              setStatus("error");
              setError(strings.toolErrorNoFile);
              inputRef.current?.focus();
              return;
            }
            void render();
          }}
        >
          {status === "working"
            ? strings.toolRendering
            : notReady
              ? strings.toolNeedSong
              : take
                ? strings.toolRenderAgain
                : strings.toolRender}
        </button>
        {status === "working" ? <p className="console-hint">{stage}</p> : null}
      </div>

      {error ? (
        <p className="tool-error" data-tool-error role="alert">
          {error}
        </p>
      ) : null}

      {status === "working" ? (
        <div className="progress-block">
          <div
            className="progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(percent)}
            aria-label={stage || strings.toolRendering}
          >
            <span style={{ width: `${Math.round(percent)}%` }} />
          </div>
          <p className="progress-line">
            {stage} · {Math.round(percent)}% {strings.toolProgressOf}
          </p>
          <p className="progress-hint">{strings.toolWaitLine}</p>
          {(() => {
            const pauseSeconds = planFor(tier).limits.waitSeconds;
            const estimate = percent >= 10 && elapsedSec > 0.5 ? elapsedSec / (percent / 100) : 0;
            if (tier !== "free" || !(estimate > pauseSeconds + 1)) return null;
            return (
              <WaitCompare
                offer={ENTRY_OFFER}
                title={strings.waitTitle}
                freeSeconds={estimate}
                paidSeconds={estimate - pauseSeconds}
                freeLabel={strings.waitFreeLabel}
                paidLabel={strings.waitPaidLabel}
                dismissLabel={strings.waitDismiss}
              />
            );
          })()}
        </div>
      ) : null}

      {hasSource && !take ? (
        <div className="take-card is-empty" data-tool-output>
          <div className="take-head">
            <div>
              <p className="take-label">{strings.toolNewLength}</p>
              <p className="take-length" data-tool-readout>
                {formatLength(projectedSeconds)}
              </p>
            </div>
            <dl className="take-meta">
              <div>
                <dt>{strings.toolSpeedShort}</dt>
                <dd>
                  {speed.toFixed(2)}
                  {strings.toolSpeedUnit}
                </dd>
              </div>
              <div>
                <dt>{strings.toolPitchShort}</dt>
                <dd>
                  {pitch > 0 ? `+${pitch}` : pitch}
                  {strings.toolPitchUnit}
                </dd>
              </div>
              <div>
                <dt>{strings.toolReverbShort}</dt>
                <dd>
                  {reverb}
                  {strings.toolReverbUnit}
                </dd>
              </div>
            </dl>
          </div>
          <Waveform values={waveBars} label={strings.toolSourceWaveAlt} />
          <p className="take-ready">{status === "decoding" ? strings.toolReading : stage || strings.toolRenderHint}</p>
        </div>
      ) : null}

      {take ? (
        <div className={`take-card${stale ? " is-stale" : ""}`} ref={cardRef} data-tool-output data-state={stale ? "stale" : "ready"}>
          <div className="take-head">
            <div>
              <p className="take-label">{strings.toolNewLength}</p>
              <p className="take-length" data-tool-readout>
                {formatLength(take.seconds)}
              </p>
            </div>
            <dl className="take-meta">
              <div>
                <dt>{strings.toolSpeedShort}</dt>
                <dd>
                  {take.speed.toFixed(2)}
                  {strings.toolSpeedUnit}
                </dd>
              </div>
              <div>
                <dt>{strings.toolPitchShort}</dt>
                <dd>
                  {take.pitch > 0 ? `+${take.pitch}` : take.pitch}
                  {strings.toolPitchUnit}
                </dd>
              </div>
              <div>
                <dt>{strings.toolReverbShort}</dt>
                <dd>
                  {take.reverb}
                  {strings.toolReverbUnit}
                </dd>
              </div>
            </dl>
          </div>

          <Waveform values={take.wave} label={strings.toolWaveformAlt} />

          <div className="transport">
            <button
              type="button"
              className="play-btn"
              onClick={() => void togglePlay()}
              aria-label={playing ? strings.toolPause : strings.toolPlay}
              data-playing={playing ? "true" : "false"}
            >
              {playing ? (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                  <path d="M7 4.5v15l13-7.5z" />
                </svg>
              )}
              <span>{playing ? strings.toolPause : strings.toolPlay}</span>
            </button>
            <div className="seek-row">
              <span className="time">{formatLength(current)}</span>
              <input
                className="seek"
                type="range"
                min={0}
                max={Math.max(0.1, take.seconds)}
                step={0.1}
                value={Math.min(current, take.seconds)}
                aria-label={strings.toolSeek}
                onChange={(event) => {
                  const audio = audioRef.current;
                  if (audio) audio.currentTime = Number(event.target.value);
                  setCurrent(Number(event.target.value));
                }}
              />
              <span className="time">{formatLength(take.seconds)}</span>
            </div>
          </div>

          <a
            className="btn-primary export-btn"
            href={take.url}
            download={take.name}
            data-tool-download
            onClick={() => claimExport(take.seconds)}
          >
            {strings.toolExport}
          </a>
          <p className="take-ready">{stale ? strings.toolStale : strings.toolReady}</p>
          {remaining !== null && remaining <= 0 ? (
            <LimitCard
              offer={ENTRY_OFFER}
              title={formatMessage(strings.limitExportTitle, {
                count: dailyLimit ?? planFor("free").limits.exportsPerDay,
              })}
              limit={{
                free: dailyLimit ?? planFor("free").limits.exportsPerDay,
                paid: planFor("pro").limits.exportsPerDay,
                unit: strings.limitExportUnit,
              }}
              freeLabel={planFor("free").name}
              paidLabel={planFor("pro").name}
              workaround={strings.limitExportWorkaround}
            />
          ) : null}

          <audio
            ref={audioRef}
            src={take.url}
            preload="auto"
            onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              setPlaying(false);
              setCurrent(0);
            }}
          />
        </div>
      ) : null}
      {take && !stale ? (
        <OfferCard
          moment="result"
          offer={ENTRY_OFFER}
          title={strings.resultOfferTitle}
          bullets={planFor("pro").entitlements.slice(0, 3)}
          workaround={strings.resultWorkaround}
        />
      ) : null}

      <div className="console-settings">
        <div className="field direction-field">
          <label className="field-label" htmlFor="preset">
            {strings.toolDirection}
          </label>
          <div className="select-wrap">
            <select
              id="preset"
              name="preset"
              className="select"
              data-tool-input="preset"
              value={preset}
              onChange={(event) => applyPreset(event.target.value as Preset)}
            >
              <option value="slowed">{strings.presetSlowed}</option>
              <option value="daycore">{strings.presetDaycore}</option>
              <option value="spedup">{strings.presetSpedup}</option>
              <option value="nightcore">{strings.presetNightcore}</option>
              <option value="custom">{strings.presetCustom}</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          className="more-options"
          aria-expanded={optionsOpen}
          aria-controls="tool-settings"
          onClick={() => setOptionsOpen((open) => !open)}
        >
          {optionsOpen ? strings.toolFewerOptions : strings.toolMoreOptions}
        </button>
        <div className={`sliders${optionsOpen ? " is-open" : ""}`} id="tool-settings" hidden={!optionsOpen}>
          <div className="slider">
            <label htmlFor="speed">
              {strings.toolSpeed}
              <output htmlFor="speed" className="slider-value">
                {speed.toFixed(2)}
                {strings.toolSpeedUnit}
              </output>
            </label>
            <input
              id="speed"
              name="speed"
              type="range"
              min={0.5}
              max={2}
              step={0.01}
              value={speed}
              data-tool-input="speed"
              onChange={(event) => {
                setPreset("custom");
                setSpeed(Number(event.target.value));
              }}
            />
          </div>
          <div className="slider">
            <label htmlFor="pitch">
              {strings.toolPitch}
              <output htmlFor="pitch" className="slider-value">
                {pitch > 0 ? `+${pitch}` : pitch}
                {strings.toolPitchUnit}
              </output>
            </label>
            <input
              id="pitch"
              name="pitch"
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={pitch}
              data-tool-input="pitch"
              onChange={(event) => {
                setPreset("custom");
                setPitch(Number(event.target.value));
              }}
            />
          </div>
          <div className="slider">
            <label htmlFor="reverb">
              {strings.toolReverb}
              <output htmlFor="reverb" className="slider-value">
                {reverb}
                {strings.toolReverbUnit}
              </output>
            </label>
            <input
              id="reverb"
              name="reverb"
              type="range"
              min={0}
              max={100}
              step={1}
              value={reverb}
              data-tool-input="reverb"
              onChange={(event) => {
                setPreset("custom");
                setReverb(Number(event.target.value));
              }}
            />
          </div>
          <div className="slider slider-secondary">
            <label htmlFor="size">
              {strings.toolSize}
              <output htmlFor="size" className="slider-value">
                {size.toFixed(1)}
                {strings.toolSizeUnit}
              </output>
            </label>
            <input
              id="size"
              name="size"
              type="range"
              min={0.4}
              max={4}
              step={0.1}
              value={size}
              data-tool-input="size"
              onChange={(event) => {
                setPreset("custom");
                setSize(Number(event.target.value));
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function Waveform({ values, label }: { values: number[]; label: string }) {
  const bars = values.length ? values : new Array(96).fill(0.02);
  return (
    <svg className="waveform" viewBox="0 0 96 32" preserveAspectRatio="none" role="img" aria-label={label}>
      {bars.map((value, index) => {
        const height = Math.max(0.6, value * 30);
        return <rect key={index} x={index + 0.15} y={(32 - height) / 2} width={0.7} height={height} rx={0.3} />;
      })}
    </svg>
  );
}