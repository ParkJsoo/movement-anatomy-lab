import { expect, test } from '@playwright/test';

test('polite mixed-unit request and relative edit reach the shared calculation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeVisible();
  await page.locator('.assistant-panel>summary').click();
  await page.getByLabel('어떤 조건을 바꿔볼까요?').fill('상승 시간상수를 0분 60초로 설정해 주세요.');
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('30초 → 60초');
  await page.getByRole('button', { name: '적용하고 계산' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정의 계산 결과');
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('90');
  await expect(page.getByRole('table', { name: '선택 시점에 가장 가까운 실제 계산 표본' })).toContainText('0.7722');

  const assistant = page.locator('.assistant-panel');
  if (!(await assistant.evaluate(el => (el as HTMLDetailsElement).open))) await assistant.locator('summary').click();
  const editor = page.getByLabel('어떤 조건을 바꿔볼까요?');
  if (!(await editor.isVisible())) await page.getByRole('button', { name: '새 요청 작성', exact: true }).click();
  await editor.fill('관찰 시간을 2분 더 늘려 주세요.');
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('360초 → 480초');
  const responsePromise = page.waitForResponse(response => response.url().endsWith('/v1/simulations') && response.request().method() === 'POST');
  await page.getByRole('button', { name: '적용하고 계산' }).click();
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
  const input = response.request().postDataJSON();
  expect(input.scenarios[0].duration_s).toBe(480);
  expect(input.scenarios[0].tau_on_s).toBe(60);
  await expect(page.getByRole('status')).toContainText('현재 설정의 계산 결과');
  await expect(page.getByRole('table', { name: '선택 시점에 가장 가까운 실제 계산 표본' })).toContainText('0.7722');
});
