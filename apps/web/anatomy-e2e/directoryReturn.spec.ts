import { expect, test } from '@playwright/test';

test.use({reducedMotion:'reduce'});
test('부위 탐색에서 지도와 전신 운동을 왕복해도 구조와 검색어가 유지된다',async ({page})=>{
  test.slow();
  const button = (name:string)=>page.getByRole('button',{name,exact:true});
  const squat = page.getByRole('link',{name:'전신 스쿼트',exact:true});
  const selection = page.getByRole('combobox',{name:'구조 선택'});
  await page.goto('/anatomy/studies/?view=area');
  await page.getByRole('searchbox').fill('무릎');
  await selection.selectOption('FJ3381');
  await page.getByRole('link',{name:'상세 지도',exact:true}).click();
  await expect(page.getByLabel('구조 찾기',{exact:true})).toHaveValue('FJ3381',{timeout:15000});
  await squat.click();
  await expect(page.locator('.fb-picked')).toContainText('오른쪽 무릎뼈',{timeout:15000});
  await button('상세 지도로 돌아가기').click();
  await expect(page.getByLabel('구조 찾기',{exact:true})).toHaveValue('FJ3381',{timeout:15000});
  await button('목록으로 돌아가기').click();
  await expect(selection).toHaveValue('FJ3381',{timeout:15000});
  await squat.click();
  await button('목록으로 돌아가기').click();
  await expect(page.getByRole('searchbox')).toHaveValue('무릎');
  await expect(selection).toHaveValue('FJ3381',{timeout:15000});
  await page.goto('/?motion=squat');
  await expect(page.getByRole('link',{name:'전신 탐색으로'})).toHaveAttribute('href','/');
});
