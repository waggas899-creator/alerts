/* Song-template renderer: draws one 1080×1920 frame of a template at time t.
   Everything a template shows is drawn here; templates.js only holds each template's settings. */
'use strict';
(function () {
const W = 1080, H = 1920, TAU = Math.PI * 2, ZWJ = '\u200d';
const LOCK_TOP = 'منصات وقاص هارون';   // locked text, never editable
const LOCK_NAME = 'المبدع وقاص هارون';  // locked text, never editable

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = p => 1 - Math.pow(1 - p, 3);
const easeIn = p => p * p * p;
const easeInOut = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
const backOut = p => { const c = 1.7; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
const elastic = p => p === 0 || p === 1 ? p : Math.pow(2, -10 * p) * Math.sin((p * 10 - .75) * TAU / 3) + 1;
const bounce = p => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + .75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + .9375; return n * (p -= 2.625 / d) * p + .984375; };
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- colours ---------- */
const hsl = (h, s, l) => `hsl(${((h % 360) + 360) % 360},${clamp(s, 0, 100)}%,${clamp(l, 0, 100)}%)`;
/* metallic 5-stop gradient from one hue: bright top, deep middle band, shine at the bottom */
const metal = (h, s) => [hsl(h, s * .55, 97), hsl(h, s, 82), hsl(h, s, 60), hsl(h, s * .95, 33), hsl(h, s * .7, 88)];
function palette(T) {
  const h = T.hue, s = T.sat;
  return {
    top: metal(h + 38, s * .9),
    name: metal(h - 14, s),
    song: metal(h + 78, Math.min(95, s + 10)),
    artist: [hsl(h + 190, 30, 99), hsl(h + 190, 35, 93), hsl(h + 190, 30, 82), hsl(h + 190, 25, 62), hsl(h + 190, 30, 95)],
    lyric: metal(h + 22, Math.min(98, s + 18)),
    frame: [hsl(h + 8, s * .8, 84), hsl(h + 8, s, 46), hsl(h + 8, s * .5, 96)],
    glow: hsl(h + 15, 90, 72),
  };
}

/* ---------- Arabic text split into letters that keep their joined shapes ---------- */
const NOJOIN_NEXT = 'اأإآٱدذرزوؤةىء';
const isAr = c => /[\u0620-\u064A\u0671-\u06D3]/.test(c);
const isMark = c => /[\u064B-\u065F\u0670]/.test(c);
const glyphCache = new Map();
function splitGlyphs(ctx, text, font) {
  const key = font + '|' + text;
  if (glyphCache.has(key)) return glyphCache.get(key);
  ctx.font = font; ctx.direction = 'rtl';
  const cl = [];
  for (const ch of text) { if (isMark(ch) && cl.length) cl[cl.length - 1] += ch; else cl.push(ch); }
  const base = cl.map(c => c[0]);
  const jn = c => isAr(c) && !NOJOIN_NEXT.includes(c), jp = c => isAr(c) && c !== 'ء';
  const total = ctx.measureText(text).width, out = [];
  let prefix = '', idx = 0;
  cl.forEach((c, i) => {
    const before = i > 0 && jn(base[i - 1]) && jp(base[i]);
    const after = i < cl.length - 1 && jn(base[i]) && jp(base[i + 1]);
    const str = (before ? ZWJ : '') + c + (after ? ZWJ : '');
    const off = i ? ctx.measureText(prefix + (before ? ZWJ : '')).width : 0;
    const gw = ctx.measureText(str).width;
    const space = /\s/.test(c);
    out.push({ str, off, gw, space, k: space ? -1 : idx++ });
    prefix += c;
  });
  const res = { glyphs: out, total, n: idx };
  if (fontReady(font)) { if (glyphCache.size > 400) glyphCache.clear(); glyphCache.set(key, res); }
  return res;
}

/* ---------- soft sprites, drawn once ---------- */
function sprite(color, r) {
  const c = document.createElement('canvas'); c.width = c.height = r * 2;
  const g = c.getContext('2d'), rg = g.createRadialGradient(r, r, 0, r, r, r);
  rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, r * 2, r * 2); return c;
}
const SPR = {};
function spr(color) { return SPR[color] || (SPR[color] = sprite(color, 48)); }
const HAZE = sprite('rgba(255,255,255,.5)', 128);

/* ---------- background effects (each template picks its own set) ---------- */
function each(n, seed, fn) { for (let i = 0; i < n; i++) fn(hash(seed + i), hash(seed + i + 50.3), hash(seed + i + 91.7), i); }
function add(ctx, fn) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; fn(); ctx.restore(); }
const FX = {
  // light glints moving on water between y0 and y1
  shimmer(ctx, t, o) {
    add(ctx, () => each(o.n || 70, 7 + (o.seed || 0), (a, b, c) => {
      const y = o.y0 + (o.y1 - o.y0) * b, life = (t * (.25 + c * .3) + a) % 1;
      const x = ((a * W + t * 30 * (c - .5)) % W + W) % W, w = 30 + 100 * c * (y - o.y0) / (o.y1 - o.y0 + 1);
      ctx.globalAlpha = Math.sin(life * Math.PI) * (o.a || .55);
      ctx.drawImage(spr(o.c || 'rgba(255,230,170,1)'), x - w / 2, y - 3, w, 6);
    }));
  },
  // a soft light that breathes at a point (sun, moon, lamp)
  glow(ctx, t, o) {
    add(ctx, () => { ctx.globalAlpha = (o.a || .25) + .1 * Math.sin(t * TAU / (o.p || 6)); const r = o.r || 280; ctx.drawImage(spr(o.c || 'rgba(255,230,190,1)'), o.x - r, o.y - r, r * 2, r * 2); });
  },
  // twinkling stars above y1
  stars(ctx, t, o) {
    add(ctx, () => each(o.n || 120, 11 + (o.seed || 0), (a, b, c) => {
      ctx.globalAlpha = (.5 + .5 * Math.sin(t * (1.5 + c * 3) + a * 50)) * (.35 + .65 * c);
      const s = 4 + c * 9; ctx.drawImage(spr('rgba(255,255,255,1)'), a * W - s / 2, b * o.y1 - s / 2, s, s);
    }));
  },
  shooting(ctx, t, o) {
    const sp = ((t + (o.off || 0)) % (o.p || 7)) / 1.1;
    if (sp >= 1) return;
    const x = o.x - sp * 620, y = o.y + sp * 300;
    add(ctx, () => { const g = ctx.createLinearGradient(x, y, x + 180, y - 87); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.globalAlpha = Math.sin(sp * Math.PI); ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 180, y - 87); ctx.stroke(); });
  },
  // slow fog bands drifting sideways
  mist(ctx, t, o) {
    add(ctx, () => { for (let i = 0; i < (o.n || 3); i++) { ctx.globalAlpha = o.a || .08; const x = ((t * (o.v || 12) * (i % 2 ? -1 : 1) + i * 430) % (W + 1000) + W + 1000) % (W + 1000) - 500; ctx.drawImage(HAZE, x, o.y + i * (o.gap || 140), 1000, 240); } });
  },
  // birds crossing, wings flapping
  birds(ctx, t, o) {
    ctx.save(); ctx.strokeStyle = o.c || 'rgba(30,20,12,.75)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    each(o.n || 6, 21 + (o.seed || 0), (a, b, c, i) => {
      const life = (t / (16 + c * 8) + a) % 1, dir = o.dir || -1, x = dir < 0 ? W + 80 - life * (W + 160) : -80 + life * (W + 160);
      const y = o.y0 + b * (o.y1 - o.y0) + Math.sin(t * .8 + i) * 20, f = Math.sin(t * (7 + c * 3) + i) * 12, s = .7 + c * .6;
      ctx.beginPath(); ctx.moveTo(x - 22 * s, y + f * s * .6); ctx.quadraticCurveTo(x - 10 * s, y - 6 * s, x, y); ctx.quadraticCurveTo(x + 10 * s, y - 6 * s, x + 22 * s, y + f * s * .6); ctx.stroke();
    });
    ctx.restore();
  },
  // light rays fanning from a point
  rays(ctx, t, o) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(o.x, o.y); ctx.rotate(o.ang + .04 * Math.sin(t * .4));
    for (let i = 0; i < (o.n || 5); i++) { const g = ctx.createLinearGradient(0, 0, 0, 1600); g.addColorStop(0, o.c || 'rgba(255,214,140,.16)'); g.addColorStop(1, 'rgba(255,214,140,0)'); ctx.fillStyle = g; ctx.globalAlpha = .5 + .5 * Math.sin(t * .7 + i * 1.7); ctx.fillRect(-320 + i * 150, 0, 46 + i * 14, 1600); }
    ctx.restore();
  },
  // floating specks of dust or pollen
  dust(ctx, t, o) {
    add(ctx, () => each(o.n || 30, 5 + (o.seed || 0), (a, b, c) => {
      const x = (a * W + t * (10 + c * 14)) % W, y = (o.y0 || 0) + b * ((o.y1 || H) - (o.y0 || 0)) + Math.sin(t * .9 + a * 10) * 30;
      ctx.globalAlpha = .25 + .25 * Math.sin(t * 2 + a * 9); const s = 6 + c * 8; ctx.drawImage(spr(o.c || 'rgba(255,230,170,1)'), x, y, s, s);
    }));
  },
  // sparkles rising
  sparkle(ctx, t, o) {
    add(ctx, () => each(o.n || 40, 3 + (o.seed || 0), (a, b, c) => {
      const life = (t * (.05 + c * .06) + a) % 1, y = H - life * H * 1.1, x = b * W + Math.sin(t + a * 9) * 30;
      ctx.globalAlpha = Math.sin(life * Math.PI) * (.5 + .5 * Math.sin(t * 4 + a * 20)); const s = 10 + c * 18;
      ctx.drawImage(spr(o.c || 'rgba(255,230,170,1)'), x - s / 2, y - s / 2, s, s);
    }));
  },
  // big soft out-of-focus circles drifting
  bokeh(ctx, t, o) {
    add(ctx, () => each(o.n || 18, 31 + (o.seed || 0), (a, b, c, i) => {
      const x = a * W + Math.sin(t * .2 + a * 6) * 80, y = ((b * H - t * (8 + c * 10)) % H + H) % H;
      ctx.globalAlpha = (o.a || .12) + .1 * Math.sin(t + a * 9); const s = 80 + c * 160;
      ctx.drawImage(spr(o.cs[i % o.cs.length]), x - s / 2, y - s / 2, s, s);
    }));
  },
  // falling petals (or leaves with o.leaf)
  petals(ctx, t, o) {
    each(o.n || 22, 41 + (o.seed || 0), (a, b, c, i) => {
      const life = (t / (9 + c * 6) + a) % 1, y = -80 + life * (H + 160), x = b * W + Math.sin(t * (.8 + c) + i) * 70;
      const s = (o.s || 18) + c * (o.s || 18);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1 + c) + i); ctx.scale(1, .55 + .45 * Math.sin(t * 2 + i));
      const g = ctx.createRadialGradient(-s * .3, -s * .2, 1, 0, 0, s); g.addColorStop(0, o.c[0]); g.addColorStop(.6, o.c[1]); g.addColorStop(1, o.c[2]);
      ctx.fillStyle = g; ctx.globalAlpha = o.a || .9; ctx.beginPath();
      if (o.leaf) { ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * .9, 0, 0, s); ctx.quadraticCurveTo(-s * .9, 0, 0, -s); }
      else { ctx.moveTo(0, -s); ctx.bezierCurveTo(s, -s * .6, s * .8, s * .7, 0, s); ctx.bezierCurveTo(-s * .8, s * .7, -s, -s * .6, 0, -s); }
      ctx.fill(); ctx.restore();
    });
  },
  // steam or incense smoke curling up from a point
  smoke(ctx, t, o) {
    ctx.save(); ctx.strokeStyle = o.c || 'rgba(255,240,225,.22)'; ctx.lineCap = 'round';
    for (let k = 0; k < (o.n || 3); k++) {
      ctx.lineWidth = (o.w || 10) - k * 2; ctx.beginPath();
      for (let j = 0; j <= 22; j++) { const y = o.y - j * (o.h || 20), x = o.x + (k - 1) * 30 + Math.sin(t * 1.3 + j * .35 + k * 2) * (8 + j * 1.6); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.globalAlpha = .5; ctx.stroke();
    }
    ctx.restore();
  },
  // rain streaks
  rain(ctx, t, o) {
    ctx.save(); ctx.strokeStyle = o.c || 'rgba(220,235,255,.35)'; ctx.lineWidth = 2;
    each(o.n || 90, 61, (a, b, c) => { const y = ((b * H + t * (900 + c * 500)) % (H + 100)) - 50, x = a * W - (y * .12); ctx.globalAlpha = .3 + c * .5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6, y - 40 - c * 30); ctx.stroke(); });
    ctx.restore();
  },
  // snowflakes
  snow(ctx, t, o) {
    add(ctx, () => each(o.n || 90, 71, (a, b, c, i) => {
      const y = ((b * H + t * (40 + c * 60)) % (H + 40)) - 20, x = a * W + Math.sin(t * (.5 + c) + i) * 30;
      ctx.globalAlpha = .4 + c * .5; const s = 6 + c * 12; ctx.drawImage(spr('rgba(255,255,255,1)'), x - s / 2, y - s / 2, s, s);
    }));
  },
  // fireflies wandering and blinking
  fireflies(ctx, t, o) {
    add(ctx, () => each(o.n || 40, 81, (a, b, c, i) => {
      const x = a * W + Math.sin(t * (.3 + c * .4) + i) * 90, y = (o.y0 || 0) + b * ((o.y1 || H) - (o.y0 || 0)) + Math.cos(t * (.25 + c * .3) + i * 2) * 70;
      ctx.globalAlpha = Math.max(0, Math.sin(t * (1 + c * 2) + a * 30)) * .9; const s = 14 + c * 16;
      ctx.drawImage(spr(o.c || 'rgba(220,255,120,1)'), x - s / 2, y - s / 2, s, s);
    }));
  },
  // bubbles rising with a wobble
  bubbles(ctx, t, o) {
    ctx.save(); ctx.strokeStyle = 'rgba(220,245,255,.55)'; ctx.lineWidth = 2;
    each(o.n || 40, 91, (a, b, c, i) => {
      const life = (t / (6 + c * 6) + a) % 1, y = H + 30 - life * (H + 60), x = b * W + Math.sin(t * 2 + i) * 14, r = 4 + c * 12;
      ctx.globalAlpha = .7 * Math.sin(life * Math.PI); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    });
    ctx.restore();
  },
  // ribbons of aurora light
  aurora(ctx, t) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 3; r++) {
      const g = ctx.createLinearGradient(0, 150, 0, 900); g.addColorStop(0, 'rgba(80,255,190,0)'); g.addColorStop(.5, r % 2 ? 'rgba(60,220,200,.14)' : 'rgba(120,255,150,.14)'); g.addColorStop(1, 'rgba(80,255,190,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 900);
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 380 + r * 90 + Math.sin(x * .006 + t * .5 + r) * 90 + Math.sin(x * .013 - t * .3) * 40);
      ctx.lineTo(W, 900); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  },
  // turning lighthouse beam
  beam(ctx, t, o) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(o.x, o.y);
    const a = Math.sin(t * TAU / 8) * 1.2; ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 1100, 0); g.addColorStop(0, 'rgba(255,240,200,.45)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1100, -110); ctx.lineTo(1100, 110); ctx.closePath(); ctx.fill();
    ctx.restore();
  },
  // flickering points of warm light (candles, lanterns, windows)
  flicker(ctx, t, o) {
    add(ctx, () => o.pts.forEach(([x, y, r], i) => { ctx.globalAlpha = .35 + .2 * Math.sin(t * 9 + i * 3) + .1 * Math.sin(t * 23 + i); const s = r || 90; ctx.drawImage(spr(o.c || 'rgba(255,190,110,1)'), x - s, y - s, s * 2, s * 2); }));
  },
  // hearts drifting up
  hearts(ctx, t, o) {
    each(o.n || 12, 101, (a, b, c, i) => {
      const life = (t / (10 + c * 6) + a) % 1, y = H + 40 - life * (H + 80), x = b * W + Math.sin(t + i) * 40, s = 14 + c * 16;
      ctx.save(); ctx.translate(x, y); ctx.globalAlpha = .55 * Math.sin(life * Math.PI); ctx.fillStyle = o.c || '#ff8fae';
      ctx.beginPath(); ctx.moveTo(0, s * .35); ctx.bezierCurveTo(-s, -s * .4, -s * .4, -s, 0, -s * .45); ctx.bezierCurveTo(s * .4, -s, s, -s * .4, 0, s * .35); ctx.fill(); ctx.restore();
    });
  },
  // blowing sand across the lower part
  sand(ctx, t, o) {
    add(ctx, () => each(o.n || 60, 111, (a, b, c) => {
      const x = ((a * W + t * (120 + c * 160)) % (W + 200)) - 100, y = o.y0 + b * (o.y1 - o.y0) + Math.sin(t * 2 + a * 20) * 8;
      ctx.globalAlpha = .18 + c * .2; ctx.drawImage(spr('rgba(255,210,150,1)'), x, y, 18 + c * 30, 3 + c * 3);
    }));
  },
  // light caustic bands (water light)
  caustics(ctx, t, o) {
    add(ctx, () => { for (let i = 0; i < 7; i++) { const x = ((i * 170 + t * (20 + i * 4)) % (W + 300)) - 150; ctx.globalAlpha = .07 + .05 * Math.sin(t * 1.3 + i); const g = ctx.createLinearGradient(x, 0, x + 120, 0); g.addColorStop(0, 'rgba(200,250,255,0)'); g.addColorStop(.5, 'rgba(200,250,255,1)'); g.addColorStop(1, 'rgba(200,250,255,0)'); ctx.fillStyle = g; ctx.save(); ctx.translate(x, 0); ctx.rotate(.15 * Math.sin(t * .3 + i)); ctx.fillRect(-60, o.y0 || 0, 120, (o.y1 || H) - (o.y0 || 0)); ctx.restore(); } });
  },
  // a slow sweep of light across the whole picture
  leak(ctx, t, o) {
    add(ctx, () => { const p = ((t / (o.p || 9)) % 1) * 1.6 - .3; ctx.globalAlpha = (o.a || .16) * Math.sin(clamp(p, 0, 1) * Math.PI); ctx.drawImage(spr(o.c || 'rgba(255,200,140,1)'), p * W - 600, H * (o.y || .3) - 600, 1200, 1200); });
  },
};

