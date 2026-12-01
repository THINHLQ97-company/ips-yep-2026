'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function harness() {
  const nodes = new Map();
  function $(s) {
    if (!nodes.has(s)) nodes.set(s, { innerHTML: '', value: '', style: {}, classList: { toggle() {} }, addEventListener(e, fn) { this[e] = fn; } });
    return nodes.get(s);
  }
  const window = { matchMedia: () => ({ matches: false }) };
  const ctx = vm.createContext({ window, document: { querySelector: $, querySelectorAll: () => [], addEventListener() {} }, location: {}, console });
  vm.runInContext(read('js/yep-common.js'), ctx);
  const Y = window.YEP;
  Y.$ = $; Y.$$ = () => [];
  return { ctx, $, Y };
}
test('admin check-in list filters by department only, FIFA included, legacy units still listed', () => {
  const { ctx, $ } = harness();
  let src = read('admin/admin.js');
  src = src.slice(0, src.indexOf('  /* ───────── boot')) + 'window.view = vCheckins; window.setData = function(d) { D = d; }; })();';
  vm.runInContext(src, ctx);
  const attendees = [
    { id: '1', name: 'Alpha', type: 'IPS', dept: 'Marketing', phone: '0912345678' },
    { id: '2', name: 'Beta', type: 'IPS', dept: 'Legacy Dept' },
    { id: '3', name: 'Alpha FIFA', type: 'FIFA', dept: '' },
    { id: '4', name: 'Old Sakura', type: 'Sakura', dept: '' },
    { id: '5', name: 'New FIFA', type: 'FIFA', dept: 'FIFA' }
  ].map((a, i) => ({ ...a, code: String(i), createdAt: i, visits: 1 }));
  const data = { attendees, winners: [], settings: { performances: [] } };
  ctx.window.setData(data);
  const m = $('#main');
  const render = full => ctx.window.view(m, full);
  const change = (id, value, event = 'change') => { $(id).value = value; $(id)[event].call($(id)); };
  render(true);
  assert.doesNotMatch(m.innerHTML, /unitF|Chức vụ|>Đơn vị</);
  assert.match(m.innerHTML, /label for="deptF">Khối\/Phòng ban\/Dự án/);
  assert.match($('#deptF').innerHTML, /value="FIFA"/);
  assert.match($('#deptF').innerHTML, /Sakura/);
  assert.match($('#deptF').innerHTML, /Legacy Dept/);
  change('#deptF', 'FIFA');
  assert.equal($('#cnt').textContent, '2 / 5 người');   // old FIFA record + new FIFA department
  change('#deptF', 'Marketing');
  assert.equal($('#cnt').textContent, '1 / 5 người');
  change('#q', 'Alpha', 'input');
  assert.equal($('#cnt').textContent, '1 / 5 người');
  render(true);
  assert.match($('#deptF').innerHTML, /value="Marketing" selected/);
  change('#q', '', 'input');
  change('#deptF', 'Sakura');
  assert.match($('#tbl').innerHTML, /Old Sakura/);
  change('#deptF', '');
  change('#q', '+84 912 345 678', 'input');
  assert.equal($('#cnt').textContent, '1 / 5 người');
  $('#exp').click();
  assert.equal(ctx.location.href, '/admin/api/export.csv');
});
test('public form and admin drawer ask for name, phone and department only', () => {
  const { ctx, $, Y } = harness();
  assert.ok(Array.from(Y.DEPTS).includes('FIFA'));
  const src = read('js/yep.js');
  const fn = src.slice(src.indexOf('  function renderCheckin()'), src.indexOf('  function submitCheckin('));
  vm.runInContext('var Y = window.YEP, $ = Y.$, $$ = Y.$$, esc = Y.esc, meLoaded = true, me = null, want = "form", ckMode = ""; function submitCheckin() {}\n' + fn + '\nrenderCheckin();', ctx);
  const html = $('#ckMain').innerHTML;
  assert.doesNotMatch(html, /ckType|ckTitle|Chức vụ|Đơn vị/);
  assert.match(html, /id="ckDept"/); assert.match(html, /<option>FIFA<\/option>/);
  const admin = read('admin/admin.js');
  const start = admin.indexOf('    d.innerHTML =', admin.indexOf('  function drawerCheckin()'));
  const end = admin.indexOf('    document.body.appendChild', start);
  ctx.d = {};
  vm.runInContext(admin.slice(start, end), ctx);
  assert.doesNotMatch(ctx.d.innerHTML, /dType|dTitle|Chức vụ/);
  assert.match(ctx.d.innerHTML, /<option>FIFA<\/option>/);
});
test('isolated HTTP validation, sample generation and legacy retention', { timeout: 20000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ips-checkins-'));
  const password = randomBytes(24).toString('hex');
  const legacy = { id: 'legacy', token: 'legacy-token', code: '999', name: 'Legacy Sakura', type: 'Sakura', dept: '', visits: [1], createdAt: 1 };
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ attendees: [legacy] }));
  const env = { ...process.env, PORT: '0', DATA_DIR: dir, ADMIN_PASSWORD: password };
  // Explicit empties also prevent .env from restoring any database settings.
  for (const key of ['DATABASE_URL', 'POSTGRES_URL', 'POSTGRESQL_URL', 'PGHOST', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGPORT']) env[key] = '';
  const child = spawn(process.execPath, ['-e', "const fs=require('fs');const exists=fs.existsSync;fs.existsSync=f=>String(f).endsWith('/.env')?false:exists(f);const s=require('./server/server');s.server.on('listening',()=>console.log('TEST_PORT='+s.server.address().port));s.start();"], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => {
    if (child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let stderr = ''; child.stderr.on('data', b => { stderr += b; });
  const port = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', b => { out += b; const m = out.match(/TEST_PORT=(\d+)/); if (m) resolve(m[1]); });
    child.once('error', reject); child.once('exit', code => reject(new Error('Server exited ' + code + ': ' + stderr)));
  });
  const url = 'http://127.0.0.1:' + port;
  async function post(route, body, cookie = '') {
    return fetch(url + route, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
  }
  const login = await post('/admin/api/login', { password });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  let n = 0;
  for (const route of ['/api/checkin', '/admin/api/checkin']) {
    // [body fields, status, expected type, expected department]; the old unit field still works for FIFA
    for (const [extra, status, type, dept] of [[{ dept: 'Marketing' }, 200, 'IPS', 'Marketing'], [{ dept: '' }, 400], [{ dept: 'FIFA' }, 200, 'FIFA', 'FIFA'],
      [{ type: 'FIFA', dept: '' }, 200, 'FIFA', 'FIFA'], [{ type: 'Sakura', dept: '' }, 400], [{ dept: 'Không có' }, 400]]) {
      const res = await post(route, { name: 'Test Person ' + n, phone: '09123456' + String(n++).padStart(2, '0'), ...extra }, cookie);
      assert.equal(res.status, status, route + ' ' + JSON.stringify(extra));
      if (status === 200) { const me = (await res.json()).me; assert.equal(me.type, type); assert.equal(me.dept, dept); assert.equal(me.title, ''); }
    }
  }
  const recovered = await post('/api/recover', { name: legacy.name, code: legacy.code });
  assert.equal(recovered.status, 200);
  assert.equal((await recovered.json()).me.type, 'Sakura');
  assert.equal((await post('/admin/api/sample', {}, cookie)).status, 200);
  const data = await (await fetch(url + '/admin/api/data', { headers: { Cookie: cookie } })).json();
  assert.equal(data.attendees.find(a => a.id === 'legacy').type, 'Sakura');
  const samples = data.attendees.filter(a => a.sample);
  assert.ok(samples.length > 0);
  assert.ok(samples.every(a => ['IPS', 'FIFA'].includes(a.type) && a.dept && a.title === ''));

  // theme: hidden from the public API until the reveal time
  let st = await (await fetch(url + '/api/status')).json();
  assert.equal(st.themeOpen, false); assert.equal(st.theme, ''); assert.equal(st.themeVi, '');
  assert.equal((await post('/admin/api/settings', { themeRevealAt: '2099-01-01T20:00' }, cookie)).status, 200);
  st = await (await fetch(url + '/api/status')).json();
  assert.equal(st.theme, '');
  assert.equal((await post('/admin/api/settings', { themeRevealAt: 'bad' }, cookie)).status, 400);
  assert.equal((await post('/admin/api/settings', { themeRevealAt: 'now' }, cookie)).status, 200);
  st = await (await fetch(url + '/api/status')).json();
  assert.equal(st.themeOpen, true); assert.equal(st.theme, 'The Other Way');

  // lucky draw: the server picks the winner + 7 codes; the winner card starts the minute ('called'),
  // a winner who does not come on stage is recorded absent and leaves the pool; the prize is drawn again
  const draw = await (await post('/admin/api/draw', { tier: 'g5' }, cookie)).json();
  assert.equal(draw.field.length, 8);
  assert.ok(draw.field.includes(draw.winner.code));
  assert.equal(draw.waitMs, 60000);
  let pub = await (await fetch(url + '/api/status')).json();
  assert.ok(!pub.winners.some(w => w.id === draw.winner.id));   // hidden until the winner card is shown
  assert.equal((await post('/admin/api/winner', { id: draw.winner.id, status: 'called' }, cookie)).status, 200);
  pub = await (await fetch(url + '/api/status')).json();
  assert.equal(pub.winners.find(w => w.id === draw.winner.id).status, 'won');   // the winner's phone can show it now
  assert.equal((await post('/admin/api/winner', { id: draw.winner.id, status: 'absent' }, cookie)).status, 200);
  const after = await (await fetch(url + '/admin/api/data', { headers: { Cookie: cookie } })).json();
  const gone = after.winners.find(w => w.id === draw.winner.id);
  assert.equal(gone.status, 'absent'); assert.equal(gone.noShow, true);
  for (let i = 0; i < 5; i++) {
    const again = await (await post('/admin/api/draw', { tier: 'g5' }, cookie)).json();
    assert.ok(!again.field.includes(draw.winner.code));   // an absent winner left the pool
    assert.equal((await post('/admin/api/winner', { id: again.winner.id, status: 'won' }, cookie)).status, 200);
  }
  assert.equal((await post('/admin/api/draw', { tier: 'g5' }, cookie)).status, 409);   // all 5 prizes given
});
