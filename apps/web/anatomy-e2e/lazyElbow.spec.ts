import { expect, test } from '@playwright/test';

test('손바닥 위 단독 진입과 저장은 비교 자료 없이, 복원은 두 판본을 검증한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_BICEPS_TEST, '손바닥 위 팔꿈치 보강판에서 실행');
  test.setTimeout(90_000);
  const panes = page.locator('.motion-view [data-ready=true]');
  const button = (name: string) => page.getByRole('button', { name, exact:true });
  const slider = page.getByRole('slider');
  const requests: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('/motion.bin')) requests.push(request.url());
  });
  await page.goto('/anatomy/studies?study=elbow-flexion');
  await expect(panes).toHaveCount(1, {timeout:20_000});
  await slider.fill('32');
  await page.getByLabel('구조 찾기').selectOption('FJ1478');
  await button('장면 저장').click();
  await expect(button('즐겨찾기 1')).toBeVisible();
  expect(requests).toHaveLength(1);

  await page.getByText('이 장면에 질문하기', {exact:false}).click();
  await button('두 조건이 어떻게 다른가요?').click();
  expect(requests).toHaveLength(1);
  await page.getByRole('button', {name:/장면 열기 · 두 조건/}).click();
  await expect(panes).toHaveCount(2, {timeout:20_000});
  expect(new Set(requests).size).toBe(2);
  await expect(slider).toHaveValue('32');
  await button('중립에 가까운 자세 · 엄지 위').click();
  await expect(panes).toHaveCount(1);
  await button('두 조건 비교').click();
  await expect(panes).toHaveCount(2);
  expect(requests).toHaveLength(2);

  // A damaged second file must not silently reopen an unverified favorite.
  await page.route(requests[1], route => route.fulfill({ body:'corrupt', headers:{'Access-Control-Allow-Origin':'*'} }));
  await button('즐겨찾기 1').click();
  await page.getByRole('dialog',{name:'즐겨찾기'}).getByRole('link').first().click();
  await expect(page.getByRole('alert')).toContainText('버전', {timeout:20_000});
  await page.unroute(requests[1]);
  await button('장면 다시 불러오기').click();
  await expect(panes).toHaveCount(1, {timeout:20_000});
  await expect(slider).toHaveValue('32');
  await expect(page.getByLabel('구조 찾기')).toHaveValue('FJ1478');
});

test('조건 전환을 취소하거나 비교 파일이 손상돼도 원래 자세를 유지하고 재시도한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_BICEPS_TEST, '손바닥 위 팔꿈치 보강판에서 실행');
  test.setTimeout(75_000);
  const panes = page.locator('.motion-view [data-ready=true]');
  const button = (name: string) => page.getByRole('button', { name, exact:true });
  const slider = page.getByRole('slider');
  await page.goto('/anatomy/studies?study=elbow-flexion');
  await expect(panes).toHaveCount(1, {timeout:20_000});
  await slider.fill('36');
  await page.getByLabel('구조 찾기').selectOption('FJ1477');
  const other = '중립에 가까운 자세 · 엄지 위';
  const dialog = page.getByRole('dialog', {name:'다른 조건 불러오기'});
  let unblock!: () => void;
  const held = new Promise<void>(resolve => { unblock = resolve; });
  await page.route('**/motion-manifest.json', async route => {
    await held;
    await route.continue();
  }, {times:1});
  const request = page.waitForRequest('**/motion-manifest.json');
  await button(other).click();
  await request;
  await dialog.getByRole('button', {name:'취소'}).click();
  unblock();
  await expect(dialog).toHaveCount(0);
  await expect(button(other)).toHaveAttribute('aria-pressed','false');
  await page.route('**/motion-manifest.json', route => route.fulfill({
    body:'{}', headers:{'Access-Control-Allow-Origin':'*'},
  }), {times:1});
  await button('두 조건 비교').click();
  await expect(dialog.getByRole('alert')).toContainText('고정된 파일 목록');
  await expect(panes).toHaveCount(1);
  await button('다른 조건 다시 불러오기').click();
  await expect(panes).toHaveCount(2, {timeout:20_000});
  await expect(slider).toHaveValue('36');
  await expect(page.getByLabel('구조 찾기')).toHaveValue('FJ1477');
});
