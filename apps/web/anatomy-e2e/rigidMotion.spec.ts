import { expect, test } from '@playwright/test';

test('뼈 경량판에서 무릎뼈를 추적하고 기존 저장본은 원래 두 파일로 복원한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_RIGID_TEST, '2판을 첫 보관 목록에 둔 3판 스쿼트 카탈로그가 필요합니다.');
  test.setTimeout(60_000);
  const url = '/anatomy/studies?study=squat';
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const slider = page.getByRole('slider', { name: '재생 위치' });
  const picker = page.getByLabel('구조 찾기', { exact: true });
  const ready = page.locator('.motion-view [data-ready=true]');
  const paths: string[] = [];
  page.on('request', req => { if (req.url().endsWith('/motion.bin')) paths.push(req.url()); });

  await page.route('**/catalog.json', async route => {
    const current = await (await route.fetch()).json();
    const previous = new URL(current.archives[0].catalog, route.request().url());
    await route.fulfill({ response: await route.fetch({ url: previous.href }) });
  }, { times: 1 });
  await page.goto(url);
  await expect(ready).toHaveCount(1, { timeout: 15000 });
  await picker.selectOption('FJ3381');
  await slider.fill('48');
  await button('선택 구조 확대').click();
  await button('장면 저장').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0]);

  await page.goto(url);
  await expect(ready).toHaveCount(1, { timeout: 15000 });
  expect(paths).toHaveLength(2);
  expect(paths[0]).not.toBe(paths[1]);
  await picker.selectOption('FJ3381');
  await button('선택만 보기').click();
  await button('선택 구조 확대').click();
  for (const frame of ['48', '92', '120']) {
    await slider.fill(frame);
    const pin = page.locator('.motion-view .mesh-pin:not(.pin-covered):visible i');
    await expect(pin).toBeVisible();
    await expect.poll(() => pin.evaluate(line => {
      const point = new DOMMatrixReadOnly(getComputedStyle(line).transform);
      return Math.abs(point.f / line.parentElement!.clientHeight - .5);
    })).toBeLessThan(.1);
  }
  await page.goto(url + '&item=' + saved.id);
  await expect(page.getByText(/저장 당시 판본/)).toBeVisible({ timeout: 15000 });
  await expect(ready).toHaveCount(1);
  await expect(slider).toHaveValue('48');
  await expect(picker).toHaveValue('FJ3381');
  expect(paths.slice(2)).toHaveLength(2);
  expect(paths.slice(2)).toContain(paths[0]);
  expect(paths.slice(2)).not.toContain(paths[1]);
});
