import { expect, test, type Page } from '@playwright/test';

async function enter(page: Page) {
  await page.goto('/anatomy?area=calf');
}
test('real surfaces, layers, concept return, saved view and comparison guidance', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await enter(page);
  const viewport = page.getByTestId('anatomy-viewer');
  await expect(viewport).toHaveAttribute('data-ready', 'true');
  await expect(viewport.locator('canvas')).toHaveAttribute('data-triangles', '36350');
  const source = page.getByText(/선택한 구조의 원본 번호/);
  await expect(source).toBeHidden();
  await page.getByText('근거와 표현의 한계').click();
  await expect(source).toBeVisible();
  await expect(source).toContainText('FJ1437');
  await page.getByText('근거와 표현의 한계').click();
  await page.getByLabel('구조 검색', { exact: true }).fill('가자미');
  await page.getByRole('button', { name: '오른쪽 가자미근 right soleus' }).click();
  await page.getByRole('button', { name: '선택 구조 격리', exact: true }).click();
  await expect(viewport.locator('canvas')).not.toHaveAttribute('data-triangles', '36350');
  await page.getByRole('button', { name: '측면', exact: true }).click();
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  const saved = await page.evaluate(() => localStorage.getItem('movement-anatomy.calf.scene.v1'));
  expect(JSON.parse(saved!).selected).toBe('FJ1437');
  expect(JSON.parse(saved!).camera).not.toBeNull();
  await page.getByRole('button', { name: '하강', exact: true }).click();
  await page.getByRole('button', { name: '왜 내려갈 때도 힘을 쓰나요? ↗' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: '같은 해부 장면으로 돌아가기' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '선택 구조 격리', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('phase-explanation')).toContainText('하강을 제어');
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  const afterConcept = await page.evaluate(() => localStorage.getItem('movement-anatomy.calf.scene.v1'));
  expect(JSON.parse(afterConcept!).camera).toEqual(JSON.parse(saved!).camera);
  await page.getByRole('button', { name: '주변 구조 복원', exact: true }).click();
  await page.getByLabel('심층근', { exact: true }).uncheck();
  await expect(page.getByRole('button', { name: '선택 구조 격리', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '저장 장면 다시 열기', exact: true }).click();
  await expect(page.getByLabel('심층근', { exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: '선택 구조 격리', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/이 정적 모델의 자세는 바뀌지 않습니다/)).toBeVisible();
  await page.getByRole('button', { name: '뒤꿈치 들기 비교 안내' }).click();
  await expect(page.getByRole('heading', { name: '서 있을 때와 앉아 있을 때 무엇이 달라질까요?' })).toBeVisible();
  await page.getByRole('button', { name: '주변 구조 복원', exact: true }).click();
  await page.getByLabel('구조 검색', { exact: true }).fill('');
  await page.getByRole('button', { name: '후면', exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath('anatomy.png'), fullPage: true });
  await testInfo.attach('render-environment', { contentType: 'application/json', body: JSON.stringify(await page.evaluate(() => ({
    userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], renderer: 'SwiftShader test configuration',
    assetResources: performance.getEntriesByType('resource').filter(r => r.name.includes('/anatomy/')).map(r => ({ name: new URL(r.name).pathname, durationMs: r.duration })),
  })), null, 2) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  expect(errors).toEqual([]);
});

test('preserves incompatible saved content and rejects restoration', async ({ page }) => {
  await enter(page);
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  const changed = await page.evaluate(() => {
    const key = 'movement-anatomy.calf.scene.v1'; const s = JSON.parse(localStorage.getItem(key)!);
    s.assetVersion = 'removed-version'; const data = JSON.stringify(s); localStorage.setItem(key, data); return data;
  });
  await page.getByRole('button', { name: '저장 장면 다시 열기', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전이 달라');
  expect(await page.evaluate(() => localStorage.getItem('movement-anatomy.calf.scene.v1'))).toBe(changed);
});

test('partial asset failure retries the complete scene', async ({ page }) => {
  await page.route('**/anatomy/calf-start.bin', route => route.abort());
  await enter(page);
  await expect(page.getByRole('alert')).toContainText('불러오지 못했습니다');
  await page.unroute('**/anatomy/calf-start.bin');
  await page.getByRole('button', { name: '자산 다시 시도' }).click();
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
});

async function expectCameraRestored(page: Page, before: string | null) {
  const scene = JSON.parse(before!);
  // OrbitControls normalizes its target on update, introducing sub-nanometer rounding.
  scene.camera.target = scene.camera.target.map((n: number) => expect.closeTo(n, 8));
  const restored = await page.evaluate(() => localStorage.getItem('movement-anatomy.calf.scene.v1'));
  expect(JSON.parse(restored!)).toEqual(scene);
}

test('context loss retries without changing structure or camera', async ({ page }) => {
  await enter(page);
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: '측면', exact: true }).click();
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  const before = await page.evaluate(() => localStorage.getItem('movement-anatomy.calf.scene.v1'));
  await page.locator('.anatomy-canvas canvas').evaluate(canvas => (canvas as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.getByRole('alert')).toContainText('3D 연결이 중단');
  await page.getByRole('button', { name: '3D 다시 시도' }).click();
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  await expectCameraRestored(page, before);
});

test('no WebGL still exposes text, keyboard selection and the concept dialog', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext; });
  await enter(page);
  await expect(page.getByRole('alert')).toContainText('3D를 시작하지 못했습니다');
  await expect(page.getByRole('alert').getByRole('img')).toHaveAttribute('src', '/anatomy/static/calf-standing.jpg');
  await page.getByLabel('구조 검색', { exact: true }).fill('아킬레스');
  await page.getByRole('button', { name: /오른쪽 발꿈치힘줄/ }).press('Enter');
  await expect(page.getByRole('heading', { name: '오른쪽 발꿈치힘줄(아킬레스건)' })).toBeVisible();
  await page.getByRole('button', { name: '왜 내려갈 때도 힘을 쓰나요? ↗' }).press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '왜 내려갈 때도 힘을 쓰나요? ↗' })).toBeFocused();
});