/* ---------- camera moves (each template has its own) ---------- */
const CAMS = [
  (t) => ({ s: 1.04 + .05 * (.5 + .5 * Math.sin(t * TAU / 24)), x: 18 * Math.sin(t * TAU / 30), y: 10 * Math.cos(t * TAU / 26), r: 0 }),      // breathe + drift
  (t) => ({ s: 1.12 - .06 * ((t / 40) % 1), x: 0, y: -14 + 28 * ((t / 40) % 1), r: 0 }),                                                          // slow pull back
  (t) => ({ s: 1.06 + .06 * ((t / 36) % 1), x: 26 * Math.sin(t * TAU / 36), y: 0, r: 0 }),                                                       // slow push in
  (t) => ({ s: 1.08, x: 32 * Math.sin(t * TAU / 28), y: 0, r: 0 }),                                                                             // side pan
  (t) => ({ s: 1.08, x: 0, y: 40 * Math.sin(t * TAU / 32), r: 0 }),                                                                             // crane up and down
  (t) => ({ s: 1.07 + .03 * Math.sin(t * TAU / 20), x: 20 * Math.cos(t * TAU / 22), y: 20 * Math.sin(t * TAU / 22), r: 0 }),                       // orbit
  (t) => ({ s: 1.09, x: 10 * Math.sin(t * TAU / 18), y: 8 * Math.sin(t * TAU / 14), r: .012 * Math.sin(t * TAU / 26) }),                        // gentle sway
  (t) => ({ s: 1.05 + .07 * (.5 + .5 * Math.sin(t * TAU / 30)), x: -24 * Math.sin(t * TAU / 30), y: 16 * Math.sin(t * TAU / 30), r: 0 }),          // diagonal glide
  (t) => ({ s: 1.1 + .02 * Math.sin(t * TAU / 9), x: 0, y: 0, r: .008 * Math.sin(t * TAU / 18) }),                                              // heartbeat
  (t) => ({ s: 1.06, x: 28 * Math.sin(t * TAU / 40), y: -22 * Math.cos(t * TAU / 40), r: .006 * Math.sin(t * TAU / 40) }),                       // wide float
];

