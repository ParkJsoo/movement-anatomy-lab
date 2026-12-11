import { useState } from 'react';
import type { SimulationResult } from './types';
import { conditionName } from './Chart';
const size = 12;
export function ResultsTable({ result }: { result: SimulationResult }) {
  const [condition, setCondition] = useState(0);
  const [page, setPage] = useState(0);
  const series = result.results[condition].series;
  const totalPages = Math.ceil(series.length / size);
  return <details className="table-panel"><summary>전체 수치 표 <span>모든 표본을 표로 보기</span></summary>
    <div className="table-controls"><label>표의 조건 <select value={condition} onChange={e => { setCondition(Number(e.target.value)); setPage(0); }}>{result.results.map((r, i) => <option key={r.scenario_id} value={i}>{conditionName(i)}</option>)}</select></label><span>전체 {series.length.toLocaleString()}개 표본</span></div>
    <div className="table-scroll"><table><caption>{conditionName(condition)} 계산 결과 · 시간 s / 산소섭취량 L/min</caption><thead><tr><th scope="col">시각 (s)</th><th scope="col">가상 부하</th><th scope="col">목표 (L/min)</th><th scope="col">계산값 (L/min)</th></tr></thead><tbody>{series.slice(page * size, (page + 1) * size).map(p => <tr key={p.time_s}><td>{p.time_s}</td><td>{p.load}</td><td>{p.target_l_min.toFixed(6)}</td><td>{p.vo2_l_min.toFixed(6)}</td></tr>)}</tbody></table></div>
    <nav className="pagination" aria-label="수치 표 페이지"><button disabled={page === 0} onClick={() => setPage(p => p - 1)}>이전</button><label>페이지 <input aria-label="수치 표 페이지" type="number" min="1" max={totalPages} value={page + 1} onChange={e => { const p = e.currentTarget.valueAsNumber; if (Number.isInteger(p) && p >= 1 && p <= totalPages) setPage(p - 1); }} /> / {totalPages}</label><button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>다음</button></nav>
  </details>;
}
