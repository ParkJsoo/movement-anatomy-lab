import { selectHomeJoint } from './selectHomeJoint';
import { expect, test } from '@playwright/test';

test('첫 화면에서 운동이나 근육을 검색하고 연결된 장면과 부하 비교를 찾는다',async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'오른쪽 팔꿈치 자료가 연결된 목록');
  const files:string[]=[];
  page.on('request',request=>{if (request.url().endsWith('/motion.bin')) files.push(request.url());});
  await page.goto('/anatomy');
  const cover=page.getByRole('button',{name:'오른쪽 팔꿈치 움직이기'});
  await expect(cover).toHaveCount(0);
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:20000});
  await page.getByRole('button',{name:'더 보기'}).click();
  await expect(page.getByRole('link',{name:'상세 지도 열기'})).toHaveAttribute('href','/anatomy/atlas');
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
    await expect(search).toBeVisible();
  }
});

test('관련 구조에서 두 관절을 열고 닫으면 선택한 구조로 돌아온다', async ({page,isMobile})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST || !process.env.ANATOMY_INDEX_TEST,'두 관절 자료를 갖춘 목록');
  if (!isMobile) await page.setViewportSize({width:1280,height:720});
  await page.goto('/anatomy');
  await expect(page.getByRole('button',{name:/오른쪽 .* 움직이기/})).toHaveCount(0);
  for (const joint of ['팔꿈치','손목'] as const) {
    const name=joint+' 직접 움직이기';
    const open=await selectHomeJoint(page,joint);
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
    else await dialog.getByRole('button',{name:'선택 부위로'}).click();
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
  const choose=async (id:string,label:string)=>{
    const select=page.getByRole('combobox',{name:'부위 선택'});
    if (await select.isVisible()) await select.selectOption(id);
    else await page.getByRole('button',{name:label,exact:true}).click();
  };
  await expect(page.getByRole('searchbox')).toHaveValue('스쿼트');
  await page.getByRole('button',{name:'검색 지우기'}).click();
  await choose('wrist-hand','손목·손');
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:20000});
  await expect(page.getByRole('button',{name:/직접 움직이기/})).toHaveCount(1);
  const wrist=page.getByRole('button',{name:'손목 직접 움직이기'});
  await wrist.click();
  await expect(page.getByRole('dialog').getByRole('slider')).toBeVisible({timeout:20000});
  await page.keyboard.press('Escape');
  await expect(wrist).toBeFocused();
  await choose('knee','무릎');
  await expect(page.getByRole('button',{name:/직접 움직이기/})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'전신 스쿼트'}).first()).toBeVisible();
  await expect(page.getByRole('link',{name:'전신 데드리프트'})).toHaveAttribute('href','/?motion=deadlift');
  await page.getByRole('button',{name:'운동으로 보기'}).click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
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
  await expect(await selectHomeJoint(page,'팔꿈치')).toBeVisible();
  await expect(retry).toHaveCount(0);
});

