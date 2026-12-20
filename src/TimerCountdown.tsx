import { useEffect, useRef, useState } from 'react';
import { useSavedSetting } from './mario/settings.ts';
import './TimerCountdown.css';

const PRESETS = [1, 3, 5, 10] as const;
const isCountdownSeconds = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0;

/** Preparation only: callers reveal the board and start their stopwatch on Go. */
export default function TimerCountdown({ ready, onGo, label = 'Start Timer', autoStart = false }: {
  ready: boolean; onGo: () => void; label?: string; autoStart?: boolean;
}) {
  const [seconds, setSeconds] = useSavedSetting('countdown-seconds', 3, isCountdownSeconds);
  const [custom, setCustom] = useState(!PRESETS.includes(seconds as typeof PRESETS[number]));
  const [customText, setCustomText] = useState(String(seconds));
  const [count, setCount] = useState<number | null>(null);
  const pending = useRef<number[]>([]);
  const callback = useRef(onGo);
  callback.current = onGo;
  const cancel = () => {
    pending.current.forEach(window.clearTimeout);
    pending.current = [];
  };
  useEffect(() => {
    if (ready) { cancel(); setCount(null); }
    return cancel;
  }, [ready]);
  useEffect(() => {
    if (count !== 0) return;
    const timeout = window.setTimeout(() => setCount(null), 750);
    return () => window.clearTimeout(timeout);
  }, [count]);
  const start = () => {
    if (pending.current.length || !ready || !isCountdownSeconds(seconds)) return;
    setCount(seconds);
    const schedule = (remaining: number) => {
      const timeout = window.setTimeout(() => {
        pending.current = pending.current.filter(id => id !== timeout);
        if (remaining === 1) {
          setCount(0);
          callback.current();
        } else {
          setCount(remaining - 1);
          schedule(remaining - 1);
        }
      }, 1000);
      pending.current.push(timeout);
    };
    schedule(seconds);
  };
  useEffect(() => { if (ready && autoStart) start(); }, [ready, autoStart, seconds]);
  return <>
    <div className={`timer-countdown${count === null ? ' timer-countdown-idle' : count === 0 ? ' timer-countdown-go' : ''}`} role="status" aria-live="assertive" aria-atomic="true">
      {count !== null && <><span className="timer-countdown-caption">{count ? 'Get ready!' : 'Timer started'}</span><strong>{count || 'Go!'}</strong></>}
    </div>
    {ready && count === null && <fieldset className="countdown-options">
      <legend>Countdown</legend>
      <div className="countdown-buttons" role="group" aria-label="Countdown duration">
        {PRESETS.map(option => <button key={option} type="button" className={`round-btn ${!custom && seconds === option ? 'selected' : ''}`} aria-pressed={!custom && seconds === option} onClick={() => { setCustom(false); setSeconds(option); }}>{option}s</button>)}
        <button type="button" className={`round-btn ${custom ? 'selected' : ''}`} aria-pressed={custom} onClick={() => {
          setCustom(true);
          const value = Number(customText);
          if (isCountdownSeconds(value)) setSeconds(value);
        }}>Custom</button>
      </div>
      {custom && <label className="countdown-custom">
        Custom seconds
        <input type="number" min="1" step="1" inputMode="numeric" value={customText}
          aria-invalid={custom && !isCountdownSeconds(Number(customText))}
          onChange={event => {
            const text = event.target.value;
            setCustomText(text);
            const value = Number(text);
            if (isCountdownSeconds(value)) setSeconds(value);
          }} />
      </label>}
    </fieldset>}
    {ready && (count === null
      ? <button className="start-btn" onClick={start} disabled={custom && !isCountdownSeconds(Number(customText))}>{label}</button>
      : <button className="back-btn" onClick={() => { cancel(); setCount(null); }}>Cancel countdown</button>)}
  </>;
}
