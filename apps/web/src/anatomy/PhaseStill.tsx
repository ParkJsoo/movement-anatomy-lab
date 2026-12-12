import { StillImage } from './StillImage';
import { useEffect, useState } from 'react';
import type { MotionClip } from './motion';

export function PhaseStill({ clip, phase, label }: { clip: MotionClip; phase: number; label: string }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!clip.loadStill) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    clip.loadStill(phase, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(data);
      setSrc(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [clip, phase]);

  if (!clip.loadStill || failed) return <p>이 단계의 정적 그림을 표시할 수 없습니다.</p>;
  return src ? <StillImage src={src} alt={label + ' 단계의 대표 자세'}
    caption={label + ' 단계의 정적 그림입니다. 세부 프레임·시점·표시층·구조 선택은 반영되지 않습니다.'} />
    : <p>단계 그림을 확인하는 중…</p>;
}
