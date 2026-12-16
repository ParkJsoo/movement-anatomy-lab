import type { Locator } from '@playwright/test';

export async function dragBar(handle:Locator,isMobile:boolean,distance:number) {
  const page = handle.page();
  const box = (await handle.boundingBox())!;
  const x=box.x+box.width/2, y=box.y+box.height/2;
  if (isMobile) {
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+distance}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.detach();
  } else {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x,y+distance,{steps:4});
    await page.mouse.up();
  }
  return box;
}