test('first initialization failure can recover a finite camera and save it', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    (window as unknown as { restoreCanvas: () => void }).restoreCanvas = () => { HTMLCanvasElement.prototype.getContext = original; };
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof original;
  });
  await enter(page);
  await expect(page.getByRole('alert')).toContainText('3D를 시작하지 못했습니다');
  await page.evaluate(() => (window as unknown as { restoreCanvas: () => void }).restoreCanvas());
  await page.getByRole('button', { name: '3D 다시 시도' }).click();
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('정적 장면을 이 브라우저에 저장');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('movement-anatomy.calf.scene.v1')!));
  expect(saved.camera.position.every((x: unknown) => typeof x === 'number' && Number.isFinite(x))).toBeTruthy();
});

test('restoring while WebGL is unavailable defers the saved camera until recovery', async ({ page }) => {
  await enter(page);
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: '측면', exact: true }).click();
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  const before = await page.evaluate(() => localStorage.getItem('movement-anatomy.calf.scene.v1'));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    (window as unknown as { restoreCanvas: () => void }).restoreCanvas = () => { HTMLCanvasElement.prototype.getContext = original; };
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof original;
  });
  await enter(page);
  await expect(page.getByRole('alert')).toContainText('3D를 시작하지 못했습니다');
  await page.getByRole('button', { name: '저장 장면 다시 열기', exact: true }).click();
  await page.evaluate(() => (window as unknown as { restoreCanvas: () => void }).restoreCanvas());
  await page.getByRole('button', { name: '3D 다시 시도' }).click();
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('button', { name: '정적 장면 저장', exact: true }).click();
  await expectCameraRestored(page, before);
});

test('malformed structure names show a recoverable error instead of a blank screen', async ({ page }) => {
  await page.route('**/anatomy/manifest.json', async route => {
    const response = await route.fetch(); const manifest = await response.json();
    delete manifest.structures[0].name;
    await route.fulfill({ response, json: manifest });
  });
  await page.goto('/anatomy?area=calf&model=original');
  await expect(page.getByRole('alert')).toContainText('구조 참조·이름·표면 정보');
  await page.unroute('**/anatomy/manifest.json');
  await page.getByRole('button', { name: '자산 다시 시도' }).click();
  await expect(page.getByTestId('anatomy-viewer')).toHaveAttribute('data-ready', 'true');
});

