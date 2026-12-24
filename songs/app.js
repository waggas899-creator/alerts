/* Supervisor app: 5 steps, everything runs on this device. The draft (song file + texts + timings) is kept in this browser. */
'use strict';
{
const $ = id => document.getElementById(id);
const E = window.SongEngine, TPL = window.TEMPLATES;
const cv = $('stage'), ctx = cv.getContext('2d');
const media = $('media');
const DEMO = { name: 'اسم الأغنية', artist: 'صاحب الأغنية', lines: ['هنا بيظهر سطر الكلمات', 'كل حرف بيتحرك لوحده', 'وكل قالب بحركة مختلفة'] };

/* ---------- state + draft saved in this browser (IndexedDB) ---------- */
const S = { step: 1, tpl: 0, name: '', artist: '', lyrics: '', times: [], fileName: '', hasMedia: false };
let mediaBlob = null, mediaURL = '';
const DB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('song-templates', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { try { const db = await open(); return await new Promise((res, rej) => { const t = db.transaction('kv', mode), st = t.objectStore('kv'), q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); } catch (e) { return null; } };
  return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)) };
})();
let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => DB.set('draft', JSON.parse(JSON.stringify(S))), 300); }

/* ---------- lines ---------- */
const lyricLines = () => S.lyrics.split('\n').map(l => l.trim()).filter(Boolean);
function scriptLines() {
  const L = lyricLines();
  return L.map((text, i) => { const tm = S.times[i] || {}; return { text, start: tm.start ?? Infinity, end: tm.end ?? Infinity }; });
}
function demoState(t) {
  const L = lyricLines().length ? lyricLines() : DEMO.lines, d = 4.2, cyc = (t % (d * L.length));
  const lines = L.map((text, i) => ({ text, start: i * d + (t - cyc), end: i * d + (t - cyc) + d - 1.2 }));
  return { name: S.name || DEMO.name, artist: S.artist || DEMO.artist, lines };
}

/* ---------- steps ---------- */
const stepBtns = [...$('steps').querySelectorAll('button')];
const synced = () => { const L = lyricLines(); return L.length > 0 && L.every((_, i) => S.times[i] && isFinite(S.times[i].start)); };
function canGo(n) { if (n >= 2 && !S.hasMedia) return false; if (n >= 4 && !lyricLines().length) return false; if (n >= 5 && !synced()) return false; return true; }
function go(n) {
  if (recording) return;
  if (!canGo(n)) {
    if (!S.hasMedia) go(1); else if (!lyricLines().length) go(3);
    else { go(4); const m = $('syncMsg'); m.className = 'err'; m.textContent = 'كمّل مزامنة كل الأسطر أول، بعدين التصدير.'; }
    return;
  }
  tapI = -1; $('tapBtn').hidden = true; $('tapHint').hidden = true;
  stopPlayback();
  S.step = n; save();
  for (let i = 1; i <= 5; i++) $('s' + i).hidden = i !== n;
  stepBtns.forEach((b, i) => { b.toggleAttribute('aria-current', i + 1 === n); if (i + 1 === n) b.setAttribute('aria-current', 'step'); b.classList.toggle('done', i + 1 < n); });
  if (n === 2) { $('hold2').appendChild(cv); markTpl(); }
  if (n === 5) $('hold5').appendChild(cv);
  if (n === 4) renderLines();
  scrollTo({ top: 0 });
}
stepBtns.forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));

/* ---------- step 1: the song file ---------- */
function setMedia(blob, name) {
  mediaBlob = blob; if (mediaURL) URL.revokeObjectURL(mediaURL);
  mediaURL = URL.createObjectURL(blob); media.src = mediaURL; media.load();
  S.hasMedia = true; S.fileName = name || S.fileName;
  media.onloadedmetadata = () => { $('fileInfo').hidden = false; $('fileInfo').innerHTML = ''; const p = document.createElement('p'); p.className = 'okline'; p.textContent = '✓ ' + S.fileName; const d = document.createElement('p'); d.className = 'muted'; d.textContent = 'المدة: ' + fmt(media.duration); $('fileInfo').append(p, d); };
  $('next1').disabled = false;
}
$('file').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  S.times = []; setMedia(f, f.name); DB.set('media', f); save();
});
$('next1').addEventListener('click', () => go(2));
$('newProj').addEventListener('click', async () => {
  if (!$('newProj').dataset.sure) { $('newProj').dataset.sure = 1; $('newProj').textContent = 'متأكد؟ اضغط تاني لمسح المشروع'; setTimeout(() => { delete $('newProj').dataset.sure; $('newProj').textContent = 'مشروع جديد'; }, 4000); return; }
  await DB.del('draft'); await DB.del('media'); location.reload();
});

