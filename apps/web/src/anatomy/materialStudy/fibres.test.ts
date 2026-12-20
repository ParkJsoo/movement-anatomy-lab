import { DoubleSide, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import pull from '../fullBody/pullUp';
import { atlasMeshes } from '../fullBody/rigChecks';


it('두 동작의 변형 표면에 같은 결 좌표가 유지되고 근사 밝기는 범위 안에 있다',async()=>{
  const model=new Group();
  model.add(...await atlasMeshes());
  pull.addSurfaces!(model);
  const meshes=model.children as Mesh[];
  const rig=pull.bind(meshes);
  const fields=meshes.filter(m=>m.userData.layer==='muscle').map(mesh=>{
    const material=pull.muscleMaterial!(mesh);
    const paint=mesh.geometry.attributes.fibre;
    expect(paint.count).toBe(mesh.geometry.attributes.position.count);
    material.dispose();
    expect(paint.array.every((v,i)=>Number.isFinite(v) && (i%3!==2 || (v>=0 && v<=1))),mesh.name).toBe(true);
    return {mesh,paint};
  });
  expect(fields).toHaveLength(170);
  const lats=fields.filter(({mesh})=>mesh.name.startsWith('latissimus-'));
  expect(lats).toHaveLength(2);
  expect(lats[0].paint.array.every((v,i)=>Math.abs(v-lats[1].paint.array[i])<.001)).toBe(true);
  for (const alternate of [false,true]) for (const t of [0,.25,.5,.75,1]) {
    rig.apply(t,alternate,true);
    for (const {mesh,paint} of fields) {
      expect(mesh.geometry.getAttribute('fibre')).toBe(paint);
      expect(mesh.geometry.getAttribute('position').count).toBe(paint.count);
    }
  }
  // The moving axillary fold projects beyond the neutral box at 25%.
  rig.apply(.25,false,true);
  const lat=lats.find(s=>s.mesh.name==='latissimus-left')!.mesh;
  lat.material=new MeshStandardMaterial({side:DoubleSide});
  const ray=new Raycaster(new Vector3(.185617,1.198295,-1),new Vector3(0,0,1));
  expect(ray.intersectObject(lat).length).toBeGreaterThan(0);
  rig.dispose?.();
});
