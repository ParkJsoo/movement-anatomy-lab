type Fact = { name:string; origin:string; insertion:string; action:string; url:string; source:string };
const uw = (path:string) => 'https://rad.uw.edu/muscle-atlas/' + path;
const facts = new Map<string, Fact>();

// These pairs were checked against the atlas. Other structures do not
// necessarily follow this suffix convention (for example, the scalenes).
function pair(id:string, name:string, origin:string, insertion:string, action:string, path:string,
  source = '워싱턴대 근육도감') {
  const url = path.startsWith('https://') ? path : uw(path);
  for (const key of [id,id+'M']) facts.set(key, {name,origin,insertion,action,url,source});
}

pair('FJ1418','큰볼기근','엉덩뼈 뒤쪽과 엉치뼈·꼬리뼈 뒤, 엉치결절인대 등',
  '엉덩정강근막띠와 넙다리뼈 뒤쪽의 볼기근거친면','엉덩관절을 펴고 넙다리를 바깥쪽으로 돌리는 데 관여합니다.','gluteus-maximus');
pair('FJ1419','중간볼기근','엉덩뼈능선 아래의 바깥면','넙다리뼈 큰돌기 가쪽과 위쪽',
  '다리를 몸의 중심선에서 옆으로 벌립니다.','gluteus-medius');
pair('FJ1420','작은볼기근','엉덩뼈 바깥면의 아래볼기근선과 앞볼기근선 사이 등','넙다리뼈 큰돌기 앞면',
  '넙다리를 옆으로 벌리고 안쪽으로 돌립니다.','gluteus-minimus');
const posteriorWall = 'https://anatomy.ttuhscep.edu/schemes/urinary_tables.html';
const texas = '텍사스공대 보건과학센터 · 해부학 표';
pair('FJ1431','큰허리근','허리뼈의 몸통과 가로돌기 등','엉덩허리근힘줄을 거쳐 넙다리뼈 작은돌기',
  '엉덩관절을 굽힙니다. 허리뼈를 굽히거나 옆으로 기울이는 데도 관여합니다.',posteriorWall,texas);
pair('FJ1422','엉덩근','골반 안쪽 엉덩뼈오목과 엉덩뼈능선 안쪽 등','넙다리뼈 작은돌기',
  '넙다리와 몸통 사이의 각도를 줄여 엉덩관절을 굽힙니다.','iliacus');
pair('FJ1433','넙다리곧은근','아래앞엉덩뼈가시와 엉덩관절 절구 위쪽',
  '넙다리네갈래근힘줄을 거쳐 무릎뼈에 붙고 무릎인대를 통해 정강뼈거친면으로 연결',
  '엉덩관절을 굽히고 무릎을 폅니다.','https://anatomy.ttuhscep.edu/musculoskeletal_system/thigh_tables.html','텍사스공대 보건과학센터 · 넙다리');
pair('FJ1442','가쪽넓은근','넙다리뼈 큰돌기 앞·아래쪽과 거친선 가쪽 등',
  '넙다리네갈래근힘줄의 가쪽을 거쳐 무릎뼈 위·가쪽','무릎을 폅니다.','vastus-lateralis');
pair('FJ1443','안쪽넓은근','넙다리뼈 돌기사이선 아래쪽과 거친선 안쪽 등',
  '넙다리네갈래근힘줄의 안쪽을 거쳐 무릎뼈 위·안쪽','무릎을 폅니다.','vastus-medialis');
pair('FJ1441','중간넓은근','넙다리뼈 몸통 앞면과 가쪽 면의 위쪽 약 3분의 2',
  '넙다리네갈래근힘줄의 깊은 부분을 거쳐 무릎뼈','무릎을 폅니다.','vastus-intermedius');
pair('FJ1395','넙다리두갈래근 긴갈래','궁둥뼈결절에서 반힘줄근과 공유하는 힘줄','주로 종아리뼈머리',
  '엉덩관절을 펴고 무릎을 굽힙니다. 굽힌 무릎에서 아래다리를 바깥쪽으로 돌릴 수 있습니다.','biceps-femoris-long-head');
pair('FJ1436','반힘줄근','궁둥뼈결절에서 넙다리두갈래근 긴갈래와 공유하는 힘줄','정강뼈 위쪽 안쪽 면',
  '엉덩관절을 펴고 무릎을 굽힙니다. 굽힌 무릎에서 아래다리를 안쪽으로 돌릴 수 있습니다.','semitendinosus');

