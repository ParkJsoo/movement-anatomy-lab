import { Group, OrthographicCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { pullArms } from '../fullBody/pullArms';
import { fixedView, fitCamera, mountBar } from './view';

it('철봉과 전신 시점에서 봉 양끝과 머리가 모든 화면에 들어온다',()=>{
  const bar=new Group();
  bar.position.copy(pullArms(0).bar).multiplyScalar(1000);
  const posts=mountBar(bar);
  bar.updateMatrixWorld();
  expect(posts.children.every(m=>m.parent?.parent===bar)).toBe(true);
  for (const id of ['bar','wide']) for (const [w,h] of [[390,585],[820,850],[1280,690],[844,266]]) {
    const camera=new OrthographicCamera(-1,1,1,-1,1,9000);
    expect(fixedView(id)).toBe(true);
    camera.position.set(0,id==='wide'?1100:1510,-3400);
    camera.lookAt(0,camera.position.y,0);
    fitCamera(camera,id,w,h);
    camera.updateMatrixWorld();
    const end=bar.position.clone().setX(614).project(camera);
    expect(Math.max(Math.abs(end.x),Math.abs(end.y))).toBeLessThan(1);
    for (const straight of [true,false]) for (let step=0;step<=20;step++) {
      const body=bar.position.clone().addScaledVector(pullArms(step/20,straight).bar,-1000);
      expect(new Vector3(0,1640,0).add(body).project(camera).y).toBeLessThan(1);
      if (id==='wide') expect(body.project(camera).y).toBeGreaterThan(-1);
    }
  }
  for (const id of ['back','front','angle','close']) expect(fixedView(id)).toBe(false);
});
