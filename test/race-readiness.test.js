'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.join(__dirname, '..');

test('real racer preparation: cold loading, retry, first-frame failure and same-winner recovery', { skip: !process.env.YEP_PLAYWRIGHT_MODULE, timeout: 120000 }, async t => {
  const { chromium } = require(process.env.YEP_PLAYWRIGHT_MODULE);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.join(ROOT, url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
    try {
      const ext = path.extname(file);
      res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' })[ext] || 'application/octet-stream');
      res.end(fs.readFileSync(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const watchdog = setTimeout(() => { browser.close().catch(() => {}); server.closeAllConnections(); server.close(); }, 115000);
  watchdog.unref();
  t.after(async () => { clearTimeout(watchdog); await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const field = ['101', '102', '103', '104', '105', '106', '107', '108'];
  const tier = { id: 'g', name: 'Giải thử', item: 'Quà thử', count: 5, art: 'gift', color: '#a98bff' };
  const attendees = field.map((code, i) => ({ id: 'a' + i, code, name: 'Khách thử ' + i, dept: 'FIFA', type: 'FIFA' }));
  const winner = { id: 'w1', attendeeId: 'a5', code: '106', name: 'Khách thử 5', type: 'FIFA', dept: 'FIFA' };
  const settings = { visualPreset: 'official', eventName: 'IPS Year End Party 2026', raceSeconds: 5, prizes: [tier], performances: [], votes: {} };
  for (const scenario of ['slow', 'failed-retry', 'render-exception']) {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1100 }, reducedMotion: scenario === 'render-exception' ? 'no-preference' : 'reduce' });
    const page = await context.newPage();
    let holdAssets = true, failed = false, draws = 0;
    const held = [], writes = [], errors = [], resources = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/admin/api/**', route => {
      const url = new URL(route.request().url()).pathname;
      let body = {};
      if (url.endsWith('/session')) body = { admin: true, configured: true };
      if (url.endsWith('/data')) body = { settings, attendees, winners: [], audit: [] };
      if (url.endsWith('/draw')) { draws++; body = { winner, tier, field, wall: field, waitMs: 60000 }; }
      if (url.endsWith('/winner')) writes.push(route.request().postDataJSON());
      return route.fulfill({ json: body });
    });
    await page.route('**/api/stream', route => route.fulfill({ contentType: 'text/event-stream', body: '' }));
    await page.route('**/images/runners/*.webp', route => {
      if (scenario === 'failed-retry' && !failed) { failed = true; return route.fulfill({ status: 503, body: 'Controlled asset failure' }); }
      if (holdAssets) { held.push(route); return; }
      return route.continue();
    });
    await page.addInitScript(() => {
      let value;
      Object.defineProperty(window, 'YEPStage', { configurable: true, get: () => value, set: x => {
        value = x; const create = x.race;
        x.race = function (...args) { return window.__race = create.apply(this, args); };
      } });
    });
    await page.goto('http://127.0.0.1:' + server.address().port + '/admin/#draw');
    await page.waitForFunction(() => window.__race);
    await page.waitForFunction(() => document.querySelector('#drawLoad'));
    await page.evaluate(() => { window.resourceSnapshots = []; __race.onResources(s => resourceSnapshots.push(s)); });
    // An incomplete asset set must gate the renderer as well as both dashboard entry points.
    assert.equal(await page.locator('#goBtn').isDisabled(), true);
    assert.match(await page.evaluate(() => __race.run(['101'], '101').catch(e => e.message)), /chưa sẵn sàng/);
    assert.match(await page.evaluate(() => __race.qualify(['101'], ['101']).catch(e => e.message)), /chưa sẵn sàng/);
    await page.keyboard.press('Space');
    await page.locator('#goBtn').evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    assert.equal(draws, 0);
    const geometry = await page.evaluate(() => ({ stage: document.querySelector('#stageBox').getBoundingClientRect().bottom, loading: document.querySelector('#drawLoad').getBoundingClientRect().top }));
    assert.ok(geometry.loading >= geometry.stage, 'loading feedback sits below the stage');
    holdAssets = false;
    for (const route of held) await route.continue();
    if (scenario === 'failed-retry') {
      await page.locator('#drawRetry:not([hidden])').waitFor();
      assert.equal(await page.locator('#goBtn').isDisabled(), true);
      await page.locator('#drawRetry').click();
    }
    await page.waitForFunction(() => __race.resourceState().state === 'ready', null, { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('#goBtn').disabled);
    assert.deepEqual(await page.evaluate(() => ({ count: __race.resourceState().completed, progress: __race.resourceState().progress })), { count: 8, progress: 100 });
    resources.push(...await page.evaluate(() => resourceSnapshots));
    assert.ok(resources.filter(s => s.state !== 'ready').every(s => s.progress < 100), '100% requires all frames and warm-up, not just downloads');
    if (scenario === 'render-exception') {
      await page.evaluate(() => {
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        let once = true;
        CanvasRenderingContext2D.prototype.drawImage = function (...args) {
          if (once && document.querySelector('.stage.race-running')) { once = false; throw Error('Controlled first-frame error'); }
          return draw.apply(this, args);
        };
      });
      await page.locator('#goBtn').click();
      await page.waitForFunction(() => __race.waiting());
      await page.locator('#goBtn').click();
      await page.locator('#drawRecover:not([hidden])').waitFor();
      assert.equal(await page.evaluate(() => __race.busy()), false);
      assert.equal(draws, 1);
      assert.deepEqual(writes, []);
      await page.locator('#drawRecover').click();
      await page.locator('.reveal .n').waitFor();
      assert.equal(await page.locator('.reveal .n').textContent(), '106');
      assert.equal(await page.locator('.reveal [data-a=absent]').isDisabled(), true);
      await page.getByRole('button', { name: 'Trao giải', exact: true }).click();
      await page.waitForFunction(() => !__race.busy());
      assert.equal(draws, 1, 'recovery never draws a different winner');
      assert.deepEqual(writes, [{ id: 'w1', status: 'called' }, { id: 'w1', status: 'won' }]);
    }
    assert.deepEqual(errors, [], scenario + ': no unhandled asynchronous failure');
    await context.close();
  }
});

test('race watchdog and abort reject pending animation without inventing a result', { skip: !process.env.YEP_PLAYWRIGHT_MODULE, timeout: 45000 }, async t => {
  const { chromium } = require(process.env.YEP_PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('http://127.0.0.1/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<meta charset="utf-8"><div id="stage"></div><script src="/js/qrcode.js"></script><script src="/js/yep-common.js"></script><script src="/js/stage.js"></script>' });
    return route.fulfill({ path: path.join(ROOT, url.pathname) });
  });
  await page.goto('http://127.0.0.1/');
  await page.evaluate(async () => { window.race = YEPStage.race(document.querySelector('#stage')); race.idle(['101']); await race.prepare(); });
  await page.clock.install();
  await page.evaluate(() => {
    window.nativeRAF = requestAnimationFrame;
    window.requestAnimationFrame = () => 0; // A callback that never arrives.
    window.settled = '';
    race.run(['101'], '101', 100).then(() => settled = 'resolved', e => settled = e.message);
  });
  await page.clock.fastForward(10000);
  assert.match(await page.evaluate(() => settled), /quá thời gian/);
  assert.equal(await page.evaluate(() => race.busy()), false);
  await page.evaluate(() => {
    window.settled = '';
    race.qualify(['101'], ['101'], 100).then(() => settled = 'resolved', e => settled = e.message);
  });
  await page.clock.fastForward(6000);
  assert.match(await page.evaluate(() => settled), /bị gián đoạn/);
  await page.evaluate(() => {
    window.requestAnimationFrame = nativeRAF;
    window.settled = '';
    race.run(['101'], '101', 500).then(() => settled = 'resolved', e => settled = e.message);
    race.abort();
  });
  assert.match(await page.evaluate(() => settled), /Đã dừng/);
  assert.equal(await page.evaluate(() => race.busy()), false);
  assert.deepEqual(errors, []);
});
