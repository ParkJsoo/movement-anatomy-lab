import { expect, test, type Page } from '@playwright/test';

function controls(page:Page) {
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const open = button('팔꿈치 직접 움직이기');
  const dialog = page.getByRole('dialog',{name:'팔꿈치 직접 움직이기'});
  const handle = dialog.getByRole('slider');
  const select = dialog.getByRole('combobox');
  const close = async () => {
    await button('원래 장면으로').click();
    await expect(dialog).toHaveCount(0);
  };
  return { open, dialog, handle, select, close, button };
}

test.beforeEach(() => {
  test.skip(!process.env.ANATOMY_ELBOW_TEST, '손바닥 위 직접 조작 판본이 있는 목록');
  test.setTimeout(90_000);
});

test('구용어 검색에서 바로 들어가 손목을 끈 뒤 같은 자세에서 작용 방향을 비교한다', async ({page}) => {
  const {open,dialog,handle,select,button,close} = controls(page);
  const files:string[] = [];
  page.on('request', r=>{ if (r.url().endsWith('/motion.bin')) files.push(r.url()); });
  await page.goto('/anatomy/studies');
  const search = page.getByRole('searchbox');
  await search.fill('왼쪽 상완이두근');
  await expect(open).toHaveCount(0);
  await search.fill('상완이두근');
  await open.click();
  await expect(handle).toBeVisible({timeout:20000});
  expect(files).toHaveLength(1);
  await expect(select).toHaveValue('FJ1478');
  await expect(dialog.locator('[data-direction=extend]')).toHaveCount(0);
  const box = (await handle.boundingBox())!;
  const pivot = (await dialog.locator('.elbow-arcs > circle').boundingBox())!;
  const x = box.x+box.width/2, y = box.y+box.height/2;
  const cx = pivot.x+pivot.width/2, cy = pivot.y+pivot.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  for (const target of [17,32,58,32]) {
    const t=target*Math.PI/180;
    await page.mouse.move(cx+(x-cx)*Math.cos(t)+(y-cy)*Math.sin(t),cy+(y-cy)*Math.cos(t)-(x-cx)*Math.sin(t),{steps:5});
    await expect.poll(async()=>Math.abs(Number(await handle.getAttribute('aria-valuenow'))-target)).toBeLessThan(1);
  }
  await page.mouse.up();
  const angle = await handle.getAttribute('aria-valuenow');
  const pos = await handle.boundingBox();
  await select.selectOption('FJ1477');
  await expect(dialog.getByText('펴기를 도와요')).toBeVisible();
  expect(await handle.getAttribute('aria-valuenow')).toBe(angle);
  expect(await handle.boundingBox()).toEqual(pos);
  await handle.press('End');
  await expect(dialog.locator('[data-direction=flex]')).toHaveCount(0);
  await handle.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow','74');
  await button('뒤').click();
  await expect(dialog.locator('.elbow-hint')).toBeVisible();
  await button('옆에서 조작').click();
  await expect(dialog.locator('.elbow-hint')).toHaveCount(0);
  await close();
  await expect(search).toHaveValue('상완이두근');
  await open.click();
  await expect(handle).toHaveAttribute('aria-valuenow','0');
  expect(files).toHaveLength(1);
});