test('WebGL 없이도 지도와 각 부상 단계의 정적 그림을 읽는다', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/anatomy/atlas');
  const image = page.getByRole('alert').getByRole('img');
  await expect(image).toHaveAttribute('src', '/anatomy/static/atlas.jpg');
  await expect.poll(() => image.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  for (const id of ['slap', 'golf', 'tennis', 'carpal', 'cuff', 'disc', 'meniscus', 'acl', 'achilles', 'plantar', 'dequervain', 'atfl', 'patellar', 'olecranon', 'trochanteric', 'prepatellar', 'mallet']) {
    await page.goto('/anatomy/atlas?condition=' + id);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: '정상과 비교' })).toBeDisabled();
    for (const [i, name] of ['위치', '관련 구조', '변화 예시'].entries()) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(image).toHaveAttribute('src', `/anatomy/static/${id}-${i}.jpg`);
      await expect.poll(() => image.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
    await expect(page.getByRole('button', { name: '재생', exact: true })).toHaveCount(0);
  }
});

test('정상과 변화의 동기 회전, 이름표와 단계 전환', async ({ page }) => {
  await page.goto('/anatomy/atlas?condition=achilles');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const pins = page.locator('.mesh-pin:visible');
  const slider = page.getByRole('slider');
  await button('정상과 비교').click();
  await expect(slider).toHaveValue('0');
  await expect(page.locator('.guide-caption')).toContainText('변화 예시');
  await button('관련 구조').click();
  await button('정상과 비교').click();
  await expect(slider).toHaveValue('52');
  await slider.fill('86');
  await button('정상과 비교').click();
  await expect(slider).toHaveValue('86');
  await button('변화 예시').click();
  await expect(pins).toHaveCount(2);
  await expect(slider).toHaveValue('120');
  await expect(page.locator('.guide-difference')).toContainText('정상 예시');
  const before = await pins.first().locator('span').getAttribute('style');
  await button('모형 돌리기').click();
  await expect(pins.first().locator('span')).not.toHaveAttribute('style', before!);
  for (let i=1; i<6; i++) await button('모형 돌리기').click();
  await expect(page.locator('.pin-covered')).toHaveCount(2);
  await expect(pins.first().locator('i')).toBeHidden();
  await button('각도 복원').click();
  await expect(page.locator('.pin-covered')).toHaveCount(0);
  await expect(pins.first().locator('span')).toHaveAttribute('style', before!);
  await button('모형 이름 표시').click();
  await expect(pins).toHaveCount(0);
  await button('모형 이름 표시').click();
  await button('위치').click();
  await expect(pins).toHaveCount(0);
  await button('관련 구조').click();
  await expect(pins).toHaveCount(2);
  await button('정상과 비교').click();
  await expect(pins).toHaveCount(1);
  for (const id of ['golf', 'slap', 'dequervain', 'patellar', 'atfl', 'olecranon', 'trochanteric', 'prepatellar', 'mallet']) {
    await page.getByLabel('부상과 증상 주제').selectOption(id);
    await page.waitForURL('**/anatomy/atlas?condition=' + id);
    await button('정상과 비교').click();
    await button('변화 예시').click();
    await expect(page.locator('.mesh-pin:not(.pin-covered):visible')).toHaveCount(2);
    await button('관련 구조').click();
    await expect(page.locator('.mesh-pin:not(.pin-covered):visible')).toHaveCount(2);
  }
  await page.getByLabel('부상과 증상 주제').selectOption('meniscus');
  await expect(page.getByRole('slider')).toHaveValue('0');
  await expect(page.getByRole('heading', { name: '반월상연골 손상' })).toBeVisible();
});

async function openFavorite(page: Page) {
  await page.getByRole('button', { name: /^즐겨찾기 / }).click();
  await page.getByRole('dialog', { name: '즐겨찾기' }).getByRole('link').first().click();
  await page.locator('.motion-view [data-ready=true]').first().waitFor();
}