/* ---------- golden lyric frames (each template has its own ornament) ---------- */
const FR = { x: 70, y: 1420, w: 940, h: 250, r: 34 };
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
const CORNERS = [
  (ctx) => { ctx.beginPath(); ctx.moveTo(26, 60); ctx.bezierCurveTo(26, 30, 40, 26, 60, 26); ctx.stroke(); ctx.beginPath(); ctx.arc(44, 44, 9, 0, TAU); ctx.stroke(); },
  (ctx) => { ctx.beginPath(); ctx.moveTo(18, 70); ctx.lineTo(18, 18); ctx.lineTo(70, 18); ctx.stroke(); ctx.save(); ctx.translate(34, 34); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore(); },
  (ctx) => { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(18 + i * 22, 18, 10, 0, Math.PI); ctx.stroke(); ctx.beginPath(); ctx.arc(18, 18 + i * 22, 10, -Math.PI / 2, Math.PI / 2); ctx.stroke(); } },
  (ctx) => { ctx.save(); ctx.translate(42, 42); for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 20); ctx.stroke(); } ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill(); ctx.restore(); },
  (ctx) => { for (const [x, y, a] of [[50, 22, 0], [22, 50, Math.PI / 2]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, 22, 8, 0, 0, TAU); ctx.stroke(); ctx.restore(); } ctx.beginPath(); ctx.arc(24, 24, 6, 0, TAU); ctx.fill(); },
  (ctx) => { ctx.beginPath(); ctx.moveTo(14, 14); ctx.lineTo(84, 14); ctx.moveTo(14, 14); ctx.lineTo(14, 84); ctx.stroke(); for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.arc(14 + i * 18, 26, 3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(26, 14 + i * 18, 3, 0, TAU); ctx.fill(); } },
  (ctx) => { ctx.beginPath(); ctx.moveTo(14, 60); ctx.lineTo(14, 36); ctx.lineTo(24, 36); ctx.lineTo(24, 24); ctx.lineTo(36, 24); ctx.lineTo(36, 14); ctx.lineTo(60, 14); ctx.stroke(); ctx.fillRect(30, 30, 10, 10); },
  (ctx) => { ctx.beginPath(); ctx.arc(40, 40, 22, Math.PI * .75, Math.PI * 1.75); ctx.stroke(); ctx.beginPath(); ctx.arc(46, 34, 18, Math.PI * .75, Math.PI * 1.75); ctx.stroke(); ctx.beginPath(); ctx.arc(30, 30, 4, 0, TAU); ctx.fill(); },
];
function drawFrame(ctx, T, P, t) {
  const { x, y, w, h, r } = FR;
  ctx.save();
  rr(ctx, x, y, w, h, r); ctx.fillStyle = T.plate || 'rgba(10,6,4,.55)'; ctx.fill();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, P.frame[0]); g.addColorStop(.25, P.frame[1]); g.addColorStop(.5, P.frame[2]); g.addColorStop(.75, P.frame[1]); g.addColorStop(1, P.frame[0]);
  ctx.strokeStyle = g; ctx.fillStyle = g; ctx.lineWidth = 5; ctx.shadowColor = P.glow; ctx.shadowBlur = 14 + 8 * Math.sin(t * 2);
  rr(ctx, x, y, w, h, r); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.lineWidth = 1.8; rr(ctx, x + 14, y + 14, w - 28, h - 28, r - 12); ctx.stroke();
  ctx.lineWidth = 3;
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { ctx.save(); ctx.translate(cx, cy); ctx.scale(sx, sy); CORNERS[T.frame](ctx); ctx.restore(); }
  for (const yy of [y, y + h]) { ctx.save(); ctx.translate(x + w / 2, yy); ctx.rotate(Math.PI / 4); ctx.fillRect(-11, -11, 22, 22); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2; ctx.strokeRect(-6, -6, 12, 12); ctx.restore(); }
  ctx.restore();
}

