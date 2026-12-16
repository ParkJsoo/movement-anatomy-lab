import { Matrix4, Mesh, PlaneGeometry, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { bindSurface } from './bindSurface';

it('한 개의 강체는 중심을 한 번만 묶고 행렬만 갱신한다',()=>{
  const mesh = new Mesh(new PlaneGeometry());
  const transform = new Matrix4();
  let calls = 0;
  const pose = bindSurface(mesh,{rigid:true,sample:p=>{
    calls++;
    expect(p.length()).toBe(0);
    return {start:transform};
  }});
  transform.makeRotationZ(.4);
  pose();
  expect(mesh.matrix.equals(transform)).toBe(true);
  transform.identity();
  pose();
  expect(mesh.matrix.equals(transform)).toBe(true);
  expect(calls).toBe(1);
});

it('첫 행렬이 같아도 끝 행렬과 정점별 변형을 따로 적용하고 원위치로 복귀한다',()=>{
  const mesh = new Mesh(new PlaneGeometry());
  const pos = mesh.geometry.getAttribute('position');
  const rest = pos.array.slice();
  const start = new Matrix4(), left = new Matrix4(), right = new Matrix4();
  const pose = bindSurface(mesh,{
    rigid:false, sample:p=>({start,end:p.x<0 ? left : right,mix:.5}),
    offset:p=>p.y>0 ? new Vector3(0,0,.1) : undefined,
  });
  left.makeTranslation(-2,0,0);
  right.makeTranslation(2,0,0);
  for (const t of [1,.5,1]) {
    pose(t);
    expect(pos.getX(0)).toBe(-1.5);
    expect(pos.getX(1)).toBe(1.5);
    expect(pos.getZ(0)).toBeCloseTo(.1*t);
    expect(pos.getZ(2)).toBe(0);
    expect(mesh.geometry.boundingBox!.max.z).toBeCloseTo(.1*t);
    expect(mesh.geometry.boundingSphere!.radius).toBeGreaterThan(1.5);
  }
  left.identity();
  right.identity();
  pose(0);
  expect(pos.array).toEqual(rest);
});

it('하나의 행렬을 공유하는 표면도 근육 변형을 생략하지 않는다',()=>{
  const mesh = new Mesh(new PlaneGeometry());
  const start = new Matrix4();
  const pose = bindSurface(mesh,{rigid:false,sample:()=>({start}),offset:()=>new Vector3(0,0,.1)});
  pose(.5);
  expect(mesh.geometry.getAttribute('position').getZ(1)).toBeCloseTo(.05);
});
