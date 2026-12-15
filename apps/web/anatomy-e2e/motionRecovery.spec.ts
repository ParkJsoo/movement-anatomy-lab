import { expect, test } from '@playwright/test';

for (const { study, id, pane } of [
  { study: 'wrist-motion', id: 'FJ1490', pane: 0 },
  { study: 'trunk-rotation', id: 'FJ3154', pane: 1 },
]) {
  test(`${study} · 3D 중단 중 재생을 멈추고 직접 고른 프레임에서 다시 시작한다`, async ({ page }) => {
    test.skip(!process.env.ANATOMY_RECOVERY_TEST, '손목과 몸통 회전 카탈로그가 필요합니다.');
    test.slow();
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const ready = page.locator('.motion-view [data-ready=true]');
    const slider = page.getByRole('slider', { name: '재생 위치' });
    const selection = page.getByLabel('구조 찾기', { exact: true });
    await page.goto('/anatomy/studies?study=' + study);
    await expect(ready).toHaveCount(1, { timeout: 20000 });
    if (pane) {
      await button('두 조건 비교').click();
      await expect(ready).toHaveCount(2, { timeout: 20000 });
    }
    await selection.selectOption(id);
    await button('옆').click();
    await button('반복').click();
    await button('재생').click();
    await expect(slider).not.toHaveValue('0');
    await page.locator('.motion-view canvas').nth(pane).evaluate(el =>
      (el as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
    await expect(button('3D 다시 시도')).toBeVisible();
    await expect(button('재생')).toBeDisabled({ timeout: 2000 });
    const stopped = await slider.inputValue();
    await button('3D 다시 시도').click();
    await expect(ready).toHaveCount(pane + 1);
    await expect(button('재생')).toBeEnabled();
    await expect(slider).toHaveValue(stopped);
    await expect(selection).toHaveValue(id);
    await expect(button('반복')).toHaveAttribute('aria-pressed', 'true');
    await slider.fill('48');
    await button('재생').click();
    await expect(slider).not.toHaveValue('48');
    await button('정지').click();
  });
}