/* ---------- letter motions: each template = one way in + one way out ---------- */
// p: 0..1 arrival progress of this letter. k: its index. n: letter count. Returns a pose.
const ENTER = [
  (p, k) => ({ dy: (1 - easeOut(p)) * 70, alpha: p }),                                                                       // wave up (keeps waving, see IDLE)
  (p, k) => { const e = easeOut(p), a = hash(k + 3) * TAU, d = 110 + hash(k + 7) * 150; return { dx: Math.cos(a) * d * (1 - e), dy: Math.sin(a) * d * .45 * (1 - e), rot: (1 - e) * (hash(k) - .5) * 3, sc: 1 + (1 - e) * .8, alpha: e, trail: 1 - e }; }, // spray then gather
  (p, k) => ({ dy: -(1 - bounce(p)) * 130, rot: (1 - easeOut(p)) * (k % 2 ? .5 : -.5), alpha: Math.min(1, p * 3) }),              // fall with a bounce
  (p) => { const e = easeOut(p); return { sc: 1.35 - .35 * e, alpha: e, glow: 1 - e + .25 }; },                                   // golden bloom
  (p, k) => { const e = easeOut(p), a = (1 - e) * TAU * (k % 2 ? 1 : -1); return { dx: Math.cos(a + k) * 120 * (1 - e), dy: Math.sin(a + k) * 50 * (1 - e), rot: (1 - e) * 4 * (k % 2 ? 1 : -1), sc: .3 + .7 * e, alpha: e }; }, // spin and gather
  (p) => { const e = backOut(clamp(p)); return { sy: Math.max(.01, e), alpha: Math.min(1, p * 2) }; },                            // unfold (open from flat)
  (p) => { const e = easeOut(p); return { dy: (1 - e) * 60, alpha: e, mist: 1 - e }; },                                         // misty rise
  (p) => { const e = easeOut(p); return { dx: -(1 - e) * 240, alpha: e, sx: 1 + (1 - e) * .6 }; },                               // slide in from the right edge, stretched
  (p) => { const e = easeOut(p); return { sc: 2.6 - 1.6 * e, alpha: e, mist: (1 - e) * .6 }; },                                   // from the depth (zoom down)
  (p, k) => { const e = elastic(clamp(p)); return { rot: (1 - e) * (k % 2 ? .9 : -.9), dy: -(1 - e) * 40, alpha: Math.min(1, p * 2.5) }; }, // swing like a pendant
];
const EXIT = [
  (q, k) => ({ dy: easeIn(q) * 60, alpha: 1 - q }),                                                                          // sink
  (q, k) => ({ dx: (hash(k + 9) - .5) * 260 * q, dy: -q * (60 + hash(k + 4) * 90), alpha: 1 - q, trail: q }),                  // blown away
  (q, k) => ({ dy: q * q * 130, rot: q * (k % 2 ? .6 : -.6), alpha: 1 - q }),                                                 // drop out
  (q) => ({ sc: 1 + q * .35, alpha: 1 - q, glow: q }),                                                                     // fade into light
  (q, k) => ({ sy: Math.max(.01, 1 - easeIn(q)), alpha: 1 - q * .6 }),                                                      // fold flat
];
/* idle motion moves the whole line together, so joined Arabic letters never come apart */
const IDLE = [
  t => ({ dy: Math.sin(t * 2.2) * 5 }),
  t => ({ sc: 1 + .02 * Math.sin(t * 2.0) }),
  t => ({ rot: .012 * Math.sin(t * 1.6) }),
  () => ({}),
  t => ({ dx: Math.sin(t * 1.1) * 6, dy: Math.cos(t * 1.4) * 3 }),
];
const LYR = { get family() { return FONTS.lyric; }, size: 92 };

