/* IPS YEP 2026 — big-screen stage: 3D vote towers and the lucky-draw race.
   Used by /screen/ (public, read-only) and by the dashboard (draw). Needs yep-common.js. */
(function () {
  'use strict';
  var Y = window.YEP, esc = Y.esc;
  var W = 1600, H = 900;

  /* scale the fixed 1600×900 stage into its wrapper */
  function fit(wrap, stage) {
    function go() { var k = Math.min(wrap.clientWidth / W, wrap.clientHeight / H); stage.style.transform = 'translate(' + (wrap.clientWidth - W * k) / 2 + 'px,' + (wrap.clientHeight - H * k) / 2 + 'px) scale(' + k + ')'; }
    if (window.ResizeObserver) new ResizeObserver(go).observe(wrap); else window.addEventListener('resize', go);
    go();
  }
  function setBg(stage, url, preset) {
    stage.setAttribute('data-visual-preset', preset === 'legacy' ? 'legacy' : 'official');
    if (url && /^\/uploads\/[\w.-]+$/.test(url)) { stage.setAttribute('data-bg', ''); stage.style.setProperty('--bg', 'url("' + url + '")'); }
    else { stage.removeAttribute('data-bg'); stage.style.removeProperty('--bg'); }
  }

  /* ───────── vote towers ───────── */
  function towers(stage) {
    stage.innerHTML =
      '<div class="st-title"><div class="eyebrow"><span class="logo-chip"><img src="/images/ips-logo-color.png" alt="IPS · Hơn cả dịch vụ"></span><span data-k="event">IPS Year End Party 2026</span></div>' +
      '<h1>Tiết mục nào đang dẫn lối?</h1><p data-k="rule">Mỗi 10 phiếu sẽ xây thêm 01 tầng cho tòa nhà</p></div>' +
      '<div class="st-qr st-glass"><div class="q" data-k="qr"></div><div><b>Quét để bình chọn</b><span data-k="open">Cổng bình chọn đang đóng</span><div class="big" data-k="total">0</div><span>phiếu đã bầu</span></div></div>' +
      '<div class="vote-board" data-k="board"></div><nav class="vote-pages" aria-label="Trang tiết mục"><button type="button" data-k="previous" aria-label="Trang trước">←</button><span data-k="page"></span><button type="button" data-k="next" aria-label="Trang sau">→</button><button type="button" data-k="pause" aria-pressed="false">Tạm dừng tự chuyển</button></nav>';
    var board = stage.querySelector('[data-k=board]'), key = null, qrUrl = '', prev = {};
    var current = null, page = 0, size = 8, pages = 1, timer = null, disposed = false;
    var paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var pause = stage.querySelector('[data-k=pause]');
    function pauseLabel() {
      pause.textContent = paused ? 'Tiếp tục tự chuyển' : 'Tạm dừng tự chuyển';
      pause.setAttribute('aria-pressed', String(paused));
    }
    function stop() { clearInterval(timer); timer = null; }
    function start() {
      stop();
      if (pages > 1 && !disposed && stage.isConnected) timer = setInterval(function () {
        if (!stage.isConnected || !board.isConnected) { stop(); return; }
        if (!paused && !document.hidden && !stage.querySelector('.vote-pages').contains(document.activeElement)) {
          page = (page + 1) % pages; key = null; update(current);
        }
      }, 15000);
    }
    function move(delta) { paused = true; pauseLabel(); page = (page + delta + pages) % pages; key = null; update(current); }
    stage.querySelector('[data-k=previous]').onclick = function () { move(-1); };
    stage.querySelector('[data-k=next]').onclick = function () { move(1); };
    pause.onclick = function () { paused = !paused; pauseLabel(); };
    pauseLabel();
    function update(st) {
      if (disposed) return;
      current = st;
      setBg(stage, st.bgStage, st.visualPreset);
      stage.querySelector('[data-k=event]').textContent = st.eventName || 'IPS Year End Party 2026';
      var url = (st.publicUrl || location.origin) + '/vote/';
      if (url !== qrUrl) { qrUrl = url; stage.querySelector('[data-k=qr]').innerHTML = Y.qrSvg(url); }
      stage.querySelector('[data-k=open]').textContent = st.votingOpen ? 'Cổng bình chọn đang mở' : 'Cổng bình chọn đang đóng';
      stage.querySelector('[data-k=total]').textContent = st.totalVotes || 0;
      var P = st.performances || [];
      // Fixed one-row paging keeps every entity on the same global scale.
      size = P.some(function (p) { return (p.name || '').length > 60 || (p.team || '').length > 60; }) ? 4 : 8;
      pages = Math.max(1, Math.ceil(P.length / size));
      page = Math.min(page, pages - 1);
      var shown = P.slice(page * size, (page + 1) * size);
      stage.classList.remove('vote-dense');
      stage.classList.add('vote-skyline');
      stage.classList.toggle('vote-long-labels', size === 4);
      var k = JSON.stringify([page, size, P.map(function (p) { return [p.id, p.name, p.team, p.color]; })]);
      if (k !== key) {
        key = k;
        board.style.setProperty('--cols', Math.max(1, shown.length));
        board.style.setProperty('--cell-width', size === 4 ? '370px' : '296px');
        board.style.setProperty('--tower-width', (shown.length > 7 ? 146 : 164) + 'px');
        board.innerHTML = shown.map(function (p, i) {
          var ordinal = page * size + i + 1;
          return '<article class="vote-entry" data-p="' + esc(p.id) + '" style="--c:' + esc(p.color) + '"><div class="tower-scene"><div class="world"><div class="ground"></div><div class="tw3 shade" data-p="' + esc(p.id) + '" style="--w:var(--tower-width);--h:34px"><div class="beam"></div><div class="mark"></div><div class="cub"><i class="bk"></i><i class="lf"></i><i class="rt"></i><i class="tp"></i><i class="fr"></i></div><div class="tower-index">' + ordinal + '</div></div></div></div>' +
            '<div class="vote-card"><div class="card-index">Tiết mục ' + ordinal + '<strong class="leader-cue">Đồng dẫn đầu</strong></div><b>' + esc(p.name) + '</b><span class="team">' + esc(p.team) + '</span><div class="vote-stats"><em>0 tầng</em><small class="vc">0 phiếu bầu</small></div></div></article>';
        }).join('') || '<div class="st-empty st-glass">Chưa có tiết mục</div>';
        stage.querySelector('[data-k=page]').textContent = 'Trang ' + (page + 1) + '/' + pages + ' · Tiết mục ' + (P.length ? page * size + 1 : 0) + '–' + Math.min((page + 1) * size, P.length) + '/' + P.length;
        ['previous', 'next', 'pause'].forEach(function (name) { stage.querySelector('[data-k=' + name + ']').disabled = pages === 1; });
        start();
      }
      var votes = st.votes || {}, max = 0, vpf = Math.max(1, +st.votesPerFloor || 10), MAXH = size === 4 ? 290 : 400, LOBBY = 34;
      P.forEach(function (p) { max = Math.max(max, votes[p.id] || 0); });
      var fh = MAXH / Math.max(15, Math.ceil(max / vpf));
      board.style.setProperty('--fh', fh.toFixed(2) + 'px');
      stage.querySelector('[data-k=rule]').textContent = 'Mỗi ' + vpf + ' phiếu sẽ xây thêm 01 tầng cho tòa nhà';
      var tied = P.filter(function (p) { return (votes[p.id] || 0) === max; }).length > 1;
      Array.prototype.forEach.call(board.querySelectorAll('.vote-entry'), function (entry) {
        var t = entry.querySelector('.tw3'), card = entry.querySelector('.vote-card');
        var id = entry.dataset.p, v = votes[id] || 0, floors = Math.floor(v / vpf);
        t.style.setProperty('--h', (LOBBY + v / vpf * fh).toFixed(1) + 'px');
        t.classList.toggle('lead', max > 0 && v === max);
        card.classList.toggle('lead', max > 0 && v === max);
        card.querySelector('.leader-cue').textContent = tied ? 'Đồng dẫn đầu' : 'Dẫn đầu';
        card.querySelector('em').textContent = floors + ' tầng';
        card.querySelector('.vc').textContent = v + ' phiếu bầu';
        if (prev[id] !== undefined && floors > prev[id]) { t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); }
        prev[id] = floors;
      });
    }
    update.dispose = function () { disposed = true; stop(); };
    return update;
  }

  /* ───────── isometric podium with the prize on top ───────── */
  function podiumHTML(t, left) {
    var c = t ? t.color : '#0089cf';
    var slab = function (inset, z, top, side, n) { return '<div class="slab" data-n="' + n + '" style="--in:' + inset + 'px;--z:' + z + 'px;--top:' + top + ';--side:' + side + '"></div>'; };
    return '<div class="iso">' +
      slab(0, 0, '#1849a9', '#0d2c6e', 8) + slab(34, 44, '#0089cf', '#005f90', 8) + slab(68, 88, c, 'color-mix(in srgb,' + c + ' 55%,#061436)', 8) +
      '<div class="prize-coin"><div class="pc">' + (t ? Y.prizePic(t) : '') + '</div></div></div>' +
      '<div class="podium-txt" style="--c:' + esc(c) + '"><div class="tn">' + esc(t ? t.name : 'Chọn giải') + '</div><b>' + esc(t ? t.item : '') + '</b>' +
      (t ? '<span>Còn <u>' + left + '</u> / ' + esc(t.count) + ' giải</span>' : '') + '</div>';
  }
  function buildSlabs(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.slab'), function (sl) {
      if (sl.dataset.done) return; sl.dataset.done = 1; var n = +sl.dataset.n || 7;
      for (var k = n - 1; k >= 0; k--) { var p = document.createElement('span'); p.style.transform = 'translateZ(' + (-k * 5) + 'px)'; p.style.background = k ? 'var(--side)' : 'var(--top)'; sl.appendChild(p); }
    });
  }

  /* ───────── lucky-draw: round 1 (qualifying wall) + round 2 (race on a long road to the IPS symbol) ───────── */
  var SPK_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>';
  var SPK_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function race(stage) {
    var SFX = window.YEPSfx || { tick: function () {}, whoosh: function () {}, finalists: function () {}, countdown: function () {}, startDrums: function () {}, setTempo: function () {}, stopDrums: function () {}, startWait: function () {}, setUrgent: function () {}, stopWait: function () {}, fanfare: function () {}, applause: function () {}, toggle: function () { return false; }, enabled: false, unlock: function () {} };
    // LEN = length of the track in world px; VIEW = length of the 3D plane actually drawn (a window that scrolls with the camera)
    var LEN = 7000, VIEW = 2600, START = 120, FINISH = 400, LANE = 120;
    stage.innerHTML =
      '<div class="st-title"><div class="eyebrow"><span class="logo-chip"><img src="/images/ips-logo-color.png" alt="IPS · Hơn cả dịch vụ"></span><span data-k="round">Quay số may mắn</span></div><h1 data-k="h1">Mở lối đón lộc</h1></div>' +
      '<div class="podium-zone" data-k="podium"></div>' +
      '<div class="race-zone"><div class="road" data-k="road" style="--len:' + VIEW + 'px"></div><div class="wall-zone"><div class="wall" data-k="wall"></div></div></div><div class="runners-overlay"></div>' +
      '<div class="leaders st-glass" data-k="leaders"><h4>Đang dẫn đầu</h4><ol></ol></div>' +
      '<div class="race-hint" data-k="hint">Ai sẽ chạm biểu tượng IPS đầu tiên?</div>' +
      '<button type="button" class="next-step" data-k="next">Vào đường đua</button>' +
      '<div class="countdown" data-k="cd"></div>' +
      '<div class="tier-bar" data-k="tierbar"></div>' +
      '<button type="button" class="sound-btn" data-k="snd"></button>';
    var q = function (k) { return stage.querySelector('[data-k=' + k + ']'); };
    var road = q('road'), podium = q('podium'), hint = q('hint'), wall = q('wall'), zone = stage.querySelector('.race-zone');
    var leaders = q('leaders'), nextBtn = q('next'), cd = q('cd'), snd = q('snd');
    var running = false, waiting = null, phase = '', clock = null, endNow = null, laneNodes = [], startLine, finishLine, finishGate, grid;
    var kaykit = ['Rogue', 'Barbarian', 'Knight', 'Mage', 'Ranger', 'Druid', 'Engineer', 'Ninja'];
    // Generated from Running_A (0.8000000119 s); see kaykit-manifest.json.
    var runDuration = 800.000011920929, atlasColumns = 6;
    var sheets = [], sprites = [], raceFrame = 0, raceTimer = 0, generation = 0;
    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var overlay = stage.querySelector('.runners-overlay'), spriteElapsed = 0;
    var resources = { state: 'loading', completed: 0, total: 8, progress: 0, message: 'Đang chuẩn bị 8 nhân vật KayKit…' };
    var resourceListeners = [], preparation = null, preparationToken = 0, disposed = false;
    var resourceWork = 0, resourceWorkTotal = 8 * 38 + 2;
    var operationReject = null, operationWatchdog = 0, holdTimer = 0, waitMusicTimer = 0;
    function resourceState() { return Object.assign({}, resources); }
    function notifyResources() {
      resourceListeners.slice().forEach(function (listener) { try { listener(resourceState()); } catch (e) { console.error('Không cập nhật được tiến độ nhân vật.', e); } });
    }
    function deadline(promise, ms, message) {
      return new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { reject(new Error(message)); }, ms);
        Promise.resolve(promise).then(function (value) { clearTimeout(timer); resolve(value); }, function (error) { clearTimeout(timer); reject(error); });
      });
    }
    function cropBitmap(img, sx, sy, token) {
      var accepted = true;
      var pending = createImageBitmap(img, sx, sy, 128, 192).then(function (frame) {
        if (!accepted || token !== preparationToken || disposed) { frame.close(); throw new Error('Đã dừng chuẩn bị khung hình.'); }
        return frame;
      });
      return deadline(pending, 5000, 'Chuẩn bị khung hình quá lâu.').finally(function () { accepted = false; });
    }
    function yieldPreparation() { return new Promise(function (resolve) { setTimeout(resolve, 0); }); }
    function preparationStep() {
      resourceWork++;
      resources.completed = sheets.filter(function (sheet) { return sheet && sheet.ready; }).length;
      resources.progress = Math.min(99, Math.floor(resourceWork / resourceWorkTotal * 100));
      resources.message = 'Đang chuẩn bị nhân vật… ' + resources.completed + '/8';
      notifyResources();
    }
    function closeFrames(sheet) {
      if (!sheet) return;
      (sheet.frames || []).forEach(function (frame) { if (frame.close) frame.close(); });
      sheet.frames = [];
    }
    function prepare(retry) {
      if (disposed) return Promise.reject(new Error('Sân khấu đã đóng.'));
      if (resources.state === 'ready') return Promise.resolve(resourceState());
      if (preparation) return preparation;
      if (resources.state === 'error' && !retry) return Promise.reject(new Error(resources.message));
      var token = ++preparationToken;
      function active() {
        if (token !== preparationToken || disposed) throw new Error('Đã dừng chuẩn bị nhân vật.');
      }
      resourceWork = sheets.filter(function (sheet) { return sheet && sheet.ready; }).length * 38;
      resources.state = 'loading'; resources.progress = Math.floor(resourceWork / resourceWorkTotal * 100);
      resources.message = 'Đang tải và chuẩn bị 8 nhân vật KayKit…'; notifyResources();
      var work = (async function () {
        // Fetch the eight compact atlases in parallel instead of paying eight network round trips.
        // Preparing the individual frames stays sequential and yields to keep the dashboard responsive.
        await Promise.all(kaykit.map(async function (name, index) {
          if (sheets[index] && sheets[index].ready) return;
          closeFrames(sheets[index]);
          var img = new Image(), sheet = { image: img, ready: false, frames: [] };
          sheets[index] = sheet;
          var loaded = new Promise(function (resolve, reject) {
            img.onload = resolve;
            img.onerror = function () { reject(new Error('Không tải được nhân vật ' + name + '. Vui lòng thử lại.')); };
          });
          img.src = '/images/runners/kaykit-' + name.toLowerCase() + '.webp';
          try {
            await deadline(loaded, 45000, 'Tải nhân vật ' + name + ' quá lâu. Vui lòng thử lại.');
            active();
            if (img.decode) await deadline(img.decode(), 15000, 'Không giải mã được nhân vật ' + name + '.');
            active();
            if (img.naturalWidth !== 768 || img.naturalHeight !== 1344) throw new Error('Tài nguyên nhân vật ' + name + ' không hợp lệ.');
            preparationStep();
          } finally { img.onload = img.onerror = null; }
        }).concat([(async function () {
          var font = document.fonts ? document.fonts.load('800 14px Barlow') : Promise.resolve();
          await deadline(font, 20000, 'Không tải được phông số báo danh. Vui lòng tải lại nhân vật.');
          active(); preparationStep();
        })()]));
        var bitmapAvailable = !!window.createImageBitmap;
        for (var index = 0; index < 8; index++) {
          active();
          var sheet = sheets[index];
          if (sheet.ready) continue;
          var img = sheet.image;
          var warm = document.createElement('canvas'); warm.width = 128; warm.height = 192;
          var pen = warm.getContext('2d');
          if (!pen) throw new Error('Trình duyệt không tạo được bộ vẽ nhân vật.');
          for (var f = 0; f < 37; f++) {
            active();
            var source = null, sx = f % atlasColumns * 128, sy = Math.floor(f / atlasColumns) * 192;
            if (bitmapAvailable) {
              try {
                source = await cropBitmap(img, sx, sy, token);
              } catch (e) { bitmapAvailable = false; }
            }
            active();
            if (!source) {
              source = document.createElement('canvas'); source.width = 128; source.height = 192;
              var context = source.getContext('2d');
              if (!context) throw new Error('Không chuẩn bị được khung hình nhân vật.');
              context.drawImage(img, sx, sy, 128, 192, 0, 0, 128, 192);
            }
            sheet.frames.push(source);
            pen.clearRect(0, 0, 128, 192); pen.drawImage(source, 0, 0);
            preparationStep();
            if (f % 4 === 3) await yieldPreparation();
          }
          sheet.ready = true; sheet.image = null; // Only the compact prepared frames are needed during a draw.
          resources.completed = sheets.filter(function (s) { return s && s.ready; }).length;
          resources.message = 'Đã chuẩn bị ' + resources.completed + '/8 nhân vật'; notifyResources();
          await yieldPreparation();
        }
        paintSprites(0);
        await deadline(new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); }), 2000, 'Chưa vẽ được khung hình khởi động.');
        active();
        resourceWork++; resources.state = 'ready'; resources.completed = 8; resources.progress = 100;
        resources.message = '8/8 nhân vật đã sẵn sàng'; notifyResources();
        return resourceState();
      })();
      preparation = deadline(work, 75000, 'Chuẩn bị nhân vật quá thời gian chờ. Vui lòng tải lại.').catch(function (error) {
        if (!disposed && token === preparationToken) {
          preparationToken++;
          resources.state = 'error'; resources.message = error.message || 'Không tải được nhân vật. Vui lòng thử lại.';
          notifyResources();
        }
        throw error;
      }).finally(function () { preparation = null; });
      return preparation;
    }
    function prewarm() { prepare(false).catch(function () {}); }
    function cleanupOperation() {
      clearTimeout(raceTimer); clearTimeout(holdTimer); clearTimeout(operationWatchdog); cancelAnimationFrame(raceFrame);
      clearTimeout(waitMusicTimer); clearInterval(clock); clock = null; endNow = null;
      stage.classList.remove('race-running'); cd.innerHTML = ''; waiting = null; running = false; phase = '';
      nextBtn.classList.remove('on');
      sprites.forEach(function (sprite) { sprite.runner.classList.remove('bob'); });
      try { SFX.stopDrums(); SFX.stopWait(); } catch (e) { /* Sound must not prevent recovery. */ }
    }
    function stopOperation(error) {
      var reject = operationReject; operationReject = null; generation++;
      cleanupOperation();
      if (reject) reject(error || new Error('Đã dừng trình diễn. Kết quả đã bốc được giữ nguyên.'));
    }
    function paintSprites(elapsed) {
      spriteElapsed = elapsed;
      sprites.forEach(function (s, i) {
        var sheet = sheets[i % 8];
        s.image.style.visibility = s.y < 0 || s.y > VIEW - 10 ? 'hidden' : '';
        if (!sheet || !sheet.ready) return;
        var active = s.runner.classList.contains('bob') && !motion.matches;
        var frame = active ? Math.floor((elapsed / runDuration + i / 8) * 36) % 36 : 36;
        // Project the foot on the road, then draw an upright screen-space billboard.
        // No opacity/overflow/preserve-3d grouping can flatten the person or its limbs.
        var dy = s.y - VIEW, scale = 1000 / (1000 - dy * Math.sin(66 * Math.PI / 180));
        var x = 896 + (900 - sprites.length * LANE / 2 + i * LANE + 60 - 896) * scale;
        var y = 216 + (940 + dy * Math.cos(66 * Math.PI / 180) - 216) * scale;
        s.image.style.transform = 'translate3d(' + (x - 64).toFixed(2) + 'px,' + (y - 192).toFixed(2) + 'px,0) scale(' + scale.toFixed(5) + ')';
        if (s.frame === frame) return;
        var pen = s.ctx;
        pen.clearRect(0, 0, 128, 192);
        pen.save();
        try {
          pen.translate(64, 192);
          pen.fillStyle = '#0006'; pen.beginPath(); pen.ellipse(0, -2, 36, 2, 0, 0, Math.PI * 2); pen.fill();
          if (sheet.frames) pen.drawImage(sheet.frames[frame], -64, -192);
          else pen.drawImage(sheet.image, (frame % atlasColumns) * 128, Math.floor(frame / atlasColumns) * 192, 128, 192, -64, -192, 128, 192);
          var bibY = (i === 5 ? 142 : 133) - 192;
          pen.fillStyle = '#fff'; pen.fillRect(-18, bibY - 12, 36, 23);
          pen.strokeStyle = Y.PALETTE[i % Y.PALETTE.length]; pen.lineWidth = 3; pen.strokeRect(-18, bibY - 12, 36, 23);
          pen.fillStyle = '#07152e'; pen.font = '800 14px Barlow, sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillText(s.code, 0, bibY, 32);
        } finally { pen.restore(); }
        s.frame = frame;
        s.canvas.dataset.frame = frame;
      });
    }
    function title(r, h) { q('round').textContent = r; q('h1').textContent = h; }
    function sndLabel() { snd.innerHTML = (SFX.enabled ? SPK_ON : SPK_OFF) + (SFX.enabled ? 'Âm thanh: bật' : 'Âm thanh: tắt'); snd.classList.toggle('off', !SFX.enabled); }
    snd.addEventListener('click', function (e) { e.stopPropagation(); SFX.toggle(); sndLabel(); });
    sndLabel();
    nextBtn.addEventListener('click', function (e) { e.stopPropagation(); go(); });
    function go() { if (waiting) { var w = waiting; waiting = null; nextBtn.classList.remove('on'); w(); } }

    function lanes(codes) {
      prewarm();
      var n = Math.max(codes.length, 1);
      road.style.width = (n * LANE) + 'px';
      road.style.marginLeft = (-(n * LANE) / 2 + 100) + 'px';
      road.innerHTML = '<div class="road-grid"></div><div class="start-line"></div><div class="finish"></div><div class="gate"><div class="post"><i></i></div></div>' + codes.map(function (c, i) {
        return '<div class="lane" style="left:' + (i * LANE) + 'px;--c:' + Y.PALETTE[i % Y.PALETTE.length] + '"><div class="trail"></div>' +
          '<div class="runner" aria-label="' + kaykit[i] + ', người chạy mã ' + esc(c) + '"><div class="stand"><div class="human"><span class="sprite-sheet" aria-hidden="true"></span><span class="bib">' + esc(c) + '</span></div></div></div></div>';
      }).join('');
      laneNodes = Array.prototype.slice.call(road.querySelectorAll('.lane'));
      overlay.innerHTML = '';
      sprites = laneNodes.map(function (l, i) {
        var image = document.createElement('canvas'); image.width = 128; image.height = 192;
        image.dataset.character = kaykit[i]; image.setAttribute('role', 'img'); image.setAttribute('aria-label', kaykit[i] + ', người chạy mã ' + codes[i]); overlay.appendChild(image);
        return { image: image, ctx: image.getContext('2d'), canvas: l.querySelector('.sprite-sheet'), runner: l.querySelector('.runner'), code: codes[i], y: VIEW - START, frame: -1 };
      });
      startLine = road.querySelector('.start-line'); finishLine = road.querySelector('.finish'); finishGate = road.querySelector('.gate');
      grid = road.querySelector('.road-grid');
      place(0, codes.map(function () { return 0; }));
      paintSprites(0);
    }
    /* Draw the road with the camera `cam` px down the track; d[i] = distance run by runner i.
       Plane-local y: 0 = far end, LEN = near edge. Anything that would pass the near edge is hidden. */
    function place(cam, d) {
      // Transform-only smoothing must not chase the moving leader so hard that
      // slower runners fall past the near edge of the track.
      var last = d.length ? Math.min.apply(null, d) : 0;
      cam = Math.min(cam, START + last - 120);
      var y = function (world) { return world + cam - (LEN - VIEW); };   // world y -> y on the drawn plane
      var startY = y(LEN - START);
      grid.style.transform = 'translate3d(0,' + (cam % 160).toFixed(1) + 'px,0)';
      var sl = startLine; sl.style.transform = 'translate3d(0,' + startY.toFixed(1) + 'px,0)'; sl.style.display = startY > VIEW ? 'none' : '';
      var fy = y(FINISH), fin = finishLine, gate = finishGate;
      fin.style.transform = 'translate3d(0,' + fy.toFixed(1) + 'px,0)'; fin.style.display = fy < -40 ? 'none' : '';
      gate.style.transform = 'translate3d(0,' + y(FINISH - 60).toFixed(1) + 'px,0)'; gate.style.display = fy < -40 ? 'none' : '';
      laneNodes.forEach(function (l, i) {
        var ry = y(LEN - START - (d[i] || 0)), tr = l.firstChild;
        sprites[i].y = ry;
        var bottom = Math.min(startY, VIEW), top = Math.max(0, ry);
        tr.style.transform = 'translate3d(0,' + top.toFixed(1) + 'px,0) scaleY(' + (Math.max(0, Math.min(600, bottom - top)) / 600).toFixed(5) + ')';
      });
    }
    prewarm();
    return {
      resourceState: resourceState,
      onResources: function (listener) {
        resourceListeners.push(listener); listener(resourceState());
        return function () { resourceListeners = resourceListeners.filter(function (fn) { return fn !== listener; }); };
      },
      prepare: prepare,
      dispose: function () {
        disposed = true; preparationToken++; resourceListeners = []; stopOperation();
        sheets.forEach(closeFrames);
      },
      /* prize picker inside the stage, shown in full screen so the BTC can switch prizes without leaving it.
         list: [{ id, name, item, color, won, count }]; pick(id) is called on a click; locked hides it during a draw. */
      setTiers: function (list, cur, pick, locked) {
        var bar = q('tierbar');
        bar.classList.toggle('lock', !!locked);
        bar.innerHTML = list.map(function (x, i) {
          return '<button type="button" class="tb' + (x.id === cur ? ' on' : '') + (x.won >= x.count ? ' done' : '') + '" data-t="' + esc(x.id) + '" style="--c:' + esc(x.color) + '">' +
            '<i>' + (i + 1) + '</i><b>' + esc(x.name) + '</b><span>' + esc(x.won) + '/' + esc(x.count) + '</span></button>';
        }).join('') + '<span class="tb-hint">← → hoặc phím số để đổi giải</span>';
        Array.prototype.forEach.call(bar.querySelectorAll('[data-t]'), function (b) {
          b.addEventListener('click', function (e) { e.stopPropagation(); if (!bar.classList.contains('lock')) pick(b.dataset.t); });
        });
      },
      lockTiers: function (on) { q('tierbar').classList.toggle('lock', !!on); },
      setTier: function (t, left, st) { setBg(stage, st && st.bgStage, st && st.visualPreset); podium.innerHTML = podiumHTML(t, left); buildSlabs(podium); },
      idle: function (codes) {
        if (running) return;
        zone.classList.remove('qualifying', 'finals', 'calling'); leaders.classList.remove('on'); nextBtn.classList.remove('on');
        phase = ''; overlay.hidden = false;
        title('Quay số may mắn', 'Mở lối đón lộc');
        lanes(codes.length ? codes : ['???', '???', '???', '???', '???', '???']);
        hint.innerHTML = 'Ai sẽ chạm biểu tượng IPS đầu tiên?';
      },
      busy: function () { return running; },
      phase: function () { return phase; },
      /* stop wherever the draw is (e.g. the server refused it) and go back to idle */
      abort: function () {
        stopOperation();
        try { paintSprites(0); } catch (e) { /* A failed frame must not trap the controller. */ }
        clearInterval(clock); clock = null; waiting = null; endNow = null; running = false; phase = '';
        try { SFX.stopWait(); } catch (e) { /* Optional sound. */ }
        nextBtn.classList.remove('on'); var o = stage.querySelector('.reveal'); if (o) o.remove();
      },
      /* the winner's minute on the winner card is still running */
      waitingWinner: function () { return phase === 'reveal' && !!endNow; },
      /* the BTC's second click (button, click on the stage, or Space): resolves the pause between the two rounds */
      next: go,
      /* "Kết thúc ngay": end the winner's minute early, so the BTC can mark the winner absent and draw again */
      endCall: function () { if (endNow) endNow(); },
      waiting: function () { return !!waiting; },
      /* round 1: every eligible code flickers on a 3D wall, then fades out until only the finalists stay lit.
         Then it HOLDS on the finalists until the BTC clicks. */
      qualify: function (codes, finalists, ms) {
        if (disposed) return Promise.reject(new Error('Sân khấu đã đóng.'));
        if (resources.state !== 'ready') return Promise.reject(new Error('Nhân vật chưa sẵn sàng. Vui lòng đợi thanh tải hoàn tất.'));
        if (!codes.length || !finalists.length) return Promise.reject(new Error('Không có mã số để trình diễn.'));
        if (operationReject) return Promise.reject(new Error('Một lượt trình diễn khác đang chạy.'));
        var token = ++generation;
        overlay.hidden = true; running = true; phase = 'qualify'; ms = motion.matches ? 1200 : (ms || 6000);
        return new Promise(function (resolve, reject) {
          operationReject = reject;
          operationWatchdog = setTimeout(function () {
            if (token === generation) stopOperation(new Error('Vòng loại bị gián đoạn. Kết quả đã bốc được giữ nguyên.'));
          }, ms + 5000);
          try {
            SFX.unlock();
            var n = codes.length, cols = Math.max(6, Math.ceil(Math.sqrt(n * 1.6))), rows = Math.ceil(n / cols);
            var gap = cols > 16 ? 4 : 6, cw = Math.floor((1020 - (cols - 1) * gap) / cols), ch = Math.min(64, Math.floor((560 - (rows - 1) * gap) / rows)), fs = Math.max(10, Math.min(30, Math.floor(Math.min(cw * 0.36, ch * 0.5))));
            wall.style.gap = gap + 'px'; wall.style.gridTemplateColumns = 'repeat(' + cols + ', ' + cw + 'px)';
            wall.style.gridAutoRows = ch + 'px'; wall.style.fontSize = fs + 'px';
            var fin = {}; finalists.forEach(function (c) { fin[c] = 1; });
            wall.innerHTML = codes.map(function (c, i) { return '<span data-c="' + esc(c) + '" style="--c:' + Y.PALETTE[i % 6] + '">' + esc(c) + '</span>'; }).join('');
            var cells = Array.prototype.slice.call(wall.children), losers = cells.filter(function (el) { return !fin[el.dataset.c]; });
            for (var i = losers.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = losers[i]; losers[i] = losers[j]; losers[j] = t; }
            title('Vòng 1 · Vòng loại', 'Ai sẽ bước vào đường đua?'); hint.textContent = 'Mã số của bạn có đang sáng không?';
            leaders.classList.remove('on'); zone.classList.remove('finals'); zone.classList.add('qualifying');
            var t0 = performance.now(), flick = ms * 0.35, cut = ms * 0.9, out = 0, whooshed = false;
            function frame(now) {
              if (token !== generation) return;
              try {
                var el = now - t0, lit = false;
                cells.forEach(function (c) { if (!c.classList.contains('out') && Math.random() < 0.06) { lit = true; c.classList.add('on'); setTimeout(function () { if (token === generation) c.classList.remove('on'); }, 220); } });
                if (lit) SFX.tick();
                if (el > flick) {
                  if (!whooshed) { whooshed = true; SFX.whoosh(); }
                  var k = Math.min(1, (el - flick) / (cut - flick)), want = Math.floor(losers.length * k * k);
                  for (; out < want; out++) losers[out].classList.add('out');
                }
                if (el < cut) { raceFrame = requestAnimationFrame(frame); return; }
                for (; out < losers.length; out++) losers[out].classList.add('out');
                cells.forEach(function (c) { if (fin[c.dataset.c]) c.classList.add('fin'); });
                SFX.finalists(); hint.textContent = 'Những mã số cuối cùng đã lộ diện!';
                holdTimer = setTimeout(function () {
                  if (token !== generation) return;
                  try {
                    clearTimeout(operationWatchdog);
                    hint.innerHTML = 'Những mã số cuối cùng đã lộ diện! <b>Bấm để vào đường đua</b>';
                    nextBtn.textContent = 'Vào đường đua'; nextBtn.disabled = false; nextBtn.classList.add('on');
                    waiting = function () { operationReject = null; resolve(); };
                  } catch (error) { stopOperation(error); }
                }, motion.matches ? 200 : 1200);
              } catch (error) { stopOperation(error); }
            }
            frame(t0);
          } catch (error) { stopOperation(error); }
        });
      },
      /* Server-selected winner; all asynchronous failures settle the promise for explicit recovery. */
      run: function (field, winnerCode, ms) {
        if (disposed) return Promise.reject(new Error('Sân khấu đã đóng.'));
        if (resources.state !== 'ready') return Promise.reject(new Error('Nhân vật chưa sẵn sàng. Vui lòng tải xong trước khi chạy.'));
        if (!field.length || field.length > 8 || field.indexOf(winnerCode) < 0) return Promise.reject(new Error('Danh sách đường đua không hợp lệ. Kết quả đã bốc được giữ nguyên.'));
        if (operationReject) return Promise.reject(new Error('Một lượt trình diễn khác đang chạy.'));
        var token = ++generation, CD = motion.matches ? 0 : 2400;
        ms = motion.matches ? 2000 : (ms || 20000);
        overlay.hidden = false; running = true; phase = 'race';
        return new Promise(function (resolve, reject) {
          operationReject = reject;
          operationWatchdog = setTimeout(function () {
            if (token === generation) stopOperation(new Error('Trình diễn quá thời gian chờ. Hãy công bố kết quả đã bốc.'));
          }, CD + ms + 6200);
          try {
            SFX.unlock(); lanes(field);
            title('Vòng 2 · Chung kết', 'Mở lối đón lộc'); hint.textContent = 'Ai sẽ chạm biểu tượng IPS đầu tiên?';
            zone.classList.remove('qualifying'); zone.classList.add('finals'); leaders.classList.add('on');
            setTimeout(function () { if (token === generation) wall.innerHTML = ''; }, 350);
            var runners = laneNodes.map(function (lane) { return lane.querySelector('.runner'); }), D = LEN - START - FINISH;
            function prof() {
              var m = 14, k = [], cum = [0], i;
              for (i = 0; i <= m; i++) k.push(0.45 + Math.random() * 1.1);
              for (i = 0; i < m; i++) cum.push(cum[i] + (k[i] + k[i + 1]) / 2);
              return function (f) {
                if (f >= 1) return 1;
                var x = Math.max(0, f) * m, j = Math.floor(x), r = x - j;
                var segment = k[j] * r + (k[j + 1] - k[j]) * (r * r * r - r * r * r * r / 2);
                return (cum[j] + segment) / cum[m];
              };
            }
            var R = field.map(function (c) { return { T: c === winnerCode ? ms : ms * (1.02 + Math.random() * 0.12), p: prof(), code: c }; });
            var ol = leaders.querySelector('ol'), lastBoard = 0, boardKey = '', cam = 0;
            if (CD) {
              SFX.countdown();
              ['3', '2', '1'].forEach(function (n, i) { setTimeout(function () { if (token === generation) cd.innerHTML = '<span>' + n + '</span>'; }, i * 800); });
              setTimeout(function () { if (token === generation) cd.innerHTML = ''; }, CD);
            }
            raceTimer = setTimeout(function () {
              if (token !== generation) return;
              try {
                stage.classList.add('race-running'); runners.forEach(function (runner) { runner.classList.add('bob'); });
                SFX.startDrums();
                var t0 = performance.now(), crossed = false, lastFrame = t0;
                function frame(now) {
                  if (token !== generation) return;
                  try {
                    var el = now - t0, best = 0, pos = [], dt = Math.max(0, now - lastFrame), dist = [];
                    lastFrame = now;
                    R.forEach(function (runner, i) {
                      var f = runner.p(Math.min(1, el / runner.T)), d = f * D;
                      pos.push({ i: i, f: f }); dist.push(d);
                      if (el >= runner.T) runners[i].classList.remove('bob');
                      best = Math.max(best, d);
                    });
                    var want = Math.max(0, Math.min(LEN - FINISH - 1100, best + START - 600));
                    cam += (want - cam) * (1 - Math.exp(-dt / 180));
                    place(cam, dist); paintSprites(el); SFX.setTempo(el / ms);
                    if (now - lastBoard > 160) {
                      lastBoard = now; pos.sort(function (a, b) { return b.f - a.f || R[a.i].T - R[b.i].T; });
                      var key = pos.slice(0, 3).map(function (p) { return p.i; }).join(',');
                      if (key !== boardKey) {
                        boardKey = key; runners.forEach(function (runner) { runner.classList.remove('lead'); }); runners[pos[0].i].classList.add('lead');
                        ol.innerHTML = pos.slice(0, 3).map(function (p, k) { return '<li style="--c:' + Y.PALETTE[p.i % Y.PALETTE.length] + '"><i>' + (k + 1) + '</i><span>' + esc(R[p.i].code) + '</span></li>'; }).join('');
                      }
                    }
                    if (!crossed && el >= ms) { crossed = true; SFX.stopDrums(); SFX.fanfare(); hint.textContent = 'Về đích!'; }
                    if (el < ms + 1200) { raceFrame = requestAnimationFrame(frame); return; }
                    runners.forEach(function (runner) { runner.classList.remove('bob'); }); paintSprites(0);
                    operationReject = null; clearTimeout(operationWatchdog);
                    stage.classList.remove('race-running'); running = false; phase = ''; resolve();
                  } catch (error) { stopOperation(error); }
                }
                frame(t0);
              } catch (error) { stopOperation(error); }
            }, CD);
          } catch (error) { stopOperation(error); }
        });
      },
      /* Winner card. With `actions` (the dashboard) the winner has `sec` seconds (1 minute) to come on stage, with waiting
         music: "Trao giải" any time; "Vắng mặt, quay lại" once the minute is over ("Kết thúc ngay" ends it early).
         Resolves 'ok' or 'absent'. */
      reveal: function (w, t, actions, sec) {
        var o = document.createElement('div'); o.className = 'reveal';
        sec = Math.max(1, Math.round(sec || 60));
        o.innerHTML = '<div class="rv-card' + (actions ? ' wait' : '') + '"><div class="t">' + esc(t.name) + ' thuộc về mã số</div><div class="n">' + esc(w.code) + '</div>' +
          '<div class="p">' + esc(w.name) + '</div><div class="d">' + esc(Y.unitOf(w)) + '</div>' +
          '<div class="pr"><div class="pc">' + Y.prizePic(t) + '</div>' + esc(t.item) + '</div>' +
          (actions ? '<div class="rv-wait"><div class="cu-clock"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="tr"/><circle cx="60" cy="60" r="52" class="fg" data-k="arc"/></svg><b data-k="left">' + sec + '</b><span>giây</span></div>' +
            '<div class="rv-call"><b>Mời mã số ' + esc(w.code) + ' lên sân khấu nhận giải</b><span data-k="msg">Quá 1 phút không lên, giải sẽ được quay lại.</span></div></div>' +
            '<div class="acts"><button type="button" data-a="ok">Trao giải</button><button type="button" class="ghost" data-a="skip">Kết thúc ngay</button><button type="button" class="ghost" data-a="absent" disabled>Vắng mặt, quay lại</button></div>' : '') + '</div>';
        var token = ++generation;
        running = true; phase = 'reveal';
        return new Promise(function (resolve, reject) {
          operationReject = reject;
          try {
            stage.appendChild(o); Y.confetti(o, 90); SFX.applause();
            function finish(action) {
              if (token !== generation) return;
              try {
                clearInterval(clock); clock = null; endNow = null; clearTimeout(waitMusicTimer); SFX.stopWait();
                operationReject = null; running = false; phase = ''; o.remove(); resolve(action);
              } catch (error) { stopOperation(error); }
            }
            if (!actions) { holdTimer = setTimeout(function () { finish('ok'); }, 8000); return; }
            var card = o.querySelector('.rv-card'), arc = o.querySelector('[data-k=arc]'), left = o.querySelector('[data-k=left]');
            var C = 2 * Math.PI * 52, end = Date.now() + sec * 1000;
            waitMusicTimer = setTimeout(function () {
              if (token !== generation) return;
              try { SFX.startWait(); } catch (error) { stopOperation(error); }
            }, motion.matches ? 0 : 2200);
            arc.style.strokeDasharray = C;
            function tick() {
              if (token !== generation) return;
              try {
                var ms = Math.max(0, end - Date.now()), s = Math.ceil(ms / 1000);
                left.textContent = s;
                arc.style.strokeDashoffset = (C * (1 - ms / (sec * 1000))).toFixed(1);
                card.classList.toggle('urgent', s <= 10);
                if (s <= 10) SFX.setUrgent(true);
                if (ms > 0) return;
                clearInterval(clock); clock = null; endNow = null; clearTimeout(waitMusicTimer); SFX.stopWait();
                card.classList.add('done');
                o.querySelector('[data-a=absent]').disabled = false;
                o.querySelector('[data-k=msg]').textContent = 'Hết thời gian chờ. Người trúng chưa lên sân khấu? Bấm "Vắng mặt, quay lại".';
              } catch (error) { stopOperation(error); }
            }
            endNow = function () { end = Date.now(); tick(); };
            o.addEventListener('click', function (e) {
              var a = e.target.closest('button'); if (!a || a.disabled || token !== generation) return; e.stopPropagation();
              if (a.dataset.a === 'skip') { if (endNow) endNow(); return; }
              finish(a.dataset.a);
            });
            clock = setInterval(tick, 200); tick();
          } catch (error) { stopOperation(error); }
        });
      }
    };
  }

  window.YEPStage = { fit: fit, towers: towers, race: race };
})();
