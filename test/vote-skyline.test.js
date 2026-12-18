'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');

test('compact skyline: taller floors, own labels, stable paging and global scale', { skip: !process.env.YEP_PLAYWRIGHT_MODULE, timeout: 45000 }, async t => {
  const { chromium } = require(process.env.YEP_PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: 'reduce' });
  await page.route('http://127.0.0.1/**', route => {
    const url = new URL(route.request().url());
    return route.fulfill({ path: path.join(ROOT, url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '')) });
  });
  const names = ['Việt Nam tiếp bước tương lai', 'Hòa ca sắc xuân', 'Một vòng Việt Nam', 'Trai tài gái sắc (remix)', 'Đi thật xa để trở về – Ngoại truyện', 'Nhảy hiện đại', 'Không môn đăng hộ đối'];
  const teams = ['Liên quân khu vực 3', 'Liên quân khu vực 3', 'Him Lam CL', 'The Habitat', 'Hội sở', 'Him Lam CL', 'Liên quân khu vực 3'];
  const colors = ['#ffc928', '#ff4f9a', '#3fe0ff', '#9ff05a', '#ff8a3d', '#a98bff', '#0089cf'];
  await page.addInitScript(() => {
    let common;
    Object.defineProperty(window, 'YEP', { get: () => common, set: value => { common = value; value.live = () => {}; } });
  });
  await page.goto('http://127.0.0.1/screen/');
  await page.evaluate(() => { window.voteUpdate = YEPStage.towers(document.querySelector('#stage')); });
  for (const count of [7, 8, 12, 50]) {
    for (const long of [false, true]) {
      const fixture = {
        eventName: 'IPS Year End Party 2026', visualPreset: 'official', votingOpen: true, votesPerFloor: 10,
        performances: Array.from({ length: count }, (_, i) => ({ id: 'p' + i, name: long ? 'W'.repeat(80) : names[i % 7], team: long ? 'Đ'.repeat(80) : teams[i % 7], color: colors[i % 7] })),
        votes: Object.fromEntries(Array.from({ length: count }, (_, i) => ['p' + i, i === count - 1 ? 150 : 60 + i % 7 * 10]))
      };
      await page.evaluate(f => voteUpdate(f), fixture);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.locator('[data-k=rule]').textContent(), 'Mỗi 10 phiếu sẽ xây thêm 01 tầng cho tòa nhà');
      const pages = Math.ceil(count / (long ? 4 : 8));
      const seen = [];
      for (let j = 0; j < pages; j++) {
        const items = await page.locator('.vote-entry').evaluateAll(entries => {
          const rect = element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom, top: r.top, width: r.width }; };
          return entries.map(entry => ({ id: entry.dataset.p, tower: rect(entry.querySelector('.cub')), card: rect(entry.querySelector('.vote-card')), title: rect(entry.querySelector('.vote-card b')), height: parseFloat(entry.querySelector('.tw3').style.getPropertyValue('--h')), leader: entry.querySelector('.tw3').classList.contains('lead') }));
        });
        for (let i = 0; i < items.length; i++) {
          const item = items[i]; seen.push(item.id);
          assert.ok(Math.abs(item.height - (34 + fixture.votes[item.id] / 10 * ((long ? 290 : 400) / 15))) < 0.06, '15-floor reference, same scale across pages');
          assert.equal(item.leader, fixture.votes[item.id] === 150, 'global leader, not page leader');
          assert.ok(Math.abs(item.tower.bottom - items[0].tower.bottom) < 1, 'one skyline baseline');
          assert.ok(Math.abs((item.tower.left + item.tower.right - item.title.left - item.title.right) / 2) < 2, 'title centered beneath own tower');
          assert.ok(item.card.top > item.tower.bottom && item.card.bottom <= 841, 'labels fit above page controls');
          assert.ok(item.title.left >= 0 && item.title.right <= 1600, 'no edge clipping');
          if (i) assert.ok(items[i - 1].title.right <= item.title.left, 'titles never overlap');
        }
        if (j + 1 < pages) await page.locator('[data-k=next]').click();
      }
      assert.equal(new Set(seen).size, count, 'every performance reachable');
      if (pages > 1) {
        const current = await page.locator('.vote-card b').allTextContents();
        await page.evaluate(f => { f.votes.p0 = 1; voteUpdate(f); }, fixture);
        assert.deepEqual(await page.locator('.vote-card b').allTextContents(), current, 'live updates preserve page');
        assert.equal(await page.locator('[data-k=pause]').getAttribute('aria-pressed'), 'true');
      }
      await page.evaluate(() => voteUpdate({ performances: [], votes: {} }));
    }
  }
});