/* the whole line is shaped once by the browser into a bitmap; letters are slices of it,
   so the joins are always correct and the slices fit back together exactly */
const lineCache = new Map();
function fontReady(font) { try { return !document.fonts || document.fonts.check(font); } catch (e) { return true; } }
/* a long line (a whole verse) is split into two balanced rows instead of shrinking to a tiny size */
function layoutLyric(ctx, text, fam, maxW) {
  const words = text.split(/\s+/).filter(Boolean);
  ctx.font = `700 ${LYR.size}px ${fam}`;
  const w1 = ctx.measureText(text).width;
  if (w1 <= maxW || words.length < 2) return { rows: [text], size: w1 > maxW ? Math.floor(LYR.size * maxW / w1) : LYR.size };
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const r1 = words.slice(0, i).join(' '), r2 = words.slice(i).join(' ');
    const m = Math.max(ctx.measureText(r1).width, ctx.measureText(r2).width);
    if (!best || m < best.m) best = { rows: [r1, r2], m };
  }
  const size = Math.min(78, Math.floor(LYR.size * maxW / best.m));
  return { rows: best.rows, size };
}
function lineBitmap(ctx, rows, font, size, fillStops, key) {
  const ck = key + '|' + font + '|' + rows.join('\n');
  if (lineCache.has(ck)) return lineCache.get(ck);
  const lh = Math.round(size * 1.25), pad = Math.ceil(size * .6);
  const parts = rows.map(r => ({ r, ...splitGlyphs(ctx, r, font) }));
  const maxT = Math.max(...parts.map(p => p.total));
  const w = Math.ceil(maxT) + pad * 2, h = Math.ceil(lh * (rows.length - 1) + size * 2.2);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.font = font; g.textAlign = 'right'; g.textBaseline = 'middle'; g.direction = 'rtl';
  g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 12; g.shadowOffsetY = 3;
  const slices = []; let kBase = 0;
  parts.forEach((pt, ri) => {
    const cy = Math.round(size * 1.1 + ri * lh), right = Math.round(w / 2 + pt.total / 2);
    const top = ri === 0 ? 0 : Math.round(cy - lh / 2), bot = ri === parts.length - 1 ? h : Math.round(cy + lh / 2);
    g.fillStyle = grad(g, fillStops, cy - size * .6, cy + size * .6);
    g.fillText(pt.r, right, cy);
    // slice edges from the measured letter positions, kept in order and on whole pixels
    const edges = pt.glyphs.map(gl => right - gl.off); edges.push(right - pt.total);
    for (let i = 1; i < edges.length; i++) edges[i] = Math.min(edges[i], edges[i - 1]);
    const ints = edges.map(Math.round); ints[0] = w; ints[ints.length - 1] = 0;
    pt.glyphs.forEach((gl, i) => { const x0 = ints[i + 1], x1 = ints[i]; if (!gl.space && x1 > x0) slices.push({ k: kBase + gl.k, x0, w: x1 - x0, y0: top, h: bot - top }); });
    kBase += pt.n;
  });
  const res = { c, w, h, n: kBase, slices };
  if (fontReady(font)) { if (lineCache.size > 60) lineCache.clear(); lineCache.set(ck, res); }
  return res;
}

function drawLyric(ctx, T, P, text, a, b, t) {
  const fam = LYR.family, lay = layoutLyric(ctx, text, fam, FR.w - 130), size = lay.size;
  const font = `700 ${size}px ${fam}`, y = FR.y + FR.h / 2 + 6;
  const L = lineBitmap(ctx, lay.rows, font, size, P.lyric, T.id);
  const n = Math.max(1, L.n), left = Math.round(W / 2 - L.w / 2), top = Math.round(y - L.h / 2);
  const enter = ENTER[T.enter], exit = EXIT[T.exit], idle = IDLE[T.idle](t);
  const stag = Math.min(.05, .9 / n), inDur = .7, outDur = .45, outStag = .25;
  const inDone = a >= (n - 1) * stag + inDur, outStart = b <= outDur + (n - 1) * stag * outStag;
  ctx.save(); rr(ctx, FR.x + 18, FR.y + 18, FR.w - 36, FR.h - 36, FR.r - 14); ctx.clip(); // letters never leave the frame
  // whole-line idle motion
  ctx.translate(W / 2 + (idle.dx || 0), y + (idle.dy || 0)); ctx.rotate(idle.rot || 0); const isc = idle.sc ?? 1; ctx.scale(isc, isc); ctx.translate(-W / 2, -y);
  if (inDone && !outStart) { ctx.drawImage(L.c, left, top); ctx.restore(); return; }
  for (const sl of L.slices) {
    const k = sl.k, order = T.order ? n - 1 - k : k;
    const p = clamp((a - order * stag) / inDur), q = clamp((outDur - b + (n - 1 - order) * stag * outStag) / outDur);
    if (p <= 0) continue;
    const s1 = enter(p, k, n), s2 = q > 0 ? exit(q, k, n) : {};
    const alpha = clamp((s1.alpha ?? 1) * (s2.alpha ?? 1));
    if (alpha <= .01) continue;
    const dx = (s1.dx || 0) + (s2.dx || 0), dy = (s1.dy || 0) + (s2.dy || 0);
    const rot = (s1.rot || 0) + (s2.rot || 0), sc = (s1.sc ?? 1) * (s2.sc ?? 1);
    const sx = sc * (s1.sx ?? 1), sy = sc * (s1.sy ?? 1) * (s2.sy ?? 1), glow = Math.max(s1.glow || 0, s2.glow || 0), mist = s1.mist || 0, trail = Math.max(s1.trail || 0, s2.trail || 0);
    const cx = left + sl.x0 + sl.w / 2, cy = top + sl.y0 + sl.h / 2;
    ctx.save(); ctx.translate(cx + dx, cy + dy); ctx.rotate(rot); ctx.scale(sx, sy);
    if (trail > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let j = 0; j < 4; j++) { ctx.globalAlpha = alpha * .3 * trail; ctx.drawImage(spr('rgba(255,255,255,1)'), -6 + (hash(k * 9 + j) - .5) * 60, -6 + (hash(k * 5 + j) - .5) * 60, 12, 12); } ctx.restore(); }
    if (mist > 0) { for (let j = 0; j < 3; j++) { ctx.globalAlpha = alpha * .25; ctx.drawImage(L.c, sl.x0, sl.y0, sl.w, sl.h, -sl.w / 2 + (j - 1) * 10 * mist, -sl.h / 2 - j * 8 * mist, sl.w, sl.h); } }
    ctx.globalAlpha = alpha;
    if (glow) { ctx.shadowColor = P.glow; ctx.shadowBlur = 10 + 40 * glow; }
    ctx.drawImage(L.c, sl.x0, sl.y0, sl.w, sl.h, -sl.w / 2, -sl.h / 2, sl.w, sl.h);
    ctx.restore();
  }
  ctx.restore();
}

