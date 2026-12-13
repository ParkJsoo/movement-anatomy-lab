import { describe, expect, it, vi } from 'vitest';
import { Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Scene } from 'three';
import { jointPixelRatio, jointRenderer } from './jointRenderer';

describe('직접 조작 화면의 렌더링 해상도',()=>{
  it('표준 화면에서 CPU와 WebGL 모두 윤곽선을 촘촘히 그리며 드래그 중에도 CSS 해상도를 유지한다',()=>{
    for (const cpu of [true,false]) {
      const atRest=jointPixelRatio(cpu,false,1,798,643);
      const inMotion=jointPixelRatio(cpu,true,1,798,643);
      expect(atRest).toBeGreaterThanOrEqual(cpu ? 2 : 1.5);
      expect(inMotion).toBeGreaterThanOrEqual(1);
      expect(inMotion).toBeLessThanOrEqual(atRest);
    }
  });
  it('고밀도 기기와 큰 창에서는 긴 변과 전체 픽셀 예산을 모두 지킨다',()=>{
    for (const cpu of [true,false]) for (const dragging of [true,false])
      for (const [w,h] of [[390,410],[820,590],[798,780],[1920,1080],[4000,100],[100,4000]]) {
        const ratio=jointPixelRatio(cpu,dragging,3,w,h);
        expect(ratio).toBeGreaterThan(0);
        expect(Math.max(w,h)*ratio).toBeLessThanOrEqual(3072);
        expect(w*h*ratio*ratio).toBeLessThanOrEqual((dragging ? (cpu ? 780000 : 1500000) : 2600000)+1e-6);
      }
  });
});

it('CPU에서 카메라와 가장 가까운 반투명 면만 합성하며 뒷면과 이전 프레임은 제외한다',()=>{
  let frame:ImageData | undefined;
  const context={
    createImageData:(width:number,height:number)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
    putImageData:(image:ImageData)=>{frame=image;},
  };
  const mock=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
    kind=>kind==='2d' ? context as unknown as CanvasRenderingContext2D : null);
  try {
    const renderer=jointRenderer();
    for (const dragging of [true,false]) {
      const ratio=jointPixelRatio(true,dragging,2,798,643);
      renderer.setDrawingBufferSize(798,643,ratio);
      const {width,height}=renderer.domElement;
      expect(width).toBe(Math.floor(798*ratio));
      expect(height).toBe(Math.floor(643*ratio));
      expect(width*height).toBeLessThanOrEqual(dragging ? 780000 : 2600000);
    }
    renderer.setDrawingBufferSize(10,10,2);
    const camera=new OrthographicCamera(-1,1,1,-1,.1,10);
    camera.position.z=5;
    camera.updateMatrixWorld();
    const scene=new Scene();
    const plane=(z:number,color:number,opacity:number)=>new Mesh(new PlaneGeometry(2,2).translate(0,0,z),
      new MeshBasicMaterial({color,opacity,transparent:opacity<1}));
    const red=plane(0,0xff0000,1),green=plane(1,0x00ff00,.5),blue=plane(2,0x0000ff,.5);
    const pixel=()=>{
      renderer.render(scene,camera);
      expect(frame!.width).toBe(20);
      return Array.from(frame!.data.slice(84,88));
    };
    scene.add(blue,red,green);
    const blended=pixel();
    expect(blended[0]).toBeGreaterThan(0);
    expect(blended[1]).toBe(0);
    expect(blended[2]).toBeGreaterThan(0);
    expect(blended[3]).toBe(255);
    scene.add(blue);
    expect(pixel()).toEqual(blended);
    red.visible=false;
    expect(pixel()[3]).toBe(128);
    scene.add(plane(3,0xff0000,1));
    expect(pixel().slice(1)).toEqual([0,0,255]);
    scene.clear();
    expect(pixel()).toEqual([0,0,0,0]);
    renderer.dispose();
    expect(renderer.domElement.width).toBe(0);
  } finally { mock.mockRestore(); }
});
