/* 触感花园 · 初版配置
 * 所有可调参数集中在这里，改完刷新页面即可。
 */
(function () {
  'use strict';

  window.GardenConfig = {
    // 进入花园后，每过多少毫秒自动换到下一个季节（默认 2 分钟）
    autoSwitch: true,
    seasonDurationMs: 120000,
    // 背景音乐音量 0 ~ 1
    musicVolume: 0.32,
    // 两个元素在画面里的距离小于「底图短边 × connectionRange」时出现连线（与镜头缩放无关）
    connectionRange: 0.18,
    // 按这个顺序自动轮换
    seasonOrder: ['spring', 'summer', 'autumn', 'winter'],

    seasons: {
      spring: {
        id: 'spring',
        short: '春',
        chapter: '春之序章',
        subtitle: '风带来新芽，在这里慢慢舒展。',
        enterLabel: '进入花园',
        bg: 'spring.png',
        accent: '#ffb7d5',
        accentSoft: 'rgba(255,183,213,.24)',
        accentGlow: 'rgba(255,150,200,.55)',
        particleType: 'spring',
        burstColors: ['#ffd1e4', '#ff9fc8', '#fff0f7', '#f7c8ff']
      },
      summer: {
        id: 'summer',
        short: '夏',
        chapter: '星澜夏屿',
        subtitle: '晚风携萤火，把烦恼沉进星湖。',
        enterLabel: '进入夏夜',
        bg: 'summer.png',
        accent: '#9fe8ff',
        accentSoft: 'rgba(159,232,255,.22)',
        accentGlow: 'rgba(120,225,255,.5)',
        particleType: 'summer',
        burstColors: ['#c8ff9e', '#9fe8ff', '#fff3a8', '#a9d8ff']
      },
      autumn: {
        id: 'autumn',
        short: '秋',
        chapter: '星霜秋庭',
        subtitle: '落叶藏起心事，收获一段温柔记忆。',
        enterLabel: '进入秋庭',
        bg: 'autumn.png',
        accent: '#ffc28a',
        accentSoft: 'rgba(255,194,138,.24)',
        accentGlow: 'rgba(255,150,80,.52)',
        particleType: 'autumn',
        burstColors: ['#ffd58a', '#ff9f5a', '#ffd9b0', '#ffb347']
      },
      winter: {
        id: 'winter',
        short: '冬',
        chapter: '星霜静域',
        subtitle: '落雪封存喧嚣，与自己静静相伴。',
        enterLabel: '进入冬境',
        bg: 'winter.png',
        accent: '#b9dcff',
        accentSoft: 'rgba(185,220,255,.22)',
        accentGlow: 'rgba(150,200,255,.55)',
        particleType: 'winter',
        burstColors: ['#ffffff', '#cfe8ff', '#b8d8ff', '#eaf6ff']
      }
    },

    // 每季两首，按钮可切；第一首为默认
    music: {
      spring: [
        { title: '春 · 曲一', src: 'spring_1.mp3' },
        { title: '春 · 曲二', src: 'spring_2.mp3' }
      ],
      summer: [
        { title: '夏 · 曲一', src: 'summer_1.mp3' },
        { title: '夏 · 曲二', src: 'summer_2.mp3' }
      ],
      autumn: [
        { title: '秋 · 曲一', src: 'autumn_1.mp3' },
        { title: '秋 · 曲二', src: 'autumn_2.mp3' }
      ],
      winter: [
        { title: '冬 · 曲一', src: 'winter_1.mp3' },
        { title: '冬 · 曲二', src: 'winter_2.mp3' }
      ]
    },

    // 六种元素：u / v 是它们在 16:9 画面里的落点（0~1，随镜头一起移动），
    // size 是相对 96px 的缩放系数。四季共用同一构图，所以四季位置通用。
    elements: [
      { id: 'orb',       name: '光球',   icon: 'orb.png',       u: 0.260, v: 0.580, size: 0.68, burst: '#c79bff' },
      { id: 'seed',      name: '种子',   icon: 'seed.png',      u: 0.080, v: 0.810, size: 0.62, burst: '#ffe39a' },
      { id: 'flower',    name: '花朵',   icon: 'flower.png',    u: 0.165, v: 0.670, size: 0.64, burst: '#ff9fd0' },
      { id: 'drop',      name: '水滴',   icon: 'drop.png',      u: 0.420, v: 0.800, size: 0.62, burst: '#9fe3ff' },
      { id: 'butterfly', name: '蝴蝶',   icon: 'butterfly.png', u: 0.520, v: 0.300, size: 0.60, burst: '#b7a8ff' },
      { id: 'crystal',   name: '水晶',   icon: 'crystal.png',   u: 0.690, v: 0.700, size: 0.68, burst: '#d8f3ff' }
    ],

    // 靠近后的温柔回应（没有分数、没有任务）：15 组两两互动
    // key 按元素顺序「光球、种子、花朵、水滴、蝴蝶、水晶」排列
    combos: {
      'butterfly+crystal':   { whisper: '星粉',   burst: 'flutter', classes: { butterfly: 'is-fluttering', crystal: 'is-glowing' } },
      'butterfly+drop':      { whisper: '饮露',   burst: 'glow',    classes: { drop: 'is-glowing', butterfly: 'is-fluttering' } },
      'butterfly+flower':    { whisper: '翩飞',   burst: 'flutter', classes: { butterfly: 'is-fluttering' } },
      'butterfly+orb':       { whisper: '逐光',   burst: 'flutter', classes: { butterfly: 'is-fluttering', orb: 'is-glowing' } },
      'butterfly+seed':      { whisper: '栖种',   burst: 'glow',    classes: { seed: 'is-glowing', butterfly: 'is-fluttering' } },
      'crystal+drop':        { whisper: '冰晶',   burst: 'glow',    classes: { drop: 'is-glowing', crystal: 'is-glowing' } },
      'crystal+flower':      { whisper: '晶花',   burst: 'bloom',   classes: { flower: 'is-blooming', crystal: 'is-glowing' } },
      'crystal+orb':         { whisper: '星桥',   burst: 'glow',    classes: { crystal: 'is-glowing', orb: 'is-glowing' } },
      'crystal+seed':        { whisper: '凝晶',   burst: 'glow',    classes: { seed: 'is-sprouting', crystal: 'is-glowing' } },
      'drop+flower':         { whisper: '花露',   burst: 'bloom',   classes: { flower: 'is-blooming', drop: 'is-glowing' } },
      'drop+orb':            { whisper: '光珠',   burst: 'glow',    classes: { drop: 'is-glowing', orb: 'is-glowing' } },
      'drop+seed':           { whisper: '发芽',   burst: 'sprout',  classes: { seed: 'is-sprouting' } },
      'flower+orb':          { whisper: '绽放',   burst: 'bloom',   classes: { flower: 'is-blooming' } },
      'flower+seed':         { whisper: '共生',   burst: 'bloom',   classes: { flower: 'is-blooming', seed: 'is-glowing' } },
      'orb+seed':            { whisper: '微光入种', burst: 'glow',  classes: { seed: 'is-sprouting', orb: 'is-glowing' } }
    },

    // 三个及以上元素聚在一起时的共鸣；未列出的组合自动归为「共鸣」
    groups: {
      'orb+flower+butterfly':       { whisper: '镜花',     burst: 'combo',  sfx: 'harmony' },
      'seed+flower+drop':           { whisper: '新生',     burst: 'sprout', sfx: 'harmony' },
      'flower+drop+butterfly':      { whisper: '花露蝶影', burst: 'flutter', sfx: 'harmony' },
      'flower+drop+crystal':        { whisper: '冰花',     burst: 'bloom',  sfx: 'harmony' },
      'orb+drop+crystal':           { whisper: '星河',     burst: 'glow',   sfx: 'harmony' },
      'flower+butterfly+crystal':   { whisper: '晶蝶',     burst: 'flutter', sfx: 'harmony' },
      'orb+butterfly+crystal':      { whisper: '流光',     burst: 'glow',   sfx: 'harmony' },
      'orb+seed+drop':              { whisper: '苏醒',     burst: 'sprout', sfx: 'harmony' },
      'orb+seed+flower+drop+butterfly+crystal': { whisper: '满园', burst: 'combo', sfx: 'harmony' }
    },

    // 2.5D 镜头：在画里走一走、拉近看隐藏的光点
    view: {
      zoomStart: 1.12,
      zoomMin: 1.0,
      zoomMax: 3.0,
      zoomStep: 0.24,
      panSpeed: 0.42,
      smooth: 5.5
    },

    // 画面里的隐秘光点；x/y 是 16:9 底图上的比例位置
    hotspots: [
      { id: 'lantern-left', name: '左岸石灯',   kind: 'lantern', x: 0.090, y: 0.610, zoomMin: 1.02 },
      { id: 'lantern-mid',  name: '拱门前的灯', kind: 'lantern', x: 0.515, y: 0.612, zoomMin: 1.02 },
      { id: 'arch',         name: '水晶拱门',   kind: 'arch',    x: 0.618, y: 0.462, zoomMin: 1.02 },
      { id: 'roots',        name: '古树根',     kind: 'roots',   x: 0.790, y: 0.615, zoomMin: 1.20 },
      { id: 'hidden',       name: '树后的花丛', kind: 'hidden',  x: 0.890, y: 0.660, zoomMin: 1.45 }
    ],

    // 场景自己的小事件节奏（毫秒）
    life: { firstDelayMs: 5000, minIntervalMs: 5200, maxIntervalMs: 9500 },

    // 手势模型文件目录（相对于 index.html）
    handsBase: ''
  };
})();