/* ---------- static texts ---------- */
function grad(ctx, stops, y0, y1) { const g = ctx.createLinearGradient(0, y0, 0, y1); [0, .3, .55, .75, 1].forEach((s, i) => g.addColorStop(s, stops[i])); return g; }
function fitFont(ctx, text, family, size, maxW) { ctx.font = `700 ${size}px ${family}`; const w = ctx.measureText(text).width; return w > maxW ? Math.floor(size * maxW / w) : size; }
function line(ctx, text, family, size, y, maxW, stops) {
  if (!text) return size;
  size = fitFont(ctx, text, family, size, maxW);
  ctx.font = `700 ${size}px ${family}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillStyle = grad(ctx, stops, y - size * .6, y + size * .6); ctx.fillText(text, W / 2, y); ctx.restore();
  return size;
}
function sheen(ctx, text, family, size, y, t, period, phase) {
  const p = ((t / period + phase) % 1) * 1.8 - .4;
  ctx.font = `700 ${size}px ${family}`;
  const w = ctx.measureText(text).width, x0 = W / 2 + w / 2 - p * (w + 200);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(x0 - 120, 0, x0 + 120, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl'; ctx.fillText(text, W / 2, y); ctx.restore();
}
function ornament(ctx, P, y, half) {
  ctx.save(); ctx.strokeStyle = P.frame[0]; ctx.fillStyle = P.frame[0]; ctx.lineWidth = 3;
  for (const dir of [-1, 1]) {
    const x0 = W / 2 + dir * half;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + dir * 120, y); ctx.stroke();
    ctx.beginPath(); ctx.arc(x0 + dir * 140, y - 10, 12, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0 + dir * 60, y - 9); ctx.lineTo(x0 + dir * 69, y); ctx.lineTo(x0 + dir * 60, y + 9); ctx.lineTo(x0 + dir * 51, y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}


/* ---------- the title block: creator name, divider, song name in a cartouche, artist badge ---------- */
const FONTS = { song: 'Mateen', artist: 'Mateen', lyric: 'Mateen' };
const Y_NAME = 806, Y_DIV = 902, Y_SONG = 1022, Y_ART = 1192;
function cartouche(ctx, cx, cy, w, h) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, n = h * .42, r = 18;
  ctx.beginPath();
  ctx.moveTo(x0 + n, y0); ctx.lineTo(x1 - n, y0);
  ctx.quadraticCurveTo(x1 - n * .35, y0 + r * .2, x1, cy); ctx.quadraticCurveTo(x1 - n * .35, y1 - r * .2, x1 - n, y1);
  ctx.lineTo(x0 + n, y1);
  ctx.quadraticCurveTo(x0 + n * .35, y1 - r * .2, x0, cy); ctx.quadraticCurveTo(x0 + n * .35, y0 + r * .2, x0 + n, y0);
  ctx.closePath();
}
function frameGrad(ctx, P, x0, x1) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, P.frame[1]); g.addColorStop(.3, P.frame[0]); g.addColorStop(.5, P.frame[2]); g.addColorStop(.7, P.frame[0]); g.addColorStop(1, P.frame[1]);
  return g;
}
function diamond(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
function titleBlock(ctx, T, P, s, t) {
  // 1) the creator's name (locked)
  const s2 = line(ctx, LOCK_NAME, 'Cairo', 116, Y_NAME, 960, P.name);
  // 2) divider: lines that thin out, a centre jewel and two small ones
  ctx.save();
  const half = 300, g = frameGrad(ctx, P, W / 2 - half, W / 2 + half);
  ctx.fillStyle = g; ctx.strokeStyle = g; ctx.shadowColor = P.glow; ctx.shadowBlur = 10;
  for (const d of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(W / 2 + d * 26, Y_DIV - 2.5); ctx.lineTo(W / 2 + d * half, Y_DIV); ctx.lineTo(W / 2 + d * 26, Y_DIV + 2.5); ctx.closePath(); ctx.fill();
    diamond(ctx, W / 2 + d * (half * .62), Y_DIV, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(W / 2 + d * (half + 14), Y_DIV, 5, 0, TAU); ctx.fill();
  }
  diamond(ctx, W / 2, Y_DIV, 15); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,.45)'; diamond(ctx, W / 2, Y_DIV, 6); ctx.fill();
  ctx.restore();
  // 3) the song name inside a cartouche
  if (s.name) {
    const fs = fitFont(ctx, s.name, FONTS.song, 98, 800);
    ctx.font = `700 ${fs}px ${FONTS.song}`;
    const tw = ctx.measureText(s.name).width, w = Math.min(1000, Math.max(560, tw + 190)), h = 156;
    ctx.save();
    cartouche(ctx, W / 2, Y_SONG, w, h);
    const fill = ctx.createLinearGradient(0, Y_SONG - h / 2, 0, Y_SONG + h / 2);
    fill.addColorStop(0, 'rgba(0,0,0,.30)'); fill.addColorStop(.5, 'rgba(0,0,0,.55)'); fill.addColorStop(1, 'rgba(0,0,0,.30)');
    ctx.fillStyle = fill; ctx.fill();
    const fg = frameGrad(ctx, P, W / 2 - w / 2, W / 2 + w / 2);
    ctx.strokeStyle = fg; ctx.lineWidth = 4; ctx.shadowColor = P.glow; ctx.shadowBlur = 12 + 6 * Math.sin(t * 1.8); ctx.stroke();
    ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.globalAlpha = .8; cartouche(ctx, W / 2, Y_SONG, w - 34, h - 26); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = fg;
    for (const d of [-1, 1]) { diamond(ctx, W / 2 + d * (w / 2 + 16), Y_SONG, 9); ctx.fill(); }
    ctx.restore();
    line(ctx, s.name, FONTS.song, fs, Y_SONG + 4, 800, P.song);
  }
  // 4) artist: a small filled «رائعة» badge, then the name
  if (s.artist) {
    const lab = 'رائعة', ls = 46;
    let as = 66; ctx.font = `700 ${as}px ${FONTS.artist}`;
    let aw = ctx.measureText(s.artist).width;
    ctx.font = `700 ${ls}px ${FONTS.artist}`; const lw = ctx.measureText(lab).width + 44, gap = 22;
    if (aw + lw + gap > 900) { as = Math.floor(as * (900 - lw - gap) / aw); ctx.font = `700 ${as}px ${FONTS.artist}`; aw = ctx.measureText(s.artist).width; }
    const total = lw + gap + aw, right = W / 2 + total / 2;
    ctx.save();
    rr(ctx, right - total - 30, Y_ART - 46, total + 46, 92, 46); ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = frameGrad(ctx, P, right - total - 30, right + 16); ctx.globalAlpha = .7; ctx.stroke(); ctx.globalAlpha = 1;
    rr(ctx, right - lw, Y_ART - 34, lw, 68, 34);
    ctx.fillStyle = frameGrad(ctx, P, right - lw, right); ctx.shadowColor = P.glow; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
    ctx.font = `700 ${ls}px ${FONTS.artist}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    ctx.fillStyle = 'rgba(20,12,6,.92)'; ctx.fillText(lab, right - lw / 2, Y_ART + 2);
    ctx.font = `700 ${as}px ${FONTS.artist}`; ctx.textAlign = 'right';
    ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3;
    ctx.fillStyle = grad(ctx, P.artist, Y_ART - as * .6, Y_ART + as * .6); ctx.fillText(s.artist, right - lw - gap, Y_ART + 2);
    ctx.restore();
  }
}

