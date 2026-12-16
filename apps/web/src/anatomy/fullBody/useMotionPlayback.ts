import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

export function useMotionPlayback(ready: boolean, durationMs:number) {
  const [phase, setPhase] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [motion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)'));
  const autoplay = useRef(true);
  const playing = ready && running;

  const pause = useCallback(() => {
    autoplay.current = false;
    setRunning(false);
  }, []);
  const seek = useCallback((value: number) => {
    pause();
    if (Number.isFinite(value)) setPhase(Math.max(0, Math.min(1, value)));
  }, [pause]);
  const toggle = useCallback(() => {
    if (ready && !document.hidden) setRunning(value => !value);
  }, [ready]);
  const toggleSpeed = useCallback(() => setSpeed(value => value === 1 ? 0.5 : 1), []);

  useEffect(() => {
    if (!ready) setRunning(false);
    else if (autoplay.current) {
      autoplay.current = false;
      setRunning(!document.hidden && !motion?.matches);
    }
  }, [ready, motion]);

  useEffect(() => {
    const interrupt = () => { if (document.hidden || motion?.matches) pause(); };
    document.addEventListener('visibilitychange', interrupt);
    motion?.addEventListener?.('change', interrupt);
    return () => {
      document.removeEventListener('visibilitychange', interrupt);
      motion?.removeEventListener?.('change', interrupt);
    };
  }, [motion, pause]);

  const advance = useEffectEvent((elapsed: number) => {
    const delta = elapsed * speed / durationMs;
    setPhase(value => (value + delta) % 1);
  });
  useLayoutEffect(() => {
    if (!playing) return;
    let previous: number | undefined;
    let request: number;
    const tick = (now: number) => {
      if (previous !== undefined) advance(now - previous);
      previous = now;
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [playing]);

  return { phase, playing, toggle, pause, seek, speed, toggleSpeed };
}