pair('FJ1435','반막근','궁둥뼈결절 위가쪽','정강뼈 안쪽관절융기 뒷면',
  '엉덩관절을 펴고 무릎을 굽힙니다. 굽힌 무릎에서 정강뼈를 안쪽으로 돌릴 수 있습니다.','semimembranosus');
pair('FJ1444','넙다리두갈래근 짧은갈래','넙다리뼈 거친선 가쪽과 가쪽관절융기위능선 등','주로 종아리뼈머리',
  '무릎을 굽히고 정강뼈를 바깥쪽으로 돌리는 데 관여합니다.','biceps-femoris-short-head');

const heel = '아킬레스건을 거쳐 발꿈치뼈 뒷면';
const plantar = '발목에서 발바닥 쪽으로 발을 굽힙니다.';
pair('FJ1397','장딴지근 안쪽갈래','넙다리뼈 안쪽관절융기 뒤쪽',heel,plantar,'gastrocnemius');
pair('FJ1394','장딴지근 가쪽갈래','넙다리뼈 가쪽관절융기의 가쪽',heel,plantar,'gastrocnemius');
pair('FJ1437','가자미근','종아리뼈머리와 몸통 위쪽 뒤, 정강뼈 안쪽 모서리 등',heel,plantar,'soleus');
pair('FJ1439','앞정강근','정강뼈 가쪽의 위쪽과 뼈사이막 등','안쪽쐐기뼈와 첫째 발허리뼈 바닥',
  '발등을 정강이 쪽으로 당기고 발바닥을 안쪽으로 돌립니다.','tibialis-anterior');
pair('FJ1408','긴엄지폄근','종아리뼈 앞면과 뼈사이막','엄지발가락 끝마디뼈의 등쪽',
  '엄지발가락을 펴고 발등을 정강이 쪽으로 당깁니다.','extensor-hallucis-longus');
pair('FJ1406','긴발가락폄근','정강뼈 가쪽관절융기와 종아리뼈, 뼈사이막 등','둘째부터 다섯째 발가락의 중간·끝마디뼈 등쪽',
  '엄지를 제외한 네 발가락을 펴고 발등을 정강이 쪽으로 당깁니다.','extensor-digitorum-longus');

const deltoid = '위팔뼈 어깨세모근거친면';
pair('FJ1468','어깨세모근 빗장부분','빗장뼈 가쪽 3분의 1',deltoid,'팔을 앞으로 들고 안쪽으로 돌립니다.','deltoid');
pair('FJ1467','어깨세모근 봉우리부분','어깨뼈 봉우리',deltoid,'위팔을 옆으로 벌립니다.','deltoid');
pair('FJ1513','어깨세모근 가시부분','어깨뼈가시',deltoid,'위팔을 뒤로 보내고 바깥쪽으로 돌립니다.','deltoid');
pair('FJ1506','가시위근','어깨뼈 가시위오목','위팔뼈 큰결절 위쪽 면','어깨세모근과 함께 위팔을 옆으로 벌리는 데 관여합니다.','supraspinatus');

const biceps = '노뼈거친면과 위팔두갈래근널힘줄을 통한 아래팔근막';
const flex = '아래팔을 뒤집어 손바닥이 위를 향하게 하고 팔꿈치를 굽힙니다.';
pair('FJ1478','위팔두갈래근 긴갈래','어깨뼈 관절오목 위 결절',biceps,flex,'biceps-brachii');
pair('FJ1512','위팔두갈래근 짧은갈래','어깨뼈 부리돌기 끝',biceps,flex,'biceps-brachii');
pair('FJ1486','위팔근','위팔뼈 앞면의 아래쪽 절반','자뼈 갈고리돌기와 자뼈거친면','팔꿈치를 굽힙니다.','brachialis');
pair('FJ1487','위팔노근','위팔뼈 가쪽관절융기위능선 위쪽','노뼈 아래쪽 끝의 가쪽 면','팔꿈치를 굽힙니다.','brachioradialis');
const triceps = '자뼈 팔꿈치머리와 아래팔근막';
pair('FJ1477','위팔세갈래근 가쪽갈래','위팔뼈 뒷면의 노신경고랑 위쪽',triceps,'팔꿈치를 폅니다.','triceps-brachii');
pair('FJ1479','위팔세갈래근 긴갈래','어깨뼈 관절오목 아래 결절',triceps,'팔꿈치를 폅니다.','triceps-brachii');
pair('FJ1480','위팔세갈래근 안쪽갈래','위팔뼈 뒷면의 노신경고랑 아래쪽',triceps,'팔꿈치를 폅니다.','triceps-brachii');

