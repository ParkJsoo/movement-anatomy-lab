import { BoxGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ground } from './ground';

// The top follows the three posterior contacts on the pinned atlas, with
// a shallow depression under the upper back. Stage coordinates are mm.
export const padHeight = (z:number)=>416-7*(1-MathUtils.smoothstep(Math.abs(z+235),55,230));

function cushion() {
  const geometry = new BoxGeometry(290,58,1160,22,8,68);
  const points = geometry.getAttribute('position');
  const p = new Vector3(), inner = new Vector3();
  const limit = new Vector3(130,14,565);
  const min = limit.clone().negate();
  for (let i=0;i<points.count;i++) {
    p.fromBufferAttribute(points,i);
    inner.copy(p).clamp(min,limit);
    p.sub(inner).setLength(15).add(inner);
    p.z -= 155;
    p.y += 387+(padHeight(p.z)-416)*MathUtils.smoothstep(p.y,-29,22);
    points.setXYZ(i,p.x,p.y,p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function flatBench(foot:Vector3) {
  const bench = new Group();
  const frame = new MeshStandardMaterial({color:0x46585a,metalness:.32,roughness:.47});
  const dark = new MeshStandardMaterial({color:0x243337,roughness:.84});
  const pad = new MeshStandardMaterial({color:0x325657,roughness:.76});
  const seam = new MeshStandardMaterial({color:0x659491});
  const shadows:ReturnType<typeof ground>[] = [];
  function beam(material:MeshStandardMaterial,w:number,h:number,d:number,x:number,y:number,z:number,r=4) {
    const mesh = new Mesh(new RoundedBoxGeometry(w,h,d,2,r),material);
    mesh.position.set(x,y,z);
    bench.add(mesh);
  }
  bench.add(new Mesh(cushion(),pad));
  beam(seam,281,6,1151,0,359,-155,3);
  beam(dark,271,12,1141,0,350,-155);
  beam(frame,65,65,1090,0,312,-155);
  for (const z of [-602,292]) {
    beam(frame,62,257,65,0,164,z);
    beam(frame,457,44,65,0,28,z);
    beam(frame,82,28,136,0,274,z);
    for (const side of [-1,1]) beam(dark,52,55,77,211*side,27.5,z,7);
    const shadow = ground(210,0);
    shadow.position.z = z;
    shadow.scale.set(1,.5,1);
    shadows.push(shadow);
  }
  const soles = ground(foot.x,0);
  soles.position.z = foot.z+55;
  shadows.push(soles);
  for (const shadow of shadows) bench.add(shadow);
  // Reveal the back when orbiting below the pad. Keep the equipment out
  // of the picking set so a tap still selects the underlying anatomy.
  for (const material of [pad,seam,frame,dark]) {
    material.transparent = true;
    material.onBeforeRender = (_renderer,_scene,camera)=>{
      material.opacity = MathUtils.smoothstep(camera.matrixWorld.elements[9],-.24,.02);
      material.depthWrite = material.opacity===1;
    };
  }
  return {bench,dispose() {
    for (const item of bench.children) if (item instanceof Mesh) item.geometry.dispose();
    for (const material of [pad,seam,frame,dark]) material.dispose();
    for (const shadow of shadows) shadow.material.dispose();
  }};
}
