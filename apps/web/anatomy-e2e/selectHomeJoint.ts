import { expect, type Page } from '@playwright/test';

export async function selectHomeStructure(page:Page, name:string) {
  await page.getByRole('button',{name:'구조 목록',exact:true}).click();
  const list=page.getByRole('dialog',{name:'구조 목록'});
  await list.getByRole('searchbox',{name:'구조 이름 검색'}).fill(name);
  await list.getByRole('button',{name}).click({timeout:20000});
  const panel=page.locator('.body-picked');
  await expect(panel.getByRole('heading',{name,exact:true})).toBeVisible();
  return panel;
}

export async function selectHomeJoint(page:Page, joint:'팔꿈치'|'손목', side:'오른쪽'|'왼쪽'='오른쪽') {
  // Both surfaces belong to the joint's own area, even without an atlas index.
  const panel=await selectHomeStructure(page,side+(joint==='팔꿈치'?' 위팔근':' 손배뼈'));
  return panel.getByRole('button',{name:'오른쪽 '+joint+' 움직이기',exact:true});
}
