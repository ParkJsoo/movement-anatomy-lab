import { expect, test } from '@playwright/test';

test.use({reducedMotion:'reduce'});

for (const [id,example] of [
  ['scapular-pull-up','오른쪽 어깨세모근 빗장부분'],
  ['bench-press','왼쪽 위팔노근'],
]) {
  test(id+'에서 보정한 형태로 열리고 같은 자세와 선택을 유지하며 비교한다',async({page})=>{
    test.slow();
    const button = (name:string)=>page.getByRole('button',{name,exact:true});
    await page.goto('/?motion='+id);
    const slider = page.getByRole('slider');
    await expect(button('보정 후')).toHaveAttribute('aria-pressed','true',{timeout:20000});
    await button('변화 확대').click();
    const selected = page.locator('.fb-picked');
    await expect(selected).toContainText(example);
    await expect(slider).not.toHaveValue('0');
    const phase = await slider.inputValue();
    await button('보정 전').click();
    await expect(button('보정 전')).toHaveAttribute('aria-pressed','true');
    await expect(slider).toHaveValue(phase);
    await expect(selected).toContainText(example);
    await button('재생').click();
    await button('보정 후').click();
    await expect(button('보정 후')).toHaveAttribute('aria-pressed','true');
    await expect(button('재생')).toBeVisible();
    await button('전신 맞춤').click();
    await expect(selected).toContainText(example);
    await expect(button('따라가기')).toBeVisible();
    await button('선택 해제').click();
    await expect(selected).toBeHidden();
  });
}

test('풀업은 고정 시점에서 비교·사선·전신과 각 자세를 같은 재생 상태에서 바꾼다',async({page})=>{
  test.slow();
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/?motion=pull-up');
  const slider=page.getByRole('slider');
  await expect(button('철봉 고정')).toHaveAttribute('aria-pressed','true',{timeout:20000});
  await expect(button('보정 전')).toBeHidden();
  for (const [i,label] of ['매달림','상승','최고점 · 턱이 봉 위로','하강','복귀'].entries()) {
    await button(label).click();
    await expect(slider).toHaveValue(String(250*i));
  }
  await button('형태 비교').click();
  await expect(button('보정 후')).toHaveAttribute('aria-pressed','true');
  const selected = page.locator('.fb-picked');
  const player = page.locator('.full-body');
  await expect(player).toHaveCSS('background-color','rgb(237, 241, 237)');
  await button('변화 확대').click();
  await expect(selected).toContainText('오른쪽 위팔두갈래근 긴갈래');
  const phase = await slider.inputValue();
  await button('보정 전').click();
  await expect(slider).toHaveValue(phase);
  await expect(selected).toContainText('오른쪽 위팔두갈래근 긴갈래');
  await button('견갑 풀업').click();
  await expect(player).toHaveCSS('background-color','rgb(237, 241, 237)');
  await expect(slider).toHaveValue(phase);
  await expect(button('보정 전')).toHaveAttribute('aria-pressed','true');
  await button('변화 확대').click();
  await expect(selected).toContainText('오른쪽 어깨세모근 빗장부분');
  await button('풀업').click();
  await button('변화 확대').click();
  await expect(selected).toContainText('오른쪽 위팔두갈래근 긴갈래');
  await button('보정 후').click();
  await expect(slider).toHaveValue(phase);
  await button('등 확대').click();
  await expect(button('따라가기')).toBeVisible();
  await button('선택 해제').click();
  await button('최고점 · 턱이 봉 위로').click();
  await expect(button('등 확대')).toHaveAttribute('aria-pressed','true');
  await button('재생').click();
  await expect(button('등 확대')).toHaveAttribute('aria-pressed','true');
  await button('상승').click();
  await button('사선').click();
  await button('확대').click();
  await button('보정 전').click();
  await expect(button('사선')).toHaveAttribute('aria-pressed','true');
  await expect(slider).toHaveValue('250');
  await button('형태 비교').click();
  await button('형태 비교').click();
  await expect(button('보정 후')).toHaveAttribute('aria-pressed','true');
  await button('전신 맞춤').click();
  await expect(button('골반을 위아래로 끌어 풀업 높이 조절')).toBeVisible();
  await expect(slider).toHaveValue('250');
  await page.setViewportSize({width:667,height:320});
  await button('골반을 위아래로 끌어 풀업 높이 조절').press('ArrowUp');
  await expect(button('자세 되돌리기')).toBeVisible();
  const views=page.getByRole('group',{name:'풀업 시점'});
  const bounds=(await views.boundingBox())!;
  expect(bounds.y+bounds.height).toBeLessThanOrEqual((await page.locator('.fb-console').boundingBox())!.y);
  await button('철봉 고정').click();
  await expect(button('철봉 고정')).toHaveAttribute('aria-pressed','true');
  await button('표시층').click();
  await expect(page.getByRole('dialog')).toBeVisible();
});
