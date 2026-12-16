import { useMemo, useState, type ReactNode } from 'react';
import { ArrowUpRight, ChevronRight, Minus, Plus, RotateCcw } from 'lucide-react';
import { AtlasView } from './AtlasView';
import { areas, atlasPath, displayName, focusFor, type Surface } from './atlas';
import { BODY_GROUPS, STATIC_SURFACES, type BodyAreaId } from './bodyAreas';
import { conditions } from './conditions';
import './atlas.css';

type Area = typeof areas[number];
interface Props {
  options: Area[];
  area: Area;
  choose: (id:BodyAreaId)=>void;
  chosen?:string;
  bones:boolean;
  inspect:(id:string,bones:boolean)=>void;
  children: ReactNode;
}

export function AreaExplorer({options,area,choose,chosen,bones,inspect,children}:Props) {
  const [items,load] = useState<Surface[]>([]);
  const [zoom,setZoom] = useState(0);
  const [view,reset] = useState(0);
  const local = items.filter(item=>item.area===area.id);
  const selected = items.find(item=>item.id===chosen);
  const left = selected?.side==='left';
  const focus = useMemo(()=>focusFor(area.id,left),[area.id,left,view]);
  const visible = useMemo(()=>new Set(items.filter(item=>!bones || item.layer==='bone')
    .map(item=>item.id)),[items,bones]);
  const display = useMemo(()=>selected ? {hidden:[],faded:items.filter(item=>item.id!==selected.id).map(item=>item.id)} : undefined,
    [items,selected]);
  const groups = BODY_GROUPS.map(group=>({...group,areas:options.filter(a=>group.areas.some(b=>b.id===a.id))}))
    .filter(group=>group.areas.length);
  const topics = conditions.filter(c=>c.area===area.id);
  const surface = STATIC_SURFACES[area.id];
  function pick(id:string) {
    inspect(id,bones && (!id || items.some(item=>item.id===id && item.layer==='bone')));
  }
  return <div className="area-browser">
    <nav aria-label="전신 부위" className="area-menu">
      {groups.map(g=><div key={g.id}>
        <h3>{g.label}</h3>
        {g.areas.map(a=><button key={a.id} aria-pressed={area.id===a.id} onClick={()=>choose(a.id)}>
          {a.label}{area.id===a.id && <ChevronRight size={16} aria-hidden/>}
        </button>)}
      </div>)}
    </nav>
    <section className="area-model" aria-label={area.label+' 3D'}>
      <header>
        <h2>{area.label}</h2>
        <select aria-label="부위 선택" value={area.id} onChange={e=>choose(e.target.value as BodyAreaId)}>
          {groups.map(g=><optgroup key={g.id} label={g.label}>
            {g.areas.map(a=><option value={a.id} key={a.id}>{a.label}</option>)}
          </optgroup>)}
        </select>
        <button aria-pressed={bones} onClick={()=>inspect('',!bones)}>뼈만</button>
        <button aria-label="시점 복원" title="시점 복원" onClick={()=>reset(v=>v+1)}><RotateCcw size={18}/></button>
      </header>
      <div className="area-viewport">
        <AtlasView focus={focus} visible={visible} display={display} selected={selected?.id ?? null}
          zoomStep={zoom} onLoad={load} onSelect={item=>pick(item.id)}/>
        <div className="area-zoom">
          <button aria-label="확대" title="확대" onClick={()=>setZoom(n=>n+1)}><Plus size={18}/></button>
          <button aria-label="축소" title="축소" onClick={()=>setZoom(n=>n-1)}><Minus size={18}/></button>
        </div>
      </div>
      <div className="area-inspect">
        <select aria-label="구조 선택" value={selected?.id ?? ''} onChange={e=>pick(e.target.value)}>
          <option value="">구조 선택{local.length ? ' · '+local.length : ''}</option>
          {selected && selected.area!==area.id && <option value={selected.id}>{displayName(selected)}</option>}
          {local.map(item=><option key={item.id} value={item.id}>{displayName(item)}</option>)}
        </select>
        <a href={atlasPath+(selected?'?structure='+encodeURIComponent(selected.id):'?area='+area.id)}>
          상세 지도 <ArrowUpRight size={16} aria-hidden/>
        </a>
      </div>
      {surface && <a className="area-detail" href={'/anatomy?area='+area.id}>{surface.label} <ChevronRight size={16} aria-hidden/></a>}
    </section>
    <div className="area-links">
      {children}
      {!!topics.length && <section className="injury-results"><h2>부상과 증상</h2>
        {topics.map(c=><a key={c.id} href={atlasPath+'?condition='+c.id}>{c.title}<ChevronRight size={16} aria-hidden/></a>)}
      </section>}
    </div>
  </div>;
}
