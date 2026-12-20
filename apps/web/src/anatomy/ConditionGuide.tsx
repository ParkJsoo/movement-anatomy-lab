import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, Columns2, Rotate3D, RotateCcw, Tag, ZoomIn, ZoomOut } from 'lucide-react';
import { AtlasView } from './AtlasView';
import { areas, atlasPath, focusFor, type Surface } from './atlas';
import { conditions, directConditionFor, stages, type Condition } from './conditions';
import { MotionPlayback } from './MotionPlayback';
import './conditionGuide.css';

export function ConditionLinks({ area, selected, leave }: { area: string; selected: string | null; leave: () => void }) {
  const direct = directConditionFor(selected);
  const list = conditions.filter(item => area === 'all' || item.area === area || item === direct);
  if (!list.length) return null;
  return <><hr /><h2>부상과 증상 살펴보기</h2>
    {list.map(item => <a className="atlas-link" key={item.id} onClick={leave} href={atlasPath+'?condition='+item.id}>
      {item.title} {item === direct && <span>· 선택한 근육의 어깨 부착부 </span>}<span>· {item.location.split(' · ')[0]} →</span>
    </a>)}</>;
}

const titles = ['위치','관련 구조','변화 예시'];
type Props = {
  topic: Condition;
  returnToMap?: boolean;
  close?: () => void;
  related?: Condition[];
  choose?: (topic: Condition) => void;
};

export function ConditionGuide({ topic, returnToMap, close, related = conditions, choose }: Props) {
  const [frame,setFrame] = useState(0);
  const [playing,setPlaying] = useState(false);
  const [ready,setReady] = useState(false);
  const [view,setView] = useState(0);
  const [compare,setCompare] = useState(false);
  const [label,setLabel] = useState(true);
  const [highlight,setHighlight] = useState('');
  const [adjust,setAdjust] = useState<{action: 'in' | 'out' | 'turn'}>();
  const { step, zoom, change } = stages(frame);
  const area = areas.find(a => a.id === topic.area)!;
  function seek(f: number) { setPlaying(false); setFrame(f); }
  function loaded(items: Surface[]) {
    setHighlight(items.find(s => s.id === topic.highlight)?.label ?? '');
    setReady(true);
  }
  return <div className="condition-guide">
    <div className="guide-heading">
      {close ? <button onClick={close}><ArrowLeft size={17}/>운동으로 돌아가기</button> :
        returnToMap ? <button onClick={() => history.back()}><ArrowLeft size={17}/>상세 지도로 돌아가기</button> :
        <a href={atlasPath+'?area='+area.id}><ArrowLeft size={16}/>{area.label} 지도</a>}
      <h1>{topic.title}</h1>
      {related.length > 1 && <label>주제
        <select aria-label="부상과 증상 주제" value={topic.id} onChange={event => {
          const next = related.find(item => item.id === event.target.value);
          if (!next) return;
          if (choose) choose(next);
          else location.assign(atlasPath+'?condition='+next.id);
        }}>
          {related.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>}
    </div>
    <div className="guide-layout">
      <section className="condition-panel" aria-label="부상 모형">
        <div className="guide-actions">
          <button className="compare-toggle" disabled={!ready} aria-pressed={compare}
            onClick={() => { setPlaying(false); setCompare(!compare); }}>
            <Columns2 size={17}/>정상과 비교
          </button>
          <div className="guide-tools">
            <button disabled={!ready} aria-pressed={label} onClick={() => setLabel(!label)} aria-label="모형 이름 표시" title="모형 이름 표시"><Tag/></button>
            <button disabled={!ready} onClick={() => setAdjust({action:'turn'})} aria-label="모형 돌리기" title="45도 회전"><Rotate3D/></button>
            <button disabled={!ready} onClick={() => setAdjust({action:'out'})} aria-label="모형 축소" title="축소"><ZoomOut/></button>
            <button disabled={!ready} onClick={() => setAdjust({action:'in'})} aria-label="모형 확대" title="확대"><ZoomIn/></button>
            <button disabled={!ready} aria-label="각도 복원" title="각도 복원" onClick={() => { setPlaying(false); setView(view+1); }}><RotateCcw/></button>
          </div>
        </div>
        <div className={'guide-surface' + (compare ? ' guide-split' : '')}>
          {compare && <div className="guide-tags"><span>정상 예시</span><span>{titles[step]}</span></div>}
          <AtlasView resetView={view} focus={focusFor(topic.area,false)} visible={new Set(topic.structures)}
            split={compare} labels={label} adjust={adjust} selected={topic.highlight} condition={topic} frame={frame}
            onSelect={() => {}} onLoad={loaded}
            onFailure={() => { setPlaying(false); setReady(false); setCompare(false); }} />
        </div>
        <div className="guide-legend">
          {(topic.id !== 'cuff' || zoom > 0) && <span>{topic.overlay} · 설명 모형</span>}
          {ready && highlight && !(zoom === 1 && topic.hide?.includes(topic.highlight)) && <span className="guide-highlight">{highlight}</span>}
        </div>
        <div className="guide-steps" role="group" aria-label="설명 단계">{titles.map((title,i) =>
          <button key={title} aria-pressed={step === i} onClick={() => seek([0,52,120][i])}>
            <span aria-hidden="true">0{i+1}</span>{title}
          </button>)}</div>
        <div className="guide-caption">
          {compare && change > 0 ? <div className="guide-difference">
            <p><b>정상 예시</b>{topic.contrast[0]}</p><p><b>변화 예시</b>{topic.contrast[1]}</p>
          </div> : <p>{topic.steps[step]}{compare && ' 지금은 양쪽이 같습니다. 차이를 보려면 ‘변화 예시’를 누르세요.'}</p>}
        </div>
        {ready && <MotionPlayback frame={frame} frameCount={121} fps={18} phase={titles[step]}
          comparing={false} playing={playing} setPlaying={setPlaying} setFrame={setFrame} />}
      </section>
      <aside className="guide-reading">
        <div className="guide-location"><span>{topic.area === 'lower-back' ? '허리' : '오른쪽'} · 관찰 위치</span>
          <h2>{topic.location}</h2></div>
        <h3>어떤 변화인가요?</h3><p>{topic.mechanism}</p>
        <h3>나타날 수 있는 증상</h3><p>{topic.symptom}</p>
        <p className="condition-note">비슷한 증상은 다른 원인으로도 나타납니다. 이 운동이 손상을 일으켰다고 판단하거나 증상만으로 진단할 수 없습니다.</p>
        <details className="guide-help"><summary>모형 읽는 법과 출처</summary>
          <p>위치와 관련 구조를 먼저 보고, 한 가지 변화를 확대해 살펴봅니다. 정상 예시는 변화 전 기준 모형입니다. 변화의 크기와 속도는 설명용입니다.</p>
          <p>{topic.steps[2]}</p>
          <a href={topic.source} target="_blank" rel="noreferrer">{topic.id === 'patellar' ? '클리블랜드 클리닉' : '미국정형외과학회'} 안내 <ArrowUpRight size={15}/></a>
          {topic.study && <a href={topic.study} target="_blank" rel="noreferrer">관련 문헌 <ArrowUpRight size={15}/></a>}
        </details>
      </aside>
    </div>
  </div>;
}
