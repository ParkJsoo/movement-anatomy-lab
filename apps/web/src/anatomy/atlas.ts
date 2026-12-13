import { BODY_GROUPS, type BodyAreaId } from './bodyAreas';
import type { Vec3 } from './content';

export const supplementIntegrity = 'sha256-DlILQlDfihp7mLY+Kqb/bImlMbtjy6eItuMgxyWRVag=';
export const atlasPath = '/anatomy/atlas';
export const areas = BODY_GROUPS.flatMap(group => group.areas.map(area => ({ ...area })));
export type Area = BodyAreaId | 'all';
export type Surface = { id: string; fit: Focus; label: string; en: string; area: BodyAreaId; side: 'left' | 'right' | ''; layer: 'muscle' | 'bone' | 'band' | 'disc' };
export type AtlasCamera = { position: Vec3; target: Vec3; zoom: number };
export type Focus = { center: Vec3; span: number; back?: boolean; camera?: AtlasCamera };

export function validCamera(value: AtlasCamera | undefined) {
  const vector = (a: Vec3) => Array.isArray(a) && a.length === 3 &&
    a.every(n => Number.isFinite(n) && Math.abs(n) <= 100000);
  return value && vector(value.position) && vector(value.target) &&
    value.position.some((n,i) => n !== value.target[i]) &&
    Number.isFinite(value.zoom) && value.zoom >= 0.2 && value.zoom <= 30;
}

// Camera centres in display millimetres. These are viewing presets, not joint landmarks.
const framing: Record<Area, [number,number,number,number,boolean?]> = {
  all: [0,775,68,1890], head: [0,1530,65,290], neck: [0,1410,56,280],
  chest: [0,1210,65,520], abdomen: [0,985,65,440],
  'upper-back': [0,1220,44,520,true], 'lower-back': [0,970,44,455,true],
  shoulder: [-135,1285,70,320,true], 'upper-arm': [-196,1180,72,420],
  elbow: [-210,1054,77,185], forearm: [-230,925,90,385], 'wrist-hand': [-257,748,127,285],
  hip: [0,794,60,445], thigh: [-78,614,60,555], knee: [-78,405,65,225],
  calf: [-74,207,56,500,true], 'ankle-foot': [-92,4,112,320],
};
export function initialArea(query: string | null): Area {
  return areas.find(area => area.id === query)?.id ?? 'all';
}
export function displayName(surface: Pick<Surface, 'side' | 'label'>) {
  return (surface.side === 'left' ? '왼쪽 ' : surface.side === 'right' ? '오른쪽 ' : '') + surface.label;
}
export function focusFor(area: Area, left: boolean): Focus {
  const [x,y,z,span,back] = framing[area];
  return { center: [left ? -x : x,y,z], span, back };
}
