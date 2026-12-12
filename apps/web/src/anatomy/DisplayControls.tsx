import { allSolid, type Display } from './surfaceDisplay';

interface Props {
  selection?: string;
  display: Display;
  change: (state: Display) => void;
}

export function DisplayControls({selection, display, change}: Props) {
  const {hidden, faded} = display;
  const translucent = !!selection && faded.includes(selection);
  const changed = hidden.length + faded.length;
  if (!selection && !changed) return null;
  return <div className="surface-display">
    {selection && <>
      <button aria-pressed={translucent} onClick={() => change({hidden,
        faded:translucent ? faded.filter(id => id !== selection) : [...faded, selection]})}>반투명</button>
      <button onClick={() => change({hidden:[...hidden, selection], faded:faded.filter(id => id !== selection)})}>이 구조 숨기기</button>
    </>}
    {!!changed && <button onClick={() => change(allSolid)}>개별 표시 복원 ({changed})</button>}
  </div>;
}