const fcuInsertion = '콩알뼈에 닿고 인대를 통해 갈고리뼈와 다섯째 손허리뼈로 연결';
const fcuAction = '손목을 굽히고 손을 새끼손가락 쪽으로 기울입니다.';
pair('FJ1473','자쪽손목굽힘근 위팔갈래','위팔뼈 안쪽위관절융기',fcuInsertion,fcuAction,'flexor-carpi-ulnaris');
pair('FJ1518','자쪽손목굽힘근 자갈래','자뼈 팔꿈치머리와 뒤 모서리',fcuInsertion,fcuAction,'flexor-carpi-ulnaris');
pair('FJ1496','노쪽손목굽힘근','위팔뼈 안쪽위관절융기','둘째 손허리뼈 바닥',
  '손목을 굽히고 손을 엄지 쪽으로 기울입니다.','flexor-carpi-radialis');
pair('FJ1489','짧은노쪽손목폄근','위팔뼈 가쪽위관절융기','셋째 손허리뼈 바닥',
  '손목을 펴고 손을 엄지 쪽으로 기울입니다.','extensor-carpi-radialis-brevis');
pair('FJ1490','긴노쪽손목폄근','위팔뼈 가쪽관절융기위능선','둘째 손허리뼈 바닥',
  '손목을 펴고 손을 엄지 쪽으로 기울입니다.','extensor-carpi-radialis-longus');
pair('FJ1472','자쪽손목폄근(일부)','위팔뼈 가쪽위관절융기와 자뼈 뒤 모서리','다섯째 손허리뼈 바닥',
  '손목을 펴고 손을 새끼손가락 쪽으로 기울입니다. 모형에는 근육 일부만 보입니다.','extensor-carpi-ulnaris');

pair('FJ1452','배바깥빗근','다섯째부터 열두째 갈비뼈','엉덩뼈능선, 두덩뼈결절, 백색선 등',
  '몸통 회전에 관여하고 배 안의 내용물을 압박합니다.','https://orthosurgery.ucsf.edu/igot/ucsf-ortho-anatomy-core','UCSF · 정형외과 해부학');
pair('FJ1527','엉덩갈비근 허리부분','엉치뼈와 엉덩뼈능선, 등허리근막','다섯째부터 열두째 갈비뼈의 각과 위쪽 허리뼈 가로돌기 등',
  '척추를 펴거나 같은 쪽으로 기울이는 데 관여합니다.','https://www.kenhub.com/en/library/anatomy/iliocostalis-muscle','Kenhub · 엉덩갈비근');

export function muscleFact(id?: string | null) {
  return id ? facts.get(id) : undefined;
}

// Some motion surfaces have no counterpart in the static atlas. Require the
// exact side, name and ID before showing notes about a motion-only muscle.
const motionFacts = new Map<string, Fact>();
const abdominalWall = 'https://anatomy.ttuhscep.edu/gastrointestinal_system/abdo_wall_tables.html';
function trunk(id:string, name:string, origin:string, insertion:string, action:string, url:string) {
  for (const [side, prefix] of [['R','오른쪽'],['L','왼쪽']]) {
    motionFacts.set(id + '_' + side, {name:prefix + ' ' + name, origin, insertion, action, url, source:texas});
  }
}
trunk('Z_rectusAbdominis','배곧은근','두덩뼈능선과 두덩결합','복장뼈 칼돌기와 다섯째부터 일곱째 갈비연골',
  '몸통을 앞으로 굽힙니다.',abdominalWall);
trunk('Z_internalOblique','배속빗근 가쪽 부분','등허리근막, 엉덩뼈능선 앞쪽과 샅고랑인대 가쪽 등',
  '아래쪽 갈비뼈와 백색선, 두덩뼈능선 등','몸통을 굽히거나 옆으로 기울입니다. 모형에는 가쪽 부분만 보입니다.',abdominalWall);
trunk('Z_quadratusLumborum','허리네모근','엉덩뼈능선 뒷부분과 엉덩허리인대','첫째부터 넷째 허리뼈 가로돌기와 열두째 갈비뼈',
  '몸통을 옆으로 기울이고 열두째 갈비뼈를 고정합니다.',posteriorWall);

export type MuscleSurface = {id:string; name:string; layer:string};
export function motionMuscleFact(motion?: MuscleSurface, atlasId?: string | null) {
  if (atlasId) return muscleFact(atlasId);
  if (!motion || (motion.layer !== 'deep' && motion.layer !== 'superficial')) return;
  const fact = motionFacts.get(motion.id);
  return fact?.name === motion.name ? fact : undefined;
}
