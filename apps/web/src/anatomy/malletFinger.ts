import * as T from 'three';
import type { Condition } from './conditions';

export const mallet: Condition = {
  id:'mallet', title:'망치수지', area:'wrist-hand', location:'가운데손가락 · 끝마디 손등 쪽',
  structures:['FJ3354','FJ3325','FJ3306','FJ3196'], highlight:'FJ3196', overlay:'끝마디 폄힘줄',
  target:[-275.5,664,180], direction:[-1,-0.25,-0.2], span:115, detail:43,
  mechanism:'공이 손끝에 부딪히는 등 손가락 끝이 갑자기 굽혀질 때, 끝마디를 펴는 힘줄이 뼈에 붙는 부근에서 찢어질 수 있습니다. 뼛조각이 함께 떨어지는 경우도 있습니다.',
  symptom:'손끝이 처지고 스스로 끝마디를 펴기 어렵거나 손톱 근처가 붓고 아플 수 있습니다.',
  steps:['오른쪽 가운데손가락을 옆에서 봅니다. 청록색 뼈가 손톱 아래 끝마디뼈입니다.',
    '손등 쪽에서 끝마디뼈로 이어지는 주황색 힘줄의 끝부분입니다.',
    '힘줄이 끊어진 뒤 끝마디가 굽혀지는 예입니다. 뼛조각이 떨어지는 경우는 생략했습니다.'],
  contrast:['힘줄이 끝마디뼈까지 이어집니다.', '힘줄에 틈이 생기고 끝마디가 손바닥 쪽으로 굽습니다.'],
  source:'https://orthoinfo.aaos.org/en/diseases--conditions/mallet-finger-baseball-finger/',
};

// Right middle finger in the atlas. Offset the distal bone 0.4 mm along
// its shaft to clear the overlap between the two source joint surfaces.
const axis = new T.Vector3(1,0,0);
const pivot = new T.Vector3(-275.5,665,179.5);
const correction = new T.Vector3(0,-.232,.326);
function bend(change:number) {
  return new T.Quaternion().setFromAxisAngle(axis,-Math.PI/6*change);
}
export function positionTip(mesh: T.Mesh, change:number | null) {
  if (change===null) {
    mesh.position.set(0,0,0);
    mesh.quaternion.identity();
    return;
  }
  mesh.quaternion.copy(bend(change));
  mesh.position.copy(correction).sub(pivot).applyQuaternion(mesh.quaternion).add(pivot).multiplyScalar(.001);
}

export function malletShape() {
  const group = new T.Group();
  const material = new T.MeshStandardMaterial({color:0xf09238,side:T.DoubleSide,roughness:0.68});
  const sides=20, rows=26;
  // Two portions share a rim until the tendon separates near its insertion.
  const deform = [false,true].map(distal => {
    const geometry = new T.BufferGeometry();
    const position = new T.Float32BufferAttribute(new Float32Array((rows+1)*sides*3),3);
    const indices:number[]=[];
    for (let i=0;i<rows;i++) for (let j=0;j<sides;j++) {
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      indices.push(a,b,b+sides,a,b+sides,a+sides);
    }
    geometry.setIndex(indices);
    geometry.setAttribute('position',position);
    group.add(new T.Mesh(geometry,material));
    const point=new T.Vector3();
    return (change:number, rotation:T.Quaternion) => {
      for (let i=0;i<=rows;i++) {
        const u=i/rows;
        const along=distal ? 1+3*u : -13+14*u-2.7*change*u*u;
        const depth=distal ? 4-0.89*u*u : 3.38+0.62*u**4;
        for (let j=0;j<sides;j++) {
          const a=2*Math.PI*j/sides;
          const h=depth+0.32*Math.sin(a);
          point.set(-275.8+1.44*Math.cos(a),665-0.58*along-0.815*h,179+0.815*along-0.58*h);
          if (distal) point.sub(pivot).applyQuaternion(rotation).add(pivot);
          position.setXYZ(i*sides+j,point.x,point.y,point.z);
        }
      }
      position.needsUpdate=true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    };
  });
  return { group,landmark:{piece:0,index:(rows-1)*sides+10},
    update(t:number){const q=bend(t);deform.forEach(fn=>fn(t,q));},
    dispose(){group.children.forEach(m=>(m as T.Mesh).geometry.dispose());material.dispose();} };
}
