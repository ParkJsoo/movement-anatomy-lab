import { expect, test } from '@playwright/test';

test.beforeEach(async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'오른팔 직접 조작 자료 필요');
  test.setTimeout(90000);
  await page.goto('/anatomy/studies?joint=reach');
  await expect(page.locator('[data-goal]')).toBeVisible({timeout:20000});
});

test('고리를 범위 밖으로 끌었다 돌아오고 회전과 관절 전환 후에도 목표가 유지된다',async ({page})=>{
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const handle=page.locator('[data-goal]');
  const angles=page.locator('.hand-reading b');
  const status=page.locator('.hand-reading [role=status]');
  await expect(angles).toHaveText(['0°','0°']);
  await button('중간').click();
  await expect(angles).toHaveText(['35°','13°']);
  await expect(status).toHaveText('목표 도달');
  await page.waitForFunction(()=>{
    const grip=document.querySelector<HTMLElement>('[data-goal]')!;
    return grip.offsetLeft > grip.parentElement!.clientWidth/2;
  });
  const box=(await handle.boundingBox())!;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x-38,y-12,{steps:5});
  await expect(status).toHaveText('범위 밖');
  await page.mouse.move(x,y,{steps:6});
  await page.mouse.up();
  await expect(angles).toHaveText(['35°','13°']);
  await expect(status).toHaveText('목표 도달');
  await handle.press('ArrowLeft');
  await expect(angles.nth(1)).not.toHaveText('13°');
  await handle.press('ArrowRight');
  await expect(angles).toHaveText(['35°','13°']);
  await button('비스듬히').click();
  await expect(handle).toHaveCount(0);
  await button('옆에서 조작').click();
  await expect(handle).toBeVisible();
  await button('끝').click();
  await expect(angles).toHaveText(['75°','26°']);
  await button('아래팔 돌리기').click();
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow','0');
  await button('굽힘·폄').click();
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow','0');
  await button('손끝 목표').click();
  await expect(angles).toHaveText(['75°','26°']);
  await button('원래 장면으로').click();
  await expect(page).toHaveURL(/studies$/);
});

test('거리와 방향을 조절하고 부착부를 따라가며 두 각도를 확인한다',async ({page})=>{
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const distance=page.getByLabel('팔꿈치에서 목표까지 거리');
  const angle=page.getByLabel('아래쪽 기준 목표 방향');
  const status=page.locator('.hand-reading [role=status]');
  await button('범위 밖 예시').click();
  await expect(status).toHaveText('범위 밖');
  await expect(page.locator('.elbow-arcs line')).toBeVisible();
  await distance.fill('390');
  await expect(status).toHaveText('목표 도달');
  await angle.fill('12');
  await expect(status).toHaveText('범위 밖');
  await angle.fill('52');
  await expect(status).toHaveText('목표 도달');
  await page.getByRole('dialog').getByRole('combobox').selectOption('FJ1486');
  await button('부착과 경로 보기').click();
  await page.locator('.attachment-point').last().click();
  await expect(button('전체 보기')).toBeVisible();
  await expect(page.getByText('목표 방향과 거리를 바꿔 보세요.')).toBeVisible();
  await distance.fill('385');
  await expect(status).toHaveText('목표 도달');
  await expect(page.locator('.attachment-track')).toBeVisible();
  await button('전체 보기').click();
  await expect(page.locator('[data-goal]')).toBeVisible();
  await expect(distance).toHaveValue('385');
});

test('옆면의 띠를 눌러 목표를 옮기고 확대 후 다시 찾는다',async ({page,isMobile})=>{
  const zone=page.locator('[data-zone]');
  const {x,y}=await zone.evaluate(path=>{
    const p=path as unknown as SVGPathElement;
    const box=p.getBBox();
    const stage=path.closest('svg')!.getBoundingClientRect();
    const y=box.y+box.height*.55;
    const xs=[];
    for(let x=box.x;x<=box.x+box.width;x+=.5)
      if (p.isPointInFill(new DOMPoint(x,y))) xs.push(x);
    return {x:stage.left+xs[Math.floor(xs.length/2)],y:stage.top+y};
  });
  if (isMobile) await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
  const angles=page.locator('.hand-reading b');
  await expect(angles.first()).not.toHaveText('0°');
  await expect(angles.last()).not.toHaveText('0°');
  await expect(page.locator('.hand-reading [role=status]')).toHaveText('목표 도달');
  const before=await angles.allTextContents();
  for(let i=0;i<6;i++) await page.getByRole('button',{name:'모형 확대',exact:true}).click();
  await expect(page.locator('[data-goal]')).toHaveCount(0);
  await page.getByRole('button',{name:'목표 고리 다시 보기'}).click();
  await expect(page.locator('[data-goal]')).toBeVisible();
  await expect(angles).toHaveText(before);
});

test('목표를 상단 양 모서리에 놓아도 수치나 확대 버튼에 가리지 않고 다시 잡힌다',async ({page})=>{
  const stage=(await page.locator('.elbow-stage').boundingBox())!;
  const grip=page.locator('[data-goal]');
  const y=stage.y+34;
  for (const x of [stage.x+stage.width-34,stage.x+34,stage.x+stage.width/2]) {
    const box=(await grip.boundingBox())!;
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await page.mouse.move(x,y,{steps:5});
    await page.mouse.up();
    await expect.poll(()=>page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.hasAttribute('data-goal'),{x,y})).toBe(true);
    const ring=(await grip.boundingBox())!;
    for (const selector of ['.hand-reading','.elbow-zoom']) {
      const rect=(await page.locator(selector).boundingBox())!;
      expect(rect.y>=ring.y+ring.height || rect.x>=ring.x+ring.width || rect.x+rect.width<=ring.x).toBe(true);
    }
  }
});

test('확대해 고리가 화면 밖으로 나가도 캔버스 높이와 팔 자세를 유지한다',async ({page,isMobile})=>{
  if (!isMobile) await page.setViewportSize({width:1440,height:940});
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const stage=page.locator('.elbow-stage');
  const height=(await stage.boundingBox())!.height;
  await button('끝').click();
  for (let i=0;i<5;i++) await button('모형 확대').click();
  await expect(button('목표 고리 다시 보기')).toBeVisible();
  const heights=await stage.evaluate(async el=>{
    const samples=new Set();
    for (let i=0;i<10;i++) {
      await new Promise(requestAnimationFrame);
      samples.add(el.getBoundingClientRect().height);
    }
    return [...samples];
  });
  expect(heights).toEqual([height]);
  await button('시작').click();
  for (let i=0;i<8;i++) await button('모형 확대').click();
  await expect(button('목표 고리 다시 보기')).toBeVisible();
  const {x,y}= (await stage.boundingBox())!;
  await page.mouse.move(x+25,y+height/2-10);
  await page.mouse.down();
  await page.mouse.move(x+30,y+height/2-9);
  await page.mouse.up();
  await button('목표 고리 다시 보기').click();
  await expect(page.locator('[data-goal]')).toBeVisible();
  await expect(page.locator('.hand-reading b')).toHaveText(['0°','0°']);
});
