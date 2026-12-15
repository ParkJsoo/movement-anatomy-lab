import { expect, test, type Page } from '@playwright/test';

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const ready = (page: Page) => page.locator('.motion-view [data-ready=true]');
const slider = (page: Page) => page.getByRole('slider', {name: '재생 위치'});

async function save(page: Page) {
  await click(page, '장면 저장');
  return page.evaluate(() => JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0]);
}

test.beforeEach(() => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '질문에 대응하는 운동 카탈로그가 필요합니다.');
  test.setTimeout(60_000);
});

test('비교 질문을 취소하면 원래 구도가 남고 재시도하면 하강의 두 접합부를 구분한다', async ({ page, isMobile }) => {
  const path = '/anatomy/studies?study=heel-raise';
  await page.goto(path);
  await expect(ready(page)).toHaveCount(1, {timeout:15000});
  await slider(page).fill('24');
  await click(page, '뼈만 보기');
  const before = await save(page);
  await page.route('**/motion.bin', route => route.abort(), { times: 2 });
  await click(page, '근육과 힘줄');
  const dialog = page.getByRole('dialog', { name:'다른 조건 불러오기' });
  await expect(dialog.getByRole('alert')).toBeVisible();
  await click(page, '취소');
  expect((await save(page)).scene).toEqual(before.scene);
  await click(page, '근육과 힘줄');
  await click(page, '다른 조건 다시 불러오기');
  await expect(ready(page)).toHaveCount(2, {timeout:15000});
  await expect(page.locator('.comparison-reading')).toContainText('근활성도');
  if (isMobile) await expect(page.locator('.comparison-name')).toContainText('가자미근');
  const junction = await save(page);
  expect(junction.scene).toMatchObject({ frame:92, compare:true, selected:'FJ1437',
    layers:['bones','deep','tendons'], closeup:{kind:'junction', ids:['FJ1437','FJ1405']} });
  await page.goto(path + '&item=' + junction.id);
  await expect(ready(page)).toHaveCount(2, {timeout:15000});
  await expect(page.locator('.comparison-reading')).toContainText('근활성도');
  expect((await save(page)).scene).toEqual(junction.scene);
  await click(page, '힘줄과 뼈');
  const heel = await save(page);
  expect(heel.scene).toMatchObject({ frame:92, selected:'FJ3360', closeup:{kind:'insertion', ids:['FJ1405','FJ3360']} });
  expect(heel.scene.camera.target).not.toEqual(junction.scene.camera.target);
  await slider(page).fill('48');
  await click(page, '힘줄과 뼈');
  expect((await save(page)).scene).toEqual(heel.scene);
  await page.getByRole('checkbox',{name:'힘줄',exact:true}).uncheck();
  await expect(page.locator('.comparison-reading')).toHaveCount(0);
  expect((await save(page)).scene.closeup).toEqual({kind:'selection',ids:['FJ3360']});
  await click(page, '앞발 지지');
  expect((await save(page)).scene.closeup).toBeUndefined();
  await expect(slider(page)).toHaveValue('48');
});

for (const [study, variant, first, second, frame, a, b, note] of [
  ['elbow-flexion', '중립에 가까운 자세 · 엄지 위', '손과 노뼈', '두 갈래와 힘줄', 24, 'FJ3349', 'FJ1478', '공통 힘줄'],
  ['squat', '깊은 스쿼트', '골반 높이', '무릎뼈 위아래', 48, 'FJ3152', 'FJ3381', '서로 다른 표본'],
] as const) {
  test(study + ' · 두 번째 조건에서 비교 질문을 바꾸고 다시 재생한다', async ({ page }) => {
    await page.goto('/anatomy/studies?study=' + study);
    await click(page, variant);
    await expect(page.getByRole('button', {name:variant, exact:true})).toHaveAttribute('aria-pressed','true',{timeout:15000});
    await click(page, first);
    await expect(ready(page)).toHaveCount(2, {timeout:15000});
    const firstScene = (await save(page)).scene;
    expect(firstScene).toMatchObject({frame, variant:1, compare:true, selected:a, layers:['bones']});
    if (study === 'elbow-flexion') {
      const {position, target} = firstScene.camera;
      expect(position[0]).toBeLessThan(target[0]);
      expect(position[2]).toBeGreaterThan(target[2]);
    }
    await click(page, '선택만 보기');
    await click(page, second);
    await expect(page.locator('.comparison-reading')).toContainText(note);
    const secondScene = (await save(page)).scene;
    expect(secondScene).toMatchObject({frame, variant:1, compare:true, selected:b});
    if (study === 'squat') {
      const {position, target} = secondScene.camera;
      expect(position[1]).toBeGreaterThan(target[1]);
      expect(position[2]).toBeGreaterThan(target[2]);
    }
    await click(page, '재생');
    await expect(slider(page)).toHaveValue('120',{timeout:12000});
    await click(page, '두 조건 비교');
    await expect(page.locator('.comparison-reading')).toHaveCount(0);
  });
}
