import { expect, test } from '@playwright/test';
import { dragBar } from './dragBar';

test.use({ reducedMotion:'reduce' });

test('첫 조작 안내는 입력 방식에 맞고 조작을 시작해도 뷰어 크기가 바뀌지 않는다',async ({page,isMobile})=>{
  await page.goto('/?motion=squat');
  const guide = page.locator('.fb-gestures');
  await expect(guide).toBeVisible({timeout:15000});
  await expect(guide.getByText('빈 곳 끌어 회전')).toBeVisible();
  await expect(guide.getByText(isMobile?'두 손가락 벌려 확대':'휠로 확대')).toBeVisible();
  await expect(guide.getByText('골반 끌기')).toBeVisible();
  const canvas = page.locator('.atlas-canvas canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x+40,box.y+box.height/2);
  await expect(guide).toBeVisible();
  if (isMobile) await dragBar(page.locator('.fb-handle'),true,50);
  else await page.mouse.wheel(0,-100);
  await expect(guide).toBeHidden();
  expect(await canvas.boundingBox()).toEqual(box);
  await page.getByRole('button',{name:'모형 정보'}).click();
  await expect(page.getByText(/빈 곳을 끌면 시점/)).toBeVisible();
});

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
  const handle = page.locator('.fb-handle');
  await expect(handle).toBeVisible();
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2+55,{steps:4});
  await page.mouse.up();
  await expect(slider).not.toHaveValue('0');
  await button('자세 되돌리기').click();
  await expect(slider).toHaveValue('0');
  await handle.press('Enter');
  await expect(slider).toHaveValue('500');
  await handle.press('ArrowDown');
  await button('자세 되돌리기').click();
  await expect(slider).toHaveValue('0');
  await handle.press('ArrowDown');
  await expect(slider).not.toHaveValue('0');
  await button('최저점').click();
  await expect(slider).toHaveValue('500');
  await button('처음 자세').click();
  await button('확대').click();
  await button('확대').click();
  await expect(handle).toBeVisible();
  await expect.poll(async()=>(await handle.boundingBox())?.x??0).toBeGreaterThan(box.x+10);
  await handle.press('ArrowDown');
  await expect(slider).not.toHaveValue('0');
  await button('전신 맞춤').click();
  await button('구조 찾기').click();
  await page.getByRole('searchbox').fill('무릎뼈');
  await page.getByRole('button',{name:/오른쪽 무릎뼈/}).click();
  await button('선택만 보기').click();
  await expect(button('주변 복원')).toHaveAttribute('aria-pressed','true');
  await expect(handle).toBeHidden();
  await slider.press('End');
  await expect(slider).toHaveValue('1000');
  await slider.press('Home');
  await button('표시층').click();
  await button('근육 숨기기').click();
  await expect(page.locator('.fb-picked')).toContainText('오른쪽 무릎뼈');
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

test('무릎뼈를 따라가며 골반을 끌고 선택과 자세를 유지해 전신으로 돌아간다',async ({page,isMobile})=>{
  test.slow();
  await page.goto('/?motion=squat');
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  const slider = page.getByLabel('스쿼트 재생 위치');
  const handle = page.locator('.fb-handle');
  await button('구조 찾기').click();
  await page.getByRole('searchbox').fill('무릎뼈');
  await page.getByRole('button',{name:/오른쪽 무릎뼈/}).click();
  await expect(handle.getByText('골반')).toBeVisible();
  const start = await dragBar(handle,isMobile,70);
  await expect(slider).not.toHaveValue('0');
  expect(start.x).toBeLessThan(20);
  expect(await handle.boundingBox()).toEqual(start);
  await button('자세 되돌리기').click();
  await expect(slider).toHaveValue('0');
  await handle.press('ArrowDown');
  await expect(slider).not.toHaveValue('0');
  const pose = await slider.inputValue();
  // The tracked kneecap stays at the center of the canvas.
  const canvas = page.locator('.atlas-canvas canvas');
  if (isMobile) await canvas.tap();
  else await canvas.click();
  await expect(handle.getByText('골반')).toBeVisible();
  await button('전신').click();
  await expect(handle.getByText('골반')).toBeHidden();
  await expect(handle).toBeVisible();
  await expect(slider).toHaveValue(pose);
  await expect(page.locator('.fb-picked')).toContainText('오른쪽 무릎뼈');
});

