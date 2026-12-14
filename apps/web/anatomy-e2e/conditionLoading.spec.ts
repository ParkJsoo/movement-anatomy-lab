import { expect, test, type Page } from '@playwright/test';

const base = '/anatomy/studies';
const ready = (page: Page) => page.locator('.motion-view [data-ready=true]');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const slider = (page: Page) => page.getByRole('slider', { name: '재생 위치' });
const broken = { body: 'damaged', headers: { 'Access-Control-Allow-Origin': '*' } };

function track(page: Page) {
  const files: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('/motion.bin')) files.push(request.url());
  });
  return files;
}

async function save(page: Page) {
  await button(page, '장면 저장').click();
  return page.evaluate(() => JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0]);
}

test.beforeEach(() => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트와 손목을 포함한 운동 카탈로그가 필요합니다.');
  test.setTimeout(75_000);
});

test('반대 조건의 손상과 취소는 얕은 스쿼트의 자세·구조·카메라를 바꾸지 않는다', async ({ page }) => {
  const files = track(page);
  await page.goto(base + '?study=squat');
  await expect(ready(page)).toHaveCount(1);
  await slider(page).fill('48');
  await button(page, '발 지지').click();
  const before = await save(page);
  expect(before.scene).toMatchObject({ variant: 0, compare: false, closeup: { kind: 'support' } });
  expect(files).toHaveLength(1);

  const dialog = page.getByRole('dialog', { name: '다른 조건 불러오기' });
  await page.route('**/motion.bin', route => route.fulfill(broken), { times: 1 });
  await button(page, '깊은 스쿼트').click();
  await expect(dialog.getByRole('alert')).toContainText('깊은 스쿼트');
  await expect(ready(page)).toHaveCount(1);
  await dialog.getByRole('button', { name: '취소' }).click();
  await expect(button(page, '얕은 스쿼트')).toHaveAttribute('aria-pressed', 'true');
  expect((await save(page)).scene).toEqual(before.scene);
  await button(page, '두 조건 비교').click();
  await expect(ready(page)).toHaveCount(2);
  await expect(slider(page)).toHaveValue('48');
  expect(files).toEqual([files[0], files[1], files[1]]);
  expect(files[0]).not.toBe(files[1]);
});

test('첫 자료가 손상되면 다른 조건을 직접 열고 첫 조건만 재시도할 수 있다', async ({ page }) => {
  const files = track(page);
  await page.route('**/motion.bin', route => route.fulfill(broken), { times: 1 });
  await page.goto(base + '?study=squat');
  await page.getByRole('link', { name: '깊은 스쿼트 · 처음부터 열기' }).click();
  await expect(ready(page)).toHaveCount(1);
  await expect(button(page, '깊은 스쿼트')).toHaveAttribute('aria-pressed', 'true');
  await slider(page).fill('36');
  await button(page, '큰볼기근').click();
  const saved = await save(page);
  expect(saved.scene).toMatchObject({ frame: 36, variant: 1, closeup: { kind: 'pelvis' } });
  expect(files).toHaveLength(2);
  expect(files[0]).not.toBe(files[1]);

  await page.route(files[0], route => route.abort(), { times: 1 });
  await button(page, '두 조건 비교').click();
  const dialog = page.getByRole('dialog', { name: '다른 조건 불러오기' });
  await expect(dialog.getByRole('alert')).toContainText('얕은 스쿼트');
  await button(page, '다른 조건 다시 불러오기').click();
  await expect(ready(page)).toHaveCount(2);
  await expect(slider(page)).toHaveValue('36');
  await expect(page.getByLabel('구조 찾기', { exact: true })).toHaveValue('FJ1418');
  expect(files.slice(2)).toEqual([files[0], files[0]]);

  await page.route(files[0], route => route.fulfill(broken), { times: 1 });
  await page.goto(base + '?study=squat&item=' + saved.id);
  await expect(page.getByRole('alert')).toContainText('버전');
  await expect(page.getByRole('link', { name: /처음부터 열기/ })).toHaveCount(0);
  await expect(ready(page)).toHaveCount(0);
  await button(page, '장면 다시 불러오기').click();
  await expect(ready(page)).toHaveCount(1);
  await expect(button(page, '깊은 스쿼트')).toHaveAttribute('aria-pressed', 'true');
  await expect(slider(page)).toHaveValue('36');
});

test('손목 단독 재생은 한 파일을 쓰고 양방향 직접 조작은 양쪽 검증 후 비교와 공유한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_ELBOW_TEST, '양방향 손목 직접 조작 자료가 필요합니다.');
  const files = track(page);
  await page.goto(base + '?study=wrist-motion');
  await expect(ready(page)).toHaveCount(1);
  await slider(page).fill('26');
  expect(files).toHaveLength(1);
  await page.route('**/motion.bin', route => route.fulfill(broken), { times: 1 });
  await button(page, '손목 직접 움직이기').click();
  const dialog = page.getByRole('dialog', { name: '손목 직접 움직이기' });
  await expect(dialog.getByRole('alert')).toContainText('버전');
  await expect(dialog.getByRole('slider')).toHaveCount(0);
  await button(page, '자료 다시 불러오기').click();
  await expect(dialog.getByRole('slider')).toBeVisible();
  await button(page, '원래 장면으로').click();
  await expect(slider(page)).toHaveValue('26');
  await button(page, '두 조건 비교').click();
  await expect(ready(page)).toHaveCount(2);
  expect(files).toEqual([files[0], files[1], files[1]]);
  expect(files[0]).not.toBe(files[1]);
});
