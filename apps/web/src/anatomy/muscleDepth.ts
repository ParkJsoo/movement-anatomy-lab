import data from './muscleDepth.json';
import type { Focus, Surface } from './atlas';
import type { Vec3 } from './content';

const sources = new Map(Object.entries(data.sources));
export const modes = { fade:'겉 반투명', inner:'속만', outer:'겉만', both:'겉과 속' };
export type DepthMode = keyof typeof modes;
export type Depth = { id:string; mode:DepthMode; left:boolean };

export function depthGroups(items: Surface[]) {
  const byId = new Map(items.map(s => [s.id,s]));
  return data.groups.flatMap(group => {
    const sides = (['right','left'] as const).map(side => {
      const outer = group.outer[side].map(id => byId.get(id)!);
      const inner = group.inner[side].map(id => byId.get(id)!);
      const all = [...outer,...inner];
      return {outer, inner, all, ready:all.every(item => item?.layer === 'muscle' && item.side === side)};
    });
    if (!sides.every(s => s.ready)) return [];
    return [{...group, right:sides[0], left:sides[1], sources:group.sourceIds.map(id => sources.get(id)!)}];
  });
}

export type Group = ReturnType<typeof depthGroups>[number];

export function depthView(groups: Group[], depth?: Depth) {
  if (!depth || typeof depth.left !== 'boolean' || !Object.hasOwn(modes,depth.mode)) return;
  const group = groups.find(g => g.id === depth.id);
  if (!group) return;
  const side = depth.left ? group.left : group.right;
  const visible = depth.mode === 'outer' || depth.mode === 'inner' ? side[depth.mode] : side.all;
  return {group, side, visible, faded:depth.mode === 'fade' ? side.outer.map(s => s.id) : []};
}

// Use the short plantar muscles for framing. The long flexors extend up the calf.
export function depthFocus(group: Group, left: boolean): Focus {
  const side = left ? group.left : group.right;
  const fit = group.view === 'sole' ? side.outer : side.all;
  const bounds = [0,1,2].map(i => [
    Math.min(...fit.map(s => s.fit.center[i] - s.fit.span/2)),
    Math.max(...fit.map(s => s.fit.center[i] + s.fit.span/2)),
  ]);
  const center = bounds.map(([lo,hi]) => (lo+hi)/2) as Vec3;
  const span = Math.max(...bounds.map(([lo,hi]) => hi-lo));
  const [x,y,z] = center;
  const position: Vec3 = group.view === 'sole' ? [x,y-3400,z+1] :
    group.view === 'lateral' ? [x+(left ? 3400 : -3400),y,z] : [x,y,z+(group.view === 'back' ? -3400 : 3400)];
  return {center, span, camera:{position,target:center,zoom:1}};
}
