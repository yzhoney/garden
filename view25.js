/* 触感花园 · 2.5D 视角
 * 在静止的四季画里轻轻移动、拉近，找一找藏起来的光。
 * 背景在镜头后面走；元素像漂浮在画前的小东西，留在它们自己的位置。
 */
(function () {
  'use strict';

  var cfg = window.GardenConfig;
  var V = cfg.view || {};
  var ZMIN = V.zoomMin || 1.0;
  var ZMAX = V.zoomMax || 3.0;
  var ZSTART = V.zoomStart || 1.12;
  var HOME_Z = 1.045; // 与首页原本的轻微放大一致
  var SMOOTH = V.smooth || 5.5;
  var PAN_SPEED = V.panSpeed || 0.42;

  var dom = {};
  var W = 1, H = 1, bw = 1, bh = 1;
  var cam = { cx: 0.5, cy: 0.5, zoom: HOME_Z };
  var target = { cx: 0.5, cy: 0.5, zoom: HOME_Z };
  var mode = 'home';
  var modeJustChanged = false;
  var inited = false;
  var hotspots = [];
  var found = {};
  var keys = {};
  var pointers = {};
  var drag = null;
  var pinch = null;
  var mouse = { x: 0, y: 0, active: false };
  var par = { x: 0, y: 0, tx: 0, ty: 0 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function $id(id) { return document.getElementById(id); }

  function measure() {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    if (W / H > 16 / 9) { bh = H; bw = H * 16 / 9; }
    else { bw = W; bh = W * 9 / 16; }
  }

  function clampTarget() {
    var hx = W / (2 * bw * target.zoom);
    var hy = H / (2 * bh * target.zoom);
    var tX = Math.min(0.499, hx), tY = Math.min(0.499, hy);
    target.cx = clamp(target.cx, tX, 1 - tX);
    target.cy = clamp(target.cy, tY, 1 - tY);
  }

  function screenOfWorld(u, v, c) {
    c = c || cam;
    return {
      x: W / 2 + c.zoom * bw * (u - c.cx),
      y: H / 2 + c.zoom * bh * (v - c.cy)
    };
  }

  function worldOfScreen(x, y, c) {
    c = c || cam;
    return {
      u: c.cx + (x - W / 2) / (c.zoom * bw),
      v: c.cy + (y - H / 2) / (c.zoom * bh)
    };
  }

  function applyBackground() {
    var px = par.x * 12;
    var py = par.y * 8;
    var txPx = -cam.zoom * bw * (cam.cx - 0.5) + px;
    var tyPx = -cam.zoom * bh * (cam.cy - 0.5) + py;
    var t = 'translate3d(' + txPx.toFixed(2) + 'px,' + tyPx.toFixed(2) + 'px,0) scale(' + cam.zoom.toFixed(4) + ')';
    if (dom.bgA) dom.bgA.style.transform = t;
    if (dom.bgB) dom.bgB.style.transform = t;
  }

  function updateHotspots() {
    if (!dom.hotspots) return;
    for (var i = 0; i < hotspots.length; i++) {
      var hs = hotspots[i];
      var show = mode === 'garden' && cam.zoom >= hs.minZoom - 0.015;
      var p = screenOfWorld(hs.x, hs.y);
      var onScreen = show && p.x > -30 && p.x < W + 30 && p.y > -30 && p.y < H + 30;
      hs.el.classList.toggle('is-visible', onScreen);
      hs.el.setAttribute('aria-hidden', onScreen ? 'false' : 'true');
      hs.el.style.left = p.x.toFixed(1) + 'px';
      hs.el.style.top = p.y.toFixed(1) + 'px';
      hs.el.tabIndex = onScreen ? 0 : -1;
    }
  }

  function makeHotspot(def) {
    var el = document.createElement('button');
    el.type = 'button';
    el.className = 'hotspot hotspot-' + (def.kind || 'light');
    el.setAttribute('data-hotspot', def.id);
    el.setAttribute('aria-label', def.name);
    el.setAttribute('aria-hidden', 'true');
    el.tabIndex = -1;
    el.style.setProperty('--hotspot-x', String(def.x));
    el.style.setProperty('--hotspot-y', String(def.y));

    var core = document.createElement('span');
    core.className = 'hotspot-core';
    core.setAttribute('aria-hidden', 'true');
    var name = document.createElement('span');
    name.className = 'hotspot-name';
    name.textContent = def.name;
    el.appendChild(core);
    el.appendChild(name);

    el.addEventListener('click', function (ev) {
      ev.stopPropagation();
      discover(byId(def.id), true);
    });
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        ev.stopPropagation();
        discover(byId(def.id), true);
      }
    });
    return el;
  }

  function discover(hs, byUser) {
    var p = screenOfWorld(hs.x, hs.y);
    var season = getSeason();
    var colors = (season && season.burstColors) || ['#ffffff', '#cfe6ff'];
    if (byUser) {
      found[hs.id] = true;
      var el = hs.el;
      el.classList.add('is-found');
    }
    pulse(hs.id);
    if (window.Garden.audio && window.Garden.audio.sfx) {
      window.Garden.audio.sfx(hs.kind === 'lantern' ? 'chime' : 'harmony');
    }
    if (window.Garden.effects) {
      var kind = hs.kind === 'arch' ? 'glow' : (hs.kind === 'hidden' ? 'bloom' : 'glow');
      window.Garden.effects.burst(p.x, p.y, {
        kind: kind,
        colors: colors.concat(['#fff3cf', '#bfe9ff']),
        count: hs.kind === 'hidden' ? 48 : 30
      });
    }
    if (byUser) centerOn(hs.id);
  }

  function getSeason() {
    try {
      var s = window.Garden.scene.getState();
      return (cfg.seasons && cfg.seasons[s.season]) || cfg.seasons.spring;
    } catch (e) { return cfg.seasons.spring; }
  }

  function pulse(id, opts) {
    var hs = byId(id);
    if (!hs) return false;
    var el = hs.el;
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
    window.setTimeout(function () { el.classList.remove('pulse'); }, 1600);
    if (opts && opts.auto && !found[id] && !el.classList.contains('is-visible')) {
      // 没人看的时候不打扰；只让正在画面里的光回应
      return true;
    }
    return true;
  }

  function byId(id) {
    for (var i = 0; i < hotspots.length; i++) if (hotspots[i].id === id) return hotspots[i];
    return null;
  }

  function spotPosition(id) {
    var hs = byId(id);
    if (!hs) return null;
    var p = screenOfWorld(hs.x, hs.y);
    var visible = mode === 'garden' && cam.zoom >= hs.minZoom - 0.02 && p.x > -10 && p.x < W + 10 && p.y > -10 && p.y < H + 10;
    return { x: p.x, y: p.y, visible: visible };
  }

  function centerOn(id) {
    var hs = byId(id);
    if (!hs) return;
    var want = hs.id === 'hidden' ? 2.05 : (hs.id === 'roots' ? 1.8 : 1.7);
    target.zoom = clamp(Math.max(target.zoom, want), ZMIN, ZMAX);
    target.cx = hs.x;
    target.cy = hs.y;
    clampTarget();
  }

  function zoomAt(x, y, factor) {
    var z = clamp(target.zoom * factor, ZMIN, ZMAX);
    var w = worldOfScreen(x, y, { cx: target.cx, cy: target.cy, zoom: target.zoom });
    target.zoom = z;
    target.cx = w.u - (x - W / 2) / (z * bw);
    target.cy = w.v - (y - H / 2) / (z * bh);
    clampTarget();
  }

  function zoomBy(delta) {
    var z = clamp(target.zoom + delta, ZMIN, ZMAX);
    target.zoom = z;
    clampTarget();
  }

  function resetView() {
    target.cx = 0.5;
    target.cy = 0.5;
    target.zoom = ZSTART;
    clampTarget();
  }

  function ignoreTarget(t) {
    if (!t || !t.closest) return false;
    return !!t.closest('.element, button, a, input, textarea, select, .garden-ui, .home, .gesture-preview, .whisper, .season-toast, .loading, .hotspot');
  }

  function onPointerDown(ev) {
    if (mode !== 'garden') return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (ignoreTarget(ev.target)) return;
    pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
    var ids = Object.keys(pointers);
    if (ids.length === 1) {
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
      pinch = null;
    } else if (ids.length === 2) {
      var a = pointers[ids[0]], b = pointers[ids[1]];
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      var w = worldOfScreen(mx, my, { cx: target.cx, cy: target.cy, zoom: target.zoom });
      pinch = { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom: target.zoom, u: w.u, v: w.v };
      drag = null;
    }
  }

  function onPointerMove(ev) {
    mouse.x = ev.clientX; mouse.y = ev.clientY; mouse.active = true;
    par.tx = clamp((ev.clientX / W - 0.5) * 2, -1, 1);
    par.ty = clamp((ev.clientY / H - 0.5) * 2, -1, 1);
    if (!pointers[ev.pointerId]) return;
    pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
    if (pinch && Object.keys(pointers).length >= 2) {
      var ids = Object.keys(pointers);
      var a = pointers[ids[0]], b = pointers[ids[1]];
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      var d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      var z = clamp(pinch.zoom * (d / pinch.dist), ZMIN, ZMAX);
      target.zoom = z;
      target.cx = pinch.u - (mx - W / 2) / (z * bw);
      target.cy = pinch.v - (my - H / 2) / (z * bh);
      clampTarget();
      return;
    }
    if (drag && drag.id === ev.pointerId) {
      var dx = ev.clientX - drag.x;
      var dy = ev.clientY - drag.y;
      drag.x = ev.clientX; drag.y = ev.clientY;
      target.cx -= dx / (bw * cam.zoom);
      target.cy -= dy / (bh * cam.zoom);
      clampTarget();
    }
  }

  function onPointerUp(ev) {
    delete pointers[ev.pointerId];
    if (drag && drag.id === ev.pointerId) drag = null;
    if (pinch && Object.keys(pointers).length < 2) pinch = null;
  }

  function onWheel(ev) {
    if (mode !== 'garden') return;
    if (ignoreTarget(ev.target)) return;
    ev.preventDefault();
    var factor = Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.04 : 0.0012));
    factor = clamp(factor, 0.8, 1.25);
    zoomAt(ev.clientX, ev.clientY, factor);
  }

  function keyName(ev) {
    if (ev.key === 'ArrowUp' || ev.code === 'KeyW') return 'up';
    if (ev.key === 'ArrowDown' || ev.code === 'KeyS') return 'down';
    if (ev.key === 'ArrowLeft' || ev.code === 'KeyA') return 'left';
    if (ev.key === 'ArrowRight' || ev.code === 'KeyD') return 'right';
    if (ev.key === '+' || ev.key === '=') return 'zin';
    if (ev.key === '-' || ev.key === '_') return 'zout';
    return null;
  }

  function onKeyDown(ev) {
    if (mode !== 'garden') return;
    var t = ev.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    var k = keyName(ev);
    if (!k) return;
    ev.preventDefault();
    if (k === 'zin') { zoomBy(0.2); return; }
    if (k === 'zout') { zoomBy(-0.2); return; }
    keys[k] = true;
  }

  function onKeyUp(ev) {
    var k = keyName(ev);
    if (k) delete keys[k];
  }

  function onResize() {
    measure();
    clampTarget();
  }

  function onLeaveWindow() {
    mouse.active = false;
    par.tx = 0; par.ty = 0;
  }

  function update(dt) {
    if (!inited) return;
    var sceneState = null;
    try { sceneState = window.Garden.scene.getState(); } catch (e) {}
    var nowMode = sceneState && sceneState.mode === 'garden' ? 'garden' : 'home';
    if (nowMode !== mode || modeJustChanged) {
      mode = nowMode;
      modeJustChanged = false;
      if (mode === 'garden') {
        target.zoom = ZSTART; target.cx = 0.5; target.cy = 0.5;
      } else {
        target.zoom = HOME_Z; target.cx = 0.5; target.cy = 0.5;
      }
      clampTarget();
    }

    if (mode === 'garden') {
      var kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      var ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (kx || ky) {
        var speed = PAN_SPEED * 320;
        target.cx += (kx * speed * dt) / (bw * cam.zoom);
        target.cy += (ky * speed * dt) / (bh * cam.zoom);
        clampTarget();
      }
    }

    var k = 1 - Math.exp(-SMOOTH * dt);
    cam.cx += (target.cx - cam.cx) * k;
    cam.cy += (target.cy - cam.cy) * k;
    cam.zoom += (target.zoom - cam.zoom) * k;

    par.x += (par.tx - par.x) * (1 - Math.exp(-3 * dt));
    par.y += (par.ty - par.y) * (1 - Math.exp(-3 * dt));

    applyBackground();
    updateHotspots();

    if (dom.glow) {
      var arch = byId('arch');
      if (arch) {
        var ap = screenOfWorld(arch.x, arch.y);
        dom.glow.style.left = ap.x.toFixed(1) + 'px';
        dom.glow.style.top = ap.y.toFixed(1) + 'px';
        var glow = clamp((cam.zoom - 1.02) * 0.35, 0, 0.45);
        dom.glow.style.opacity = mode === 'garden' ? glow.toFixed(3) : '0';
      }
    }
  }

  function bind() {
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () { keys = {}; pointers = {}; drag = null; pinch = null; });
    window.addEventListener('resize', onResize);
    document.addEventListener('mouseleave', onLeaveWindow);

    var zin = $id('btn-zoom-in'); if (zin) zin.addEventListener('click', function () { zoomBy((cfg.view.zoomStep || 0.24)); });
    var zout = $id('btn-zoom-out'); if (zout) zout.addEventListener('click', function () { zoomBy(-(cfg.view.zoomStep || 0.24)); });
    var rz = $id('btn-view-reset'); if (rz) rz.addEventListener('click', resetView);
  }

  function init() {
    if (inited) return;
    dom.bgA = $id('bg-a');
    dom.bgB = $id('bg-b');
    dom.hotspots = $id('view-hotspots');
    dom.glow = $id('view-glow');
    measure();
    cam.zoom = HOME_Z; target.zoom = HOME_Z;
    if (dom.hotspots) {
      (cfg.hotspots || []).forEach(function (def) {
        var el = makeHotspot(def);
        dom.hotspots.appendChild(el);
        hotspots.push({ id: def.id, name: def.name, kind: def.kind, x: def.x, y: def.y, minZoom: def.zoomMin || ZMIN, el: el });
      });
    }
    bind();
    inited = true;
    applyBackground();
    updateHotspots();
  }

  function getState() {
    return {
      mode: mode,
      cam: { cx: cam.cx, cy: cam.cy, zoom: cam.zoom },
      target: { cx: target.cx, cy: target.cy, zoom: target.zoom },
      found: Object.keys(found),
      hotspots: hotspots.map(function (h) { return h.id; })
    };
  }

  window.Garden = window.Garden || {};
  window.Garden.view = {
    init: init, update: update, getState: getState,
    pulse: pulse, centerOn: centerOn, zoomBy: zoomBy, resetView: resetView,
    spotPosition: spotPosition, screenOfWorld: screenOfWorld, worldOfScreen: worldOfScreen,
    // 给元素、生命粒子等模块用的画面度量与当前镜头
    getMetrics: function () {
      return { W: W, H: H, bw: bw, bh: bh, cam: { cx: cam.cx, cy: cam.cy, zoom: cam.zoom } };
    }
  };
})();
