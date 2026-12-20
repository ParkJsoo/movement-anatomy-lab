import { expect, test } from '@playwright/test';
import { dragBar } from './dragBar';

test.use({reducedMotion:'reduce'});

for (const [query,id,label,cue,part] of [
  ['턱걸이','pull-up','풀업','턱이 봉 위로'],
  ['매달려 무릎 올리기','hanging-knee-raise','행잉 니 레이즈','무릎 위로','무릎'],
  ['매달려 다리 올리기','hanging-leg-raise','행잉 레그 레이즈','다리 위로','발목'],
  ['scapular pull-up','scapular-pull-up','견갑 풀업','어깨 내리기'],
]) {
  test(label+'에서 높이를 조절하고 근육을 따라간 뒤 복원한다',async({page,isMobile},info)=>{
    test.slow();
    const button = (name:string)=>page.getByRole('button',{name,exact:true});
    await page.goto('/');
    const input = page.getByRole('searchbox');
    await input.fill(query);
    await input.press('Enter');
    await expect(page).toHaveURL('/?motion='+id);
    const slider = page.getByLabel(label+' 재생 위치',{exact:true});
    const handle = button(part ? part+'을 위아래로 끌어 높이 조절' : '골반을 위아래로 끌어 풀업 높이 조절');
    await expect(slider).toHaveValue('0',{timeout:20000});
    if (id==='pull-up') {
      await expect(button('철봉 고정')).toHaveAttribute('aria-pressed','true');
      await button('전신 맞춤').click();
    }
    await expect(page.getByText((part ?? '골반')+' 끌기',{exact:true})).toBeVisible();
    for (const [width,height] of (isMobile ? [[390,844]] : [[1440,960],[820,1080]])) {
      await page.setViewportSize({width,height});
      await expect(handle).toBeVisible();
      await handle.click({trial:true});
      await expect.poll(async()=>Math.abs((await handle.boundingBox())!.x+22-width/2)).toBeLessThan(width*.18);
      const box = await dragBar(handle,isMobile,-64);
      await expect.poll(async()=>box.y-(await handle.boundingBox())!.y).toBeGreaterThan(2);
      await expect(slider).not.toHaveValue('0');
      await button('자세 되돌리기').click();
      await expect(slider).toHaveValue('0');
      await page.screenshot({path:info.outputPath(id+width+'.jpg'),scale:'css'});
    }
    await button(id==='pull-up'?'최고점 · 턱이 봉 위로':cue).click();
    await expect(slider).toHaveValue('500');
    const bones = button('광배근과 뼈 보기');
    if (part) await expect(bones).toHaveCount(0);
    else {
      await bones.click();
      await expect(bones).toHaveAttribute('aria-pressed','true');
      await expect(slider).toHaveValue('500');
      await expect(handle).toBeVisible();
      await bones.click();
    }
    await button('구조 찾기').click();
    await page.getByRole('searchbox').fill(part ? '큰허리근' : '광배근');
    await page.getByRole('button',{name:part ? /오른쪽 큰허리근/ : /오른쪽 넓은등근/}).click();
    await button('선택만 보기').click();
    await expect(handle).toBeHidden();
    if (!part) {
      await bones.click();
      await expect(handle).toBeVisible();
      await bones.click();
      await expect(handle).toBeHidden();
      await expect(button('주변 복원')).toBeVisible();
    }
    await slider.press('End');
    await expect(slider).toHaveValue('1000');
    await expect(page.locator('.fb-picked')).toContainText(part ? '오른쪽 큰허리근' : '오른쪽 넓은등근');
    await button('주변 복원').click();
    await button('전신').click();
    await expect(handle).toBeVisible();
    await button('재생').click();
    await expect(slider).not.toHaveValue('1000');
    if (!part) await bones.click();
    await button('일시정지').click();
    if (!part) {
      await button('표시층').click();
      await button('모두 표시').click();
      await expect(bones).toHaveAttribute('aria-pressed','false');
    }
  });
}

test('검색에서 열린 풀업과 견갑 풀업을 같은 단계에서 왕복하고 어깨뼈 선택과 시점을 유지한다',async ({page})=>{
  test.slow();
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/');
  const search = page.getByRole('searchbox');
  await search.fill('광배근');
  await search.press('Enter');
  await button('최고점 · 턱이 봉 위로').click({timeout:20000});
  const canvas = page.locator('canvas').first();
  await canvas.evaluate(node=>node.dataset.comparison='same');
  await button('재생 속도 변경').click();
  await button('견갑 풀업').click();
  await expect(page).toHaveURL('/?motion=scapular-pull-up&view=lats');
  await expect(button('견갑 풀업')).toHaveAttribute('aria-pressed','true');
  await expect(button('광배근과 뼈 보기')).toHaveAttribute('aria-pressed','true');
  await expect(button('재생 속도 변경')).toHaveText('0.5×');
  const slider = page.getByRole('slider');
  await expect(slider).toHaveValue('500');
  await expect(slider).toHaveAttribute('aria-valuetext','최고점');
  await expect(canvas).toHaveAttribute('aria-label',/전신 견갑 풀업/);
  await expect(button('어깨 내리기')).toBeVisible();
  await button('구조 찾기').click();
  const rows = page.locator('.body-list button');
  await expect(rows.nth(0)).toContainText('왼쪽 넓은등근');
  await expect(rows.nth(2)).toContainText('왼쪽 어깨뼈');
  await expect(rows.nth(4)).toContainText('왼쪽 위팔뼈');
  await rows.nth(2).click();
  await slider.press('ArrowRight');
  await button('풀업').click();
  await expect(slider).toHaveValue('501');
  await expect(slider).toHaveAttribute('aria-valuetext',/하강/);
  await expect(page.locator('.fb-picked')).toContainText('왼쪽 어깨뼈');
  await button('선택만 보기').click();
  await button('견갑 풀업').click();
  await expect(button('주변 복원')).toBeVisible();
  await button('선택 해제').click();
  await button('처음 자세').click();
  await expect(slider).toHaveAttribute('aria-valuetext','매달림');
  await button('재생').click();
  await button('풀업').click();
  await button('일시정지').click();
  await expect(canvas).toHaveAttribute('data-comparison','same');
  await button('검색으로 돌아가기').click();
  await expect(search).toHaveValue('광배근',{timeout:20000});
});
