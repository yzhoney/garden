/* 触感花园 · 场景、四季切换、六元素与组合
 * - 背景交叉淡入淡出、主题色与文字
 * - 六个元素：拖拽 / 点一下 / 键盘；手势模式通过 gesturePointer 接管指针
 * - 拖近时出现光丝；三种固定组合触发小字与粒子回应
 */
(function () {
  'use strict';

  var cfg = window.GardenConfig;
  var els = {};
  var items = {};
  var pairs = [];
  var lines = [];
  var state = {
    mode: 'home',
    season: '',
    activeBg: 'a',
    bgInit: false,
    autoDue: 0,
    dragging: null,
    gestureDown: false,
    comboActive: {},
    groupActive: {},
    groupCooldown: {},
    preloaded: {},
    preloadPromise: null,
    hintTimer: 0,
    toastTimer: 0,
    whisperTimer: 0
  };

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  // 画面（16:9 底图）与屏幕之间的换算：元素和热点一样，住在画里。
  function viewMetrics() {
    if (window.Garden && window.Garden.view && window.Garden.view.getMetrics) {
      return window.Garden.view.getMetrics();
    }
    var w = window.innerWidth, h = window.innerHeight, bw, bh;
    if (w / h > 16 / 9) { bh = h; bw = h * 16 / 9; }
    else { bw = w; bh = w * 9 / 16; }
    return { W: w, H: h, bw: bw, bh: bh, cam: { cx: 0.5, cy: 0.5, zoom: 1.12 } };
  }

  function screenOfWorld(u, v) {
    var m = viewMetrics();
    return {
      x: m.W / 2 + m.cam.zoom * m.bw * (u - m.cam.cx),
      y: m.H / 2 + m.cam.zoom * m.bh * (v - m.cam.cy)
    };
  }

  function worldOfScreen(x, y) {
    if (window.Garden && window.Garden.view && window.Garden.view.worldOfScreen) {
      return window.Garden.view.worldOfScreen(x, y);
    }
    var m = viewMetrics();
    return {
      u: m.cam.cx + (x - m.W / 2) / (m.cam.zoom * m.bw),
      v: m.cam.cy + (y - m.H / 2) / (m.cam.zoom * m.bh)
    };
  }

  // 两元素在画面里的距离（以 16:9 底图「缩放为 1 时的像素」计），不随镜头缩放改变
  function worldDist(a, b) {
    var m = viewMetrics();
    return Math.hypot((a.u - b.u) * m.bw, (a.v - b.v) * m.bh);
  }

  function bandThreshold() {
    var m = viewMetrics();
    return Math.min(m.bw, m.bh) * (cfg.connectionRange || 0.18);
  }

  function cacheEls() {
    els.bgA = document.getElementById('bg-a');
    els.bgB = document.getElementById('bg-b');
    els.connections = document.getElementById('connections');
    els.elements = document.getElementById('elements');
    els.homeSubtitle = document.getElementById('home-subtitle');
    els.enterLabel = document.getElementById('enter-label');
    els.tabs = Array.prototype.slice.call(document.querySelectorAll('.season-tab'));
    els.hint = document.getElementById('hint');
    els.whisper = document.getElementById('whisper');
    els.toast = document.getElementById('season-toast');
    els.toastName = els.toast ? els.toast.querySelector('.toast-name') : null;
    els.toastSub = els.toast ? els.toast.querySelector('.toast-sub') : null;
  }

  /* ---------- 元素 ---------- */
  function buildElements() {
    els.elements.innerHTML = '';
    cfg.elements.forEach(function (def, index) {
      var el = document.createElement('div');
      el.className = 'element';
      el.dataset.id = def.id;
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', def.name + '，可以拖动，也可以轻轻点一下');
      el.style.setProperty('--float-duration', (8.0 + (index % 3) * 1.2).toFixed(1) + 's');
      el.style.setProperty('--float-delay', (-index * 1.35).toFixed(2) + 's');

      var visual = document.createElement('div');
      visual.className = 'element-visual';
      var img = document.createElement('img');
      img.src = def.icon;
      img.alt = '';
      img.draggable = false;
      visual.appendChild(img);

      var label = document.createElement('span');
      label.className = 'element-label';
      label.textContent = def.name;

      el.appendChild(visual);
      el.appendChild(label);
      els.elements.appendChild(el);

      var item = {
        id: def.id,
        def: def,
        el: el,
        img: img,
        u: clamp(def.u !== undefined ? def.u : def.x, 0, 1),
        v: clamp(def.v !== undefined ? def.v : def.y, 0, 1),
        x: 0,
        y: 0,
        size: 96,
        sizeK: def.size || 0.66,
        scale: 1
      };
      items[def.id] = item;

      el.addEventListener('pointerdown', function (e) { onPointerDown(e, item); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          softTouch(item);
        }
      });
    });
  }

  var EDGE_U = 0.02;
  var EDGE_V = 0.03;

  // 把元素放到它在画里的位置；大小随镜头一起变（远近感）
  function placeItem(item) {
    var m = viewMetrics();
    var p = screenOfWorld(item.u, item.v);
    item.x = p.x;
    item.y = p.y;
    item.scale = m.cam.zoom * (item.sizeK || 0.66);
    item.el.style.transform =
      'translate3d(' + (p.x - item.size / 2).toFixed(1) + 'px,' +
      (p.y - item.size / 2).toFixed(1) + 'px,0) scale(' + item.scale.toFixed(3) + ')';
  }

  function placeAllItems() {
    for (var id in items) {
      if (Object.prototype.hasOwnProperty.call(items, id)) placeItem(items[id]);
    }
  }

  function layoutAll() {
    placeAllItems();
    updateSvgSize();
    updateConnections();
  }

  function itemCenter(id) {
    var it = items[id];
    return it ? { x: it.x, y: it.y } : { x: 0, y: 0 };
  }

  /* ---------- 拖拽 ---------- */
  function beginDrag(item, clientX, clientY, source, pointerId) {
    if (state.mode !== 'garden' || !item || state.dragging) return false;
    var w0 = worldOfScreen(clientX, clientY);
    state.dragging = {
      id: item.id,
      source: source || 'pointer',
      pointerId: pointerId,
      offsetU: item.u - w0.u,
      offsetV: item.v - w0.v,
      startClientX: clientX,
      startClientY: clientY,
      moved: false,
      sounded: false
    };
    item.el.classList.add('dragging');
    return true;
  }

  function moveDrag(clientX, clientY) {
    var d = state.dragging;
    if (!d) return;
    var item = items[d.id];
    if (!item) return;
    var dx = clientX - d.startClientX;
    var dy = clientY - d.startClientY;
    var threshold = d.source === 'gesture' ? 7 : 3;
    if (!d.moved && Math.hypot(dx, dy) < threshold) return;
    if (!d.moved) {
      d.moved = true;
      if (!d.sounded && window.Garden.audio) {
        d.sounded = true;
        window.Garden.audio.sfx(item.id);
      }
    }
    var w = worldOfScreen(clientX, clientY);
    item.u = clamp(w.u + d.offsetU, EDGE_U, 1 - EDGE_U);
    item.v = clamp(w.v + d.offsetV, EDGE_V, 1 - EDGE_V);
    placeItem(item);
    updateConnections();
  }

  function endDrag(allowTap) {
    var d = state.dragging;
    if (!d) return;
    var item = items[d.id];
    state.dragging = null;
    if (item) {
      item.el.classList.remove('dragging');
      if (!d.moved && allowTap !== false) softTouch(item);
    }
    updateConnections();
  }

  function softTouch(item) {
    if (!item) return;
    var season = cfg.seasons[state.season] || cfg.seasons.spring;
    item.el.classList.remove('is-glowing');
    void item.el.offsetWidth;
    item.el.classList.add('is-glowing');
    window.setTimeout(function () { item.el.classList.remove('is-glowing'); }, 1800);
    if (window.Garden.audio) window.Garden.audio.sfx(item.id);
    if (window.Garden.effects) {
      window.Garden.effects.burst(item.x, item.y, {
        kind: 'tap',
        colors: [item.def.burst].concat((season.burstColors || []).slice(0, 2)),
        count: 20
      });
      if (window.Garden.effects.flourish) {
        window.Garden.effects.flourish(item.x, item.y, {
          kind: 'tap',
          colors: [item.def.burst].concat((season.burstColors || []).slice(0, 2)),
          duration: item.id === 'crystal' ? 1.8 : 1.25,
          scale: 0.55
        });
      }
    }
  }

  function onPointerDown(e, item) {
    if (state.mode !== 'garden') return;
    if (e.button !== undefined && e.button !== 0) return;
    if (state.dragging) return;
    e.preventDefault();
    beginDrag(item, e.clientX, e.clientY, 'pointer', e.pointerId);
  }

  function onPointerMove(e) {
    var d = state.dragging;
    if (!d || d.source !== 'pointer') return;
    if (d.pointerId !== undefined && e.pointerId !== d.pointerId) return;
    moveDrag(e.clientX, e.clientY);
  }

  function onPointerUp(e) {
    var d = state.dragging;
    if (!d || d.source !== 'pointer') return;
    if (d.pointerId !== undefined && e.pointerId !== d.pointerId) return;
    if (d.moved) moveDrag(e.clientX, e.clientY);
    endDrag(true);
  }

  function onPointerCancel(e) {
    var d = state.dragging;
    if (!d || d.source !== 'pointer') return;
    if (d.pointerId !== undefined && e.pointerId !== d.pointerId) return;
    endDrag(false);
  }

  /* ---------- 手势驱动（由 gesture.js 调用） ---------- */
  function gesturePointer(x, y, pinched) {
    if (state.mode !== 'garden') {
      if (state.dragging && state.dragging.source === 'gesture') endDrag(false);
      state.gestureDown = false;
      return;
    }
    var wasDown = state.gestureDown;
    if (pinched && !wasDown) {
      state.gestureDown = true;
      var target = document.elementFromPoint(x, y);
      var el = target && target.closest ? target.closest('.element') : null;
      var id = el && el.dataset ? el.dataset.id : null;
      if (id && items[id]) beginDrag(items[id], x, y, 'gesture', null);
    } else if (pinched && wasDown) {
      if (state.dragging && state.dragging.source === 'gesture') moveDrag(x, y);
    } else if (!pinched && wasDown) {
      state.gestureDown = false;
      if (state.dragging && state.dragging.source === 'gesture') endDrag(true);
    }
  }

  function endGesturePointer() {
    state.gestureDown = false;
    if (state.dragging && state.dragging.source === 'gesture') endDrag(false);
  }

  /* ---------- 光丝与组合 ---------- */
  function buildLines() {
    els.connections.innerHTML = '';
    pairs = [];
    lines = [];
    var ids = cfg.elements.map(function (e) { return e.id; });
    for (var i = 0; i < ids.length; i++) {
      for (var j = i + 1; j < ids.length; j++) {
        pairs.push([ids[i], ids[j]]);
        var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', '0'); line.setAttribute('y1', '0');
        line.setAttribute('x2', '0'); line.setAttribute('y2', '0');
        line.style.opacity = '0';
        els.connections.appendChild(line);
        lines.push(line);
      }
    }
  }

  function updateSvgSize() {
    if (!els.connections) return;
    els.connections.setAttribute('viewBox', '0 0 ' + window.innerWidth + ' ' + window.innerHeight);
  }

  function clearComboClasses() {
    Object.keys(items).forEach(function (id) {
      var el = items[id].el;
      el.classList.remove('is-blooming', 'is-sprouting', 'is-fluttering', 'is-glowing', 'is-resonating');
    });
  }

  function showWhisper(text, x, y) {
    if (!els.whisper) return;
    var w = window.innerWidth;
    var h = window.innerHeight;
    els.whisper.textContent = text;
    els.whisper.style.left = clamp(x, 80, w - 80) + 'px';
    els.whisper.style.top = clamp(y, 100, h - 100) + 'px';
    els.whisper.classList.remove('show');
    void els.whisper.offsetWidth;
    els.whisper.classList.add('show');
    window.clearTimeout(state.whisperTimer);
    state.whisperTimer = window.setTimeout(function () { els.whisper.classList.remove('show'); }, 2400);
  }

  function hideWhisper() {
    if (!els.whisper) return;
    window.clearTimeout(state.whisperTimer);
    els.whisper.classList.remove('show');
  }

  function activateCombo(key, combo, a, b, opts) {
    opts = opts || {};
    var season = cfg.seasons[state.season] || cfg.seasons.spring;
    var classes = combo.classes || {};
    Object.keys(classes).forEach(function (id) {
      var it = items[id];
      if (!it) return;
      var cls = classes[id];
      it.el.classList.remove(cls);
      void it.el.offsetWidth;
      it.el.classList.add(cls);
      window.setTimeout(function () { it.el.classList.remove(cls); }, 2000);
    });
    var mx = (a.x + b.x) / 2;
    var my = (a.y + b.y) / 2;
    if (window.Garden.effects) {
      var comboColors = [a.def.burst, b.def.burst].concat((season.burstColors || []).slice(0, 2));
      window.Garden.effects.burst(mx, my, {
        kind: combo.burst || 'combo',
        colors: comboColors,
        count: opts.count || 42
      });
      if (window.Garden.effects.flourish) {
        window.Garden.effects.flourish(mx, my, {
          kind: combo.burst || 'combo',
          colors: comboColors,
          duration: opts.silent ? 1.8 : 2.8,
          scale: opts.count <= 14 ? 0.85 : 1.05
        });
      }
    }
    if (!opts.silent) {
      if (window.Garden.audio) window.Garden.audio.sfx(combo.burst || 'combo');
      showWhisper(combo.whisper, mx, my - 62);
    }
  }

  function idOrder() {
    return cfg.elements.map(function (e) { return e.id; });
  }

  function pairKey(aId, bId) {
    var order = idOrder();
    var i = order.indexOf(aId), j = order.indexOf(bId);
    if (i < 0 || j < 0) return aId < bId ? aId + '+' + bId : bId + '+' + aId;
    return i < j ? aId + '+' + bId : bId + '+' + aId;
  }

  function findCombo(aId, bId) {
    var c = cfg.combos || {};
    return c[aId + '+' + bId] || c[bId + '+' + aId] || null;
  }

  function comboKeyOf(aId, bId) {
    var c = cfg.combos || {};
    if (c[aId + '+' + bId]) return aId + '+' + bId;
    if (c[bId + '+' + aId]) return bId + '+' + aId;
    return null;
  }

  function findClusters(threshold) {
    var ids = idOrder();
    var parent = {};
    ids.forEach(function (id) { parent[id] = id; });
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function union(a, b) { a = find(a); b = find(b); if (a !== b) parent[a] = b; }
    var close = threshold * 0.95;
    for (var i = 0; i < ids.length; i++) {
      for (var j = i + 1; j < ids.length; j++) {
        var a = items[ids[i]], b = items[ids[j]];
        if (!a || !b) continue;
        if (worldDist(a, b) < close) union(ids[i], ids[j]);
      }
    }
    var map = {};
    ids.forEach(function (id) {
      var root = find(id);
      (map[root] = map[root] || []).push(id);
    });
    var out = [];
    ids.forEach(function (id) {
      var root = find(id);
      if (map[root] && map[root].length >= 3) {
        out.push(map[root]);
        delete map[root];
      }
    });
    out.forEach(function (arr) {
      arr.sort(function (a, b) { return ids.indexOf(a) - ids.indexOf(b); });
    });
    return out;
  }

  function activateGroup(key, ids) {
    var def = (cfg.groups && cfg.groups[key]) || { whisper: '共鸣', burst: 'combo', sfx: 'harmony' };
    var order = idOrder();
    var season = cfg.seasons[state.season] || cfg.seasons.spring;
    var sumX = 0, sumY = 0, colors = [];
    ids.forEach(function (id) {
      var it = items[id];
      if (!it) return;
      sumX += it.x; sumY += it.y;
      colors.push(it.def.burst);
      it.el.classList.remove('is-resonating');
      void it.el.offsetWidth;
      it.el.classList.add('is-resonating');
      (function (el) {
        window.setTimeout(function () { el.classList.remove('is-resonating'); }, 2400);
      })(it.el);
    });
    // 让群体里每一对的两两反应同时发生（静音、无小字，避免刷屏）
    for (var i = 0; i < ids.length; i++) {
      for (var j = i + 1; j < ids.length; j++) {
        var c = findCombo(ids[i], ids[j]);
        if (c) activateCombo(pairKey(ids[i], ids[j]), c, items[ids[i]], items[ids[j]], { silent: true, count: 14 });
      }
    }
    var mx = sumX / ids.length, my = sumY / ids.length;
    if (window.Garden.effects) {
      var groupColors = colors.concat((season.burstColors || []).slice(0, 2));
      window.Garden.effects.burst(mx, my, {
        kind: def.burst || 'combo',
        colors: groupColors,
        count: 80
      });
      if (window.Garden.effects.flourish) {
        window.Garden.effects.flourish(mx, my, {
          kind: (def.burst || 'glow') === 'tap' ? 'combo' : (def.burst || 'glow'),
          colors: groupColors,
          duration: 3.4,
          scale: 1.25,
          group: true
        });
      }
    }
    if (window.Garden.audio) window.Garden.audio.sfx(def.sfx || 'harmony');
    showWhisper(def.whisper || '共鸣', mx, my - 70);
    window.setTimeout(function () { updateConnections(); }, 60);
  }

  function updateConnections() {
    if (!els.connections) return;
    var threshold = bandThreshold();
    var inGarden = state.mode === 'garden';

    for (var i = 0; i < pairs.length; i++) {
      var line = lines[i];
      var a = items[pairs[i][0]];
      var b = items[pairs[i][1]];
      if (!line || !a || !b) continue;
      var d = worldDist(a, b);
      var t = 1 - d / threshold;
      var ck = comboKeyOf(a.id, b.id);
      var lit = !!(ck && state.comboActive[ck]);
      if (inGarden && t > 0) {
        line.setAttribute('x1', a.x.toFixed(1));
        line.setAttribute('y1', a.y.toFixed(1));
        line.setAttribute('x2', b.x.toFixed(1));
        line.setAttribute('y2', b.y.toFixed(1));
        line.style.opacity = String(lit ? Math.max(clamp(t * 1.25, 0, 0.85), 0.7) : clamp(t * 1.25, 0, 0.85));
        line.style.strokeWidth = (lit ? 2.2 + t * 1.2 : 1 + t * 1.2).toFixed(2);
        line.classList.toggle('is-combo', lit);
      } else {
        line.style.opacity = '0';
        line.classList.remove('is-combo');
      }
    }

    // 三个及以上元素连成一团：触发群体共鸣（一对二、一对多）
    var now = Date.now();
    var clusters = inGarden ? findClusters(threshold) : [];
    var present = {};
    clusters.forEach(function (ids) {
      var key = ids.join('+');
      present[key] = ids;
      if (!state.groupActive[key] && (state.groupCooldown[key] || 0) <= now) {
        state.groupActive[key] = true;
        state.groupCooldown[key] = now + 7000;
        activateGroup(key, ids);
      }
    });
    Object.keys(state.groupActive).forEach(function (key) {
      if (!present[key]) delete state.groupActive[key];
    });
    var inGroup = {};
    Object.keys(state.groupActive).forEach(function (key) {
      var ids = present[key];
      if (ids) ids.forEach(function (id) { inGroup[id] = true; });
    });

    var combos = cfg.combos || {};
    Object.keys(combos).forEach(function (key) {
      var parts = key.split('+');
      var a = items[parts[0]];
      var b = items[parts[1]];
      if (!a || !b) return;
      if (inGroup[a.id] && inGroup[b.id]) {
        delete state.comboActive[key];
        return;
      }
      var d = worldDist(a, b);
      var enter = threshold * 0.82;
      var exit = threshold * 1.12;
      if (state.comboActive[key]) {
        if (!inGarden || d > exit) delete state.comboActive[key];
      } else if (inGarden && d < enter) {
        state.comboActive[key] = true;
        activateCombo(key, combos[key], a, b);
      }
    });
  }

  /* ---------- 季节与背景 ---------- */
  function applyBg(id, initial) {
    var season = cfg.seasons[id];
    if (!season) return;
    var url = 'url("' + season.bg + '")';
    if (initial || !state.bgInit) {
      els.bgA.style.backgroundImage = url;
      els.bgA.classList.add('active');
      els.bgB.classList.remove('active');
      state.activeBg = 'a';
      state.bgInit = true;
      return;
    }
    var nextKey = state.activeBg === 'a' ? 'b' : 'a';
    var nextEl = nextKey === 'a' ? els.bgA : els.bgB;
    var curEl = state.activeBg === 'a' ? els.bgA : els.bgB;
    nextEl.style.backgroundImage = url;
    void nextEl.offsetWidth;
    nextEl.classList.add('active');
    curEl.classList.remove('active');
    state.activeBg = nextKey;
  }

  function showToast(season) {
    if (!els.toast) return;
    if (els.toastName) els.toastName.textContent = season.chapter;
    if (els.toastSub) els.toastSub.textContent = season.subtitle;
    els.toast.classList.add('show');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () { els.toast.classList.remove('show'); }, 2800);
  }

  function hideToast() {
    if (!els.toast) return;
    window.clearTimeout(state.toastTimer);
    els.toast.classList.remove('show');
  }

  function resetAutoDue() {
    state.autoDue = (cfg.autoSwitch && state.mode === 'garden') ? Date.now() + (cfg.seasonDurationMs || 120000) : 0;
  }

  function applySeason(id, opts) {
    if (!cfg.seasons[id]) return;
    opts = opts || {};
    var prev = state.season;
    var season = cfg.seasons[id];
    state.season = id;
    document.body.setAttribute('data-season', id);

    var root = document.documentElement;
    root.style.setProperty('--accent', season.accent);
    root.style.setProperty('--accent-soft', season.accentSoft);
    root.style.setProperty('--accent-glow', season.accentGlow);

    if (prev !== id || opts.initial) {
      applyBg(id, opts.initial);
      clearComboClasses();
      state.comboActive = {};
      state.groupActive = {};
    }

    if (els.homeSubtitle) els.homeSubtitle.textContent = season.subtitle;
    if (els.enterLabel) els.enterLabel.textContent = season.enterLabel;
    els.tabs.forEach(function (tab) {
      var on = tab.getAttribute('data-season-pick') === id;
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    if (window.Garden.effects) window.Garden.effects.setSeason(season);
    if (window.Garden.audio) window.Garden.audio.setSeason(id);

    if (state.mode === 'garden' && !opts.silent && prev !== id) {
      showToast(season);
      resetAutoDue();
      if (window.Garden.audio) window.Garden.audio.sfx('season');
    }
    updateConnections();
  }

  function setSeason(id, opts) {
    opts = opts || {};
    if (!cfg.seasons[id]) return;
    if (id === state.season && !opts.force) {
      if (state.mode === 'garden' && opts.manual) {
        showToast(cfg.seasons[id]);
        resetAutoDue();
      }
      return;
    }
    applySeason(id, opts);
  }

  function previewSeason(id) {
    setSeason(id, { fromHome: true });
  }

  function nextSeason() {
    var order = cfg.seasonOrder && cfg.seasonOrder.length ? cfg.seasonOrder : Object.keys(cfg.seasons);
    var idx = order.indexOf(state.season);
    var next = order[(idx + 1) % order.length];
    applySeason(next, { auto: true });
    return next;
  }

  function showHintForAWhile() {
    if (!els.hint) return;
    els.hint.classList.remove('hidden');
    window.clearTimeout(state.hintTimer);
    state.hintTimer = window.setTimeout(function () { els.hint.classList.add('hidden'); }, 11000);
  }

  function enter() {
    if (state.mode === 'garden') return;
    state.mode = 'garden';
    document.body.setAttribute('data-mode', 'garden');
    var season = cfg.seasons[state.season] || cfg.seasons.spring;
    showHintForAWhile();
    resetAutoDue();
    showToast(season);
    if (window.Garden.audio) {
      window.Garden.audio.playSeason(state.season);
      window.Garden.audio.sfx('season');
    }
    layoutAll();
  }

  function leave() {
    if (state.mode === 'home') return;
    if (state.dragging) endDrag(false);
    state.gestureDown = false;
    state.mode = 'home';
    document.body.setAttribute('data-mode', 'home');
    window.clearTimeout(state.hintTimer);
    if (els.hint) els.hint.classList.remove('hidden');
    hideToast();
    hideWhisper();
    state.autoDue = 0;
    if (window.Garden.audio) window.Garden.audio.pause();
    if (window.Garden.gesture && window.Garden.gesture.isActive && window.Garden.gesture.isActive()) {
      window.Garden.gesture.stop();
    }
    updateConnections();
  }

  function update() {
    if (state.mode === 'garden') {
      if (cfg.autoSwitch && state.autoDue && Date.now() >= state.autoDue) nextSeason();
      placeAllItems();
      updateConnections();
    }
  }

  function onResize() {
    placeAllItems();
    updateSvgSize();
    updateConnections();
  }

  function preload() {
    var ids = Object.keys(cfg.seasons);
    return Promise.all(ids.map(function (id) {
      return new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () { state.preloaded[id] = img; resolve(id); };
        img.onerror = function () { resolve(id); };
        img.src = cfg.seasons[id].bg;
      });
    }));
  }

  function init() {
    cacheEls();
    state.mode = document.body.getAttribute('data-mode') === 'garden' ? 'garden' : 'home';
    buildElements();
    buildLines();
    updateSvgSize();

    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerCancel, { passive: true });
    window.addEventListener('blur', function () { if (state.dragging) endDrag(false); });

    state.preloadPromise = preload();

    var initial = document.body.getAttribute('data-season') || 'spring';
    if (!cfg.seasons[initial]) initial = 'spring';
    state.season = '';
    layoutAll();
    applySeason(initial, { initial: true, silent: true, force: true });
  }

  function ready() {
    return state.preloadPromise || Promise.resolve();
  }

  window.Garden = window.Garden || {};
  window.Garden.scene = {
    init: init,
    ready: ready,
    enter: enter,
    leave: leave,
    setSeason: setSeason,
    previewSeason: previewSeason,
    nextSeason: nextSeason,
    update: update,
    gesturePointer: gesturePointer,
    endGesturePointer: endGesturePointer,
    getState: function () {
      return {
        mode: state.mode, season: state.season,
        combos: Object.keys(state.comboActive), groups: Object.keys(state.groupActive),
        elements: Object.keys(items).reduce(function (out, id) {
          var it = items[id];
          out[id] = { u: it.u, v: it.v, x: it.x, y: it.y, scale: it.scale };
          return out;
        }, {})
      };
    }
  };
})();
