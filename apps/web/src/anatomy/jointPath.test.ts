import { expect, it, vi } from 'vitest';
import { OrthographicCamera, Vector2, Vector3 } from 'three';
import { projectedPath, type ExtraPath } from './jointPath';

const camera = new OrthographicCamera(-100,100,100,-100,1,800);
camera.position.z = 300;
camera.updateMatrixWorld();

const path:ExtraPath = {
  kind:'deviation', min:-15, max:10, axis:new Vector3(0,0,1), pivot:new Vector3(),
  wrist:new Vector3(0,-80,0), write:vi.fn(),
  handleAt(a) { return this.wrist.clone().applyAxisAngle(this.axis,a*Math.PI/180).addScalar(.002*a*a); },
};

it('비대칭 경로에서 근육을 잡은 지점과 중립, 양 끝과 반전을 보존한다',()=>{
  const project = (a:number) => {
    const p=path.handleAt(a).project(camera);
    return new Vector2(p.x*180+35, -p.y*180-48);
  };
  const change=vi.fn();
  const move=projectedPath(path,camera,360,360)!(project(-3.75),-3.75,change);
  for (const a of [25,9.25,0,-18,-3.75,0]) {
    move(project(a));
    expect(change.mock.lastCall![0]).toBeCloseTo(Math.min(10,Math.max(-15,a)),5);
  }
  move(new Vector2(NaN,1));
  expect(change).toHaveBeenCalledTimes(6);
});

it('회전이 겹치거나 작게 투영되면 잘못된 방향으로 끌리지 않는다',()=>{
  expect(projectedPath(path,camera,10,10)).toBeNull();
  const folded={...path,kind:'turn' as const,min:0,max:70,
    handleAt:(a:number)=>new Vector3(Math.cos((a-10)*Math.PI/180)*80,0,0)};
  expect(projectedPath(folded,camera,400,400)).toBeNull();
  expect(projectedPath({...folded,handleAt:a=>new Vector3(a,0,0)},camera,400,400)).not.toBeNull();
});
