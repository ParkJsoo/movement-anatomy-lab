import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function openAssistant(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('simulation-result')).toBeAttached();
  await page.locator('.assistant-panel>summary').click();
}
async function editConditions(page: Page) {
  await page.getByRole('button', { name: '02 직접 실험' }).click();
  const toggle = page.getByRole('button', { name: /^조건 편집 열기/ });
  if (await toggle.isVisible()) await toggle.click();
}

test('offline request previews exact comparison then uses shared result and explanation', async ({ page }, testInfo) => {
  await openAssistant(page);
  const oldId = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  await page.getByRole('button', { name: '반응 속도 비교', exact: true }).click();
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('30초 → 60초');
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('조건 B');
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', oldId!);
  await expect(page.locator('.selection-table tbody tr')).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('assistant-preview.png'), fullPage: true });
  await page.getByRole('button', { name: '적용하고 계산' }).click();
  await expect(page.locator('.assistant-success')).toContainText('조건을 바꿔 계산했습니다');
  await expect(page.locator('.assistant-feedback')).not.toContainText('아직 계산하지 않았으며');
  await expect(page.getByRole('list', { name: '적용된 조건 변경' })).toContainText('30초 → 60초');
  await expect(page.getByTestId('simulation-result')).not.toHaveAttribute('data-result-id', oldId!);
  await page.getByLabel('시점 직접 입력', { exact: true }).fill('90');
  const samples = page.getByRole('table', { name: '선택 시점에 가장 가까운 실제 계산 표본' });
  await expect(samples).toContainText('1.0585');
  await expect(samples).toContainText('0.7722');
  await expect(page.locator('.sample-difference')).toContainText('-0.2864');
  await expect(page.getByRole('region', { name: '현재 결과 해석' })).toContainText('조건 B');
  await expect(page.getByRole('region', { name: '현재 결과 해석' })).toContainText('시간상수는 60초');
  const actualId = (await page.getByTestId('simulation-result').getAttribute('data-result-id'))!;
  await expect(page.locator('.assistant-success')).not.toContainText(actualId);
  await page.getByRole('button', { name: '이 결과가 나온 이유' }).click();
  await expect(page.getByLabel('시점 직접 입력', { exact: true })).toHaveValue('90');
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', actualId);
  await expect(page.locator('body')).not.toContainText(actualId);
  await expect(page.locator('body')).not.toContainText('JSON');
  await expect(page.locator('body')).not.toContainText('결과 ID');
  const save = page.getByRole('button', { name: '실험 기록 저장' });
  await expect(save.locator('span')).toBeVisible();
  const pendingDownload = page.waitForEvent('download');
  await save.click();
  const download = await pendingDownload;
  expect(download.suggestedFilename()).toBe('산소섭취-실험기록.txt');
  const record = await readFile((await download.path())!, 'utf8');
  expect(record).toContain('선택한 시점: 90초');
  expect(record).toContain('산소섭취량: 1.0585 L/min');
  expect(record).toContain('산소섭취량: 0.7722 L/min');
  expect(record).toContain('같은 90초에서 B − A: -0.2864 L/min');
  expect(record).not.toContain(actualId);
  await page.screenshot({ path: testInfo.outputPath('assistant-result.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('ambiguous commands and changed drafts never apply a stale plan', async ({ page }) => {
  await openAssistant(page);
  const oldId = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  let calculations = 0;
  page.on('request', request => { if (request.url().endsWith('/v1/simulations')) calculations++; });
  await page.getByLabel('어떤 조건을 바꿔볼까요?').fill('상승 시간상수를 바꿔줘');
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.locator('.assistant-feedback')).toContainText('조건과 기존 계산 결과는 변경하지 않았습니다');
  await expect(page.getByRole('button', { name: '적용하고 계산' })).toHaveCount(0);
  await page.getByLabel('어떤 조건을 바꿔볼까요?').fill('내 VO2max를 알려줘');
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.locator('.assistant-feedback')).toContainText('지원 항목');
  expect(calculations).toBe(0);
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', oldId!);
  await page.getByRole('button', { name: '90초에 운동 중단', exact: true }).click();
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('240초 → 90초');
  await editConditions(page);
  await page.getByLabel('조건 A 상승 시간상수').fill('80');
  await expect(page.getByRole('button', { name: '적용하고 계산' })).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('이전 실행 결과');
  expect(calculations).toBe(0);
});

test('assistant outage leaves manual calculations usable and failed execution preserves results', async ({ page }) => {
  await openAssistant(page);
  await page.route('**/v1/assistant/plan', route => route.abort('failed'));
  await page.getByLabel('어떤 조건을 바꿔볼까요?').fill('상승 시간상수를 1분으로 바꿔줘');
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.locator('.assistant-error')).toContainText('연결할 수 없습니다');
  await editConditions(page);
  await page.getByLabel('조건 A 상승 시간상수').fill('45');
  await page.getByRole('button', { name: '시뮬레이션 실행' }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  const saved = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  await page.unroute('**/v1/assistant/plan');
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('45초 → 60초');
  await page.route('**/v1/simulations', route => route.abort('failed'));
  await page.getByRole('button', { name: '적용하고 계산' }).click();
  await expect(page.locator('.assistant-feedback')).toContainText('계산을 완료하지 못했습니다');
  await expect(page.locator('.assistant-feedback')).not.toContainText('아직 계산하지 않았으며');
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', saved!);
  await expect(page.getByRole('status')).toContainText('이전 실행 결과');
  await expect(page.locator('.assistant-success')).toHaveCount(0);
  await page.unroute('**/v1/simulations');
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  await expect(page.getByRole('region', { name: '현재 결과 해석' })).toContainText('시간상수는 60초');
});
