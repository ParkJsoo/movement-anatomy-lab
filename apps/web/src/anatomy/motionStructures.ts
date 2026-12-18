import { areas, displayName, type Surface } from './atlas';
import { alternativeName, findSurfaces, indexSurfaces, hamstrings, quadriceps } from './atlasSearch';
import type { MotionEntry } from './fullBody/types';

type Name = Omit<Surface,'fit'>;
declare const __ATLAS_NAMES__: Name[];
export const surfaceIndex = indexSurfaces(__ATLAS_NAMES__);

// A root includes its named heads/parts, never an incidental substring.
// The order is for observation, not a ranking of muscle activity.
export function structureRank(motion:MotionEntry, item:Pick<Surface,'label'>) {
  return motion.structures.indexOf(item.label.split(' ')[0]);
}

export function forStructure(motions:readonly MotionEntry[], item:Name) {
  return motions.filter(m=>structureRank(m,item)>=0)
    .sort((a,b)=>structureRank(a,item)-structureRank(b,item));
}

export const motionUrl = (id:string,structure?:string) =>
  '/?motion='+encodeURIComponent(id)+(structure ? '&structure='+encodeURIComponent(structure) : '');

const compact = (s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s·-]/g,'');
const regionTerms = new Set(areas.flatMap(a=>[a.id,a.label,...a.label.split('·')]).map(compact));

function description(items:Name[]) {
  const first = items[0];
  if (items.length===1) return displayName(first);
  const root = first.label.split(' ')[0];
  const roots = new Set(items.map(item=>item.label.split(' ')[0]));
  const name = roots.size>1 && [...roots].every(r=>hamstrings.includes(r)) ? '햄스트링' :
    roots.size>1 && [...roots].every(r=>quadriceps.includes(r)) ? '대퇴사두근' :
    items.every(item=>item.label===first.label) ? first.label :
    items.every(item=>item.label.split(' ')[0]===root) ? root : '관련 구조';
  return displayName({side:items.every(s=>s.side===first.side) ? first.side : '',label:name});
}

// Only known IDs travel in the link, not arbitrary user search text.
export function observation(motion:MotionEntry, params:URLSearchParams, items:Surface[], pair:readonly MotionEntry[] = []) {
  const groups = params.getAll('observe');
  if (groups.length!==1 || params.has('structure') || params.has('view')) return;
  const ids = groups[0].split(',');
  if (ids.length<2 || ids.length>items.length || new Set(ids).size!==ids.length) return;
  const matches = items.filter(s=>ids.includes(s.id) &&
    (structureRank(motion,s)>=0 || pair.some(other=>structureRank(other,s)>=0)));
  if (matches.length===ids.length) return {ids,label:description(matches)};
}

export function structureLinks(motions:readonly MotionEntry[], query:string) {
  const term = compact(query);
  if (term.length<2 || regionTerms.has(term) || /^(왼쪽?|오른쪽?|좌측|우측|left|right)$/.test(term)) return [];
  const matches = findSurfaces(surfaceIndex,query).map(row=>row.item);
  const exactMatches = matches.filter(item=>{
    const root = item.label.split(' ')[0];
    return [root,alternativeName(root),item.label,alternativeName(item.label)].some(name=>compact(name)===term);
  });
  const structures = exactMatches.length ? exactMatches : matches;
  const links = [];
  for (const motion of motions) {
    const {id,label,boneView:view} = motion;
    if (view?.terms.some(name=>compact(name).startsWith(term))) {
      links.push({id,label,area:view.area,detail:view.label,exact:view.terms.some(name=>compact(name)===term),
        href:motionUrl(id)+'&view='+encodeURIComponent(view.id),sceneOnly:true,rank:0});
      continue;
    }
    const extra = motion.additionalStructures ? findSurfaces(indexSurfaces([...motion.additionalStructures]),query) : [];
    const items = [...structures,...extra.map(row=>row.item)].filter(item=>structureRank(motion,item)>=0);
    if (!items.length) continue;
    const detail = description(items);
    const exact = [detail,alternativeName(detail)].some(name=>compact(name)===term);
    const href = items.length===1 ? motionUrl(id,items[0].id) :
      motionUrl(id)+'&observe='+items.map(s=>encodeURIComponent(s.id)).join(',');
    links.push({id,label,detail,area:items[0].area,href,exact,sceneOnly:!!extra.length,
      rank:Math.min(...items.map(item=>structureRank(motion,item)))});
  }
  return links.sort((a,b)=>a.rank-b.rank);
}
