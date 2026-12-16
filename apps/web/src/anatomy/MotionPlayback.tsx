import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';

interface Props {
  frame: number;
  frameCount: number;
  fps: number;
  phase: string;
  steps?: {label:string; frame:number}[];
  comparing: boolean;
  ready?: boolean;
  playing: boolean;
  setFrame: (next: number) => void;
  setPlaying: (next: boolean) => void;
}

export function MotionPlayback({ frame, frameCount, fps, phase, steps, comparing, ready = true, playing, setFrame, setPlaying }: Props) {
  const [slow, setSlow] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const last = frameCount - 1;
  const currentFrame = useEffectEvent(() => frame);
  const seek = (next: number) => {
    setPlaying(false);
    setFrame(next);
  };

  useEffect(() => {
    if (!playing || reduced) return;
    // A phase still cannot follow the other pane frame by frame. Keep manual
    // seeking available, and wait for an explicit restart after recovery.
    if (!ready) {
      setPlaying(false);
      return;
    }
    // Re-anchor on speed or loop changes, without restarting on each rendered pose.
    const start = currentFrame();
    let origin: number | undefined;
    let animation: number;
    const tick = (now: number) => {
      origin ??= now;
      const next = start + Math.floor((now - origin) * fps * (slow ? 0.5 : 1) / 1000);
      setFrame(repeat ? next % frameCount : Math.min(last, next));
      if (repeat || next < last) animation = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [playing, reduced, ready, slow, repeat, frameCount, fps, last, setFrame, setPlaying]);

  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, [setPlaying]);

  const position = `${phase} · ${frame + 1} / ${frameCount} 프레임`;
  return <>
    <div className="motion-controls motion-options" role="group" aria-label="관찰용 재생 설정">
      <button aria-pressed={slow} disabled={reduced} onClick={() => setSlow(!slow)}>
        {slow && <span aria-hidden="true">✓ </span>}느리게 · 0.5배
      </button>
      <button aria-pressed={repeat} disabled={reduced} onClick={() => setRepeat(!repeat)}>
        {repeat && <span aria-hidden="true">✓ </span>}반복
      </button>
      <button aria-pressed={reduced} onClick={() => { setPlaying(false); setReduced(!reduced); }}>
        {reduced && <span aria-hidden="true">✓ </span>}동작 줄이기
      </button>
      {comparing && <span>같은 단계로 맞춰 재생합니다.</span>}
      {reduced && <span>단계나 프레임을 직접 선택하세요.</span>}
    </div>
    <div className="motion-controls motion-playback" role="group" aria-label="재생과 시점">
      <button disabled={reduced || !ready} onClick={() => {
        if (!playing && frame === last) setFrame(0);
        setPlaying(!playing);
      }}>{playing ? '정지' : '재생'}</button>
      <button className="motion-nudge" aria-label="이전 프레임" onClick={() => seek(frame - 1)} disabled={frame === 0}><ChevronLeft size={20} aria-hidden="true"/><span>이전 프레임</span></button>
      <button className="motion-nudge" aria-label="다음 프레임" onClick={() => seek(frame + 1)} disabled={frame === last}><span>다음 프레임</span><ChevronRight size={20} aria-hidden="true"/></button>
      {steps && <label className="phase-jump">단계 이동
        <select aria-label="단계 이동" value={steps.some(step=>step.frame===frame) ? frame : ''}
          onKeyDown={event => {
            if (event.altKey || event.metaKey || event.ctrlKey || !['ArrowDown','ArrowUp'].includes(event.key)) return;
            event.preventDefault();
            const next = event.key==='ArrowDown' ? steps.find(step=>step.frame>frame)
              : [...steps].reverse().find(step=>step.frame<frame);
            if (next) seek(next.frame);
          }}
          onChange={event => seek(Number(event.target.value))}>
          <option value="" disabled>선택</option>
          {steps.map(step=><option key={step.frame} value={step.frame}>{step.label}</option>)}
        </select>
      </label>}
      <label className="motion-scrub">
        <span>{position}</span>
        <input type="range" min={0} max={last} value={frame} aria-label="재생 위치"
          aria-valuetext={position} onChange={event => seek(Number(event.target.value))} />
      </label>
    </div>
  </>;
}
