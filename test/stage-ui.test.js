'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.join(__dirname, '..');
test('eight compact, distinct transparent human sprite sheets are shipped', () => {
  const hashes = new Set(); let size = 0;
  for (let i = 0; i < 8; i++) {
    const b = fs.readFileSync(path.join(ROOT, 'images/runners/run-' + i + '.webp'));
    assert.equal(b.toString('ascii', 8, 12), 'WEBP');
    hashes.add(require('node:crypto').createHash('sha256').update(b).digest('hex')); size += b.length;
  }
  assert.equal(hashes.size, 8); assert.ok(size < 3 * 1024 * 1024);
});
test('stage browser regressions: labels, vote bounds, human animation and server winner', { skip: !process.env.YEP_PLAYWRIGHT_MODULE }, async t => {
  const { chromium } = require(process.env.YEP_PLAYWRIGHT_MODULE);
  const server = http.createServer((req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end('<meta charset="utf-8"><link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/stage.css"><div class="stage" id="stage"></div><script src="/js/qrcode.js"></script><script src="/js/yep-common.js"></script><script src="/js/stage.js"></script>'); }
    const file = path.join(ROOT, req.url.split('?')[0]);
    try { res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.webp') ? 'image/webp' : 'application/octet-stream'); res.end(fs.readFileSync(file)); } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => new Promise(r => server.close(r)));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto('http://127.0.0.1:' + server.address().port);
  const names = ['Việt Nam tiến bước tương lai', 'Hoa ca sắc xuân', 'Một vòng Việt Nam', 'Trai tài gái sắc (remix)', 'Đi thật xa để trở về–Ngoại truyện', 'Nhảy hiện đại'];
  const teams = ['Liên quân khu vực 3', 'Liên quân khu vực 3', 'Him Lam CL', 'The Habitat', 'Hội sở', 'Him Lam CL'];
  await page.evaluate(() => { window.update = YEPStage.towers(document.querySelector('#stage')); });
  for (const n of [0, 1, 6, 8]) for (const mode of ['zero', 'varying', 'tied', 'high']) {
    const result = await page.evaluate(async ({ n, mode, names, teams }) => {
      const P = Array.from({ length: n }, (_, i) => ({ id: String(i), name: n === 8 ? ('Tên tiết mục rất dài ' + i + ' ').repeat(5).slice(0, 80) : names[i % 6], team: n === 8 ? ('Đơn vị tham gia ' + i + ' ').repeat(6).slice(0, 80) : teams[i % 6], color: YEP.PALETTE[i] }));
      const votes = Object.fromEntries(P.map((p, i) => [p.id, mode === 'zero' ? 0 : mode === 'tied' ? 100 : mode === 'high' ? 1000000 + i : i * 13]));
      update({ performances: P, votes, votesPerFloor: 10, visualPreset: 'official' });
      await document.fonts.ready;
      const cards = [...document.querySelectorAll('.vote-card')];
      const rects = cards.map(c => c.getBoundingClientRect());
      return { names: cards.map(c => c.querySelector('b').textContent), expected: P.map(p => p.name), safe: cards.every((c, i) => c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1 && rects[i].top >= 210 && rects[i].bottom <= 900 && [...c.children].every(e => e.getBoundingClientRect().bottom <= rects[i].bottom)), overlap: rects.some((a, i) => rects.some((b, j) => i !== j && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)), heights: [...document.querySelectorAll('.tw3')].map(e => parseFloat(e.style.getPropertyValue('--h'))), leaders: cards.filter(c => c.classList.contains('lead')).length, empty: !!document.querySelector('.st-empty') };
    }, { n, mode, names, teams });
    assert.deepEqual(result.names, result.expected); assert.ok(result.safe, `${n}/${mode}: card content fits below header`); assert.equal(result.overlap, false); assert.ok(result.heights.every(h => h <= 284));
    assert.equal(result.leaders, !n || mode === 'zero' || (n === 1 && mode === 'varying') ? 0 : mode === 'tied' ? n : 1);
    assert.equal(result.empty, n === 0);
    if (process.env.YEP_STAGE_SCREENSHOTS && (n === 6 || n === 8) && mode === 'tied') { await page.waitForTimeout(1400); await page.screenshot({path: path.join(process.env.YEP_STAGE_SCREENSHOTS, 'stage-vote-' + n + '.png')}); }
  }
  await page.evaluate(() => update({performances:[{id:'new',name:'<b>Đổi tên</b>',team:'Đơn vị mới',color:'#ffc928'}],votes:{new:10}}));
  assert.equal(await page.locator('.vote-card b').textContent(), '<b>Đổi tên</b>');
  assert.equal(await page.locator('.vote-card b b').count(), 0);
  await page.evaluate(() => { window.race = YEPStage.race(document.querySelector('#stage')); race.idle(['101','102','103','104','105','106','107','108']); });
  assert.equal(await page.locator('.human').count(), 8);
  assert.deepEqual(await page.locator('.bib').allTextContents(), ['101','102','103','104','105','106','107','108']);
  assert.equal(await page.locator('.runner.bob').count(), 0);
  const spriteSafety = await page.evaluate(async () => {
    const img = new Image(); img.src = '/images/runners/run-0.webp'; await img.decode();
    const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height; const ctx = canvas.getContext('2d'); ctx.drawImage(img,0,0);
    const a = ctx.getImageData(0,0,img.width,img.height).data;
    for(let f=0;f<37;f++) for(let y=0;y<192;y++) for(let x=0;x<128;x++) if((x===0||x===127||y===0||y===191)&&a[(y*img.width+f*128+x)*4+3]>0) return false;
    return true;
  });
  assert.ok(spriteSafety, 'every animation and idle frame has transparent margins, no cropped limbs');
  if (process.env.YEP_STAGE_SCREENSHOTS) await page.screenshot({path: path.join(process.env.YEP_STAGE_SCREENSHOTS, 'stage-race-idle.png')});
  await page.evaluate(() => { window.finished = false; race.run(['101','102','103','104','105','106','107','108'], '106', 800).then(() => window.finished = true); });
  await page.waitForTimeout(2550);
  assert.ok(await page.locator('.runner.bob').count() > 0);
  assert.equal(await page.locator('.sprite-sheet').first().evaluate(e => getComputedStyle(e).animationName), 'human-run');
  const frameUpdates = await page.evaluate(() => ({
    roadBackground: document.querySelector('.road').style.backgroundPosition,
    trailLayout: document.querySelector('.trail').style.height,
    trailTransform: document.querySelector('.trail').style.transform,
    finishTransform: document.querySelector('.finish').style.transform
  }));
  assert.equal(frameUpdates.roadBackground, '', 'camera avoids repainting the road background');
  assert.equal(frameUpdates.trailLayout, '', 'trail scaling avoids per-frame layout');
  assert.match(frameUpdates.trailTransform, /scaleY/);
  assert.match(frameUpdates.finishTransform, /translate3d/);
  await page.waitForFunction(() => window.finished);
  assert.equal(await page.locator('.runner.bob').count(), 0);
  assert.equal(await page.locator('.leaders li span').first().textContent(), '106');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('.sprite-sheet').first().evaluate(e => { e.closest('.runner').classList.add('bob'); return getComputedStyle(e).animationName; }), 'none');
});
