// Exercise the actual build without a server, network access or a user profile.
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = new URL('./dist/', import.meta.url);
const reference = JSON.parse(readFileSync(new URL('./static-files.json', import.meta.url)));
const additionalRigs = new Map([['deadlift','데드리프트'],['benchPress','벤치프레스'],['pullUp','풀업'],['scapularPullUp','견갑 풀업'],
  ['hangingKneeRaise','행잉 니 레이즈'],['hangingLegRaise','행잉 레그 레이즈']]);
const allowed = new Set();
for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  assert(!entry.isSymbolicLink(), 'Symbolic link in build');
  if (entry.isDirectory()) continue;
  const name = relative(fileURLToPath(root), entry.parentPath).split('\\').filter(Boolean).concat(entry.name).join('/');
  if (Object.hasOwn(reference, name)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(name, root))).digest('hex'), reference[name]);
  } else {
    assert(['index.html', 'third-party-licenses.txt'].includes(name) || /^assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(name),
      'Unexpected output in static build');
    if (name.endsWith('.js')) {
      assert(!/\/v1\/|VITE_|127\.0\.0\.1|localhost|sourceMappingURL=/.test(readFileSync(new URL(name, root), 'utf8')),
        'Static bundle includes a local API or configuration');
    }
  }
  allowed.add('/' + name);
}
for (const file of [...Object.keys(reference), 'index.html', 'third-party-licenses.txt']) {
  assert(allowed.has('/' + file), 'Incomplete static build');
}

const mode = process.argv[2];
assert(process.argv.length <= 3 && [undefined, '--files-only', '--desktop', '--touch'].includes(mode),
  'Expected no option, --files-only, --desktop or --touch');
if (mode === '--files-only') {
  console.log('Static files OK');
  process.exit(0);
}
const viewports = [[1280, 900], [820, 1100], [390, 844]].filter(([width]) =>
  !mode || (width < 1000 ? mode === '--touch' : mode === '--desktop'));
assert(viewports.length > 0);
const origin = 'https://viewer.invalid';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const [width, height] of viewports) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000, serviceWorkers: 'block' });
    let blocked = 0;
    let failed = false;
    await context.exposeBinding('reportPolicyViolation', () => { blocked++; });
    await context.addInitScript(() => {
      window.addEventListener('securitypolicyviolation', () => window.reportPolicyViolation());
    });
    await context.routeWebSocket('**/*', socket => { blocked++; socket.close(); });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      const file = request.isNavigationRequest() ? '/index.html' : url.pathname;
      if (url.origin !== origin || request.method() !== 'GET' || url.pathname.startsWith('/v1') || !allowed.has(file)) {
        blocked++;
        return route.abort();
      }
      if (file === '/anatomy/calf-start.bin' && !failed) {
        failed = true;
        return route.abort();
      }
      return route.fulfill({ path: fileURLToPath(new URL(file.slice(1), root)) });
    });
    const page = await context.newPage();
    const loadedRigs = new Set();
    page.on('request', request => {
      const match = new URL(request.url()).pathname.match(/^\/assets\/([\w-]+)-[\w-]{8}\.js$/);
      if (match && (match[1]==='squat' || additionalRigs.has(match[1]))) loadedRigs.add(match[1]);
    });
    page.on('pageerror', () => blocked++);
    const button = name => page.getByRole('button', { name });
    await page.goto(origin + '/');
    await page.locator('.atlas-canvas[data-ready="true"]').waitFor();
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), '운동해부학 랩');
    assert.equal(await page.locator('footer a[href*="motion="]').count(),0);
    await page.getByRole('searchbox').fill('스쿼');
    assert.equal(loadedRigs.size,0,'The home screen eagerly loaded a movement rig');
    await page.getByRole('list',{name:'운동 검색 결과'}).getByRole('link',{name:/스쿼트/}).click();
    await button('최저점').click();
    assert.deepEqual([...loadedRigs],['squat']);
    assert.equal(await page.getByLabel('스쿼트 재생 위치').inputValue(), '500');
    await page.getByRole('link',{name:'전신 탐색으로'}).click();
    await button('더 보기').click();
    assert.equal(await page.getByRole('dialog').locator('a[href="/"]').count(), 0);
    assert.equal(await page.getByRole('dialog').locator('a[href*="area=calf"]').count(), 0);
    await page.getByRole('link',{name:'상세 지도 열기'}).click();
    await page.getByLabel('구조 찾기',{exact:true}).selectOption('FJ1405');
    await page.getByRole('link',{name:'뒤꿈치 들기 시작 자세로 보기'}).click();
    await button('자산 다시 시도').click();
    await page.locator('[data-testid="anatomy-viewer"][data-ready="true"]').waitFor();
    await button('정적 장면 저장').click();
    await button('저장 장면 다시 열기').click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const [rig,label] of additionalRigs) {
      await page.goto(origin + '/anatomy/studies');
      await page.getByRole('link',{name:'전신 스쿼트'}).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert(!loadedRigs.has(rig), 'Unexpected early load of ' + rig);
      const entry = page.getByRole('link',{name:'전신 '+label,exact:true});
      if (width < 1000) await entry.tap();
      else await entry.click();
      const slider = page.getByLabel(label+' 재생 위치',{exact:true});
      await slider.press('End');
      assert.equal(await slider.inputValue(),'1000');
      assert(loadedRigs.has(rig));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    for (const path of ['/anatomy/atlas', '/unknown']) {
      await page.goto(origin + path);
      await page.locator('.atlas-canvas[data-ready="true"]').waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert(failed && blocked === 0, 'Unexpected request or application error');
    await context.close();
    console.log('Static viewer OK', width);
  }
} finally {
  await browser.close();
}
