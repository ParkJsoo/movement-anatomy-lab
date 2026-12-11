import { expect, test, type Page } from '@playwright/test';

async function editConditions(page: Page) {
  await page.getByRole('button', { name: '02 직접 실험' }).click();
  const toggle = page.getByRole('button', { name: /^조건 편집 열기/ });
  if (await toggle.isVisible()) await toggle.click();
}

test('preset comparison and direct graph inspection keep result identity', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeAttached();
  await page.getByRole('button', { name: '예제 불러오기: 짧은 운동 비교' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('90');
  await expect(page.getByText('1.0585', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('0.7722', { exact: false }).first()).toBeVisible();
  await expect(page.locator('.condition-differences')).toContainText('A 30 초');
  await expect(page.locator('.condition-differences')).toContainText('B 60 초');
  await expect(page.locator('.sample-difference')).toContainText('-0.2864');
  const id = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  const plot = page.getByRole('img', { name: '시간에 따른 산소섭취 목표값과 계산값' });
  await plot.click({ position: { x: 180, y: 120 } });
  await expect(page.getByLabel('시점 직접 입력', { exact: true })).not.toHaveValue('90');
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', id!);
  await page.screenshot({ path: testInfo.outputPath('comparison.png'), fullPage: true });
  await editConditions(page);
  await page.getByRole('tab', { name: '조건 B', exact: true }).click();
  await expect(page.getByLabel('조건 B 상승 시간상수')).toHaveValue('60');
  await expect(page.getByLabel('조건 A 상승 시간상수')).toHaveCount(0);
});

test('executed comparison stays distinct from edits and concept focus', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeAttached();
  await page.getByRole('button', { name: '예제 불러오기: 반응 속도 비교' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('90');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('comparison-overview.png'), fullPage: true });
  const layout = await page.locator('.current-interpretation').evaluate(element => ({
    bottom: element.getBoundingClientRect().bottom, viewport: innerHeight,
    pageWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth,
  }));
  expect(layout.pageWidth).toBeLessThanOrEqual(layout.viewportWidth);
  // The primary comparison should fit beside the graph on the desktop target.
  if (testInfo.project.name === 'chromium') expect(layout.bottom).toBeLessThanOrEqual(layout.viewport);
  await editConditions(page);
  await page.getByRole('tab', { name: '조건 B', exact: true }).click();
  const interpretation = page.getByRole('region', { name: '현재 결과 해석' });
  await expect(interpretation).toContainText('시간상수는 60초');
  await page.getByLabel('조건 B 상승 시간상수').fill('80');
  await expect(page.getByRole('status')).toContainText('이전 실행 결과');
  await expect(page.locator('.condition-differences')).toContainText('B 60 초');
  await expect(interpretation).toContainText('이전 실행 기준');
  await page.getByRole('button', { name: '시뮬레이션 실행' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  await expect(page.locator('.condition-differences')).toContainText('B 80 초');
  await expect(interpretation).toContainText('시간상수는 80초');
  await page.getByRole('button', { name: '이 결과가 나온 이유' }).click();
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('177');
  await expect(page.getByRole('button', { name: '개념 초점 60 s로 이동' })).toBeVisible();
  await expect(interpretation).toContainText('표본 177 s');
  await page.getByRole('button', { name: '개념 초점 60 s로 이동' }).click();
  await expect(page.getByLabel('시점 직접 입력', { exact: true })).toHaveValue('60');
});

test('short recovery and unmatched sample times cannot imply faster recovery', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeAttached();
  await page.getByRole('button', { name: '예제 불러오기: 짧은 운동 비교' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  await expect(page.locator('.loaded-preset-description')).toContainText('60–90초 운동 · 360초까지 관찰');
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('75');
  await expect(page.getByLabel('선택 구간 정보')).toContainText('60–90 s, 가상 부하 1');
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('177');
  const interpretation = page.getByRole('region', { name: '현재 결과 해석' });
  await expect(interpretation).toContainText('두 조건 모두 45초');
  await expect(interpretation).toContainText('시작값이 다릅니다');
  await expect(interpretation).toContainText('더 빠른 회복이라고 해석하지 않습니다');
  await page.screenshot({ path: testInfo.outputPath('recovery.png'), fullPage: true });
  if (testInfo.project.name === 'mobile') {
    await page.setViewportSize({ width: 320, height: 844 });
    for (const selector of ['.loaded-preset-description', '.selected-phase', '.selection-table']) {
      const bounds = await page.locator(selector).evaluate(element => ({
        width: element.clientWidth, scroll: element.scrollWidth,
        right: element.getBoundingClientRect().right, viewport: innerWidth,
      }));
      expect(bounds.scroll).toBeLessThanOrEqual(bounds.width + 1);
      expect(bounds.right).toBeLessThanOrEqual(bounds.viewport);
    }
    await page.screenshot({ path: testInfo.outputPath('narrow-recovery.png'), fullPage: true });
  }
  await editConditions(page);
  await page.getByRole('tab', { name: '조건 B', exact: true }).click();
  await page.getByLabel('조건 B 표본 간격').fill('2');
  await page.getByRole('button', { name: '시뮬레이션 실행' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('91');
  await expect(interpretation).toContainText('A 91초 / B 90초');
  await expect(page.locator('.sample-difference')).toHaveCount(0);
});

test('real API baseline, comparison and mode preservation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeVisible();
  await page.getByLabel('시점 직접 입력').fill('240');
  await expect(page.getByText('1.4970', { exact: false }).first()).toBeVisible();
  const id = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  await editConditions(page);
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', id!);
  await expect(page.getByLabel('살펴볼 시점')).toHaveValue('240');
  await page.getByRole('button', { name: /비교 조건 추가/ }).click();
  await page.getByLabel('조건 B 상승 시간상수').fill('60');
  await page.getByLabel('조건 B 전체 관찰시간').fill('900');
  await page.getByRole('button', { name: '시뮬레이션 실행' }).click();
  await expect(page.getByRole('status')).toHaveText('현재 설정의 계산 결과');
  await expect(page.getByText('1.4403', { exact: false }).first()).toBeVisible();
  const comparisonId = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  await page.getByLabel('시점 직접 입력').fill('600');
  await expect(page.getByRole('region', { name: '현재 결과 해석' })).toContainText('관찰 범위 밖');
  await page.getByLabel('시점 직접 입력').fill('240');
  await page.getByRole('button', { name: '이 결과가 나온 이유' }).click();
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', comparisonId!);
  await expect(page.getByLabel('살펴볼 시점')).toHaveValue('240');
  await page.locator('summary').filter({ hasText: '전체 수치 표' }).click();
  await expect(page.getByRole('table', { name: /조건 A 계산 결과/ })).toBeVisible();
  await page.getByLabel('표의 조건').selectOption('1');
  await expect(page.getByRole('table', { name: /조건 B 계산 결과/ })).toBeVisible();
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
});

test('API failure retains draft and prior result with retry', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeVisible();
  const id = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  await editConditions(page);
  await page.getByLabel('조건 A 상승 시간상수').fill('80');
  await page.route('**/v1/simulations', route => route.abort('failed'));
  await page.getByRole('button', { name: '시뮬레이션 실행' }).click();
  await expect(page.getByRole('alert')).toContainText('연결할 수 없습니다');
  await expect(page.getByLabel('조건 A 상승 시간상수')).toHaveValue('80');
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', id!);
  await expect(page.getByRole('status')).toContainText('이전 실행 결과');
  await page.unroute('**/v1/simulations');
  await page.getByRole('button', { name: '다시 실행' }).click();
  await expect(page.getByRole('status')).toHaveText('현재 설정의 계산 결과');
});


test('dense valid transitions preserve timeline proportions without horizontal overflow', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeAttached();
  await editConditions(page);
  await page.getByLabel('조건 A 전체 관찰시간').fill('900');
  for (let index = 0; index < 16; index++) {
    if (index >= 3) await page.getByRole('button', { name: '전환 추가', exact: true }).click();
    if (index > 0) await page.getByLabel(`조건 A 전환 ${index + 1} 시각`, { exact: true }).fill((index / 10).toFixed(1));
    await page.getByLabel(`조건 A 전환 ${index + 1} 부하`, { exact: true }).fill(String(index % 2));
  }
  await page.getByRole('button', { name: '시뮬레이션 실행' }).click();
  await expect(page.getByRole('status')).toHaveText('현재 설정의 계산 결과');
  const layout = await page.locator('.phase-strip').evaluate(element => ({
    width: element.clientWidth,
    scrollWidth: element.scrollWidth,
    lastPhaseWidth: element.lastElementChild!.getBoundingClientRect().width,
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width + 1);
  expect(layout.lastPhaseWidth / layout.width).toBeGreaterThan(0.99);
  expect(layout.pageWidth).toBeLessThanOrEqual(layout.viewportWidth);
});
