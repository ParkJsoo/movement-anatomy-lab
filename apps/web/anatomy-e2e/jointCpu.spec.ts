import { expect, test } from '@playwright/test';

test('WebGL 2 비활성 환경에서도 실제 깊이와 회전을 유지하고 원래 운동으로 복귀한다',async({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST);
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement, type:string,...args:unknown[]){
      return type.startsWith('webgl') ? null : Reflect.apply(get,this,[type,...args]);
    } as typeof get;
  });
  await page.goto('/anatomy/studies?study=elbow-flexion');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await button('팔꿈치 직접 움직이기').click();
  const dialog=page.getByRole('dialog'), handle=dialog.getByRole('slider');
  const pixels=()=>dialog.locator('canvas[data-render=cpu]').evaluate((el:HTMLCanvasElement)=>{
    const data=el.getContext('2d')!.getImageData(0,0,el.width,el.height).data;
    let solid=0,transparent=0,sum=0;
    for(let i=3;i<data.length;i+=4) {
      if(data[i]===255) {solid++;sum+=i;}
      else if(data[i]>0) transparent++;
    }
    return {solid,transparent,sum};
  });
  await expect(handle).toBeVisible({timeout:20000});
  await expect(dialog.getByText('CPU로 3D 표시 중')).toBeVisible();
  const start=await pixels();
  expect(start.solid).toBeGreaterThan(1000);
  expect(start.transparent).toBeGreaterThan(100);
  await handle.press('End');
  await expect.poll(async()=>(await pixels()).sum).not.toBe(start.sum);
  const end=await pixels();
  await dialog.getByRole('button',{name:'비스듬히'}).click();
  await expect.poll(async()=>(await pixels()).sum).not.toBe(end.sum);
  await expect(handle).toHaveAttribute('aria-valuenow','75');
  const oblique=await pixels();
  await dialog.locator('canvas').dispatchEvent('contextlost');
  await dialog.getByRole('button',{name:'3D 다시 시도'}).click();
  await expect(handle).toHaveAttribute('aria-valuenow','75');
  await expect.poll(pixels).toEqual(oblique);
  await button('원래 장면으로').click();
  await expect(dialog).toHaveCount(0);
  await expect(button('재생')).toBeVisible();
});
