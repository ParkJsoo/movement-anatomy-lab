import { Mesh, Triangle, Vector3 } from 'three';
import { atlasMeshes } from './rigChecks';
import { expect, it } from 'vitest';
import { axis, bindBarGrip, center } from './barGrip';

function points(mesh:Mesh) {
  const pos = mesh.geometry.getAttribute('position');
  return Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i));
}

// Distance to the infinite shaft equals distance to the origin after
// projection onto its cross-section. Include triangle interiors and edges.
function clearance(mesh:Mesh,side:number) {
  const projected = points(mesh).map(p=>{
    p.x *= side;
    p.sub(center);
    return p.addScaledVector(axis,-p.dot(axis));
  });
  const triangle = new Triangle(), origin = new Vector3(), near = new Vector3();
  const indices = mesh.geometry.index!.array;
  let min = Infinity;
  for (let i=0;i<indices.length;i+=3) {
    triangle.setFromPointsAndIndices(projected,indices[i],indices[i+1],indices[i+2]);
    min = Math.min(min,triangle.closestPointToPoint(origin,near).length());
  }
  return min;
}

it('실제 양손의 마디가 이어진 상태로 엄지와 네 손가락이 지름 28 mm 봉을 감싼다',async()=>{
  const hands = (await atlasMeshes()).filter(m=>['wrist-hand','forearm'].includes(m.userData.area));
  const original = new Map(hands.map(m=>[m,points(m)]));
  bindBarGrip(hands);
  expect(axis.length()).toBeCloseTo(1,12);
  for (const side of ['left','right']) {
    const meshes = hands.filter(m=>m.userData.side===side);
    const byName = (label:string)=>meshes.find(m=>m.userData.label===label)!;
    const sign = side==='left' ? 1 : -1;
    const normal = new Vector3(-axis.y,axis.x,0);
    const distances = meshes.map(m=>clearance(m,sign));
    expect(Math.min(...distances)).toBeGreaterThan(.014);
    expect(Math.min(...distances)).toBeLessThan(.015);
    expect(clearance(byName('엄지 끝마디뼈'),sign)).toBeLessThan(.015);
    const chains = ['검지','중지','약지','새끼손가락'].map((label,i)=>[
      ['둘째','셋째','넷째','다섯째'][i]+' 손허리뼈',label+' 첫마디뼈',label+' 중간마디뼈',label+' 끝마디뼈',
    ]);
    chains.push(['큰마름뼈','첫째 손허리뼈','엄지 첫마디뼈','엄지 끝마디뼈']);
    for (const chain of chains) {
      let parent = points(byName(chain[0]));
      for (const label of chain.slice(1)) {
        const mesh = byName(label), rest = original.get(mesh)!, current = points(mesh);
        let gap = Infinity, error = 0;
        for (const [i,p] of current.entries()) {
          for (const q of parent) gap = Math.min(gap,p.distanceTo(q));
          error = Math.max(error,Math.abs(p.distanceTo(current[0])-rest[i].distanceTo(rest[0])));
        }
        expect(gap,label).toBeLessThan(.0015);
        expect(error,label).toBeLessThan(2e-7);
        parent = current;
      }
      // The tip must reach the far side of the shaft. The thumb opposes
      // the fingers on the upper side of the handle.
      expect(Math.max(...parent.map(p=>p.z))).toBeGreaterThan(center.z+.014);
      const p = byName(chain[1]).geometry.boundingSphere!.center.clone();
      p.x *= sign;
      const offset = p.sub(center).dot(normal);
      expect(chain[0]==='큰마름뼈' ? offset : -offset).toBeGreaterThan(.003);
    }
  }
});
