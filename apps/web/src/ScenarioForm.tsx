import { Plus, Trash2, X } from 'lucide-react';
import type { Scenario } from './types';
import { conditionName } from './Chart';

const fields = [
  ['tau_on_s', '상승 시간상수', 's', 5, 180],
  ['tau_off_s', '하강 시간상수', 's', 5, 240],
  ['baseline_l_min', '기준값', 'L/min', 0.1, 1],
  ['amplitude_l_min', '목표 증가량', 'L/min', 0, 4],
  ['duration_s', '전체 관찰시간', 's', 30, 900],
  ['sample_interval_s', '표본 간격', 's', 0.1, 5],
] as const;
const value = (v: number) => Number.isFinite(v) ? v : '';
export function ScenarioForm({ scenario, index, onChange, onRemove }: { scenario: Scenario; index: number; onChange: (s: Scenario) => void; onRemove?: () => void }) {
  const changeEvent = (i: number, key: 'at_s' | 'load', next: number) => onChange({ ...scenario, events: scenario.events.map((e, n) => n === i ? { ...e, [key]: next } : e) });
  return <fieldset className={`scenario condition-${index}`}><legend className="sr-only">{conditionName(index)} 가상 조건</legend>
    <div className="parameter-grid">{fields.map(([key, label, unit, min, max]) => <label key={key}>{label}<span className="number-with-unit"><input aria-label={`${conditionName(index)} ${label}`} type="number" min={min} max={max} step="any" required value={value(scenario[key])} onChange={e => onChange({ ...scenario, [key]: e.currentTarget.valueAsNumber })} /><span>{unit}</span></span><small>{min}–{max}</small></label>)}</div>
    <p className="parameter-hint">시간상수가 클수록 목표에 천천히 가까워집니다.</p>
    <div className="section-label"><h3>부하 전환</h3><span>{scenario.events.length}/16</span></div>
    <div className="event-head"><span>시각 <small>s</small></span><span>가상 부하 <small>0–1</small></span></div>
    {scenario.events.map((event, i) => <div className="event-row" key={i}>
      <input aria-label={`${conditionName(index)} 전환 ${i + 1} 시각`} type="number" min="0" max={scenario.duration_s} step="any" required readOnly={i === 0} value={value(event.at_s)} onChange={e => changeEvent(i, 'at_s', e.currentTarget.valueAsNumber)} />
      <input aria-label={`${conditionName(index)} 전환 ${i + 1} 부하`} type="number" min="0" max="1" step="any" required value={value(event.load)} onChange={e => changeEvent(i, 'load', e.currentTarget.valueAsNumber)} />
      <button type="button" className="icon-button" aria-label={`${conditionName(index)} 전환 ${i + 1} 삭제`} disabled={i === 0} onClick={() => onChange({ ...scenario, events: scenario.events.filter((_, n) => n !== i) })}><X size={15} aria-hidden="true" /></button>
    </div>)}
    <button type="button" className="text-button" disabled={scenario.events.length >= 16} onClick={() => onChange({ ...scenario, events: [...scenario.events, { at_s: Math.min(scenario.duration_s, scenario.events.at(-1)!.at_s + 30), load: 0 }] })}><Plus size={14} aria-hidden="true" /> 전환 추가</button>
    <p className="helper">첫 시각은 0초. 이후 시각은 오름차순으로 입력하세요.</p>
    {onRemove && <button type="button" className="text-button remove-condition" onClick={onRemove}><Trash2 size={14} aria-hidden="true" /> 비교 조건 삭제</button>}
  </fieldset>;
}
