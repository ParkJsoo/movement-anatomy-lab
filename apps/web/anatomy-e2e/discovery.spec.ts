import { expect, test } from '@playwright/test';

test('첫 화면에서 운동이나 근육을 검색하고 연결된 장면과 부하 비교를 찾는다',async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'오른쪽 팔꿈치 자료가 연결된 목록');
  const files:string[]=[];
  page.on('request',request=>{if (request.url().endsWith('/motion.bin')) files.push(request.url());});
  await page.goto('/anatomy');
  const cover=page.getByRole('button',{name:'오른쪽 팔꿈치 움직이기'});
  await expect(cover).toBeVisible();
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:20000});
  await page.getByRole('button',{name:'더 보기'}).click();
  await expect(page.getByRole('link',{name:'3D 전신 지도 열기'})).toHaveAttribute('href','/anatomy/atlas');
  await page.getByRole('button',{name:'닫기'}).click();
  const search=page.getByRole('searchbox');
  await search.fill('이두컬');
  await search.press('Enter');
  await expect(page).toHaveURL(/studies\?q=/);
  await expect(search).toHaveValue('이두컬');
  await expect(page.getByRole('button',{name:'팔꿈치 직접 움직이기'})).toBeVisible();
  await expect(page.getByRole('link',{name:/팔꿈치 굽힘/})).toHaveAttribute('href','/anatomy/studies?study=elbow-flexion');
  for (const term of ['팔꿈치','오른쪽 팔꿈치','팔꿈치 직접 움직이기']) {
    await search.fill(term);
    await expect(page.getByRole('button',{name:'팔꿈치 직접 움직이기'})).toBeVisible();
    await expect(page.getByRole('button',{name:'손목 직접 움직이기'})).toHaveCount(0);
  }
  await search.fill('왼쪽 팔꿈치 직접 움직이기');
  await expect(page.getByRole('button',{name:/직접 움직이기/})).toHaveCount(0);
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

test('첫 화면의 두 관절은 목록을 거치지 않고 열리고 닫으면 선택한 표지로 돌아온다', async ({page,isMobile})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST || !process.env.ANATOMY_INDEX_TEST,'두 관절 자료를 갖춘 목록');
  if (!isMobile) await page.setViewportSize({width:1280,height:720});
  await page.goto('/anatomy');
  const group=page.getByRole('region',{name:'관절 직접 움직이기'});
  await expect(group.getByRole('button')).toHaveCount(2);
  for (const joint of ['팔꿈치','손목']) {
    const name=joint+' 직접 움직이기';
    const open=group.getByRole('button',{name:'오른쪽 '+joint+' 움직이기'});
    await expect(open).toBeInViewport();
    await open.click();
    const dialog=page.getByRole('dialog',{name});
    const handle=dialog.getByRole('slider');
    await expect(handle).toBeVisible({timeout:20000});
    await expect(dialog.getByText(/고리를 끌어.*굽히고 펴 보세요/)).toBeInViewport();
    await expect(handle).toBeInViewport();
    await expect(dialog.getByRole('button',{name:'관절 확대'})).toBeInViewport({ratio:1});
    await expect(dialog.getByRole('button',{name:'부하 비교'})).toHaveAttribute('aria-pressed','false');
    await handle.press('Shift+ArrowUp');
    await expect(handle).toHaveAttribute('aria-valuenow','5');
    if (joint==='손목') await page.keyboard.press('Escape');
    else await dialog.getByRole('button',{name:'전신으로'}).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/anatomy$/);
    await expect(open).toBeFocused();
  }
});

test('부위별 탐색에서 상지의 지원 관절만 직접 조작하고 다른 부위는 운동 장면으로 구분한다', async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST || !process.env.ANATOMY_INDEX_TEST,'두 관절 자료를 갖춘 목록');
  await page.goto('/anatomy/studies');
  await page.getByRole('searchbox').fill('스쿼트');
  await page.getByRole('button',{name:'부위로 보기'}).click();
  await page.getByRole('button',{name:'상지',exact:true}).click();
  const upper=page.getByRole('region',{name:'상지'});
  await expect(upper.getByRole('button',{name:/직접 움직이기/})).toHaveCount(2);
  const wrist=upper.getByRole('button',{name:'손목 직접 움직이기'});
  await wrist.click();
  await expect(page.getByRole('dialog').getByRole('slider')).toBeVisible({timeout:20000});
  await page.keyboard.press('Escape');
  await expect(wrist).toBeFocused();
  await page.getByRole('button',{name:'골반·하지',exact:true}).click();
  await expect(page.getByRole('button',{name:/직접 움직이기/})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'스쿼트 운동 장면'}).first()).toBeVisible();
  await page.getByRole('button',{name:'운동으로 보기'}).click();
  await expect(page.getByRole('searchbox')).toHaveValue('스쿼트');
});

test('목록 오류 때는 직접 조작을 표시하지 않고 유효한 판본을 다시 읽으면 복구한다',async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'팔꿈치 자료가 연결된 목록');
  await page.route('**/catalog.json',route=>route.abort());
  await page.goto('/anatomy');
  const retry=page.getByRole('button',{name:'다시 시도'});
  await expect(retry).toBeVisible();
  await expect(page.getByRole('button',{name:/움직이기/})).toHaveCount(0);
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:20000});
  await page.unroute('**/catalog.json');
  await retry.click();
  await expect(page.getByRole('button',{name:'오른쪽 팔꿈치 움직이기'})).toBeVisible();
  await expect(retry).toHaveCount(0);
});