test('운동에서 부상 모형을 열고 닫을 때 멈춘 비교 장면이 유지된다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_STUDY_TEST, '뒤꿈치 들기 카탈로그를 연결한 환경에서 실행');
  await page.goto('/anatomy/studies?study=heel-raise');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const save = async () => {
    await button('장면 저장').click();
    return page.evaluate(() => JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0].scene);
  };
  await button('전체화면').click();
  await button('두 조건 비교').click();
  await button('옆').click();
  await button('재생').click();
  await expect(page.getByRole('slider')).not.toHaveValue('0');
  await page.getByLabel('구조 찾기').selectOption('FJ1405');
  await expect(button('재생')).toBeVisible();
  await expect(page.locator('.motion-view .mesh-pin:visible')).toHaveCount(2);
  await button('선택만 보기').click();
  const before = await save();
  expect(before).toMatchObject({ isolated:true, selected:'FJ1405', compare:true });
  const trigger = page.getByRole('button', { name: /아킬레스건병증/ });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await button('정상과 비교').click();
  await button('모형 돌리기').click();
  await dialog.getByRole('combobox').selectOption('plantar');
  await expect(dialog.getByRole('slider')).toHaveValue('0');
  await button('운동으로 돌아가기').click();
  // Explicit return takes the user back to the paused scene. Escape dismisses in place.
  await expect(page.locator('.motion-viewers')).toBeFocused();
  await expect(page.locator('.motion-view canvas').first()).toBeInViewport({ratio:0.9});
  await expect(page.getByRole('slider')).toBeInViewport();
  await expect(button('전체화면 닫기')).toHaveAttribute('aria-pressed','true');
  expect(await save()).toEqual(before);
  await trigger.click();
  await expect(dialog.getByRole('combobox')).toHaveValue('achilles');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await save()).toEqual(before);
});

async function saveCameraOffset(page: Page) {
  await page.getByRole('button', { name: '장면 저장', exact: true }).click();
  return page.evaluate(() => {
    const { position, target } = JSON.parse(localStorage.getItem('movement-anatomy.classes.v1')!).entries[0].scene.camera;
    return position.map((v: number, i: number) => v - target[i]) as number[];
  });
}

function expectSameOffset(actual: number[], expected: number[]) {
  expected.forEach((v, i) => expect(actual[i]).toBeCloseTo(v, 6));
}

test('좁은 화면에서 비교를 켜면 기본 시점을 다시 맞추고 두 화면의 높이를 정렬한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_STUDY_TEST, '어깨 올리기 카탈로그를 연결한 환경에서 실행');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/anatomy/studies?study=shoulder-elevation');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const ready = page.locator('.motion-view [data-ready=true]');
  await ready.waitFor();
  const start = await saveCameraOffset(page);
  await button('두 조건 비교').click();
  await expect(ready).toHaveCount(2);
  const canvases = page.locator('.motion-view canvas');
  await expect(canvases).toHaveCount(2);
  const split = await saveCameraOffset(page);
  expect(Math.hypot(...split)).toBeGreaterThan(Math.hypot(...start));
  expect(split[2]).toBeGreaterThan(0);
  expect(split[0] / split[2]).toBeCloseTo(-1);
  expect(split[1] / split[2]).toBeCloseTo(0);
  // The recommended right-front fit and the rear fit use different bounds.
  await button('뒤').click();
  const rear = await saveCameraOffset(page);
  expect(rear[2]).toBeLessThan(0);
  expect(rear[0] / rear[2]).toBeCloseTo(.25);
  expect(rear[1] / rear[2]).toBeCloseTo(-.12);
  await button('추천 시점').click();
  expectSameOffset(await saveCameraOffset(page), split);
  await button('뒤').click();
  expectSameOffset(await saveCameraOffset(page), rear);
  const [left, right] = await canvases.evaluateAll(items => items.map(item => {
    const { width, height, top } = item.getBoundingClientRect();
    return { width, height, top };
  }));
  expect(left.width).toBeGreaterThan(0);
  expect(left.height).toBeGreaterThan(0);
  expect(left).toEqual(right);
});

test('두 운동의 전체 이동 범위로 손을 맞추고 위에서 본 회전 장면을 복원한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_FRAMING_TEST, '손목 기울이기와 몸통 회전 카탈로그를 연결한 환경에서 실행');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const camera = () => saveCameraOffset(page);
  await page.goto('/anatomy/studies?study=wrist-deviation');
  await button('두 조건 비교').click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
  const start = await camera();
  expect(start[2]).toBeGreaterThan(0);
  await button('끝 자세').click();
  expect(await camera()).toEqual(start);
  await button('전체 맞춤').click();
  expect(Math.hypot(...await camera())).toBeGreaterThan(Math.hypot(...start));
  await button('앞').click();
  await page.getByLabel('구조 찾기').selectOption('FJ3368');
  expect((await camera())[2]).toBeGreaterThan(start[2]);
  await page.getByLabel('구조 찾기').selectOption('');
  await button('앞').click();
  await camera();
  await button('옆').click();
  await openFavorite(page);
  await page.getByLabel('구조 찾기').selectOption('FJ3368');
  await button('선택만 보기').click();
  await expect(page.locator('.motion-view .mesh-pin:visible')).toHaveCount(2);
  await page.goto('/anatomy/studies?study=trunk-rotation');
  await page.locator('.motion-view [data-ready=true]').waitFor();
  const picker = page.getByLabel('구조 찾기');
  // Older scenes start at T10. The longer thoracic segment starts at T5.
  const firstThoracic = await picker.locator('option[value="FJ3169"]').count() ? 'FJ3169' : 'FJ3154';
  await expect(picker).toHaveValue(firstThoracic);
  await page.getByLabel('구조 찾기').selectOption('');
  const top = await camera();
  expect(top[1]).toBeGreaterThan(Math.hypot(top[0],top[2]));
  await button('옆').click();
  await openFavorite(page);
  await expect(page.getByLabel('구조 찾기')).toHaveValue('');
  const restored = await camera();
  expectSameOffset(restored, top);
});

