/* Supervisor app: 5 steps, everything runs on this device. The draft (song file + texts + timings) is kept in this browser. */
'use strict';
{
const $ = id => document.getElementById(id);
const E = window.SongEngine, TPL = window.TEMPLATES;
const cv = $('stage'), ctx = cv.getContext('2d');
const media = $('media');
const DEMO = { name: 'اسم الأغنية', artist: 'صاحب الأغنية', lines: ['هنا بيظهر سطر الكلمات', 'كل حرف بيتحرك لوحده', 'وكل قالب بحركة مختلفة'] };

/* ---------- state + draft saved in this browser (IndexedDB) ---------- */
const S = { step: 1, tpl: 0, name: '', artist: '', designer: '', items: [], fileName: '', fileSize: 0, hasMedia: false };
let mediaBlob = null, mediaURL = '';
const DB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('song-templates', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { try { const db = await open(); return await new Promise((res, rej) => { const t = db.transaction('kv', mode), st = t.objectStore('kv'), q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); } catch (e) { return null; } };
  return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)) };
})();
let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => DB.set('draft', JSON.parse(JSON.stringify(S))), 300); }

/* ---------- lines: each one added at its moment in the song ---------- */
function fixEnds() {
  S.items.sort((a, b) => a.start - b.start);
  const dur = isFinite(media.duration) ? media.duration : Infinity;
  S.items.forEach((it, i) => { const nx = S.items[i + 1]; it.end = nx ? nx.start : (isFinite(dur) ? Math.max(dur, it.start + 1) : it.start + 600); });
}
const scriptLines = () => S.items.map(it => ({ text: it.text, start: it.start, end: it.end }));
function demoState(t) {
  const L = S.items.length ? S.items.map(i => i.text) : DEMO.lines, d = 4.2, cyc = (t % (d * L.length));
  const lines = L.map((text, i) => ({ text, start: i * d + (t - cyc), end: i * d + (t - cyc) + d - 1.2 }));
  return { name: S.name || DEMO.name, artist: S.artist || DEMO.artist, designer: (S.designer || '').trim() || 'اسم المصمم', lines };
}

/* ---------- steps ---------- */
const stepBtns = [...$('steps').querySelectorAll('button')];
function canGo(n) { if (n >= 2 && !S.hasMedia) return false; if (n >= 4 && !(S.name.trim() && S.artist.trim() && (S.designer || '').trim())) return false; if (n >= 5 && !S.items.length) return false; return true; }
function go(n) {
  if (recording || fastJob) return;
  if (!canGo(n)) {
    if (!S.hasMedia) go(1); else if (!(S.name.trim() && S.artist.trim() && (S.designer || '').trim())) go(3);
    else { go(4); const m = $('syncMsg'); m.className = 'err'; m.textContent = 'أضف سطر واحد على الأقل قبل التصدير.'; }
    return;
  }
  closeEditor(false);
  stopPlayback();
  S.step = n; save();
  for (let i = 1; i <= 5; i++) $('s' + i).hidden = i !== n;
  stepBtns.forEach((b, i) => { b.toggleAttribute('aria-current', i + 1 === n); if (i + 1 === n) b.setAttribute('aria-current', 'step'); b.classList.toggle('done', i + 1 < n); });
  if (n === 2) { $('hold2').appendChild(cv); markTpl(); }
  if (n === 5) { $('hold5').appendChild(cv); media.pause(); media.currentTime = 0; $('doneBox').hidden = !(outBlob && outSig === sig()); }
  if (n === 4) renderLines();
  scrollTo({ top: 0 });
}
stepBtns.forEach(b => b.addEventListener('click', () => go(+b.dataset.s)));

