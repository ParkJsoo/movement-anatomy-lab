import { expect, test, type Page } from '@playwright/test';

test.beforeEach(()=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'직접 조작 판본이 있는 카탈로그');
  test.setTimeout(90000);
});

function controls(page:Page) {
  const dialog=page.getByRole('dialog');
  const button=(name:string)=>dialog.getByRole('button',{name,exact:true});
  const choice=(name:string)=>dialog.getByRole('combobox',{name,exact:true});
  const role=(n:number)=>dialog.locator('.load-result').nth(n-1);
  const grip=dialog.locator('[data-wrist]');
  const values=async()=>Promise.all([1,2].flatMap(n=>['외부 부하','운동 상태'].map(k=>choice('조건 '+n+' '+k).inputValue())));
  return {dialog,button,choice,role,grip,values};
}

test('팔꿈치 같은 각도에서 운동과 부하 방향, 크기, 상쇄를 비교하고 직접 조작으로 돌아간다',async({page})=>{
  const {button,choice,role,grip,values,dialog}=controls(page);
  await page.goto('/anatomy/studies?joint=elbow');
  await grip.waitFor({timeout:20000});
  for (let i=0;i<6;i++) await grip.press('Shift+ArrowRight');
  await button('비스듬히').click();
  await button('부하 비교').click();
  await expect(grip).toHaveAttribute('aria-valuenow','30');
  const local=()=>grip.evaluate((el:HTMLElement)=>[el.offsetLeft,el.offsetTop]);
  const pos=await local();
  await expect(role(1)).toContainText('단축성');
  await expect(role(2)).toContainText('신장성');
  await button('부하 크기').click();
  expect(await values()).toEqual(['extend','hold','extendMore','hold']);
  await expect(dialog.locator('.load-difference')).toContainText('더 강한 부하');
  await button('부하 방향').click();
  await expect(role(1)).toContainText('굽힘근');
  await expect(role(2)).toContainText('폄근');
  await expect(role(2)).toContainText('반대쪽');
  await button('폄근 보기').click();
  await expect(choice('팔꿈치 구조 선택')).toHaveValue('FJ1477');
  await expect(role(2)).toContainText('도울 수');
  await button('운동 상태').click();
  expect(await values()).toEqual(['flex','extend','flex','flex']);
  await choice('조건 1 운동 상태').selectOption('hold');
  await expect(role(1)).toContainText('등척성');
  await choice('조건 2 외부 부하').selectOption('balanced');
  await expect(role(2)).toContainText('판단 보류');
  await choice('팔꿈치 구조 선택').selectOption('FJ3349');
  await expect(role(1)).not.toContainText('선택 근육');
  await expect(dialog.locator('.load-comparison')).toContainText('뼈를 선택');
  expect(await local()).toEqual(pos);
  await expect(grip).toHaveAttribute('aria-valuenow','30');
  const saved=await values();
  await button('엄지 위에 가까움').click();
  await expect(dialog.locator('canvas')).toHaveAccessibleName(/엄지/);
  expect(await values()).toEqual(saved);
  await button('아래팔 돌리기').click();
  await expect(button('부하 비교')).toHaveCount(0);
  await expect(role(1)).toHaveCount(0);
  await button('굽힘·폄').click();
  expect(await values()).toEqual(saved);
  await button('부하 비교').click();
  await grip.press('ArrowRight');
  await expect(grip).toHaveAttribute('aria-valuenow','31');
});

test('손목 폄 자세에서도 굽힘 상태를 가정할 수 있고 기울이기에는 노출하지 않는다',async({page})=>{
  const {button,choice,role,grip,dialog}=controls(page);
  await page.goto('/anatomy/studies?joint=wrist&load=compare');
  await grip.waitFor({timeout:20000});
  await grip.press('Shift+ArrowLeft');
  await expect(dialog.locator('.load-observed')).toContainText('손목 폄 5°');
  await expect(choice('조건 1 운동 상태')).toHaveValue('flex');
  await choice('손목 구조 선택').selectOption('FJ1489');
  await expect(role(1)).toContainText('반대쪽');
  await button('운동 상태').click();
  await expect(role(1)).toContainText('폄근');
  await expect(role(1)).toContainText('단축성');
  await dialog.getByText('가정과 근거 살펴보기').click();
  await expect(dialog.locator('.load-comparison details a')).toHaveCount(3);
  await button('좌우 기울이기').click();
  await expect(role(1)).toHaveCount(0);
  await button('굽힘·폄').click();
  await expect(grip).toHaveAttribute('aria-valuenow','-5');
  await button('원래 장면으로').click();
  await expect(page).toHaveURL(/studies$/);
});

test('손끝 목표 밖에서도 팔꿈치 비교가 목표와 실제 각도를 바꾸지 않는다',async({page,isMobile})=>{
  const {button,choice,grip,dialog}=controls(page);
  await page.goto('/anatomy/studies?joint=reach&load=compare');
  await grip.waitFor({timeout:20000});
  await button('범위 밖 예시').click();
  const reading=dialog.locator('.hand-reading');
  await expect(reading).toContainText('범위 밖');
  const before=await reading.textContent();
  if (isMobile) {
    await expect(button('두 조건 자세히 보기')).toHaveAccessibleDescription(/단축성.*신장성/);
    await button('두 조건 자세히 보기').tap();
  }
  await expect(dialog.locator('.load-comparison')).toContainText('손목 각도를 고정');
  await choice('조건 1 외부 부하').selectOption('flexMore');
  await choice('조건 2 운동 상태').selectOption('hold');
  expect(await reading.textContent()).toEqual(before);
  await expect(dialog.locator('.load-observed')).toContainText('손목 0°');
  await expect(dialog.locator('.load-observed')).toContainText('37.1°');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await button('중간').click();
  await expect(reading).toContainText('목표 도달');
  await expect(dialog.locator('.load-observed')).toContainText('손목 13°');
});
