import { expect, test, type Page } from '@playwright/test';

async function distance(page: Page) {
  await page.getByRole('button', { name: '장면 저장', exact: true }).click();
  return page.evaluate(() => {
    const { position, target } = JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0].scene.camera;
    return Math.hypot(...position.map((p: number, i: number) => p - target[i]));
  });
}

test('무릎 확대는 무릎뼈를 중심에 두고 자세·비교·방향을 바꿔도 주변을 보여 준다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트 카탈로그가 필요합니다.');
  await page.goto('/anatomy/studies?study=squat');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const markers = page.locator('.motion-view .mesh-pin:not(.pin-covered):visible i');
  const centered = async (count: number) => {
    await expect(markers).toHaveCount(count);
    await expect.poll(() => markers.evaluateAll(lines => Math.max(...lines.map(line => {
      const pin = line.parentElement!;
      const pos = new DOMMatrixReadOnly(getComputedStyle(line).transform);
      return Math.max(Math.abs(pos.e / pin.clientWidth - .5), Math.abs(pos.f / pin.clientHeight - .5));
    })))).toBeLessThan(count === 1 ? .05 : .2);
  };
  await page.locator('.motion-view [data-ready=true]').waitFor();
  const wide = await distance(page);
  await page.getByLabel('구조 찾기').selectOption('FJ3381');
  await click('관절 확대');
  await centered(1);
  await click('최저점');
  await centered(1);
  await click('선택 구조 확대');
  const close = await distance(page);
  expect(close).toBeLessThan(wide * .6);
  expect(close).toBeGreaterThan(wide * .15);
  await click('두 조건 비교');
  await centered(2);
  const split = await distance(page);
  await click('비스듬히');
  await centered(2);
  expect(await distance(page)).toBeCloseTo(split, 4);
  await click('전체 맞춤');
  expect(await distance(page)).toBeGreaterThan(split);
});

test('확대 중 선택을 바꾸면 격리와 자세 전환 뒤에도 새 구조를 추적하고 숨기면 해제한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트 카탈로그가 필요합니다.');
  await page.goto('/anatomy/studies?study=squat');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const picker = page.getByLabel('구조 찾기');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await picker.selectOption('FJ3381');
  await click('선택 구조 확대');
  await picker.selectOption('FJ3387');
  await click('선택만 보기');
  await click('최저점');
  await click('깊은 스쿼트');
  await expect(page.getByRole('button', { name: '깊은 스쿼트' })).toHaveAttribute('aria-pressed', 'true');
  const marker = page.locator('.motion-view .mesh-pin:not(.pin-covered):visible i');
  await expect(marker).toBeVisible();
  await expect.poll(() => marker.evaluate(line => {
    const pos = new DOMMatrixReadOnly(getComputedStyle(line).transform);
    return Math.abs(pos.f / line.parentElement!.clientHeight - .5);
  })).toBeLessThan(.1);
  await click('이 구조 숨기기');
  await expect(picker).toHaveValue('');
  await click('시작');
  // Each condition fits its own full trajectory. Compare with the same deep squat.
  const afterHide = await distance(page);
  await click('전체 자세');
  const wide = await distance(page);
  expect(afterHide).toBeCloseTo(wide, 4);
  await click('관절 확대');
  await page.getByRole('checkbox', { name: '뼈', exact: true }).uncheck();
  expect(await distance(page)).toBeCloseTo(wide, 4);
});

test('구조를 고르지 않은 관절 확대도 조건 전환과 비교 해제에서 유지된다', async ({page}) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST);
  await page.goto('/anatomy/studies?study=squat');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await page.getByLabel('구조 찾기').selectOption('');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('관절 확대');
  const start = await distance(page);
  await click('두 조건 비교');
  await click('두 조건 비교');
  expect(await distance(page)).toBeCloseTo(start, 4);
  await click('깊은 스쿼트');
  expect(await distance(page)).toBeLessThan(start * 1.2);
});

test('확대 비교 장면을 전신에서 다시 열어 시점을 바꾸고 즐겨찾기에서 두 구도를 구별한다',async ({page})=>{
  test.skip(!process.env.ANATOMY_GUIDES_TEST);
  test.setTimeout(60000);
  const click = (name: string) => page.getByRole('button',{name,exact:true}).click();
  await page.goto('/anatomy/studies?study=squat');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await page.getByLabel('구조 찾기',{exact:true}).selectOption('FJ3381');
  await click('최저점');
  await click('두 조건 비교');
  await click('관절 확대');
  await click('앞');
  const close=await distance(page);
  await page.getByRole('link',{name:'전신으로'}).click();
  await click('즐겨찾기 1');
  await page.getByRole('link',{name:/최저점.*무릎뼈.*관절 확대 · 앞$/}).click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2,{timeout:20000});
  expect(await distance(page)).toBeCloseTo(close,4);
  await click('옆');
  expect(await distance(page)).toBeCloseTo(close,4);
  await click('선택 구조 확대');
  expect(await distance(page)).toBeLessThan(close * .9);
  await click('즐겨찾기 3');
  for (const label of ['관절 확대 · 앞','관절 확대 · 옆','선택 구조 확대 · 옆'])
    await expect(page.getByRole('dialog').getByRole('link',{name:new RegExp(label+'$')})).toBeVisible();
});

test('세로 태블릿에서 비교 화면을 펼치면 좁아진 화각에 긴 뼈를 다시 맞춘다',async ({page})=>{
  test.skip(!process.env.ANATOMY_GUIDES_TEST);
  await page.setViewportSize({width:820,height:1040});
  await page.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  await page.goto('/anatomy/studies?study=squat');
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await page.getByLabel('구조 찾기',{exact:true}).selectOption('FJ3365');
  await click('최저점');
  await click('선택만 보기');
  await click('선택 구조 확대');
  await click('두 조건 비교');
  const compact=await distance(page);
  await click('전체화면');
  const expanded=await distance(page);
  expect(expanded).toBeGreaterThan(compact*1.25);
  await click('옆');
  expect(await distance(page)).toBeCloseTo(expanded,4);
  await click('전체화면 닫기');
  expect(await distance(page)).toBeCloseTo(compact,4);
  await page.getByRole('link',{name:'전신으로'}).click();
  await page.setViewportSize({width:320,height:900});
  await page.getByRole('button',{name:/즐겨찾기/}).click();
  await page.locator('.favorite-list a').first().click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2,{timeout:15000});
  expect(await distance(page)).toBeGreaterThan(compact*1.25);
});
