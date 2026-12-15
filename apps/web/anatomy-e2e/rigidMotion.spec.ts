import { expect, test } from '@playwright/test';

test('뼈 경량판에서 무릎뼈를 추적하고 기존 저장본은 원래 두 파일로 복원한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_RIGID_TEST, '2판을 보관한 3판 스쿼트 카탈로그가 필요합니다.');
  test.setTimeout(60_000);
  const url = '/anatomy/studies?study=squat';
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const slider = page.getByRole('slider', { name: '재생 위치' });
  const picker = page.getByLabel('구조 찾기', { exact: true });
  const ready = page.locator('.motion-view [data-ready=true]');
  const paths: string[] = [];
  page.on('request', req => { if (req.url().endsWith('/motion.bin')) paths.push(req.url()); });

  await page.route('**/catalog.json', async route => {
    const base = route.request().url();
    const localFile = (path: string) => {
      const url = new URL(path, base);
      expect(url.origin).toBe(new URL(base).origin);
      return url.href;
    };
    const current = await (await route.fetch()).json();
    const squat = (catalog: { studies: { id: string; clips: { manifest: string }[] }[] }) =>
      catalog.studies.find(study => study.id === 'squat')?.clips[0]?.manifest;
    const latest = squat(current);
    if (!latest) throw Error('현재 스쿼트 자료가 없습니다.');
    expect((await (await route.fetch({ url: localFile(latest) })).json()).schemaVersion).toBe(3);
    // A newer catalog may change only another exercise, keeping both squat files.
    for (const archive of current.archives) {
      const response = await route.fetch({ url: localFile(archive.catalog) });
      const previous = squat(await response.json());
      if (!previous || previous === latest) continue;
      const manifest = await route.fetch({ url: localFile(previous) });
      if ((await manifest.json()).schemaVersion === 2) return route.fulfill({ response });
    }
    throw Error('보관 목록에 2판 스쿼트가 없습니다.');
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
