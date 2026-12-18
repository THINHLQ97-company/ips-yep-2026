'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ROOT = path.join(__dirname, '..');
test('eight compact, distinct transparent human sprite sheets are shipped', () => {
  const roster = JSON.parse(fs.readFileSync(path.join(ROOT, 'images/runners/kaykit-manifest.json')));
  assert.deepEqual(roster.characters.map(c=>c.id), ['Rogue','Barbarian','Knight','Mage','Ranger','Druid','Engineer','Ninja']);
  assert.equal(new Set(roster.characters.map(c=>roster.sources[c.sourceIndex].sha256)).size, 8, 'eight different source models');
  for(const c of roster.characters) { assert.equal(c.runClip, 'Running_A'); assert.equal(c.idleClip, 'Idle_A'); assert.ok(Math.abs(c.durationMs-800)<.001); }
  const hashes = new Set(); let size = 0;
  for (let i = 0; i < 8; i++) {
    const b = fs.readFileSync(path.join(ROOT, 'images/runners/' + roster.characters[i].file));
    assert.equal(b.toString('ascii', 8, 12), 'WEBP');
    const hash = require('node:crypto').createHash('sha256').update(b).digest('hex');
    assert.equal(hash, roster.characters[i].sha256); assert.equal(b.length, roster.characters[i].bytes);
    hashes.add(hash); size += b.length;
  }
  assert.equal(hashes.size, 8); assert.ok(size < 3 * 1024 * 1024);
});
test('stage browser regressions: labels, vote bounds, human animation and server winner', { skip: !process.env.YEP_PLAYWRIGHT_MODULE, timeout: 120000 }, async t => {
  const { chromium } = require(process.env.YEP_PLAYWRIGHT_MODULE);
  const server = http.createServer((req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end('<meta charset="utf-8"><link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/stage.css"><div class="stage" id="stage"></div><script src="/js/qrcode.js"></script><script src="/js/yep-common.js"></script><script src="/js/stage.js"></script>'); }
    const file = path.join(ROOT, req.url === '/screen/' ? 'screen/index.html' : req.url.split('?')[0]);
    try { res.setHeader('Content-Type', file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.webp') ? 'image/webp' : 'application/octet-stream'); res.end(fs.readFileSync(file)); } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => new Promise(r => server.close(r)));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] }); t.after(() => browser.close());
  const watchdog = setTimeout(() => { browser.close().catch(() => {}); server.closeAllConnections(); server.close(); }, 120000);
  watchdog.unref(); t.after(() => clearTimeout(watchdog));
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto('http://127.0.0.1:' + server.address().port);
  const names = ['Việt Nam tiến bước tương lai', 'Hoa ca sắc xuân', 'Một vòng Việt Nam', 'Trai tài gái sắc (remix)', 'Đi thật xa để trở về–Ngoại truyện', 'Nhảy hiện đại', 'Không môn đăng hộ đối'];
  const teams = ['Liên quân khu vực 3', 'Liên quân khu vực 3', 'Him Lam CL', 'The Habitat', 'Hội sở', 'Him Lam CL'];
  await page.evaluate(() => { window.update = YEPStage.towers(document.querySelector('#stage')); });
  for (const n of [0, 1, 6, 7, 8, 9, 12, 20, 50]) for (const mode of ['zero', 'varying', 'tied', 'high']) {
    const result = await page.evaluate(async ({ n, mode, names, teams }) => {
      const P = Array.from({ length: n }, (_, i) => ({ id: String(i), name: n === 50 ? 'À'.repeat(80) : n === 8 ? ('Tên tiết mục rất dài ' + i + ' ').repeat(5).slice(0, 80) : names[i % names.length], team: n === 50 ? 'Đ'.repeat(80) : n === 8 ? ('Đơn vị tham gia ' + i + ' ').repeat(6).slice(0, 80) : teams[i % 6], color: YEP.PALETTE[i % YEP.PALETTE.length] }));
      const votes = Object.fromEntries(P.map((p, i) => [p.id, mode === 'zero' ? 0 : mode === 'tied' ? 100 : mode === 'high' ? 1000000 + i : i * 13]));
      update({ performances: [], votes: {} });
      update({ performances: P, votes, votesPerFloor: 10, visualPreset: 'official' });
      await document.fonts.ready;
      const seen = [], heights = []; let safe = true, overlap = false, leaders = 0, paired = true;
      const totalPages = Number(document.querySelector('[data-k=page]').textContent.match(/Trang 1\/(\d+)/)[1]);
      for (let j = 0; j < totalPages; j++) {
        const cards = [...document.querySelectorAll('.vote-card')];
        const rects = cards.map(c => c.getBoundingClientRect());
        seen.push(...cards.map(c => c.querySelector('b').textContent));
        safe &&= cards.every((c,i) => c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1 && rects[i].top >= 210 && rects[i].bottom <= 841 && [...c.children].every(e => e.getBoundingClientRect().bottom <= rects[i].bottom));
        paired &&= cards.every((c,i) => {
          const t = c.parentElement.querySelector('.tw3').getBoundingClientRect();
          return Math.abs((t.left+t.right-rects[i].left-rects[i].right)/2)<2 && t.bottom <= rects[i].top+1 && t.top >= 205;
        });
        overlap ||= rects.some((a,i) => rects.some((b,j) => i!==j && a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top));
        heights.push(...[...document.querySelectorAll('.tw3')].map(e => parseFloat(e.style.getPropertyValue('--h'))));
        leaders += cards.filter(c => c.classList.contains('lead')).length;
        if (j+1 < totalPages) document.querySelector('[data-k=next]').click();
      }
      return {names:seen, expected:P.map(p=>p.name), safe, paired, overlap, heights, leaders, empty:!!document.querySelector('.st-empty')};
    }, { n, mode, names, teams });
    assert.deepEqual(result.names, result.expected); assert.ok(result.safe, `${n}/${mode}: card content fits below header`); assert.ok(result.paired, "each tower sits immediately above its own centered title"); assert.equal(result.overlap, false); assert.ok(result.heights.every(h => h <= 434));
    assert.equal(result.leaders, !n || mode === 'zero' || (n === 1 && mode === 'varying') ? 0 : mode === 'tied' ? n : 1);
    assert.equal(result.empty, n === 0);
    if (process.env.YEP_STAGE_SCREENSHOTS && (n === 7 || n === 8 || n === 50) && mode === 'tied') { await page.waitForTimeout(1400); await page.screenshot({path: '/tmp/ips-vote-paired-' + n + '.png'}); }
  }
  await page.locator('[data-k=next]').click();
  await page.screenshot({path:'/tmp/ips-vote-paired-long80.png'});
  await page.evaluate(() => update({performances:[{id:'new',name:'<b>Đổi tên</b>',team:'Đơn vị mới',color:'#ffc928'}],votes:{new:10}}));
  assert.equal(await page.locator('.vote-card b').textContent(), '<b>Đổi tên</b>');
  assert.equal(await page.locator('.vote-card b b').count(), 0);

  await page.clock.install();
  await page.evaluate(() => {
    window.carouselState = {performances:Array.from({length:20},(_,i)=>({id:String(i),name:'Tiết mục '+i,team:'FIFA',color:'#ffc928'})), votes:{'19':9999}};
    update(carouselState);
    document.querySelector('[data-k=pause]').click(); // resume after manual paging
  });
  await page.clock.fastForward(15001);
  assert.match(await page.locator('[data-k=page]').textContent(), /Trang 2\/3/);
  await page.evaluate(() => {
    window.savedEntry=document.querySelector('.vote-entry');
    update({...carouselState,votes:{'0':2,'19':10000}});
  });
  assert.equal(await page.evaluate(()=>savedEntry===document.querySelector('.vote-entry')),true,'SSE vote update preserves page DOM');
  assert.equal(await page.locator('.vote-card.lead').count(),0,'off-page leader remains global');
  await page.locator('[data-k=next]').focus();
  await page.clock.fastForward(15001);
  assert.match(await page.locator('[data-k=page]').textContent(), /Trang 2\/3/);
  await page.keyboard.press('Enter');
  assert.match(await page.locator('[data-k=page]').textContent(), /Trang 3\/3/);
  await page.locator('[data-k=next]').blur();
  await page.clock.fastForward(30001);
  assert.match(await page.locator('[data-k=page]').textContent(), /Trang 3\/3/,'keyboard navigation pauses rotation');
  await page.screenshot({path:'/tmp/ips-vote-paired-page3.png'});
  await page.evaluate(()=>update({...carouselState,performances:carouselState.performances.slice(0,9)}));
  assert.match(await page.locator('[data-k=page]').textContent(), /Trang 2\/2/,'metadata change clamps page');
  await page.evaluate(() => {
    window.detachedStage = document.createElement('div');
    document.body.appendChild(detachedStage);
    window.detachedUpdate = YEPStage.towers(detachedStage);
    detachedUpdate(carouselState);
    detachedStage.remove();
  });
  await page.clock.fastForward(15001);
  assert.match(await page.evaluate(()=>detachedStage.querySelector('[data-k=page]').textContent), /Trang 1\/3/,'detached stage stops rotating');
  await page.evaluate(()=>detachedUpdate.dispose());
  await page.clock.resume();
  await page.evaluate(() => update.dispose());

  const screen = await browser.newPage({viewport:{width:1600,height:900}});
  const fixture={performances:names.map((name,i)=>({id:String(i),name,team:teams[i%teams.length],color:'#ffc928'})),votes:{'0':80},votesPerFloor:10};
  await screen.route('**/api/stream',route=>route.fulfill({contentType:'text/event-stream',body:'event: status\ndata: '+JSON.stringify(fixture)+'\n\n'}));
  await screen.route('**/api/status',route=>route.fulfill({json:fixture}));
  await screen.goto('http://127.0.0.1:'+server.address().port+'/screen/');
  await screen.waitForSelector('.vote-entry');
  await screen.evaluate(()=>document.fonts.ready);
  await screen.screenshot({path:'/tmp/ips-vote-paired-screen7.png'});
  assert.equal(await screen.locator('.vote-entry').count(),7);
  await screen.close();
  await page.evaluate(() => { window.race = YEPStage.race(document.querySelector('#stage')); race.idle(['101','102','103','104','105','106','107','108']); });
  await page.evaluate(() => race.prepare());
  assert.equal(await page.locator('.human').count(), 8);
  assert.deepEqual(await page.locator('.runners-overlay canvas').evaluateAll(cs=>cs.map(c=>c.dataset.character)), ['Rogue','Barbarian','Knight','Mage','Ranger','Druid','Engineer','Ninja']);
  assert.deepEqual(await page.locator('.runners-overlay canvas').evaluateAll(cs=>cs.map(c=>c.getAttribute('aria-label').match(/ mã (\d+)$/)[1])), ['101','102','103','104','105','106','107','108']);
  assert.deepEqual(await page.locator('.bib').allTextContents(), ['101','102','103','104','105','106','107','108']);
  assert.equal(await page.locator('.runner.bob').count(), 0);
  const spriteSafety = await page.evaluate(async () => {
    for (const name of ['rogue','barbarian','knight','mage','ranger','druid','engineer','ninja']) {
      const img = new Image(); img.src = '/images/runners/kaykit-'+name+'.webp'; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height; const ctx = canvas.getContext('2d'); ctx.drawImage(img,0,0);
      if(img.width!==768 || img.height!==1344) return false;
      // Different authored poses must contain real pixel motion, including both halves of the gait.
      const pose=f=>ctx.getImageData((f%6)*128,Math.floor(f/6)*192,128,192).data;
      const first=pose(0);
      for(const f of [9,18,27,36]) if(!pose(f).some((v,k)=>v!==first[k])) return false;
      const a = ctx.getImageData(0,0,img.width,img.height).data;
      for(let f=0;f<37;f++) for(let y=0;y<192;y++) for(let x=0;x<128;x++) if((x===0||x===127||y===0||y===191)&&a[((Math.floor(f/6)*192+y)*img.width+(f%6)*128+x)*4+3]>0) return false;
    }
    return true;
  });
  assert.ok(spriteSafety, 'every animation and idle frame has transparent margins, no cropped limbs');
  await page.screenshot({path: '/tmp/ips-kaykit8-race-idle.png'});
  if (process.env.YEP_STAGE_SCREENSHOTS) await page.screenshot({path: path.join(process.env.YEP_STAGE_SCREENSHOTS, 'stage-race-idle.png')});
  // Measure actual rendered pixels: DOM rectangles alone miss preserve-3d flattening.
  const pixelEvidence = [];
  async function pixels() {
    const png = await page.screenshot();
    if (process.env.YEP_STAGE_SCREENSHOTS) fs.writeFileSync(path.join(process.env.YEP_STAGE_SCREENSHOTS, "stage-transition-" + pixelEvidence.length + ".png"), png);
    const measured = await page.evaluate(async data => {
      const im = new Image(); im.src = 'data:image/png;base64,' + data; await im.decode();
      const c = document.createElement('canvas'); c.width = 1600; c.height = 900;
      const ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0);
      const d = ctx.getImageData(0, 0, 1600, 900).data;
      let x0 = 600, y0 = 900, x1 = 0, y1 = 0, count = 0;
      for (let y = 550; y < 850; y++) for (let x = 480; x < 565; x++) {
        const k = (y * 1600 + x) * 4;
        if (Math.max(d[k], d[k+1], d[k+2]) > 60) { x0 = Math.min(x0,x); x1 = Math.max(x1,x); y0 = Math.min(y0,y); y1 = Math.max(y1,y); count++; }
      }
      return { x: x0, y: y0, width: x1-x0+1, height: y1-y0+1, count };
    }, png.toString('base64'));
    pixelEvidence.push(measured);
    if (process.env.YEP_STAGE_SCREENSHOTS) fs.writeFileSync(path.join(process.env.YEP_STAGE_SCREENSHOTS, 'stage-transition-geometry.json'), JSON.stringify(pixelEvidence, null, 2));
    return measured;
  }
  const mask = await page.addStyleTag({ content: '.stage{background:#000!important}.stage::after{display:none}.stage > :not(.race-zone):not(.runners-overlay){visibility:hidden!important}.race-zone > :not(.runners-overlay){visibility:hidden!important}.road *{visibility:hidden!important}' });
  await page.waitForFunction(() => [...document.querySelectorAll('.sprite-sheet')].every(e => e.dataset.frame === '36'));
  const initial = await pixels();
  const fullHeight = await page.locator('.runners-overlay canvas').first().evaluate(c => {
    const d=c.getContext('2d').getImageData(0,0,128,192).data; let top=192,bottom=0;
    for(let y=0;y<190;y++) for(let x=0;x<128;x++) {const k=(y*128+x)*4;if(d[k+3]>200 && Math.max(d[k],d[k+1],d[k+2])>60){top=Math.min(top,y);bottom=Math.max(bottom,y);}}
    return (bottom-top+1)*c.getBoundingClientRect().height/192;
  });
  assert.ok(Math.abs(initial.height-fullHeight)<=4, 'screen shows the complete source head-to-feet silhouette at projected scale');
  assert.ok(initial.height >= 115 && initial.width >= 40, 'idle human has full head-to-feet silhouette');
  await page.evaluate(() => { window.qualified = false; race.qualify(['101','102','103','104','105','106','107','108'], ['101','102','103','104','105','106','107','108'], 150).then(() => qualified = true); });
  await page.waitForFunction(() => race.waiting());
  await page.evaluate(() => race.next());
  assert.equal(await page.evaluate(() => qualified), true, 'qualification holds until the second click');
  await page.evaluate(() => { race.run(['101','102','103','104','105','106','107','108'], '106', 5000).catch(() => {}); });
  for (const delay of [40, 140, 200]) {
    await page.waitForTimeout(delay);
    const during = await pixels();
    assert.ok(Math.abs(during.height - initial.height) <= 2 && Math.abs(during.y - initial.y) <= 2, JSON.stringify({ initial, during }));
  }
  await mask.evaluate(e => e.remove());
  await page.waitForFunction(() => document.querySelector('.runner.bob'));
  const startPose = await page.locator('.runners-overlay canvas').first().getAttribute('style');
  const frame = await page.locator('.sprite-sheet').first().getAttribute('data-frame');
  await page.waitForTimeout(90);
  assert.notEqual(await page.locator('.runners-overlay canvas').first().getAttribute('style'), startPose, 'runner moves immediately after countdown');
  assert.notEqual(await page.locator('.sprite-sheet').first().getAttribute('data-frame'), frame, 'natural gait advances');
  await page.evaluate(() => race.abort());
  const stopped = await page.locator('.runners-overlay canvas').first().getAttribute('style');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.runners-overlay canvas').first().getAttribute('style'), stopped, 'abort cancels the race RAF');
  await page.evaluate(() => {
    const originalRandom = Math.random;
    let seed = 1;
    Math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    window.finished = false;
    window.raceStarted = performance.now();
    window.clippedRunner = false;
    const check = () => {
      if (!document.querySelector('.stage.race-running')) return;
      for (const c of document.querySelectorAll('.runners-overlay canvas')) {
        const rect = c.getBoundingClientRect();
        if (getComputedStyle(c).visibility === 'hidden' || rect.bottom > 900 || Math.abs(rect.height / rect.width - 1.5) > .001) window.clippedRunner = true;
      }
      if (!window.finished) requestAnimationFrame(check);
    };
    race.run(['101','102','103','104','105','106','107','108'], '106', 800).then(() => window.finished = true);
    Math.random = originalRandom;
    setTimeout(() => requestAnimationFrame(check), 2400);
  });
  await page.waitForTimeout(2550);
  assert.ok(await page.locator('.runner.bob').count() > 0);
  assert.ok(Number(await page.locator('.sprite-sheet').first().getAttribute('data-frame')) < 36, 'authored run frame is drawn promptly');
  await page.screenshot({path:'/tmp/ips-kaykit8-race-running.png'});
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
  assert.equal(await page.evaluate(() => window.clippedRunner), false, 'camera keeps even trailing humans upright and inside the near screen edge');
  assert.ok(await page.evaluate(() => performance.now() - raceStarted >= 2400 + 800 + 1200), 'countdown and race duration remain time based');
  assert.equal(await page.locator('.leaders li span').first().textContent(), '106');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { race.run(['101'], '101', 300).catch(() => {}); });
  await page.waitForTimeout(2500);
  assert.equal(await page.locator('.sprite-sheet').first().getAttribute('data-frame'), '36', 'reduced motion draws the idle pose');
  await page.evaluate(() => race.abort());
  for (const n of [1, 6, 8]) {
    await page.evaluate(n => race.idle(Array.from({ length: n }, (_, i) => String(101+i))), n);
    const painted = await page.locator('.runners-overlay canvas').evaluateAll(canvases => canvases.map((c, i) => {
      const d = c.getContext('2d').getImageData(0, 0, 128, 192).data;
      let head = 0, feet = 0, bibInk = 0;
      for (let y=0; y<192; y++) for (let x=0; x<128; x++) { const k=(y*128+x)*4;
        if (d[k+3] > 200 && y<80) head++;
        if (d[k+3] > 200 && y>165 && y<188) feet++;
        if (y>(i===5?133:124) && y<(i===5?150:141) && x>48 && x<78 && d[k]<40 && d[k+1]<60 && d[k+2]<80 && d[k+3]>200) bibInk++;
      }
      const border = Array.from(d.slice(((i===5?130:121)*128+46)*4, ((i===5?130:121)*128+46)*4+3)).join(',');
      const r=c.getBoundingClientRect(); return {head,feet,bibInk,border,x:r.x,y:r.y,w:r.width,h:r.height};
    }));
    assert.equal(painted.length, n);
    assert.equal(new Set(painted.map(c => c.border)).size, n, 'each rendered bib has a distinct palette color');
    assert.ok(painted.every(c => c.head > 10 && c.feet > 10 && c.bibInk > 5 && c.y > 500 && c.y+c.h < 900 && Math.abs(c.h/c.w-1.5)<.001), JSON.stringify(painted));
  }
  const bitmapPixels = await page.locator('.runners-overlay canvas').evaluateAll(cs=>cs.map(c=>Array.from(c.getContext('2d').getImageData(0,0,128,192).data)));
  await page.evaluate(() => {
    race.abort(); window.createImageBitmap = undefined;
    window.race = YEPStage.race(document.querySelector('#stage'));
    race.idle(['101','102','103','104','105','106','107','108']);
  });
  await page.waitForFunction(() => [...document.querySelectorAll('.sprite-sheet')].every(e => e.dataset.frame === '36'));
  const fallbackPixels = await page.locator('.runners-overlay canvas').evaluateAll(cs=>cs.map(c=>Array.from(c.getContext('2d').getImageData(0,0,128,192).data)));
  for(let i=0;i<8;i++) {
    const difference=fallbackPixels[i].reduce((sum,v,k)=>sum+Math.abs(v-bitmapPixels[i][k]),0);
    assert.ok(difference/(128*192*4)<1, 'atlas fallback matches pre-cropped idle frame for character '+i);
  }
});