/* ---------- step 1: the song file ---------- */
function setMedia(blob, name) {
  mediaBlob = blob; if (mediaURL) URL.revokeObjectURL(mediaURL);
  mediaURL = URL.createObjectURL(blob); media.src = mediaURL; media.load();
  S.hasMedia = true; S.fileName = name || S.fileName;
  media.onerror = () => { if (!media.src || media.src !== mediaURL || !media.error) return; S.hasMedia = false; $('next1').disabled = true; $('fileInfo').hidden = false; $('fiPlayer').hidden = true; $('fiState').className = 'err'; $('fiState').textContent = 'الملف ده ما اشتغل في جوالك. جرّب فيديو تاني (MP4 أو MOV).'; if (S.step > 1) go(1); };
  $('fileInfo').hidden = false; $('fiName').textContent = '✓ ' + (S.fileName || 'الأغنية'); $('fiState').className = 'muted'; $('fiState').textContent = 'بيجهّز الأغنية…'; $('fiPlayer').hidden = true;
  media.onloadedmetadata = () => { $('fiState').textContent = 'المدة: ' + fmtS(media.duration); $('fiPlayer').hidden = false; $('fiSeek').max = isFinite(media.duration) ? media.duration : 1; $('fiDur').textContent = fmtS(media.duration); };
  $('next1').disabled = false;
}
$('file').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  // the same song picked again keeps its lines; a different song starts clean
  if (!(f.name === S.fileName && f.size === S.fileSize)) S.items = [];
  S.fileSize = f.size; outBlob = null; outFile = null;
  setMedia(f, f.name); save();
  // keep a copy for next time only after the song is ready to play, so saving doesn't slow the first load
  media.addEventListener('canplay', () => setTimeout(() => DB.set('media', f), 500), { once: true });
  e.target.value = '';
});
$('next1').addEventListener('click', () => go(2));
$('fiPlay').addEventListener('click', () => { if (media.paused) { if (media.ended) media.currentTime = 0; playMedia(); } else media.pause(); });
$('fiSeek').addEventListener('input', e => { media.currentTime = +e.target.value; });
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
for (const [id, key] of [['inName', 'name'], ['inArtist', 'artist'], ['inDesigner', 'designer']]) $(id).addEventListener('input', e => { S[key] = e.target.value; if (key === 'designer') { try { localStorage.setItem('designer', e.target.value); } catch (_) { } } save(); });
$('next3').addEventListener('click', () => { for (const [id, ok] of [['inName', S.name.trim()], ['inArtist', S.artist.trim()], ['inDesigner', S.designer.trim()]]) if (!ok) { $(id).focus(); $(id).style.borderColor = '#e66'; setTimeout(() => $(id).style.borderColor = '', 2500); return; } go(4); });

