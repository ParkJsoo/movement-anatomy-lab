import type { Surface } from './atlas';
import { modes, type Group, type Depth, type DepthMode } from './muscleDepth';

interface Props {
  group: Group; depth: Depth; selected: string;
  change: (next: Depth, target?: Surface) => void;
  close: () => void;
}

export function DepthControls({group,depth,selected,change,close}: Props) {
  const side = depth.left ? group.left : group.right;
  return <section className="depth-controls" aria-label="근육 깊이 비교">
    <div className="atlas-row">
      <button aria-pressed={!depth.left} onClick={() => change({...depth,left:false})}>오른쪽</button>
      <button aria-pressed={depth.left} onClick={() => change({...depth,left:true})}>왼쪽</button>
      <button onClick={close}>주변 구조 보기</button>
    </div>
    <div className="atlas-row">
      {(Object.keys(modes) as DepthMode[]).map(mode => <button key={mode}
        aria-pressed={depth.mode === mode} onClick={() => change({...depth,mode})}>{modes[mode]}</button>)}
    </div>
    <p>{group.description}</p>
    {(['outer','inner'] as const).map(layer => <div className="atlas-row" key={layer}>
      <strong>{layer === 'outer' ? '겉' : '속'}</strong>
      {side[layer].map(item => <button key={item.id} aria-pressed={selected === item.id}
        onClick={() => change({...depth,mode:depth.mode === 'both' || depth.mode === 'fade' ? depth.mode : layer},item)}>
        {item.label}
      </button>)}
    </div>)}
    <details><summary>비교 범위와 근거</summary>
      <p>같은 쪽의 일부 근육만 남겨 상대적인 깊이를 보여 줍니다. 중간에 있는 다른 구조는 생략했습니다.</p>
      {group.sources.map(ref => <a key={ref.url} href={ref.url} target="_blank" rel="noreferrer">{ref.label} ↗</a>)}
    </details>
  </section>;
}