test('전신에서 선택한 오른쪽 구조를 이어받고 원래 표시 상태로 돌아간다', async ({page})=>{
  const {open,select,close,button}=controls(page);
  await page.goto('/anatomy/atlas?structure=FJ1478M');
  const pick=page.getByLabel('구조 찾기',{exact:true});
  await expect(pick).toHaveValue('FJ1478M',{timeout:20000});
  await expect(open).toHaveCount(0);
  await pick.selectOption('FJ1512');
  await button('반투명').click();
  await open.click();
  await expect(select).toHaveValue('FJ1512',{timeout:20000});
  await select.selectOption('FJ1477');
  await close();
  await expect(pick).toHaveValue('FJ1512');
  await expect(button('반투명')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.atlas-canvas')).toBeInViewport();
});

test('두 조건 비교·원래 구조·재생 위치와 저장본을 보존한다', async ({page})=>{
  const {open,select,handle,button,dialog,close}=controls(page);
  await page.goto('/anatomy/studies?study=elbow-flexion');
  const picker=page.getByLabel('구조 찾기',{exact:true});
  const playback=page.getByLabel('재생 위치',{exact:true});
  await picker.selectOption('FJ1487');
  await button('중립에 가까운 자세 · 엄지 위').click();
  await expect(button('중립에 가까운 자세 · 엄지 위')).toHaveAttribute('aria-pressed','true',{timeout:20000});
  await button('두 조건 비교').click();
  await playback.fill('92');
  await button('반투명').click();
  await button('장면 저장').click();
  const saved=await page.evaluate(()=>JSON.stringify(localStorage));
  await open.click();
  await expect(button('엄지 위에 가까움')).toHaveAttribute('aria-pressed','true');
  await expect(select).toHaveValue('FJ1487');
  await button('아래팔 돌리기').click();
  await expect(handle).toHaveAttribute('aria-valuenow','0');
  await button('굽힘·폄').click();
  await expect(button('엄지 위에 가까움')).toHaveAttribute('aria-pressed','true');
  await expect(handle).toHaveAttribute('aria-valuenow','37.5');
  await handle.press('Home');
  await select.selectOption('FJ3391');
  await close();
  await expect(button('두 조건 비교')).toHaveAttribute('aria-pressed','true');
  await expect(button('반투명')).toHaveAttribute('aria-pressed','true');
  await expect(picker).toHaveValue('FJ1487');
  await expect(playback).toHaveValue('92');
  await expect(playback).toBeInViewport();
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).toBe(saved);
  await button('전체화면').click();
  await open.click();
  await expect(handle).toHaveAttribute('aria-valuenow','37.5');
  await close();
  const header=(await page.locator('.room-heading').boundingBox())!;
  const title=(await page.locator('.motion-view h2').first().boundingBox())!;
  expect(title.y).toBeGreaterThanOrEqual(header.y+header.height-1);
  await open.click();
  await handle.press('Home');
  await select.selectOption('FJ3391');
  if (await page.evaluate(()=>!!document.fullscreenElement)) {
    await page.evaluate(()=>document.exitFullscreen());
    await expect(page.locator('.study-room.expanded')).toHaveCount(0);
    await expect(handle).toHaveAttribute('aria-valuenow','0');
    await expect(select).toHaveValue('FJ3391');
  }
  await close();
  if (await button('전체화면 닫기').count()) await button('전체화면 닫기').click();
  await button('재생').click();
  await expect(playback).not.toHaveValue('92');
  await open.click();
  await close();
  await expect(button('재생')).toBeVisible();
});

test('손상된 파일은 그리지 않고 다시 확인한 자료로만 연다',async ({page})=>{
  const {dialog,button,handle,close}=controls(page);
  await page.route('**/motion.bin',route=>route.fulfill({body:'corrupt',headers:{'Access-Control-Allow-Origin':'*'}}),{times:1});
  await page.goto('/anatomy/studies?joint=elbow');
  await expect(dialog.getByRole('alert')).toContainText('버전');
  await expect(handle).toHaveCount(0);
  await button('자료 다시 불러오기').click();
  await expect(handle).toHaveAttribute('aria-valuenow','0',{timeout:20000});
  await close();
  await page.getByRole('searchbox').fill('대둔근');
  await page.getByRole('searchbox').clear();
  await expect(dialog).toHaveCount(0);
});

test('두 손 방향 전환은 각도와 시점을 유지하고 실패·취소 시 이전 모형을 그대로 쓴다',async({page})=>{
  const {button,dialog,handle,select,close}=controls(page);
  const thumb=button('엄지 위에 가까움'),palm=button('손바닥 위');
  await page.goto('/anatomy/studies?joint=elbow');
  await expect(handle).toBeVisible({timeout:20000});
  await button('비스듬히').click();
  await handle.press('End');
  await handle.press('Shift+ArrowLeft');
  await select.selectOption('FJ1477');
  await button('주변 구조 흐리기').click();
  await expect(handle).toHaveAttribute('aria-valuenow','70');
  await expect(handle).toBeInViewport();
  const before=await handle.boundingBox();
  await page.route('**/motion.bin',r=>r.fulfill({body:'corrupt',headers:{'Access-Control-Allow-Origin':'*'}}),{times:1});
  await thumb.click();
  await expect(dialog.getByRole('alert')).toContainText('버전');
  await expect(palm).toHaveAttribute('aria-pressed','true');
  await button('아래팔 돌리기').click();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await button('굽힘·폄').click();
  await expect(palm).toHaveAttribute('aria-pressed','true');
  await expect(handle).toHaveAttribute('aria-valuenow','70');
  let finish!:()=>void;
  const wait=new Promise<void>(r=>{finish=r;});
  await page.route('**/motion.bin',async r=>{await wait;await r.abort();},{times:1});
  const seen=page.waitForRequest('**/motion.bin');
  await thumb.click();await seen;
  await button('전환 취소').click();
  finish();
  await thumb.click();
  await expect(thumb).toHaveAttribute('aria-pressed','true',{timeout:20000});
  await expect(dialog.locator('canvas')).toHaveAccessibleName(/엄지/);
  await expect(handle).toHaveAttribute('aria-valuenow','70');
  await expect(select).toHaveValue('FJ1477');
  await expect(button('주변 구조 원래대로')).toHaveAttribute('aria-pressed','true');
  await palm.click();
  await expect(palm).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>handle.boundingBox()).toEqual(before);
  await expect(dialog.locator('canvas')).toHaveCount(1);
  await close();
});
