// Serve only the verified output over loopback. No API, proxy or directory listing.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';

const filesOnly = process.argv.length === 4 && process.argv[3] === '--files-only';
assert(process.argv.length === 3 || filesOnly, 'Supply one demo build directory and optionally --files-only.');
const root = resolve(process.argv[2]);
const site = join(root, 'site');
const inventory = JSON.parse(readFileSync(join(root, 'inventory.json')));
assert.equal(realpathSync(site), site);
const files = new Map();
for (const entry of readdirSync(site, { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue;
  assert(entry.isFile());
  const path = join(entry.parentPath, entry.name);
  const name = relative(site, path).replaceAll('\\', '/');
  const data = readFileSync(path);
  const record = inventory.find(item => item.name === name);
  assert(record && data.length === record.bytes && createHash('sha256').update(data).digest('hex') === record.sha256);
  files.set('/' + name, data);
}
assert.equal(files.size, inventory.length);
for (const [name,data] of files) {
  assert(!/^\/assets\/(FullBodyPlayer|squat|deadlift|benchPress|pullUp|scapularPullUp|hangingKneeRaise|hangingLegRaise)-/.test(name), 'Full-body movement chunk in restricted build');
  if (name.endsWith('.js')) assert(!['스쿼트 깊이 조절','데드리프트','벤치프레스','풀업','행잉 니 레이즈','행잉 레그 레이즈'].some(text=>data.includes(text)), 'Full-body rig in restricted build');
}
const catalog = '/movement/catalog.json';
const wrist = files.has(catalog);
const reference = JSON.parse(readFileSync(new URL('static-files.json', import.meta.url)));
const allowed = new Set(['/index.html', '/third-party-licenses.txt', '/licenses.html',
  '/anatomy/body.glb', '/anatomy/body-extra.glb', '/anatomy/manifest.json']);
for (const { mesh } of JSON.parse(files.get('/anatomy/manifest.json')).structures) allowed.add('/anatomy/' + mesh);
for (const name of allowed) {
  assert(files.has(name));
  if (name.slice(1) in reference)
    assert.equal(createHash('sha256').update(files.get(name)).digest('hex'), reference[name.slice(1)]);
}
if (wrist) {
  const index = JSON.parse(files.get(catalog));
  assert.deepEqual(Object.keys(index).sort(), ['studies', 'version']);
  assert.deepEqual(index.studies.map(s => s.id), ['wrist-motion']);
  allowed.add(catalog);
  for (const clip of index.studies[0].clips) {
    const path = '/movement/' + clip.manifest;
    allowed.add(path);
    for (const name of ['mesh.json', 'motion.bin', ...[0,1,2,3,4].map(i => 'phase-' + i + '.jpg')])
      allowed.add(path.slice(0, path.lastIndexOf('/') + 1) + name);
  }
}
for (const name of files.keys()) assert(allowed.has(name) || /^\/assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(name));
for (const name of allowed) assert(files.has(name));

if (filesOnly) {
  console.log('Demo files OK');
  process.exit(0);
}
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json', '.jpg':'image/jpeg' };
const pages = new Set(['/', '/anatomy', '/anatomy/studies', '/anatomy/atlas']);
let fail, invalid = 0;
const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  const name = pages.has(path) ? '/index.html' : path;
  const data = files.get(name);
  if (req.headers.host !== serverHost || req.headers.cookie || req.headers.authorization || req.method !== 'GET' || !data) {
    invalid++;
    res.writeHead(404).end();
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', mime[extname(name)] || 'application/octet-stream');
  if (fail === name) {
    fail = undefined;
    res.end('corrupt');
  } else res.end(data);
});
await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
const serverHost = '127.0.0.1:' + server.address().port;
const origin = 'http://' + serverHost;
let browser;
try {
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [width, height, motions] of [[1280,900,['pull-up','bench-press']], [820,1100,['scapular-pull-up','squat']], [390,844,['hanging-knee-raise','hanging-leg-raise','deadlift']]]) {
    const context = await browser.newContext({ viewport:{ width, height }, hasTouch:width < 1000, serviceWorkers:'block' });
    await context.exposeBinding('reportViolation', () => invalid++);
    await context.addInitScript(() => addEventListener('securitypolicyviolation', () => window.reportViolation()));
    await context.routeWebSocket('**/*', socket => { invalid++; socket.close(); });
    await context.route('**/*', route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin || req.method() !== 'GET' || req.postData() || req.headers().cookie ||
          (!pages.has(url.pathname) && !files.has(url.pathname)) ||
          !['', ...motions.map(id=>'?motion='+id), '?view=search', '?study=wrist-motion', '?area=calf'].includes(url.search) ||
          /demo-probe|item=/.test(req.headers().referer ?? '')) {
        invalid++;
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', () => invalid++);
    page.setDefaultTimeout(15000);
    const button = name => page.getByRole('button', { name, exact: true });
    const hit = name => width < 1000 ? button(name).tap() : button(name).click();
    const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const ready = page.locator('[data-testid="anatomy-viewer"][data-ready="true"]');
    for (const motion of motions) {
      await page.goto(origin + '/?motion='+motion);
      await expect(page.getByRole('heading',{level:1})).toHaveText('운동해부학 랩');
      await page.locator('.atlas-canvas[data-ready=true]').waitFor();
    }
    await fits();
    await page.screenshot({ path: join(root, 'home-' + width + '.png') });
    await hit('더 보기');
    await expect(page.getByRole('dialog').locator('a[href*="area=calf"]')).toHaveCount(0);
    fail = '/anatomy/manifest.json';
    await page.goto(origin + '/anatomy?area=calf');
    await hit('자산 다시 시도');
    await ready.waitFor();
    await hit('정적 장면 저장');
    await hit('저장 장면 다시 열기');
    await page.getByText(/저장한 버전의 정적 장면/).waitFor();
    await fits();
    fail = '/anatomy/body.glb';
    await page.goto(origin + '/anatomy/atlas');
    await hit('자료 다시 시도');
    await page.locator('.atlas-canvas[data-ready=true]').waitFor();
    await fits();
    if (wrist) {
      await page.goto(origin);
      await page.locator('.atlas-canvas[data-ready=true]').waitFor();
      assert.equal(await button('오른쪽 손목 움직이기').count(),0);
      await hit('구조 목록');
      await page.getByRole('searchbox',{name:'구조 이름 검색'}).fill('오른쪽 손배뼈');
      await page.locator('.body-list button').first().click();
      await button('오른쪽 손목 움직이기').waitFor();
      await hit('전신으로');
      const search = page.getByRole('searchbox', { name:'운동·부위 검색' });
      await search.fill('demo-probe');
      fail = catalog;
      await search.press('Enter');
      await hit('목록 다시 불러오기');
      await page.getByText(/일치하는 항목이 없습니다/).waitFor();
      await expect(search).toHaveValue('demo-probe');
      assert(!page.url().includes('demo-probe'));
      await search.fill('손목');
      await page.locator('.exercise-preview img').waitFor();
      await fits();
      await page.locator('.motion-directory a').click();
      await ready.waitFor();
      fail = '/movement/catalog-clips/3-1/motion.bin';
      await hit('두 조건 비교');
      await hit('다른 조건 다시 불러오기');
      await expect(ready).toHaveCount(2, { timeout:15000 });
      const slider = page.getByRole('slider', { name:'재생 위치' });
      await hit('재생');
      await expect(slider).not.toHaveValue('0');
      await hit('정지');
      await slider.fill('0');
      if (width === 1280) {
        await hit('재생');
        await expect(slider).toHaveValue('120', { timeout:20000 });
      }
      await slider.fill('48');
      await hit('옆');
      const selection = page.getByLabel('구조 찾기', { exact:true });
      await selection.selectOption('FJ1490');
      const stage = page.locator('.motion-viewers');
      await hit('비스듬히');
      await hit('관절 확대');
      await stage.screenshot({ path: join(root, 'compare-' + width + '.png') });
      const canvas = stage.locator('canvas').first();
      await canvas.scrollIntoViewIfNeeded();
      const box = await canvas.boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 30, y - 12, { steps:5 });
      await page.mouse.up();
      await page.mouse.wheel(0, -80);
      await fits();
      await hit('장면 저장');
      await hit('즐겨찾기 1');
      await page.locator('.favorite-list[open] a').click();
      await expect(page).toHaveURL(/#local\?/);
      await expect(ready).toHaveCount(2, { timeout:15000 });
      await expect(selection).toHaveValue('FJ1490');
      await expect(slider).toHaveValue('48');
      await fits();
      // Choosing the current favorite again must undo subsequent edits.
      await slider.fill('0');
      await hit('즐겨찾기 1');
      await page.locator('.favorite-list[open] a').click();
      await expect(page.locator('.favorite-list[open]')).toHaveCount(0);
      await expect(slider).toHaveValue('48', { timeout:15000 });
      // An unavailable edition must not silently load a newer pose.
      await page.evaluate(() => {
        const key = 'movement-anatomy.classes.v1';
        const library = JSON.parse(localStorage.getItem(key));
        library.entries[0].scene.content = 'unavailable-edition';
        localStorage.setItem(key, JSON.stringify(library));
      });
      await page.reload();
      await page.getByText(/저장한 운동과 버전이 현재 장면과 다릅니다/).waitFor();
      assert(await page.evaluate(() => localStorage.getItem('movement-anatomy.classes.v1').includes('unavailable-edition')));
    }
    await context.close();
    assert(!fail && invalid === 0, 'Unexpected request, policy violation or application error');
    console.log('Demo OK', width, wrist ? 'wrist' : 'atlas');
  }
} finally {
  await browser?.close();
  server.close();
}
