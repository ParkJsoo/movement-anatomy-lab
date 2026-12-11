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
  await expect(page.getByRole('list', { name: '적용된 조건 변경', includeHidden: true })).toContainText('30초 → 60초');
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
  expect(download.suggestedFilename().normalize('NFC')).toBe('산소섭취-실험기록.txt');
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

test('assistant outage leaves manual calculations usable and failed execution preserves results', async ({ page, isMobile }) => {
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
  if (isMobile) {
    await expect(page.locator('.assistant-panel')).not.toHaveAttribute('open');
    await expect(page.locator('#experiment-editor')).toBeHidden();
    await expect(page.getByRole('button', { name: '다시 실행', exact: true })).toBeInViewport();
  }
  await page.unroute('**/v1/simulations');
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정');
  await expect(page.getByRole('region', { name: '현재 결과 해석' })).toContainText('시간상수는 60초');
});

test('responsive assistant moves from review to results and back without losing the request', async ({ page, isMobile }, testInfo) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 740 });
  await openAssistant(page);
  const input = page.getByLabel('어떤 조건을 바꿔볼까요?');
  const request = '상승 시간상수를 60초로 바꿔서 비교해줘';
  await input.fill(request);
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  const apply = page.getByRole('button', { name: '적용하고 계산' });
  await expect(apply).toBeVisible();
  if (isMobile) {
    await expect(input).toBeHidden();
    await expect(apply).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('mobile-review.png') });
    await page.getByRole('button', { name: '요청 수정', exact: true }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(request);
    await expect(apply).toHaveCount(0);
    await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  } else {
    await expect(input).toBeVisible();
    await expect(page.getByRole('button', { name: '요청 수정', exact: true })).toBeHidden();
  }
  await apply.click();
  await expect(page.getByRole('status')).toContainText('현재 설정의 계산 결과');
  const saved = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  if (isMobile) {
    await expect(page.locator('.assistant-panel')).not.toHaveAttribute('open');
    await expect(page.getByRole('heading', { name: '계산 결과', exact: true })).toBeFocused();
    await expect(page.getByRole('heading', { name: '계산 결과', exact: true })).toBeInViewport();
    await expect(page.getByRole('img', { name: '시간에 따른 산소섭취 목표값과 계산값' })).toBeInViewport();
    await expect(page.locator('#experiment-editor')).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath('mobile-result.png') });
    await page.getByRole('link', { name: '수치·해석 보기 ↓' }).click();
    await expect(page.locator('.sample-difference')).toBeInViewport();
    await expect(page.getByRole('region', { name: '현재 결과 해석' })).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('mobile-interpretation.png') });
    await page.getByRole('link', { name: '그래프로 돌아가기 ↑' }).click();
    await expect(page.getByRole('heading', { name: '계산 결과', exact: true })).toBeInViewport();
    let calculations = 0;
    page.on('request', r => { if (r.url().endsWith('/v1/simulations')) calculations++; });
    await page.getByRole('button', { name: '조수로 조건 바꾸기', exact: true }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(request);
    await expect(input).toBeInViewport();
    await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', saved!);
    await expect(apply).toHaveCount(0);
    expect(calculations).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } else {
    await expect(page.locator('.assistant-panel')).toHaveAttribute('open');
    await expect(page.locator('.assistant-success')).toBeVisible();
    await expect(page.getByRole('heading', { name: '계산 결과', exact: true })).not.toBeFocused();
  }
});

test('pending assistant calculation can be cancelled and retried at the result', async ({ page, isMobile }) => {
  await openAssistant(page);
  const saved = await page.getByTestId('simulation-result').getAttribute('data-result-id');
  await page.getByRole('button', { name: '반응 속도 비교', exact: true }).click();
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/v1/simulations', async route => { await gate; await route.abort('failed'); });
  await page.getByRole('button', { name: '적용하고 계산' }).click();
  await expect(page.getByRole('status')).toContainText('계산 중');
  if (isMobile) {
    await expect(page.getByRole('button', { name: '계산 취소', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: '조수로 조건 바꾸기', exact: true })).toBeDisabled();
  }
  await page.getByRole('button', { name: '계산 취소', exact: true }).click();
  release();
  await expect(page.getByRole('alert')).toContainText('계산을 취소했습니다');
  await expect(page.getByTestId('simulation-result')).toHaveAttribute('data-result-id', saved!);
  if (isMobile) {
    await expect(page.locator('#experiment-editor')).toBeHidden();
    await expect(page.getByRole('button', { name: '다시 실행', exact: true })).toBeInViewport();
  }
  await page.unroute('**/v1/simulations');
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('현재 설정의 계산 결과');
  await expect(page.getByTestId('simulation-result')).not.toHaveAttribute('data-result-id', saved!);
  await expect(page.locator('.sample-difference')).toContainText('-0.2864');
});

test('a delayed proposal does not pull focus back from the result', async ({ page }) => {
  await openAssistant(page);
  await page.getByRole('button', { name: '반응 속도 비교', exact: true }).click();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/v1/assistant/plan', async route => { const response = await route.fetch(); await gate; await route.fulfill({ response }); });
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.locator('.assistant-feedback')).toContainText('확인하고 있습니다');
  const time = page.getByLabel('시점 직접 입력', { exact: true });
  await time.click();
  await time.fill('120');
  await expect(time).toBeFocused();
  await expect(time).toBeInViewport();
  const before = (await time.boundingBox())!.y;
  release();
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('30초 → 60초');
  await expect(time).toBeFocused();
  await expect(time).toBeInViewport();
  await expect.poll(async () => Math.abs((await time.boundingBox())!.y - before)).toBeLessThan(2);
  await expect(time).toHaveValue('120');
});

test('a delayed proposal does not restore a focused control after scrolling away', async ({ page }) => {
  // A short mobile viewport separates the result control from the footer.
  await page.setViewportSize({ width: 390, height: 600 });
  await openAssistant(page);
  await page.getByRole('button', { name: '반응 속도 비교', exact: true }).click();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/v1/assistant/plan', async route => { const response = await route.fetch(); await gate; await route.fulfill({ response }); });
  await page.getByRole('button', { name: '변경안 확인', exact: true }).click();
  await expect(page.locator('.assistant-feedback')).toContainText('확인하고 있습니다');
  const time = page.getByLabel('시점 직접 입력', { exact: true });
  await time.click();
  await expect(time).toBeInViewport();
  await time.fill('120');
  await page.locator('footer').scrollIntoViewIfNeeded();
  await expect(time).not.toBeInViewport();
  release();
  await expect(page.getByRole('list', { name: '제안된 조건 변경' })).toContainText('30초 → 60초');
  await expect(time).toBeFocused();
  await expect(time).not.toBeInViewport();
  await expect(page.locator('footer')).toBeInViewport();
});
