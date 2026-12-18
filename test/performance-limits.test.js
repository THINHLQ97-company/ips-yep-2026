'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawn}=require('node:child_process'), {once}=require('node:events');
const ROOT=path.join(__dirname,'..');
test('performance limits preserve 12/20/50 entries and all remain voteable', {timeout:20000}, async t=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preset-api-'));
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({}));
  const env = { PATH: process.env.PATH, PORT: '0', DATA_DIR: dir, ADMIN_PASSWORD: 'local-test-only', PUBLIC_URL: '', SESSION_SECRET: '' };
  for (const k of ['DATABASE_URL','POSTGRES_URL','POSTGRESQL_URL','PGHOST','PGUSER','PGPASSWORD','PGDATABASE','PGPORT']) env[k] = '';
  // Do not load workspace secrets in integration tests.
  const child = spawn(process.execPath, ['-e', "const fs=require('fs');const exists=fs.existsSync;fs.existsSync=f=>String(f).endsWith('/.env')?false:exists(f);const s=require('./server/server');s.server.on('listening',()=>console.log('TEST_PORT='+s.server.address().port));s.start();"], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; } fs.rmSync(dir, { recursive: true, force: true }); });
  const port = await new Promise((resolve, reject) => { let out = ''; child.stdout.on('data', b => { out += b; const m = out.match(/TEST_PORT=(\d+)/); if (m) resolve(m[1]); }); child.once('error', reject); child.once('exit', () => reject(Error('server exited'))); });
  const base = 'http://127.0.0.1:' + port;
  const post = (p, body, cookie = '') => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
  const login = await post('/admin/api/login', { password: env.ADMIN_PASSWORD });
  const cookie = login.headers.get('set-cookie').split(';')[0];

  const update = body => post('/admin/api/settings',body,cookie);
  const status = async()=> (await fetch(base+'/api/status')).json();
  const checkin=await post('/api/checkin',{name:'Test Voting',phone:'0912345678',dept:'FIFA'});
  assert.equal(checkin.status,200);
  const guest=checkin.headers.get('set-cookie').split(';')[0];
  for(const n of [12,20,50]){
    const performances=Array.from({length:n},(_,i)=>({id:'p'+i,name:('Tiết mục '+i+' ').repeat(10).slice(0,80),team:'FIFA',color:'#ffc928'}));
    assert.equal((await update({performances,votingOpen:true})).status,200);
    assert.deepEqual((await status()).performances,performances);
    await update({votesPerFloor:12});
    assert.deepEqual((await status()).performances,performances);
    for(const p of performances) assert.equal((await post('/api/vote',{perf:p.id},guest)).status,200);
    const before=await status();
    assert.equal((await update({performances:[...performances,...Array(51-n).fill(performances[0])],eventName:'must not mutate',votingOpen:false})).status,400);
    assert.deepEqual(await status(),before);
    // File persistence is debounced; explicit subsequent status still proves in-memory preservation.
    await new Promise(r=>setTimeout(r,500));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'db.json'),'utf8')).settings.performances.length,n);
  }
});
