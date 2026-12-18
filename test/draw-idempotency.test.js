'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const ROOT = path.join(__dirname, '..');

test('draw request IDs replay atomically and survive JSON store restart', { timeout: 25000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draw-idempotency-'));
  const prizes = [
    { id: 'one', name: 'One', item: 'Gift one', count: 1 },
    { id: 'many', name: 'Many', item: 'Gift many', count: 20 }
  ];
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ settings: { prizes }, attendees: Array.from({ length: 12 }, (_, i) => ({
    id: 'a' + i, code: String(i + 1).padStart(3, '0'), name: 'Guest ' + i, dept: 'FIFA', type: 'FIFA', visits: []
  })) }));
  const env = { PATH: process.env.PATH, PORT: '0', DATA_DIR: dir, ADMIN_PASSWORD: 'local-test-only', PUBLIC_URL: '', SESSION_SECRET: '' };
  for (const k of ['DATABASE_URL', 'POSTGRES_URL', 'POSTGRESQL_URL', 'PGHOST', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGPORT']) env[k] = '';
  let child, base, cookie;
  async function stop() {
    if (child && child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; }
  }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, ['-e', "const fs=require('fs');const exists=fs.existsSync;fs.existsSync=f=>String(f).endsWith('/.env')?false:exists(f);const s=require('./server/server');s.server.on('listening',()=>console.log('TEST_PORT='+s.server.address().port));s.start();"], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const port = await new Promise((resolve, reject) => {
      let out = '', err = '';
      child.stderr.on('data', b => { err += b; });
      child.stdout.on('data', b => { out += b; const m = out.match(/TEST_PORT=(\d+)/); if (m) resolve(m[1]); });
      child.once('error', reject);
      child.once('exit', () => reject(Error('server exited: ' + err)));
    });
    base = 'http://127.0.0.1:' + port;
    const login = await post('/admin/api/login', { password: env.ADMIN_PASSWORD });
    assert.equal(login.status, 200);
    cookie = login.headers.get('set-cookie').split(';')[0];
  }
  function post(p, body) {
    return fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie || '' }, body: JSON.stringify(body) });
  }
  const state = async () => {
    const res = await fetch(base + '/admin/api/data', { headers: { Cookie: cookie } });
    assert.equal(res.status, 200);
    return res.json();
  };
  const draw = async body => { const res = await post('/admin/api/draw', body); assert.equal(res.status, 200); return res.json(); };
  const key = n => n.toString(16).padStart(32, '0');
  function replay(result, original) {
    assert.equal(result.replayed, true);
    assert.deepEqual(result.winner, original.winner);
    assert.deepEqual(result.field, [original.winner.code]);
    assert.deepEqual(result.wall, [original.winner.code]);
    assert.equal(result.poolSize, 0);
    assert.equal(result.waitMs, original.waitMs);
  }
  await start();

  await t.test('sequential retry replays even after prize exhausted', async () => {
    const first = await draw({ tier: 'one', requestId: key(1) });
    assert.equal(first.replayed, undefined);
    assert.equal(first.field.length, 8);
    assert.equal(first.wall.length, 12);
    assert.equal(first.winner.drawRequestId, key(1));
    replay(await draw({ tier: 'one', requestId: key(1) }), first);
    assert.equal((await post('/admin/api/draw', { tier: 'one', requestId: key(2) })).status, 409);
    assert.equal((await state()).winners.length, 1);
  });
  await t.test('parallel same-key requests insert exactly one winner', async () => {
    const before = (await state()).winners.length;
    const results = await Promise.all(Array.from({ length: 8 }, () => draw({ tier: 'many', requestId: key(3) })));
    assert.equal(results.filter(x => !x.replayed).length, 1);
    assert.equal(new Set(results.map(x => x.winner.id)).size, 1);
    assert.equal((await state()).winners.length, before + 1);
  });
  await t.test('lost response can be retried without drawing again', async () => {
    const before = (await state()).winners.length;
    // Drop the socket as soon as response headers arrive, without consuming the response body.
    await new Promise((resolve, reject) => {
      const req = http.request(base + '/admin/api/draw', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie } }, res => {
        assert.equal(res.statusCode, 200); res.destroy(); resolve();
      });
      req.on('error', reject);
      req.end(JSON.stringify({ tier: 'many', requestId: key(4) }));
    });
    const result = await draw({ tier: 'many', requestId: key(4) });
    assert.equal(result.replayed, true);
    assert.equal((await state()).winners.length, before + 1);
  });
  await t.test('tier conflict and invalid IDs do not mutate state', async () => {
    const before = await state();
    assert.equal((await post('/admin/api/draw', { tier: 'many', requestId: key(1) })).status, 409);
    for (const requestId of [null, 12, false, {}, [], '', 'a'.repeat(31), 'a'.repeat(33), 'A'.repeat(32), 'g'.repeat(32)]) {
      assert.equal((await post('/admin/api/draw', { tier: 'many', requestId })).status, 400);
    }
    assert.deepEqual(await state(), before);
  });
  await t.test('legacy calls remain independent and omit stored request ID', async () => {
    const a = await draw({ tier: 'many' }), b = await draw({ tier: 'many' });
    assert.notEqual(a.winner.id, b.winner.id);
    assert.equal(Object.hasOwn(a.winner, 'drawRequestId'), false);
    assert.equal(Object.hasOwn(b.winner, 'drawRequestId'), false);
    assert.equal(a.replayed, undefined);
  });
  await t.test('persisted keys survive restart and removed prize uses row fallback', async () => {
    const original = await draw({ tier: 'many', requestId: key(3) });
    assert.equal((await post('/admin/api/settings', { prizes: [] })).status, 200);
    const expected = await state();
    await new Promise((resolve, reject) => {
      const deadline = Date.now() + 3000;
      function poll() {
        const saved = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
        if (saved.winners.length === expected.winners.length && saved.settings.prizes.length === 0) return resolve();
        if (Date.now() > deadline) return reject(Error('JSON store did not persist'));
        setTimeout(poll, 20);
      }
      poll();
    });
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
    assert.equal(saved.winners.filter(w => w.drawRequestId === key(3)).length, 1);
    for (const winner of saved.winners) { assert.equal(Object.hasOwn(winner, 'field'), false); assert.equal(Object.hasOwn(winner, 'wall'), false); }
    await stop();
    await start();
    const result = await draw({ tier: 'many', requestId: key(3) });
    replay(result, original);
    assert.deepEqual(result.tier, { id: 'many', name: 'Many', item: 'Gift many' });
    assert.equal((await state()).winners.length, expected.winners.length);
  });
});
