import { expect, test } from '@playwright/test';

test('하강 중 질문에서 생리 설명을 열고 같은 자세와 확대 상태로 돌아간다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_CALF_TEST, '뒤꿈치 들기 운동 자료가 필요합니다.');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const viewers = page.locator('.motion-viewers');
  const position = page.getByRole('slider', { name: '재생 위치' });
  const selection = page.getByLabel('구조 찾기', { exact: true });
  const layer = page.getByRole('checkbox', { name: '표층근' });
  await page.goto('/anatomy/studies?study=heel-raise');
  await viewers.locator('[data-ready=true]').waitFor();
  await button('두 조건 비교').click();
  await expect(viewers.locator('[data-ready=true]')).toHaveCount(2, { timeout: 20000 });
  await position.fill('92');
  await layer.uncheck();
  await selection.selectOption('FJ1437');
  await button('선택 구조 확대').click();
  await button('장면 저장').click();
  await expect(button('즐겨찾기 1')).toBeVisible();

  await page.locator('.scene-questions > summary').click();
  await page.getByRole('button', { name: /뒤꿈치가 움직이는 방향/ }).click();
  await page.getByRole('button', { name: /장면 열기 .*힘과 근육 길이/ }).click();
  await expect(page.getByRole('dialog')).toContainText('두 조건 비교 · 하강');
  await button('운동 장면으로 돌아가기').click();
  await expect(position).toHaveValue('92');
  await expect(selection).toHaveValue('FJ1437');
  await expect(layer).not.toBeChecked();
  await expect(viewers).toBeFocused();
  await expect(viewers).toBeInViewport();
  await button('장면 저장').click();
  await expect(page.getByText('이미 저장한 장면입니다.')).toBeVisible();

  await button('근육에서 근절까지').click();
  await page.keyboard.press('Escape');
  await expect(button('근육에서 근절까지')).toBeFocused();
  await expect(position).toHaveValue('92');
});

test('운동 화면을 유지하며 해부 자산 출처와 이용 조건을 확인한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '운동 자료가 필요합니다.');
  await page.goto('/anatomy/studies?study=squat');
  const links = page.locator('.motion-attribution a');
  await links.first().waitFor();
  expect(await links.count()).toBeGreaterThanOrEqual(2);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noreferrer');
  }
});
