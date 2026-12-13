import { expect, test } from '@playwright/test';

test('첫 화면에서 운동이나 근육을 검색하고 연결된 장면과 부하 비교를 찾는다',async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'오른쪽 팔꿈치 자료가 연결된 목록');
  const files:string[]=[];
  page.on('request',request=>{if (request.url().endsWith('/motion.bin')) files.push(request.url());});
  await page.goto('/anatomy');
  const cover=page.getByRole('link',{name:/팔꿈치 · 부하 비교/});
  await expect(cover).toHaveAttribute('href','/anatomy/studies?joint=elbow&load=compare');
  await expect(cover.locator('img')).toBeVisible();
  await expect(page.getByRole('link',{name:'3D 전신 지도 열기'})).toHaveAttribute('href','/anatomy/atlas');
  const search=page.getByRole('searchbox');
  await search.fill('이두컬');
  await search.press('Enter');
  await expect(page).toHaveURL(/studies\?q=/);
  await expect(search).toHaveValue('이두컬');
  await expect(page.getByRole('button',{name:'팔꿈치 직접 움직이기'})).toBeVisible();
  await expect(page.getByRole('link',{name:/팔꿈치 굽힘/})).toHaveAttribute('href','/anatomy/studies?study=elbow-flexion');
  await search.fill('');
  await expect(page.getByRole('link',{name:'팔꿈치 부하 비교'})).toHaveAttribute('href','/anatomy/studies?joint=elbow&load=compare');
  await expect(page.getByText('장면 출처와 이용 조건')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(files).toEqual([]);
  for (const name of ['부위로 보기','운동으로 보기']) {
    const mode=page.getByRole('button',{name,exact:true});
    await mode.click();
    await mode.hover();
    await expect(mode).toHaveAttribute('aria-pressed','true');
    await expect(mode).toHaveCSS('background-color','rgb(16, 79, 70)');
    await expect(mode).toHaveCSS('color','rgb(255, 255, 255)');
  }
});
