import { expect, test } from '@playwright/test';

test.use({reducedMotion:'reduce'});

for (const [id,example] of [
  ['pull-up','오른쪽 위팔두갈래근 긴갈래'],
  ['scapular-pull-up','오른쪽 어깨세모근 빗장부분'],
  ['bench-press','왼쪽 위팔노근'],
]) {
  test(id+'에서 보정한 형태로 열리고 같은 자세와 선택을 유지하며 비교한다',async({page})=>{
    test.slow();
    const button = (name:string)=>page.getByRole('button',{name,exact:true});
    await page.goto('/?motion='+id);
    const slider = page.getByRole('slider');
    await expect(button('보정 후')).toHaveAttribute('aria-pressed','true',{timeout:20000});
    await button('변화 확대').click();
    const selected = page.locator('.fb-picked');
    await expect(selected).toContainText(example);
    await expect(slider).not.toHaveValue('0');
    const phase = await slider.inputValue();
    await button('보정 전').click();
    await expect(button('보정 전')).toHaveAttribute('aria-pressed','true');
    await expect(slider).toHaveValue(phase);
    await expect(selected).toContainText(example);
    if (id==='pull-up') {
      await button('견갑 풀업').click();
      await expect(slider).toHaveValue(phase);
      await expect(button('보정 전')).toHaveAttribute('aria-pressed','true');
      await button('변화 확대').click();
      await expect(selected).toContainText('오른쪽 어깨세모근 빗장부분');
    }
    await button('재생').click();
    await button('보정 후').click();
    await expect(button('보정 후')).toHaveAttribute('aria-pressed','true');
    await expect(button('재생')).toBeVisible();
    await button('전신 맞춤').click();
    await expect(selected).toContainText(id==='pull-up' ? '오른쪽 어깨세모근 빗장부분' : example);
    await expect(button('따라가기')).toBeVisible();
    await button('선택 해제').click();
    await expect(selected).toBeHidden();
  });
}
