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

test('터치 화면에서 저장 안내가 조건을 가리지 않고 회전해도 조작 영역을 유지한다', async ({ page, isMobile }) => {
  test.skip(!isMobile || !process.env.ANATOMY_RECOVERY_TEST, '터치 환경과 손목 카탈로그가 필요합니다.');
  await page.goto('/anatomy/studies?study=wrist-motion');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await page.getByRole('button', { name: '두 조건 비교' }).tap();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2, { timeout: 15000 });
  const save = page.getByRole('button', { name: '장면 저장', exact: true });
  for (const [width, height, frame] of [[390,844,24], [844,390,48], [820,1100,65], [1100,820,92]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('slider', { name: '재생 위치' }).fill(String(frame));
    const left = await save.evaluate(el => el.getBoundingClientRect().left);
    await save.tap();
    expect.soft(await save.evaluate(el => el.getBoundingClientRect().left)).toBeCloseTo(left, 0);
    const notice = page.locator('.save-result');
    await expect(notice).toBeInViewport();
    const bottom = await notice.evaluate(el => el.getBoundingClientRect().bottom);
    for (const selector of ['[aria-label="운동 조건"]', '.motion-scrub input']) {
      const top = await page.locator('.room-stage ' + selector).evaluate(el => el.getBoundingClientRect().top);
      expect.soft(bottom, width + 'px ' + selector).toBeLessThanOrEqual(top);
    }
    const small = await page.locator('.room-actions > button, .favorites > button, .room-stage .motion-controls :is(button, select, input)').evaluateAll(controls =>
      controls.filter(el => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && (box.width < 44 || box.height < 44);
      }).map(el => el.getAttribute('aria-label') || el.textContent));
    expect.soft(small, width + 'px').toEqual([]);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

for (const [name, url, canvas] of [
  ['스쿼트', '/anatomy/studies?study=squat', '.motion-view .anatomy-canvas'],
  ['테니스엘보', '/anatomy/atlas?condition=tennis', '.guide-surface .atlas-canvas'],
]) {
  test(name + ' 가로 화면에서 모형을 보며 비교와 프레임 이동을 할 수 있다', async ({ page }) => {
    test.skip(name === '스쿼트' && !process.env.ANATOMY_GUIDES_TEST, '스쿼트 자료 필요');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(url);
    const button = (label: string) => page.getByRole('button', { name: label, exact: true });
    const slider = page.getByRole('slider', { name: '재생 위치' });
    const model = page.locator(canvas + '[data-ready=true]');
    await model.first().waitFor();
    for (const compare of [false, true]) {
      if (compare) {
        await button(name === '스쿼트' ? '두 조건 비교' : '정상과 비교').click();
        await expect(model).toHaveCount(name === '스쿼트' ? 2 : 1);
      }
      await model.first().evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await expect(model.last()).toBeInViewport({ ratio: 0.99 });
      await expect(slider).toBeInViewport({ ratio: 1 });
      const start = Number(await slider.inputValue());
      const direction = start === 0 ? 1 : -1;
      await button(direction === 1 ? '다음 프레임' : '이전 프레임').click();
      await expect(slider).toHaveValue(String(start + direction));
      await button(direction === 1 ? '이전 프레임' : '다음 프레임').click();
      await expect(slider).toHaveValue(String(start));
    }
  });
}

test('가로 전체화면에서 비교 질문으로 이동하면 모형과 재생 막대가 함께 보인다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트 자료 필요');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/anatomy/studies?study=squat');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  for (const name of ['전체화면', '골반 높이']) await page.getByRole('button', { name, exact: true }).click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
  await expect(page.locator('.motion-viewers')).toBeInViewport({ ratio: .99 });
  await expect(page.getByRole('slider', { name: '재생 위치' })).toBeInViewport({ ratio: 1 });
});
