/* 触感花园 · 音乐与轻音效
 * 音乐用原生 <audio>，每季两首，可播放/暂停/换一首。
 * 触碰、组合、季节切换的轻音效用 WebAudio 现场合成，不需要额外音频文件。
 */
(function () {
  'use strict';

  var cfg = window.GardenConfig;
  var player = new Audio();
  player.preload = 'auto';
  player.volume = typeof cfg.musicVolume === 'number' ? cfg.musicVolume : 0.32;

  var state = { season: 'spring', index: 0, playing: false, wantPlay: false, error: '' };
  var els = { title: null, now: null, btn: null };

  function tracks(season) {
    return (cfg.music && cfg.music[season]) || [];
  }

  function currentTrack() {
    var list = tracks(state.season);
    if (!list.length) return null;
    return list[state.index % list.length];
  }

  function setLabel(text) {
    if (els.title) els.title.textContent = text;
  }

  function syncUI() {
    if (els.now) els.now.classList.toggle('playing', state.playing);
    if (els.btn) {
      els.btn.classList.toggle('active', state.playing);
      els.btn.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
    }
  }

  function load(autoplay) {
    var track = currentTrack();
    if (!track) {
      state.playing = false;
      setLabel('音乐未配置');
      syncUI();
      return;
    }
    if (player.dataset.src !== track.src) {
      player.dataset.src = track.src;
      player.src = track.src;
      player.load();
    }
    setLabel(track.title);
    if (autoplay) {
      state.wantPlay = true;
      var p = player.play();
      if (p && p.then) {
        p.then(function () { state.playing = true; syncUI(); })
         .catch(function (err) { state.playing = false; state.error = (err && err.name) || 'play'; syncUI(); });
      }
    }
  }

  player.addEventListener('playing', function () {
    state.playing = true;
    state.wantPlay = true;
    syncUI();
  });
  player.addEventListener('pause', function () {
    state.playing = false;
    syncUI();
  });
  player.addEventListener('ended', function () {
    if (!state.wantPlay) return;
    var list = tracks(state.season);
    state.index = (state.index + 1) % Math.max(1, list.length);
    load(true);
  });
  player.addEventListener('error', function () {
    state.playing = false;
    state.error = 'load';
    syncUI();
  });

  function init() {
    els.title = document.getElementById('track-title');
    els.now = document.getElementById('now-playing');
    els.btn = document.getElementById('btn-music');
    var initial = document.body.getAttribute('data-season') || 'spring';
    state.season = cfg.seasons[initial] ? initial : 'spring';
    state.index = 0;
    state.playing = false;
    state.wantPlay = false;
    load(false);
    syncUI();
  }

  function playSeason(season) {
    if (cfg.seasons[season]) state.season = season;
    state.index = 0;
    state.wantPlay = true;
    load(true);
  }

  function setSeason(season) {
    if (!cfg.seasons[season]) return;
    var wasPlaying = state.playing || state.wantPlay;
    state.season = season;
    state.index = 0;
    load(wasPlaying);
  }

  function play() {
    var track = currentTrack();
    if (!track) return;
    state.wantPlay = true;
    if (player.dataset.src !== track.src) {
      load(true);
      return;
    }
    var p = player.play();
    if (p && p.then) {
      p.then(function () { state.playing = true; syncUI(); })
       .catch(function () { state.playing = false; syncUI(); });
    }
  }

  function pause() {
    state.wantPlay = false;
    player.pause();
    state.playing = false;
    syncUI();
  }

  function toggle() {
    if (state.playing) pause(); else play();
    return state.playing;
  }

  function next() {
    var list = tracks(state.season);
    if (!list.length) return;
    state.index = (state.index + 1) % list.length;
    load(state.wantPlay || state.playing);
  }

  function isPlaying() { return state.playing; }
  function getState() {
    return {
      season: state.season,
      index: state.index,
      playing: state.playing,
      wantPlay: state.wantPlay,
      error: state.error,
      readyState: player.readyState,
      networkState: player.networkState,
      paused: player.paused,
      currentTime: player.currentTime,
      duration: player.duration,
      src: player.getAttribute('src') || ''
    };
  }

  /* ---------- WebAudio 轻音效 ---------- */
  var sfxCtx = null;
  var sfxMaster = null;

  function ensureSfx() {
    if (sfxCtx) return sfxCtx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      sfxCtx = new AC();
      sfxMaster = sfxCtx.createGain();
      sfxMaster.gain.value = 0.55;
      sfxMaster.connect(sfxCtx.destination);
    } catch (e) {
      sfxCtx = null;
    }
    return sfxCtx;
  }

  function tone(freq, startOffset, duration, type, gain, endFreq) {
    var ctx = ensureSfx();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    var t0 = ctx.currentTime + Math.max(0, startOffset || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, gain || 0.03), t0 + Math.min(0.03, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(sfxMaster);
    osc.start(t0);
    osc.stop(t0 + duration + 0.04);
  }

  function sfx(name) {
    try {
      switch (name) {
        case 'orb':
          tone(880, 0, 0.55, 'sine', 0.040, 1320);
          tone(1320, 0.08, 0.45, 'sine', 0.022);
          break;
        case 'seed':
          tone(330, 0, 0.30, 'triangle', 0.050, 440);
          tone(660, 0.10, 0.35, 'sine', 0.020);
          break;
        case 'flower':
          tone(659, 0, 0.50, 'sine', 0.040);
          tone(988, 0.12, 0.55, 'sine', 0.032);
          break;
        case 'drop':
          tone(1047, 0, 0.18, 'sine', 0.050, 520);
          tone(1319, 0.06, 0.25, 'sine', 0.020);
          break;
        case 'butterfly':
          tone(1175, 0, 0.16, 'triangle', 0.022);
          tone(1480, 0.05, 0.16, 'triangle', 0.020);
          tone(1760, 0.10, 0.22, 'triangle', 0.018);
          break;
        case 'crystal':
          tone(1568, 0, 0.85, 'sine', 0.026);
          tone(2349, 0.02, 0.65, 'sine', 0.012);
          break;
        case 'tap':
          tone(740, 0, 0.22, 'sine', 0.028);
          break;
        case 'connect':
          tone(523, 0, 0.55, 'sine', 0.018);
          tone(659, 0.04, 0.55, 'sine', 0.016);
          tone(784, 0.08, 0.55, 'sine', 0.014);
          break;
        case 'bloom':
        case 'combo':
          tone(523, 0, 0.55, 'sine', 0.032);
          tone(659, 0.08, 0.55, 'sine', 0.030);
          tone(784, 0.16, 0.60, 'sine', 0.028);
          tone(1047, 0.24, 0.70, 'sine', 0.026);
          break;
        case 'sprout':
          tone(262, 0, 0.40, 'triangle', 0.038, 330);
          tone(330, 0.10, 0.42, 'triangle', 0.034);
          tone(392, 0.20, 0.45, 'triangle', 0.030);
          tone(523, 0.30, 0.55, 'sine', 0.026);
          break;
        case 'flutter':
          tone(1047, 0, 0.22, 'sine', 0.024);
          tone(1319, 0.06, 0.24, 'sine', 0.022);
          tone(1568, 0.12, 0.28, 'sine', 0.020);
          tone(2093, 0.18, 0.35, 'sine', 0.016);
          break;
        case 'season':
          tone(440, 0, 0.70, 'sine', 0.020);
          tone(660, 0.12, 0.80, 'sine', 0.016);
          tone(880, 0.24, 0.90, 'sine', 0.012);
          break;
        case 'chime':
          tone(784, 0, 0.55, 'sine', 0.022);
          tone(1175, 0.06, 0.70, 'sine', 0.014);
          tone(1568, 0.14, 0.75, 'sine', 0.010);
          break;
        case 'harmony':
          tone(349, 0, 0.90, 'sine', 0.022);
          tone(440, 0.10, 0.95, 'sine', 0.020);
          tone(523, 0.20, 1.00, 'sine', 0.018);
          tone(659, 0.32, 1.05, 'sine', 0.016);
          tone(880, 0.46, 1.10, 'sine', 0.012);
          break;
        case 'splash':
          tone(880, 0, 0.16, 'sine', 0.030, 420);
          tone(1320, 0.05, 0.24, 'sine', 0.014);
          break;
        case 'ripple':
          tone(523, 0, 0.40, 'sine', 0.016, 392);
          tone(392, 0.18, 0.55, 'sine', 0.014);
          break;
        default:
          tone(660, 0, 0.2, 'sine', 0.02);
      }
    } catch (e) { /* 音效失败不影响页面 */ }
  }

  window.Garden = window.Garden || {};
  window.Garden.audio = {
    init: init,
    playSeason: playSeason,
    setSeason: setSeason,
    play: play,
    pause: pause,
    toggle: toggle,
    next: next,
    isPlaying: isPlaying,
    getState: getState,
    sfx: sfx
  };
})();
