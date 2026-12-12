import * as T from 'three';
import type { Condition } from './conditions';

export const thumbSheath: Condition = {
  id: 'dequervain', title: '드퀘르벵병', area: 'wrist-hand', location: '손목 바깥 · 엄지손가락 쪽',
  structures: ['FJ3349','FJ3391','FJ3383','FJ3388','FJ3350','FJ3327','FJ3198'],
  highlight: 'FJ3349', overlay: '힘줄집',
  target: [-282,815,116], direction: [-1,0,-0.23], span: 155, detail: 48,
  contrast: ['두 힘줄과 주황색 벽 사이에 여유가 있습니다.', '벽이 두꺼워져 힘줄 주위의 여유가 줄었습니다.'],
  mechanism: '엄지를 벌리거나 펼 때 쓰는 힘줄 두 개가 손목의 좁은 통로를 지납니다. 힘줄을 감싼 막인 힘줄집이 두꺼워지면 힘줄이 부드럽게 움직이기 어려워집니다.',
  symptom: '엄지 쪽 손목이 아프거나 붓고, 물건을 쥐거나 들어 올릴 때 통증이 심해질 수 있습니다.',
  steps: [
    '엄지 쪽 손목에서 청록색 노뼈의 끝을 찾으세요.',
    '긴엄지벌림근과 짧은엄지폄근의 힘줄이 나란히 지납니다. 안쪽이 보이도록 주황색 힘줄집을 열어 손목 구간만 그렸습니다.',
    '두 줄의 힘줄과 주황색 벽 사이를 보세요. 힘줄집이 두꺼워져 통로가 좁아지는 예입니다.',
  ],
  source: 'https://orthoinfo.aaos.org/en/diseases--conditions/de-quervains-tendinosis/',
};

// Local cutaway over the radial styloid. Sections follow the right wrist in
// atlas millimetres. The ends are cuts through the tendons, not insertions.
export function sheathShape() {
  const group = new T.Group();
  const line = new T.CatmullRomCurve3([
    [-272,846,104],[-277,833,109],[-281.4,821,114],[-283.6,810,118],[-285,802,122],[-292,790,126],
  ].map(p => new T.Vector3(...p)));
  const path = line.getSpacedPoints(64);
  const ivory = new T.MeshStandardMaterial({ color: 0xffe1a6, side: T.DoubleSide });
  const amber = new T.MeshStandardMaterial({ color: 0xef8225, side: T.DoubleSide });
  for (const side of [-1,1]) {
    const tendon = new T.CatmullRomCurve3(path.map(p => new T.Vector3(p.x,p.y,p.z+side*1.5)));
    group.add(new T.Mesh(new T.TubeGeometry(tendon,64,1.08,20,false),ivory));
  }

  // Follow the outer arc and then the inner arc in reverse to leave a
  // window towards the viewer. Both edges of the window have thickness.
  const arc = 32, stride = 2*(arc+1);
  const center = path.slice(18,52);
  const geometry = new T.BufferGeometry();
  const position = new T.Float32BufferAttribute(new Float32Array(center.length*stride*3),3);
  const indices: number[] = [];
  for (let i=0; i<center.length-1; i++) for (let j=0; j<stride; j++) {
    const a=i*stride+j, b=i*stride+(j+1)%stride;
    indices.push(a,b,b+stride,a,b+stride,a+stride);
  }
  geometry.setAttribute('position',position);
  geometry.setIndex(indices);
  group.add(new T.Mesh(geometry,amber));
  function update(change: number) {
    center.forEach((p,i) => {
      const swell = change*Math.sin(Math.PI*i/(center.length-1))**2;
      for (let j=0;j<stride;j++) {
        const outer = j<=arc;
        const angle = ((outer ? j : stride-1-j)/arc-0.5)*Math.PI*1.46;
        const x = (outer ? 2.7+0.9*swell : 2.1-0.5*swell)*Math.cos(angle);
        const z = (outer ? 4.9+2*swell : 4.1-0.9*swell)*Math.sin(angle);
        position.setXYZ(i*stride+j,p.x+x,p.y,p.z+z);
      }
    });
    position.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  return { group, update, landmark: { piece: 2, index: 16*stride+3 },
    dispose() {
      group.children.forEach(part => (part as T.Mesh).geometry.dispose());
      amber.dispose(); ivory.dispose();
    },
  };
}