/* ---------- step 2: templates ---------- */
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
$('grid').innerHTML = TPL.map((t, i) => `<button type="button" data-i="${i}" aria-pressed="false" aria-label="قالب ${t.num}"><img src="${t.thumb}" alt="" loading="lazy"><span>قالب ${AR(t.num)}</span></button>`).join('');
$('grid').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.tpl = +b.dataset.i; E.loadImage(TPL[S.tpl]); markTpl(); save(); demoT0 = performance.now(); scrollTo({ top: 0, behavior: 'smooth' }); });
function markTpl() { $('grid').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === S.tpl)); $('tplName').textContent = 'القالب المختار: ' + AR(S.tpl + 1); }
$('next2').addEventListener('click', () => go(3));

/* ---------- step 3: texts ---------- */
for (const [id, key] of [['inName', 'name'], ['inArtist', 'artist'], ['inLyrics', 'lyrics']]) $(id).addEventListener('input', e => { S[key] = e.target.value; if (key === 'lyrics') { const n = lyricLines().length; S.times = S.times.slice(0, n); } save(); });
$('next3').addEventListener('click', () => { for (const [id, ok] of [['inName', S.name.trim()], ['inArtist', S.artist.trim()], ['inLyrics', lyricLines().length]]) if (!ok) { $(id).focus(); $(id).style.borderColor = '#e66'; setTimeout(() => $(id).style.borderColor = '', 2500); return; } go(4); });

/* ---------- step 4: sync ---------- */
const fmt = s => !isFinite(s) ? '--:--' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
function renderLines() {
  const L = lyricLines();
  $('lines').innerHTML = L.map((text, i) => `<li data-i="${i}"><span class="tm">${fmt(S.times[i]?.start)}</span><span class="tx"></span><span class="ctl"><button class="ib" data-a="minus" aria-label="قدّم السطر شوية">−</button><button class="ib" data-a="plus" aria-label="أخّر السطر شوية">+</button><button class="ib" data-a="play" aria-label="شغّل من السطر ده"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button></span></li>`).join('');
  [...$('lines').children].forEach((li, i) => li.querySelector('.tx').textContent = L[i]);
}
$('lines').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const i = +b.closest('li').dataset.i, tm = S.times[i];
  if (b.dataset.a === 'play') { if (tm && isFinite(tm.start)) { media.currentTime = Math.max(0, tm.start - .5); playMedia(); } return; }
  if (!tm) return;
  const d = b.dataset.a === 'plus' ? .2 : -.2; const ns = Math.max(0, tm.start + d), dd = ns - tm.start; tm.start = ns; tm.end = Math.max(ns + .5, tm.end + dd); if (i > 0 && S.times[i - 1]) S.times[i - 1].end = Math.min(S.times[i - 1].end, tm.start);
  save(); renderLines();
});
function setTimesFromStarts(starts, ends) {
  const dur = media.duration || 0;
  S.times = starts.map((s, i) => ({ start: s, end: ends ? ends[i] : Math.min(starts[i + 1] ?? dur, s + 8) }));
  save(); renderLines();
}

