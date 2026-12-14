import { expect, test } from '@playwright/test';

test.beforeEach(() => {
  test.skip(!process.env.ANATOMY_INSERTION_TEST, '공통 부착 영역과 직전 판본이 있는 카탈로그');
  test.setTimeout(75000);
});

test('공통 영역을 확대하고 손 방향을 바꾸어도 굽힘과 확대가 유지된다', async ({ page }) => {
  await page.goto('/anatomy/studies?joint=elbow');
  const dialog = page.getByRole('dialog');
  const button = (name: string) => dialog.getByRole('button', { name, exact: true });
  const select = dialog.getByRole('combobox');
  await select.selectOption('FJ1478');
  await button('부착과 경로 보기').click();
  const region = dialog.locator('.attachment-track polygon');
  await expect(region).toHaveCount(0);
  await dialog.locator('.attachment-point').nth(1).click();
  const slider = dialog.getByRole('slider', { name: '부착부 확대 각도 조절' });
  for (const [name, angle] of [['손바닥 위', '0'], ['엄지 위에 가까움', '37.5'], ['손바닥 위', '75']]) {
    await button(name).click();
    await expect(button(name)).toHaveAttribute('aria-pressed', 'true', { timeout: 20000 });
    await expect(select).toHaveValue('FJ1478');
    await expect(slider).toHaveValue(angle);
    await expect(region).toBeInViewport();
    for (const value of angle === '0' ? ['37.5'] : angle === '37.5' ? ['0', '75'] : ['37.5', '0']) {
      const initial = await region.getAttribute('points');
      await slider.fill(value);
      await expect(region).not.toHaveAttribute('points', initial!);
      await expect(region).toBeInViewport();
      const number = dialog.locator('.attachment-track g').last().locator('text');
      const patch = (await region.boundingBox())!;
      expect((await number.boundingBox())!.x).toBeGreaterThan(patch.x + patch.width);
    }
  }
  await select.selectOption('FJ1512');
  await expect(region).toHaveCount(0);
  await expect(slider).toHaveCount(0);
});

test('이전 보강판에서 저장한 두 자세를 원본 판본으로 복원한다', async ({ page }) => {
  await page.route('**/catalog.json', async route => {
    const url = new URL('a14.json', route.request().url()).href;
    await route.fulfill({ response: await route.fetch({ url }) });
  }, { times: 1 });
  await page.goto('/anatomy/studies?study=elbow-flexion');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const panes = page.locator('.motion-view [data-ready=true]');
  await button('두 조건 비교').click();
  await expect(panes).toHaveCount(2, { timeout: 20000 });
  await page.getByLabel('구조 찾기', { exact: true }).selectOption('FJ1478');
  await page.getByRole('slider').fill('38');
  await button('장면 저장').click();
  await button('즐겨찾기 1').click();
  await page.getByRole('dialog').getByRole('link').filter({ hasText: '팔꿈치 굽힘' }).click();
  await expect(page.getByText(/저장 당시 판본/)).toBeVisible({ timeout: 20000 });
  await expect(panes).toHaveCount(2);
  await expect(page.getByRole('slider')).toHaveValue('38');
  await expect(page.getByLabel('구조 찾기', { exact: true })).toHaveValue('FJ1478');
});
