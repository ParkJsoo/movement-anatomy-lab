import { expect, test } from '@playwright/test';
import { dragBar } from './dragBar';

test.use({reducedMotion:'reduce'});

for (const [query,id,label,cue,part] of [
  ['턱걸이','pull-up','풀업','턱이 봉 위로'],
  ['매달려 무릎 올리기','hanging-knee-raise','행잉 니 레이즈','무릎 위로','무릎'],
  ['매달려 다리 올리기','hanging-leg-raise','행잉 레그 레이즈','다리 위로','발목'],
  ['scapular pull-up','scapular-pull-up','견갑 풀업','어깨 내리기'],
]) {
  test(label+'에서 높이를 조절하고 근육을 따라간 뒤 복원한다',async({page,isMobile},info)=>{
    test.slow();
    const button = (name:string)=>page.getByRole('button',{name,exact:true});
    await page.goto('/');
    const input = page.getByRole('searchbox');
    await input.fill(query);
    await input.press('Enter');
    await expect(page).toHaveURL('/?motion='+id);
    const slider = page.getByLabel(label+' 재생 위치',{exact:true});
    const handle = button(part ? part+'을 위아래로 끌어 높이 조절' : '골반을 위아래로 끌어 풀업 높이 조절');
    await expect(slider).toHaveValue('0',{timeout:20000});
    await expect(page.getByText((part ?? '골반')+' 끌기',{exact:true})).toBeVisible();
    for (const [width,height] of (isMobile ? [[390,844]] : [[1440,960],[820,1080]])) {
      await page.setViewportSize({width,height});
      await expect(handle).toBeVisible();
      await handle.click({trial:true});
      await expect.poll(async()=>Math.abs((await handle.boundingBox())!.x+22-width/2)).toBeLessThan(width*.18);
      const box = await dragBar(handle,isMobile,-64);
      await expect.poll(async()=>box.y-(await handle.boundingBox())!.y).toBeGreaterThan(2);
      await expect(slider).not.toHaveValue('0');
      await button('자세 되돌리기').click();
      await expect(slider).toHaveValue('0');
      await page.screenshot({path:info.outputPath(id+width+'.jpg'),scale:'css'});
    }
    await button(cue).click();
    await expect(slider).toHaveValue('500');
    const bones = button('광배근과 뼈 보기');
    if (part) await expect(bones).toHaveCount(0);
    else {
      await bones.click();
      await expect(bones).toHaveAttribute('aria-pressed','true');
      await expect(slider).toHaveValue('500');
      await expect(handle).toBeVisible();
      await bones.click();
    }
    await button('구조 찾기').click();
    await page.getByRole('searchbox').fill(part ? '큰허리근' : '광배근');
    await page.getByRole('button',{name:part ? /오른쪽 큰허리근/ : /오른쪽 넓은등근/}).click();
    await button('선택만 보기').click();
    await expect(handle).toBeHidden();
    if (!part) {
      await bones.click();
      await expect(handle).toBeVisible();
      await bones.click();
      await expect(handle).toBeHidden();
      await expect(button('주변 복원')).toBeVisible();
    }
    await slider.press('End');
    await expect(slider).toHaveValue('1000');
    await expect(page.locator('.fb-picked')).toContainText(part ? '오른쪽 큰허리근' : '오른쪽 넓은등근');
    await button('주변 복원').click();
    await button('전신').click();
    await expect(handle).toBeVisible();
    await button('재생').click();
    await expect(slider).not.toHaveValue('1000');
    if (!part) await bones.click();
    await button('일시정지').click();
    if (!part) {
      await button('표시층').click();
      await button('모두 표시').click();
      await expect(bones).toHaveAttribute('aria-pressed','false');
    }
  });
}
