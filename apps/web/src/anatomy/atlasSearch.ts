import { areas, displayName, type Surface } from './atlas';
import { compact, isMuscleTerm, muscleAliases, muscleGroups, searchIntent } from './anatomyTerms';

// Alternative names refer to the same structure. Keep each head and part distinct.
const oldTerms = new Map(Object.entries({
  중간볼기근: '중둔근', 작은볼기근: '소둔근', 엉덩근: '장골근', 궁둥구멍근: '이상근',
  큰허리근: '대요근', 넙다리근막긴장근: '대퇴근막장근', 중간넓은근: '중간광근',
  반막근: '반막양근', 반힘줄근: '반건양근', 긴모음근: '장내전근', 큰모음근: '대내전근',
  오금근: '슬와근', 앞톱니근: '전거근', 작은가슴근: '소흉근', 위팔노근: '상완요골근',
  넓은등근: '광배근', 큰원근: '대원근', 큰마름근: '대능형근', 작은마름근: '소능형근', 어깨올림근: '견갑거근',
  긴발가락폄근: '장지신근', 긴엄지폄근: '장무지신근', 뒤정강근: '후경골근',
  척추사이원반: '추간판',
  이마뼈: '전두골', 뒤통수뼈: '후두골', 아래턱뼈: '하악골', 마루뼈: '두정골', 관자뼈: '측두골',
  광대뼈: '관골', 위턱뼈: '상악골', 코뼈: '비골', 고리뼈: '환추', 중쇠뼈: '축추', 목빗근: '흉쇄유돌근',
  복장뼈자루: '흉골병', 복장뼈몸통: '흉골체', 칼돌기: '검상돌기', 엉치뼈: '천골',
  어깨뼈: '견갑골', 빗장뼈: '쇄골', 어깨세모근: '삼각근', 어깨밑근: '견갑하근',
  가시위근: '극상근', 가시아래근: '극하근', 작은원근: '소원근',
  위팔뼈: '상완골', 위팔두갈래근: '상완이두근', 위팔세갈래근: '상완삼두근', 위팔근: '상완근',
  자쪽손목굽힘근: '척측수근굴근',
  짧은노쪽손목폄근: '단요측수근신근', 원엎침근: '원회내근', 노쪽손목굽힘근: '요측수근굴근',
  노뼈: '요골', 자뼈: '척골', 손가락폄근: '총지신근', 깊은손가락굽힘근: '심지굴근',
  긴엄지굽힘근: '장무지굴근', 굽힘근지지띠: '굴근지대', 손배뼈: '주상골', 반달뼈: '월상골',
  세모뼈: '삼각골', 콩알뼈: '두상골', 큰마름뼈: '대능형골', 작은마름뼈: '소능형골',
  알머리뼈: '유두골', 갈고리뼈: '유구골', 큰가슴근: '대흉근', 등세모근: '승모근',
  가장긴근: '최장근', 배바깥빗근: '외복사근', 볼기뼈: '관골', 큰볼기근: '대둔근',
  넙다리뼈: '대퇴골', 넙다리곧은근: '대퇴직근', 넙다리빗근: '봉공근', 넙다리두갈래근: '대퇴이두근',
  가쪽넓은근: '외측광근', 안쪽넓은근: '내측광근', 무릎뼈: '슬개골', 정강뼈: '경골',
  종아리뼈: '비골', 앞정강근: '전경골근', 장딴지근: '비복근', 아킬레스건: '발꿈치힘줄',
  안쪽쐐기뼈: '내측설상골', 중간쐐기뼈: '중간설상골', 가쪽쐐기뼈: '외측설상골', 입방뼈: '입방골',
}));
const parts = new Map(Object.entries({
  긴갈래: '장두', 짧은갈래: '단두', 안쪽갈래: '내측두', 가쪽갈래: '외측두', 위팔갈래: '상완두', 자갈래: '척골두',
  빗장부분: '쇄골부', 봉우리부분: '견봉부', 가시부분: '견갑극부', 복장갈비부분: '흉늑부',
  배부분: '복부', 위부분: '상부', 중간부분: '중부', 아래부분: '하부', 가슴부분: '흉부',
  손허리뼈: '중수골', 발허리뼈: '중족골', 첫마디뼈: '근위지골', 중간마디뼈: '중위지골', 끝마디뼈: '원위지골',
}));
const vertebrae = new Map([['목뼈', '경추'], ['등뼈', '흉추'], ['허리뼈', '요추'], ['갈비뼈', '늑골']]);

