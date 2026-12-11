import { expect, test } from '@playwright/test';

test('real API baseline, comparison and mode preservation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('result-id')).toBeVisible();
  await page.getByLabel('시점 직접 입력').fill('240');
  await expect(page.getByText('1.4970', { exact: false }).first()).toBeVisible();
  const id = await page.getByTestId('result-id').textContent();
  await page.getByRole('button', { name: '02 직접 실험' }).click();
  await expect(page.getByTestId('result-id')).toHaveText(id!);
  await expect(page.getByLabel('살펴볼 시점')).toHaveValue('240');
  await page.getByRole('button', { name: /비교 조건 추가/ }).click();
  await page.getByLabel('조건 B 상승 시간상수').fill('60');
  await page.getByRole('button', { name: '시뮬레이션 실행 →' }).click();
  await expect(page.getByRole('status')).toHaveText('현재 설정의 계산 결과');
  await expect(page.getByText('1.4403', { exact: false }).first()).toBeVisible();
  const comparisonId = await page.getByTestId('result-id').textContent();
  await page.getByRole('button', { name: '이 결과가 나온 이유 ↗' }).click();
  await expect(page.getByTestId('result-id')).toHaveText(comparisonId!);
  await expect(page.getByLabel('살펴볼 시점')).toHaveValue('240');
  await page.getByText('전체 수치 표', { exact: false }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByLabel('표의 조건').selectOption('1');
  await expect(page.getByRole('table')).toContainText('조건 B');
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
});

test('API failure retains draft and prior result with retry', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('result-id')).toBeVisible();
  const id = await page.getByTestId('result-id').textContent();
  await page.getByRole('button', { name: '02 직접 실험' }).click();
  await page.getByLabel('조건 A 상승 시간상수').fill('80');
  await page.route('**/v1/simulations', route => route.abort('failed'));
  await page.getByRole('button', { name: '시뮬레이션 실행 →' }).click();
  await expect(page.getByRole('alert')).toContainText('연결할 수 없습니다');
  await expect(page.getByLabel('조건 A 상승 시간상수')).toHaveValue('80');
  await expect(page.getByTestId('result-id')).toHaveText(id!);
  await expect(page.getByRole('status')).toContainText('이전 실행 결과');
  await page.unroute('**/v1/simulations');
  await page.getByRole('button', { name: '다시 실행' }).click();
  await expect(page.getByRole('status')).toHaveText('현재 설정의 계산 결과');
});
