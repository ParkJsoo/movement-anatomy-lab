import { useId } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { actions, difference, examplePair, loadRole, loads, phases,
  type Action, type Condition, type Example, type Pair } from './jointLoad';
import type { Part } from './wristParts';
import './loadComparison.css';

const roleText={
  concentric:['움직임 만들기','단축성','짧아지며 부하에 맞서 움직여요.'],
  eccentric:['속도 조절','신장성','늘어나며 너무 빨리 움직이지 않게 버텨요.'],
  isometric:['각도 지키기','등척성 과제','관절이 돌아가지 않게 버텨요.'],
  unknown:['판단 보류','부하 상쇄','외부에서 돌리는 효과가 서로 상쇄돼요.'],
};
const examples:Record<Example,string>={motion:'운동 상태',direction:'부하 방향',size:'부하 크기'};
const keys=<K extends string>(data:Record<K,string>)=>Object.keys(data) as K[];

export function LoadSummary({pair,open}:{pair:Pair; open:()=>void}) {
  const id=useId();
  return <button className="load-summary" onClick={open} aria-label="두 조건 자세히 보기" aria-describedby={id+'0 '+id+'1'}>
    {pair.map((value,i)=>{
      const {required,task}=loadRole(value,undefined);
      return <span key={i} id={id+i}>{i+1} · {required ? actions[required]+' '+roleText[task][1] : '판단 보류'}</span>;
    })}
  </button>;
}

function Case({index,value,onChange,selected,choose}:{
  index:number; value:Condition; onChange:(value:Condition)=>void;
  selected:Action|null|undefined; choose:(action:Action)=>void;
}) {
  const name='조건 '+index;
  const {required,task,relation}=loadRole(value,selected);
  const [title,kind,description]=roleText[task];
  return <section className="load-case" aria-label={name}>
    <h4>{name}</h4>
    <label>외부 부하
      <select aria-label={name+' 외부 부하'} value={value.load}
        onChange={e=>onChange({...value,load:e.currentTarget.value as Condition['load']})}>
        {keys(loads).map(k=><option key={k} value={k}>{loads[k]}</option>)}
      </select>
    </label>
    <label>운동 상태
      <select aria-label={name+' 운동 상태'} value={value.phase}
        onChange={e=>onChange({...value,phase:e.currentTarget.value as Condition['phase']})}>
        {keys(phases).map(k=><option key={k} value={k}>{phases[k]}</option>)}
      </select>
    </label>
    <div className="load-result" aria-live="polite">
      <small>{required ? '부하에 맞서는 쪽' : '근육군 미정'}</small>
      <strong>{required ? actions[required] : '판단 보류'}</strong>
      <b>{required ? title : kind}</b>
      {required && <span>{kind}</span>}
      <p>{description}</p>
      {relation==='supports' && <em>선택 근육이 도울 수 있어요</em>}
      {relation==='opposes' && <em>선택 근육은 반대쪽에 속해요</em>}
    </div>
    {required && relation!=='supports' &&
      <button onClick={()=>choose(required)}>{actions[required]} 보기</button>}
  </section>;
}

interface Props {
  pair:Pair; setPair:(pair:Pair)=>void; part?:Part; parts:Part[]; pick:(id:string)=>void;
  joint:string; poseLabel:string; linked:boolean;
}
export function LoadComparison({pair,setPair,part,parts,pick,joint,poseLabel,linked}:Props) {
  const selected=part?.[2];
  function choose(action:Action) {
    const candidate=parts.find(([, ,a])=>a===action);
    if (candidate) pick(candidate[0]);
  }
  return <section className="load-comparison" aria-label="같은 자세에서 부하 비교">
    <h3>같은 자세, 다른 역할</h3>
    <p className="load-observed">모형 · {poseLabel}</p>
    <p>{linked?'현재 손목 각도를 고정하고 팔꿈치만 비교해요. ':''}외부 부하가 관절을 어느 쪽으로 돌리는지, 그때 어떻게 움직이는지 골라 보세요.</p>
    <div className="load-examples" role="group" aria-label="비교 예시">
      {keys(examples).map(key=>{
        const preset=examplePair(key,selected);
        const active=pair.every((v,i)=>v.load===preset[i].load && v.phase===preset[i].phase);
        return <button key={key} aria-pressed={active} onClick={()=>setPair(preset)}>{examples[key]}</button>;
      })}
    </div>
    <div className="load-cases">
      <Case index={1} selected={selected} value={pair[0]} choose={choose} onChange={next=>setPair([next,pair[1]])}/>
      <Case index={2} selected={selected} value={pair[1]} choose={choose} onChange={next=>setPair([pair[0],next])}/>
    </div>
    <p className="load-difference" aria-live="polite"><ArrowLeftRight size={16} aria-hidden/>{difference(pair)}</p>
    <p>{!part ? '근육을 고르면 두 조건에서의 역할도 보여요.' : selected ? '반대편 근육도 함께 힘을 낼 수 있어요.' : '뼈를 선택했어요. 근육을 고르면 두 조건에서의 역할도 보여요.'} 색은 선택 표시예요. 근력이나 근활성도를 측정하지 않아요.</p>
    <details>
      <summary>가정과 근거 살펴보기</summary>
      <p>{joint==='팔꿈치'?'예를 들어 덤벨 무게가 팔꿈치를 펴는 방향으로 작용할 때는 들어 올리거나 천천히 내려도 굽힘근 쪽이 대응해요.':'예를 들어 손바닥을 위로 두고 아래팔을 수평으로 받친 상태에서 손에 든 무게가 손목을 펴려 할 때 굽힘근 쪽이 대응해요.'}</p>
      <p>외부 부하는 중력과 장비 등이 관절을 돌리는 효과를 합친 값이에요. ‘강’은 같은 방향으로 더 큰 회전 부하를 뜻해요. 실제 장비 무게를 계산하지 않아요.</p>
      <p>다른 관절은 고정하고, 이 각도에서 멈춰 있거나 천천히 일정한 속도로 움직인다고 가정해요. 가속과 수동 조직의 영향은 생략해요. 모형의 끝 자세에서는 해당 각도에 이르거나 떠나는 구간을 뜻해요. 근육이 내는 순 회전 효과는 외부 부하와 반대예요.</p>
      <p>운동 상태는 직접 선택한 가정이에요. 끄는 방향이나 멈춘 모양만으로 정하지 않아요. 단축성·신장성은 근육과 힘줄을 한 단위로 본 설명이에요. 근섬유 길이 변화는 다를 수 있어요.</p>
      <p>신경계는 동원하는 운동 단위와 신호 빈도를 바꿔 힘을 조절해요. 이 모형으로 실제 동원량이나 개별 근육의 힘을 알 수 없어요.</p>
      <a href="https://openstax.org/books/college-physics-2e/pages/9-6-forces-and-torques-in-muscles-and-joints" target="_blank" rel="noreferrer">관절의 회전 평형 · OpenStax ↗</a>
      <a href="https://openstax.org/books/anatomy-and-physiology-2e/pages/10-4-nervous-system-control-of-muscle-tension" target="_blank" rel="noreferrer">근육의 작용과 동원 · OpenStax ↗</a>
      <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC1357215/" target="_blank" rel="noreferrer">근력 추정의 한계 · Buchanan 외 ↗</a>
    </details>
  </section>;
}
