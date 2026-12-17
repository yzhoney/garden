/* 触感花园 · 启动与界面绑定
 * 初始化顺序：氛围粒子 → 音乐 → 场景 → 手势；rAF 中更新场景与粒子。
 */
(function () {
  'use strict';

  var lastTime = 0;
  var loadingDone = false;
  var parallaxQueued = false;
  var parallax = { x: 0, y: 0 };

  function $(id) { return document.getElementById(id); }

  function finishLoading() {
    if (loadingDone) return;
    loadingDone = true;
    document.body.setAttribute('data-ready', 'true');
  }

  function bindUI() {
    var enterBtn = $('enter-btn');
    if (enterBtn) {
      enterBtn.addEventListener('click', function () {
        window.Garden.scene.enter();
      });
    }

    var homeBtn = $('btn-home');
    if (homeBtn) {
      homeBtn.addEventListener('click', function () {
        window.Garden.scene.leave();
      });
    }

    var tabs = document.querySelectorAll('.season-tab[data-season-pick]');
    Array.prototype.forEach.call(tabs, function (tab) {
      tab.addEventListener('click', function () {
        var id = tab.getAttribute('data-season-pick');
        if (!id) return;
        var state = window.Garden.scene.getState();
        if (state.mode === 'garden') {
          window.Garden.scene.setSeason(id, { manual: true });
        } else {
          window.Garden.scene.previewSeason(id);
        }
        if (window.Garden.audio && window.Garden.audio.sfx) {
          window.Garden.audio.sfx('season');
        }
      });
    });

    var musicBtn = $('btn-music');
    if (musicBtn) {
      musicBtn.addEventListener('click', function () {
        window.Garden.audio.toggle();
      });
    }

    var nextBtn = $('btn-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        window.Garden.audio.next();
      });
    }

    var gestureBtn = $('btn-gesture');
    if (gestureBtn) {
      gestureBtn.addEventListener('click', function () {
        window.Garden.gesture.toggle();
      });
    }

    window.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        var state = window.Garden.scene.getState();
        if (state.mode === 'garden') window.Garden.scene.leave();
      }
    });

    // 有些浏览器会拦截首次自动播放：等用户在音乐按钮之外做下一次操作时再试一次。
    function resumeMusicFromGesture(event) {
      if (event && event.target && event.target.closest && event.target.closest('#btn-music')) return;
      if (!window.Garden.audio || !window.Garden.audio.getState) return;
      var audioState = window.Garden.audio.getState();
      if (audioState.wantPlay && !audioState.playing) window.Garden.audio.play();
    }
    window.addEventListener('pointerdown', resumeMusicFromGesture, { capture: true, passive: true });
    window.addEventListener('keydown', resumeMusicFromGesture, { capture: true });

    window.addEventListener('pointermove', function (event) {
      parallax.x = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      parallax.y = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      if (!parallaxQueued) {
        parallaxQueued = true;
        window.requestAnimationFrame(applyParallax);
      }
    }, { passive: true });

    window.addEventListener('pointerleave', function () {
      parallax.x = 0;
      parallax.y = 0;
      if (!parallaxQueued) {
        parallaxQueued = true;
        window.requestAnimationFrame(applyParallax);
      }
    });
  }

  function applyParallax() {
    parallaxQueued = false;
    var root = document.documentElement;
    root.style.setProperty('--px', parallax.x.toFixed(3));
    root.style.setProperty('--py', parallax.y.toFixed(3));
  }

  function loop(now) {
    var dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
    lastTime = now;
    try {
      // 先让镜头走，再让画里的元素/热点按新镜头归位
      if (window.Garden.view && window.Garden.view.update) window.Garden.view.update(dt);
      if (window.Garden.scene && window.Garden.scene.update) window.Garden.scene.update();
      if (window.Garden.life && window.Garden.life.update) window.Garden.life.update(dt);
      if (window.Garden.effects && window.Garden.effects.update) window.Garden.effects.update(dt);
    } catch (err) {
      console.error('[Garden] 帧更新出错：', err);
    }
    window.requestAnimationFrame(loop);
  }

  function boot() {
    try {
      window.Garden.effects.init($('fx'));
      window.Garden.audio.init();
      // 镜头先就位，场景里的元素/热点才知道自己该落在画面哪里
      if (window.Garden.view) window.Garden.view.init();
      window.Garden.scene.init();
      if (window.Garden.life) window.Garden.life.init();
      window.Garden.gesture.init();
      bindUI();
    } catch (err) {
      console.error('[Garden] 初始化出错：', err);
      finishLoading();
    }

    window.requestAnimationFrame(loop);

    try {
      window.Garden.scene.ready().then(finishLoading, finishLoading);
    } catch (err) {
      finishLoading();
    }
    window.setTimeout(finishLoading, 5000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
