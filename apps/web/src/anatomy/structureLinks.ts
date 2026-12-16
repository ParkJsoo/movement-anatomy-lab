import type { LoadedClips, MotionSource, Study } from './motion';
import aliases from './atlasAliases.json';

const counterparts = new Map(Object.entries(aliases));
function links(source: MotionSource): Record<string,string> | undefined {
  const index = source.atlasIndex;
  if (!index || index.manifestSha256 !== source.manifestSha256 ||
      !index.links || typeof index.links !== 'object' || Array.isArray(index.links)) return;
  // Only reviewed aliases may connect surfaces from different sources.
  for (const [atlas, motion] of Object.entries(index.links)) {
    if (!/^FJ\d+M?$/.test(atlas) || !(motion === atlas || counterparts.get(motion) === atlas)) return;
  }
  return index.links;
}

export function atlasFor(source: MotionSource, motionId: string) {
  return Object.entries(links(source) ?? {}).find(([, id]) => id === motionId)?.[0];
}

export function selectionOnMap(study: Study, clips: LoadedClips, shown: readonly number[], selected: string) {
  for (const i of shown) {
    if (!clips[i]?.structures.some(item => item.id === selected)) continue;
    const atlasId = atlasFor(study.clips[i], selected);
    if (atlasId) return atlasId;
  }
}

export function studiesFor(studies: Study[], atlasId: string) {
  return studies.flatMap(study => {
    const variants = ([0,1] as const).filter(v => {
      const valid = links(study.clips[v]);
      return valid && Object.hasOwn(valid, atlasId);
    });
    if (!variants.length) return [];
    const params = new URLSearchParams({ study:study.id, structure:atlasId,
      variant: study.clips[variants[0]].manifestSha256 });
    return [{ study, params, variants }];
  });
}

export function linkedTarget(study: Study, params: URLSearchParams) {
  if (!params.has('structure') && !params.has('variant')) return;
  const atlasId = params.get('structure') ?? '';
  const variant = ([0,1] as const).filter(v => study.clips[v].manifestSha256 === params.get('variant'));
  if (params.get('study') === study.id && variant.length === 1 && ['study','structure','variant'].every(k => params.getAll(k).length === 1)) {
    const index = variant[0];
    const map = links(study.clips[index]);
    if (map && Object.hasOwn(map, atlasId)) {
      return { variant:index, selected:map[atlasId] };
    }
  }
  throw Error('선택한 구조를 이 운동 판본에서 확인할 수 없습니다. 상세 지도에서 다시 선택하세요.');
}

export function linkedSelection(study: Study, clips: LoadedClips, params: URLSearchParams) {
  const link = linkedTarget(study, params);
  if (link && !clips[link.variant]?.structures.some(item => item.id === link.selected))
    throw Error('선택한 구조를 이 운동 판본에서 확인할 수 없습니다. 상세 지도에서 다시 선택하세요.');
  return link;
}

// Keep view state on the originating browser history entry only. Never
// include camera coordinates or saved content in shareable URLs.
export function rememberVisit(data: object) {
  history.replaceState({ ...history.state, anatomyVisit: { url: location.href, ...data } }, '');
}

export function previousVisit() {
  // A reload should open the requested URL, including the original favorite.
  const entry = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (entry && entry.type !== 'back_forward') return;
  const visit = history.state?.anatomyVisit;
  return visit?.url === location.href ? visit : undefined;
}

export function cameFrom(path: string) {
  if (!document.referrer || history.length < 2) return false;
  const ref = new URL(document.referrer);
  return ref.origin === location.origin && (ref.pathname === path || ref.pathname === path+'/');
}

export function cameFromDirectory() {
  if (!cameFrom('/anatomy/studies')) return false;
  const params = new URL(document.referrer).searchParams;
  return !['study','saved','item'].some(key=>params.has(key));
}

// Only an explicit return requests a jump to the model. Referrers omit
// fragments (including public phase links). Keep the flag local to the tab.
const returnFlag = 'movement-anatomy.return-stage';
export function returnToStudy() {
  try { sessionStorage.setItem(returnFlag, document.referrer); } catch { /* storage disabled */ }
  const depth = history.state?.bodyJoint?.depth;
  if (Number.isSafeInteger(depth) && depth > 0 && depth + 1 < history.length) history.go(-depth - 1);
  else history.back();
}

export function takeStudyReturn() {
  try {
    const from = sessionStorage.getItem(returnFlag);
    sessionStorage.removeItem(returnFlag);
    return from === location.href.split('#')[0];
  } catch { return false; }
}