test('두 조건의 관찰 안내와 비스듬한 시점을 저장하고 복원한다', async ({ page }) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '옆으로 누워 다리 들기가 있는 카탈로그에서 실행');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const [catalog] = await Promise.all([
    page.waitForResponse(async response => {
      if (response.request().resourceType() !== 'fetch' || !response.url().endsWith('.json')) return false;
      return Array.isArray((await response.json()).studies);
    }),
    page.goto('/anatomy/studies?study=side-hip-abduction'),
  ]);
  await page.locator('.motion-view [data-ready=true]').waitFor();
  const guide = page.getByLabel('운동 관찰 안내');
  await expect(page.getByLabel('이 장면의 구조')).toContainText('중간볼기근');
  await expect(guide).toHaveCount(0);
  await button('두 조건 비교').click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
  await expect(guide).toContainText('비교할 점');
  const { studies } = await catalog.json();
  const study = studies.find((item: { id: string }) => item.id === 'side-hip-abduction');
  // Earlier catalogs start oblique. Newer catalogs compare the legs head-on.
  expect(['front', 'oblique']).toContain(study.initialView);
  const checkView = async (slope: number) => {
    const offset = await saveCameraOffset(page);
    const [x, y, z] = offset;
    expect(z).toBeGreaterThan(0);
    expect(x / z).toBeCloseTo(0);
    expect(y / z).toBeCloseTo(slope);
    return offset;
  };
  await checkView(study.initialView === 'front' ? 0 : .85);
  await button('앞').click();
  await checkView(0);
  await button('비스듬히').click();
  const oblique = await checkView(.85);
  await button('두 조건 비교').click();
  await expect(guide).toHaveCount(0);
  await button('옆').click();
  await openFavorite(page);
  await expect(guide).toContainText('비교할 점');
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
  expectSameOffset(await checkView(.85), oblique);
});

test('운동명 검색, 무릎뼈 선택, 전체화면 복귀와 즐겨찾기 재열기', async ({page}) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트를 포함한 카탈로그에서 실행');
  await page.addInitScript(() => Object.defineProperty(document,'fullscreenEnabled',{ value:false }));
  await page.goto('/anatomy/studies');
  const button = (name: string) => page.getByRole('button',{name,exact:true});
  await page.getByRole('searchbox').fill('스쿼트');
  await expect(page.getByRole('link',{name:'전신 스쿼트',exact:true})).toHaveAttribute('href','/?motion=squat');
  await page.locator('.motion-directory a[href$="?study=squat"]').click();
  await page.locator('.motion-view [data-ready=true]').waitFor();
  await expect(page.getByText(/학습 보기|수업 보기|수업 장면/)).toHaveCount(0);
  await button('최저점').click();
  await button('두 조건 비교').click();
  await page.getByLabel('구조 찾기').selectOption('FJ3381');
  await expect(page.getByRole('region',{name:'선택 구조 설명'})).toContainText('무릎뼈');
  const frame = await page.getByRole('slider').inputValue();
  await button('전체화면').click();
  await expect(button('전체화면 닫기')).toBeVisible();
  const credits = page.locator('.motion-main > .license-link');
  await expect(credits).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(button('전체화면')).toBeFocused();
  await expect(credits).toBeVisible();
  await button('장면 저장').click();
  await button('장면 저장').click();
  await expect(button('즐겨찾기 1')).toBeVisible();
  await button('선택 해제').click();
  await button('시작').click();
  await openFavorite(page);
  await expect(page.getByLabel('구조 찾기')).toHaveValue('FJ3381');
  await expect(page.getByRole('slider')).toHaveValue(frame);
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
});

