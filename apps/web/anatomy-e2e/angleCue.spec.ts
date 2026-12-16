import { expect, test } from '@playwright/test';
import { selectHomeJoint } from './selectHomeJoint';

test.beforeEach(async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'호환 팔꿈치와 손목 자료 필요');
  await page.goto('/anatomy');
});

test('전신에서 위팔근을 골라 팔꿈치의 모형 범위와 절반을 보고 고리를 맞춘다',async({page})=>{
  const open=await selectHomeJoint(page,'팔꿈치');
  await open.click();
  const dialog=page.getByRole('dialog');
  const handle=dialog.getByRole('slider');
  await expect(handle).toHaveAccessibleDescription('모형 범위 0~75°',{timeout:20000});
  await expect(dialog.locator('.elbow-degree')).toBeInViewport();
  const ticks=dialog.locator('.joint-ticks');
  await expect(ticks.getByText('75°',{exact:true})).toBeInViewport();
  const mark=ticks.locator('g').filter({hasText:'37.5°'}).locator('circle');
  await expect(mark).toBeInViewport();
  const start=await handle.boundingBox();
  const mid=await mark.boundingBox();
  if(!start || !mid) throw Error('고리와 중간 눈금이 필요합니다.');
  await page.mouse.move(start.x+start.width/2,start.y+start.height/2);
  await page.mouse.down();
  await page.mouse.move(mid.x+mid.width/2,mid.y+mid.height/2,{steps:8});
  await page.mouse.up();
  expect(Number(await handle.getAttribute('aria-valuenow'))).toBeCloseTo(37.5,0);
  await expect(ticks.getByText('0°',{exact:true})).toBeInViewport();
  await handle.press('End');
  await expect(dialog.locator('.elbow-degree strong')).toHaveText('+75°');
  await expect(mark).toBeInViewport();
  await dialog.locator('summary').filter({hasText:'움직임과 손 방향'}).click();
  await dialog.getByRole('button',{name:'아래팔 돌리기'}).click();
  await expect(handle).toHaveAccessibleDescription('모형 범위 0~26°');
  await expect(ticks.locator('text')).toHaveCount(0);
});

test('손목 좌우 기울기에 맞춰 양쪽의 다른 한도를 알린다',async({page})=>{
  const open=await selectHomeJoint(page,'손목');
  await open.click();
  const dialog=page.getByRole('dialog');
  const handle=dialog.getByRole('slider');
  await expect(handle).toHaveAccessibleDescription('모형 범위 양쪽 26°',{timeout:20000});
  await dialog.getByRole('button',{name:'좌우 기울이기'}).click();
  await expect(handle).toHaveAccessibleDescription('모형 범위 새끼 18° · 엄지 12°');
  await handle.press('Home');
  await expect(handle).toHaveAttribute('aria-valuetext','새끼 쪽 18°');
  await handle.press('End');
  await expect(handle).toHaveAttribute('aria-valuetext','엄지 쪽 12°');
});
