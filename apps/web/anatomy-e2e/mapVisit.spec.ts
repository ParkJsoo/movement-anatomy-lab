import { expect, test } from '@playwright/test';
import { selectHomeJoint } from './selectHomeJoint';

test('지도에서 부상 주제를 바꿔도 선택과 표시, 좌우와 검색어를 복원한다', async ({page}) => {
  test.setTimeout(60_000);
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const select = page.getByLabel('구조 찾기',{exact:true});
  const search = page.getByRole('combobox',{name:'전신 구조 검색'});
  await page.goto('/anatomy/atlas?structure=FJ1489');
  await expect(select).toHaveValue('FJ1489',{timeout:15_000});
  await search.fill('왼쪽 단요측수근신근');
  await search.press('Enter');
  await expect(select).toHaveValue('FJ1489M');
  await button('반투명').click();
  await button('선택 구조 확대').click();
  await page.getByRole('link',{name:/테니스엘보/}).click();
  await page.getByLabel('부상과 증상 주제').selectOption('golf');
  await expect(page.getByRole('heading',{name:'골프엘보'})).toBeVisible();
  await button('상세 지도로 돌아가기').click();
  await expect(select).toHaveValue('FJ1489M',{timeout:15_000});
  await expect(search).toHaveValue('왼쪽 단요측수근신근');
  for (const name of ['왼쪽','선택 구조 확대','반투명'])
    await expect(button(name)).toHaveAttribute('aria-pressed','true');
});

test('부위에서 연 운동과 상단 지도를 오갈 때 해제된 선택과 재생 위치를 유지한다', async ({page}) => {
  test.skip(!process.env.ANATOMY_INDEX_TEST, '팔꿈치 굽힘이 있는 목록');
  test.setTimeout(90_000);
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  const select = page.getByLabel('구조 찾기',{exact:true});
  await page.goto('/anatomy/atlas?structure=FJ1489');
  await expect(select).toHaveValue('FJ1489',{timeout:15_000});
  await button('왼쪽').click();
  await page.getByLabel('뼈',{exact:true}).uncheck();
  await page.getByRole('link',{name:/팔꿈치 굽힘 비교/}).click();
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await button('상세 지도로 돌아가기').click();
  await expect(page.locator('.atlas-canvas[data-ready=true]')).toBeVisible({timeout:15_000});
  await expect(select).toHaveValue('');
  await expect(page.getByLabel('부위',{exact:true})).toHaveValue('elbow');
  await expect(button('왼쪽')).toHaveAttribute('aria-pressed','true');
  await expect(page.getByLabel('뼈',{exact:true})).not.toBeChecked();

  await page.goto('/anatomy/studies?study=elbow-flexion');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await page.getByText('운동 단계 링크',{exact:true}).click();
  const address = await page.getByLabel('운동 단계 주소').inputValue();
  expect(address).toContain('#exercise=elbow-flexion');
  await page.goto(address);
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await button('두 조건 비교').click();
  await select.selectOption('');
  await page.getByRole('slider').fill('39');
  await page.getByRole('link',{name:'전신으로',exact:true}).click();
  await button('운동으로 돌아가기').click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2,{timeout:20_000});
  await expect(select).toHaveValue('');
  await expect(page.getByRole('slider')).toHaveValue('39');
  await expect(page.locator('.motion-view canvas').first()).toBeInViewport({ratio:0.9});
  await expect(page.getByRole('slider')).toBeInViewport();
});

test('관절 화면을 새로고침해도 원래 운동으로 한 번에 돌아간다', async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST);
  test.setTimeout(60000);
  await page.goto('/anatomy/studies?study=elbow-flexion');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  const position=page.getByRole('slider');
  await position.fill('39');
  await page.getByRole('link',{name:'전신으로'}).click();
  for (let i=0;i<2;i++) {
    const open=await selectHomeJoint(page,'팔꿈치');
    await open.click();
    await expect(page.getByRole('dialog',{name:'팔꿈치 직접 움직이기'})).toBeVisible();
    await page.reload();
  }
  await page.getByRole('button',{name:'운동으로 돌아가기'}).click();
  await expect(position).toHaveValue('39',{timeout:20000});
});