/* ---------- step 4: add a line at each verse ---------- */
const fmt = s => !isFinite(s) ? '--:--' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
const fmtS = s => !isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const svgPlay = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const svgDel = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
function renderLines() {
  $('lines').innerHTML = S.items.map((it, i) => `<li data-i="${i}"><button class="tm ib" data-a="play" style="width:auto;padding:0 8px" aria-label="شغّل من السطر ده">${svgPlay}${fmt(it.start)}</button><span class="tx" data-a="edit" role="button" tabindex="0"></span><span class="ctl"><button class="ib" data-a="minus" aria-label="قدّم السطر شوية">−</button><button class="ib" data-a="plus" aria-label="أخّر السطر شوية">+</button><button class="ib del" data-a="del" aria-label="امسح السطر">${svgDel}</button></span></li>`).join('');
  [...$('lines').children].forEach((li, i) => li.querySelector('.tx').textContent = S.items[i].text);
  $('next4').disabled = !S.items.length;
}
let edit = null; // {i} editing existing, or {t} new line at time t
let resumeAfter = false;
function openEditor(state) {
  resumeAfter = !media.paused; media.pause();
  edit = state; $('editor').hidden = false; $('addLine').hidden = true;
  $('edLabel').textContent = state.i != null ? 'عدّل كلام السطر' : 'كلام السطر الجديد (عند ' + fmt(state.t) + ')';
  $('edText').value = state.i != null ? S.items[state.i].text : '';
  $('edText').focus();
  setTimeout(() => $('editor').scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
}
function closeEditor(resume) {
  if (!edit && $('editor').hidden) return;
  edit = null; $('editor').hidden = true; $('addLine').hidden = false; $('edText').blur();
  if (resume && resumeAfter) playMedia();
  resumeAfter = false;
}
function saveEditor() {
  if (!edit) return;
  const text = $('edText').value.trim();
  if (!text) { $('edText').focus(); $('edText').style.borderColor = '#e66'; setTimeout(() => $('edText').style.borderColor = '', 2000); return; }
  let it;
  if (edit.i != null) { it = S.items[edit.i]; it.text = text; }
  else { it = { text, start: edit.t, end: edit.t + 6 }; S.items.push(it); }
  fixEnds(); save(); renderLines();
  const li = $('lines').children[S.items.indexOf(it)]; if (li) { li.classList.add('flash'); li.scrollIntoView({ block: 'nearest' }); }
  $('syncMsg').className = 'okline'; $('syncMsg').textContent = '✓ اتحفظ. عدد الأسطر: ' + AR(S.items.length);
  closeEditor(true);
}
$('addLine').addEventListener('click', () => { if (!S.hasMedia) return; openEditor({ t: Math.max(0, media.currentTime - .15) }); });
$('edSave').addEventListener('click', saveEditor);
$('edCancel').addEventListener('click', () => closeEditor(true));
$('edText').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveEditor(); } });
let delArm = -1, delT;
$('lines').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const i = +b.closest('li').dataset.i, it = S.items[i]; if (!it) return;
  const a = b.dataset.a;
  if (a === 'play') { media.currentTime = Math.max(0, it.start - .5); playMedia(); return; }
  if (a === 'edit') { openEditor({ i }); return; }
  if (a === 'del') {
    if (delArm !== i) { delArm = i; b.classList.add('sure'); clearTimeout(delT); delT = setTimeout(() => { delArm = -1; b.classList.remove('sure'); }, 3000); return; }
    delArm = -1; S.items.splice(i, 1); fixEnds(); save(); renderLines(); return;
  }
  it.start = Math.max(0, it.start + (a === 'plus' ? .2 : -.2)); fixEnds(); save(); renderLines();
});
$('playPause').addEventListener('click', () => { if (media.paused) { if (media.ended) media.currentTime = 0; playMedia(); } else media.pause(); });
$('back5').addEventListener('click', () => { media.currentTime = Math.max(0, media.currentTime - 5); });
$('seek').addEventListener('input', e => { media.currentTime = +e.target.value; });
media.addEventListener('play', () => { $('fiPlay').textContent = '⏸ إيقاف'; $('playPause').textContent = 'إيقاف'; $('pvPlay').textContent = 'إيقاف المعاينة'; });
media.addEventListener('pause', () => { $('fiPlay').textContent = '▶ اسمع الأغنية'; $('playPause').textContent = 'تشغيل الأغنية'; $('pvPlay').textContent = 'تشغيل المعاينة'; });
media.addEventListener('durationchange', () => { $('seek').max = isFinite(media.duration) ? media.duration : 1; $('tDur').textContent = fmtS(media.duration); if (S.items.length) fixEnds(); });
$('next4').addEventListener('click', () => go(5));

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
  const list = ['video/mp4;codecs="avc1.42E01E,mp4a.40.2"', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=h264,aac', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return list.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
}
let outBlob = null, outName = '', outSig = '';
const sig = () => JSON.stringify([S.tpl, S.name, S.artist, S.designer, S.items, $('hdQ').checked, S.fileName, S.fileSize]);
const FPS = 24;
const QUAL = { fast: { w: 720, h: 1280, br: 1.4e6 }, hd: { w: 1080, h: 1920, br: 1.8e6 } };
let fastJob = null, fastWhy = ''; // {cancel:false} while the fast export runs
function exportUI(on) {
  $('expBox').hidden = !on; $('exportBtn').disabled = on; if (on) { $('doneBox').hidden = true; $('expProg').value = 0; }
}
/* look inside the finished file: is there sound, and is it AAC (the kind TikTok reads everywhere)? */
async function checkOutput(blob) {
  const mt = blob.type || '';
  if (!/mp4/.test(mt)) return { ok: false, why: 'webm' };
  try {
    const f = MP4Box.createFile(); let info = null; f.onReady = i => { info = i; };
    for (let pos = 0; pos < blob.size && !info;) {
      const end = Math.min(blob.size, pos + (1 << 20)); const ab = await blob.slice(pos, end).arrayBuffer(); ab.fileStart = pos;
      const nx = f.appendBuffer(ab); pos = typeof nx === 'number' && nx > pos ? nx : end;
    }
    if (!info) return { ok: true };
    const a = (info.audioTracks || [])[0];
    if (!a) return { ok: false, why: 'nosound' };
    if (!/^mp4a/.test(a.codec)) return { ok: false, why: 'codec', codec: a.codec };
    return { ok: true };
  } catch (e) { return { ok: true }; }
}
function finishExport(blob) {
  outBlob = blob; outSig = sig();
  $('doneWarn').hidden = true;
  checkOutput(blob).then(r => {
    if (r.ok || outBlob !== blob) return;
    $('doneWarn').hidden = false;
    $('doneWarn').textContent = r.why === 'nosound' ? '⚠️ الفيديو طلع بدون صوت. صدّره تاني، ولو اتكرر جرّب Chrome أو جوال تاني.'
      : '⚠️ جوالك طلّع الصوت بصيغة (' + (r.codec || 'WebM') + ') وتيك توك ممكن ما يقراها فيطلع الفيديو بدون صوت. الأحسن تصدّر من جوال تاني أو تحدّث المتصفح.';
  });
  const mt = (blob.type || 'video/mp4').split(';')[0], ext = mt.includes('mp4') ? 'mp4' : 'webm';
  outName = ((S.name || 'اغنية').replace(/[\\/:*?"<>|]/g, '').trim() || 'اغنية') + ' - قالب ' + (S.tpl + 1) + '.' + ext;
  outFile = new File([blob], outName, { type: mt });
  const canShare = !!(navigator.canShare && (() => { try { return navigator.canShare({ files: [outFile] }); } catch (e) { return false; } })());
  $('doneBox').hidden = false; $('doneMsg').textContent = `✓ الفيديو جاهز (${ext.toUpperCase()}، ${(blob.size / 1048576).toFixed(0)} ميجا)`;
  $('shareBtn').hidden = !canShare;
  $('dlBtn').classList.toggle('alt', canShare);
  $('saveHint').hidden = !canShare;
  $('ttBtn').hidden = !canShare; $('capBox').hidden = false; $('capText').textContent = caption(); $('ttHint').hidden = true;
}
let outFile = null;
const tag = t => '#' + String(t || '').trim().replace(/[^\p{L}\p{N}\s_]/gu, '').trim().replace(/\s+/g, '_');
function caption() { const a = [S.name && tag(S.name), '#وقاص_هارون'].filter(x => x && x.length > 1); return [...new Set(a)].join(' '); }
function copyText(t) {
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).catch(() => legacyCopy(t)); return; } } catch (e) { }
  legacyCopy(t);
}
function legacyCopy(t) { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { } ta.remove(); }
const fmtEta = s => !isFinite(s) ? '' : s < 60 ? `باقي حوالي ${AR(Math.max(1, Math.round(s)))} ثانية` : `باقي حوالي ${AR(Math.round(s / 60))} دقيقة`;
$('exportBtn').addEventListener('click', async () => {
  if (recording || fastJob) return;
  const T = TPL[S.tpl];
  // the sound route for the real-time fallback is only made when that fallback is certain or already made:
  // routing the song through it for nothing can leave the preview silent on some iPhones
  try { if (!window.VideoEncoder || AC) { audioGraph(); AC.resume().catch(() => { }); } } catch (e) { }
  exportUI(true); $('expMsg').textContent = 'بيجهّز…';
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { }
  await E.loadImage(T); await document.fonts.ready;
  media.pause();
  if (!isFinite(media.duration)) await new Promise(r => { media.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 5000); });
  const dur = media.duration, q = $('hdQ').checked ? QUAL.hd : QUAL.fast;
  // 1) fast path: draw frames as fast as possible and encode with the phone's video encoder
  if (window.FastExport && isFinite(dur) && dur > 0) {
    const job = fastJob = { cancel: false };
    try {
      const st = { name: S.name, artist: S.artist, designer: S.designer, lines: scriptLines() };
      const blob = await FastExport.run({
        duration: dur, blob: mediaBlob, fps: FPS, bitrate: q.br, width: q.w, height: q.h,
        draw: (c2, t) => E.render(c2, T, st, t),
        preview: c2 => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c2, 0, 0, cv.width, cv.height); },
        isCancelled: () => job.cancel,
        onProgress: (p, eta) => { $('expProg').value = p; $('expMsg').textContent = `تصدير سريع: ${AR(Math.round(p * 100))}٪ ${fmtEta(eta)}`; },
      });
      fastJob = null; try { lock && lock.release(); } catch (e) { }
      exportUI(false);
      if (blob) finishExport(blob);
      else if (job.hiddenStop) { $('expBox').hidden = false; $('expProg').value = 0; $('expMsg').textContent = 'التصدير وقف لما خرجت من الصفحة أو قفلت الشاشة. اضغط «تصدير الفيديو» تاني وخلّي الصفحة مفتوحة.'; }
      return;
    } catch (e) {
      fastJob = null;
      if (job.cancel) { exportUI(false); try { lock && lock.release(); } catch (_) { } return; }
      console.warn('fast export failed, using real-time', e);
      fastWhy = String(e && e.message || e).slice(0, 80);
    }
  }
  // 2) fallback: record the canvas and the sound while the song plays once
  try { if (!AC) audioGraph(); AC.resume().catch(() => { }); } catch (e) { }
  if (!window.MediaRecorder || !cv.captureStream || !recDest) { $('expMsg').textContent = 'المتصفح ده ما بيدعم التصدير. حدّث الجوال أو جرّب Chrome.'; $('exportBtn').disabled = false; return; }
  const type = pickType();
  cv.width = q.w; cv.height = q.h;
  const stream = new MediaStream([...cv.captureStream(FPS).getVideoTracks(), ...recDest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: q.br, audioBitsPerSecond: 160e3 } : { videoBitsPerSecond: q.br });
  const chunks = []; rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  recording = rec; $('expMsg').textContent = 'الطريقة السريعة ما اشتغلت في جوالك' + (fastWhy ? ' (' + fastWhy + ')' : '') + '، فبيصدّر بالطريقة العادية مع تشغيل الأغنية… خلّي الشاشة مفتوحة';
  rec.onstop = () => {
    try { lock && lock.release(); } catch (e) { }
    const cancelled = rec._cancel; recording = null; exportUI(false); cv.width = 720; cv.height = 1280;
    if (cancelled || !chunks.length) return;
    finishExport(new Blob(chunks, { type: (rec.mimeType || type || 'video/webm').split(';')[0] }));
  };
  if (media.currentTime > 0) await new Promise(r => { media.addEventListener('seeked', r, { once: true }); media.currentTime = 0; setTimeout(r, 2000); });
  rec.start(1000);
  // if no sound reaches the recorder in the first seconds, stop instead of making a silent video
  try {
    const an = AC.createAnalyser(); an.fftSize = 2048; srcNode.connect(an); const buf = new Float32Array(an.fftSize); let heard = 0, checks = 0;
    const iv = setInterval(() => {
      if (recording !== rec) { clearInterval(iv); try { srcNode.disconnect(an); } catch (e) { } return; }
      if (media.paused) return;
      an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v));
      if (m > 1e-3) heard++; checks++;
      if (heard) { clearInterval(iv); try { srcNode.disconnect(an); } catch (e) { } return; }
      if (checks >= 16 && AC.state !== 'running') AC.resume().catch(() => { });
      if (checks >= 24) { clearInterval(iv); rec._cancel = true; media.pause(); rec.stop(); setTimeout(() => { $('expBox').hidden = false; $('expProg').value = 0; $('expMsg').textContent = 'الصوت ما وصل للتسجيل في جوالك، فوقّفت التصدير عشان ما يطلع فيديو بدون صوت. اقفل التطبيق وافتحه تاني وجرّب، ولو اتكرر جرّب Chrome.'; }, 60); }
    }, 250);
  } catch (e) { }
  media.onended = () => { if (recording === rec) setTimeout(() => rec.state !== 'inactive' && rec.stop(), 300); };
  try { await playMedia(); } catch (e) { rec._cancel = true; rec.stop(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && fastJob) { fastJob.cancel = true; fastJob.hiddenStop = true; } if (document.hidden && recording) { $('expMsg').textContent = 'رجعت؟ الفيديو اتوقف لما قفلت الشاشة. ابدأ التصدير من جديد.'; recording._cancel = true; media.pause(); recording.stop(); setTimeout(() => { $('expBox').hidden = false; }, 50); } });