test('확대해도 골반에서 직접 끌고 화면 밖으로 나간 뒤 다시 잡는다',async ({page,isMobile},info)=>{
  test.slow();
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  const handle = page.locator('.fb-handle');
  const slider = page.getByLabel('스쿼트 재생 위치');
  for (const [width,height] of (isMobile ? [[390,844]] : [[2560,1267],[820,1080]])) {
    await page.setViewportSize({width,height});
    await page.goto('/?motion=squat');
    await expect(slider).toHaveValue('0',{timeout:15000});
    await expect(handle).toBeVisible();
    const center = async()=> {
      const box = await handle.boundingBox();
      return box && {x:box.x+box.width/2,y:box.y+box.height/2};
    };
    const start = (await center())!;
    const steps = width===2560 ? 4 : 2;
    for (let i=0;i<steps;i++) await button('확대').click();
    const expectedX = width/2 + (start.x-width/2)*1.32**steps;
    await expect.poll(async()=>Math.abs(((await center())?.x??0)-expectedX)).toBeLessThan(2);
    const hip = (await center())!;
    await page.mouse.move(hip.x,hip.y);
    await page.mouse.down();
    await page.mouse.move(hip.x,hip.y+42,{steps:4});
    await expect(slider).not.toHaveValue('0');
    await expect.poll(async()=>(await center())?.y??0).toBeGreaterThan(hip.y+15);
    await expect(handle).toBeVisible();
    await page.screenshot({path:info.outputPath('hip'+width+'.jpg'),quality:92,scale:'css'});
    if (isMobile) {
      await page.mouse.move(hip.x,hip.y+200,{steps:4});
      await expect(handle).toBeHidden();
      await page.mouse.move(hip.x,hip.y,{steps:4});
      await expect(slider).toHaveValue('0');
      await expect(handle).toBeVisible();
    }
    await page.mouse.up();
    await button('최저점').click();
    if (width===390) await expect(handle).toBeHidden();
    await button('전신 맞춤').click();
    await expect(handle).toBeVisible();
    await handle.press('ArrowUp');
    await expect(slider).not.toHaveValue('500');
  }
});

test('전신 스쿼트에서 3D 복구 후 컨트롤을 다시 쓸 수 있다',async ({page})=>{
  test.slow(); // 초기 3D 실패와 복구 후 모델 로딩을 한 테스트에서 검증한다.
  await page.addInitScript(()=>{
    const getContext = HTMLCanvasElement.prototype.getContext;
    window.addEventListener('restore',()=>{ HTMLCanvasElement.prototype.getContext = getContext; });
    HTMLCanvasElement.prototype.getContext = (()=>null) as typeof getContext;
  });
  await page.goto('/?motion=squat');
  const recovery = page.getByText('3D 복구', {exact:true});
  await expect(recovery).toBeVisible({timeout:15000});
  await recovery.click();
  await expect(page.getByLabel('스쿼트 재생 위치')).toHaveCount(0);
  await page.locator('.body-stage').dispatchEvent('wheel',{deltaY:100});
  await page.evaluate(()=>window.dispatchEvent(new Event('restore')));
  await page.getByRole('button',{name:'3D 다시 시도'}).click();
  await expect(page.getByLabel('스쿼트 재생 위치')).toHaveValue('0',{timeout:15000});
  await expect(page.locator('.fb-gestures')).toBeVisible();
});

test('스쿼트에서 선택한 근육을 복구하지 못하면 전신 조작으로 돌아간다',async ({page})=>{
  await page.goto('/?motion=squat&structure=FJ1430');
  await page.getByRole('button',{name:'선택만 보기'}).click();
  const handle = page.locator('.fb-handle');
  await expect(handle).toBeHidden();
  await page.route('**/body-extra.glb',route=>route.abort());
  await page.locator('.atlas-canvas canvas').dispatchEvent('webglcontextlost');
  await page.getByText('3D 복구').click();
  await page.getByRole('button',{name:'3D 다시 시도'}).click();
  await expect(page.getByRole('alert')).toContainText('기본 지도',{timeout:15000});
  await expect(page.locator('.fb-picked')).toHaveCount(0);
  await expect(handle).toBeVisible();
  await handle.press('ArrowDown');
  await expect(page.getByLabel('스쿼트 재생 위치')).not.toHaveValue('0');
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
    if (reset) await expect(page.locator('.fb-picked')).toHaveCount(0);
    else await expect(page.locator('.fb-picked strong')).toHaveText('오른쪽 오금근');
  }
});
