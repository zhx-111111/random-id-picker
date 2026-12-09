(function(){
  "use strict";

  var $ = function(id){ return document.getElementById(id); };
  var elStart = $('start'), elEnd = $('end'), elExclude = $('exclude'),
      elCount = $('count'), elUnique = $('unique'),
      elStatPool = $('statPool'), elStatExcluded = $('statExcluded'), elStatRemoved = $('statRemoved'),
      elDraw = $('drawBtn'), elReset = $('resetBtn'), elCopy = $('copyBtn'),
      elDisplay = $('display'), elHint = $('hint'),
      elHintText = $('hintText'), elRefill = $('refillBtn'),
      elRemovedStat = $('removedStat'), elModal = $('removedModal'),
      elRemovedList = $('removedList'), elUndo = $('undoBtn'),
      elRestoreAll = $('restoreAllBtn'), elExport = $('exportBtn'),
      elMeta = $('resultMeta'), elMetaCount = $('metaCount'), elMetaRound = $('metaRound'),
      elHistory = $('historyList'), elFlash = $('flash'), elFlashText = $('flashText');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lowPower = window.innerWidth < 700
    || (navigator.hardwareConcurrency || 8) <= 4
    || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  if(lowPower) document.body.classList.add('lite');

  /* 背景漂移需要持续重采样玻璃背板，仅在高性能大屏开启 */
  var smoothMotion = !lowPower
    && window.innerWidth >= 1024
    && (navigator.hardwareConcurrency || 0) >= 8
    && (!navigator.deviceMemory || navigator.deviceMemory >= 8);
  if(smoothMotion) document.body.classList.add('motion');

  var removed = new Set();
  var lastPicks = [];
  var lastPad = 0;
  var historyData = [];
  var HISTORY_TTL = 12 * 60 * 60 * 1000;   /* 历史记录只保留 12 小时 */

  function pruneHistory(){
    var cut = Date.now() - HISTORY_TTL, i = historyData.length, changed = false;
    while(i--){
      var it = historyData[i];
      if(!it || !isFinite(it.ts) || it.ts < cut){ historyData.splice(i, 1); changed = true; }
    }
    return changed;
  }
  var rolling = false;

  /* ================= 等概率随机 ================= */
  var cryptoObj = window.crypto || window.msCrypto;
  var randBuf = (cryptoObj && cryptoObj.getRandomValues) ? new Uint32Array(1) : null;

  function randInt(n){
    if(n <= 1) return 0;
    if(randBuf){
      var limit = Math.floor(4294967296 / n) * n;
      var v;
      do{ cryptoObj.getRandomValues(randBuf); v = randBuf[0]; } while(v >= limit);
      return v % n;
    }
    return Math.floor(Math.random() * n);
  }

  function shuffle(arr){
    var a = arr.slice();
    for(var i = a.length - 1; i > 0; i--){
      var j = randInt(i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ================= 银河粒子层 ================= */
  var G = (function(){
    var cv = document.getElementById('galaxy');
    if(!cv || !cv.getContext) return { start:function(){}, end:function(){} };
    var ctx = cv.getContext('2d');
    var parts = [], W = 0, H = 0, cx = 0, cy = 0, dpr = 1;
    var raf = 0, t0 = 0, e0 = 0, active = false, ending = false;

    function resize(){
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.floor(W * dpr); cv.height = Math.floor(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W * 0.5; cy = H * 0.46;
    }

    var sprite = (function(){
      var c = document.createElement('canvas');
      c.width = c.height = 32;
      var sc = c.getContext('2d');
      var g = sc.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(.30, 'rgba(232,242,255,.72)');
      g.addColorStop(1, 'rgba(200,222,255,0)');
      sc.fillStyle = g; sc.fillRect(0, 0, 32, 32);
      return c;
    })();

    function build(){
      parts.length = 0;
      var n = W < 620 ? 110 : 200;
      for(var i = 0; i < n; i++){
        var k = Math.pow(Math.random(), 1.25);      /* 0 中心 → 1 外围 */
        var arm = i % 3;
        var speck = Math.random() < 0.05;
        parts.push({
          r: 0.05 + k * 0.95,
          a: arm * 2.094 + k * 3.1 + (Math.random() - 0.5) * (0.32 + k * 0.6),
          spd: 0.5 + (1 - k) * 1.5,
          size: speck ? 1.8 + Math.random() * 1.8 : 0.6 + Math.random() * 1.4,
          alpha: speck ? 0.9 + Math.random() * 0.1 : 0.24 + Math.random() * 0.6,
          speck: speck,
          wob: Math.random() * 6.2832,
          tint: Math.random() < 0.45 ? '196,222,255' : '236,242,252'
        });
      }
    }

    var lastPaint = 0;
    function frame(now){
      if(!active) return;
      if(lowPower && now - lastPaint < 33){ raf = requestAnimationFrame(frame); return; }
      lastPaint = now;
      var t = now - t0;
      var k = ending ? Math.min(1, (now - e0) / 1500) : 0;
      var fade = 1 - k;

      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';

      var R = Math.min(W, H) * (W < 620 ? 0.54 : 0.46);
      var spin = t * 0.00115;
      /* 聚散：先收拢，随后缓慢呼吸 */
      var gather = (0.62 + Math.min(t / 900, 1) * 0.42) * (1 + Math.sin(t * 0.0016) * 0.06);

      var core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.95);
      core.addColorStop(0, 'rgba(210,226,250,' + (0.22 * fade).toFixed(3) + ')');
      core.addColorStop(0.36, 'rgba(158,176,210,' + (0.095 * fade).toFixed(3) + ')');
      core.addColorStop(1, 'rgba(90,105,140,0)');
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.95, 0, 6.2832); ctx.fill();

      for(var i = 0; i < parts.length; i++){
        var p = parts[i];
        var ang = p.a + spin * p.spd;
        var rr = R * p.r * gather
               * (1 + Math.sin(t * 0.0016 + p.wob) * 0.055)
               * (1 + k * 0.6);
        var x = cx + Math.cos(ang) * rr;
        var y = cy + Math.sin(ang) * rr * 0.74;
        var tw = 0.72 + 0.28 * Math.sin(t * 0.0032 + p.wob * 1.7);
        var al = p.alpha * tw * fade;
        if(al <= 0.01) continue;

        if(p.speck){
          var sp = p.size * 4.2;
          ctx.globalAlpha = al;
          ctx.drawImage(sprite, x - sp, y - sp, sp * 2, sp * 2);
          ctx.globalAlpha = 1;
        }else{
          ctx.fillStyle = 'rgba(' + p.tint + ',' + al.toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(x, y, p.size, 0, 6.2832); ctx.fill();
        }
      }

      raf = requestAnimationFrame(frame);
    }

    function start(){
      if(reduceMotion) return;
      resize(); build();
      cancelAnimationFrame(raf);
      t0 = performance.now(); e0 = 0;
      active = true; ending = false;
      raf = requestAnimationFrame(frame);
    }

    function end(){
      if(!active) return;
      ending = true; e0 = performance.now();
      setTimeout(function(){
        active = false; ending = false;
        cancelAnimationFrame(raf);
        ctx.clearRect(0, 0, W, H);
      }, 1560);
    }

    var rt = null;
    window.addEventListener('resize', function(){
      if(!active) return;
      clearTimeout(rt);
      rt = setTimeout(function(){ resize(); build(); }, 160);
    });

    return { start:start, end:end };
  })();


  /* ================= 解析 / 校验 ================= */
  function parseExcluded(text){
    var set = new Set(), invalid = [];
    var tokens = (text || '').split(/[\s,，、;；\/]+/).filter(Boolean);
    for(var i = 0; i < tokens.length; i++){
      var t = tokens[i];
      var m = t.match(/^(\d+)[\-~—–－](\d+)$/);
      if(m){
        var x = parseInt(m[1], 10), y = parseInt(m[2], 10);
        if(y < x){ var tmp = x; x = y; y = tmp; }
        if(y - x > 200000){ invalid.push(t); continue; }
        for(var k = x; k <= y; k++) set.add(k);
      }else if(/^\d+$/.test(t)){
        set.add(parseInt(t, 10));
      }else if(t.length){
        invalid.push(t);
      }
    }
    return { set: set, invalid: invalid };
  }

  function padNum(n, pad){
    var s = String(n);
    if(!pad) return s;
    while(s.length < pad) s = '0' + s;
    return s;
  }

  function getState(){
    var rawS = elStart.value.trim();
    var rawE = elEnd.value.trim();

    if(!/^\d+$/.test(rawS) || !/^\d+$/.test(rawE)){
      return { error: '起始与终止学号需为纯数字' };
    }

    var a = parseInt(rawS, 10), b = parseInt(rawE, 10);
    if(b < a){ var t = a; a = b; b = t; }

    if(b - a + 1 > 200000){
      return { error: '学号范围过大，最多支持 20 万个学号' };
    }

    var pad = (rawS.charAt(0) === '0' || rawE.charAt(0) === '0')
      ? Math.max(rawS.length, rawE.length) : 0;

    var ex = parseExcluded(elExclude.value);
    var exclSet = ex.set;

    var inRangeRemoved = 0;
    removed.forEach(function(n){ if(n >= a && n <= b) inRangeRemoved++; });

    var excludedCount = 0;
    exclSet.forEach(function(n){ if(n >= a && n <= b) excludedCount++; });
    var outOfRange = exclSet.size - excludedCount;

    var pool = [];
    for(var n = a; n <= b; n++){
      if(exclSet.has(n) || removed.has(n)) continue;
      pool.push(n);
    }

    return {
      a: a, b: b, pad: pad, pool: pool,
      excludedCount: excludedCount,
      outOfRange: outOfRange,
      removedCount: inRangeRemoved,
      invalid: ex.invalid
    };
  }

  /* ================= 统计 ================= */
  function refreshStats(silent){
    var st = getState();
    if(st.error){
      elStatPool.textContent = '0';
      if(!rolling) elDraw.disabled = true;
      elStatExcluded.textContent = '—';
      elStatRemoved.textContent = '—';
      if(!silent) setHint(st.error, true);
      return st;
    }
    elStatPool.textContent = st.pool.length;
    if(!rolling) elDraw.disabled = (st.pool.length === 0);
    elStatExcluded.textContent = st.excludedCount;
    elStatRemoved.textContent = st.removedCount;

    if(!silent){
      if(st.invalid.length){
        setHint('无法识别的排除项：' + st.invalid.slice(0, 3).join('、'), true);
      }else if(st.pool.length === 0){
        var canRefill = st.removedCount > 0;
        setHint(canRefill
          ? '候选池已抽完，可放回已抽走的学号'
          : '候选池为空，请放宽范围或减少排除项', true, canRefill);
      }else if(st.outOfRange > 0){
        setHint('已忽略 ' + st.outOfRange + ' 个超出 ' + st.a + '–' + st.b + ' 的学号', false);
      }else{
        setHint('');
      }
    }
    return st;
  }

  function setHint(msg, isErr, showRefill){
    elHintText.textContent = msg || '';
    elHint.className = 'hint' + (isErr ? ' err' : '');
    elRefill.hidden = !showRefill;
  }

  /* ================= 结果卡片自适应 ================= */
  var GAP = 10;

  function computeLayout(n, len){
    var W = Math.max(180, elDisplay.clientWidth - 34);
    var vh = window.innerHeight || 800;
    var boxH = window.innerWidth < 900
      ? Math.min(Math.max(vh * 0.32, 210), 260)
      : 296;
    var maxH = Math.max(120, boxH - 46);
    var maxCols = window.innerWidth < 520 ? 4 : 8;
    var cands = [];
    var L = Math.max(len, 2);
    var cStart = n >= 3 ? 2 : 1;

    for(var c = cStart; c <= Math.min(n, maxCols); c++){
      var r = Math.ceil(n / c);
      var rawW = (W - GAP * (c - 1)) / c;
      if(rawW < 52) continue;

      var capH = n <= 2 ? 150 : (n <= 6 ? 132 : 104);
      var chFit = (maxH - 8 - GAP * (r - 1)) / r;
      if(chFit < 34) continue;
      var ch = Math.floor(Math.min(rawW / 1.75, capH, chFit));
      if(ch < 34) continue;

      var cw = Math.min(rawW, ch * 1.9, 260);
      var fs = Math.min(ch * 0.46, (cw - 18) / (L * 0.63), 34);
      fs = Math.max(11, fs);

      var fill = n / (c * r);
      var score = cw * ch * Math.pow(fill, 3);
      if(r <= 2) score *= 1.12;
      score *= (1 - 0.07 * (c * r - n));

      cands.push({ c: c, r: r, w: cw, h: ch, fs: fs, holes: c * r - n, score: score });
    }

    if(!cands.length){
      var fc = Math.min(n, maxCols), fr = Math.ceil(n / fc);
      var fw = Math.min(76, (W - GAP * (fc - 1)) / fc);
      cands.push({ c: fc, r: fr, w: fw, h: 50, fs: 14, holes: 0, score: 0 });
    }

    cands.sort(function(a, b){
      if(Math.abs(b.score - a.score) > 0.5) return b.score - a.score;
      if(a.holes !== b.holes) return a.holes - b.holes;
      if(Math.abs(b.fs - a.fs) > 0.5) return b.fs - a.fs;
      return b.c - a.c;
    });
    var best = cands[0];

    return { cols: best.c, cell: best.h, w: best.w, fs: best.fs, maxH: maxH, rows: best.r };
  }

  function applyChipLayout(n, len){
    var lay = computeLayout(n, len);
    var W = Math.max(180, elDisplay.clientWidth - 34);
    var maxW = (W - GAP * (lay.cols - 1)) / lay.cols;
    if(lay.w > maxW){
      lay.w = maxW;
      lay.fs = Math.min(lay.fs, (maxW - 18) / (Math.max(len, 2) * 0.63));
    }
    elDisplay.style.setProperty('--cols', lay.cols);
    elDisplay.style.setProperty('--chip-w', Math.round(lay.w) + 'px');
    elDisplay.style.setProperty('--chip-h', Math.round(lay.cell) + 'px');
    elDisplay.style.setProperty('--chip-fs', lay.fs.toFixed(1) + 'px');
    elDisplay.style.setProperty('--chips-max', Math.round(lay.maxH) + 'px');
    return lay;
  }

  function bigNumberSize(len){
    var W = Math.max(180, elDisplay.clientWidth - 44);
    var base = Math.min(88, Math.max(42, window.innerWidth * 0.085));
    var fs = Math.min(base, W / (Math.max(len, 2) * 0.6));
    return Math.max(26, fs);
  }

  /* ================= 渲染 ================= */
  function renderIdle(){
    elDisplay.classList.remove('result');
    ['--cols', '--chip-w', '--chip-h', '--chip-fs', '--chips-max'].forEach(function(k){
      elDisplay.style.removeProperty(k);
    });
    elDisplay.innerHTML =
      '<div class="placeholder">' +
        '<span class="orb"><svg><use href="#i-target"/></svg></span>' +
        '<span>点击「开始抽取」</span>' +
      '</div>';
    elMeta.style.display = 'none';
    elCopy.disabled = true;
  }

  function renderRolling(pool, slots, pad){
    if(!pool.length) return;
    var html = '';
    if(slots === 1){
      html = '<div class="big-num rolling">' + padNum(pool[randInt(pool.length)], pad) + '</div>';
    }else{
      html = '<div class="chips">';
      for(var i = 0; i < slots; i++){
        html += '<div class="chip rolling">' + padNum(pool[randInt(pool.length)], pad) + '</div>';
      }
      html += '</div>';
    }
    elDisplay.innerHTML = html;
  }

  function renderFinal(picks, pad, round, animate){
    if(animate === undefined) animate = true;

    elDisplay.classList.remove('result');
    if(animate) void elDisplay.offsetWidth;
    elDisplay.classList.add('result');

    var len = pad ? Math.max(pad, 1)
                  : Math.max(String(picks[0]).length, String(picks[picks.length - 1]).length);

    if(picks.length === 1){
      elDisplay.style.removeProperty('--cols');
      var fs = bigNumberSize(len);
      elDisplay.innerHTML = '<div class="big-num' + (animate ? ' pop' : '') +
        '" style="font-size:' + fs.toFixed(1) + 'px">' + padNum(picks[0], pad) + '</div>';
    }else{
      applyChipLayout(picks.length, Math.max(len, 2));
      var html = '<div class="chips">';
      for(var i = 0; i < picks.length; i++){
        html += '<div class="chip' + (animate ? ' pop' : '') + '"' +
          (animate ? ' style="animation-delay:' + (i * 45) + 'ms"' : '') + '>' +
          padNum(picks[i], pad) + '</div>';
      }
      html += '</div>';
      elDisplay.innerHTML = html;
    }

    elMeta.style.display = 'flex';
    elMetaCount.textContent = '共 ' + picks.length + ' 人';
    elMetaRound.textContent = '第 ' + round + ' 次抽取';
    elCopy.disabled = false;
  }

  function renderHistory(){
    pruneHistory();
    elExport.disabled = !historyData.length;
    if(!historyData.length){
      elHistory.innerHTML = '<li class="empty">还没有抽取记录</li>';
      return;
    }
    var html = '';
    for(var i = 0; i < historyData.length; i++){
      var item = historyData[i];
      var full = item.ids.join('、');
      var txt = item.ids.length > 4
        ? item.ids.slice(0, 4).join('、') + ' 等 ' + item.ids.length + ' 人'
        : full;
      html += '<li>'
        + '<button type="button" class="h-main" data-toggle="' + i + '">'
        + '<span class="h-ids">' + txt + '</span>'
        + '<span class="h-time">' + item.time + '</span>'
        + '</button>'
        + '<div class="h-full" hidden><span>' + full + '</span>'
        + '<button type="button" class="h-copy" data-copy="' + i + '" aria-label="复制这一条">'
        + '<svg><use href="#i-copy"/></svg></button></div>'
        + '</li>';
    }
    elHistory.innerHTML = html;
  }

  function nowTime(){
    var d = new Date();
    var p = function(v){ return v < 10 ? '0' + v : '' + v; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function flash(msg){
    elFlashText.textContent = msg;
    elFlash.classList.add('show');
    clearTimeout(flash._t);
    flash._t = setTimeout(function(){ elFlash.classList.remove('show'); }, 1900);
  }

  /* ================= 抽取 ================= */
  function draw(){
    if(rolling) return;

    var st = getState();
    if(st.error){ setHint(st.error, true); refreshStats(true); return; }

    if(st.pool.length === 0){
      refreshStats(false);
      return;
    }

    var requested = parseInt(elCount.value, 10);
    if(!isFinite(requested) || requested < 1) requested = 1;

    var n = requested;
    if(n > st.pool.length){
      n = st.pool.length;
      elCount.value = n;
      setHint('抽取人数超过候选人数，已调整为 ' + n + ' 人', false);
    }else{
      setHint('');
    }

    var picks = shuffle(st.pool).slice(0, n);

    if(picks.length > 1){
      var len0 = st.pad ? Math.max(st.pad, 1)
        : Math.max(String(picks[0]).length, String(picks[picks.length - 1]).length);
      applyChipLayout(picks.length, Math.max(len0, 2));
    }

    rolling = true;
    elDraw.disabled = true;
    elDisplay.classList.remove('result');
    elMeta.style.display = 'none';
    document.body.classList.add('drawing');
    G.start();

    var duration = reduceMotion ? 900 : 3400;
    var t0 = performance.now();
    var lastFrame = 0;

    function frame(now){
      var p = Math.min(1, (now - t0) / duration);
      var interval = 34 + 300 * Math.pow(p, 4);
      if(now - lastFrame > interval){
        lastFrame = now;
        renderRolling(st.pool, picks.length, st.pad);
      }
      if(p < 1) requestAnimationFrame(frame);
      else finish();
    }

    function finish(){
      rolling = false;
      elDraw.disabled = false;
      document.body.classList.remove('drawing');
      G.end();

      if(elUnique.checked){
        for(var i = 0; i < picks.length; i++) removed.add(picks[i]);
      }

      lastPicks = picks.slice();
      lastPad = st.pad;

      var sorted = picks.slice().sort(function(x, y){ return x - y; });
      var ids = sorted.map(function(v){ return padNum(v, st.pad); });
      historyData.unshift({ ids: ids, time: nowTime(), ts: Date.now() });
      if(historyData.length > 30) historyData.length = 30;

      renderFinal(sorted, st.pad, historyData.length);
      renderHistory();
      refreshStats(false);
      renderRemovedList();
      saveState();
    }

    requestAnimationFrame(frame);
  }

  /* ================= 设置持久化 ================= */
  var STORE_KEY = 'rollcall.v1';
  var saveTimer = null;

  function saveState(){
    try{
      localStorage.setItem(STORE_KEY, JSON.stringify({
        s: elStart.value,
        e: elEnd.value,
        x: elExclude.value,
        c: elCount.value,
        u: elUnique.checked,
        r: Array.from(removed),
        h: historyData.slice(0, 30)
      }));
    }catch(e){}
  }

  function saveLater(){
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveState, 320);
  }

  function loadState(){
    var raw = null;
    try{ raw = localStorage.getItem(STORE_KEY); }catch(e){ return false; }
    if(!raw) return false;
    var d;
    try{ d = JSON.parse(raw); }catch(e){ return false; }
    if(!d || typeof d !== 'object') return false;

    if(typeof d.s === 'string') elStart.value = d.s;
    if(typeof d.e === 'string') elEnd.value = d.e;
    if(typeof d.x === 'string') elExclude.value = d.x;
    if(typeof d.c === 'string') elCount.value = d.c;
    if(typeof d.u === 'boolean') elUnique.checked = d.u;

    if(Array.isArray(d.r)){
      removed.clear();
      d.r.forEach(function(v){
        var n = parseInt(v, 10);
        if(isFinite(n)) removed.add(n);
      });
    }
    if(Array.isArray(d.h)){
      historyData.length = 0;
      d.h.slice(0, 30).forEach(function(it){
        if(it && Array.isArray(it.ids)){
          historyData.push({ ids: it.ids, time: it.time || '', ts: isFinite(it.ts) ? it.ts : Date.now() });
        }
      });
    }
    if(pruneHistory()) saveState();
    return true;
  }

  /* 过期记录每小时内的巡检（每分钟一次，开销极低） */
  setInterval(function(){
    if(pruneHistory()){ renderHistory(); saveState(); }
  }, 60000);

  /* ================= 已抽走名单 ================= */
  function inRangeList(){
    var st = getState();
    var arr = Array.from(removed).sort(function(x, y){ return x - y; });
    if(st.error) return { arr: arr, pad: 0 };
    return {
      arr: arr.filter(function(n){ return n >= st.a && n <= st.b; }),
      pad: st.pad
    };
  }

  function renderRemovedList(){
    var r = inRangeList();
    elUndo.disabled = !lastPicks.some(function(n){ return removed.has(n); });
    elRestoreAll.disabled = r.arr.length === 0;

    if(!r.arr.length){
      elRemovedList.innerHTML = '<p class="rm-empty">还没有抽走的学号</p>';
      return;
    }
    var html = '';
    for(var i = 0; i < r.arr.length; i++){
      html += '<button type="button" class="rm-chip" data-restore="' + r.arr[i] + '" aria-label="放回 '
        + padNum(r.arr[i], r.pad) + '">'
        + '<span>' + padNum(r.arr[i], r.pad) + '</span>'
        + '<svg><use href="#i-reset"/></svg></button>';
    }
    elRemovedList.innerHTML = html;
  }

  function openModal(){
    renderRemovedList();
    elModal.hidden = false;
    elModal.setAttribute('aria-hidden', 'false');
  }

  function closeModal(){
    elModal.hidden = true;
    elModal.setAttribute('aria-hidden', 'true');
    if(document.activeElement && elModal.contains(document.activeElement)){
      try{ document.activeElement.blur(); }catch(e){}
    }
  }

  function restoreIds(list, msg){
    if(!list.length) return;
    var hit = 0;
    list.forEach(function(n){ if(removed.delete(n)) hit++; });
    if(!hit) return;
    renderRemovedList();
    refreshStats(false);
    saveState();
    flash(msg || ('已放回 ' + hit + ' 个学号'));
    if(!removed.size) closeModal();
  }

  function undoLast(){
    if(!lastPicks.length) return;
    var back = lastPicks.slice();
    var hit = 0;
    back.forEach(function(n){ if(removed.delete(n)) hit++; });
    if(!hit){ flash('上一轮未加入已抽走名单'); return; }
    renderFinal(lastPicks.slice().sort(function(x, y){ return x - y; }), lastPad, historyData.length, false);
    renderRemovedList();
    refreshStats(false);
    saveState();
    flash('已撤销上一轮 ' + hit + ' 个学号');
    if(!removed.size) closeModal();
  }

  function exportCSV(){
    if(!historyData.length){ flash('还没有可导出的记录'); return; }
    var rows = ['轮次,人数,学号,时间'];
    for(var i = historyData.length - 1; i >= 0; i--){
      var it = historyData[i];
      rows.push([
        historyData.length - i,
        it.ids.length,
        '"' + it.ids.join(' ') + '"',
        it.time
      ].join(','));
    }
    try{
      var blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '随机学号抽取记录.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
      flash('已导出 CSV');
    }catch(e){
      flash('导出失败，请换浏览器重试');
    }
  }

  /* ================= 交互 ================= */
  function onConfigChange(){
    if(rolling) return;
    refreshStats(false);
    saveLater();
  }

  elStart.addEventListener('input', onConfigChange);
  elEnd.addEventListener('input', onConfigChange);
  elExclude.addEventListener('input', onConfigChange);
  elUnique.addEventListener('change', onConfigChange);

  elCount.addEventListener('input', function(){
    this.value = this.value.replace(/[^\d]/g, '');
    saveLater();
  });

  $('minus').addEventListener('click', function(){
    var v = parseInt(elCount.value, 10);
    if(!isFinite(v) || v < 1) v = 1;
    elCount.value = Math.max(1, v - 1);
  });
  $('plus').addEventListener('click', function(){
    var v = parseInt(elCount.value, 10);
    if(!isFinite(v) || v < 1) v = 0;
    elCount.value = Math.min(999, v + 1);
  });

  elDraw.addEventListener('click', draw);

  elReset.addEventListener('click', function(){
    if(rolling) return;
    removed.clear();
    historyData.length = 0;
    lastPicks = [];
    elCount.value = '1';
    renderIdle();
    renderHistory();
    refreshStats(false);
    setHint('已重置候选池与历史记录');
    renderRemovedList();
    saveState();
    flash('已重置');
  });

  elCopy.addEventListener('click', function(){
    if(!lastPicks.length) return;
    var txt = lastPicks.slice().sort(function(x, y){ return x - y; })
      .map(function(v){ return padNum(v, lastPad); }).join('、');
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){
        flash('已复制：' + txt);
      }).catch(function(){ fallbackCopy(txt); });
    }else{
      fallbackCopy(txt);
    }
  });

  /* 已抽走名单弹层 */
  elRemovedStat.addEventListener('click', openModal);
  elRemovedStat.addEventListener('keydown', function(e){
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openModal(); }
  });
  elModal.addEventListener('click', function(e){
    var closeBtn = e.target.closest ? e.target.closest('[data-close]') : null;
    if(closeBtn) closeModal();
    var chip = e.target.closest ? e.target.closest('[data-restore]') : null;
    if(chip){
      var n = parseInt(chip.getAttribute('data-restore'), 10);
      if(isFinite(n)) restoreIds([n]);
    }
  });
  elUndo.addEventListener('click', undoLast);
  elRestoreAll.addEventListener('click', function(){
    var r = inRangeList();
    restoreIds(r.arr, r.arr.length ? ('已放回 ' + r.arr.length + ' 个学号') : '');
  });

  /* 候选池抽空后的一键重置 */
  elRefill.addEventListener('click', function(){
    var r = inRangeList();
    restoreIds(r.arr, r.arr.length ? ('已放回 ' + r.arr.length + ' 个学号') : '');
  });

  /* 历史记录：展开 / 单条复制 / 导出 */
  elHistory.addEventListener('click', function(e){
    var t = e.target.closest ? e.target.closest('[data-copy]') : null;
    if(t){
      var i = parseInt(t.getAttribute('data-copy'), 10);
      var item = historyData[i];
      if(item) copyText(item.ids.join('、'));
      return;
    }
    var m = e.target.closest ? e.target.closest('[data-toggle]') : null;
    if(m){
      var box = m.parentNode.querySelector('.h-full');
      if(box) box.hidden = !box.hidden;
    }
  });
  elExport.addEventListener('click', exportCSV);

  function copyText(txt){
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(txt).then(function(){
        flash('已复制：' + txt);
      }).catch(function(){ fallbackCopy(txt); });
    }else{
      fallbackCopy(txt);
    }
  }

  function fallbackCopy(txt){
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try{ document.execCommand('copy'); flash('已复制：' + txt); }
    catch(e){ flash('复制失败，请手动选择'); }
    document.body.removeChild(ta);
  }

  /* 指针方位角 → 光环配色随视角转动 */
  var finePointer = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  Array.prototype.forEach.call(document.querySelectorAll('.glass'), function(card){
    if(finePointer){
      var pendingAngle = null, angleRaf = 0;
      card.addEventListener('pointermove', function(e){
        var r = card.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        pendingAngle = (Math.atan2(dy, dx) * 180 / Math.PI + 90).toFixed(1) + 'deg';
        if(angleRaf) return;
        angleRaf = requestAnimationFrame(function(){
          angleRaf = 0;
          if(pendingAngle) card.style.setProperty('--ring-look', pendingAngle);
        });
      });
      card.addEventListener('pointerleave', function(){
        card.style.setProperty('--ring-look', '0deg');
      });
    }
    /* 触摸：按下扫一次镜面光带 */
    card.addEventListener('pointerdown', function(){
      if(finePointer) return;
      card.classList.remove('sweep');
      void card.offsetWidth;
      card.classList.add('sweep');
      setTimeout(function(){ card.classList.remove('sweep'); }, 1200);
    });
  });

  /* 窗口尺寸变化 → 结果重排 */
  var resizeTimer = null;
  window.addEventListener('resize', function(){
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function(){
      if(rolling || !lastPicks.length) return;
      var sorted = lastPicks.slice().sort(function(x, y){ return x - y; });
      renderFinal(sorted, lastPad, historyData.length, false);
    }, 140);
  });

  [elStart, elEnd, elCount, elExclude].forEach(function(el){
    el.addEventListener('keydown', function(e){
      if(e.key === 'Enter'){ e.preventDefault(); draw(); }
    });
  });

  /* 空格抽取：焦点不在输入框或按钮上时生效 */
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && !elModal.hidden){ closeModal(); return; }
    if(e.key !== ' ' && e.code !== 'Space') return;
    var t = e.target;
    if(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.isContentEditable)) return;
    e.preventDefault();
    draw();
  });

  /* ================= 初始化 ================= */
  loadState();
  pruneHistory();
  refreshStats(false);
  renderIdle();
  renderHistory();
  renderRemovedList();
})();