async function decodeAny(blob) {
  const buf = await blob.arrayBuffer(), errs = [];
  const dec = (ctx) => new Promise((res, rej) => { try { const p = ctx.decodeAudioData(buf.slice(0), res, rej); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); } });
  const C = window.AudioContext || window.webkitAudioContext, O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (C) { let c; try { c = new C(); const a = await dec(c); try { c.close(); } catch (e) { } return a; } catch (e) { errs.push('A:' + (e && (e.name || e.message) || e)); try { c && c.close(); } catch (_) { } } }
  for (const r of [44100, 48000]) if (O) { try { return await dec(new O(1, r, r)); } catch (e) { errs.push('O' + r + ':' + (e && (e.name || e.message) || e)); } }
  throw new Error(errs.join(' ') || 'no decoder');
}
function voiceBand(audio) {
  const n = audio.length, ch = audio.numberOfChannels, sr = audio.sampleRate, x = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = audio.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / ch; }
  const hpA = Math.exp(-2 * Math.PI * 280 / sr), lpA = Math.exp(-2 * Math.PI * 3400 / sr);
  let hpY = 0, hpX = 0, lp = 0;
  for (let k = 0; k < 2; k++) { hpY = 0; hpX = 0; lp = 0; for (let i = 0; i < n; i++) { const v = x[i]; hpY = hpA * (hpY + v - hpX); hpX = v; lp = (1 - lpA) * hpY + lpA * lp; x[i] = lp; } }
  return x;
}
/* auto: find sung phrases from the voice band of the audio, then fit the lines to them */
$('autoSync').addEventListener('click', async () => {
  const n = lyricLines().length; if (!n || !mediaBlob) return;
  const msg = $('syncMsg'); msg.className = 'hint'; msg.textContent = 'بيسمع الأغنية… ثواني';
  $('autoSync').disabled = true;
  try {
    const audio = await decodeAny(mediaBlob);
    const sr = audio.sampleRate, x = voiceBand(audio);
    const hop = sr * .05, env = [];
    for (let i = 0; i + hop <= x.length; i += hop) { let s = 0; for (let j = 0; j < hop; j++) s += x[i + j] * x[i + j]; env.push(Math.sqrt(s / hop)); }
    const sm = env.map((v, i) => { let s = 0, c = 0; for (let j = -3; j <= 3; j++) { const u = env[i + j]; if (u !== undefined) { s += u; c++; } } return s / c; });
    const sorted = [...sm].sort((a, b) => a - b), q = f => sorted[Math.floor(f * (sorted.length - 1))];
    const thr = q(.3) + (q(.9) - q(.3)) * .35;
    let segs = [], on = -1;
    sm.forEach((v, i) => { if (v > thr && on < 0) on = i; if ((v <= thr || i === sm.length - 1) && on >= 0) { segs.push([on * .05, i * .05]); on = -1; } });
    segs = segs.reduce((a, s) => { const l = a[a.length - 1]; if (l && s[0] - l[1] < .35) l[1] = s[1]; else a.push([...s]); return a; }, []).filter(s => s[1] - s[0] > .5);
    if (!segs.length) throw new Error('no voice');
    while (segs.length > n) { let bi = 0, bg = Infinity; for (let i = 0; i < segs.length - 1; i++) { const g = segs[i + 1][0] - segs[i][1]; if (g < bg) { bg = g; bi = i; } } segs.splice(bi, 2, [segs[bi][0], segs[bi + 1][1]]); }
    while (segs.length < n) { let bi = 0; segs.forEach((s, i) => { if (s[1] - s[0] > segs[bi][1] - segs[bi][0]) bi = i; }); const s = segs[bi], m = (s[0] + s[1]) / 2; segs.splice(bi, 1, [s[0], m], [m, s[1]]); }
    setTimesFromStarts(segs.map(s => Math.max(0, s[0] - .15)), segs.map(s => s[1] + .2));
    msg.className = 'okline'; msg.textContent = '✓ اتزامنت. شغّل الأغنية واتأكد، وصحّح أي سطر بـ − و + أو بالضغط.';
  } catch (e) {
    msg.className = 'err'; msg.textContent = 'ما قدرت أسمع الصوت تلقائياً من الملف ده. استخدم "تصحيح بالضغط". (' + String(e && e.message || e).slice(0, 120) + ')';
  }
  $('autoSync').disabled = false;
});
/* tap: press at the start of each line while the song plays */
$('tapStart').addEventListener('click', () => {
  tapI = 0; S.times = []; save(); media.currentTime = 0; playMedia();
  $('tapBtn').hidden = false; $('tapHint').hidden = false; $('syncMsg').className = 'hint'; $('syncMsg').textContent = ''; renderLines();
  tapLabel(); $('tapBtn').scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => { if (tapI >= 0 && (media.paused || media.currentTime < .2)) { $('syncMsg').className = 'err'; $('syncMsg').textContent = 'الأغنية ما اشتغلت في جوالك. اضغط "تشغيل الأغنية" وبعدين اضغط زر السطر.'; } }, 1500);
});
let lastTap = 0;
function tapLabel() { const n = lyricLines().length; $('tapBtn').textContent = tapI >= 0 && tapI < n ? `السطر ${AR(tapI + 1)} من ${AR(n)} — اضغط هنا` : 'السطر الجاي'; }
function onTap(e) {
  if (e.cancelable) e.preventDefault();
  const now = performance.now(); if (now - lastTap < 250) return; lastTap = now;
  const L = lyricLines(); if (tapI < 0 || tapI >= L.length) return;
  if (media.paused) playMedia();
  const t = media.currentTime;
  if (tapI > 0 && S.times[tapI - 1]) S.times[tapI - 1].end = t;
  S.times[tapI] = { start: t, end: Math.min(media.duration || t + 8, t + 8) };
  tapI++; save(); renderLines(); tapLabel();
  const cur = $('lines').children[tapI - 1]; if (cur) { cur.classList.add('flash'); cur.scrollIntoView({ block: 'nearest' }); }
  if (navigator.vibrate) try { navigator.vibrate(30); } catch (_) { }
  if (tapI >= L.length) { tapI = -1; $('tapBtn').hidden = true; $('tapHint').hidden = true; tapLabel(); $('syncMsg').className = 'okline'; $('syncMsg').textContent = '✓ خلصت كل الأسطر. شغّل الأغنية واتأكد.'; }
}
for (const ev of (window.PointerEvent ? ['pointerdown'] : ['touchstart', 'mousedown'])) $('tapBtn').addEventListener(ev, onTap, { passive: false });
$('tapBtn').addEventListener('click', onTap);
$('playPause').addEventListener('click', () => { if (media.paused) playMedia(); else media.pause(); });
media.addEventListener('play', () => { $('playPause').textContent = 'إيقاف'; $('pvPlay').textContent = 'إيقاف المعاينة'; });
media.addEventListener('pause', () => { $('playPause').textContent = 'تشغيل الأغنية'; $('pvPlay').textContent = 'تشغيل المعاينة'; });
$('next4').addEventListener('click', () => go(5));
let tapI = -1;

