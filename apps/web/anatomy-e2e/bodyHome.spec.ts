import { expect, test, type Page } from '@playwright/test';

const button = (page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const elbow = '오른쪽 팔꿈치 움직이기';
const wrist = '오른쪽 손목 움직이기';
async function home(page:Page) {
  await page.goto('/anatomy');
  const canvas=page.locator('.atlas-canvas');
  await expect(canvas).toHaveAttribute('data-ready','true',{timeout:20000});
  return canvas;
}

test('손목 쪽 노뼈는 손목을 열고, 다른 부위 선택 후에도 앞으로 이동한 팔꿈치가 열린다',async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST || !process.env.ANATOMY_INDEX_TEST);
  const canvas=await home(page);
  await button(page,elbow).click();
  const slider=page.getByRole('slider');
  await expect(slider).toBeVisible({timeout:20000});
  await slider.press('Shift+ArrowUp');
  await page.goBack();
  await button(page,'표시층').click();
  await page.getByLabel('근육',{exact:true}).uncheck();
  await page.getByLabel('힘줄·지지띠').uncheck();
  await button(page,'닫기').click();
  const box=(await canvas.boundingBox())!;
  await canvas.click({position:{x:box.width/2-255*box.height/1820,y:box.height/2-40*box.height/1820}});
  await expect(page.locator('.body-picked')).toContainText('손목·손');
  await expect(button(page,wrist)).toBeVisible();
  await expect(button(page,elbow)).toHaveCount(0);
  await button(page,'구조 목록').click();
  await page.goForward();
  await expect(slider).toHaveAttribute('aria-valuenow','5',{timeout:20000});
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(button(page,wrist)).toBeVisible();
  await button(page,'전신으로').click();
  await button(page,'표시층 2').click();
  await expect(page.getByLabel('근육',{exact:true})).not.toBeChecked();
});

test('보조 자료가 없을 때 비어 있는 층만 남기지 않는다',async ({page})=>{
  await page.route('**/body-extra.glb',route=>route.abort());
  await home(page);
  await button(page,'표시층').click();
  await expect(page.getByText('척추사이원반',{exact:true})).toHaveCount(0);
  await page.getByLabel('근육',{exact:true}).uncheck();
  await page.getByLabel('힘줄·지지띠').uncheck();
  await expect(page.getByLabel('뼈',{exact:true})).toBeDisabled();
  await button(page,'닫기').click();
  await page.unroute('**/body-extra.glb');
  await page.getByRole('alert').getByRole('button',{name:'다시 시도'}).click();
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:20000});
  await button(page,'표시층 1').click();
  await expect(page.getByLabel('척추사이원반')).toBeEnabled();
});

test('관절을 확대하다 고리를 놓치면 각도를 유지한 채 다시 찾을 수 있다',async ({page})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST);
  await page.goto('/anatomy');
  await button(page,elbow).click();
  const dialog=page.getByRole('dialog');
  const slider=dialog.getByRole('slider');
  await expect(slider).toBeVisible({timeout:20000});
  await slider.press('Shift+ArrowUp');
  for (let i=0;i<7;i++) await button(page,'모형 확대').click();
  await button(page,'고리 다시 보기').click();
  await expect(slider).toHaveAttribute('aria-valuenow','5');
  await expect(slider).toBeInViewport({ratio:1});
  const modes=dialog.getByText('움직임과 손 방향');
  await modes.click();
  const end=dialog.getByRole('button',{name:/굽히기 끝/});
  await end.click();
  await expect(end).toHaveAttribute('aria-pressed','true');
  await modes.click();
  await expect(dialog.locator('.elbow-actions button[aria-pressed=true]')).toHaveCount(0);
});

test('전신을 회전해도 구조가 열리지 않고 무릎을 짧게 누르면 부위 운동만 보인다',async ({page})=>{
  test.skip(!process.env.ANATOMY_GUIDES_TEST);
  const canvas=await home(page);
  const box=(await canvas.boundingBox())!;
  const x=box.x+box.width/2-75*box.height/1820,y=box.y+box.height/2+375*box.height/1820;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+55,y-16,{steps:6});
  await page.mouse.up();
  await expect(page.locator('.body-picked')).toHaveCount(0);
  await expect(page.locator('.body-joints.anchored')).toHaveCount(0);
  await button(page,'시점 복원').click();
  await page.mouse.click(x,y);
  await expect(page.locator('.body-picked')).toContainText('무릎');
  await expect(page.getByRole('link',{name:/스쿼트 재생/})).toBeVisible();
  await expect(page.locator('.body-joints button')).toHaveCount(0);
});

test('가로로 좁은 화면에서 WebGL 없이도 구조 안내와 조작 버튼이 겹치지 않는다',async ({page,isMobile})=>{
  test.skip(!process.env.ANATOMY_ELBOW_TEST);
  await page.setViewportSize(isMobile?{width:568,height:320}:{width:812,height:375});
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,type:string,opts?:unknown) {
      return type==='webgl2'?null:get.call(this,type,opts);
    } as typeof get;
  });
  await page.goto('/anatomy');
  await button(page,'구조 목록').click();
  const query=page.getByRole('searchbox',{name:'구조 이름 검색'});
  await query.fill('오른쪽 위팔두갈래근 긴갈래');
  await page.locator('.body-list button').first().click({timeout:20000});
  const control=button(page,elbow);
  await expect(control).toBeInViewport({ratio:1});
  async function checkClearance() {
    const panel=(await page.locator('.body-picked').boundingBox())!;
    expect(panel.y+panel.height).toBeLessThan((await control.boundingBox())!.y);
  }
  await checkClearance();
  if (!isMobile) {
    await page.setViewportSize({width:1024,height:540});
    await checkClearance();
  }
  await expect(page.locator('.atlas-still figcaption')).toContainText('전신 참고 그림');
  await control.click();
  await expect(page.getByRole('dialog').getByRole('combobox')).toHaveValue('FJ1478',{timeout:20000});
  await page.keyboard.press('Escape');
  await expect(page.locator('.body-picked')).toContainText('오른쪽 위팔두갈래근 긴갈래');
});
