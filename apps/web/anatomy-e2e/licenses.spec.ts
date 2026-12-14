import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('전신 탐색을 유지하면서 출처와 라이브러리 허가문을 새 탭에서 읽는다', async ({ page }) => {
  await page.goto('/anatomy');
  await page.getByRole('button', { name: '더 보기' }).click();
  const link = page.getByRole('link', { name: /출처와 라이선스/ });
  const opened = page.waitForEvent('popup');
  await link.click();
  const credits = await opened;
  await expect(credits.getByRole('heading', { level: 1 })).toHaveText('출처와 라이선스');
  await expect(credits.locator('main')).toContainText('BodyParts3D, © The Database Center for Life Science');
  await expect(credits.locator('main')).toContainText('Gauthier Kervyn');
  await expect(credits.locator('a[href="https://doi.org/10.22452/RD/5T6TZ7"]')).toContainText('Musculoskeletal');
  for (const id of ['by/4.0', 'by-sa/4.0', 'by-sa/2.1/jp']) {
    await expect(credits.locator('a[href="https://creativecommons.org/licenses/' + id + '/"]').first()).toBeVisible();
  }
  expect(await credits.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await credits.getByRole('link', { name: '웹 라이브러리 고지 전문 보기' }).click();
  await expect(credits).toHaveURL(/\/third-party-licenses\.txt$/);
  const notices = await credits.locator('body').textContent();
  for (const pkg of ['react', 'react-dom', 'scheduler', 'lucide-react', 'three']) {
    const dir = new URL('../node_modules/' + pkg + '/', import.meta.url);
    const { version } = JSON.parse(readFileSync(new URL('package.json', dir), 'utf8'));
    expect(notices).toContain(pkg + ' - ' + version);
    expect(notices).toContain(readFileSync(new URL('LICENSE', dir), 'utf8').trim());
  }
  await credits.close();
  await expect(link).toBeVisible();
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(page.getByRole('button', { name: '더 보기' })).toBeVisible();
});
