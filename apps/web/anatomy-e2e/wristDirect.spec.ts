import { test, expect, type Page } from '@playwright/test';

function ui(page:Page) {
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const dialog=page.getByRole('dialog',{name:'손목 직접 움직이기'});
  const slider=dialog.getByRole('slider');
  const select=dialog.getByRole('combobox');
  const open=button('손목 직접 움직이기');
  const close=async()=>{
    await dialog.getByRole('button',{name:'원래 장면으로'}).click();
    await expect(dialog).toHaveCount(0);
  };
  return {button,dialog,slider,open,close,select};
}

test.beforeEach(()=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'오른쪽 손목 양쪽 자료가 있는 직접 조작 카탈로그');
  test.setTimeout(75000);
});

test('손 고리를 끌어 굽힘에서 폄까지 이동하고 같은 자세에서 근육과 손뼈를 바꾼다',async({page})=>{
  const {button,dialog,slider,open,close,select}=ui(page);
  const motions:string[]=[];
  page.on('request',r=>{if(r.url().endsWith('/motion.bin'))motions.push(r.url());});
  await page.goto('/anatomy/studies');
  const search=page.getByRole('searchbox');
  await search.fill('왼쪽 노쪽손목굽힘근');
  await expect(open).toHaveCount(0);
  await search.fill('노쪽손목굽힘근');
  await open.click();
  await expect(select).toHaveValue('FJ1496',{timeout:20000});
  await expect(select.locator('option')).toHaveCount(36);
  await expect(slider).toHaveAttribute('aria-valuenow','0');
  const box=(await slider.boundingBox())!;
  const x=box.x+box.width/2, y=box.y+box.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  for(const [delta,limit] of [[90,26],[-90,-26],[0,0],[90,26]]){
    await page.mouse.move(x+delta,y,{steps:7});
    await expect.poll(async()=>Math.abs(Number(await slider.getAttribute('aria-valuenow'))-limit)).toBeLessThan(1);
  }
  await page.mouse.up();
  await expect(dialog.locator('[data-direction=flex]')).toHaveCount(0);
  await slider.press('Home');
  await expect(dialog.locator('[data-direction=extend]')).toHaveCount(0);
  await slider.press('Shift+ArrowRight');
  await select.selectOption('FJ1489');
  await expect(dialog.getByText('펴기를 도와요')).toBeVisible();
  await expect(slider).toHaveAttribute('aria-valuetext','폄 21°');
  await select.selectOption('FJ3374');
  await expect(dialog.getByText('손뼈의 이동 경로')).toBeVisible();
  await button('관절 확대').click();
  await expect(slider).toBeInViewport();
  await button('뒤').click();
  await expect(dialog.locator('.elbow-hint')).toBeVisible();
  const stage=dialog.locator('.elbow-stage');
  const height=await stage.evaluate(el=>el.clientHeight);
  for(let i=0;i<7;i++) await button('모형 확대').click();
  await expect(button('고리 다시 보기')).toBeVisible();
  expect(await stage.evaluate(el=>el.clientHeight)).toBe(height);
  await button('고리 다시 보기').click();
  await expect(slider).toHaveAttribute('aria-valuenow','-21');
  await button('중립 0°').click();
  await expect(slider).toHaveAttribute('aria-valuenow','0');
  await close();
  await expect(search).toHaveValue('노쪽손목굽힘근');
  await open.click();
  await expect(slider).toBeVisible();
  expect(new Set(motions).size).toBe(2);
  expect(motions).toHaveLength(2);
});

