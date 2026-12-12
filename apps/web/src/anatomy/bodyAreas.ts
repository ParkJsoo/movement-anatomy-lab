export const BODY_GROUPS = [
  { id: 'head-neck', label: '머리·목', areas: [
    { id: 'head', label: '머리' }, { id: 'neck', label: '목' },
  ] },
  { id: 'upper-limb', label: '상지', areas: [
    { id: 'shoulder', label: '어깨·견갑대' }, { id: 'upper-arm', label: '위팔' },
    { id: 'elbow', label: '팔꿈치' }, { id: 'forearm', label: '아래팔' }, { id: 'wrist-hand', label: '손목·손' },
  ] },
  { id: 'trunk', label: '몸통·척추', areas: [
    { id: 'chest', label: '가슴·흉곽' }, { id: 'upper-back', label: '등·흉추' },
    { id: 'lower-back', label: '허리·요추' }, { id: 'abdomen', label: '복부' },
  ] },
  { id: 'lower-limb', label: '골반·하지', areas: [
    { id: 'hip', label: '골반·고관절' }, { id: 'thigh', label: '허벅지' }, { id: 'knee', label: '무릎' },
    { id: 'calf', label: '종아리' }, { id: 'ankle-foot', label: '발목·발' },
  ] },
] as const;

export type BodyAreaId = (typeof BODY_GROUPS)[number]['areas'][number]['id'];
const AREA_IDS: ReadonlySet<string> = new Set(BODY_GROUPS.flatMap(group => group.areas.map(area => area.id)));

export function validBodyAreas(value: unknown): boolean {
  if (value === undefined) return true;
  return Array.isArray(value) && value.length > 0 && new Set(value).size === value.length &&
    value.every(id => typeof id === 'string' && AREA_IDS.has(id));
}

export const STATIC_SURFACES: Partial<Record<BodyAreaId, { label: string; initialStructure: string }>> = {
  calf: { label: '오른쪽 종아리 정적 탐색', initialStructure: 'FJ1437' },
  'ankle-foot': { label: '오른쪽 발목·발 정적 탐색', initialStructure: 'FJ3360' },
};

export function staticSurface(area: string | null) {
  if (area && Object.hasOwn(STATIC_SURFACES, area)) return STATIC_SURFACES[area as BodyAreaId];
}