$('expCancel').addEventListener('click', () => { if (fastJob) fastJob.cancel = true; if (recording) { recording._cancel = true; media.pause(); recording.stop(); } });
$('dlBtn').addEventListener('click', async () => {
  if (!outBlob) return;
  if (DL) { try { await DL.save({ filename: outName, data: outBlob }); return; } catch (e) { if (e && /declin|cancel|abort/i.test(e.code + ' ' + e.message)) return; } }
  const u = URL.createObjectURL(outBlob), a = document.createElement('a'); a.href = u; a.download = outName; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120000);
});
$('ttBtn').addEventListener('click', async () => {
  if (!outFile) return;
  copyText(caption()); $('ttHint').hidden = false;
  // video only: with extra text attached, TikTok doesn't show up in the iPhone share list
  try { await navigator.share({ files: [outFile] }); }
  catch (e) { if (e && e.name !== 'AbortError') $('doneMsg').textContent = 'ما قدرت أفتح القائمة. اضغط «حفظ في الصور» وبعدين افتح تيك توك واختار الفيديو.'; }
});
$('capCopy').addEventListener('click', () => { copyText(caption()); $('capCopy').textContent = 'اتنسخ ✓'; setTimeout(() => $('capCopy').textContent = 'نسخ', 2000); });
$('shareBtn').addEventListener('click', async () => { if (!outFile) return; try { await navigator.share({ files: [outFile] }); } catch (e) { if (e && e.name !== 'AbortError') { $('doneMsg').textContent = 'ما قدرت أفتح الحفظ. استخدم زر التنزيل.'; } } });

