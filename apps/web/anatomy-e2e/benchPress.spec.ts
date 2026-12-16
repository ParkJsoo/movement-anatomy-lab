import { expect, test } from '@playwright/test';
import { dragBar } from './dragBar';

test.use({reducedMotion:'reduce'});

test('벤치프레스에서 바벨을 내리고 가슴을 따라가며 전신으로 복귀한다',async ({page,isMobile},info)=>{
  test.slow();
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  const slider = page.getByLabel('벤치프레스 재생 위치');
  const handle = button('바벨을 위아래로 끌어 높이 조절');
  await page.goto('/');
  const search = page.getByRole('searchbox');
  await search.fill('bench press');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/\?motion=bench-press$/);
  await expect(slider).toHaveValue('0',{timeout:15000});
  for (const [width,height] of (isMobile ? [[390,844]] : [[1440,960],[820,1080]])) {
    await page.setViewportSize({width,height});
    await expect(handle).toBeVisible();
    await expect.poll(async()=>Math.abs((await handle.boundingBox())!.x+22-width/2)).toBeLessThan(width*.16);
    const box = await dragBar(handle,isMobile,48);
    await expect.poll(async()=>(await handle.boundingBox())!.y-box.y).toBeGreaterThan(28);
    expect(Number(await slider.inputValue())).toBeGreaterThan(0);
    await page.screenshot({path:info.outputPath('press'+width+'.jpg'),scale:'css'});
    await button('자세 되돌리기').click();
    await expect(slider).toHaveValue('0');
  }
  await handle.press('ArrowDown');
  await expect(slider).not.toHaveValue('0');
  await button('가슴 앞').click();
  await expect(slider).toHaveValue('500');
  await button('구조 찾기').click();
  await page.getByRole('searchbox').fill('큰가슴근 복장갈비부분');
  await page.getByRole('button',{name:/오른쪽 큰가슴근 복장갈비부분/}).click();
  await expect(handle).toBeHidden();
  await page.screenshot({path:info.outputPath('chest.jpg'),scale:'css'});
  await button('선택만 보기').click();
  await expect(handle).toBeHidden();
  await slider.press('End');
  await expect(slider).toHaveValue('1000');
  await expect(page.locator('.fb-picked')).toContainText('오른쪽 큰가슴근 복장갈비부분');
  await button('주변 복원').click();
  await expect(handle).toBeHidden();
  await button('전신').click();
  await expect(handle).toBeVisible();
  await button('재생').click();
  await expect(slider).not.toHaveValue('1000');
  await button('일시정지').click();
  await button('처음 자세').click();
  await expect(slider).toHaveValue('0');
});
