import { expect, test } from '@playwright/test';

test.beforeEach(() => {
  test.skip(!process.env.ANATOMY_ELBOW_TEST, '두 관절의 직접 조작 자료가 있는 카탈로그');
  test.setTimeout(75000);
});

for (const wrist of [true,false]) {
  const mode=wrist?'좌우 기울이기':'아래팔 돌리기';
  test(mode+'에서 직접 끌기·부착 경로·반전과 기존 자세 복귀',async({page})=>{
    const joint=wrist?'wrist':'elbow';
    await page.goto('/anatomy/studies?joint='+joint);
    const dialog=page.getByRole('dialog');
    const click=async(name:string)=>dialog.getByRole('button',{name,exact:true}).click();
    const slider=dialog.getByRole('slider'), select=dialog.getByRole('combobox');
    await expect(slider).toBeVisible({timeout:20000});
    if (!wrist) {
      await click('엄지 위에 가까움');
      await expect(dialog.locator('canvas')).toHaveAccessibleName(/엄지/);
    }
    await slider.press('Shift+ArrowRight');
    await click(mode);
    await expect(slider).toHaveAttribute('aria-valuenow','0');
    await click('부착과 경로 보기');
    const line=dialog.locator('.attachment-track polyline').first();
    await expect(line).toBeVisible();
    const points=await line.getAttribute('points');
    const handle=async()=>{
      const box=(await slider.boundingBox())!;
      return {x:box.x+box.width/2,y:box.y+box.height/2};
    };
    const start=await handle();
    // Follow the guide arc with the actual mouse, including overshoot.
    const offset=await dialog.locator('.elbow-arcs > path').first().evaluate((el:SVGPathElement)=>{
      const a=el.getPointAtLength(0),b=el.getPointAtLength(el.getTotalLength());
      return {x:b.x-a.x,y:b.y-a.y};
    });
    const min=await slider.getAttribute('aria-valuemin'),max=await slider.getAttribute('aria-valuemax');
    expect(Number(max)).toBeGreaterThan(0);
    if (wrist) expect(Number(min)).toBeLessThan(0);
    await page.mouse.move(start.x,start.y);
    await page.mouse.down();
    for (const [sign,limit] of [[1,max],[-1,min],[1,max]] as const) {
      await page.mouse.move(start.x+sign*offset.x*1.1,start.y+sign*offset.y*1.1,{steps:8});
      await expect(slider).toHaveAttribute('aria-valuenow',limit!);
    }
    await page.mouse.up();
    await expect(line).not.toHaveAttribute('points',points!);
    await select.selectOption(wrist?'FJ1473':'FJ1487');
    await expect(dialog.locator('.attachment-info')).toContainText(wrist?'콩알뼈':'노뼈');
    await expect(slider).toHaveAttribute('aria-valuenow',max!);
    const stageHeight=async()=>dialog.locator('.elbow-stage').evaluate(el=>el.clientHeight);
    const before=await stageHeight();
    await dialog.locator('.attachment-point').last().click();
    const closeup=dialog.getByRole('slider',{name:'부착부 확대 각도 조절'});
    await expect(closeup).toBeInViewport();
    expect(await stageHeight()).toBe(before);
    const area=(await dialog.locator('.elbow-stage').boundingBox())!;
    const cx=area.x+area.width/2,cy=area.y+area.height/2;
    await page.mouse.move(cx,cy);
    await page.mouse.down();
    await page.mouse.move(cx+24,cy+12,{steps:4});
    await page.mouse.up();
    await expect(closeup).toHaveValue(max!);
    await closeup.fill('4.5');
    await expect(closeup).toHaveAttribute('aria-valuetext',/4.5°/);
    await click('전체 보기');
    await expect(slider).toHaveAttribute('aria-valuenow','4.5');
    await slider.press('End');
    await click('관절 확대');
    await expect(slider).toBeInViewport();
    await click('굽힘·폄');
    if (!wrist) await expect(dialog.locator('canvas')).toHaveAccessibleName(/엄지/);
    await expect(slider).toHaveAttribute('aria-valuenow','5');
    await expect(select).toHaveValue(wrist?'FJ1473':'FJ1487');
    if (!wrist) {
      await dialog.locator('.attachment-point').last().click();
      await closeup.fill('75');
      await expect(closeup).toHaveValue('75');
      const endpoint=dialog.locator('.attachment-track g').last();
      const stage=dialog.locator('.elbow-stage');
      await expect.poll(async()=> {
        const rect=(await stage.boundingBox())!;
        return endpoint.evaluate((el:SVGGElement)=>{
          const matrix=el.transform.baseVal.getItem(0).matrix;
          return [matrix.e,matrix.f];
        }).then(([x,y])=>Math.hypot(x-rect.width/2,y-rect.height/2));
      }).toBeLessThan(1);
      await click('전체 보기');
    }
    await click(mode);
    await expect(slider).toHaveAttribute('aria-valuenow',max!);
    await select.selectOption(wrist?'FJ3354':'FJ3391');
    await expect(line).toHaveCount(0);
    await slider.press('Home');
    await expect(slider).toHaveAttribute('aria-valuenow',min!);
    await click('원래 장면으로');
    await expect(dialog).toHaveCount(0);
  });
}
