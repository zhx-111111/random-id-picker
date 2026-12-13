(function(){
  'use strict';

  var hidden = new Set();
  window.__rollcallHidden = hidden;
  window.__rollcallForced = null;

  function currentRange(){
    var a = parseInt((document.getElementById('start') || {}).value, 10);
    var b = parseInt((document.getElementById('end') || {}).value, 10);
    if(!isFinite(a) || !isFinite(b)){ a = 1; b = 50; }
    if(a > b){ var t = a; a = b; b = t; }
    return { min: Math.max(1, a), max: Math.max(1, b) };
  }

  function buildPad(canvas, mode){
    var ctx = canvas.getContext('2d');
    var dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    var strokes = [];
    var current = null;
    var drawing = false;
    var timer = 0;
    var rect = null;
    var strokeW = 3;

    function paintStyle(){
      var zone = canvas.parentNode;
      var color = getComputedStyle(zone).getPropertyValue('--scratch-ink').trim();
      ctx.strokeStyle = color || 'rgba(232,242,255,1)';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function resize(){
      var r = canvas.getBoundingClientRect();
      if(r.width < 8 || r.height < 8) return;
      rect = r;
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      strokeW = Math.max(2, Math.min(7, r.height * 0.024));
      ctx.lineWidth = strokeW;
      paintStyle();
    }

    function local(event){
      var r = canvas.getBoundingClientRect();
      return { x: event.clientX - r.left, y: event.clientY - r.top };
    }

    function schedule(){
      if(timer) clearTimeout(timer);
      timer = setTimeout(finish, 780);
    }

    function clearNow(){
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = strokeW;
      paintStyle();
    }

    function apply(payload){
      var tries = 0;
      function run(){
        var api = window.WXZHandwriting;
        if(api && typeof api.analyze === 'function'){
          Promise.resolve(api.analyze(payload)).then(function(result){
            if(!result) return;
            var text = String(result.text || '').trim();
            if(!/^\d{1,3}$/.test(text)) return;
            var value = parseInt(text, 10);
            var range = currentRange();
            if(!isFinite(value) || value < range.min || value > range.max) return;
            if(mode === 'exclude') hidden.add(value);
            else window.__rollcallForced = value;
          }, function(){});
          return;
        }
        if(tries++ < 25) setTimeout(run, 100);
      }
      run();
    }

    function finish(){
      timer = 0;
      if(!strokes.length) return;
      var payload = {
        strokes: strokes.slice(),
        width: Math.max(1, rect ? rect.width : canvas.getBoundingClientRect().width),
        height: Math.max(1, rect ? rect.height : canvas.getBoundingClientRect().height),
        strokeWidth: strokeW
      };
      strokes = [];
      current = null;
      drawing = false;
      canvas.style.transition = 'opacity .22s ease';
      canvas.style.opacity = '0';
      window.setTimeout(function(){
        clearNow();
        canvas.style.opacity = '';
      }, 160);
      apply(payload);
    }

    canvas.addEventListener('pointerdown', function(event){
      if(event.button !== undefined && event.button !== 0 && event.pointerType !== 'touch') return;
      event.preventDefault();
      if(window.WXZHandwriting && window.WXZHandwriting.warmup) {
        try{ window.WXZHandwriting.warmup(); }catch(err){}
      }
      drawing = true;
      current = [[event.clientX, event.clientY]];
      strokes.push(current);
      try{ canvas.setPointerCapture(event.pointerId); }catch(err){}
      var p = local(event);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 0.01, p.y + 0.01);
      ctx.stroke();
      schedule();
    }, { passive: false });

    canvas.addEventListener('pointermove', function(event){
      if(!drawing || !current) return;
      event.preventDefault();
      current.push([event.clientX, event.clientY]);
      var p = local(event);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      schedule();
    }, { passive: false });

    function stop(){
      if(!drawing) return;
      drawing = false;
      current = null;
      schedule();
    }

    canvas.addEventListener('pointerenter', function(){
      if(window.WXZHandwriting && window.WXZHandwriting.warmup) {
        try{ window.WXZHandwriting.warmup(); }catch(err){}
      }
    });

    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('pointerleave', stop);

    var resizeTimer = 0;
    window.addEventListener('resize', function(){
      if(resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 200);
    });

    resize();
    return { resize: resize };
  }

  function mount(){
    var drawBtn = document.getElementById('drawBtn');
    var actions = drawBtn ? drawBtn.closest('.actions') : null;
    if(!actions) return;
    if(document.querySelector('.scratch-zone')) return;

    var zone = document.createElement('div');
    zone.className = 'scratch-zone';
    zone.setAttribute('aria-hidden', 'true');

    var left = document.createElement('canvas');
    var right = document.createElement('canvas');
    left.setAttribute('aria-hidden', 'true');
    right.setAttribute('aria-hidden', 'true');
    zone.appendChild(left);
    zone.appendChild(right);

    var hint = document.getElementById('hint');
    var anchor = hint && hint.parentNode === actions.parentNode ? hint : actions;
    anchor.parentNode.insertBefore(zone, anchor.nextSibling);

    var pads = [buildPad(left, 'exclude'), buildPad(right, 'specify')];

    window.addEventListener('resize', function(){
      window.setTimeout(function(){ pads.forEach(function(pad){ pad.resize(); }); }, 260);
    });
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', mount);
  }else{
    mount();
  }
})();