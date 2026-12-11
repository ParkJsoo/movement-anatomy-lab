import { expect, test } from '@playwright/test';

test('calculation and assistant work without secure-context randomUUID', async ({ page }) => {
  const calculations: string[] = [];
  const proposals: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('/v1/simulations')) calculations.push(request.postDataJSON().request_id);
    if (request.url().endsWith('/v1/assistant/plan')) proposals.push(request.postDataJSON().request_id);
  });
  await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeVisible({ timeout: 2500 });
  await page.locator('.assistant-panel>summary').click();
  await page.getByRole('button', { name: '반응 속도 비교', exact: true }).click();
  await page.route('**/v1/assistant/plan', route => route.abort('failed'));
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.locator('.assistant-error')).toContainText('연결할 수 없습니다');
  await page.unroute('**/v1/assistant/plan');
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.getByRole('button', { name: '적용하고 계산' })).toBeVisible();
  expect(proposals).toHaveLength(2);
  expect(proposals[1]).toBe(proposals[0]);
  await page.route('**/v1/simulations', route => route.abort('failed'));
  await page.getByRole('button', { name: '적용하고 계산' }).click();
  await expect(page.getByRole('alert')).toContainText('연결할 수 없습니다');
  await page.unroute('**/v1/simulations');
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정의 계산 결과');
  await expect(page.locator('.sample-difference')).toContainText('-0.2864');
  expect(calculations.at(-1)).toBe(calculations.at(-2));
  expect(calculations.at(-1)).not.toBe(calculations[0]);
  for (const id of [...calculations, ...proposals]) expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
});

test('viewport height and orientation changes preserve editable conditions and result navigation', async ({ page }, testInfo) => {
  // Browser emulation of layout changes; this does not simulate a physical keyboard or device.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeVisible();
  await page.getByRole('button', { name: '02 직접 실험' }).click();
  await page.getByRole('button', { name: /^조건 편집 열기/ }).click();
  const tau = page.getByLabel('조건 A 상승 시간상수');
  await tau.fill('45');
  await page.setViewportSize({ width: 390, height: 480 });
  await expect(tau).toBeFocused();
  await expect(tau).toHaveValue('45');
  // Bring the edited field into the reduced viewport as a user tap would.
  await tau.click();
  await expect(tau).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('reduced-height.png'), fullPage: true });
  await page.screenshot({ path: testInfo.outputPath('reduced-height-viewport.png') });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(tau).toHaveValue('45');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('landscape.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '시뮬레이션 실행' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정의 계산 결과');
  await page.getByRole('link', { name: '수치·해석 보기 ↓' }).click();
  await expect(page.getByRole('table', { name: '선택 시점에 가장 가까운 실제 계산 표본' })).toContainText('0.8839');
  await expect(page.getByRole('region', { name: '현재 결과 해석' })).toContainText('시간상수는 45초');
  await expect(page.getByRole('region', { name: '현재 결과 해석' })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('portrait-result.png') });
  await page.getByRole('link', { name: '그래프로 돌아가기 ↑' }).click();
  await expect(page.getByRole('heading', { name: '계산 결과', exact: true })).toBeInViewport();
  await expect(page.getByRole('img', { name: '시간에 따른 산소섭취 목표값과 계산값' })).toBeInViewport();
});
