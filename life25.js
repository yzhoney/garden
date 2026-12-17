/* 触感花园 · 场景自己的小日子
 * 没有人动手的时候，花园也会自己发生一点温柔的小事。
 * 每种季节有不同的、不需要文字的回应。
 */
(function () {
  'use strict';

  var cfg = window.GardenConfig;
  var L = cfg.life || {};
  var FIRST = L.firstDelayMs || 5000;
  var MIN_GAP = L.minIntervalMs || 5200;
  var MAX_GAP = L.maxIntervalMs || 9500;
  var events = {
    spring: ['butterfly', 'petals', 'glow', 'butterfly'],
    summer: ['ripple', 'fireflies', 'butterfly', 'glow'],
    autumn: ['leaves', 'lantern', 'butterfly', 'glow'],
    winter: ['arch', 'snow', 'glow', 'arch']
  };

  var state = { mode: 'home', season: 'spring', next: 0, count: 0, lastEvent: null, events: {} };
  var layer = null;
  var inited = false;
  var reduced = false;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function seasonDef() { return (cfg.seasons && cfg.seasons[state.season]) || cfg.seasons.spring; }

  function centerOf(selector) {
    var el = document.querySelector(selector);
    if (!el) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function elementCenter(id) {
    return centerOf('.element[data-id="' + id + '"]');
  }

  function spot(id) {
    try {
      var p = window.Garden.view.spotPosition(id);
      if (p && p.visible) return p;
    } catch (e) {}
    return null;
  }

  function playSfx(name) {
    if (window.Garden.audio && window.Garden.audio.sfx) window.Garden.audio.sfx(name);
  }

  function burst(x, y, opts) {
    if (!window.Garden.effects) return;
    window.Garden.effects.burst(clamp(x, 0, window.innerWidth), clamp(y, 0, window.innerHeight), opts);
  }

  /* 一只路过的小蝴蝶，从画面边上飞来，停在花上，又飞走 */
  function flyButterfly() {
    if (!layer) return;
    var flower = elementCenter('flower') || { x: window.innerWidth * 0.6, y: window.innerHeight * 0.5 };
    var fromLeft = Math.random() < 0.55;
    var sx = fromLeft ? -60 : window.innerWidth + 60;
    var sy = rand(window.innerHeight * 0.15, window.innerHeight * 0.55);
    var ex = flower.x + rand(-16, 16);
    var ey = flower.y - rand(18, 40);
    var img = document.createElement('img');
    img.className = 'life-butterfly';
    img.alt = '';
    img.src = 'butterfly.png';
    img.style.left = '0px';
    img.style.top = '0px';
    layer.appendChild(img);
    var midX = sx + (ex - sx) * 0.55;
    var midY = Math.min(sy, ey) - rand(20, 60);
    var duration = reduced ? 900 : 3200;
    var anim;
    try {
      anim = img.animate([
        { transform: 'translate(' + sx + 'px,' + sy + 'px) rotate(-8deg) scale(.7)', opacity: 0 },
        { opacity: 1, offset: 0.14 },
        { transform: 'translate(' + midX + 'px,' + midY + 'px) rotate(8deg) scale(.95)', offset: 0.62 },
        { transform: 'translate(' + ex + 'px,' + ey + 'px) rotate(-4deg) scale(.55)', opacity: 0.9, offset: 0.92 },
        { transform: 'translate(' + ex + 'px,' + ey + 'px) rotate(0deg) scale(.4)', opacity: 0 }
      ], { duration: duration, easing: 'ease-in-out', fill: 'forwards' });
    } catch (e) {
      img.style.transform = 'translate(' + ex + 'px,' + ey + 'px)';
      img.style.opacity = '0.8';
    }
    var season = seasonDef();
    var finish = function () {
      if (img.parentNode) img.parentNode.removeChild(img);
      burst(ex, ey, { kind: 'flutter', colors: season.burstColors || ['#ffe4f2', '#bfe8ff'], count: 16 });
      playSfx('flutter');
    };
    if (anim && anim.finished && anim.finished.then) {
      anim.finished.then(finish, finish);
    } else {
      window.setTimeout(finish, duration);
    }
  }

  function waterRipple() {
    var drop = elementCenter('drop');
    if (!drop) return;
    var wrap = document.createElement('div');
    wrap.className = 'life-ripple';
    wrap.style.left = drop.x.toFixed(1) + 'px';
    wrap.style.top = (drop.y + 26).toFixed(1) + 'px';
    wrap.innerHTML = '<i></i><i></i>';
    if (layer) layer.appendChild(wrap);
    window.setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 1800);
    var season = seasonDef();
    burst(drop.x, drop.y + 26, { kind: 'glow', colors: (season.burstColors || []).concat(['#dff4ff']), count: 14 });
    playSfx('splash');
  }

  function fireAtSpot(id, sfxName, count) {
    var p = spot(id);
    if (!p) return false;
    try { window.Garden.view.pulse(id, { auto: true }); } catch (e) {}
    burst(p.x, p.y, { kind: 'glow', colors: ['#fff3ae', '#ffcf7a', '#fff9e0'], count: count || 24 });
    playSfx(sfxName || 'chime');
    return true;
  }

  function lantern() {
    if (!fireAtSpot('lantern-left', 'chime', 20)) fireAtSpot('lantern-mid', 'chime', 20);
  }

  function arch() {
    if (!fireAtSpot('arch', 'harmony', 26)) {
      var s = window.Garden.view && window.Garden.view.spotPosition('arch');
      if (s) {
        burst(s.x, s.y, { kind: 'glow', colors: ['#cfeaff', '#ffe2b8', '#ffffff'], count: 24 });
        playSfx('harmony');
      }
    }
  }

  function petalsDown(kind) {
    var s = seasonDef();
    var colors = kind === 'leaf'
      ? ['#ffb347', '#ff7a3d', '#ffd27a', '#e85d2a']
      : (kind === 'snow' ? ['#ffffff', '#dbeeff', '#cfe4ff'] : (s.burstColors || ['#ffd0ea', '#fff0f6']));
    var x = rand(window.innerWidth * 0.12, window.innerWidth * 0.88);
    var y = rand(window.innerHeight * 0.12, window.innerHeight * 0.38);
    burst(x, y, { kind: 'bloom', colors: colors, count: 12 });
    playSfx('chime');
  }

  function glowSomething() {
    var list = ['orb', 'flower', 'drop', 'crystal', 'butterfly'];
    var id = pick(list);
    var el = document.querySelector('.element[data-id="' + id + '"]');
    if (!el) return;
    var cls = id === 'butterfly' ? 'is-fluttering' : 'is-glowing';
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    window.setTimeout(function () { el.classList.remove(cls); }, 1900);
    var c = elementCenter(id);
    if (c) {
      burst(c.x, c.y, { kind: 'glow', colors: (seasonDef().burstColors || []).concat(['#ffffff']), count: 9 });
    }
  }

  function run(name) {
    if (reduced) {
      // 减少动效时只留下一点很轻的光，不飞不晃
      glowSomething();
      return;
    }
    switch (name) {
      case 'butterfly': flyButterfly(); break;
      case 'ripple': waterRipple(); break;
      case 'fireflies': fireAtSpot('lantern-left', 'chime', 22) || fireAtSpot('lantern-mid', 'chime', 22); break;
      case 'lantern': lantern(); break;
      case 'arch': arch(); break;
      case 'petals': petalsDown('petal'); break;
      case 'leaves': petalsDown('leaf'); break;
      case 'snow': petalsDown('snow'); break;
      case 'glow':
      default: glowSomething(); break;
    }
  }

  function update() {
    if (!inited) return;
    var s;
    try { s = window.Garden.scene.getState(); } catch (e) { return; }
    var nowMode = s.mode === 'garden' ? 'garden' : 'home';
    if (nowMode !== state.mode) {
      state.mode = nowMode;
      if (nowMode === 'garden') {
        state.next = Date.now() + FIRST;
      } else {
        state.next = 0;
      }
    }
    if (nowMode !== 'garden') return;
    state.season = s.season || 'spring';
    var now = Date.now();
    if (!state.next) { state.next = now + FIRST; return; }
    if (now < state.next) return;

    var list = events[state.season] || events.spring;
    var name = list[state.count % list.length];
    state.count += 1;
    state.lastEvent = name;
    state.events[name] = (state.events[name] || 0) + 1;
    try { run(name); } catch (err) { console.warn('[Garden] 场景小事件出错：', err); }
    state.next = now + MIN_GAP + Math.random() * (MAX_GAP - MIN_GAP);
  }

  function init() {
    if (inited) return;
    layer = document.createElement('div');
    layer.className = 'life-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { reduced = false; }
    inited = true;
  }

  function getState() {
    return { mode: state.mode, season: state.season, next: state.next, lastEvent: state.lastEvent, count: state.count, events: state.events };
  }

  window.Garden = window.Garden || {};
  window.Garden.life = { init: init, update: update, getState: getState };
})();