/* «تصميم: …» — the word is fixed, the name is the supervisor's. Thuluth calligraphy in gold,
   written on stroke by stroke at the start, then a light sweeps across it and it glows softly. */
const Y_DES = 1330; let DES_FONT = 'Thuluth';
let desCache = null;
function desBitmaps(P, name, key) {
  if (desCache && desCache.key === key) return desCache;
  const text = 'تصميم: ' + name;
  const m = document.createElement('canvas').getContext('2d');
  let fs = 56; m.font = `400 ${fs}px ${DES_FONT}`; let tw = m.measureText(text).width;
  if (tw > 760) { fs = Math.floor(fs * 760 / tw); m.font = `400 ${fs}px ${DES_FONT}`; tw = m.measureText(text).width; }
  const pad = 40, w = Math.ceil(tw + pad * 2), h = Math.ceil(fs * 2.9);
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.font = `400 ${fs}px ${DES_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; return [c, g]; };
  const cy = h * .46;
  // gold text with a dark edge
  const [c1, g1] = mk();
  g1.shadowColor = 'rgba(0,0,0,.85)'; g1.shadowBlur = 8; g1.shadowOffsetY = 2;
  const gr = g1.createLinearGradient(0, cy - fs * .9, 0, cy + fs * .9);
  gr.addColorStop(0, '#fff7dc'); gr.addColorStop(.45, P.frame[2]); gr.addColorStop(.6, '#f2c46a'); gr.addColorStop(1, '#9a6a1e');
  g1.fillStyle = gr; g1.fillText(text, w / 2, cy);
  // soft glow
  const [c2, g2] = mk(); g2.shadowColor = P.glow; g2.shadowBlur = 22; g2.fillStyle = P.glow; g2.fillText(text, w / 2, cy); g2.globalCompositeOperation = 'destination-out'; g2.shadowBlur = 0; g2.fillText(text, w / 2, cy);
  // white copy for the light sweep
  const [c3, g3] = mk(); g3.fillStyle = '#fff'; g3.fillText(text, w / 2, cy);
  desCache = { key, c1, c2, c3, w, h, fs };
  if (!fontReady(`400 40px ${DES_FONT}`)) desCache.key = '';
  return desCache;
}
function designerAnim(ctx, T, P, name, t) {
  name = (name || '').trim(); if (!name) return;
  const B = desBitmaps(P, name, T.id + '|' + name), x0 = Math.round(W / 2 - B.w / 2), y0 = Math.round(Y_DES - B.h * .46);
  const rev = clamp((t - .6) / 2.2), e = 1 - Math.pow(1 - rev, 3);            // write-on, right to left
  const glow = .55 + .45 * Math.sin(t * 2.2);
  ctx.save();
  // dark ribbon behind, grows with the writing
  const rw = (B.w - 30) * Math.max(.15, e);
  rr(ctx, W / 2 - rw / 2, Y_DES - B.fs * .78, rw, B.fs * 1.5, B.fs * .75); ctx.fillStyle = `rgba(0,0,0,${.38 * Math.min(1, rev * 3)})`; ctx.fill();
  const cut = x0 + B.w * (1 - e);
  ctx.beginPath(); ctx.rect(cut, y0 - 10, B.w + 20, B.h + 20); ctx.clip();
  ctx.globalAlpha = glow; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(B.c2, x0, y0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(B.c1, x0, y0);
  // light sweeping across every 4.5 s
  const sw = ((t - 3) % 4.5 + 4.5) % 4.5 / 1.3;
  if (rev >= 1 && sw < 1) {
    const bx = x0 + B.w * (1.1 - sw * 1.3);
    ctx.save(); ctx.beginPath(); ctx.moveTo(bx, y0); ctx.lineTo(bx + 60, y0); ctx.lineTo(bx + 20, y0 + B.h); ctx.lineTo(bx - 40, y0 + B.h); ctx.closePath(); ctx.clip();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .55; ctx.drawImage(B.c3, x0, y0); ctx.restore();
  }
  ctx.restore();
  // the pen: a bright spark at the writing edge, then small twinkles
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (rev > 0 && rev < 1) {
    const py = Y_DES + Math.sin(t * 18) * B.fs * .22;
    ctx.globalAlpha = .95; ctx.drawImage(spr(P.glow), cut - 28, py - 28, 56, 56);
    ctx.globalAlpha = 1; ctx.drawImage(spr('rgba(255,255,255,1)'), cut - 9, py - 9, 18, 18);
  } else if (rev >= 1) {
    for (let k = 0; k < 3; k++) {
      const ph = (t * .7 + k / 3) % 1, a = Math.sin(ph * Math.PI);
      const sx = x0 + 40 + hash(k * 13 + Math.floor(t * .7 + k / 3)) * (B.w - 80), sy = Y_DES - B.fs * .6 + hash(k * 7 + Math.floor(t * .7 + k / 3)) * B.fs * 1.2;
      ctx.globalAlpha = a * .9; ctx.drawImage(spr('rgba(255,250,220,1)'), sx - 7, sy - 7, 14, 14);
    }
  }
  ctx.restore();
}

/* ---------- picture loading ---------- */
const imgs = {};
/* The template picture, with the person photo blended into it once (multiply + opacity, soft edges).
   It is baked into the picture, so it moves with the camera and costs nothing per frame. */
function loadPic(src) { return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
function sideScore(im) { // where the scene is calmer: the person goes there
  const c = document.createElement('canvas'); c.width = 54; c.height = 96; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 54, 96);
  const d = g.getImageData(0, 0, 54, 96).data; let L = 0, R = 0, lum = 0, n = 0;
  for (let y = 15; y < 80; y++) for (let x = 1; x < 54; x++) {
    const i = (y * 54 + x) * 4, j = i - 4, e = Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
    if (x < 22) L += e; else if (x > 32) R += e; lum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; n++;
  }
  return { side: L <= R ? 'l' : 'r', lum: lum / n / 255 };
}
function bakePerson(bg, pim, spec) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.drawImage(bg, 0, 0, W, H);
  const sc = sideScore(bg), side = spec.side || sc.side, lum = sc.lum;
  const ph = H * (spec.h || .5), pw = ph * pim.width / pim.height;
  const x = side === 'r' ? W - pw * (spec.in || .9) : -pw * (1 - (spec.in || .9)), y = H * (spec.y || .6) - ph;
  // the photo with soft edges: fades out at the bottom and toward the middle of the screen
  const m = document.createElement('canvas'); m.width = Math.ceil(pw); m.height = Math.ceil(ph); const mg = m.getContext('2d');
  if (spec.flip) { mg.translate(m.width, 0); mg.scale(-1, 1); }
  mg.drawImage(pim, 0, 0, m.width, m.height); mg.setTransform(1, 0, 0, 1, 0, 0);
  mg.globalCompositeOperation = 'destination-in';
  let v = mg.createLinearGradient(0, 0, 0, m.height); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(.38, 'rgba(0,0,0,1)'); v.addColorStop(.8, 'rgba(0,0,0,0)');
  mg.fillStyle = v; mg.fillRect(0, 0, m.width, m.height);
  let hgr = mg.createLinearGradient(0, 0, m.width, 0);
  if (side === 'r') { hgr.addColorStop(0, 'rgba(0,0,0,0)'); hgr.addColorStop(.45, 'rgba(0,0,0,1)'); hgr.addColorStop(1, 'rgba(0,0,0,1)'); }
  else { hgr.addColorStop(0, 'rgba(0,0,0,1)'); hgr.addColorStop(.55, 'rgba(0,0,0,1)'); hgr.addColorStop(1, 'rgba(0,0,0,0)'); }
  mg.fillStyle = hgr; mg.fillRect(0, 0, m.width, m.height);
  const rad = mg.createRadialGradient(m.width / 2, m.height * .32, 0, m.width / 2, m.height * .32, m.height * .62);
  rad.addColorStop(0, 'rgba(0,0,0,1)'); rad.addColorStop(.55, 'rgba(0,0,0,1)'); rad.addColorStop(1, 'rgba(0,0,0,0)');
  mg.fillStyle = rad; mg.fillRect(0, 0, m.width, m.height);
  // multiply blends him into the colours of the scene; a normal layer at low opacity keeps him visible on dark scenes
  const mul = spec.mul ?? (lum < .3 ? .2 : lum < .55 ? .33 : .42), op = spec.op ?? (lum < .3 ? .24 : lum < .55 ? .16 : .1);
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = mul; g.drawImage(m, x, y);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = op; g.drawImage(m, x, y);
  g.globalAlpha = 1;
  return c;
}
const recent = [];
function loadImage(T) {
  if (imgs[T.id]) { const k = recent.indexOf(T.id); if (k >= 0) recent.splice(k, 1); recent.push(T.id); return imgs[T.id].p; }
  const rec = { im: null, ok: false }; imgs[T.id] = rec; recent.push(T.id);
  // keep only the last few pictures in memory: a phone runs out of memory with fifty full-size pictures
  while (recent.length > 3) { const old = recent.shift(); const r = imgs[old]; if (r && r.im && r.im.getContext) { r.im.width = r.im.height = 0; } delete imgs[old]; }
  rec.p = (async () => {
    const bg = await loadPic(T.img); if (!bg) return;
    let im = bg;
    if (T.person) { const pim = await loadPic(T.person.src); if (pim) { try { im = bakePerson(bg, pim, T.person); } catch (e) { } } }
    rec.im = im; rec.ok = true; // shown only once the photo is blended in, so it never pops in
  })();
  return rec.p;
}

let ovCache = null;
function overlay(T, P, s) {
  const key = T.id + '|' + (s.name || '') + '|' + (s.artist || '') + '|' + (s.designer || '');
  if (ovCache && ovCache.key === key) return ovCache;
  const c = ovCache && ovCache.c || document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'); ctx.clearRect(0, 0, W, H);
  const v = ctx.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, 'rgba(0,0,0,.45)'); v.addColorStop(.18, 'rgba(0,0,0,.05)'); v.addColorStop(.42, 'rgba(0,0,0,.22)');
  v.addColorStop(.62, 'rgba(0,0,0,.18)'); v.addColorStop(.85, 'rgba(0,0,0,.42)'); v.addColorStop(1, 'rgba(0,0,0,.58)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, 990); ctx.scale(1, .5);
  const r = ctx.createRadialGradient(0, 0, 0, 0, 0, 620); r.addColorStop(0, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = r; ctx.fillRect(-700, -700, 1400, 1400); ctx.restore();
  const s1 = line(ctx, LOCK_TOP, 'Mateen', 64, 168, 640, P.top);
  ornament(ctx, P, 178, 330);
  titleBlock(ctx, T, P, s, 0);
  const s2 = fitFont(ctx, LOCK_NAME, 'Cairo', 116, 960);
  drawFrame(ctx, T, P, 0);
  const res = { key, c, s1, s2 };
  // only keep it once the fonts are really in, otherwise it's redrawn next frame
  if (fontReady('700 40px Mateen') && fontReady('700 40px Cairo')) ovCache = res; else ovCache = { key: '', c };
  return res;
}

/* ---------- one full frame ----------
   s = { name, artist, lines: [{text, start, end}], tplIndex }, t = song time in seconds */
function render(ctx, T, s, t, scale) {
  const P = T.P || (T.P = palette(T)), k = scale || ctx.canvas.width / W;
  ctx.setTransform(k, 0, 0, k, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const rec = imgs[T.id];
  if (rec && rec.ok) {
    const c = CAMS[T.cam](t);
    ctx.save(); ctx.translate(W / 2 + c.x, H / 2 + c.y); ctx.rotate(c.r); ctx.scale(c.s, c.s); ctx.translate(-W / 2, -H / 2);
    ctx.drawImage(rec.im, -20, -36, W + 40, H + 72); ctx.restore();
  } else { loadImage(T); }
  for (const [name, o] of T.fx) { try { FX[name](ctx, t, o || {}); } catch (e) { } }
  ctx.globalAlpha = 1;
  // everything that doesn't move is drawn once into a layer and reused every frame (much faster)
  const ov = overlay(T, P, s);
  ctx.drawImage(ov.c, 0, 0);
  sheen(ctx, LOCK_TOP, 'Mateen', ov.s1, 168, t, 5 + T.cam % 4, .2);
  sheen(ctx, LOCK_NAME, 'Cairo', ov.s2, Y_NAME, t, 6 + T.frame % 3, .7);
  designerAnim(ctx, T, P, s.designer, t);
  // the line being sung
  const L = s.lines || [];
  for (let i = 0; i < L.length; i++) {
    const ln = L[i], next = L[i + 1];
    const end = Math.min(next ? next.start : Infinity, ln.end);
    if (t >= ln.start && t < end && ln.text) { drawLyric(ctx, T, P, ln.text, t - ln.start, end - t, t); break; }
  }
}

window.SongEngine = { imgs, setDesFont: f => { DES_FONT = f; desCache = null; }, W, H, render, loadImage, palette, FX, LOCK_TOP, LOCK_NAME, ENTER, EXIT, FONTS, lineCache, glyphCache };
})();
