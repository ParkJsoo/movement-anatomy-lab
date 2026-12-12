import { useState } from 'react';
import { AtlasView } from './AtlasView';
import { areas, atlasPath, focusFor } from './atlas';
import { conditions, stages, type Condition } from './conditions';
import { MotionPlayback } from './MotionPlayback';

export function ConditionLinks({ area }: { area: string }) {
  const list = conditions.filter(item => area === 'all' || area === item.area);
  if (!list.length) return null;
  return <><hr /><h2>부상과 증상 살펴보기</h2>
    {list.map(item => <a className="atlas-link" key={item.id} href={atlasPath+'?condition='+item.id}>
      {item.title} <span>· {item.location.split(' · ')[0]} →</span>
    </a>)}</>;
}

const legend: Record<string,string> = {
  tennis: '청록색은 짧은노쪽손목폄근입니다.',
  golf: '청록색은 노쪽손목굽힘근, 붉은색은 원엎침근 위팔갈래입니다.',
  carpal: '청록색은 굽힘근지지띠, 붉은색은 굽힘힘줄입니다.',
  slap: '청록색은 위팔두갈래근 긴갈래입니다.',
};
const titles = ['위치','관련 구조','변화 예시'];
export function ConditionGuide({ topic }: { topic: Condition }) {
  const [frame,setFrame] = useState(0);
  const [playing,setPlaying] = useState(false);
  const [ready,setReady] = useState(false);
  const [view,setView] = useState(0);
  const { step } = stages(frame);
  const area = areas.find(a => a.id === topic.area)!;
  return <>
    <div className="atlas-heading"><h1>{topic.title}</h1>
      <a href={atlasPath+'?area='+area.id}>← {area.label} 지도</a></div>
    <nav className="condition-list" aria-label="부상과 증상">
      {conditions.map(item => <a key={item.id} href={atlasPath+'?condition='+item.id}
        aria-current={topic === item ? 'page' : undefined}>{item.title}</a>)}
    </nav>
    <div className="atlas-grid">
      <section className="atlas-panel condition-panel">
        <h2>오른쪽 {topic.location}</h2>
        <AtlasView resetView={view} focus={focusFor(topic.area,false)} visible={new Set(topic.structures)}
          selected={topic.highlight} condition={topic} frame={frame} onSelect={() => {}} onLoad={() => setReady(true)}
          onFailure={() => { setPlaying(false); setReady(false); }} />
        <div className="atlas-row">{titles.map((title,i) => <button key={title} aria-pressed={step === i}
          onClick={() => { setPlaying(false); setFrame([0,52,120][i]); }}>{title}</button>)}
          <button onClick={() => { setPlaying(false); setView(view+1); }}>각도 복원</button>
        </div>
        <strong>{topic.steps[step]}</strong>
        {ready && <MotionPlayback frame={frame} frameCount={121} fps={18} phase={titles[step]}
          comparing={false} playing={playing} setPlaying={setPlaying} setFrame={setFrame} />}
        <p>{legend[topic.id]} 주황색은 설명을 위해 덧그린 {topic.id === 'slap' ? '관절와순' : topic.id === 'carpal' ? '정중신경' : '힘줄 섬유'}입니다. {ready && '멈춘 뒤 드래그해 돌려 보세요.'}</p>
      </section>
      <aside>
        <h2>어디에서 어떻게 생기나요?</h2>
        <p>{topic.mechanism}</p>
        <hr /><h2>나타날 수 있는 증상</h2>
        <p>{topic.symptom}</p>
        <p className="condition-note">비슷한 증상은 다른 원인으로도 나타납니다. 증상만으로 진단할 수 없습니다.</p>
        <hr /><h2>모형 읽는 법</h2>
        <p>위치에서 시작해 관련 구조를 확대하고, 가능한 변화 한 가지를 과장해 보여줍니다. 실제 손상 크기·진행 속도·근활성도는 표시하지 않습니다.</p>
        <a className="atlas-link" href={topic.source} target="_blank" rel="noreferrer">미국정형외과학회 안내 ↗</a>
        {topic.study && <a className="atlas-link" href={topic.study} target="_blank" rel="noreferrer">관련 문헌 ↗</a>}
      </aside>
    </div>
  </>;
}