test('전신에서 구용어·영어로 좌우를 구분해 선택하고 확대·격리·복원한다', async ({page}) => {
  await page.goto('/anatomy/atlas');
  const search = page.getByRole('combobox', {name:'전신 구조 검색'});
  await expect(search).toBeEnabled({ timeout: 15000 });
  const menu = page.getByLabel('구조 찾기', {exact:true});
  await search.fill('대둔근');
  const options = page.getByRole('listbox').getByRole('option');
  await expect(options).toHaveCount(2);
  await options.filter({hasText:'오른쪽 큰볼기근'}).click();
  await expect(menu).toHaveValue('FJ1418');
  await page.getByRole('button',{name:'선택 구조 확대'}).click();
  const solo = page.getByRole('button',{name:'선택만 보기'});
  await solo.click();
  await expect(solo).toHaveAttribute('aria-pressed','true');
  await search.fill('left gluteus maximus');
  await search.press('Enter');
  await expect(menu).toHaveValue('FJ1418M');
  await page.getByRole('button',{name:'전체 복원'}).click();
  await expect(menu).toHaveValue('');
  await expect(page.getByLabel('부위', {exact:true})).toHaveValue('all');
});

test('지도에서 손목 두 운동을 찾고 운동과 지도를 왕복해 비교 시점과 격리를 유지한다', async ({page}) => {
  test.skip(!process.env.ANATOMY_INDEX_TEST, '두 손목 운동의 지도 색인이 있는 환경에서 실행');
  await page.goto('/anatomy/atlas');
  const search = page.getByRole('combobox',{name:'전신 구조 검색'});
  await expect(search).toBeEnabled({timeout:15000});
  await search.fill('왼쪽 짧은노쪽손목폄근');
  await search.press('Enter');
  const links = page.getByRole('region',{name:'선택한 구조가 표시되는 운동'});
  const selected = page.getByLabel('구조 찾기',{exact:true});
  await expect(links).toContainText('오른쪽 짧은노쪽손목폄근만');
  await expect(selected).toHaveValue('FJ1489M');
  await expect(links.getByRole('link')).toHaveCount(0);
  await links.getByRole('button',{name:'오른쪽 구조 선택'}).click();
  await expect(selected).toHaveValue('FJ1489');
  await expect(links.getByRole('link',{name:/손목 옆으로 기울이기/})).toBeVisible();
  await page.getByRole('button',{name:'반투명'}).click();
  await page.getByRole('button',{name:'선택만 보기'}).click();
  await links.getByRole('link',{name:/손목 굽힘과 폄/}).click();
  const select = page.getByLabel('구조 찾기',{exact:true});
  await expect(select).toHaveValue('FJ1489');
  await page.getByRole('button',{name:'두 조건 비교'}).click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
  await page.getByRole('slider').press('ArrowRight');
  await expect(page.getByRole('slider')).toHaveValue('1');
  const labels = page.getByRole('button',{name:'이름표', exact:true});
  await labels.click();
  await page.getByRole('link',{name:/전신에서 위치 보기/}).click();
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true');
  await expect(select).toHaveValue('FJ1489');
  await page.getByRole('button',{name:'운동으로 돌아가기'}).click();
  await expect(page.locator('.motion-view [data-ready=true]')).toHaveCount(2);
  await expect(page.getByRole('slider')).toHaveValue('1');
  await expect(select).toHaveValue('FJ1489');
  await expect(labels).toHaveAttribute('aria-pressed','false');
  await page.getByRole('button',{name:'상세 지도로 돌아가기'}).click();
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true');
  await expect(select).toHaveValue('FJ1489');
  await expect(page.getByRole('button',{name:'반투명'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:'선택만 보기'})).toHaveAttribute('aria-pressed','true');
});

