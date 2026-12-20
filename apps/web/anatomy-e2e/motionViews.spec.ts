import { expect, test } from '@playwright/test';

test.use({reducedMotion:'reduce'});

for (const id of ['bench-press','pull-up','scapular-pull-up','squat','deadlift','hanging-knee-raise','hanging-leg-raise']) {
  test(id+'에서 확대·정보·전신을 오가도 보고 있던 자세와 선택을 지킨다',async({page})=>{
    test.slow();
    const button = (name:string)=>page.getByRole('button',{name,exact:true});
    await page.goto('/?motion='+id);
    const slider = page.getByRole('slider');
    await expect(slider).toBeVisible({timeout:20000});
    if (id==='bench-press') await button('가슴 앞').click();
    else await slider.fill('500');
    const selected = page.locator('.fb-picked');
    await expect(page.getByText(/형태 비교|변화 확대|보정 전|보정 후/)).toHaveCount(0);
    await button('확대').click();
    await expect(slider).toHaveValue('500');
    await expect(selected).toBeHidden();
    if (id==='bench-press') await button('어깨뼈').click();
    else {
      await button('구조 찾기').click();
      await page.getByRole('searchbox').fill('어깨뼈');
      await page.getByRole('button',{name:/^오른쪽 어깨뼈/}).first().click();
    }
    await expect(selected).toContainText('오른쪽 어깨뼈');
    await button('확대').click();
    await button('모형 정보').click();
    await expect(page.getByRole('dialog')).not.toContainText('변화 확대');
    await button('닫기').click();
    await expect(slider).toHaveValue('500');
    await button('전신 맞춤').click();
    await expect(selected).toContainText('오른쪽 어깨뼈');
    await expect(button('따라가기')).toBeVisible();
    await expect(slider).toHaveValue('500');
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
  for (const [i,label] of ['매달림','상승','최고점 · 턱이 봉 위로','하강','복귀'].entries()) {
    await button(label).click();
    await expect(slider).toHaveValue(String(250*i));
  }
  await button('최고점 · 턱이 봉 위로').click();
  const player = page.locator('.full-body');
  for (const label of ['견갑 풀업','풀업']) {
    await button(label).click();
    await expect(player).toHaveCSS('background-color','rgb(237, 241, 237)');
    await expect(slider).toHaveValue('500');
    await expect(page.locator('.fb-picked')).toBeHidden();
  }
  await button('등 확대').click();
  await expect(button('등 확대')).toHaveAttribute('aria-pressed','true');
  await button('재생').click();
  await expect(button('등 확대')).toHaveAttribute('aria-pressed','true');
  await button('상승').click();
  await button('사선').click();
  await button('확대').click();
  await expect(button('사선')).toHaveAttribute('aria-pressed','true');
  await expect(slider).toHaveValue('250');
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
