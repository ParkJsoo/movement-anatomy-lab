import { expect, test } from '@playwright/test';

test('재생 막대 옆 단계 이동과 뼈만 보기는 현재 운동 조건과 뼈 선택을 유지한다',async({page,isMobile})=>{
  test.skip(!process.env.ANATOMY_GUIDES_TEST,'스쿼트 자료 필요');
  if (!isMobile) await page.setViewportSize({width:1280,height:720});
  await page.goto('/anatomy/studies?study=squat');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const phase=page.getByRole('combobox',{name:'단계 이동'});
  const zoom=button('관절 확대');
  const picker=page.getByLabel('구조 찾기');
  const position=page.getByRole('slider',{name:'재생 위치'});
  await expect(phase).toBeInViewport({ratio:1});
  await expect(zoom).toBeInViewport({ratio:1});
  if (!isMobile) {
    await phase.press('ArrowDown');
    await phase.press('ArrowDown');
    await expect(phase).toHaveValue('48');
    await phase.press('ArrowDown');
    await expect(phase).toHaveValue('65');
    await phase.press('ArrowUp');
    await expect(position).toHaveValue('48');
    await phase.selectOption({label:'시작'});
  }
  if (!isMobile) {
    await button('두 조건 비교').click();
    await expect(zoom).toBeInViewport({ratio:1});
    await button('두 조건 비교').click();
  }
  await button('재생').click();
  await phase.selectOption({label:'최저점'});
  await expect(position).toHaveValue('48');
  await expect(button('재생')).toBeVisible();
  await picker.selectOption('FJ3381');
  await button('선택만 보기').click();
  await button('뼈만 보기').click();
  await expect(picker).toHaveValue('FJ3381');
  await expect(button('선택만 보기')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('.motion-structures fieldset input:checked')).toHaveCount(1);
  await expect(page.getByRole('checkbox',{name:'뼈',exact:true})).toBeChecked();
  await button('전체 구조 보기').click();
  await expect(page.locator('.motion-structures fieldset input:not(:checked)')).toHaveCount(0);
  await button('깊은 스쿼트').click();
  await expect(button('깊은 스쿼트')).toHaveAttribute('aria-pressed','true');
  await phase.selectOption({label:'상승'});
  await expect(position).toHaveValue('65');
  await phase.selectOption({label:'최저점'});
  await expect(position).toHaveValue('48');
});

test('모형 상단만 가려졌을 때 단계 선택으로 확대 버튼이 밀리지 않는다',async({page,isMobile})=>{
  test.skip(isMobile || !process.env.ANATOMY_GUIDES_TEST,'PC 스쿼트 자료 필요');
  await page.setViewportSize({width:1280,height:720});
  await page.goto('/anatomy/studies?study=squat');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await page.locator('.motion-viewers').evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top+42));
  const zoom=page.getByRole('button',{name:'관절 확대',exact:true});
  const before=await zoom.boundingBox();
  await page.getByRole('button',{name:'최저점',exact:true}).click();
  await expect(page.getByLabel('재생 위치')).toHaveValue('48');
  expect((await zoom.boundingBox())?.y).toBe(before?.y);
});

test('전체화면에서 단계 설명으로 이동한 뒤 최저점이 머리글에 가리지 않는다',async({page})=>{
  test.skip(!process.env.ANATOMY_GUIDES_TEST,'스쿼트 자료 필요');
  await page.setViewportSize({width:390,height:844});
  await page.goto('/anatomy/studies?study=squat');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  for (const name of ['전체화면','운동 단계','최저점']) await page.getByRole('button',{name,exact:true}).click();
  const top=await page.locator('.room-heading').boundingBox();
  const stage=await page.locator('.motion-viewers').boundingBox();
  if (!top || !stage) throw Error('전체화면 머리글과 모형이 보이지 않습니다.');
  expect(stage.y).toBeGreaterThanOrEqual(top.y+top.height-1);
  await expect(page.locator('.motion-viewers')).toBeInViewport({ratio:.99});
});