/* ---------- audio routing (needed to record the sound) ---------- */
let AC = null, srcNode = null, recDest = null;
function audioGraph() {
  if (AC) return;
  const C = window.AudioContext || window.webkitAudioContext; AC = new C();
  srcNode = AC.createMediaElementSource(media); recDest = AC.createMediaStreamDestination();
  srcNode.connect(AC.destination); srcNode.connect(recDest);
}
function playMedia() {
  const p = media.play();
  if (AC && AC.state !== 'running') AC.resume().catch(() => { });
  if (p && p.catch) p.catch(() => { const m = $(S.step === 5 ? 'expMsg' : 'syncMsg'); if (m) { if (S.step === 5) $('expBox').hidden = false; m.className = 'err'; m.textContent = 'المتصفح منع التشغيل. اضغط الزر تاني.'; } });
  return p;
}
function stopPlayback() { if (!recording) media.pause(); }

/* ---------- step 5: preview + export ---------- */
$('pvPlay').addEventListener('click', () => { if (media.paused) { if (media.ended) media.currentTime = 0; playMedia(); } else media.pause(); });
let recording = null;
function pickType() {
  const list = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
}
let outBlob = null, outName = '';
$('exportBtn').addEventListener('click', async () => {
  if (!window.MediaRecorder || !cv.captureStream) { $('expBox').hidden = false; $('expMsg').textContent = 'المتصفح ده ما بيدعم التصدير. جرّب Chrome في أندرويد أو Safari حديث في الآيفون.'; return; }
  if (recording) return;
  try { audioGraph(); AC.resume().catch(() => { }); } catch (e) { }
  if (!recDest) { $('expBox').hidden = false; $('expMsg').textContent = 'ما قدرت أوصل لصوت الأغنية في المتصفح ده.'; return; }
  await E.loadImage(TPL[S.tpl]); await document.fonts.ready;
  const type = pickType();
  const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...recDest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6, audioBitsPerSecond: 192e3 } : { videoBitsPerSecond: 6e6 });
  const chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { }
  recording = rec; $('expBox').hidden = false; $('doneBox').hidden = true; $('exportBtn').disabled = true; $('expMsg').textContent = 'بيصدّر… خلّي الشاشة مفتوحة';
  rec.onstop = () => {
    try { lock && lock.release(); } catch (e) { }
    const cancelled = rec._cancel; recording = null; $('exportBtn').disabled = false; $('expBox').hidden = true;
    if (cancelled || !chunks.length) return;
    const mt = (rec.mimeType || type || 'video/webm').split(';')[0], ext = mt.includes('mp4') ? 'mp4' : 'webm';
    outBlob = new Blob(chunks, { type: mt });
    outName = ((S.name || 'اغنية').replace(/[\\/:*?"<>|]/g, '').trim() || 'اغنية') + ' - قالب ' + (S.tpl + 1) + '.' + ext;
    $('doneBox').hidden = false; $('doneMsg').textContent = `✓ الفيديو جاهز (${ext.toUpperCase()}، ${(outBlob.size / 1048576).toFixed(1)} ميجا)`;
    $('shareBtn').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([outBlob], outName, { type: mt })] }));
  };
  media.pause();
  if (media.currentTime > 0) await new Promise(r => { media.addEventListener('seeked', r, { once: true }); media.currentTime = 0; setTimeout(r, 2000); });
  rec.start(1000);
  media.onended = () => { if (recording === rec) setTimeout(() => rec.state !== 'inactive' && rec.stop(), 300); };
  try { await playMedia(); } catch (e) { rec._cancel = true; rec.stop(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && recording) { $('expMsg').textContent = 'رجعت؟ الفيديو اتوقف لما قفلت الشاشة. ابدأ التصدير من جديد.'; recording._cancel = true; media.pause(); recording.stop(); setTimeout(() => { $('expBox').hidden = false; }, 50); } });
