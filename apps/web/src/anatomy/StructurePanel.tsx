import { MuscleAttachment } from './MuscleAttachment';
import type { Display } from './surfaceDisplay';
import { DisplayControls } from './DisplayControls';
import { MOTION_LAYERS, type MotionLayer, type MotionStructure, type Study } from './motion';

interface Props {
  display: Display; change: (next: Display) => void;
  atlasId?: string | null; leave?: () => void;
  study: Study; phase: number; structures: MotionStructure[]; selection?: MotionStructure;
  layers: MotionLayer[]; isolated: boolean;
  pick: (id: string) => void; clear: () => void; seek: (index: number) => void;
  zoom?: (ids: string[]) => void; isolate: () => void; toggleLayer: (layer: MotionLayer) => void;
  reset: () => void;
  bonesOnly?: () => void;
}

export function StructurePanel({ display, change, atlasId, leave, study, phase, structures, selection, layers, isolated,
  pick, clear, seek, zoom, isolate, toggleLayer, reset, bonesOnly }: Props) {
  const groups = (['superficial','deep','tendons','bones','ligaments','discs','cartilage'] as const)
    .map(layer => ({ layer, items: structures.filter(s => s.layer === layer) })).filter(g => g.items.length);
  const muscles = structures.filter(s => s.layer === 'superficial' || s.layer === 'deep');
  const step = study.phases[phase];
  const note = step.structureNotes?.find(n => n.structureId === selection?.id);
  const alternatives = study.phases.flatMap((p,i) => p.structureNotes?.some(n => n.structureId === selection?.id) ? [i] : []);
  return <section className="motion-structures" aria-label="이 장면의 구조">
    <div className="room-selection">
      <label>구조 찾기<select aria-label="구조 찾기" value={selection?.id ?? ''} onChange={e => e.target.value ? pick(e.target.value) : clear()}>
        <option value="">전체 구조 {structures.length}개</option>
        {groups.map(({layer,items}) => <optgroup key={layer} label={MOTION_LAYERS[layer]}>
          {items.map(s => <option value={s.id} key={s.id}>{s.name}{display.hidden.includes(s.id) ? ' · 숨김' : display.faded.includes(s.id) ? ' · 반투명' : ''}</option>)}
        </optgroup>)}
      </select></label>
    </div>
    <DisplayControls selection={selection?.id} display={display} change={change} />
    {selection ? <div className="motion-structure-note" aria-label="선택 구조 설명" role="region" aria-live="polite">
      <small>{MOTION_LAYERS[selection.layer]} · {step.label}</small>
      <h3>{selection.name}</h3>
      {atlasId && <a className="structure-map" onClick={leave}
        href={'/anatomy/atlas?' + new URLSearchParams({structure:atlasId})}>전신에서 위치 보기 →</a>}
      {note ? <>
        <p>{note.observation}</p><p>{note.anatomy}</p>
        <a href={note.reference.url} target="_blank" rel="noreferrer">{note.reference.label} ↗</a>
      </> : alternatives.length ? <>
        <p>이 구조의 설명이 있는 구간으로 이동하세요.</p>
        <div className="motion-controls">{alternatives.map(i => <button key={i}
          onClick={() => seek(i)}>{study.phases[i].label} 설명</button>)}</div>
      </> : <p>이 구조는 단계별 설명이 없습니다.</p>}
      {(selection.layer === 'deep' || selection.layer === 'superficial') &&
        <MuscleAttachment id={atlasId} motion={selection} />}
      <div className="motion-controls">
        <button disabled={!zoom} onClick={() => zoom?.([selection.id])}>선택 구조 확대</button>
        <button aria-pressed={isolated} onClick={isolate}>선택만 보기</button>
        <button onClick={clear}>선택 해제</button>
      </div>
    </div> : <>
      {muscles.length > 0 ? <div className="scene-muscles">
        <h2>모형에 포함된 근육</h2>
        <div className="motion-controls">{muscles.map(s => <button key={s.id}
          onClick={() => pick(s.id)}>{s.name}</button>)}</div>
      </div> : <p>이 장면에는 근육이 표시되지 않습니다.</p>}
      <p className="structure-hint">모형이나 목록에서 구조를 고르면 움직임이 멈춥니다.</p>
    </>}
    <fieldset><legend>표시층</legend>{groups.map(({layer}) => <label key={layer}><input type="checkbox"
      checked={layers.includes(layer)} onChange={() => toggleLayer(layer)} />{MOTION_LAYERS[layer]}</label>)}</fieldset>
    <div className="motion-controls">
      {bonesOnly && groups.some(g=>g.layer==='bones') && <button onClick={bonesOnly}>뼈만 보기</button>}
      <button onClick={reset}>전체 구조 보기</button>
      <small>청록색은 선택한 구조입니다.</small>
    </div>
    {study.comparison && <p className="structure-limit">{study.comparison.limitation}</p>}
  </section>;
}