let DL = null;
try { window.claude?.use?.('downloads').then(d => { DL = d; }, () => { }); } catch (e) { }

/* ---------- drawing loop ---------- */
let demoT0 = performance.now();
let lastDraw = 0;
function frame(now) {
  requestAnimationFrame(frame);
  // the preview doesn't need more than 30 pictures a second (saves battery); a paused preview only 4
  const idle = S.step === 5 && media.paused && !recording;
  if (now - lastDraw < (idle ? 250 : 32)) return;
  lastDraw = now;
  const T = TPL[S.tpl];
  if (S.step === 2) E.render(ctx, T, demoState((now - demoT0) / 1000), (now - demoT0) / 1000);
  else if (S.step === 5 && !fastJob) {
    const t = media.currentTime || 0, st = { name: S.name, artist: S.artist, designer: S.designer, lines: scriptLines() };
    E.render(ctx, T, st, recording || !media.paused ? t : t);
  }
  if (S.step === 1 && !$('fiPlayer').hidden) { $('fiNow').textContent = fmtS(media.currentTime); if (document.activeElement !== $('fiSeek')) $('fiSeek').value = media.currentTime; }
  if (S.step === 4) {
    const t = media.currentTime, L = scriptLines(); let cur = -1;
    L.forEach((l, i) => { if (t >= l.start && t < l.end + .6) cur = i; });
    $('nowLine').textContent = cur >= 0 ? L[cur].text : '';
    $('tNow').textContent = fmt(t); if (document.activeElement !== $('seek')) $('seek').value = t;
    [...$('lines').children].forEach((li, i) => li.classList.toggle('now', i === cur));
  }
  if (recording) $('expProg').value = media.duration ? media.currentTime / media.duration : 0;
}

