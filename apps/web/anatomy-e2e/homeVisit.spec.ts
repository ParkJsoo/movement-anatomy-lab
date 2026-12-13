import { expect, test } from '@playwright/test';

test('전신에서 연 관절은 한 단계로 돌아오고 앞으로 가기에서 다시 열린다', async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'호환 팔꿈치 자료 필요');
  await page.goto('/anatomy');
  const open = page.getByRole('button',{name:'오른쪽 팔꿈치 움직이기'});
  const dialog = page.getByRole('dialog',{name:'팔꿈치 직접 움직이기'});
  const slider = dialog.getByRole('slider');
  await open.click();
  await expect(slider).toBeVisible({timeout:20000});
  await slider.press('Shift+ArrowUp');
  await slider.press('Shift+ArrowUp');
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.goForward();
  await expect(slider).toBeVisible({timeout:20000});
  await page.reload();
  await expect(open).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test('호환되지 않는 팔꿈치만 제외하고 다른 관절과 운동 찾기는 유지한다', async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST || !process.env.ANATOMY_INDEX_TEST,'호환 팔꿈치와 손목 자료 필요');
  await page.route('**/catalog.json',async route=>{
    const response = await route.fetch();
    const json = await response.json();
    json.studies.find((s:{id:string})=>s.id==='elbow-flexion').clips[0].manifestSha256='a'.repeat(64);
    await route.fulfill({response,json});
  });
  await page.goto('/anatomy');
  await expect(page.getByRole('button',{name:'오른쪽 손목 움직이기'})).toBeVisible();
  await expect(page.getByRole('button',{name:'오른쪽 팔꿈치 움직이기'})).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toBeVisible();
});
