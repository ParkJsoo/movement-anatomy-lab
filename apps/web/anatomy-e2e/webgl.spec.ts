import { expect, test } from '@playwright/test';

test('WebGL 2를 열지 못해도 지도 검색과 선택을 유지하고 복구 방법을 안내한다', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.assign(window, { restore: () => { HTMLCanvasElement.prototype.getContext = original; } });
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof original;
  });
  await page.goto('/anatomy/atlas?structure=FJ1478');
  const notice = page.getByRole('alert');
  const selection = page.getByLabel('구조 찾기', { exact:true });
  await expect(notice).toContainText('WebGL 2');
  await notice.locator('summary').click();
  await expect(notice.getByText(/그래픽 가속/)).toBeVisible();
  await expect(notice.getByRole('img')).toBeVisible();
  await expect(selection).toHaveValue('FJ1478', { timeout:15000 });
  await selection.selectOption('FJ1512');
  await expect(page.locator('.atlas-selection')).toContainText('짧은갈래');
  await page.evaluate(() => (window as unknown as { restore: () => void }).restore());
  await notice.getByRole('button', { name:'3D 다시 시도' }).click();
  await expect(page.locator('.atlas-canvas[data-ready=true]')).toBeVisible({ timeout:15000 });
  await expect(notice).toHaveCount(0);
  await expect(selection).toHaveValue('FJ1512');
});

test('안티앨리어싱을 사용할 수 없으면 일반 WebGL 2로 한 번 더 시도한다', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this:HTMLCanvasElement, type:string, options?:WebGLContextAttributes) {
      if (type === 'webgl2' && options?.antialias) return null;
      return original.call(this, type, options);
    } as typeof original;
  });
  await page.goto('/anatomy');
  await page.getByRole('button',{name:'더 보기'}).click();
  await page.getByRole('link', { name:'종아리와 발목 자세히 보기' }).click();
  const viewer = page.getByTestId('anatomy-viewer');
  await expect(viewer.locator('canvas')).toHaveAttribute('data-triangles', '36350');
  expect(await viewer.locator('canvas').evaluate(c =>
    (c as HTMLCanvasElement).getContext('webgl2')?.getContextAttributes()?.antialias)).toBe(false);
});

test('부상 자료 오류와 연결 중단을 구별하고 재시도 때 고른 단계로 돌아간다', async ({ page }) => {
  await page.route('**/body.glb', route => route.abort());
  await page.goto('/anatomy/atlas?condition=slap');
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('전신 모형 자료');
  await expect(notice).not.toContainText('WebGL');
  await page.unroute('**/body.glb');
  await notice.getByRole('button', { name:'자료 다시 시도' }).click();
  const canvas = page.locator('.atlas-canvas[data-ready=true] canvas');
  await expect(canvas).toBeVisible({ timeout:15000 });
  await page.getByRole('button', { name:'관련 구조', exact:true }).click();
  await canvas.dispatchEvent('webglcontextlost');
  await expect(notice).toContainText('3D 연결이 중단');
  await expect(notice.getByRole('img')).toHaveAttribute('src','/anatomy/static/slap-1.jpg');
  await expect(page.getByRole('button', { name:'정상과 비교' })).toBeDisabled();
  await notice.getByRole('button', { name:'3D 다시 시도' }).click();
  await expect(canvas).toBeVisible({ timeout:15000 });
  await expect(page.getByRole('button', { name:'관련 구조', exact:true })).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button', { name:'정상과 비교' })).toBeEnabled();
});

test('지도가 로드되기 전에 3D 연결을 잃어도 늦게 도착한 자료가 오류 안내를 덮지 않는다', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/body.glb', async route => {
    await gate;
    await route.continue();
  });
  const request = page.waitForRequest('**/body.glb');
  await page.goto('/anatomy/atlas', { waitUntil:'domcontentloaded' });
  await request;
  const canvas = page.locator('.atlas-canvas canvas');
  await canvas.dispatchEvent('webglcontextlost');
  release();
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('3D 연결이 중단');
  await expect(canvas).toHaveCount(0);
  await notice.getByRole('button', { name: '3D 다시 시도' }).click();
  await expect(page.locator('.atlas-canvas[data-ready=true] canvas')).toHaveCount(1, { timeout:15000 });
  await expect(notice).toHaveCount(0);
});
