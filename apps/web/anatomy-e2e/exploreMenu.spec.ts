import { expect, test } from '@playwright/test';

test('홈과 전신 운동에서 구조 검색에 바로 입력하고 닫으면 초점이 돌아온다',async ({page})=>{
  test.slow();
  for (const [path,label] of [['/','구조 목록'],['/?motion=squat','구조 찾기']]) {
    await page.goto(path);
    const opener = page.getByRole('button',{name:label});
    await page.locator('.atlas-canvas[data-ready=true]').waitFor();
    await opener.click();
    const dialog = page.getByRole('dialog',{name:label});
    await expect(dialog.getByRole('searchbox')).toBeFocused();
    await page.keyboard.insertText('무릎뼈');
    await expect(dialog.getByRole('button',{name:/오른쪽 무릎뼈/})).toBeVisible();
    await dialog.getByRole('button',{name:'닫기'}).click();
    await expect(opener).toBeFocused();
  }
});

test('가로 화면에서 부위 선택과 확대, 구조 선택, 시점 복원을 한 화면에서 쓴다',async ({page})=>{
  await page.setViewportSize({width:844,height:390});
  await page.goto('/anatomy/studies?view=area&region=knee');
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  const select = page.getByRole('combobox',{name:'구조 선택'});
  await expect(button('확대')).toBeInViewport({ratio:1,timeout:15000});
  await expect(select).toBeInViewport({ratio:1});
  await button('확대').click();
  await select.selectOption('FJ3381');
  await button('축소').click();
  await button('시점 복원').click();
  await expect(select).toHaveValue('FJ3381');
});