$('expCancel').addEventListener('click', () => { if (recording) { recording._cancel = true; media.pause(); recording.stop(); } });
$('dlBtn').addEventListener('click', async () => {
  if (!outBlob) return;
  if (DL) { try { await DL.save({ filename: outName, data: outBlob }); return; } catch (e) { if (e && /declin|cancel|abort/i.test(e.code + ' ' + e.message)) return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(outBlob); a.download = outName; document.body.appendChild(a); a.click(); a.remove();
});
$('shareBtn').addEventListener('click', async () => { try { await navigator.share({ files: [new File([outBlob], outName, { type: outBlob.type })] }); } catch (e) { if (e && e.name !== 'AbortError') $('shareBtn').hidden = true; } });

let DL = null;
try { window.claude?.use?.('downloads').then(d => { DL = d; }, () => { }); } catch (e) { }

/* ---------- drawing loop ---------- */
let demoT0 = performance.now();
function frame(now) {
  const T = TPL[S.tpl];
  if (S.step === 2) E.render(ctx, T, demoState((now - demoT0) / 1000), (now - demoT0) / 1000);
  else if (S.step === 5) {
    const t = media.currentTime || 0, st = { name: S.name, artist: S.artist, lines: scriptLines() };
    E.render(ctx, T, st, recording || !media.paused ? t : t);
  }
  if (S.step === 4) {
    const t = media.currentTime, L = scriptLines(); let cur = -1;
    L.forEach((l, i) => { if (t >= l.start && t < l.end + .6) cur = i; });
    $('nowLine').textContent = cur >= 0 ? L[cur].text : '';
    [...$('lines').children].forEach((li, i) => li.classList.toggle('now', i === cur));
  }
  if (recording) $('expProg').value = media.duration ? media.currentTime / media.duration : 0;
  requestAnimationFrame(frame);
}

/* ---------- start: restore the draft ---------- */
(async () => {
  const d = await DB.get('draft');
  if (d) Object.assign(S, d, { hasMedia: false });
  const m = await DB.get('media');
  if (m) setMedia(m, S.fileName);
  $('inName').value = S.name; $('inArtist').value = S.artist; $('inLyrics').value = S.lyrics;
  E.loadImage(TPL[S.tpl]);
  await document.fonts.load('700 40px Ruqaa'); await document.fonts.load('700 40px Amiri'); await document.fonts.load('700 40px Cairo');
  go(S.hasMedia ? Math.min(S.step || 1, 5) : 1);
  window.__ready = true;
  requestAnimationFrame(frame);
})();
window.__S = S; window.__go = go;
}
