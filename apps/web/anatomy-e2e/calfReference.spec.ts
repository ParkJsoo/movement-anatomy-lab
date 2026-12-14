import { expect, test, type Page } from '@playwright/test';

const oldKey = 'movement-anatomy.a0.scene.v1';
const key = 'movement-anatomy.calf.scene.v1';
const path = '/anatomy?area=calf';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const canvas = (page: Page) => page.getByTestId('anatomy-viewer').locator('canvas');
async function snapshot(page: Page) {
  await button(page, '정적 장면 저장').click();
  return page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
}

test('시작 자세마다 전체 맞춤을 다시 계산하고 연결부 확대와 선택 구조를 복원한다', async ({ page }) => {
  await page.goto(path);
  await expect(canvas(page)).toHaveAttribute('data-triangles', '36350');
  await expect(canvas(page)).toBeInViewport();
  await button(page, '앉아서 · 무릎 굽힘').click();
  await button(page, '전체 맞춤').click();
  const seated = await snapshot(page);
  expect(seated.fit).toBe(true);
  await button(page, '앞발과 뒤꿈치 보기').click();
  await button(page, '저장 장면 다시 열기').click();
  await button(page, '서서 · 무릎 폄').click();
  const standing = await snapshot(page);
  expect(standing.camera.target[1]).toBeGreaterThan(seated.camera.target[1] + 150);
  expect(standing.assetVersion).not.toBe(seated.assetVersion);
  await button(page, '힘줄 연결 확대').click();
  const focused = await snapshot(page);
  expect(focused.selected).toBe('FJ1405');
  expect(focused.layers).toEqual(['bones', 'deep', 'tendons']);
  await button(page, '앉아서 · 무릎 굽힘').click();
  await button(page, '앞발과 뒤꿈치 보기').click();
  await page.getByRole('button', { name: /오른쪽 무릎뼈/ }).click();
  await button(page, '선택 구조 격리').click();
  await button(page, '저장 장면 다시 열기').click();
  await expect(button(page, '서서 · 무릎 폄')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('표층근', { exact: true })).not.toBeChecked();
  // OrbitControls recomputes the position from its spherical coordinates.
  const expectedPosition = focused.camera.position.map((n: number) => expect.closeTo(n, 8));
  expect(await snapshot(page)).toEqual({ ...focused, camera: { ...focused.camera, position: expectedPosition } });
});

test('이전 원본의 저장 상태를 새 시작 장면과 별도로 보존한다', async ({ page }) => {
  await page.goto(path + '&model=original');
  await expect(canvas(page)).toHaveAttribute('data-triangles', '36330');
  await button(page, '정적 장면 저장').click();
  const old = await page.evaluate(k => localStorage.getItem(k), oldKey);
  await page.goto(path);
  await button(page, '앉아서 · 무릎 굽힘').click();
  const saved = await snapshot(page);
  await page.getByRole('link', { name: '이전 저장용 원본 모델 열기' }).click();
  await button(page, '저장 장면 다시 열기').click();
  await expect(page.getByRole('status')).toContainText('저장한 버전');
  expect(await page.evaluate(k => localStorage.getItem(k), oldKey)).toEqual(old);
  await page.getByRole('link', { name: '뒤꿈치 들기 시작 자세로 돌아가기' }).click();
  await button(page, '저장 장면 다시 열기').click();
  await expect(button(page, '앉아서 · 무릎 굽힘')).toHaveAttribute('aria-pressed', 'true');
  expect(await snapshot(page)).toEqual(saved);
});

test('손상된 시작 자세는 그리지 않고 잘못된 구조 링크를 임의로 대체하지 않는다', async ({ page }) => {
  await page.route('**/calf-start.bin', async route => {
    const response = await route.fetch();
    const body = await response.body();
    body[1] ^= 1;
    await route.fulfill({ response, body });
  }, { times: 1 });
  await page.goto(path + '&structure=FJ1405&structure=FJ1437');
  await expect(page.getByRole('alert')).toContainText('시작 자세');
  await expect(canvas(page)).toHaveCount(0);
  await button(page, '자산 다시 시도').click();
  await expect(canvas(page)).toHaveAttribute('data-triangles', '36350');
  await expect(page.getByRole('status')).toContainText('구조를 확인할 수 없습니다');
  await expect(page.locator('.anatomy-structure-list [aria-pressed=true]')).toHaveCount(0);
});

test('정적 대체 그림과 사용 가능한 조작은 현재 자세를 따른다', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto(path);
  await expect(button(page, '힘줄 연결 확대')).toBeDisabled();
  await button(page, '앉아서 · 무릎 굽힘').click();
  const image = page.getByRole('alert').getByRole('img');
  await expect(image).toHaveAttribute('src', '/anatomy/static/calf-seated.jpg');
  await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await expect(button(page, '앞발과 뒤꿈치 보기')).toBeDisabled();
});

