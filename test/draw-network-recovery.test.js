'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');

test('API timeouts retain the draw key across reload and retry an award without a new draw', { skip: !process.env.YEP_PLAYWRIGHT_MODULE, timeout: 45000 }, async t => {
  const { chromium } = require(process.env.YEP_PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const winner = { id: 'w1', code: '106', name: 'Khách thử', attendeeId: 'a1', tier: 'p1', dept: 'FIFA' };
  const tier = { id: 'p1', name: 'Giải thử', item: 'Quà', count: 5 };
  const data = { settings: { prizes: [tier], performances: [], raceSeconds: 5 }, attendees: [{ id: 'a1', code: '106' }], winners: [], audit: [] };
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('http://127.0.0.1/**', route => {
    const u = new URL(route.request().url());
    if (u.pathname === '/admin/api/session') return route.fulfill({ json: { admin: true } });
    if (u.pathname === '/admin/api/data') return route.fulfill({ json: data });
    if (u.pathname === '/api/stream') return route.fulfill({ contentType: 'text/event-stream', body: '' });
    if (u.pathname === '/js/stage.js') return route.fulfill({ contentType: 'text/javascript', body: `
      window.YEPStage={fit(){},race(el){let phase='';return {resourceState:()=>({state:'ready',completed:8,total:8,progress:100}),prepare:()=>Promise.resolve(),onResources(fn){fn({state:'ready',completed:8,total:8,progress:100});return()=>{}},busy:()=>phase==='reveal',phase:()=>phase,waiting:()=>false,waitingWinner:()=>true,idle(){},setTier(){},abort(){phase=''},dispose(){},qualify(){throw Error('Recovery must not animate or redraw')},reveal(w){phase='reveal';window.reveals=(window.reveals||0)+1;el.innerHTML='<div class="reveal"><b class="n">'+w.code+'</b><button id="award">Trao giải</button></div>';return new Promise(resolve=>el.querySelector('button').onclick=()=>{phase='';el.innerHTML='';resolve('ok')})}}}};` });
    return route.fulfill({ path: path.join(ROOT, u.pathname + (u.pathname.endsWith('/') ? 'index.html' : '')) }).catch(() => route.fulfill({ status: 404, body: '' }));
  });
  await page.addInitScript(({ winner, tier }) => {
    const original = window.fetch;
    window.fetch = function (url, options) {
      if (url === '/admin/api/draw') {
        const body = JSON.parse(options.body);
        const log = JSON.parse(sessionStorage.getItem('test.drawKeys') || '[]');
        log.push(body.requestId); sessionStorage.setItem('test.drawKeys', JSON.stringify(log));
        if (log.length === 1) return new Promise(() => {}); // Server saved the winner, response/body never arrives.
        return Promise.resolve(new Response(JSON.stringify({ winner, tier, field: ['106'], wall: ['106'], waitMs: 60000, replayed: true }), { headers: { 'Content-Type': 'application/json' } }));
      }
      if (url === '/admin/api/winner') {
        const body = JSON.parse(options.body);
        const log = JSON.parse(sessionStorage.getItem('test.writes') || '[]');
        log.push(body); sessionStorage.setItem('test.writes', JSON.stringify(log));
        if (body.status === 'won' && log.filter(x => x.status === 'won').length === 1) return new Promise(() => {});
        return Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
      }
      return original.apply(this, arguments);
    };
  }, { winner, tier });
  await page.goto('http://127.0.0.1/admin/#draw');
  await page.waitForFunction(() => document.querySelector('#goBtn') && !document.querySelector('#goBtn').disabled);
  await page.clock.install();
  await page.locator('#goBtn').click();
  await page.waitForFunction(() => sessionStorage.getItem('test.drawKeys'));
  await page.clock.fastForward(21000);
  await page.locator('#drawRecover:not([hidden])').waitFor();
  assert.match(await page.locator('#drawLoadText').textContent(), /Chưa nhận được kết quả/);
  assert.equal(await page.locator('#goBtn').isDisabled(), true);
  await page.reload();
  await page.locator('#drawRecover:not([hidden])').waitFor();
  assert.equal(await page.locator('#goBtn').isDisabled(), true, 'reload cannot abandon an uncertain server result');
  await page.locator('#drawRecover').click();
  await page.locator('#award').waitFor();
  assert.equal(await page.locator('.reveal .n').textContent(), '106');
  const keys = await page.evaluate(() => JSON.parse(sessionStorage.getItem('test.drawKeys')));
  assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]); assert.match(keys[0], /^[a-f0-9]{32}$/);
  await page.locator('#award').click();
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('test.writes')).some(x => x.status === 'won'));
  await page.clock.fastForward(21000);
  await page.locator('#drawRecover:not([hidden])').waitFor();
  await page.locator('#drawRecover').click();
  await page.waitForFunction(() => !sessionStorage.getItem('yep.drawAttempt'));
  assert.equal(await page.evaluate(() => reveals), 1, 'uncertain award retries the same action, never a new call-up or draw');
  assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('test.writes'))), [{ id: 'w1', status: 'called' }, { id: 'w1', status: 'won' }, { id: 'w1', status: 'won' }]);
  assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('test.drawKeys')).length), 2);
  assert.deepEqual(errors, []);
});
