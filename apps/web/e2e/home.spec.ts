import { expect, test } from '@playwright/test';

test('기본 주소와 기존 전신 링크에서 같은 해부학 홈과 상세 탐색을 연다', async ({ page }) => {
  for (const path of ['/', '/anatomy', '/anatomy/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: '운동해부학 랩' })).toBeVisible();
    await expect(page).toHaveTitle('Movement Anatomy Lab · 해부 구조 탐색');
    await page.getByRole('button', { name: '더 보기' }).click();
    const menu = page.getByRole('dialog', { name: '더 보기' });
    await expect(menu.getByRole('link', { name: '상세 지도 열기' })).toHaveAttribute('href', '/anatomy/atlas');
    await expect(menu.locator('a[href="/"]')).toHaveCount(0);
    await expect(menu.locator('a[href*="area=calf"]')).toHaveCount(0);
    await expect(menu.getByRole('link', { name: '부위별 운동 찾기' })).toBeVisible();
  }
});

test('종아리 상세는 부위별 운동 찾기에서 열고 새로고침할 수 있다', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '더 보기' }).click();
  await page.getByRole('link', { name: '부위별 운동 찾기' }).click();
  await page.getByRole('searchbox').fill('종아리');
  await page.getByRole('link', { name: '오른쪽 종아리 정적 탐색' }).click();
  await expect(page.getByRole('heading', { name: '종아리와 발목의 연결' })).toBeVisible();
  await expect(page).toHaveURL(/\/anatomy\?area=calf$/);
  await page.reload();
  await expect(page.locator('.anatomy-footer')).toHaveCSS('display', 'block');
  await expect(page.getByRole('banner').getByRole('link')).toHaveText('전신으로');
});

test('개발 서버가 장면 질문을 로컬 API로 전달한다', async ({ request }) => {
  const response = await request.post('/v1/anatomy/questions', { data: {} });
  expect(response.status()).toBe(422);
  expect((await response.json()).detail).toContainEqual(expect.objectContaining({ loc: ['body', 'question'] }));
});
