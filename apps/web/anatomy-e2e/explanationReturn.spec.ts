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

test('스쿼트 최저점에서 하강의 생리와 무릎뼈 앞 사례를 보고 같은 비교 장면을 다시 연다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트의 두 깊이와 단계 설명이 필요합니다.');
  test.setTimeout(60000);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const panes = page.locator('.motion-view [data-ready=true]');
  const position = page.getByRole('slider', { name: '재생 위치' });
  const selection = page.getByLabel('구조 찾기', { exact: true });
  await page.goto('/anatomy/studies?view=exercise');
  await page.getByRole('searchbox').fill('스쿼트');
  await page.locator('a[href$="?study=squat"]').first().click();
  await panes.waitFor();
  await button('최저점').click();
  await selection.selectOption('FJ3381');
  await button('두 조건 비교').click();
  await expect(panes).toHaveCount(2, { timeout: 20000 });
  await button('무릎 앞').click();
  await button('장면 저장').click();
  await expect(button('즐겨찾기 1')).toBeVisible();
  await page.getByText('다른 단계의 생리 설명').click();
  await button('하강 · 힘과 근육 길이').click();
  await expect(page.getByRole('dialog')).toContainText('멈춘 장면 · 두 조건 비교 · 최저점');
  await expect(page.getByRole('dialog')).toContainText('설명 기준 · 하강 단계');
  await button('운동 장면으로 돌아가기').click();
  await expect(position).toHaveValue('48');
  await page.getByRole('button', { name: /^무릎뼈 앞 점액낭염/ }).click();
  await button('정상과 비교').click();
  await button('운동으로 돌아가기').click();
  await expect(selection).toHaveValue('FJ3381');
  await button('장면 저장').click();
  await expect(page.getByText('이미 저장한 장면입니다.')).toBeVisible();
  await position.fill('0');
  await button('즐겨찾기 1').click();
  await page.getByRole('dialog').getByRole('link').click();
  await expect(panes).toHaveCount(2, { timeout: 20000 });
  await expect(position).toHaveValue('48');
  await expect(selection).toHaveValue('FJ3381');
});