test('추가 지도 파일 손상 시 기본 지도를 유지하고 재시도로 중간볼기근을 복원한다', async ({page}) => {
  test.setTimeout(45_000); // Base map followed by a full reload.
  await page.route('**/body-extra.glb', route => route.fulfill({body:'damaged'}), {times:1});
  await page.goto('/anatomy/atlas?structure=FJ1419');
  await expect(page.getByText(/기본 지도만 표시/)).toBeVisible({timeout:15_000});
  const menu = page.getByLabel('구조 찾기',{exact:true});
  await page.getByRole('button',{name:'전체 복원'}).click();
  await expect(menu.locator('option')).toHaveCount(270);
  await page.getByRole('button',{name:'다시 시도'}).click();
  await expect(page.locator('.atlas-canvas')).toHaveAttribute('data-ready','true',{timeout:15000});
  await expect(menu).toHaveValue('FJ1419');
  await page.getByRole('button',{name:'전체 복원'}).click();
  await expect(menu.locator('option')).toHaveCount(377);
  await menu.selectOption('FJ3204');
  await expect(menu.locator('option:checked')).toContainText('T5–T6');
  await page.getByRole('button',{name:'전체 복원'}).click();
  await page.getByLabel('척추사이원반',{exact:true}).uncheck();
  await menu.selectOption('FJ3216');
  await expect(page.getByLabel('척추사이원반',{exact:true})).toBeChecked();
});

test('지도 재시도에서 사라진 구조의 격리를 해제하고 새 선택을 존중한다', async ({page}) => {
  test.setTimeout(75_000); // Initial load, context recovery, reload and final retry.
  await page.goto('/anatomy/atlas?structure=FJ3216');
  const menu = page.getByLabel('구조 찾기',{exact:true});
  const retry = page.getByRole('button',{name:'다시 시도'});
  const partial = page.getByText(/기본 지도만 표시/);
  await expect(menu).toHaveValue('FJ3216',{timeout:15_000});
  for (const name of ['뼈','근육','힘줄·지지띠']) await page.getByRole('checkbox',{name,exact:true}).uncheck();
  await page.getByRole('button',{name:'선택만 보기'}).click();
  await page.route('**/body-extra.glb', route => route.abort(), {times:2});
  await page.locator('.atlas-canvas canvas').dispatchEvent('webglcontextlost');
  await retry.click();
  await expect(partial).toBeVisible({timeout:15_000});
  await expect(menu).toHaveValue('');
  await expect(page.locator('.atlas-selection')).toHaveCount(0);
  await expect(page.getByText(/현재 보이는 구조가 없습니다/)).toHaveCount(0);
  await expect(page.getByRole('checkbox',{name:'뼈'})).toBeChecked();
  await expect(page.getByRole('checkbox',{name:'척추사이원반'})).toHaveCount(0);
  await page.reload();
  await expect(partial).toBeVisible({timeout:15_000});
  await menu.selectOption('FJ1418');
  await retry.click();
  await expect(page.locator('.atlas-canvas[data-ready=true]')).toBeVisible({timeout:15000});
  await expect(partial).toHaveCount(0);
  await expect(menu).toHaveValue('FJ1418');
});

test('전신에서 한 근육을 반투명하게 하고 다른 구조를 개별로 숨긴 뒤 복원한다', async ({page}) => {
  await page.goto('/anatomy/atlas?structure=FJ1418');
  const menu = page.getByLabel('구조 찾기',{exact:true});
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  await expect(menu).toHaveValue('FJ1418');
  const canvas = page.locator('.atlas-canvas canvas');
  const box = (await canvas.boundingBox())!;
  // Posterior view, where the right gluteus maximus covers gluteus medius.
  const span = Math.min(box.width,box.height);
  const position = {x:box.width/2 + span*.216, y:box.height/2 - span*.16};
  await canvas.click({position});
  await expect(menu).toHaveValue('FJ1418');
  await button('반투명').click();
  await canvas.click({position});
  await expect(menu).toHaveValue('FJ1419');
  await button('이 구조 숨기기').click();
  await expect(menu).toHaveValue('');
  await expect(menu.locator('[value=FJ1419]')).toContainText('숨김');
  await expect(menu.locator('[value=FJ1418]')).toContainText('반투명');
  await menu.selectOption('FJ1419');
  await expect(menu.locator('[value=FJ1419]')).not.toContainText('숨김');
  await button('개별 표시 복원 (1)').click();
  await expect(menu.locator('[value=FJ1418]')).not.toContainText('반투명');
});