test('손목 폄 재생 위치와 기존 비교 저장본은 직접 조작 후에도 그대로 남는다',async({page})=>{
  const {button,slider,open,close,select}=ui(page);
  await page.goto('/anatomy/studies?study=wrist-motion');
  const pick=page.getByLabel('구조 찾기',{exact:true}),playback=page.getByLabel('재생 위치',{exact:true});
  await button('손목 폄').click();
  await button('두 조건 비교').click();
  await pick.selectOption('FJ1489');
  await playback.fill('48');
  await button('반투명').click();
  await button('장면 저장').click();
  const saved=await page.evaluate(()=>JSON.stringify(localStorage));
  await open.click();
  await expect(select).toHaveValue('FJ1489');
  await expect(slider).toHaveAttribute('aria-valuenow','-26');
  await slider.press('End');
  await select.selectOption('FJ3354');
  await close();
  await expect(playback).toBeInViewport();
  await expect(playback).toHaveValue('48');
  await expect(pick).toHaveValue('FJ1489');
  await expect(button('반투명')).toHaveAttribute('aria-pressed','true');
  await expect(button('두 조건 비교')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(saved);
});

test('전신에서 오른쪽 손목 구조로 진입하고 왼쪽 선택과 구분한다',async({page})=>{
  const {open,close,select}=ui(page);
  await page.goto('/anatomy/atlas?structure=FJ1496M');
  const pick=page.getByLabel('구조 찾기',{exact:true});
  await expect(pick).toHaveValue('FJ1496M',{timeout:20000});
  await expect(open).toHaveCount(0);
  await page.getByLabel('부위',{exact:true}).selectOption('all');
  await pick.selectOption('FJ1518');
  await open.click();
  await expect(select).toHaveValue('FJ1518',{timeout:20000});
  await select.selectOption('FJ3374');
  await close();
  await expect(pick).toHaveValue('FJ1518');
  await expect(page.locator('.atlas-canvas')).toBeInViewport();
});

test('한쪽 손목 파일이 손상되면 양방향 입력을 막고 두 파일을 다시 확인한다',async({page})=>{
  const {dialog,slider,close}=ui(page);
  await page.route('**/motion.bin',r=>r.fulfill({body:'broken',headers:{'Access-Control-Allow-Origin':'*'}}),{times:1});
  await page.goto('/anatomy/studies?joint=wrist');
  await expect(dialog.getByRole('alert')).toContainText('버전',{timeout:15000});
  await expect(slider).toHaveCount(0);
  await dialog.getByRole('button',{name:'자료 다시 불러오기'}).click();
  await expect(slider).toBeVisible({timeout:20000});
  await close();
  expect(new URL(page.url()).searchParams.has('joint')).toBe(false);
});

test('확대해서 손 고리가 사라지면 같은 각도와 구조로 다시 잡는다',async({page})=>{
  const {button,dialog,slider,select}=ui(page);
  await page.goto('/anatomy/studies?joint=wrist');
  await expect(slider).toBeVisible({timeout:20000});
  await select.selectOption('FJ1490');
  for (const mode of ['굽힘·폄','좌우 기울이기']) {
    await button(mode).click();
    await slider.press('Shift+ArrowRight');
    const height=()=>dialog.locator('.elbow-stage').evaluate(el=>el.clientHeight);
    const before=await height();
    for(let i=0;i<7;i++) await button('모형 확대').click();
    const recover=dialog.getByRole('button',{name:'고리 다시 보기',exact:true});
    await expect(recover).toBeInViewport();
    expect(await height()).toBe(before);
    await recover.click();
    await expect(slider).toBeInViewport({ratio:1});
    await expect(slider).toHaveAttribute('aria-valuenow','5');
    await expect(select).toHaveValue('FJ1490');
  }
});

test('3D가 끊겨도 손목 부착부 확대와 기울기를 복구하고 다른 구조에는 확대를 옮기지 않는다',async({page})=>{
  const {button,dialog,slider,select}=ui(page);
  await page.goto('/anatomy/studies?joint=wrist');
  await expect(slider).toBeVisible({timeout:20000});
  await button('좌우 기울이기').click();
  await select.selectOption('FJ1490');
  await button('부착과 경로 보기').click();
  await dialog.locator('.attachment-point').last().click();
  const angle=dialog.getByRole('slider',{name:'부착부 확대 각도 조절'});
  await angle.fill('-9');
  await dialog.locator('canvas').evaluate((c:HTMLCanvasElement)=>
    c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await button('3D 다시 시도').click();
  await expect(angle).toHaveValue('-9');
  await expect(dialog.getByText(/2번 표지를 따라가요/)).toBeVisible();
  await expect(select).toHaveValue('FJ1490');
  await button('굽힘·폄').click();
  await select.selectOption('FJ1496');
  await button('좌우 기울이기').click();
  await expect(angle).toHaveCount(0);
  await expect(slider).toHaveAttribute('aria-valuenow','-9');
});

test('손목 재생에서 선택한 고정뼈를 기울이기까지 유지하고 원래 자세로 돌아온다',async({page})=>{
  const {button,dialog,slider,open,select}=ui(page);
  await page.goto('/anatomy/studies?study=wrist-motion');
  const pick=page.getByLabel('구조 찾기',{exact:true});
  const playback=page.getByLabel('재생 위치',{exact:true});
  await playback.fill('92');
  for(const [id,name] of [['FJ3349','노뼈'],['FJ3391','자뼈'],['FJ3368','위팔뼈']]){
    await pick.selectOption(id);
    await open.click();
    await expect(select).toHaveValue(id);
    await expect(slider).toHaveAttribute('aria-valuenow','13');
    await button('좌우 기울이기').click();
    await slider.press('Home');
    await expect(dialog.locator('.elbow-role')).toHaveText(name+' 고정');
    await expect(select).toHaveValue(id);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(pick).toHaveValue(id);
    await expect(playback).toHaveValue('92');
  }
});

test('기울이기 재생에서 별도 모형으로 각도와 구조만 넘기고 실패·재시도 후에도 비교 장면을 보존한다',async({page})=>{
  test.skip(!process.env.ANATOMY_RIGID_TEST,'기울이기와 굽힘·폄의 검수된 두 쌍 필요');
  const {button,dialog,slider,select,close}=ui(page);
  const entry=button('별도 모형에서 조작 · 엄지 쪽');
  const playback=page.getByLabel('재생 위치',{exact:true});
  const pick=page.getByLabel('구조 찾기',{exact:true});
  await page.goto('/anatomy/studies?study=wrist-deviation');
  await playback.fill('24');
  await pick.selectOption('FJ1472');
  await page.route('**/motion.bin',r=>r.abort(),{times:1});
  await entry.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await close();
  await expect(playback).toHaveValue('24');
  await expect(pick).toHaveValue('FJ1472');
  await entry.click();
  await expect(slider).toHaveAttribute('aria-valuenow','6',{timeout:20000});
  await expect(select).toHaveValue('FJ1472');
  await expect(dialog.getByText(/손목뼈 배열과 힘줄 경로/)).toBeVisible();
  await close();
  await button('새끼손가락 쪽 기울이기').click();
  await expect(button('새끼손가락 쪽 기울이기')).toHaveAttribute('aria-pressed','true');
  await button('두 조건 비교').click();
  await playback.fill('92');
  await button('장면 저장').click();
  const saved=await page.evaluate(()=>JSON.stringify(localStorage));
  await button('별도 모형에서 조작 · 새끼 쪽').click();
  await expect(slider).toHaveAttribute('aria-valuenow','-9');
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuenow','-18');
  await button('굽힘·폄').click();
  await expect(slider).toHaveAttribute('aria-valuenow','0');
  await select.selectOption('FJ3349');
  await page.keyboard.press('Escape');
  await expect(playback).toHaveValue('92');
  await expect(pick).toHaveValue('FJ1472');
  await expect(button('두 조건 비교')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(saved);
  await playback.fill('0');
  await button('별도 모형에서 조작 · 새끼 쪽').click();
  await expect(button('좌우 기울이기')).toHaveAttribute('aria-pressed','true');
  await expect(slider).toHaveAttribute('aria-valuenow','0');
});
