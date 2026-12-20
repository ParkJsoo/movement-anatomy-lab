import { Group, Mesh } from 'three';
import { it, expect } from 'vitest';
import { latLayout } from '../fullBody/latissimus';
import pull from '../fullBody/pullUp';
import { atlasMeshes, measureShape } from '../fullBody/rigChecks';
import { bindBackShape, bindStudyShape } from './shape';
import { fibreField } from './fibres';

it('새 형상은 두 운동에서 부착부와 닫힌 표면을 유지하고 이전 형상과 전환해도 변형이 누적되지 않는다',async()=>{
  const group=new Group();
  pull.addSurfaces!(group);
  const lats=group.children as Mesh[];
  const parts=(await atlasMeshes()).filter(m=>/^(어깨세모근 (가시|봉우리)부분|등세모근 아래부분|어깨뼈|위팔뼈|큰원근)$/.test(m.userData.label));
  const meshes=[...lats,...parts];
  const muscles=meshes.filter(m=>m.userData.layer==='muscle' && m.userData.label!=='큰원근');
  expect(muscles).toHaveLength(8);
  for (const m of lats) m.geometry.computeBoundingBox();
  const measure=muscles.map(m=>measureShape(m));
  const volumes=measure.map(f=>f().volume);
  for (const m of lats) m.geometry.boundingBox=null;
  const rig=pull.bind(meshes);
  const sculpt=bindStudyShape(meshes);
  const position=(m:Mesh)=>m.geometry.getAttribute('position');
  const snapshot=()=>muscles.map(m=>position(m).array.slice());
  const {count,junction}=latLayout;
  rig.apply(0,false,true);
  const before=snapshot();
  sculpt(0,false);
  const hang=snapshot();
  for (const [i,m] of muscles.entries()) {
    if (lats.includes(m)) volumes[i]=measure[i]().volume;
    expect(hang[i].some((v,j)=>Math.abs(v-before[i][j])>.0001)).toBe(true);
  }
  for (const straight of [false,true]) for (const phase of [0,.125,.25,.375,.5,.75,1]) {
    rig.apply(phase,straight,true);
    const raw=snapshot();
    sculpt(phase,straight);
    for (const [i,m] of muscles.entries()) {
      const p=position(m);
      expect(Math.abs(measure[i]().volume/volumes[i]-1),m.name).toBeLessThan(.05);
      if (phase===1) expect(p.array.every((v,k)=>Math.abs(v-hang[i][k])<1e-6)).toBe(true);
      if (lats.includes(m)) {
        expect(p.array.slice(3*count*junction).every((v,k)=>v===raw[i][3*count*junction+k])).toBe(true);
        expect(p.getY(count/2)-p.getY(0)).toBeGreaterThan(.04);
        // The old mid-back rings barely travel. The new fan slides on the trunk.
        const id=14*count+count/2;
        if (phase===.5) expect(hang[i][3*id+1]-p.getY(id)).toBeGreaterThan(straight ? .001 : .01);
      } else {
        if (m.userData.label==='등세모근 아래부분') {
          const side=m.userData.side==='left' ? 1 : -1;
          let clearance=Infinity;
          for (let j=0;j<p.count;j++) if (p.getY(j)>1.22) clearance=Math.min(clearance,side*p.getX(j));
          expect(clearance).toBeGreaterThan(.0002);
        }
        // Coincident vertices split for normals must stay coincident.
        const seams=new Map<string,number>();
        for (let j=0;j<p.count;j++) {
          const key=raw[i].subarray(j*3,j*3+3).join(',');
          const previous=seams.get(key);
          if (previous!==undefined && (p.getX(j)!==p.getX(previous) || p.getY(j)!==p.getY(previous) || p.getZ(j)!==p.getZ(previous)))
            throw Error(m.name+' seam split');
          seams.set(key,j);
        }
      }
    }
  }
  rig.apply(0,false,true);
  for (const [i,m] of muscles.entries()) expect(position(m).array.every((v,k)=>v===before[i][k])).toBe(true);
  rig.dispose?.();
});

it('비교용 등판 양쪽은 몸통 기준으로 짧아지고 복귀하며 기존 형상과 전환해도 힘줄이 유지된다',()=>{
  const model=new Group();
  pull.addSurfaces!(model);
  const lats=model.children as Mesh[];
  const rig=pull.bind(lats);
  const sculpt=bindBackShape(lats);
  for (const m of lats) m.geometry.setAttribute('fibre',fibreField(m));
  const originalFields=lats.map(m=>m.geometry.getAttribute('fibre'));
  const {count,junction}=latLayout;
  const sample=(phase:number,original=false)=>{
    rig.apply(phase,false,original);
    sculpt(phase,!original);
    return lats.map(m=>m.geometry.attributes.position.array.slice());
  };
  const start=sample(0);
  const fan=lats.map(m=>m.geometry.getAttribute('fibre'));
  const mid=sample(.25);
  const top=sample(.5);
  const old=sample(.5,true);
  lats.forEach((m,i)=>expect(m.geometry.getAttribute('fibre')).toBe(originalFields[i]));
  const down=sample(.75);
  const end=sample(1);
  for (let i=0;i<2;i++) {
    const flank=(14*count+count/2)*3;
    const y=flank+1;
    expect(start[i][y]-mid[i][y]).toBeGreaterThan(.005);
    expect(mid[i][y]-top[i][y]).toBeGreaterThan(.005);
    // Check the reference silhouette in metres, not just a nonzero delta.
    expect(Math.abs(start[i][flank])).toBeCloseTo(.14134,3);
    expect(Math.abs(top[i][flank])).toBeCloseTo(.14891,3);
    const rim=Array.from({length:17},(_,r)=>start[i][(20+r)*count*3+1]);
    expect(Math.max(...rim)-rim[16]).toBeLessThan(.006);
    expect(lats[i].geometry.getAttribute('fibre')).toBe(fan[i]);
    expect(fan[i]).not.toBe(originalFields[i]);
    expect(fan[i].getZ(0)).toBeGreaterThan(.9);
    expect(fan[i].getZ(14*count+8)).toBeLessThan(.05);
    expect(top[i].slice(junction*count*3)).toEqual(old[i].slice(junction*count*3));
    expect(top[i].slice(0,count*3)).toEqual(start[i].slice(0,count*3));
    expect(down[i]).toEqual(mid[i]);
    expect(end[i]).toEqual(start[i]);
  }
  rig.dispose?.();
});
