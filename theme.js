/* ============================================================
   背景主题切换（theme.js）
   与 app.js 完全解耦：只改 html[data-theme]/[data-tone]、
   更新 theme-color、同步切换器状态，并记忆到 localStorage
   ============================================================ */
(function(){
  'use strict';

  var KEY = 'rollcall.theme';
  var TONE = { deep:'dark', dusk:'dark', dawn:'light', mint:'light' };
  var META = { deep:'#04060b', dusk:'#0a0509', dawn:'#d6e2f3', mint:'#d4e7dd' };

  var galaxy = document.getElementById('galaxy');

  function apply(name){
    if(!TONE[name]) name = 'deep';
    var root = document.documentElement;
    root.setAttribute('data-theme', name);
    root.setAttribute('data-tone', TONE[name]);

    var meta = document.querySelector('meta[name="theme-color"]');
    if(meta) meta.setAttribute('content', META[name] || '#04060b');

    var btns = document.querySelectorAll('[data-theme-btn]');
    for(var i = 0; i < btns.length; i++){
      btns[i].setAttribute('aria-pressed',
        btns[i].getAttribute('data-theme-btn') === name ? 'true' : 'false');
    }

    /* 浅色底：把白色星点反相成深色尘埃，暗底恢复原样 */
    if(galaxy){
      galaxy.style.filter = TONE[name] === 'light'
        ? 'invert(1) hue-rotate(180deg) brightness(.62) saturate(.85)'
        : '';
    }

    try{ localStorage.setItem(KEY, name); }catch(e){}
  }

  var btns = document.querySelectorAll('[data-theme-btn]');
  for(var i = 0; i < btns.length; i++){
    (function(b){
      b.addEventListener('click', function(){ apply(b.getAttribute('data-theme-btn')); });
    })(btns[i]);
  }

  apply(document.documentElement.getAttribute('data-theme') || 'deep');
})();
