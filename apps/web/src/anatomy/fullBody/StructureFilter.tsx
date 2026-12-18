import { useMemo, useState } from 'react';
import { displayName, type Surface } from '../atlas';
import { findSurfaces } from '../atlasSearch';

export type VisibilityFilter = {ids:ReadonlySet<string>; mode:'only'|'hide'};
export function matchesFilter(filter:VisibilityFilter, id:string) {
  return filter.ids.has(id)===(filter.mode==='only');
}

const tabs = ['전체','근육','뼈','선택'] as const;
type Tab = typeof tabs[number];
type Props = {
  index:{item:Surface;alternative:string;terms:string[]}[];
  initialQuery:string;
  initial:readonly string[];
  apply:(value:VisibilityFilter)=>void;
};

export function StructureFilter({index,initial,initialQuery,apply}:Props) {
  const [checked,setChecked] = useState(()=>new Set(initial));
  const [tab,setTab] = useState<Tab>('전체');
  const [query,setQuery] = useState(initialQuery);
  const matches = useMemo(()=>query.trim()?findSurfaces(index,query):index,[index,query]);
  const rows = matches.filter(({item})=>tab==='전체' || (tab==='선택' ? checked.has(item.id)
    : item.layer===(tab==='근육'?'muscle':'bone')));
  const count = checked.size;
  const all = rows.length>0 && rows.every(({item})=>checked.has(item.id));
  function toggle(ids:string[],add:boolean) {
    const next = new Set(checked);
    for (const id of ids) {
      if (add) next.add(id);
      else next.delete(id);
    }
    setChecked(next);
  }
  return <div className="fb-filter">
    <div className="fb-tabs" role="group" aria-label="목록 필터">
      {tabs.map(name=><button key={name} aria-pressed={name===tab}
        onClick={()=>{setTab(name);setQuery('');}}>{name}{name==='선택' && ' '+count}</button>)}
    </div>
    <input type="search" aria-label="필터 구조 검색" placeholder="근육이나 뼈 검색"
      value={query} onChange={event=>setQuery(event.target.value)}/>
    <div className="fb-bulk">
      <button disabled={!rows.length} onClick={()=>toggle(rows.map(row=>row.item.id),!all)}>
        {all?'결과 선택 해제':'결과 모두 선택'} · {rows.length}
      </button>
      <button disabled={!count} onClick={()=>setChecked(new Set())}>선택 초기화</button>
    </div>
    <div className="body-list" key={tab+query}>
      {rows.map(({item,alternative})=><label key={item.id}>
        <input type="checkbox" checked={checked.has(item.id)} onChange={event=>toggle([item.id],event.target.checked)}/>
        <span>{displayName(item)}</span><small>{alternative}</small>
      </label>)}
      {!rows.length && <p>{tab==='선택' && !count?'선택한 구조가 없습니다.':'일치하는 구조가 없습니다.'}</p>}
    </div>
    <div className="fb-apply">
      <button disabled={!count || count===index.length} onClick={()=>apply({mode:'hide',ids:checked})}>선택 숨기기</button>
      <button disabled={!count} onClick={()=>apply({mode:'only',ids:checked})}>선택만 보기</button>
    </div>
  </div>;
}