test('상세 지도에서 힘줄을 선택해 앉은 시작 자세와 실제 운동을 왕복한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_CALF_TEST, '일치하는 뒤꿈치 들기 두 조건과 지도 색인이 필요합니다.');
  test.setTimeout(75000);
  await page.goto('/anatomy/atlas?structure=FJ1405');
  await page.getByRole('link', { name: '뒤꿈치 들기 시작 자세로 보기' }).click();
  await expect(page.locator('.anatomy-selection')).toContainText('아킬레스건');
  await button(page, '앉아서 · 무릎 굽힘').click();
  await button(page, '힘줄 연결 확대').click();
  await page.getByRole('link', { name: '이 자세로 운동 열기' }).click();
  await expect(page.getByLabel('구조 찾기', { exact: true })).toHaveValue('FJ1405', { timeout: 20000 });
  await expect(page.getByRole('slider', { name: '재생 위치' })).toHaveValue('0');
  await expect(page.getByRole('button', { name: /앉아서.*무릎 굽힘/ })).toHaveAttribute('aria-pressed', 'true');
  await page.goBack();
  await expect(button(page, '앉아서 · 무릎 굽힘')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('표층근', { exact: true })).not.toBeChecked();
  await page.goBack();
  await expect(page.getByLabel('구조 찾기', { exact: true })).toHaveValue('FJ1405', { timeout: 15000 });
});

test('3D 연결 중단 중에 격리한 무릎뼈를 복구 시 화면에 가져온다', async ({ page }) => {
  await page.goto(path);
  await button(page, '앞발과 뒤꿈치 보기').click();
  const foot = await snapshot(page);
  await canvas(page).evaluate(el => (el as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.getByRole('alert')).toContainText('3D 연결이 중단');
  await page.getByRole('button', { name: /오른쪽 무릎뼈/ }).click();
  await button(page, '선택 구조 격리').click();
  const pending = await snapshot(page);
  expect(pending.camera).toBeNull();
  await button(page, '3D 다시 시도').click();
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  const knee = await snapshot(page);
  expect(knee.isolated).toBe(true);
  expect(knee.camera.target[1]).toBeGreaterThan(foot.camera.target[1] + 200);
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(pending)]);
  await button(page, '앞발과 뒤꿈치 보기').click();
  await button(page, '저장 장면 다시 열기').click();
  expect(await snapshot(page)).toMatchObject({ selected: knee.selected, isolated: true, fit: true });
});

test('같은 판본에서 힘줄의 표시층만 바뀌어도 목록을 거부하고 다시 받는다', async ({ page }) => {
  await page.route('**/anatomy/manifest.json', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.structures.find((s: { id: string }) => s.id === 'FJ1405').layer = 'superficial';
    await route.fulfill({ response, json });
  }, { times: 1 });
  await page.goto(path);
  await expect(page.getByRole('alert')).toContainText('자산 목록');
  await button(page, '자산 다시 시도').click();
  await button(page, '힘줄 연결 확대').click();
  expect((await snapshot(page)).selected).toBe('FJ1405');
});

test('기존 모델에서 깨진 표면 파일의 내용을 노출하지 않고 복구한다', async ({ page }) => {
  await page.route('**/meshes/FJ1405.json', route => route.fulfill({ body: 'invalid mesh' }), { times: 1 });
  await page.goto(path + '&model=original');
  await expect(page.getByRole('alert')).toContainText('연결과 파일을 확인');
  await button(page, '자산 다시 시도').click();
  await expect(canvas(page)).toHaveAttribute('data-triangles', '36330');
});

test('구판에서 3D 재시도 전에 카메라 없는 저장을 복원해도 전체가 보인다', async ({ page }) => {
  await page.goto(path + '&model=original');
  const save = async () => {
    await button(page, '정적 장면 저장').click();
    return page.evaluate(k => JSON.parse(localStorage.getItem(k)!), oldKey);
  };
  await button(page, '전체 맞춤').click();
  const fitted = await save();
  await button(page, '측면').click();
  expect((await save()).camera.target).not.toEqual(fitted.camera.target);
  await canvas(page).evaluate(el => (el as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.getByRole('alert')).toContainText('3D 연결이 중단');
  await page.getByRole('button', { name: /오른쪽 무릎뼈/ }).click();
  await button(page, '선택 구조 격리').click();
  expect((await save()).camera).toBeNull();
  await button(page, '저장 장면 다시 열기').click();
  await button(page, '3D 다시 시도').click();
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  expect(await save()).toMatchObject({ isolated: true, camera: fitted.camera });
});
