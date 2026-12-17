/* 触感花园 · 氛围粒子与组合光效
 * 四季的日常粒子（花瓣 / 萤火 / 落叶 / 雪）画在背景之上、元素之下；
 * 拖拽、触碰、组合时产生的短暂光点也在这里。
 */
(function () {
  'use strict';

  var cfg = window.GardenConfig;
  var canvas = null;
  var ctx = null;
  var W = 0;
  var H = 0;
  var DPR = 1;
  var currentSeason = null;
  var seasonType = 'spring';
  var palette = ['#ffd1e4', '#ff9fc8', '#fff0f7', '#f7c8ff'];
  var reduceMotion = false;
  var ambient = [];
  var bursts = [];
  var flourishes = [];
  var spriteCache = {};

  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  function random(min, max) { return min + Math.random() * (max - min); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function glowSprite(color) {
    if (spriteCache[color]) return spriteCache[color];
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, rgba(color, 1));
    grd.addColorStop(0.22, rgba(color, 0.65));
    grd.addColorStop(0.55, rgba(color, 0.16));
    grd.addColorStop(1, rgba(color, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    spriteCache[color] = c;
    return c;
  }

  function getSeason(seasonOrId) {
    if (!seasonOrId) return cfg.seasons[seasonType] || cfg.seasons.spring;
    if (typeof seasonOrId === 'string') return cfg.seasons[seasonOrId] || cfg.seasons.spring;
    return seasonOrId;
  }

  function seedAmbient() {
    ambient = [];
    var area = (W * H) / (1920 * 1080);
    var base = reduceMotion ? 12 : Math.round(Math.min(92, Math.max(36, 78 * Math.min(1.25, Math.max(0.55, area)))));
    var colors = palette.slice();
    for (var i = 0; i < base; i++) {
      var p = {
        x: Math.random() * W,
        y: Math.random() * H,
        vx: 0, vy: 0,
        size: 4,
        z: random(0.55, 1.25),
        rot: Math.random() * Math.PI * 2,
        vrot: random(-0.7, 0.7),
        color: pick(colors),
        alpha: random(0.45, 0.9),
        phase: Math.random() * Math.PI * 2,
        twinkle: random(1.1, 2.6),
        kind: 'petal'
      };
      if (seasonType === 'spring') {
        p.kind = i % 9 === 0 ? 'glint' : 'petal';
        p.x = Math.random() * (W + 160) - 80;
        p.y = Math.random() * H;
        p.vx = random(-14, 24);
        p.vy = p.kind === 'glint' ? random(-4, 6) : random(22, 54);
        p.size = p.kind === 'glint' ? random(1.6, 2.8) : random(4.5, 9.5);
        p.color = p.kind === 'glint' ? '#fff4fb' : pick(['#ffd1e4', '#ffb3d1', '#fff0f7', '#f7c8ff', '#ffe3ee']);
        p.alpha = p.kind === 'glint' ? random(0.35, 0.7) : random(0.5, 0.9);
      } else if (seasonType === 'summer') {
        var isBubble = i % 8 === 0;
        p.kind = isBubble ? 'bubble' : 'firefly';
        p.x = Math.random() * W;
        p.y = isBubble ? Math.random() * H : random(H * 0.18, H * 0.96);
        p.vx = isBubble ? random(-6, 6) : random(-11, 11);
        p.vy = isBubble ? random(-26, -10) : random(-9, 9);
        p.size = isBubble ? random(5, 11) : random(1.3, 3.0);
        p.color = isBubble ? '#d6f6ff' : pick(['#e7ff9c', '#c9ffd1', '#fff2a8', '#a9f0ff', '#d8ff9e']);
        p.alpha = isBubble ? random(0.25, 0.5) : random(0.55, 0.95);
        p.twinkle = random(1.4, 3.2);
      } else if (seasonType === 'autumn') {
        p.kind = i % 10 === 0 ? 'glint' : 'leaf';
        p.x = Math.random() * (W + 160) - 80;
        p.y = Math.random() * H;
        p.vx = p.kind === 'glint' ? random(-4, 4) : random(-26, 18);
        p.vy = p.kind === 'glint' ? random(-3, 5) : random(28, 64);
        p.size = p.kind === 'glint' ? random(1.6, 2.8) : random(6, 11);
        p.color = p.kind === 'glint' ? '#ffe9c4' : pick(['#ffb347', '#ff8a3d', '#ffd58a', '#e8662e', '#ffc06a']);
        p.alpha = p.kind === 'glint' ? random(0.3, 0.65) : random(0.55, 0.92);
        p.vrot = random(-1.4, 1.4);
      } else {
        p.kind = i % 11 === 0 ? 'glint' : 'snow';
        p.x = Math.random() * (W + 120) - 60;
        p.y = Math.random() * H;
        p.vx = random(-9, 9);
        p.vy = p.kind === 'glint' ? random(2, 8) : random(18, 42);
        p.size = p.kind === 'glint' ? random(1.4, 2.6) : random(1.1, 3.2);
        p.color = p.kind === 'glint' ? '#ffffff' : pick(['#ffffff', '#e8f4ff', '#cfe8ff', '#b8d8ff']);
        p.alpha = p.kind === 'glint' ? random(0.35, 0.7) : random(0.5, 0.95);
      }
      ambient.push(p);
    }
  }

  function resize() {
    if (!canvas) return;
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    if (ctx) ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    seedAmbient();
  }

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas ? canvas.getContext('2d') : null;
    reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var resizePending = false;
    window.addEventListener('resize', function () {
      if (resizePending) return;
      resizePending = true;
      window.requestAnimationFrame(function () { resizePending = false; resize(); });
    });
    setSeason(currentSeason || cfg.seasons.spring);
  }

  function setSeason(seasonOrId) {
    currentSeason = getSeason(seasonOrId);
    seasonType = currentSeason.particleType || 'spring';
    palette = (currentSeason.burstColors || palette).slice();
    if (reduceMotion) palette = palette.concat(['#ffffff']);
    if (W && H) seedAmbient();
  }

  function drawPetal(p) {
    var s = p.size * p.z;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha * (0.72 + 0.28 * Math.sin(p.phase));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.9, -s * 0.55, s * 0.7, s * 0.55, 0, s);
    ctx.bezierCurveTo(-s * 0.7, s * 0.55, -s * 0.9, -s * 0.55, 0, -s);
    ctx.fill();
    ctx.restore();
  }

  function drawLeaf(p) {
    var s = p.size * p.z;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha * (0.78 + 0.22 * Math.sin(p.phase * 0.8));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.95, -s * 0.28, s * 0.72, s * 0.52, 0, s);
    ctx.bezierCurveTo(-s * 0.72, s * 0.52, -s * 0.95, -s * 0.28, 0, -s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,244,220,.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.8);
    ctx.lineTo(0, s * 0.85);
    ctx.stroke();
    ctx.restore();
  }

  function drawGlow(p, color, radius) {
    var sp = glowSprite(color);
    var s = radius * p.z;
    ctx.globalAlpha = p.alpha;
    ctx.drawImage(sp, p.x - s * 2, p.y - s * 2, s * 4, s * 4);
    ctx.globalAlpha = Math.min(1, p.alpha * 1.2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.6, s * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSnow(p) {
    var s = p.size * p.z;
    ctx.globalAlpha = p.alpha * (0.78 + 0.22 * Math.sin(p.phase));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBubble(p) {
    var s = p.size * p.z;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.strokeStyle = 'rgba(226,248,255,.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = p.alpha * 0.6;
    ctx.beginPath();
    ctx.arc(p.x - s * 0.32, p.y - s * 0.32, s * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  function drawAmbient() {
    for (var i = 0; i < ambient.length; i++) {
      var p = ambient[i];
      if (p.kind === 'petal') drawPetal(p);
      else if (p.kind === 'leaf') drawLeaf(p);
      else if (p.kind === 'snow') drawSnow(p);
      else if (p.kind === 'bubble') drawBubble(p);
      else if (p.kind === 'glint') {
        var tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(p.phase));
        drawGlow({ x: p.x, y: p.y, z: p.z, alpha: p.alpha * tw * 0.85 }, p.color, p.size * 1.15);
      } else if (p.kind === 'firefly') {
        var t = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(p.phase), 2);
        drawGlow({ x: p.x, y: p.y, z: p.z, alpha: p.alpha * t }, p.color, p.size * 2.6);
      }
    }
    ctx.globalAlpha = 1;
  }

  function updateAmbient(dt) {
    var speed = reduceMotion ? 0.25 : 1;
    var t = dt * speed;
    for (var i = 0; i < ambient.length; i++) {
      var p = ambient[i];
      p.phase += p.twinkle * t;
      if (p.kind === 'firefly') {
        p.x += (p.vx + Math.sin(p.phase * 0.45) * 9) * t * p.z;
        p.y += (p.vy + Math.cos(p.phase * 0.36) * 7) * t * p.z;
        if (p.x < -20) p.x = W + 20;
        if (p.x > W + 20) p.x = -20;
        if (p.y < H * 0.14) p.y = H * 0.14;
        if (p.y > H * 0.94) p.y = H * 0.94;
        if (p.y < H * 0.16) p.vy = Math.abs(p.vy);
        if (p.y > H * 0.92) p.vy = -Math.abs(p.vy);
        continue;
      }
      if (p.kind === 'bubble') {
        p.y += p.vy * t * p.z;
        p.x += (p.vx + Math.sin(p.phase * 0.5) * 5) * t * p.z;
        if (p.y < -30) { p.y = H + 20; p.x = Math.random() * W; }
        continue;
      }
      if (p.kind === 'glint') {
        p.x += p.vx * t * p.z;
        p.y += p.vy * t * p.z;
        if (p.x < -20) p.x = W + 20;
        if (p.x > W + 20) p.x = -20;
        if (p.y < -20) p.y = H + 20;
        if (p.y > H + 20) p.y = -20;
        continue;
      }
      p.rot += p.vrot * t;
      var sway = p.kind === 'leaf' ? Math.sin(p.phase * 0.9) * 24 : Math.sin(p.phase * 0.65) * 12;
      p.x += (p.vx + sway) * t * p.z;
      p.y += p.vy * t * p.z;
      if (p.y > H + 40) {
        p.y = -30;
        p.x = Math.random() * (W + 120) - 60;
      }
      if (p.x < -70) p.x = W + 40;
      if (p.x > W + 70) p.x = -40;
    }
  }

  /* ---------- 触碰 / 组合的一次性光效 ---------- */
  function burst(x, y, opts) {
    opts = opts || {};
    var colors = opts.colors && opts.colors.length ? opts.colors : (currentSeason ? currentSeason.burstColors : palette);
    var kind = opts.kind || 'tap';
    var count = opts.count || (reduceMotion ? 12 : 28);
    var maxLife = kind === 'tap' ? 1.25 : 1.9;
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var speed = kind === 'tap' ? random(25, 100) : random(50, 220);
      var isPetal = kind === 'bloom' && i % 5 < 2;
      var p = {
        kind: isPetal ? 'petal' : 'spark',
        x: x,
        y: y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - (kind === 'sprout' ? random(20, 70) : random(0, 30)),
        gravity: isPetal ? 85 : (kind === 'sprout' ? -55 : 18),
        life: reduceMotion ? maxLife * 0.6 : random(maxLife * 0.55, maxLife),
        maxLife: maxLife,
        size: isPetal ? random(3.5, 6.5) : (kind === 'tap' ? random(1.2, 2.4) : random(1.5, 3.2)),
        color: pick(colors),
        rot: Math.random() * Math.PI * 2,
        vrot: random(-4, 4),
        alpha: random(0.65, 1)
      };
      bursts.push(p);
    }
    if (bursts.length > 240) bursts.splice(0, bursts.length - 240);
  }

  function updateBursts(dt) {
    for (var i = bursts.length - 1; i >= 0; i--) {
      var p = bursts[i];
      p.life -= dt;
      if (p.life <= 0) { bursts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= Math.max(0, 1 - 1.15 * dt);
      p.vy *= Math.max(0, 1 - 0.55 * dt);
      p.rot += p.vrot * dt;
    }
  }

  /* ---------- 组合的「画面回应」：绽开 / 抽芽 / 蝴蝶群 / 星光 ---------- */
  function flourish(x, y, opts) {
    opts = opts || {};
    var colors = opts.colors && opts.colors.length ? opts.colors : (currentSeason ? currentSeason.burstColors : palette);
    flourishes.push({
      kind: opts.kind || 'glow',
      x: x, y: y,
      t: 0,
      dur: reduceMotion ? 0.9 : (opts.duration || 2.6),
      colors: colors.slice(0, 5),
      seed: Math.random() * 6.28,
      scale: opts.scale || 1,
      group: !!opts.group
    });
    if (flourishes.length > 6) flourishes.splice(0, flourishes.length - 6);
  }

  function updateFlourishes(dt) {
    for (var i = flourishes.length - 1; i >= 0; i--) {
      flourishes[i].t += dt;
      if (flourishes[i].t >= flourishes[i].dur) flourishes.splice(i, 1);
    }
  }

  function drawPetalLocal(size, color, alpha) {
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    var s = size;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * .8, -s * .5, s * .6, s * .5, 0, s);
    ctx.bezierCurveTo(-s * .6, s * .5, -s * .8, -s * .5, 0, -s);
    ctx.fill();
  }

  function drawButterflyGlyph(size, color, flap, alpha) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    var w = size * (0.35 + 0.65 * Math.abs(Math.sin(flap)));
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(side * w * 1.4, -size * 1.2, side * w * 1.9, -size * 0.1, 0, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(side * w * 1.3, size * 0.7, side * w * 1.0, size * 1.25, 0, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFlourish(f) {
    var p = Math.min(1, f.t / f.dur);
    var out = Math.pow(1 - p, 1.25);
    var env = Math.min(1, p * 5) * out;
    var c0 = f.colors[0] || '#ffffff';
    var c1 = f.colors[1] || c0;
    var c2 = f.colors[2] || c1;
    var baseR = 42 * f.scale;

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.globalCompositeOperation = 'lighter';

    // 中心柔光
    var core = glowSprite(c0);
    var cs = (60 + 160 * p) * f.scale;
    ctx.globalAlpha = 0.55 * env;
    ctx.drawImage(core, -cs / 2, -cs / 2, cs, cs);

    // 扩散光环
    var rings = f.kind === 'combo' ? 4 : 2;
    for (var r = 0; r < rings; r++) {
      var rad = baseR * (0.45 + p * (1.5 + r * 0.48 + (f.kind === 'combo' ? 0.7 : 0)));
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(r % 2 ? c1 : c2, 0.62 * env);
      ctx.lineWidth = Math.max(1, 3.4 * (1 - p));
      ctx.shadowColor = r % 2 ? c1 : c2;
      ctx.shadowBlur = 16 * env;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    if (f.kind === 'bloom' || f.kind === 'combo' || f.kind === 'tap') {
      var petals = f.kind === 'tap' ? 6 : (f.group ? 16 : 10);
      for (var i = 0; i < petals; i++) {
        var ang = (i / petals) * Math.PI * 2 + f.seed;
        var dist = baseR * (0.3 + p * 1.5);
        ctx.save();
        ctx.rotate(ang);
        ctx.translate(dist, f.kind === 'tap' ? 0 : -p * 14);
        ctx.rotate(p * 1.8 + i);
        drawPetalLocal((f.kind === 'tap' ? 4.5 : 7) * f.scale, i % 2 ? c0 : c1, 0.85 * env);
        ctx.restore();
      }
    } else if (f.kind === 'sprout') {
      // 一株向上长出的光藤 + 两侧叶片 + 上浮光点
      var h = baseR * (0.4 + 2.5 * Math.min(1, p * 1.3)) * f.scale;
      ctx.strokeStyle = rgba(c1, 0.9 * env);
      ctx.lineWidth = 3 * f.scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, baseR * 0.45);
      ctx.bezierCurveTo(-baseR * 0.35, 0, baseR * 0.42, -h * 0.55, 0, -h);
      ctx.stroke();
      for (var k = 1; k <= 4; k++) {
        var lt = k / 4, ly = baseR * 0.45 - h * lt, dir = k % 2 ? 1 : -1;
        ctx.save();
        ctx.translate(dir * baseR * 0.13, ly);
        ctx.rotate(dir * -0.7);
        drawPetalLocal(7 * f.scale, k % 2 ? c0 : c2, 0.82 * env);
        ctx.restore();
        var sp = glowSprite(k % 2 ? c1 : c0);
        ctx.globalAlpha = 0.6 * env;
        ctx.drawImage(sp, dir * (baseR * 0.3 + 6) - 9, -12 - Math.sin(f.t * 5 + k) * 12, 18, 18);
      }
    } else if (f.kind === 'flutter') {
      // 从中心飞出一小群蝴蝶，绕两圈
      var nb = f.group ? 8 : 5;
      for (var b = 0; b < nb; b++) {
        var bt = Math.max(0, Math.min(1, p * 1.2 - b * 0.05));
        var ba = (b / nb) * Math.PI * 2 + f.seed + f.t * 1.6;
        var br = baseR * (0.55 + bt * 1.25) * f.scale;
        ctx.save();
        ctx.translate(Math.cos(ba) * br, Math.sin(ba) * br * 0.72 - 12 * bt);
        ctx.rotate(Math.cos(ba) * 0.4);
        drawButterflyGlyph((10 + 3 * (b % 2)) * f.scale, f.colors[b % f.colors.length], f.t * 14 + b, 0.92 * env);
        ctx.restore();
      }
    } else if (f.kind === 'glow') {
      // 星光四射
      for (var s = 0; s < 6; s++) {
        var a2 = (s / 6) * Math.PI * 2 + f.seed + p;
        var d2 = baseR * (0.25 + p * 1.6);
        ctx.save();
        ctx.translate(Math.cos(a2) * d2, Math.sin(a2) * d2);
        ctx.rotate(a2);
        ctx.strokeStyle = rgba(s % 2 ? c0 : c1, 0.75 * env);
        ctx.lineWidth = 2 * f.scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-8 * f.scale, 0);
        ctx.lineTo(8 * f.scale, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawFlourishes() {
    for (var i = 0; i < flourishes.length; i++) drawFlourish(flourishes[i]);
  }

  function drawBursts() {
    for (var i = 0; i < bursts.length; i++) {
      var p = bursts[i];
      var fade = Math.min(1, p.life / (p.maxLife * 0.45));
      var a = p.alpha * fade;
      if (p.kind === 'petal') {
        var saved = p.alpha;
        p.alpha = a;
        drawPetal({ x: p.x, y: p.y, z: 1, rot: p.rot, size: p.size, color: p.color, alpha: a, phase: 0 });
        p.alpha = saved;
      } else {
        drawGlow({ x: p.x, y: p.y, z: 1, alpha: a }, p.color, p.size * 2.2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function update(dt) {
    if (!ctx) return;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    updateAmbient(dt);
    updateBursts(dt);
    updateFlourishes(dt);
    ctx.clearRect(0, 0, W, H);
    drawAmbient();
    drawBursts();
    drawFlourishes();
  }

  window.Garden = window.Garden || {};
  window.Garden.effects = {
    init: init,
    setSeason: setSeason,
    burst: burst,
    flourish: flourish,
    update: update,
    resize: resize
  };
})();
