import { expect, test, type Page } from '@playwright/test';
import { selectHomeJoint, selectHomeStructure } from './selectHomeJoint';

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
  const open=await selectHomeJoint(page,'팔꿈치');
  await open.click();
  const slider=page.getByRole('slider');
  await expect(slider).toBeVisible({timeout:20000});
  await slider.press('Shift+ArrowUp');
  await page.goBack();
  await expect(open).toBeFocused();
  await button(page,'전신으로').click();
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
  const open=await selectHomeJoint(page,'팔꿈치');
  await open.click();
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
  await expect(page.getByRole('button',{name:/오른쪽 (팔꿈치|손목) 움직이기/})).toHaveCount(0);
  await button(page,'시점 복원').click();
  await page.mouse.click(x,y);
  await expect(page.locator('.body-picked')).toContainText('무릎');
  await expect(page.getByRole('link',{name:'전신 스쿼트 열기'})).toHaveAttribute('href',/^\/\?motion=squat&structure=FJ\d+M?$/);
  await expect(page.getByRole('link',{name:'스쿼트 비교 열기'})).toBeVisible();
  await expect(page.getByRole('button',{name:/오른쪽 (팔꿈치|손목) 움직이기/})).toHaveCount(0);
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
  const panel=await selectHomeStructure(page,'오른쪽 위팔두갈래근 긴갈래');
  const control=panel.getByRole('button',{name:elbow});
  const bench=panel.getByRole('link',{name:'전신 벤치프레스 열기'});
  await expect(bench).toHaveAttribute('href','/?motion=bench-press&structure=FJ1478');
  async function checkClearance() {
    await expect(control).toBeInViewport({ratio:1});
    expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    const heading=panel.getByRole('heading');
    await expect(heading).toBeInViewport({ratio:1});
    const title=(await heading.boundingBox())!;
    const action=(await control.boundingBox())!;
    expect(title.y+title.height<=action.y || action.y+action.height<=title.y ||
      title.x+title.width<=action.x || action.x+action.width<=title.x).toBe(true);
  }
  await checkClearance();
  if (!isMobile) {
    await page.setViewportSize({width:1024,height:540});
    await checkClearance();
  }
  await expect(page.locator('.atlas-still figcaption')).toContainText('전신 참고 그림');
  await control.click();
  await expect(page.getByRole('dialog').getByRole('combobox')).toHaveValue('FJ1478',{timeout:20000});
  await button(page,'선택 부위로').click();
  await expect(page.locator('.body-picked')).toContainText('오른쪽 위팔두갈래근 긴갈래');
});

test('무릎뼈에서 스쿼트를 열고 전신 첫 화면의 즐겨찾기로 비교 장면을 다시 연다',async ({page})=>{
  test.skip(!process.env.ANATOMY_INDEX_TEST || !process.env.ANATOMY_GUIDES_TEST);
  test.setTimeout(60000);
  await home(page);
  const link=(name:string)=>page.getByRole('link',{name,exact:true});
  const select=page.getByLabel('구조 찾기',{exact:true});
  const ready=page.locator('.motion-view [data-ready=true]');
  await selectHomeStructure(page,'왼쪽 무릎뼈');
  await expect(link('전신 스쿼트 열기')).toHaveAttribute('href',/^\/\?motion=squat&structure=FJ\d+M?$/);
  await expect(link('스쿼트 비교 열기')).toHaveAttribute('href','/anatomy/studies?study=squat');
  await button(page,'전신으로').click();
  await selectHomeStructure(page,'오른쪽 무릎뼈');
  const comparison = link('스쿼트 비교 열기');
  await expect(comparison).toHaveAttribute('href',/study=squat&structure=FJ\d+&variant=[0-9a-f]{64}$/);
  const structure=new URL((await comparison.getAttribute('href'))!,page.url()).searchParams.get('structure');
  await expect(link('전신 스쿼트 열기')).toHaveAttribute('href','/?motion=squat&structure='+structure);
  await comparison.click();
  await expect(ready).toHaveCount(1,{timeout:20000});
  await expect(select.locator('option:checked')).toContainText('오른쪽 무릎뼈');
  await expect(page.locator('.gesture-key')).toContainText('끌어서 회전');
  await expect(page.getByRole('slider')).toHaveValue('0');
  await button(page,'최저점').click();
  const frame=await page.getByRole('slider').inputValue();
  await button(page,'두 조건 비교').click();
  await expect(ready).toHaveCount(2);
  await button(page,'장면 저장').click();
  await link('전신으로').click();
  await expect(page.locator('.body-home')).toBeVisible();
  await expect(button(page,elbow)).toHaveCount(0);
  await button(page,'즐겨찾기 1').click();
  await page.getByRole('dialog').getByRole('link',{name:/스쿼트.*두 조건 비교.*최저점.*무릎뼈/}).click();
  await expect(ready).toHaveCount(2,{timeout:20000});
  await expect(page.getByRole('slider')).toHaveValue(frame);
  await expect(select.locator('option:checked')).toContainText('오른쪽 무릎뼈');
});