/* ---------- start: restore the draft ---------- */
(async () => {
  const d = await DB.get('draft');
  if (d) Object.assign(S, d, { hasMedia: false });
  const m = await DB.get('media');
  if (m) setMedia(m, S.fileName);
  if (!Array.isArray(S.items)) S.items = [];
  delete S.lyrics; delete S.times;
  if (!S.designer) { try { S.designer = localStorage.getItem('designer') || ''; } catch (e) { } }
  if (typeof S.designer !== 'string') S.designer = '';
  $('inName').value = S.name; $('inArtist').value = S.artist; $('inDesigner').value = S.designer;
  E.loadImage(TPL[S.tpl]);
  await document.fonts.load('700 40px Mateen'); await document.fonts.load('400 40px Thuluth'); await document.fonts.load('700 40px Amiri'); await document.fonts.load('700 40px Cairo');
  go(S.hasMedia ? Math.min(S.step || 1, 5) : 1);
  window.__ready = true;
  requestAnimationFrame(frame);
})();
window.__S = S; window.__go = go;

/* ---------- updates reach everyone by themselves ----------
   The page checks the published version number; when a newer one is up it reloads itself
   (the project is saved in the phone, so nothing is lost). Never in the middle of an export or while typing a line. */
const APP_V = 25;
let updWaiting = false;
async function checkUpdate() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
    const v = (await r.json()).v;
    if (v > APP_V) { updWaiting = v; tryReload(); }
  } catch (e) { }
}
function tryReload() {
  if (!updWaiting) return;
  const busy = recording || fastJob || !$('editor').hidden || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) || !media.paused;
  if (busy) { setTimeout(tryReload, 5000); return; }
  // a fresh address makes the server hand over the new page straight away
  let n = 0; try { n = +sessionStorage.getItem('upd' + updWaiting) || 0; sessionStorage.setItem('upd' + updWaiting, n + 1); } catch (e) { }
  if (n >= 3) return; // never loop
  const go2 = () => location.replace(location.pathname + '?v=' + updWaiting + '.' + Date.now().toString(36));
  clearTimeout(saveT); DB.set('draft', JSON.parse(JSON.stringify(S))).then(go2, go2);
}
if (!/claudeusercontent|claude\.ai/.test(location.host)) {
  setTimeout(checkUpdate, 3000);
  setInterval(checkUpdate, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
}

/* ---------- home-screen icon ---------- */
try { if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claudeusercontent|claude\.ai/.test(location.host)) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }
(function () {
  const ua = navigator.userAgent, standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  if (standalone) return; // opened from the icon already
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /FBAN|FBAV|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|WhatsApp/i.test(ua);
  const how = $('instHow'), here = location.host + location.pathname, android = /Android/i.test(ua);
  $('instBtn').hidden = false;
  let deferred = null, triedChrome = false;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { $('instBtn').hidden = true; $('instHow').hidden = true; });
  $('instBtn').addEventListener('click', async () => {
    if (deferred) { // Android Chrome: the phone's own "add" dialog
      deferred.prompt();
      try { const r = await deferred.userChoice; if (r && r.outcome === 'accepted') $('instBtn').hidden = true; } catch (e) { }
      deferred = null; return;
    }
    if (android && !triedChrome) { triedChrome = true; location.href = 'intent://' + here + '#Intent;scheme=https;package=com.android.chrome;end'; return; } // from WhatsApp: reopen in Chrome, where the button works
    how.hidden = false;
    how.textContent = android ? 'اضغط ⋮ فوق في Chrome واختار «إضافة إلى الشاشة الرئيسية».' : ios ? 'الآيفون ما بيسمح لأي موقع يضيف أيقونة من زر. اضغط زر المشاركة ⬆️ في Safari واختار «إضافة إلى الشاشة الرئيسية».' : 'من قائمة المتصفح اختار «تثبيت».';
  });
})();
}
