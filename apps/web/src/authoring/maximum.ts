import type { Mesh } from 'three';
import { phaseAt } from '../anatomy/fullBody/cycle';
import { depths, inspector, type Trace } from './audit';
import { mm } from './balance';
import { influence, type Patch } from './patch';
import { fineGrid } from './sequence';
import type { reshape } from './shape';

type Report=ReturnType<typeof reshape>;
type Maximum={id:string;other:string;depth:number;mm:number};

export function maximum(traces:Trace[]) {
  let best:Maximum|undefined;
  for (const t of traces) {
    if (t.kind!=='muscle' || !t.other) continue;
    for (const [i,r] of t.after.entries()) {
      if (mm(r)>(best?.mm??0)) best={id:t.id,other:t.other,depth:depths[i],mm:mm(r)};
    }
  }
  return best;
}

// Check every eligible muscle pair, including neighbours outside the
// editable set. Only measurements involving a moved surface can change.
export function movementMaximum(r:Report,atlas:Mesh[],extra:Patch[]) {
  const ids=new Set(r.traces.filter(t=>t.kind==='volume').map(t=>t.id));
  const scan=(patches:Patch[])=>inspector(r.exercise,atlas,r.radii,patches,{ids,grid:fineGrid});
  const base=scan(r.patches),next=scan([...r.patches,...extra]);
  const pairs=base.checks.flatMap((c,i)=>c.kind==='muscle'?[{c,after:next.checks[i]}]:[]);
  let before:Maximum|undefined,after:Maximum|undefined;
  try {
    for (const depth of fineGrid) {
      const active=new Set(extra.filter(p=>influence(p,depth)).map(p=>p.id));
      for (const {model,surfaces} of active.size?[base,next]:[base]) {
        model.apply(phaseAt(depth,0));
        for (const s of surfaces) s.update();
      }
      for (const {c,after:trial} of pairs) {
        const {id,other}=c;
        if (!other || trial.id!==id || trial.other!==other || trial.kind!==c.kind) throw Error('Inconsistent muscle scan');
        const a=mm(c.read()),b=active.has(id)||active.has(other)?mm(trial.read()):a;
        if (a>(before?.mm??0)) before={id,other,depth,mm:a};
        if (b>(after?.mm??0)) after={id,other,depth,mm:b};
      }
    }
    return {before,after,pairs:pairs.length};
  } finally {
    base.model.dispose();
    next.model.dispose();
  }
}
