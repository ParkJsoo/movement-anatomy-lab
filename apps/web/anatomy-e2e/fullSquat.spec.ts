import { expect, test } from '@playwright/test';

test.use({ reducedMotion:'reduce' });

test('홈 검색에서 전신 스쿼트로 들어가 자세를 끌고 뼈를 따라간다', async ({page})=>{
  test.slow(); // Two atlas loads, multiple camera changes and a full interaction sequence.
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  await page.goto('/');
  const search = page.getByRole('searchbox');
  await expect(page.locator('footer a[href*="motion="]')).toHaveCount(0);
  await search.fill('스쿼');
  const matches = page.getByRole('list',{name:'운동 검색 결과'});
  await expect(matches.getByRole('link',{name:/스쿼트/})).toHaveCount(1);
  await search.press('ArrowDown');
  await expect(matches.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(matches).toHaveCount(0);
  await expect(search).toBeFocused();
  await search.fill('스쿼트');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/\?motion=squat$/);
  const slider = page.getByLabel('스쿼트 재생 위치');
  await expect(slider).toHaveValue('0',{timeout:15000});
  const handle = page.locator('.squat-handle');
  await expect(handle).toBeVisible();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2+55,{steps:4});
  await page.mouse.up();
  await expect(slider).not.toHaveValue('0');
  await button('자세 되돌리기').click();
  await expect(slider).toHaveValue('0');
  await handle.press('ArrowDown');
  await expect(slider).not.toHaveValue('0');
  await button('최저점').click();
  await expect(slider).toHaveValue('500');
  await button('확대').click();
  await button('확대').click();
  await expect(handle).toHaveCSS('left','32px');
  await expect(handle).toBeVisible();
  await handle.press('ArrowUp');
  await expect(slider).not.toHaveValue('500');
  await button('전신 맞춤').click();
  await button('구조 찾기').click();
  await page.getByRole('searchbox').fill('무릎뼈');
  await page.getByRole('button',{name:/오른쪽 무릎뼈/}).click();
  await button('선택만 보기').click();
  await expect(button('주변 복원')).toHaveAttribute('aria-pressed','true');
  await button('표시층').click();
  await button('근육 숨기기').click();
  await expect(page.locator('.squat-picked')).toContainText('오른쪽 무릎뼈');
  await expect(button('전신')).toBeVisible();
  await button('재생 속도 변경').click();
  await expect(button('재생 속도 변경')).toHaveText('0.5×');
  const beforePlay = await slider.inputValue();
  await button('재생').click();
  await expect(slider).not.toHaveValue(beforePlay);
  await button('일시정지').click();
  await button('전신').click();
  await button('선택 해제').click();
  await button('처음 자세').click();
  await expect(slider).toHaveValue('0');
  await expect(handle).toBeVisible();
});

test('전신 스쿼트에서 3D 복구 후 컨트롤을 다시 쓸 수 있다',async ({page})=>{
  await page.addInitScript(()=>{
    const getContext = HTMLCanvasElement.prototype.getContext;
    window.addEventListener('restore',()=>{ HTMLCanvasElement.prototype.getContext = getContext; });
    HTMLCanvasElement.prototype.getContext = (()=>null) as typeof getContext;
  });
  await page.goto('/?motion=squat');
  await page.getByText('3D 복구').click();
  await expect(page.getByLabel('스쿼트 재생 위치')).toHaveCount(0);
  await page.evaluate(()=>window.dispatchEvent(new Event('restore')));
  await page.getByRole('button',{name:'3D 다시 시도'}).click();
  await expect(page.getByLabel('스쿼트 재생 위치')).toHaveValue('0',{timeout:15000});
});

test('추가 모델 복구 시 진입 구조를 따라가되 사용자가 복원한 전신 시점은 유지한다',async ({page})=>{
  test.setTimeout(60000);
  for (const reset of [false,true]) {
    await page.route('**/body-extra.glb',route=>route.abort());
    await page.goto('/?motion=squat&structure=FJ1430');
    const retry=page.getByRole('alert').getByRole('button',{name:'다시 시도'});
    await expect(retry).toBeVisible({timeout:15000});
    if (reset) await page.getByRole('button',{name:'전신 맞춤'}).click();
    await page.unroute('**/body-extra.glb');
    await retry.click();
    await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:15000});
    await expect(retry).toHaveCount(0);
    if (reset) await expect(page.locator('.squat-picked')).toHaveCount(0);
    else await expect(page.locator('.squat-picked strong')).toHaveText('오른쪽 오금근');
  }
});
