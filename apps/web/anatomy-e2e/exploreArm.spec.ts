import { expect, test } from '@playwright/test';
import { selectHomeJoint } from './selectHomeJoint';

test('전신에서 고리를 직접 끌고 위팔 뒤쪽을 선택해도 그 각도와 이전 장면을 보존한다', async ({page,isMobile})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'호환 팔꿈치 자료 필요');
  if (!isMobile) await page.setViewportSize({width:1280,height:720});
  await page.goto('/anatomy');
  const open=await selectHomeJoint(page,'팔꿈치','왼쪽');
  await open.click();
  const arm=page.getByRole('dialog',{name:'팔꿈치 직접 움직이기'});
  const handle=arm.getByRole('slider',{name:'손목을 끌어 팔꿈치 굽힘 조절'});
  const select=arm.getByRole('combobox',{name:'팔꿈치 구조 선택'});
  await expect(handle).toBeInViewport({timeout:20000});
  await expect(select).toHaveValue('');
  await expect(arm.locator('.elbow-role')).toHaveCount(0);

  const grip=await handle.boundingBox();
  const axis=await arm.locator('.elbow-arcs > circle').boundingBox();
  if (!grip || !axis) throw new Error('손목 고리와 팔꿈치가 보여야 합니다');
  const start={x:grip.x+grip.width/2,y:grip.y+grip.height/2};
  const pivot={x:axis.x+axis.width/2,y:axis.y+axis.height/2};
  const radius=Math.hypot(start.x-pivot.x,start.y-pivot.y);
  const middle=await arm.locator('.elbow-arcs > path').first().evaluate((el:SVGPathElement)=>{
    const point=el.getPointAtLength(el.getTotalLength()*.5);
    const rect=el.ownerSVGElement!.getBoundingClientRect();
    return {x:point.x+rect.left,y:point.y+rect.top};
  });
  await page.mouse.move(start.x,start.y);
  await page.mouse.down();
  await page.mouse.move(middle.x,middle.y,{steps:8});
  await page.mouse.up();
  const angle=await handle.getAttribute('aria-valuenow');
  expect(Number(angle)).toBeCloseTo(37.5,0);
  await expect(select).toHaveValue('');

  // Aim at the posterior upper arm, relative to the projected forearm length.
  const x=pivot.x-radius*.12,y=pivot.y-radius*.56;
  if (isMobile) await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
  await expect(select).toHaveValue('FJ1477');
  if (!isMobile) await expect(arm.locator('.arm-pin')).toHaveText('위팔세갈래근 가쪽갈래');
  await expect(arm.locator('.elbow-role')).toHaveText('펴기를 도와요');
  await expect(handle).toHaveAttribute('aria-valuenow',angle!);
  await page.goBack();
  await expect(open).toBeFocused();
  await page.goForward();
  await expect(handle).toHaveAttribute('aria-valuenow',angle!,{timeout:20000});
  await expect(select).toHaveValue('FJ1477');
  await select.selectOption('FJ1478');
  await expect(arm.locator('.elbow-role')).toHaveText('굽히기를 도와요');
  await expect(handle).toHaveAttribute('aria-valuenow',angle!);
  await arm.getByRole('button',{name:'선택 부위로'}).click();
  await expect(open).toBeFocused();
  await expect(page.locator('.body-picked')).toContainText('왼쪽 위팔근');
});

test('미선택과 뼈 선택은 부하 비교에서도 다르게 표시한다',async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST,'호환 팔꿈치 자료 필요');
  await page.goto('/anatomy');
  const open=await selectHomeJoint(page,'팔꿈치','왼쪽');
  await open.click();
  const arm=page.getByRole('dialog',{name:'팔꿈치 직접 움직이기'});
  await arm.getByRole('button',{name:'부하 비교'}).click({timeout:20000});
  const panel=arm.getByRole('region',{name:'같은 자세에서 부하 비교'});
  await expect(panel).toContainText('근육을 고르면');
  await expect(panel).not.toContainText('뼈를 선택');
  const select=arm.getByRole('combobox',{name:'팔꿈치 구조 선택'});
  await select.selectOption('FJ3391');
  await expect(panel).toContainText('뼈를 선택');
  await select.selectOption('');
  await expect(panel).not.toContainText('뼈를 선택');
});
