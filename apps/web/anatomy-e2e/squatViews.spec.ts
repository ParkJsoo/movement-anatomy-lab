import { expect, test, type Page } from '@playwright/test';

const route = '/anatomy/studies?study=squat';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) => page.locator('.motion-view [data-ready=true]');
const slider = (page: Page) => page.getByRole('slider', { name: '재생 위치' });
async function save(page: Page) {
  await button(page, '장면 저장').click();
  return page.evaluate(() => JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0]);
}
async function loseFirst(page: Page) {
  await page.locator('.motion-view canvas').first().evaluate(el =>
    (el as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(button(page, '3D 다시 시도')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트 카탈로그가 필요합니다.');
  test.slow();
  await page.goto(route);
  await expect(ready(page)).toHaveCount(1, { timeout: 20000 });
});

test('스쿼트 부위별 시점은 두 조건의 같은 단계를 유지하고 발 지지 확대를 복원한다', async ({ page }) => {
  const hit = (name: string) => button(page, name).click();
  await hit('두 조건 비교');
  await expect(ready(page)).toHaveCount(2);
  await hit('뼈만 보기');
  await hit('큰볼기근');
  const start = (await save(page)).scene;
  await slider(page).fill('48');
  const hip = (await save(page)).scene;
  expect(hip).toMatchObject({ frame: 48, selected: 'FJ1418', compare: true, closeup: { kind: 'pelvis' } });
  expect(hip.camera.position[2]).toBeLessThan(hip.camera.target[2]);
  await slider(page).fill('0');
  const returned = (await save(page)).scene;
  const distance = (c: { position: number[]; target: number[] }) => Math.hypot(...c.position.map((v, i) => v - c.target[i]));
  expect(distance(returned.camera)).toBeCloseTo(distance(start.camera), 5);
  expect(distance(hip.camera)).toBeCloseTo(distance(start.camera), 5);
  await slider(page).fill('48');
  await hit('선택만 보기');
  await hit('무릎 앞');
  const knee = (await save(page)).scene;
  expect(knee).toMatchObject({ frame: 48, isolated: false, selected: 'FJ3381', closeup: { kind: 'joint' } });
  await hit('발 지지');
  const foot = await save(page);
  expect(foot.scene).toMatchObject({ frame: 48, selected: 'FJ3360', compare: true, closeup: { kind: 'support', ids: ['FJ3360', 'FJ3192'] } });
  expect(foot.scene.camera.target[1]).toBeLessThan(knee.camera.target[1]);
  await page.goto(route + '&item=' + foot.id);
  await expect(ready(page)).toHaveCount(2, { timeout: 20000 });
  await expect(slider(page)).toHaveValue('48');
  await expect(page.getByLabel('구조 찾기', { exact: true })).toHaveValue('FJ3360');
  await hit('전체 자세');
  const full = (await save(page)).scene;
  expect(full).toMatchObject({ frame: 48, selected: null, compare: true });
  expect(full.closeup).toBeUndefined();
  expect(full.camera.target[1]).toBeGreaterThan(foot.scene.camera.target[1]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('비교 중 첫 화면의 3D가 끊겨도 살아 있는 화면에서 전체 자세로 돌아간다', async ({ page }) => {
  await button(page, '두 조건 비교').click();
  await expect(ready(page)).toHaveCount(2);
  await button(page, '발 지지').click();
  const foot = (await save(page)).scene;
  await loseFirst(page);
  await button(page, '전체 자세').click();
  await button(page, '3D 다시 시도').click();
  await expect(ready(page)).toHaveCount(2);
  const full = (await save(page)).scene;
  expect(full.camera.target[1]).toBeGreaterThan(foot.camera.target[1] + 200);
  expect(full.closeup).toBeUndefined();
});

test('깊은 조건에서 3D 중단 중 최저점으로 이동해도 복구한 큰볼기근을 추적한다', async ({ page }) => {
  const hit = (name: string) => button(page, name).click();
  await hit('깊은 스쿼트');
  await hit('큰볼기근');
  await hit('선택만 보기');
  const start = (await save(page)).scene;
  await loseFirst(page);
  await slider(page).fill('48');
  expect((await save(page)).scene.closeup).toEqual(start.closeup);
  await hit('3D 다시 시도');
  await expect(ready(page)).toHaveCount(1);
  const bottom = (await save(page)).scene;
  expect(bottom).toMatchObject({ isolated: true, frame: 48, selected: 'FJ1418', closeup: { kind: 'selection' } });
  expect(bottom.camera.target[1]).toBeLessThan(start.camera.target[1] - 200);
});

test('최저점에서 화면 폭을 바꿔도 큰볼기근 확대 중심이 시작 자세로 돌아가지 않는다', async ({ page }) => {
  await button(page, '깊은 스쿼트').click();
  await button(page, '큰볼기근').click();
  await slider(page).fill('48');
  const bottom = (await save(page)).scene.camera.target;
  await page.setViewportSize({ width: 820, height: 1000 });
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect((await save(page)).scene.camera.target[1]).toBeCloseTo(bottom[1], 4);
});

test('3D 중단 중 전체 맞춤을 저장하면 이전 확대 위치를 다시 열지 않는다', async ({ page }) => {
  await button(page, '깊은 스쿼트').click();
  await button(page, '큰볼기근').click();
  await button(page, '선택만 보기').click();
  await loseFirst(page);
  await slider(page).fill('48');
  await button(page, '전체 맞춤').click();
  const item = await save(page);
  expect(item.scene.camera).toBeNull();
  await page.goto(route + '&item=' + item.id);
  await expect(ready(page)).toHaveCount(1, { timeout: 20000 });
  await expect(slider(page)).toHaveValue('48');
  const bottom = (await save(page)).scene;
  expect(bottom.closeup).toBeUndefined();
  expect(bottom.camera.target[1]).toBeLessThan(700);
});

test('수동 확대 후 3D 중단 중 고른 다른 구조가 복구할 때 보인다', async ({ page }) => {
  await button(page, '발 지지').click();
  await page.locator('.motion-view canvas').first().hover();
  await page.mouse.wheel(0, -320);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const foot = (await save(page)).scene;
  expect(foot.closeup).toBeUndefined();
  await loseFirst(page);
  for (const name of ['옆', '관절 확대', '선택 구조 확대']) await expect(button(page, name)).toBeDisabled();
  await page.getByLabel('구조 찾기', { exact: true }).selectOption('FJ1418');
  await button(page, '선택만 보기').click();
  await button(page, '3D 다시 시도').click();
  await expect(ready(page)).toHaveCount(1);
  const hip = (await save(page)).scene;
  expect(hip.camera.target[1]).toBeGreaterThan(foot.camera.target[1] + 400);
});

test('3D가 끊기기 전에 적용한 관찰 각도는 별도 요청 없이 바뀌지 않는다', async ({ page }) => {
  await button(page, '앞').click();
  const front = await save(page);
  expect(front.scene.camera).not.toBeNull();
  await loseFirst(page);
  const saved = await save(page);
  expect(saved.scene.camera).toEqual(front.scene.camera);
  await page.goto(route + '&item=' + saved.id);
  await expect(ready(page)).toHaveCount(1, { timeout: 20000 });
  const restored = (await save(page)).scene.camera;
  for (let i = 0; i < 3; i++) expect(restored.position[i]).toBeCloseTo(front.scene.camera.position[i], 4);
});
