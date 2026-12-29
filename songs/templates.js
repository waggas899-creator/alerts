/* The 50 templates. Each has its own picture, colours, camera move, frame ornament, letter motion and effects.
   enter/exit pairs are all different, hues are all different. */
'use strict';
(function () {
const W = 'rgba(255,255,255,1)', GOLD = 'rgba(255,225,160,1)', WARM = 'rgba(255,190,120,1)';
const R = (n) => ['#ffd6dc', n, '#5a0814'];
// [hue, saturation, effects]
const D = [
  [20, 62, [['shimmer', { y0: 800, y1: 1350 }], ['glow', { x: 340, y: 640, r: 260, c: 'rgba(255,210,150,1)' }], ['sparkle'], ['mist', { y: 700 }]]],
  [220, 55, [['stars', { y1: 880 }], ['glow', { x: 536, y: 400, r: 300, c: W, a: .2 }], ['shooting', { x: 980, y: 140 }], ['shimmer', { y0: 960, y1: 1900, c: W }], ['mist', { y: 980, a: .06 }]]],
  [38, 70, [['shimmer', { y0: 990, y1: 1900, c: WARM, n: 80 }], ['birds', { y0: 220, y1: 600 }], ['rays', { x: 980, y: -60, ang: .55 }], ['dust']]],
  [350, 60, [['bokeh', { cs: ['rgba(255,120,110,1)', WARM] }], ['petals', { c: R('#c0182e') }], ['smoke', { x: 300, y: 1470 }], ['rain', { n: 40, c: 'rgba(255,230,220,.25)' }]]],
  [275, 55, [['stars', { y1: 900, n: 150 }], ['sparkle', { c: 'rgba(210,180,255,1)' }], ['mist', { y: 1250, a: .07 }]]],
  [255, 45, [['petals', { c: ['#f3e8ff', '#b89be6', '#6a4aa0'], s: 10, n: 26 }], ['mist', { y: 1100, a: .1 }], ['glow', { x: 540, y: 420, r: 300, c: 'rgba(255,240,220,1)', a: .18 }], ['dust', { c: 'rgba(230,220,255,1)' }]]],
  [15, 75, [['shimmer', { y0: 1100, y1: 1900, c: WARM }], ['birds', { y0: 200, y1: 500 }], ['dust', { c: GOLD }]]],
  [335, 50, [['petals', { c: ['#fff0f6', '#f7a8c8', '#c0507a'], s: 12, n: 30 }], ['sparkle', { c: W }], ['leak', { c: 'rgba(255,200,220,1)' }]]],
  [165, 65, [['aurora'], ['stars', { y1: 700 }], ['sparkle', { c: 'rgba(150,255,220,1)', n: 30 }]]],
  [2, 70, [['petals', { c: ['#ffd08a', '#d2691e', '#6a2a08'], leaf: 1, s: 16 }], ['rays', { x: 900, y: -80, ang: .6, c: 'rgba(255,200,120,.16)' }], ['dust', { c: WARM }]]],
  [185, 55, [['shimmer', { y0: 900, y1: 1900, c: W, n: 90 }], ['sparkle', { c: W, n: 25 }], ['birds', { y0: 150, y1: 500, c: 'rgba(255,255,255,.8)' }]]],
  [300, 70, [['bokeh', { cs: ['rgba(80,140,255,1)', 'rgba(255,80,200,1)', GOLD], a: .14 }], ['sparkle', { c: 'rgba(255,200,255,1)' }]]],
  [28, 60, [['flicker', { pts: [[160, 520], [920, 480], [200, 1500], [860, 1580], [540, 1760, 70], [80, 1100, 60], [1000, 1150, 60]] }], ['dust', { c: WARM }]]],
  [205, 50, [['rain', { n: 110 }], ['shimmer', { y0: 1300, y1: 1900, c: WARM }], ['flicker', { pts: [[180, 700, 70], [900, 640, 70]], c: 'rgba(255,200,130,1)' }]]],
  [172, 60, [['shimmer', { y0: 0, y1: 1900, c: W, n: 110, a: .4 }], ['caustics'], ['birds', { y0: 150, y1: 500, c: 'rgba(255,255,255,.8)', dir: 1 }]]],
  [195, 35, [['beam', { x: 386, y: 557 }], ['rain', { n: 50 }], ['mist', { y: 900, a: .1 }]]],
  [315, 60, [['shimmer', { y0: 1300, y1: 1900, c: 'rgba(255,190,220,1)' }], ['sparkle', { c: 'rgba(255,180,220,1)' }], ['birds', { y0: 250, y1: 600 }]]],
  [212, 85, [['bubbles'], ['caustics'], ['rays', { x: 540, y: -100, ang: 0, c: 'rgba(190,240,255,.14)' }]]],
  [48, 55, [['shimmer', { y0: 1000, y1: 1900 }], ['birds', { y0: 200, y1: 600 }], ['dust']]],
  [290, 45, [['hearts', { c: '#ffb0d0' }], ['sparkle', { c: 'rgba(255,230,255,1)' }], ['leak', { c: 'rgba(220,200,255,1)' }]]],
  [8, 60, [['mist', { y: 1000, a: .1 }], ['birds', { y0: 600, y1: 900, seed: 3 }], ['glow', { x: 857, y: 343, r: 240, c: 'rgba(255,220,170,1)' }]]],
  [55, 40, [['rays', { x: 540, y: -100, ang: 0, n: 6, c: 'rgba(255,245,220,.2)' }], ['dust', { c: W }], ['sparkle', { c: GOLD, n: 25 }]]],
  [245, 65, [['stars', { y1: 1000, n: 170 }], ['shooting', { x: 1000, y: 220, p: 6 }], ['shimmer', { y0: 1450, y1: 1900, c: W }]]],
  [30, 80, [['sand', { y0: 1300, y1: 1900 }], ['glow', { x: 480, y: 583, r: 300, c: 'rgba(255,170,80,1)', a: .22 }], ['dust', { c: WARM, n: 20 }]]],
  [44, 65, [['dust', { c: GOLD, n: 45 }], ['fireflies', { c: 'rgba(255,220,140,1)', n: 20, y0: 1100 }], ['leak', { c: 'rgba(255,200,120,1)' }]]],
  [342, 55, [['shimmer', { y0: 900, y1: 1900, c: 'rgba(255,200,210,1)' }], ['hearts', { c: '#ffc2d4', n: 8 }], ['petals', { c: ['#fff0f4', '#ffb7c9', '#c06080'], s: 10, n: 10 }]]],
  [12, 65, [['smoke', { x: 640, y: 1450, c: 'rgba(240,230,220,.22)' }], ['sparkle', { c: WARM, n: 25 }], ['dust', { c: WARM }]]],
  [35, 45, [['rain', { n: 50, c: 'rgba(230,230,220,.25)' }], ['smoke', { x: 280, y: 1230 }], ['petals', { c: ['#ffd9a0', '#c8862e', '#5a3a10'], leaf: 1, s: 12, n: 10 }]]],
  [190, 60, [['smoke', { x: 350, y: 1360 }], ['shimmer', { y0: 800, y1: 1300, c: W }], ['petals', { c: ['#ffe0f0', '#e0408a', '#7a0a40'], s: 12, n: 12 }]]],
  [26, 75, [['flicker', { pts: [[300, 520, 80], [780, 420, 80], [540, 900, 70], [250, 1100, 70], [860, 1050, 70]] }], ['fireflies', { c: 'rgba(255,200,120,1)', n: 25 }], ['mist', { y: 1500, a: .07 }]]],
  [150, 50, [['stars', { y1: 700 }], ['shimmer', { y0: 1100, y1: 1900, c: W }], ['fireflies', { c: 'rgba(170,255,170,1)', n: 25, y0: 800, y1: 1500 }]]],
  [228, 60, [['stars', { y1: 900 }], ['flicker', { pts: [[600, 1217, 110]] }], ['shimmer', { y0: 1200, y1: 1900, c: WARM }]]],
  [200, 40, [['glow', { x: 557, y: 386, r: 320, c: W, a: .2 }], ['snow', { n: 70 }], ['mist', { y: 1000, a: .09 }]]],
  [120, 55, [['fireflies', { n: 60 }], ['mist', { y: 1400, a: .08 }]]],
  [50, 30, [['sparkle', { c: W, n: 35 }], ['petals', { c: ['#ffffff', '#f2ece0', '#c8bca8'], s: 14, n: 10 }], ['leak', { c: 'rgba(255,240,220,1)' }]]],
  [358, 75, [['petals', { c: R('#e01a1a'), s: 14, n: 24 }], ['birds', { y0: 150, y1: 450 }], ['glow', { x: 643, y: 514, r: 260, c: 'rgba(255,250,220,1)' }]]],
  [95, 45, [['petals', { c: ['#ffffff', '#f4f4ea', '#c8d0b0'], s: 9, n: 26 }], ['bokeh', { cs: ['rgba(180,255,180,1)', 'rgba(255,255,220,1)'], a: .1 }], ['leak', { c: 'rgba(255,255,220,1)' }]]],
  [330, 50, [['petals', { c: ['#ffe8f0', '#f49ab8', '#a03a60'], s: 12, n: 18 }], ['dust', { c: 'rgba(255,230,230,1)' }], ['rays', { x: 1000, y: -50, ang: .5, c: 'rgba(255,240,230,.15)' }]]],
  [160, 60, [['mist', { y: 1100, a: .13, n: 4 }], ['rays', { x: 540, y: -50, ang: .1, c: 'rgba(230,255,230,.15)' }], ['birds', { y0: 200, y1: 500, dir: 1 }]]],
  [140, 25, [['mist', { y: 900, a: .14, n: 4, v: 8 }], ['birds', { y0: 300, y1: 700 }], ['shimmer', { y0: 1000, y1: 1900, c: W, a: .3 }]]],
  [325, 40, [['petals', { c: ['#ffffff', '#ffd6e6', '#d0809a'], s: 11, n: 30 }], ['rays', { x: 540, y: -100, ang: .05, c: 'rgba(255,245,235,.14)' }], ['dust', { c: W }]]],
  [215, 45, [['snow', { n: 110 }], ['flicker', { pts: [[686, 771, 90]], c: 'rgba(255,180,90,1)' }]]],
  [230, 80, [['shimmer', { y0: 1100, y1: 1900, c: W }], ['birds', { y0: 150, y1: 500 }], ['dust', { c: 'rgba(255,250,200,1)' }]]],
  [22, 50, [['sand', { y0: 1100, y1: 1900, n: 70 }], ['birds', { y0: 250, y1: 550, c: 'rgba(40,20,40,.6)' }], ['leak', { c: 'rgba(255,180,200,1)', y: .25 }]]],
  [265, 40, [['shimmer', { y0: 900, y1: 1900, c: 'rgba(255,220,240,1)' }], ['birds', { y0: 200, y1: 500 }], ['sparkle', { c: 'rgba(230,210,255,1)', n: 25 }]]],
  [0, 80, [['smoke', { x: 300, y: 860, c: 'rgba(255,230,210,.2)' }], ['sparkle', { c: GOLD }], ['bokeh', { cs: ['rgba(255,90,60,1)', GOLD], a: .1 }]]],
  [18, 40, [['smoke', { x: 260, y: 1750, h: 34, w: 12, c: 'rgba(255,235,225,.25)' }], ['dust', { c: GOLD }]]],
  [110, 40, [['shimmer', { y0: 1000, y1: 1900, c: W, a: .4 }], ['mist', { y: 900, a: .1 }], ['birds', { y0: 200, y1: 550 }]]],
  [40, 85, [['flicker', { pts: [[180, 920, 70], [400, 960, 70], [620, 930, 70], [900, 970, 70]], c: 'rgba(255,200,110,1)' }], ['shimmer', { y0: 1000, y1: 1900, c: WARM }], ['stars', { y1: 600, n: 80 }]]],
  [33, 60, [['dust', { c: WARM, n: 35 }], ['birds', { y0: 150, y1: 400 }], ['shimmer', { y0: 650, y1: 1000, c: WARM, n: 40 }]]],
];
// the 20 photos spread over the 50 templates; close-ups smaller, wide shots bigger; a repeat gets another size and height
const PH = [.48, .58, .58, .44, .44, .52, .56, .5, .4, .66, .42, .56, .42, .42, .48, .42, .42, .46, .5, .5];
const person = i => { const n = (i * 7) % 20, k = Math.floor(i / 20); return { src: 'person/p' + (n + 1) + '.webp', h: PH[n] * (k === 1 ? 1.08 : k === 2 ? .94 : 1), y: n === 9 ? .74 : (k === 1 ? .63 : .6) }; };
window.TEMPLATES = D.map(([hue, sat, fx], i) => ({
  person: person(i),
  id: 'q' + (i + 1), num: i + 1, img: 'bg/bg' + (i + 1) + '.jpg', thumb: 'thumb/t' + (i + 1) + '.jpg?v=27',
  hue, sat, fx,
  enter: i % 10, exit: (Math.floor(i / 10) + i) % 5,     // every template gets its own enter/exit pair
  cam: (i * 3 + Math.floor(i / 10)) % 10, frame: (i * 5 + Math.floor(i / 8)) % 8, idle: (i * 2 + Math.floor(i / 5)) % 5,
  order: i % 3 === 2 ? 1 : 0,
  plate: `hsla(${(hue + 200) % 360},30%,6%,.58)`,
}));
})();