test('분류와 부위에서 전체 운동과 전신 구조를 탐색한다', async ({page},info)=>{
  test.skip(!process.env.ANATOMY_DIRECTORY_TEST,'전체 14개 운동 카탈로그');
  test.setTimeout(90000);
  for (const width of (info.project.name==='anatomy-mobile' ? [390] : [1280,820])) {
    await page.setViewportSize({width,height:width===820?1080:844});
    const capture=async(name:string)=>{
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await page.screenshot({path:info.outputPath(name+width+'.jpg'),quality:92,scale:'css'});
    };
    await page.goto('/');
    await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:20000});
    await capture('home');
    await page.getByRole('link',{name:'운동 찾기'}).click();
    const entries=page.locator('.motion-directory li');
    const groups = [['골반·다리',8],['어깨·팔',6],['몸통',2],['손목·손',2],['발목·발',2]] as const;
    const total = groups.reduce((sum,[,count])=>sum+count,0);
    await expect(entries).toHaveCount(total);
    await expect(entries.getByRole('link',{name:'전신 데드리프트'})).toHaveCount(1);
    await expect(entries.getByRole('link',{name:'전신 벤치프레스'})).toHaveCount(1);
    await expect(entries.getByRole('link',{name:'전신 풀업',exact:true})).toHaveCount(1);
    await page.locator('.exercise-preview img').first().waitFor();
    await capture('exercises');
    const categories=page.getByRole('navigation',{name:'운동 분류'});
    for(const [name,count] of [...groups,['전체',total]] as const){
      if (width<=600) await categories.getByRole('combobox').selectOption(name==='전체'?'':name);
      else await categories.getByRole('button',{name:new RegExp(name)}).click();
      await expect(entries).toHaveCount(count);
      if (name==='골반·다리') {
        for (const label of ['행잉 니 레이즈','행잉 레그 레이즈']) await expect(entries.getByRole('link',{name:'전신 '+label,exact:true})).toBeVisible();
      }
      if (name==='어깨·팔') {
        for (const label of ['벤치프레스','풀업','견갑 풀업']) await expect(entries.getByRole('link',{name:'전신 '+label,exact:true})).toBeVisible();
      }
    }
    await page.getByRole('button',{name:'부위로 보기'}).click();
    const canvas=page.locator('.atlas-canvas');
    await expect(canvas).toHaveAttribute('data-ready','true',{timeout:20000});
    await page.getByRole('button',{name:'뼈만'}).click();
    await expect(page.getByRole('button',{name:'뼈만'})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'뼈만'}).click();
    await capture('knee');
    const search=page.getByRole('searchbox');
    await search.fill('오른쪽 큰가슴근 빗장부분');
    await expect(page.getByRole('link',{name:'전신 벤치프레스'})).toHaveAttribute('href','/?motion=bench-press&structure=FJ1447');
    await capture('chest');
    await search.fill('오른쪽 큰마름근');
    await expect(page.getByRole('link',{name:'전신 풀업',exact:true})).toHaveAttribute('href','/?motion=pull-up&structure=FJ1536');
    await expect(page.getByRole('link',{name:'전신 견갑 풀업',exact:true})).toHaveAttribute('href','/?motion=scapular-pull-up&structure=FJ1536');
    await search.fill('오른쪽 배바깥빗근');
    await expect(page.getByRole('link',{name:'전신 행잉 니 레이즈'})).toHaveAttribute('href','/?motion=hanging-knee-raise&structure=FJ1452');
    await expect(page.getByRole('link',{name:'전신 행잉 레그 레이즈'})).toHaveAttribute('href','/?motion=hanging-leg-raise&structure=FJ1452');
    await search.fill('손목');
    await expect(page.getByRole('region',{name:'손목·손 3D'})).toBeVisible();
    await expect(entries).toHaveCount(2);
    await capture('wrist');
    await search.fill('머리');
    await expect(page.getByRole('link',{name:'상세 지도'})).toHaveAttribute('href','/anatomy/atlas?area=head');
    await page.getByRole('combobox',{name:'구조 선택'}).selectOption({index:1});
    await expect(page.getByRole('link',{name:'상세 지도'})).toHaveAttribute('href',/structure=FJ/);
    await capture('head');
    await search.fill('왼쪽 손배뼈');
    await expect(page.getByRole('button',{name:/직접 움직이기/})).toHaveCount(0);
    await expect(page.getByRole('combobox',{name:'구조 선택'}).locator('option:checked')).toHaveText('왼쪽 손배뼈');
    await page.getByRole('combobox',{name:'구조 선택'}).selectOption({label:'오른쪽 손배뼈'});
    await expect(page.getByRole('combobox',{name:'구조 선택'}).locator('option:checked')).toHaveText('오른쪽 손배뼈');
    await expect(page.getByRole('button',{name:'손목 직접 움직이기'})).toHaveCount(1);
  }
});

test('부위에서 고른 무릎뼈를 스쿼트에서 따라가고 이전 부위로 돌아온다',async ({page})=>{
  test.setTimeout(50000);
  await page.goto('/anatomy/studies?view=area&region=elbow');
  const search=page.getByRole('searchbox');
  await search.fill('허벅지');
  await page.getByRole('button',{name:'검색 지우기'}).click();
  const structure=page.getByRole('combobox',{name:'구조 선택'});
  await structure.selectOption({label:'오른쪽 무릎뼈'},{timeout:15000});
  await page.getByRole('link',{name:'전신 스쿼트'}).click();
  await expect(page.locator('.fb-picked strong')).toHaveText('오른쪽 무릎뼈',{timeout:15000});
  await expect(page.getByRole('button',{name:'전신',exact:true})).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('region',{name:'무릎 3D'})).toBeVisible();
  await expect(structure.locator('option:checked')).toHaveText('오른쪽 무릎뼈',{timeout:15000});
});
