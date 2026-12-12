import { bursaShape } from './bursaTopics';
import { malletShape } from './malletFinger';
import { insertionShape } from './insertionTopics';
import { sheathShape } from './thumbSheath';
import { axialShape } from './axialTopics';
import { kneeShape } from './kneeTopics';
import { footShape } from './footTopics';
import * as T from 'three';
import type { Vec3 } from './content';

// Illustrative surfaces in the right-side atlas frame (mm). The glenoid
// landmarks follow the scapula mesh. None represent a measured lesion.
const rim: Vec3[] = [
  [-140.4,1326.68,64.58],[-139.4,1327.98,68.56],[-137.61,1327.49,73.4],[-136.51,1325.17,74.83],
  [-135.64,1322.07,75.39],[-134.26,1316.17,75.45],[-136.5,1308.2,77.29],[-137.36,1304.02,77.6],
  [-138.95,1299.91,76.93],[-139.85,1298.48,76.5],[-142.89,1294.16,73.24],[-144.01,1293.35,72],
  [-146.11,1292.55,68.48],[-148.81,1293.61,64.36],[-150.25,1294.74,61.66],[-151.32,1297.07,58.33],
  [-151.22,1300.07,55.27],[-150.28,1302.98,53.39],[-149.23,1307.85,52.89],[-147.69,1312.24,53],
  [-145.63,1316.39,54.06],[-143.43,1320.7,56.52],[-142.53,1322.42,58.31],[-140.93,1325.46,61.75],
];

export function conditionShape(id: string, _original?: T.BufferGeometry) {
  if (id === 'dequervain') return sheathShape();
  if (id === 'mallet') return malletShape();
  const bursa = bursaShape(id);
  if (bursa) return bursa;
  const insertion = insertionShape(id);
  if (insertion) return insertion;
  if (id === 'disc' || id === 'cuff') return axialShape(id);
  if (id === 'meniscus' || id === 'acl') return kneeShape(id);
  if (id === 'achilles' || id === 'plantar') return footShape(id, _original);
  const group = new T.Group();
  const updates: ((change: number) => void)[] = [];
  const material = new T.MeshStandardMaterial({ color: 0xf09238, roughness: 0.72, side: T.DoubleSide });
  function surface(points: Vec3[], profile: (p:T.Vector3,t:number,angle:number,change:number) => void, closed = false) {
    const line = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), closed);
    const rows = closed ? 96 : 48;
    const sides = 16;
    const geometry = new T.BufferGeometry();
    const positions = new T.Float32BufferAttribute(new Float32Array((rows+1)*sides*3),3);
    const indices: number[] = [];
    for(let i=0;i<rows;i++) for(let j=0;j<sides;j++) {
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      indices.push(a,b,b+sides,a,b+sides,a+sides);
    }
    geometry.setIndex(indices);
    geometry.setAttribute('position',positions);
    const mesh = new T.Mesh(geometry,material);
    group.add(mesh);
    const base = line.getPoints(rows);
    const p = new T.Vector3();
    updates.push(change => {
      base.forEach((point,i) => {
        for(let j=0;j<sides;j++){
          p.copy(point);
          profile(p,i/rows,j*Math.PI*2/sides,change);
          positions.setXYZ(i*sides+j,p.x,p.y,p.z);
        }
      });
      positions.needsUpdate=true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    });
  }
  if(id==='carpal') {
    surface([[-251,819,132],[-253,806,132.7],[-254,798,134.2],[-256,791,134.8],[-258,783,135],[-261,765,137]], (p,t,a,c) => {
      const pinch = Math.exp(-(((t-.54)*6)**2))*c;
      p.x += Math.cos(a)*(2.35+1.25*pinch);
      p.z += Math.sin(a)*(1.38-1.02*pinch);
    });
  } else if(id==='slap') {
    surface(rim,(p,t,a,c) => {
      const pull = c*Math.exp(-((Math.sin(Math.PI*(t-1/24))*3.9)**2));
      const radial = new T.Vector3(p.x+143,p.y-1310,p.z-66).normalize();
      p.addScaledVector(radial,1.65*Math.cos(a));
      p.addScaledVector(new T.Vector3(-.84,.19,.5),1.1+1.65*Math.sin(a)+5*pull);
      p.y+=4*pull;
    },true);
  } else if (id === 'tennis' || id === 'golf') {
    const outside = id==='tennis';
    const path: Vec3[] = outside ? [[-231,1075,55],[-235.6,1068,52],[-239,1060,52],[-241,1050,53],[-242,1040,55]]
      : [[-186.1,1056.8,71.25],[-185.9,1052,76],[-186.1,1045,80],[-189,1038,84],[-193,1030,88]];
    for(let i=-3;i<=3;i++) {
      surface(path,(p,t,a,c) => {
        const split = c*Math.exp(-(((t-.35)*6)**2));
        const width = .37*(.7+.3*Math.sin(Math.PI*t));
        p.z += width*Math.sin(a)+i*.79*(.6+.65*Math.sin(Math.PI*t))+(i<0?-1:1)*split*1.25;
        p.x += width*Math.cos(a)+(outside?-1:1)*(.7+split*.7);
      });
    }
  } else throw new Error('지원하지 않는 설명 모형입니다.');
  // Middle fibre, row 17, side 2. The outermost fibre is behind the humerus at this angle.
  // On the upper labrum use the exposed lip beside the biceps attachment.
  const landmark = id === 'golf' ? { piece: 3, index: 17 * 16 + 2 }
    : id === 'slap' ? { piece: 0, index: 4 * 16 + 9 } : undefined;
  return { group, landmark, update(change:number) { updates.forEach(fn => fn(change)); },
    dispose() { group.children.forEach(mesh => (mesh as T.Mesh).geometry.dispose()); material.dispose(); } };
}
