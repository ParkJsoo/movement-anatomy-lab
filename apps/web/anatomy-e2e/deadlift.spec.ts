import { expect, test } from '@playwright/test';

test.use({reducedMotion:'reduce'});

test('검색한 데드리프트에서 바벨을 들어 올리고 허벅지 뒤쪽을 따로 본다',async ({page,isMobile},info)=>{
  test.slow();
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  const slider = page.getByLabel('데드리프트 재생 위치');
  const handle = button('바벨을 위아래로 끌어 높이 조절');
  await page.goto('/');
  const search = page.getByRole('searchbox');
  await search.fill('데드리프트');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/\?motion=deadlift$/);
  await expect(slider).toHaveValue('0',{timeout:15000});
  for (const [width,height] of (isMobile ? [[390,844]] : [[1440,960],[820,1080]])) {
    await page.setViewportSize({width,height});
    await expect(handle).toBeVisible();
    await expect.poll(async()=>Math.abs((await handle.boundingBox())!.x+22-width/2)).toBeLessThan(width*.1);
    const box = (await handle.boundingBox())!;
    const x=box.x+box.width/2, y=box.y+box.height/2;
    expect(Math.abs(x-width/2)).toBeLessThan(width*.1);
    if (isMobile) {
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-65}]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await touch.detach();
    } else {
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x,y-65,{steps:4});
      await page.mouse.up();
    }
    await expect.poll(async()=>Math.abs((await handle.boundingBox())!.y-box.y+65)).toBeLessThan(3);
    expect(Number(await slider.inputValue())).toBeGreaterThan(0);
    await page.screenshot({path:info.outputPath('lift'+width+'.jpg'),scale:'css'});
    await button('자세 되돌리기').click();
    await expect(slider).toHaveValue('0');
  }
  await handle.press('ArrowUp');
  await expect(slider).not.toHaveValue('0');
  await button('선 자세').click();
  await expect(slider).toHaveValue('500');
  await button('구조 찾기').click();
  await page.getByRole('searchbox').fill('반힘줄근');
  await page.getByRole('button',{name:/오른쪽 반힘줄근/}).click();
  await button('선택만 보기').click();
  await expect(handle).toBeHidden();
  await slider.press('End');
  await expect(slider).toHaveValue('1000');
  await expect(page.locator('.fb-picked')).toContainText('오른쪽 반힘줄근');
  await button('주변 복원').click();
  await button('전신').click();
  await expect(handle).toBeVisible();
  await button('재생').click();
  await expect(slider).not.toHaveValue('1000');
  await button('일시정지').click();
  await button('처음 자세').click();
  await expect(slider).toHaveValue('0');
});
