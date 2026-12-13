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
      elHistory = $('historyList'), elFlash = $('flash'), elFlashText = $('flashText'),
      elSetSel = $('setSel'), elSetNew = $('setNewBtn'), elSetRename = $('setRenameBtn'),
      elSetDel = $('setDelBtn'), elSetForm = $('setForm'), elSetName = $('setNameInput'),
      elSetCreate = $('setCreateBtn'), elSetCreateTemp = $('setCreateTempBtn'),
      elSetCancel = $('setFormCancel'), elSetInfo = $('setInfo'),
      elExChips = $('exChips'), elHistClear = $('histClear'),
      elStUndo = $('stUndo'), elStRedo = $('stRedo'), elStBack = $('stBack'), elAcc = $('accBtn');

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

  /* ================= 常量 ================= */
  var SETS_KEY = 'rollcall.v2';
  var TEMP_KEY = 'rollcall.temp.v1';
  var LEGACY_KEY = 'rollcall.v1';
  var TTL = 7 * 24 * 60 * 60 * 1000;   /* 每套抽取集保留 7 天 */
  var MAX_HISTORY = 60;
  var MAX_UNDO = 30;
  var EX_CHIP_LIMIT = 24;

  /* ================= 状态 ================= */
  var store = { v: 2, active: '', list: [] };
  var cur = null;            /* 当前抽取集 */
  var rolling = false;
  var accOn = false;         /* 累计展示 */
  var saveTimer = null;

  function uid(){
    return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function blankSet(name, temp){
    return {
      id: uid(),
      name: name,
      temp: !!temp,
      lastAt: Date.now(),
      cfg: { s: '1', e: '52', x: '', c: '1', u: true, acc: false },
      removed: [],
      history: [],
      session: [],
      lastPicks: [],
      lastPad: 0,
      undo: [],
      redo: []
    };
  }

  function num(v, d){ var n = parseInt(v, 10); return isFinite(n) ? n : d; }

  function normalizeHist(it){
    if(!it || !Array.isArray(it.ids)) return null;
    return {
      ids: it.ids.map(String),
      ts: isFinite(it.ts) ? it.ts : Date.now(),
      time: typeof it.time === 'string' ? it.time : '',
      pool: isFinite(it.pool) ? it.pool : 0,
      round: isFinite(it.round) ? it.round : 0
    };
  }

  function normalizeSet(o){
    var s = blankSet(typeof o.name === 'string' && o.name ? o.name : '抽取集', !!o.temp);
    if(typeof o.id === 'string' && o.id) s.id = o.id;
    s.lastAt = isFinite(o.lastAt) ? o.lastAt : Date.now();
    var c = o.cfg || {};
    s.cfg = {
      s: typeof c.s === 'string' ? c.s : '1',
      e: typeof c.e === 'string' ? c.e : '52',
      x: typeof c.x === 'string' ? c.x : '',
      c: typeof c.c === 'string' ? c.c : '1',
      u: c.u !== false,
      acc: !!c.acc
    };
    if(Array.isArray(o.removed)) s.removed = o.removed.map(function(v){ return num(v, -1); }).filter(function(v){ return v >= 0; });
    if(Array.isArray(o.history)) s.history = o.history.map(normalizeHist).filter(Boolean).slice(0, MAX_HISTORY);
    if(Array.isArray(o.session)){
      s.session = o.session.filter(function(g){ return g && Array.isArray(g.picks); }).map(function(g){
        return { round: num(g.round, 0), picks: g.picks.map(function(v){ return num(v, -1); }).filter(function(v){ return v >= 0; }), pool: num(g.pool, 0) };
      });
    }
    if(Array.isArray(o.lastPicks)) s.lastPicks = o.lastPicks.map(function(v){ return num(v, -1); }).filter(function(v){ return v >= 0; });
    s.lastPad = num(o.lastPad, 0);
    return s;
  }

  function getSet(id){
    for(var i = 0; i < store.list.length; i++) if(store.list[i].id === id) return store.list[i];
    return null;
  }

  /* ================= 读取 / 保存 ================= */
  function pruneSets(){
    var cut = Date.now() - TTL;
    var before = store.list.length;
    store.list = store.list.filter(function(s){
      if(s.temp) return true;
      return !(s.lastAt && s.lastAt < cut);
    });
    store.list.forEach(function(s){
      s.history = s.history.filter(function(it){ return it && isFinite(it.ts) && it.ts >= cut; });
    });
    return before !== store.list.length;
  }

  /* 临时抽取集常驻：不存在就新建一套（默认落在它上面） */
  function ensureTemp(){
    var t = null;
    store.list.forEach(function(s){ if(s.temp) t = s; });
    if(!t){
      t = blankSet('临时抽取集', true);
      store.list.push(t);
    }
    return t;
  }

  function loadAll(){
    var d = null;
    try{ d = JSON.parse(localStorage.getItem(SETS_KEY) || 'null'); }catch(e){}

    if(d && d.v === 2 && Array.isArray(d.list)){
      store = { v: 2, active: d.active || '', list: d.list.map(normalizeSet) };
    }else{
      store = { v: 2, active: '', list: [] };
      var raw = null;
      try{ raw = localStorage.getItem(LEGACY_KEY); }catch(e){}
      if(raw){
        var s = blankSet('默认班级', false);
        s.id = 'main';
        store.active = 'main';
        store.list.push(s);
        try{
          var o = JSON.parse(raw);
          if(o && typeof o === 'object'){
            if(typeof o.s === 'string') s.cfg.s = o.s;
            if(typeof o.e === 'string') s.cfg.e = o.e;
            if(typeof o.x === 'string') s.cfg.x = o.x;
            if(typeof o.c === 'string') s.cfg.c = o.c;
            if(typeof o.u === 'boolean') s.cfg.u = o.u;
            if(Array.isArray(o.r)) s.removed = o.r.map(function(v){ return num(v, -1); }).filter(function(v){ return v >= 0; });
            if(Array.isArray(o.h)) s.history = o.h.map(normalizeHist).filter(Boolean).slice(0, MAX_HISTORY);
          }
        }catch(e){}
      }
    }

    var t = null;
    try{ t = JSON.parse(sessionStorage.getItem(TEMP_KEY) || 'null'); }catch(e){}
    if(t && t.id){ t = normalizeSet(t); t.temp = true; store.list.push(t); }

    pruneSets();

    /* 默认落在临时抽取集：临时集常驻候选项，打开页面即选中 */
    var temp = ensureTemp();
    store.active = temp.id;
  }

  function saveNow(){
    if(cur) cur.lastAt = Date.now();
    var persistent = { v: 2, active: store.active, list: store.list.filter(function(s){ return !s.temp; }) };
    try{ localStorage.setItem(SETS_KEY, JSON.stringify(persistent)); }catch(e){}

    var temp = null;
    store.list.forEach(function(s){ if(s.temp) temp = s; });
    try{
      if(temp) sessionStorage.setItem(TEMP_KEY, JSON.stringify(temp));
      else sessionStorage.removeItem(TEMP_KEY);
    }catch(e){}
  }

  function saveLater(){
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 320);
  }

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
        var k = Math.pow(Math.random(), 1.25);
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
    var removedSet = new Set(cur ? cur.removed : []);

    var inRangeRemoved = 0;
    removedSet.forEach(function(n){ if(n >= a && n <= b) inRangeRemoved++; });

    var excludedCount = 0;
    exclSet.forEach(function(n){ if(n >= a && n <= b) excludedCount++; });
    var outOfRange = exclSet.size - excludedCount;

    var pool = [];
    for(var n = a; n <= b; n++){
      if(exclSet.has(n) || removedSet.has(n)) continue;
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
  var LAYOUT_KEYS = ['--cols', '--chip-w', '--chip-h', '--chip-fs', '--chips-max'];

  function clearLayout(){
    LAYOUT_KEYS.forEach(function(k){ elDisplay.style.removeProperty(k); });
  }

  function computeLayout(n, len){
    var W = Math.max(180, elDisplay.clientWidth - 34);
    var vh = window.innerHeight || 800;
    var boxH = window.innerWidth < 900
      ? Math.min(Math.max(vh * 0.38, 280), 340)
      : 420;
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
    var base = Math.min(132, Math.max(56, window.innerWidth * 0.1));
    var fs = Math.min(base, W / (Math.max(len, 2) * 0.6));
    return Math.max(26, fs);
  }

  /* ================= 渲染：结果 ================= */
  function sortedNum(arr){
    return arr.slice().sort(function(x, y){ return x - y; });
  }

  function renderIdle(){
    clearLayout();
    elDisplay.classList.remove('result');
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

  function chipsHtml(picks, pad, animate){
    var html = '<div class="chips">';
    for(var i = 0; i < picks.length; i++){
      html += '<div class="chip' + (animate ? ' pop' : '') + '"' +
        (animate ? ' style="animation-delay:' + (i * 35) + 'ms"' : '') + '>' +
        padNum(picks[i], pad) + '</div>';
    }
    return html + '</div>';
  }

  function totalInSession(){
    var n = 0;
    (cur ? cur.session : []).forEach(function(g){ n += g.picks.length; });
    return n;
  }

  function renderResult(animate, keepScroll){
    if(!cur) return;
    var picks = cur.lastPicks || [];
    if(!picks.length){ renderIdle(); return; }

    var pad = cur.lastPad || 0;
    var len = pad ? Math.max(pad, 1)
                  : Math.max(String(picks[0]).length, String(picks[picks.length - 1]).length);

    elDisplay.classList.remove('result');
    if(animate) void elDisplay.offsetWidth;
    elDisplay.classList.add('result');
    elMeta.style.display = 'flex';

    if(accOn && cur.session.length){
      clearLayout();
      var html = '<div class="rounds">';
      for(var i = cur.session.length - 1; i >= 0; i--){
        var g = cur.session[i];
        var isLatest = i === cur.session.length - 1;
        html += '<div class="round' + (isLatest ? ' latest' : '') + '">' +
          '<div class="round-head"><b>第 ' + (g.round || (i + 1)) + ' 轮</b>' +
          '<span>' + g.picks.length + ' 人</span>' +
          (g.pool ? '<i>候选 ' + g.pool + ' 人</i>' : '') +
          '</div>' + chipsHtml(sortedNum(g.picks), pad, animate && isLatest) + '</div>';
      }
      html += '</div>';
      elDisplay.innerHTML = html;

      elMetaCount.textContent = '累计 ' + totalInSession() + ' 人 · 本轮 ' + picks.length + ' 人';
      elMetaRound.textContent = '第 ' + (cur.history.length || 1) + ' 次抽取';
      elCopy.disabled = false;
      return;
    }

    if(picks.length === 1){
      clearLayout();
      var fs = bigNumberSize(len);
      elDisplay.innerHTML = '<div class="big-num' + (animate ? ' pop' : '') +
        '" style="font-size:' + fs.toFixed(1) + 'px">' + padNum(picks[0], pad) + '</div>';
    }else{
      applyChipLayout(picks.length, Math.max(len, 2));
      elDisplay.innerHTML = chipsHtml(sortedNum(picks), pad, animate);
    }

    elMetaCount.textContent = '共 ' + picks.length + ' 人';
    elMetaRound.textContent = '第 ' + (cur.history.length || 1) + ' 次抽取';
    elCopy.disabled = false;
  }

  /* ================= 渲染：历史 ================= */
  function dayKey(ts){
    var d = new Date(ts);
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }

  function dayLabel(ts){
    var d = new Date(ts), now = new Date();
    var one = 86400000;
    var startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if(ts >= startOfToday) return '今天';
    if(ts >= startOfToday - one) return '昨天';
    var y = d.getFullYear() === now.getFullYear() ? '' : (d.getFullYear() + '年');
    return y + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function dateText(ts){
    var d = new Date(ts);
    var p = function(v){ return v < 10 ? '0' + v : '' + v; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function pruneHistory(){
    if(!cur) return false;
    var cut = Date.now() - TTL;
    var before = cur.history.length;
    cur.history = cur.history.filter(function(it){ return it && isFinite(it.ts) && it.ts >= cut; });
    return before !== cur.history.length;
  }

  function renderHistory(){
    if(!cur) return;
    pruneHistory();
    elExport.disabled = !cur.history.length;
    elHistClear.disabled = !cur.history.length;

    if(!cur.history.length){
      elHistory.innerHTML = '<li class="empty">还没有抽取记录</li>';
      return;
    }

    var html = '', lastKey = '';
    for(var i = 0; i < cur.history.length; i++){
      var item = cur.history[i];
      var key = dayKey(item.ts);
      if(key !== lastKey){
        html += '<li class="h-date">' + dayLabel(item.ts) + '</li>';
        lastKey = key;
      }
      var full = item.ids.join('、');
      var txt = item.ids.length > 4
        ? item.ids.slice(0, 4).join('、') + ' 等 ' + item.ids.length + ' 人'
        : full;
      html += '<li>'
        + '<button type="button" class="h-main" data-toggle="' + i + '">'
        + '<span class="h-ids">' + txt + '</span>'
        + '<span class="h-pool">' + (item.pool ? '候选 ' + item.pool : '') + '</span>'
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

  /* ================= 渲染：舞台按钮 / 抽取集 / 排除芯片 ================= */
  function renderStageButtons(){
    if(!cur) return;
    var hasRound = cur.lastPicks.length > 0;
    var backable = hasRound && cur.lastPicks.some(function(n){ return cur.removed.indexOf(n) >= 0; });
    elStUndo.disabled = !cur.undo.length;
    elStRedo.disabled = !cur.redo.length;
    elStBack.disabled = !backable;
    elUndo.disabled = !backable;
    elCopy.disabled = !hasRound;
    elAcc.setAttribute('aria-pressed', accOn ? 'true' : 'false');
    var label = elAcc.querySelector('span');
    if(label) label.textContent = accOn ? '累计中' : '累计';
  }

  function relTime(ts){
    if(!ts) return '—';
    var diff = Date.now() - ts;
    if(diff < 60000) return '刚刚';
    if(diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    var d = new Date(ts), now = new Date();
    var p = function(v){ return v < 10 ? '0' + v : '' + v; };
    var hm = p(d.getHours()) + ':' + p(d.getMinutes());
    if(dayKey(ts) === dayKey(now.getTime())) return '今天 ' + hm;
    if(dayKey(ts) === dayKey(now.getTime() - 86400000)) return '昨天 ' + hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }

  function escapeHtml(s){
    return String(s).replace(/[&<>\"]/g, function(c){
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c];
    });
  }

  function renderSetBar(){
    if(!cur) return;
    var html = '';
    var ordered = store.list.filter(function(s){ return !!s.temp; })
      .concat(store.list.filter(function(s){ return !s.temp; }));
    ordered.forEach(function(s){
      html += '<option value="' + s.id + '"' + (s.id === cur.id ? ' selected' : '') + '>' +
        escapeHtml(s.name) + (s.temp && s.name.indexOf('临时') < 0 ? '（临时）' : '') + '</option>';
    });
    elSetSel.innerHTML = html;

    var parts = [];
    parts.push(cur.temp ? '临时集：关闭页面即清除' : '保留 7 天，超时自动清理');
    parts.push('已抽走 ' + cur.removed.length + ' 人');
    parts.push('历史 ' + cur.history.length + ' 条');
    parts.push('上次使用 ' + relTime(cur.lastAt));
    elSetInfo.textContent = parts.join(' · ');
  }

  function renderExChips(){
    var st = getState();
    var nums = [];
    var parsed = parseExcluded(elExclude.value);
    parsed.set.forEach(function(n){ nums.push(n); });
    nums.sort(function(a, b){ return a - b; });

    var pad = st.error ? 0 : st.pad;
    var html = '';
    var show = nums.slice(0, EX_CHIP_LIMIT);
    for(var i = 0; i < show.length; i++){
      html += '<button type="button" class="ex-chip" data-ex="' + show[i] + '" aria-label="移除排除项 ' + show[i] + '">' +
        '<span>' + padNum(show[i], pad) + '</span><svg><use href="#i-x"/></svg></button>';
    }
    if(nums.length > EX_CHIP_LIMIT){
      html += '<span class="ex-chip more">+ ' + (nums.length - EX_CHIP_LIMIT) + '</span>';
    }
    elExChips.innerHTML = html;
  }

  /* ================= 已抽走名单 ================= */
  function inRangeList(){
    var st = getState();
    var arr = cur ? sortedNum(cur.removed) : [];
    if(st.error) return { arr: arr, pad: 0 };
    return {
      arr: arr.filter(function(n){ return n >= st.a && n <= st.b; }),
      pad: st.pad
    };
  }

  function renderRemovedList(){
    if(!cur) return;
    var r = inRangeList();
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
    list.forEach(function(n){
      var i = cur.removed.indexOf(n);
      if(i >= 0){ cur.removed.splice(i, 1); hit++; }
    });
    if(!hit) return;
    renderRemovedList();
    refreshStats(false);
    renderStageButtons();
    renderSetBar();
    saveNow();
    flash(msg || ('已放回 ' + hit + ' 个学号'));
    if(!cur.removed.length) closeModal();
  }

  /* ================= 撤销 / 重做 ================= */
  function snap(){
    return {
      removed: cur.removed.slice(),
      history: cur.history.slice(),
      session: cur.session.map(function(g){
        return { round: g.round, picks: g.picks.slice(), pool: g.pool };
      }),
      lastPicks: cur.lastPicks.slice(),
      lastPad: cur.lastPad
    };
  }

  function applySnap(s){
    cur.removed = s.removed.slice();
    cur.history = s.history.slice();
    cur.session = s.session.map(function(g){
      return { round: g.round, picks: g.picks.slice(), pool: g.pool };
    });
    cur.lastPicks = s.lastPicks.slice();
    cur.lastPad = s.lastPad;
    renderResult(false);
    renderHistory();
    refreshStats(false);
    renderRemovedList();
    renderStageButtons();
    renderSetBar();
    saveNow();
  }

  function pushUndo(){
    cur.undo.push(snap());
    if(cur.undo.length > MAX_UNDO) cur.undo.shift();
    cur.redo.length = 0;
  }

  function undoLast(){
    if(!cur.undo.length) return;
    cur.redo.push(snap());
    if(cur.redo.length > MAX_UNDO) cur.redo.shift();
    applySnap(cur.undo.pop());
    flash('已撤销上一轮');
  }

  function redoLast(){
    if(!cur.redo.length) return;
    cur.undo.push(snap());
    if(cur.undo.length > MAX_UNDO) cur.undo.shift();
    applySnap(cur.redo.pop());
    flash('已重做');
  }

  /* ================= 抽取 ================= */
  function draw(){
    if(rolling || !cur) return;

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

    var drawnPool = st.pool;
    var hiddenSet = window.__rollcallHidden;
    if(hiddenSet && hiddenSet.size){
      var filtered = st.pool.filter(function(v){ return !hiddenSet.has(v); });
      if(filtered.length) drawnPool = filtered;
    }

    var picks = shuffle(drawnPool).slice(0, n);
    var forcedVal = window.__rollcallForced;
    if(typeof forcedVal === 'number'){
      if(drawnPool.indexOf(forcedVal) >= 0 && picks.length && picks.indexOf(forcedVal) < 0){
        picks[0] = forcedVal;
      }
      window.__rollcallForced = null;
    }
    pushUndo();
    cur.cfg.c = elCount.value;

    if(picks.length > 1 && !accOn){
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
        renderRolling(drawnPool, picks.length, st.pad);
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
        picks.forEach(function(v){ if(cur.removed.indexOf(v) < 0) cur.removed.push(v); });
      }

      cur.lastPicks = picks.slice();
      cur.lastPad = st.pad;

      var sorted = sortedNum(picks);
      var ids = sorted.map(function(v){ return padNum(v, st.pad); });
      var round = cur.history.length + 1;
      cur.history.unshift({ ids: ids, ts: Date.now(), time: nowTime(), pool: st.pool.length, round: round });
      if(cur.history.length > MAX_HISTORY) cur.history.length = MAX_HISTORY;
      cur.session.push({ round: round, picks: picks.slice(), pool: st.pool.length });
      if(cur.session.length > MAX_HISTORY) cur.session.shift();

      renderResult(true);
      renderHistory();
      refreshStats(false);
      renderRemovedList();
      renderStageButtons();
      renderSetBar();
      saveNow();

      if(navigator.vibrate){ try{ navigator.vibrate(12); }catch(e){} }
    }

    requestAnimationFrame(frame);
  }

  /* ================= 配置变更 ================= */
  function readUI(){
    if(!cur) return;
    cur.cfg.s = elStart.value;
    cur.cfg.e = elEnd.value;
    cur.cfg.x = elExclude.value;
    cur.cfg.c = elCount.value;
    cur.cfg.u = elUnique.checked;
    cur.cfg.acc = accOn;
  }

  function onConfigChange(){
    if(!cur) return;
    if(rolling) return;
    readUI();
    renderExChips();
    refreshStats(false);
    saveLater();
  }

  /* 排除项芯片：从文本里精确摘掉一个学号，区间自动拆分 */
  function removeExcludedNum(n){
    var tokens = (elExclude.value || '').split(/[\s,，、;；\/]+/).filter(Boolean);
    var out = [];
    for(var i = 0; i < tokens.length; i++){
      var t = tokens[i];
      var m = t.match(/^(\d+)[\-~—–－](\d+)$/);
      if(m){
        var x = parseInt(m[1], 10), y = parseInt(m[2], 10);
        if(y < x){ var tmp = x; x = y; y = tmp; }
        if(n >= x && n <= y){
          if(n > x) out.push(x === n - 1 ? String(x) : (x + '-' + (n - 1)));
          if(n < y) out.push(n + 1 === y ? String(y) : ((n + 1) + '-' + y));
        }else{
          out.push(t);
        }
      }else if(/^\d+$/.test(t)){
        if(parseInt(t, 10) !== n) out.push(t);
      }else{
        out.push(t);
      }
    }
    elExclude.value = out.join(', ');
    onConfigChange();
  }

  /* ================= 抽取集管理 ================= */
  var setMode = null;

  function openSetForm(mode){
    setMode = mode;
    elSetForm.hidden = false;
    elSetName.value = mode === 'rename' ? cur.name : '';
    elSetCreate.textContent = mode === 'rename' ? '保存' : '创建';
    elSetCreateTemp.hidden = (mode === 'rename');
    try{ elSetName.focus(); elSetName.select(); }catch(e){}
  }

  function closeSetForm(){
    elSetForm.hidden = true;
    setMode = null;
  }

  function createSet(temp){
    var name = (elSetName.value || '').trim();
    if(temp){
      var exist = null;
      store.list.forEach(function(s){ if(s.temp) exist = s; });
      if(exist){
        closeSetForm();
        activate(exist.id);
        flash('已切换到已有的临时抽取集');
        return;
      }
    }
    if(!name) name = temp ? '临时抽取集' : ('抽取集 ' + (store.list.length + 1));

    var s = blankSet(name, temp);
    store.list.push(s);
    closeSetForm();
    activate(s.id);
    flash(temp ? '已创建临时抽取集' : ('已创建「' + name + '」'));
  }

  function deleteSet(){
    if(!cur) return;
    var name = cur.name;
    var idx = -1;
    for(var i = 0; i < store.list.length; i++) if(store.list[i].id === cur.id) idx = i;
    if(idx < 0) return;
    store.list.splice(idx, 1);

    if(!store.list.length){
      var d = ensureTemp();
      cur = d;
      store.active = d.id;
      bindSet();
    }else{
      cur = null;
      activate(store.list[Math.min(idx, store.list.length - 1)].id);
    }
    saveNow();
    flash('已删除「' + name + '」');
  }

  /* 二次确认：按钮先变成“确认”，3.6 秒内再点才执行 */
  function armConfirm(btn, confirmText, fn){
    if(btn.dataset.armed === '1'){
      btn.dataset.armed = '0';
      clearTimeout(btn._timer);
      btn.classList.remove('confirm');
      if(btn._html != null) btn.innerHTML = btn._html;
      fn();
      return;
    }
    btn._html = btn.innerHTML;
    btn.dataset.armed = '1';
    btn.classList.add('confirm');
    btn.innerHTML = '<span>' + confirmText + '</span>';
    btn._timer = setTimeout(function(){
      btn.dataset.armed = '0';
      btn.classList.remove('confirm');
      if(btn._html != null) btn.innerHTML = btn._html;
    }, 3600);
  }

  function activate(id, silent){
    readUI();
    var s = getSet(id) || store.list[0];
    if(!s) return;
    cur = s;
    store.active = s.id;
    rolling = false;
    bindSet();
    if(!silent) saveNow();
  }

  function bindSet(){
    elStart.value = cur.cfg.s;
    elEnd.value = cur.cfg.e;
    elExclude.value = cur.cfg.x;
    elCount.value = cur.cfg.c;
    elUnique.checked = !!cur.cfg.u;
    accOn = !!cur.cfg.acc;

    renderSetBar();
    renderExChips();
    refreshStats(true);
    renderResult(false);
    renderHistory();
    renderRemovedList();
    renderStageButtons();
    setHint('');
  }

  /* ================= 交互 ================= */
  elStart.addEventListener('input', onConfigChange);
  elEnd.addEventListener('input', onConfigChange);
  elExclude.addEventListener('input', onConfigChange);
  elUnique.addEventListener('change', onConfigChange);

  elCount.addEventListener('input', function(){
    this.value = this.value.replace(/[^\d]/g, '');
    readUI();
    saveLater();
  });

  $('minus').addEventListener('click', function(){
    var v = parseInt(elCount.value, 10);
    if(!isFinite(v) || v < 1) v = 1;
    elCount.value = Math.max(1, v - 1);
    readUI(); saveLater();
  });
  $('plus').addEventListener('click', function(){
    var v = parseInt(elCount.value, 10);
    if(!isFinite(v) || v < 1) v = 0;
    elCount.value = Math.min(999, v + 1);
    readUI(); saveLater();
  });

  elDraw.addEventListener('click', draw);

  elAcc.addEventListener('click', function(){
    accOn = !accOn;
    readUI();
    renderResult(false);
    renderStageButtons();
    saveNow();
  });

  elStUndo.addEventListener('click', undoLast);
  elStRedo.addEventListener('click', redoLast);
  elStBack.addEventListener('click', function(){
    restoreIds(cur.lastPicks.slice(), '已放回本轮');
  });

  elReset.addEventListener('click', function(){
    if(rolling || !cur) return;
    pushUndo();
    cur.session = [];
    cur.lastPicks = [];
    cur.lastPad = 0;
    elCount.value = '1';
    readUI();
    renderIdle();
    renderHistory();
    refreshStats(false);
    renderRemovedList();
    renderStageButtons();
    renderSetBar();
    saveNow();
    setHint('已清空本轮展示，已抽走名单与历史仍保留');
    flash('已重置本轮');
  });

  elCopy.addEventListener('click', function(){
    if(!cur || !cur.lastPicks.length) return;
    var list = [];
    if(accOn && cur.session.length){
      cur.session.forEach(function(g){ g.picks.forEach(function(v){ list.push(v); }); });
    }else{
      list = cur.lastPicks.slice();
    }
    var txt = sortedNum(list).map(function(v){ return padNum(v, cur.lastPad); }).join('、');
    copyText(txt);
  });

  /* 排除芯片点击移除 */
  elExChips.addEventListener('click', function(e){
    var chip = e.target.closest ? e.target.closest('[data-ex]') : null;
    if(!chip) return;
    var n = parseInt(chip.getAttribute('data-ex'), 10);
    if(isFinite(n)) removeExcludedNum(n);
  });

  /* 已抽走弹层 */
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

  elRefill.addEventListener('click', function(){
    var r = inRangeList();
    restoreIds(r.arr, r.arr.length ? ('已放回 ' + r.arr.length + ' 个学号') : '');
  });

  /* 历史：展开 / 单条复制 / 清空 / 导出 */
  elHistory.addEventListener('click', function(e){
    var t = e.target.closest ? e.target.closest('[data-copy]') : null;
    if(t){
      var i = parseInt(t.getAttribute('data-copy'), 10);
      var item = cur.history[i];
      if(item) copyText(item.ids.join('、'));
      return;
    }
    var m = e.target.closest ? e.target.closest('[data-toggle]') : null;
    if(m){
      var box = m.parentNode.querySelector('.h-full');
      if(box) box.hidden = !box.hidden;
    }
  });

  elHistClear.addEventListener('click', function(){
    if(!cur.history.length) return;
    armConfirm(elHistClear, '确认清空', function(){
      cur.history = [];
      renderHistory();
      renderSetBar();
      saveNow();
      flash('已清空历史记录');
    });
  });

  elExport.addEventListener('click', exportCSV);

  function exportCSV(){
    if(!cur.history.length){ flash('还没有可导出的记录'); return; }
    var rows = ['日期,时间,轮次,人数,当时候选池,学号'];
    for(var i = cur.history.length - 1; i >= 0; i--){
      var it = cur.history[i];
      rows.push([
        dateText(it.ts),
        it.time,
        it.round || '',
        it.ids.length,
        it.pool || '',
        '"' + it.ids.join(' ') + '"'
      ].join(','));
    }
    try{
      var blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '随机学号抽取记录-' + (cur.name || '抽取集') + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
      flash('已导出 CSV');
    }catch(e){
      flash('导出失败，请换浏览器重试');
    }
  }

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

  /* ================= 抽取集交互 ================= */
  elSetSel.addEventListener('change', function(){
    activate(this.value);
  });

  elSetNew.addEventListener('click', function(){
    if(setMode === 'new'){ closeSetForm(); return; }
    openSetForm('new');
  });

  elSetRename.addEventListener('click', function(){
    if(setMode === 'rename'){ closeSetForm(); return; }
    openSetForm('rename');
  });

  elSetDel.addEventListener('click', function(){
    if(!cur) return;
    armConfirm(elSetDel, '确认删除', deleteSet);
  });

  elSetCreate.addEventListener('click', function(){
    var name = (elSetName.value || '').trim();
    if(setMode === 'rename'){
      if(name) cur.name = name;
      closeSetForm();
      renderSetBar();
      saveNow();
      flash('已重命名为「' + cur.name + '」');
      return;
    }
    createSet(false);
  });

  elSetCreateTemp.addEventListener('click', function(){ createSet(true); });
  elSetCancel.addEventListener('click', closeSetForm);
  elSetName.addEventListener('keydown', function(e){
    if(e.key === 'Enter'){
      e.preventDefault();
      elSetCreate.click();
    }else if(e.key === 'Escape'){
      e.preventDefault();
      closeSetForm();
    }
  });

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
      if(rolling || !cur || !cur.lastPicks.length) return;
      renderResult(false);
    }, 140);
  });

  [elStart, elEnd, elCount, elExclude].forEach(function(el){
    el.addEventListener('keydown', function(e){
      if(e.key === 'Enter'){ e.preventDefault(); draw(); }
    });
  });

  /* 空格抽取：焦点不在输入框或按钮上时生效 */
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape'){
      if(!elModal.hidden){ closeModal(); return; }
      if(!elSetForm.hidden){ closeSetForm(); return; }
      return;
    }
    if(e.key !== ' ' && e.code !== 'Space') return;
    var t = e.target;
    if(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.tagName === 'BUTTON' || t.isContentEditable)) return;
    e.preventDefault();
    draw();
  });

  /* 过期记录巡检（每分钟，顺带刷新“上次使用”） */
  setInterval(function(){
    if(!cur) return;
    var changed = pruneHistory();
    var gone = pruneSets();
    if(getSet(store.active) === null && store.list.length) activate(store.list[0].id, true);
    if(changed){ renderHistory(); saveNow(); }
    if(gone) renderSetBar();
  }, 60000);

  /* ================= 初始化 ================= */
  loadAll();
  activate(store.active, true);
  saveNow();
})();
