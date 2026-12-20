import type { measure } from './audit';
import { regression } from './balance';
import { fits, type Patch } from './patch';

type Scan=ReturnType<typeof measure>['checks'];
export function failure(before:Scan,after:Scan,indices:number[][]) {
  for (const [j,c] of before.entries()) {
    const values=after[j].values;
    for (const group of indices) {
      const reason=regression({...c,before:[],after:group.map(i=>c.values[i])},group.map(i=>values[i]));
      if (reason) return {reason,id:c.id,other:c.other,kind:c.kind};
    }
  }
}

// The previous pass protects face totals. Find individual poses at
// which that aggregate would hide a local increase.
function increases(base:Scan,current:Scan,grid:number[]) {
  return base.flatMap(({id,other,kind,values},j)=>{
    if (kind!=='bone' && kind!=='muscle' && kind!=='fold') return [];
    return values.flatMap(({value},i)=>{
      const count=current[j].values[i].value;
      return count>value?[{id,other,kind,depth:grid[i],before:value,after:count}]:[];
    });
  });
}

export const extension=1/64;

// Only retune companions. The primary pair's 513 readings and its
// selected peak must remain valid. Each step strictly reduces the
// finite number of worse poses, without transferring any increase.
export function polish(base:Scan,initial:Scan,grid:number[],indices:number[][],previous:Patch[],extra:Patch[],
  scan:(patches:Patch[])=>Scan) {
  let current=initial, patches=extra;
  const start=increases(base,current,grid);
  let pending=start;
  const rounds:{id:string;before:number;after:number;patch:Patch}[]=[];
  const rejected:{id:string;reason:string}[]=[];
  while (pending.length) {
    const affected=patches.slice(1).filter(p=>pending.some(c=>c.id===p.id || c.other===p.id));
    const candidates=affected.flatMap(p=>{
      const original=extra.find(q=>q.id===p.id)!;
      return [1.5,1.25,2].flatMap(scale=>[extension,0].map(width=>({
        ...p,offsetMm:original.offsetMm*scale,
        start:Math.max(0,original.start-width),end:Math.min(1,original.end+width),
      }))).filter(q=>q.offsetMm<=1 && q.offsetMm>p.offsetMm && fits(q,previous));
    });
    let improved=false;
    for (const patch of candidates) {
      const trial=patches.map(p=>p.id===patch.id?patch:p);
      const next=scan(trial);
      const problem=failure(base,next,indices)??failure(current,next,indices);
      if (problem) {
        rejected.push({id:patch.id,reason:problem.reason});
        continue;
      }
      const remaining=increases(base,next,grid);
      if (remaining.length>=pending.length || remaining.some(c=>!pending.some(r=>
        c.kind===r.kind && c.id===r.id && c.other===r.other && c.depth===r.depth && c.after<=r.after))) {
        rejected.push({id:patch.id,reason:'no-pose-gain'});
        continue;
      }
      rounds.push({id:patch.id,before:pending.length,after:remaining.length,patch});
      patches=trial;
      current=next;
      pending=remaining;
      improved=true;
      break;
    }
    if (!improved) break;
  }
  return {patches,current,history:{start,rounds,rejected,pending,
    stop:pending.length?'no-improvement':'clear'}};
}
