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

async function savedDirection(page: Page) {
  await page.getByRole('button', { name: '장면 저장', exact: true }).click();
  return page.evaluate(() => {
    const { id, scene } = JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0];
    const { position, target } = scene.camera;
    const [x,y,z] = position.map((v: number, i: number) => v - target[i]);
    const radius = Math.hypot(x,y,z);
    return { id, x:x/radius, z:z/radius, frame:scene.frame, compare:scene.compare };
  });
}

test('팔 들기는 조건별 시점으로 열고 직접 선택하거나 저장한 시점을 보존한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_SHOULDER_TEST, '앞과 옆으로 팔 들기 카탈로그가 필요합니다.');
  test.setTimeout(60_000);
  const url = '/anatomy/studies?study=shoulder-elevation';
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const ready = page.locator('.motion-view [data-ready=true]');
  await page.goto(url);
  await ready.waitFor();
  await page.getByRole('slider', { name: '재생 위치' }).fill('48');
  expect((await savedDirection(page)).x).toBeCloseTo(1);
  await click('옆으로 팔 들기');
  await expect(page.getByRole('button', { name: '옆으로 팔 들기' })).toHaveAttribute('aria-pressed', 'true');
  expect((await savedDirection(page)).z).toBeCloseTo(1);
  await click('두 조건 비교');
  await expect(ready).toHaveCount(2);
  const both = await savedDirection(page);
  expect(both.x).toBeLessThan(-.5);
  expect(both.z).toBeGreaterThan(.5);
  expect(both.frame).toBe(48);
  await click('뒤');
  await click('앞으로 팔 들기');
  await expect(ready).toHaveCount(1);
  const custom = await savedDirection(page);
  expect(custom.z).toBeLessThan(-.95);
  await page.goto(url + '&item=' + custom.id);
  await ready.waitFor();
  await click('옆으로 팔 들기');
  expect((await savedDirection(page)).z).toBeCloseTo(custom.z);
  await click('추천 시점');
  expect((await savedDirection(page)).z).toBeCloseTo(1);
});

test('몸통 굽힘의 안내 방향과 비교 시점을 구별하고 수동 시점을 보존한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_TRUNK_TEST, '조건별 시점이 있는 몸통 굽힘 카탈로그가 필요합니다.');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.goto('/anatomy/studies?study=trunk-bending');
  const ready = page.locator('.motion-view [data-ready=true]');
  await ready.waitFor();
  await page.getByRole('slider', { name: '재생 위치' }).fill('48');
  expect((await savedDirection(page)).x).toBeCloseTo(1);
  await click('오른쪽으로 굽히기');
  await expect(page.getByRole('button', { name: '오른쪽으로 굽히기' })).toHaveAttribute('aria-pressed', 'true');
  expect((await savedDirection(page)).z).toBeLessThan(-.95);
  await click('두 조건 비교');
  await expect(ready).toHaveCount(2);
  const both = await savedDirection(page);
  expect(both.frame).toBe(48);
  expect(both.x).toBeCloseTo(-Math.SQRT1_2);
  expect(both.z).toBeCloseTo(Math.SQRT1_2);
  await click('앞');
  await click('앞으로 굽히기');
  await expect(ready).toHaveCount(1);
  expect((await savedDirection(page)).z).toBeCloseTo(1);
  await click('추천 시점');
  expect((await savedDirection(page)).x).toBeCloseTo(1);
});

test('같은 무릎을 비교할 때 이동 순서와 관계없이 한 주기 동안 배율을 고정한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트 카탈로그가 필요합니다.');
  await page.goto('/anatomy/studies?study=squat');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('두 조건 비교');
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
  await click('무릎 앞');
  const start = await distance(page);
  for (const frame of [48, 92, 120, 24, 0]) {
    await page.getByRole('slider', { name: '재생 위치' }).fill(String(frame));
    expect(await distance(page)).toBeCloseTo(start, 4);
  }
});

test('이전에 저장한 좁은 무릎 구도는 열자마자 바뀌거나 중복 저장되지 않는다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST);
  test.setTimeout(60_000);
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.goto('/anatomy/studies?study=squat');
  await click('두 조건 비교');
  const pair = page.locator('.motion-view [data-ready=true]');
  await expect(pair).toHaveCount(2);
  await click('무릎 앞');
  const full = await distance(page);
  const item = await page.evaluate(() => {
    const key = 'movement-anatomy.classes.v1';
    const data = JSON.parse(localStorage.getItem(key)!);
    const { id, scene: { camera } } = data.entries[0];
    camera.position = camera.position.map((x: number, i: number) => camera.target[i] + .9 * (x - camera.target[i]));
    localStorage.setItem(key, JSON.stringify(data));
    return id;
  });
  await page.goto('/anatomy/studies?study=squat&item=' + item);
  await expect(pair).toHaveCount(2);
  expect(await distance(page)).toBeCloseTo(.9 * full, 4);
  await expect(page.getByRole('button', { name: '즐겨찾기 1' })).toBeVisible();
  await click('최저점');
  expect(await distance(page)).toBeCloseTo(full, 4);
});

test('넙다리뼈의 최대 변위에서 저장한 확대를 다시 열어도 좌표 반올림으로 중복되지 않는다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST);
  test.setTimeout(60_000);
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.goto('/anatomy/studies?study=squat');
  await click('두 조건 비교');
  const pair = page.locator('.motion-view [data-ready=true]');
  await expect(pair).toHaveCount(2);
  await page.getByLabel('구조 찾기', { exact: true }).selectOption('FJ3365');
  await click('선택 구조 확대');
  await page.getByRole('slider', { name: '재생 위치' }).fill('42');
  const saved = await savedDirection(page);
  await page.goto('/anatomy/studies?study=squat&item=' + saved.id);
  await expect(pair).toHaveCount(2);
  expect((await savedDirection(page)).id).toBe(saved.id);
});

test('작은 콩알뼈 단독 확대도 저장과 복원 사이에 같은 배율을 유지한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_RECOVERY_TEST);
  await page.goto('/anatomy/studies?study=wrist-motion');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const ready = page.locator('.motion-view [data-ready=true]');
  await ready.waitFor();
  await page.getByLabel('구조 찾기', { exact: true }).selectOption('FJ3382');
  await click('선택만 보기');
  await click('선택 구조 확대');
  await page.getByRole('slider', { name: '재생 위치' }).fill('48');
  const saved = await savedDirection(page);
  await page.goto('/anatomy/studies?study=wrist-motion&item=' + saved.id);
  await ready.waitFor();
  expect((await savedDirection(page)).id).toBe(saved.id);
});
