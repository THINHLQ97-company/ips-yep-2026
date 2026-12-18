'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.join(__dirname, '..');
test('admin draw gates resources and recovers the persisted winner', { skip: !process.env.YEP_PLAYWRIGHT_MODULE, timeout: 60000 }, async t => {
  const { chromium } = require(process.env.YEP_PLAYWRIGHT_MODULE);
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, req.url.split('?')[0] === '/admin/' ? 'admin/index.html' : req.url.split('?')[0]);
    try { res.setHeader('Content-Type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/css'); res.end(fs.readFileSync(f)); } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const watchdog = setTimeout(() => { browser.close().catch(() => {}); server.closeAllConnections(); server.close(); }, 55000); watchdog.unref();
  t.after(async () => { clearTimeout(watchdog); await browser.close(); server.closeAllConnections(); await new Promise(r => server.close(r)); });
  const page = await browser.newPage();
  const pageErrors = []; page.on('pageerror', e => pageErrors.push(e.message));
  let draws = 0; const statuses = [];
  const prize = { id: 'p1', name: 'Giải nhất', item: 'Quà', count: 1, color: '#ffc928' };
  const winner = { id: 'w1', attendeeId: 'a1', code: '001', name: 'Khách một', tier: 'p1', dept: 'IPS' };
  const data = { settings: { prizes: [prize], raceSeconds: 5, performances: [] }, attendees: [{ id: 'a1', code: '001', name: 'Khách một' }], winners: [], audit: [] };
  await page.route('**/admin/api/**', async route => {
    const url = new URL(route.request().url()).pathname; let body = {};
    if (url.endsWith('/session')) body = { admin: true };
    if (url.endsWith('/data')) body = data;
    if (url.endsWith('/draw')) { draws++; body = { winner, tier: prize, field: ['001'], waitMs: 60000 }; }
    if (url.endsWith('/winner')) { const b = route.request().postDataJSON(); statuses.push(b); if (b.status === 'won') data.winners = [{ ...winner, status: 'won' }]; }
    await route.fulfill({ json: body });
  });
  await page.route('**/js/stage.js', route => route.fulfill({ contentType: 'text/javascript', body: `
    window.instances=[]; window.YEPStage={fit(){},race(el){
      let state={state:'loading',completed:0,total:8,progress:0,message:''}, listeners=[], phase='', busy=false, waiting=false, nextResolve, prepareResolve, prepareReject;
      const r={resourceState:()=>state,onResources(fn){listeners.push(fn);r.lastCallback=fn;fn(state);return ()=>{r.unsubscribed=true;listeners=listeners.filter(x=>x!==fn)}},
        emit(s){state={...state,...s};listeners.forEach(fn=>fn(state));if(state.state==='ready' && prepareResolve)prepareResolve();if(state.state==='error' && prepareReject)prepareReject(Error('assets'))}, prepare(retry){r.retries=(r.retries||0)+!!retry;if(retry)r.emit({state:'loading',completed:0,progress:0});if(state.state==='ready')return Promise.resolve();if(state.state==='error')return Promise.reject(Error('assets'));return new Promise((resolve,reject)=>{prepareResolve=resolve;prepareReject=reject})},
        busy:()=>busy,phase:()=>phase,waiting:()=>waiting,waitingWinner:()=>phase==='reveal',setTier(){},idle(){},
        qualify(){busy=true;waiting=true;return new Promise(resolve=>nextResolve=resolve)},next(){waiting=false;nextResolve()},
        run(){return Promise.reject(Error('RAF stalled'))},abort(){busy=false;waiting=false;phase=''},
        reveal(w,t,a,sec){window.revealed={w,sec};phase='reveal';busy=true;el.innerHTML='<button id="award">Trao giải '+w.code+'</button>';return new Promise(resolve=>{el.querySelector('button').onclick=()=>{phase='';busy=false;resolve('ok')}})},endCall(){}}
      ;instances.push(r);return r;
    }};` }));
  // Keep the fixture entirely local; no SSE or font CDN is needed.
  await page.route('**/api/stream', route => route.fulfill({ contentType: 'text/event-stream', body: '' }));
  await page.route('https://**', route => route.abort());
  await page.goto('http://127.0.0.1:' + server.address().port + '/admin/#draw');
  await page.waitForSelector('#drawLoad');
  const disabled = () => page.locator('#goBtn').isDisabled();
  assert.equal(await disabled(), true);
  await page.evaluate(() => { document.querySelector('#goBtn').dispatchEvent(new Event('click')); document.dispatchEvent(new KeyboardEvent('keydown', {code:'Space'})); });
  assert.equal(draws, 0);
  await page.evaluate(() => instances.at(-1).emit({completed:3,progress:37.5}));
  assert.match(await page.locator('#drawLoadText').textContent(), /3\/8/);
  assert.equal(await page.locator('#drawProgress').getAttribute('value'), '37.5');
  await page.evaluate(() => instances.at(-1).emit({state:'error',message:'decode failed'}));
  assert.equal(await page.locator('#drawRetry').isVisible(), true);
  await page.locator('#drawRetry').click();
  await page.waitForFunction(() => instances.at(-1).retries === 1);
  assert.equal(await disabled(), true);
  await page.evaluate(() => instances.at(-1).emit({state:'ready',completed:8,progress:100}));
  await page.waitForFunction(() => !document.querySelector('#goBtn').disabled);
  assert.equal(draws, 0, 'retry completion does not autostart');
  // Unsubscribe and ignore callbacks belonging to a departed view.
  await page.evaluate(() => { window.old=instances.at(-1);window.oldListener=old.lastCallback; });
  await page.locator('[data-tab="prizes"]').click();
  assert.equal(await page.evaluate(() => old.unsubscribed), true);
  await page.locator('[data-tab="draw"]').click();
  await page.evaluate(() => oldListener({state:'ready',completed:8,total:8,progress:100}));
  assert.equal(await disabled(), true);
  await page.evaluate(() => instances.at(-1).emit({state:'ready',completed:8,progress:100}));
  assert.equal(await disabled(), false);
  assert.match(await page.locator('#drawLoadText').textContent(), /8\/8/);
  await page.evaluate(() => { const b=document.querySelector('#goBtn'); b.dispatchEvent(new Event('click'));b.dispatchEvent(new Event('click'));document.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'})); });
  await page.waitForFunction(() => instances.at(-1).waiting());
  assert.equal(draws, 1);
  await page.evaluate(() => instances.at(-1).emit({state:'loading',completed:4,progress:50}));
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => instances.at(-1).waiting()), true);
  await page.evaluate(() => instances.at(-1).emit({state:'ready',completed:8,progress:100}));
  await page.locator('#goBtn').click();
  await page.waitForSelector('#drawRecover:not([hidden])');
  assert.equal(draws, 1); assert.deepEqual(statuses, []);
  assert.match(await page.locator('#drawLoadText').textContent(), /Kết quả đã được lưu/);
  // Announcement can recover without replaying or loading animation assets.
  await page.evaluate(() => instances.at(-1).emit({state:'error',message:'lost assets'}));
  await page.evaluate(() => { const b=document.querySelector('#drawRecover');b.dispatchEvent(new Event('click'));b.dispatchEvent(new Event('click')); });
  await page.waitForSelector('#award');
  assert.deepEqual(await page.evaluate(() => revealed), { w: winner, sec: 60 });
  assert.deepEqual(statuses, [{id:'w1',status:'called'}]);
  await page.locator('#award').click();
  await page.waitForFunction(() => !document.querySelector('#drawRecover') || document.querySelector('#drawRecover').hidden);
  assert.equal(draws, 1); assert.deepEqual(statuses, [{id:'w1',status:'called'},{id:'w1',status:'won'}]);
  await page.evaluate(() => instances.at(-1).emit({state:'ready',completed:8,progress:100}));
  assert.equal(await disabled(), true, 'exhausted prize and pool stay disabled');
  assert.equal(await page.locator('#drawRecover').isHidden(), true);
  data.winners = []; data.attendees = [];
  await page.reload(); await page.waitForSelector('#drawLoad');
  await page.evaluate(() => instances.at(-1).emit({state:'ready',completed:8,progress:100}));
  assert.equal(await disabled(), true, 'empty pool remains disabled');
  data.attendees = [{id:'a1',code:'001'}]; data.settings.prizes = [];
  await page.reload(); await page.waitForSelector('#drawLoad');
  await page.evaluate(() => instances.at(-1).emit({state:'ready',completed:8,progress:100}));
  assert.equal(await disabled(), true, 'missing tier remains disabled');
  assert.deepEqual(pageErrors, [], 'no uncaught errors or unhandled prepare rejection');
});