test('두 조건의 개별 숨김과 반투명을 즐겨찾기에 저장하고 재개방한다', async ({page}) => {
  test.skip(!process.env.ANATOMY_GUIDES_TEST, '스쿼트를 포함한 카탈로그에서 실행');
  await page.goto('/anatomy/studies?study=squat');
  const menu = page.getByLabel('구조 찾기',{exact:true});
  const button = (name:string) => page.getByRole('button',{name,exact:true});
  await button('두 조건 비교').click();
  const panes = page.locator('.motion-view canvas');
  await expect(panes).toHaveCount(2);
  const triangles = () => panes.evaluateAll(nodes => nodes.map(c => Number(c.getAttribute('data-triangles'))));
  await expect.poll(async () => (await triangles()).every(n => n > 0)).toBe(true);
  const before = await triangles();
  await menu.selectOption('FJ3381');
  await button('이 구조 숨기기').click();
  await expect.poll(async () => (await triangles()).every((n,i) => n > 0 && n < before[i])).toBe(true);
  await menu.selectOption('FJ3365');
  await button('반투명').click();
  await button('장면 저장').click();
  await button('전체 구조 보기').click();
  await openFavorite(page);
  await expect(menu).toHaveValue('FJ3365');
  await expect(button('반투명')).toHaveAttribute('aria-pressed','true');
  await expect(menu.locator('[value=FJ3381]')).toContainText('숨김');
  await button('개별 표시 복원 (2)').click();
  await expect.poll(triangles).toEqual(before);
  await button('이 구조 숨기기').click();
  await page.locator('.scene-questions summary').click();
  await button('두 조건이 어떻게 다른가요?').click();
  await page.getByRole('button',{name:/장면 열기 · 두 조건/}).click();
  await expect(menu.locator('[value=FJ3365]')).not.toContainText('숨김');
  await expect.poll(triangles).toEqual(before);
});

test('겉과 속 비교에서 좌우·겹침을 바꾸고 다른 부위를 검색한다', async ({page}) => {
  await page.goto('/anatomy/atlas?structure=FJ1419');
  const hit = (name:string) => page.getByRole('button',{name,exact:true}).click();
  const depth = page.getByLabel('근육 깊이',{exact:true});
  await hit('볼기 뒤 겉과 속 비교');
  await expect(depth).toHaveValue('buttock');
  const caption = page.locator('.depth-caption');
  await expect(caption).toContainText('속오른쪽 중간볼기근');
  await hit('겉만');
  await expect(caption).toContainText('겉오른쪽 큰볼기근');
  await hit('왼쪽');
  await hit('속만');
  await expect(caption).toContainText('속왼쪽 중간볼기근');
  await hit('주변 구조 보기');
  await expect(page.getByLabel('구조 찾기',{exact:true})).toHaveValue('FJ1419M');
  await hit('볼기 옆 겉과 속 비교');
  await expect(caption).toContainText('겉왼쪽 중간볼기근');
  await depth.selectOption('neck-side');
  await hit('겉만');
  await expect(caption).toContainText('겉왼쪽 목빗근');
  const input = page.getByRole('combobox',{name:'전신 구조 검색'});
  await input.fill('오른쪽 대퇴골');
  await input.press('Enter');
  await expect(depth).toHaveValue('');
  await expect(page.getByLabel('구조 찾기',{exact:true})).toHaveValue('FJ3365');
});

test('지도와 운동에서 같은 근육의 부착과 기능을 확인하고 저장한 설명을 복원한다', async ({page}) => {
  test.skip(!process.env.ANATOMY_INDEX_TEST, '구조 색인이 있는 손목 운동 필요');
  await page.goto('/anatomy/atlas?structure=FJ1489');
  const card = page.locator('.muscle-attachment');
  await card.locator('summary').click();
  await expect(card.locator('dd')).toHaveCount(3);
  await expect(card.locator('dd').nth(1)).toContainText('셋째 손허리뼈');
  const details = await card.locator('dl').innerText();
  await page.locator('.surface-exercises').getByRole('link',{name:/손목 굽힘과 폄/}).click();
  await card.locator('summary').click();
  await expect(card.locator('dl')).toHaveText(details,{useInnerText:true});
  await expect(card.getByRole('link')).toHaveAttribute('href',/extensor-carpi-radialis-brevis$/);
  await page.getByRole('button',{name:'장면 저장'}).click();
  await openFavorite(page);
  await card.locator('summary').click();
  await expect(card.locator('dl')).toHaveText(details,{useInnerText:true});
  await page.getByLabel('구조 찾기',{exact:true}).selectOption('FJ3349');
  await expect(card).toHaveCount(0);
});