export function alternativeName(label: string) {
  const numbered = /^(목뼈|등뼈|허리뼈|갈비뼈)(\d+)$/.exec(label);
  if (numbered) return vertebrae.get(numbered[1]) + numbered[2];
  const words = label.split(' ');
  const name = words.map((word, i) => (i ? parts : oldTerms).get(word) ?? word).join(' ');
  return name === label ? '' : name;
}

const synonyms = new Map(Object.entries({
  '자쪽손목폄근(일부)': '척측수근신근', '긴엄지굽힘근(발)': '장무지굴근',
  고리뼈: '목뼈1|경추1|C1', 중쇠뼈: '목뼈2|경추2|C2', 아킬레스건: 'Achilles tendon|종골건',
  '등세모근 위부분': '상부승모근', '등세모근 중간부분': '중부승모근', '등세모근 아래부분': '하부승모근',
}));
export function indexSurfaces<T extends Omit<Surface, 'fit'>>(items: T[]) {
  return items.map(item => {
    const region = areas.find(a => a.id === item.area)!.label;
    const side = item.side === 'left' ? ['왼쪽', '왼', '좌측', 'left'] :
      item.side === 'right' ? ['오른쪽', '오른', '우측', 'right'] : [];
    const alternative = alternativeName(item.label);
    const names = [item.label, alternative, item.en, item.en.replace(/\b(left|right) /, ''),
      ...(synonyms.get(item.label)?.split('|') ?? [])];
    const root = item.label.split(' ')[0];
    for (const group of muscleGroups) {
      if (group.roots.includes(root)) names.push(group.label,...group.names);
    }
    for (const alias of muscleAliases.get(root) ?? []) {
      names.push(alias,item.label.replace(root,alias),alternative.replace(alternativeName(root),alias));
    }
    if (item.label!==root) names.push(root,alternativeName(root));
    if (item.layer === 'disc') names.push(item.label.split(' ')[1], '디스크');
    const aliases = /^([^()]+)\(([^()]+)\)$/.exec(item.label);
    if (aliases) names.push(aliases[1], aliases[2]);
    const spine = /^(목뼈|등뼈|허리뼈)(\d+)$/.exec(item.label);
    if (spine || ['고리뼈','중쇠뼈','엉치뼈'].includes(item.label) || item.layer==='disc')
      names.push('척추','척주','spine');
    if (spine) names.push(({ 목뼈: 'C', 등뼈: 'T', 허리뼈: 'L' }[spine[1]] ?? '') + spine[2]);
    const terms = [displayName(item), ...names, region, ...region.split('·'), item.area, ...side,
      ...side.flatMap(prefix => [...names, ...region.split('·')].map(name => prefix + name))].map(compact);
    return { item, alternative, region, terms };
  });
}

export function findSurfaces<T extends { terms:string[]; item:Pick<Surface,'area'|'side'> }>(index:T[], query:string) {
  const {text,term:exact,regions,side} = searchIntent(query);
  if (!exact) return [];
  if (regions.length) return index.filter(({item})=>(!side || item.side===side) && regions.some(a=>a.id===item.area));
  // An exact name or group wins over a substring in another name (복근 / 비복근).
  const direct = index.filter(({terms})=>terms.includes(exact));
  if (direct.length || isMuscleTerm(exact)) return direct;
  if (/^(?:왼쪽|왼|좌측|오른쪽|오른|우측|left|right)?(?:[ctl]|척추|경추|흉추|요추|목뼈|등뼈|허리뼈|갈비뼈|늑골)\d+$/.test(exact))
    return [];
  // Keep the head qualifier together. Otherwise "ulnar" also matches
  // "ulnaris" in the humeral head of flexor carpi ulnaris.
  const words = text.replace(/\b(ulnar|humeral)\s+head\b/gi, '$1head').split(/\s+/).map(compact);
  const qualified = words.some(isMuscleTerm);
  return index.filter(({terms}) => (!qualified && terms.some(v => v.includes(exact))) ||
    words.every(word => isMuscleTerm(word) ? terms.includes(word) : terms.some(v => v.includes(word))));
}
