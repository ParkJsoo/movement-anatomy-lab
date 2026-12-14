import { expect, test } from '@playwright/test';

const cases = [
  ['trunk-rotation', '오른쪽으로 돌리기', '왼쪽으로 돌리기', 'FJ1452', '오른쪽으로 돌아갑니다', '왼쪽으로 돌아갑니다'],
  ['trunk-bending', '오른쪽으로 굽히기', '앞으로 굽히기', 'Z_rectusAbdominis_R', '오른쪽으로 기웁니다', '앞으로 굽습니다'],
  ['wrist-deviation', '새끼손가락 쪽 기울이기', '엄지 쪽 기울이기', 'FJ1496', '새끼손가락 쪽으로 기웁니다', '엄지 쪽으로 기웁니다'],
];

for (const [study, first, second, id, current, other] of cases) {
  test(study + ' · 조건과 단계에 맞는 관찰을 구조와 질문에 함께 표시한다', async ({ page }) => {
    test.skip(!process.env.ANATOMY_CONDITION_TEST, '몸통과 손목의 조건별 관찰 자료가 필요합니다.');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const note = page.getByRole('region', { name: '선택 구조 설명' });
    const phase = page.getByRole('combobox', { name: '단계 이동' });
    const answer = page.locator('.scene-answer');
    await page.goto('/anatomy/studies?study=' + study);
    await page.locator('.motion-view [data-ready=true]').first().waitFor();
    await button(first).click();
    await expect(button(first)).toHaveAttribute('aria-pressed', 'true');
    await phase.selectOption('1');
    await page.getByLabel('구조 찾기', { exact: true }).selectOption(id);
    await expect(note).toContainText(current);
    await expect(note.getByText('일반 해부와 출처')).toBeVisible();
    await expect(page.locator('.quick-note p')).toContainText(current);
    await page.locator('.scene-questions > summary').click();
    await button('선택한 구조는?').click();
    await expect(answer).toContainText(current);
    await expect(answer).not.toContainText(other);
    await button(second).click();
    await expect(answer).toHaveCount(0);
    await expect(note).toContainText(other);
    await expect(note).not.toContainText(current);
    await button('두 조건 비교').click();
    await button('선택한 구조는?').click();
    await expect(answer).toContainText(first);
    await expect(answer).toContainText(second);
    await expect(note).toContainText('두 조건 비교');
    await button(first).click();
    await phase.selectOption('65');
    await expect(note).toContainText('돌아옵니다');
    await expect(page.locator('.motion-view > p')).toContainText('동작 전체');
    await expect(page.locator('.motion-view > p')).toContainText(/돌아옵니다|세웁니다/);
    await expect(note).not.toContainText(current);
  });
}
