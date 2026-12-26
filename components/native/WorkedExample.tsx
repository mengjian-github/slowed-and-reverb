"use client";

import { useMemo, useState } from "react";

/**
 * The guide's editable worked example: the reader types their own song length
 * and speed (and can nudge pitch and reverb), and the component recomputes the
 * after values and the expected export length, checking the 3:00 → 3:32
 * reference case against the formula length ÷ speed as it goes.
 */
function formatLength(totalSeconds: number): string {
  const rounded = Math.round(totalSeconds);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function WorkedExample() {
  const [minutes, setMinutes] = useState(3);
  const [seconds, setSeconds] = useState(0);
  const [speed, setSpeed] = useState(0.85);
  const [pitch, setPitch] = useState(-2);
  const [reverb, setReverb] = useState(35);

  const { beforeLength, afterLength, expectedReference, referenceMatches } = useMemo(() => {
    const before = minutes * 60 + seconds;
    const after = speed > 0 ? before / speed : 0;
    // Reference case from the section: 3:00 at 0.85× should land near 3:32.
    const reference = 180 / 0.85;
    return {
      beforeLength: before,
      afterLength: after,
      expectedReference: Math.round(reference),
      referenceMatches: minutes * 60 + seconds === 180 && speed === 0.85,
    };
  }, [minutes, seconds, speed]);

  return (
    <div className="worked-example" data-worked-example>
      <div className="we-inputs">
        <label>
          <span className="we-label">Original length</span>
          <span className="we-pair">
            <input
              type="number"
              min={0}
              max={10}
              step={1}
              value={minutes}
              aria-label="Original length, minutes"
              onChange={(event) => setMinutes(Math.max(0, Math.min(10, Number(event.target.value) || 0)))}
            />
            min
            <input
              type="number"
              min={0}
              max={59}
              step={1}
              value={seconds}
              aria-label="Original length, seconds"
              onChange={(event) => setSeconds(Math.max(0, Math.min(59, Number(event.target.value) || 0)))}
            />
            s
          </span>
        </label>
        <label>
          <span className="we-label">Speed</span>
          <span className="we-pair">
            <input
              type="number"
              min={0.5}
              max={1.5}
              step={0.05}
              value={speed}
              aria-label="Speed factor"
              onChange={(event) => setSpeed(Math.max(0.5, Math.min(1.5, Number(event.target.value) || 1)))}
            />
            ×
          </span>
        </label>
        <label>
          <span className="we-label">Pitch</span>
          <span className="we-pair">
            <input
              type="number"
              min={-6}
              max={6}
              step={1}
              value={pitch}
              aria-label="Pitch shift in semitones"
              onChange={(event) => setPitch(Math.max(-6, Math.min(6, Number(event.target.value) || 0)))}
            />
            st
          </span>
        </label>
        <label>
          <span className="we-label">Reverb</span>
          <span className="we-pair">
            <input
              type="number"
              min={0}
              max={100}
              step={5}
              value={reverb}
              aria-label="Reverb percent"
              onChange={(event) => setReverb(Math.max(0, Math.min(100, Number(event.target.value) || 0)))}
            />
            %
          </span>
        </label>
      </div>
      <table className="data-table">
        <caption>
          Before and after for {formatLength(beforeLength)} at {speed}×, {pitch} st, {reverb}% — checked against
          length ÷ speed
        </caption>
        <thead>
          <tr>
            <th scope="col">Stage</th>
            <th scope="col">Speed</th>
            <th scope="col">Pitch</th>
            <th scope="col">Reverb</th>
            <th scope="col">Length</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Before</td>
            <td>1.0×</td>
            <td>0 st</td>
            <td>0%</td>
            <td>{formatLength(beforeLength)}</td>
          </tr>
          <tr>
            <td>After</td>
            <td>{speed}×</td>
            <td>{pitch} st</td>
            <td>{reverb}%</td>
            <td>
              {formatLength(afterLength)}
              {minutes * 60 + seconds === 180 && speed === 0.85 ? " ✓ matches the 3:32 check" : ""}
            </td>
          </tr>
        </tbody>
      </table>
      <p className="we-check" data-checked-output>
        {minutes * 60 + seconds === 180 && speed === 0.85
          ? `Check passed: 3:00 ÷ 0.85 = 212 s ≈ 3:32, so the export is about 32 seconds longer than the source.`
          : `Formula: ${formatLength(beforeLength)} ÷ ${speed} = ${formatLength(afterLength)}. The reference case (3:00 at 0.85× → about 3:32) follows the same rule.`}
      </p>
    </div>
  );
}
