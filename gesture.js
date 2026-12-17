/* 触感花园 · 摄像头手势（MediaPipe Hands）
 * 食指指尖移动光标，拇指与食指捏合抓起元素，松开即放下。
 * 任何一步失败都不影响鼠标 / 触屏操作。
 */
(function () {
  'use strict';

  var cfg = window.GardenConfig;
  var HAND_LINKS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17]
  ];

  var els = {};
  var active = false;
  var starting = false;
  var stream = null;
  var hands = null;
  var pollTimer = 0;
  var token = 0;
  var scriptPromise = null;
  var pointer = { x: 0, y: 0, visible: false };
  var lastHandAt = 0;
  var noHandShown = false;

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  function init() {
    els.video = document.getElementById('gesture-video');
    els.canvas = document.getElementById('gesture-canvas');
    els.status = document.getElementById('gesture-status');
    els.preview = document.getElementById('gesture-preview');
    els.cursor = document.getElementById('gesture-cursor');
    els.btn = document.getElementById('btn-gesture');
    els.label = document.getElementById('gesture-label');
    if (els.canvas) {
      els.canvas.width = 320;
      els.canvas.height = 240;
    }
    setStatus('抬起手，用食指移动光标');
  }

  function setStatus(text) {
    if (els.status) els.status.textContent = text;
  }

  function setLabel(text) {
    if (els.label) els.label.textContent = text;
  }

  function setButtonActive(on) {
    if (els.btn) {
      els.btn.classList.toggle('active', !!on);
      els.btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function setButtonLoading(on) {
    if (els.btn) els.btn.classList.toggle('loading', !!on);
  }

  function loadHandsScript() {
    if (typeof window.Hands === 'function') return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = cfg.handsBase + 'hands.js';
      script.async = true;
      script.onload = function () { resolve(); };
      script.onerror = function () {
        scriptPromise = null;
        reject(new Error('手势模型文件加载失败'));
      };
      document.head.appendChild(script);
    });
    return scriptPromise;
  }

  function releaseStream() {
    window.clearTimeout(pollTimer);
    if (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      stream = null;
    }
    if (els.video) {
      try { els.video.pause(); } catch (e) {}
      els.video.srcObject = null;
    }
    if (hands) {
      try { hands.close(); } catch (e) {}
      hands = null;
    }
  }

  function hideCursor() {
    pointer.visible = false;
    if (els.cursor) {
      els.cursor.classList.remove('visible', 'pinch');
    }
  }

  function stop(message) {
    token++;
    active = false;
    starting = false;
    releaseStream();
    hideCursor();
    if (els.preview) {
      els.preview.classList.remove('active');
      els.preview.setAttribute('aria-hidden', 'true');
    }
    setButtonActive(false);
    setButtonLoading(false);
    setLabel('手势');
    if (message) setStatus(message);
    if (window.Garden.scene && window.Garden.scene.endGesturePointer) {
      window.Garden.scene.endGesturePointer();
    }
  }

  function fail(message) {
    token++;
    active = false;
    starting = false;
    releaseStream();
    hideCursor();
    setButtonActive(false);
    setButtonLoading(false);
    setLabel('手势');
    if (window.Garden.scene && window.Garden.scene.endGesturePointer) {
      window.Garden.scene.endGesturePointer();
    }
    if (els.preview) {
      els.preview.classList.add('active');
      els.preview.setAttribute('aria-hidden', 'false');
    }
    setStatus(message);
    window.setTimeout(function () {
      if (!active && els.preview) {
        els.preview.classList.remove('active');
        els.preview.setAttribute('aria-hidden', 'true');
      }
    }, 4500);
  }

  async function start() {
    if (active || starting) return;
    starting = true;
    var my = ++token;
    setButtonLoading(true);
    setLabel('准备中');
    setStatus('正在请求摄像头…');
    if (els.preview) {
      els.preview.classList.add('active');
      els.preview.setAttribute('aria-hidden', 'false');
    }
    hideCursor();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('这个浏览器不支持摄像头');
      }
      var media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      if (my !== token) {
        try { media.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        return;
      }
      stream = media;
      els.video.srcObject = stream;
      try { await els.video.play(); } catch (e) {}
      setStatus('正在唤醒手势模型…');
      await loadHandsScript();
      if (my !== token) return;
      if (typeof window.Hands !== 'function') throw new Error('手势脚本没有导出 Hands');
      hands = new window.Hands({ locateFile: function (file) { return cfg.handsBase + file; } });
      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 0,
        minDetectionConfidence: 0.55,
        minTrackingConfidence: 0.5
      });
      hands.onResults(onResults);

      active = true;
      starting = false;
      setButtonLoading(false);
      setButtonActive(true);
      setLabel('手势中');
      setStatus('抬起手，用食指移动光标');
      pointer.x = window.innerWidth / 2;
      pointer.y = window.innerHeight / 2;
      pointer.visible = false;
      lastHandAt = performance.now();
      noHandShown = false;
      pump();
    } catch (err) {
      if (my !== token) return;
      var msg = '无法使用摄像头 · 用鼠标也可以';
      if (err) {
        if (err.name === 'NotAllowedError' || err.name === 'SecurityError') msg = '没有摄像头权限 · 用鼠标也可以';
        else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') msg = '没有找到摄像头 · 用鼠标也可以';
        else if (err.name === 'NotReadableError') msg = '摄像头被其他程序占用 · 用鼠标也可以';
        else if (err.message) msg = err.message + ' · 用鼠标也可以';
      }
      fail(msg);
    }
  }

  function toggle() {
    if (active || starting) stop(); else start();
  }

  function schedulePump() {
    window.clearTimeout(pollTimer);
    pollTimer = window.setTimeout(pump, 33);
  }

  async function pump() {
    if (!active || !hands) return;
    if (els.video && els.video.readyState >= 2) {
      try {
        await hands.send({ image: els.video });
      } catch (e) {
        if (active) {
          fail('手势识别出了点问题 · 用鼠标也可以');
        }
        return;
      }
    }
    if (active) schedulePump();
  }

  function drawHand(landmarks) {
    if (!els.canvas) return;
    var ctx = els.canvas.getContext('2d');
    var w = els.canvas.width;
    var h = els.canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks || landmarks.length < 21) return;

    var pts = landmarks.map(function (p) {
      return { x: (1 - p.x) * w, y: p.y * h };
    });

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255, 225, 240, 0.75)';
    HAND_LINKS.forEach(function (pair) {
      var a = pts[pair[0]];
      var b = pts[pair[1]];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    pts.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.9, 0, Math.PI * 2);
      ctx.fill();
    });

    var palm = Math.hypot(landmarks[0].x - landmarks[9].x, landmarks[0].y - landmarks[9].y) || 0.001;
    var pinch = Math.hypot(landmarks[4].x - landmarks[8].x, landmarks[4].y - landmarks[8].y) / palm < 0.62;

    ctx.fillStyle = pinch ? '#ffe08a' : '#ffb7d5';
    [4, 8].forEach(function (idx) {
      var p = pts[idx];
      ctx.beginPath();
      ctx.arc(p.x, p.y, pinch ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function onResults(results) {
    var lms = results && results.multiHandLandmarks && results.multiHandLandmarks[0];
    drawHand(lms);
    var now = performance.now();

    if (lms && lms.length >= 21) {
      noHandShown = false;
      lastHandAt = now;

      var palm = Math.hypot(lms[0].x - lms[9].x, lms[0].y - lms[9].y) || 0.001;
      var pinchDist = Math.hypot(lms[4].x - lms[8].x, lms[4].y - lms[8].y);
      var pinched = pinchDist / palm < 0.62;

      var nx = clamp((1 - lms[8].x - 0.5) * 1.35 + 0.5, 0.01, 0.99);
      var ny = clamp((lms[8].y - 0.5) * 1.35 + 0.5, 0.02, 0.98);
      var tx = nx * window.innerWidth;
      var ty = ny * window.innerHeight;

      if (!pointer.visible) {
        pointer.visible = true;
        pointer.x = tx;
        pointer.y = ty;
        setStatus('食指移动 · 拇指和食指捏合抓取');
      } else {
        pointer.x += (tx - pointer.x) * 0.35;
        pointer.y += (ty - pointer.y) * 0.35;
      }

      if (els.cursor) {
        els.cursor.style.left = pointer.x.toFixed(1) + 'px';
        els.cursor.style.top = pointer.y.toFixed(1) + 'px';
        els.cursor.classList.add('visible');
        els.cursor.classList.toggle('pinch', pinched);
      }
      if (window.Garden.scene && window.Garden.scene.gesturePointer) {
        window.Garden.scene.gesturePointer(pointer.x, pointer.y, pinched);
      }
    } else {
      if (now - lastHandAt > 900) {
        if (pointer.visible) {
          hideCursor();
          if (window.Garden.scene && window.Garden.scene.endGesturePointer) {
            window.Garden.scene.endGesturePointer();
          }
        }
        if (!noHandShown) {
          noHandShown = true;
          setStatus('把手放进画面里，食指就是光标');
        }
      }
    }
  }

  function isActive() { return active || starting; }

  window.Garden = window.Garden || {};
  window.Garden.gesture = {
    init: init,
    start: start,
    stop: stop,
    toggle: toggle,
    isActive: isActive
  };
})();
