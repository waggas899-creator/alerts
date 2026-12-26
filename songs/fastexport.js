/* Fast export: draws each frame of the video as fast as the phone can (not in real time),
   encodes it with the phone's hardware video encoder, and copies the song's original AAC sound
   into the MP4 without re-encoding it. Falls back to the real-time recorder when the browser can't. */
'use strict';
(function () {
  const readRange = async (blob, a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());

  /* Read only the index (moov) of the song file, then fetch just the audio bytes. */
  async function demuxAudio(blob) {
    const MB = window.MP4Box; if (!MB) throw new Error('no mp4box');
    const file = MB.createFile();
    let info = null, err = null;
    file.onReady = i => { info = i; };
    file.onError = e => { err = e; };
    let pos = 0, guard = 0;
    while (!info && !err && pos < blob.size && guard++ < 4000) {
      const end = Math.min(blob.size, pos + (1 << 20));
      const ab = (await readRange(blob, pos, end)).buffer;
      ab.fileStart = pos;
      const next = file.appendBuffer(ab);
      pos = typeof next === 'number' && next > pos ? next : end;
    }
    if (!info) { try { file.flush(); } catch (e) { } }
    if (err) throw new Error('demux: ' + err);
    if (!info) throw new Error('demux: no index');
    // iPhones can store a spatial-audio track first and a normal AAC one next: take the AAC stereo/mono one
    const ats = info.audioTracks || [], tr = ats.find(t => /^mp4a\.40\.2/.test(t.codec) && (t.audio ? t.audio.channel_count <= 2 : true)) || ats.find(t => /^mp4a/.test(t.codec)) || ats[0];
    if (!tr) throw new Error('no audio track');
    if (!/^mp4a\.40\./.test(tr.codec)) throw new Error('audio is ' + tr.codec);
    const trak = file.getTrackById(tr.id);
    const entry = trak.mdia.minf.stbl.stsd.entries[0];
    const asc = findAsc(entry);
    if (!asc || !asc.length) throw new Error('no audio config');
    let ss = trak.samples || [];
    const covered = ss.length ? (ss[ss.length - 1].cts + ss[ss.length - 1].duration) / (ss[0].timescale || tr.timescale) : 0;
    const full = (info.duration && info.timescale) ? info.duration / info.timescale : 0;
    let out;
    if (info.isFragmented || !ss.length || (full && covered < full * .9)) out = await extractAll(blob, file, tr.id);
    else out = await readSamples(blob, ss, ss[0].timescale || tr.timescale);
    if (!out.length) throw new Error('no audio samples');
    const ch = entry.channel_count || tr.audio && tr.audio.channel_count || 2;
    const sr = entry.samplerate || tr.audio && tr.audio.sample_rate || 44100;
    return { codec: tr.codec, asc: new Uint8Array(asc), channels: ch, sampleRate: sr, samples: out };
  }


  /* the AAC setup bytes live in an esds box, directly in the sample entry (mp4) or inside a wave box (mov) */
  function findAsc(entry) {
    const seen = new Set();
    function walk(o, d) {
      if (!o || typeof o !== 'object' || seen.has(o) || d > 8) return null; seen.add(o);
      if (o.type === 'esds' || o.esd) { try { const e = o.esd || o; const dsi = findDsi(e); if (dsi) return dsi; } catch (_) { } }
      for (const k of ['esds', 'wave', 'boxes', 'entries']) { const v = o[k]; if (v) { const r = Array.isArray(v) ? v.map(x => walk(x, d + 1)).find(Boolean) : walk(v, d + 1); if (r) return r; } }
      return null;
    }
    return walk(entry, 0);
  }
  function findDsi(d) {
    if (!d) return null;
    if (d.tag === 5 && d.data && d.data.length) return d.data;
    for (const c of d.descs || []) { const r = findDsi(c); if (r) return r; }
    return null;
  }
  async function readSamples(blob, ss, ts) {
    const t0 = ss[0].cts, out = [];
    let i = 0;
    while (i < ss.length) {
      let j = i, end = ss[i].offset + ss[i].size;
      while (j + 1 < ss.length && ss[j + 1].offset === end && end - ss[i].offset < (4 << 20)) { j++; end += ss[j].size; }
      const buf = await readRange(blob, ss[i].offset, end);
      for (let k = i; k <= j; k++) { const s = ss[k], off = s.offset - ss[i].offset; out.push({ data: buf.subarray(off, off + s.size), ts: Math.max(0, (s.cts - t0) / ts * 1e6), dur: s.duration / ts * 1e6 }); }
      i = j + 1;
    }
    return out;
  }
  /* fragmented files (e.g. made by a screen recorder): let mp4box walk the whole file and hand over the audio */
  async function extractAll(blob, file0, id) {
    const MB = window.MP4Box, file = MB.createFile(), out = []; let t0 = null;
    file.onReady = info => { file.setExtractionOptions(id, null, { nbSamples: 500 }); file.start(); };
    file.onSamples = (tid, u, ss) => { for (const s of ss) { if (t0 == null) t0 = s.cts; out.push({ data: new Uint8Array(s.data), ts: Math.max(0, (s.cts - t0) / s.timescale * 1e6), dur: s.duration / s.timescale * 1e6 }); } file.releaseUsedSamples(tid, ss[ss.length - 1].number + 1); };
    for (let pos = 0; pos < blob.size;) { const end = Math.min(blob.size, pos + (2 << 20)); const ab = (await readRange(blob, pos, end)).buffer; ab.fileStart = pos; file.appendBuffer(ab); pos = end; }
    file.flush();
    return out;
  }

  async function pickVideoConfig(w, h, fps, bitrate) {
    if (!window.VideoEncoder) return null;
    const full = { width: w, height: h, framerate: fps, bitrate, bitrateMode: 'variable', avc: { format: 'avc' }, latencyMode: 'quality' };
    const lean = { width: w, height: h, framerate: fps, bitrate, avc: { format: 'avc' } };
    const bare = { width: w, height: h, bitrate };
    const codecs = h > 1300 ? ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.640032', 'avc1.42e032'] : ['avc1.64001f', 'avc1.4d001f', 'avc1.42e01f', 'avc1.640028', 'avc1.42e028'];
    for (const base of [full, lean, bare])
      for (const codec of codecs)
        for (const hw of ['prefer-hardware', undefined]) {
          const c = { ...base, codec }; if (hw) c.hardwareAcceleration = hw;
          try { const r = await VideoEncoder.isConfigSupported(c); if (r && r.supported) return { ...c, ...(r.config || {}) }; } catch (e) { }
        }
    return null;
  }

  /* opts: {canvas, draw(t), duration, blob, fps, bitrate, onProgress(p, eta), isCancelled()} */
  /* AAC setup bytes → object type, sample rate and channels (so the file says exactly what the sound is) */
  function parseAsc(asc) {
    try {
      let bit = 0; const rd = n => { let v = 0; for (let i = 0; i < n; i++) { v = (v << 1) | ((asc[bit >> 3] >> (7 - (bit & 7))) & 1); bit++; } return v; };
      let aot = rd(5); if (aot === 31) aot = 32 + rd(6);
      const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
      const fi = rd(4), sr = fi === 15 ? rd(24) : RATES[fi];
      const ch = rd(4);
      return { aot, sr, ch };
    } catch (e) { return null; }
  }

  /* Sound that isn't plain AAC (Opus, MP3, HE-AAC…): decode it and encode it again as AAC
     (or Opus when the phone has no AAC encoder). */
  async function encodeAudio(blob, duration) {
    if (!window.AudioEncoder || !window.AudioData) throw new Error('no audio encoder');
    const buf = await blob.arrayBuffer();
    const C = window.AudioContext || window.webkitAudioContext;
    const ac = new C();
    let ab;
    try { ab = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }); }
    finally { try { ac.close(); } catch (e) { } }
    const ch = Math.min(2, ab.numberOfChannels);
    let cfg = null, codec = 'aac';
    for (const [c, sr, k] of [['mp4a.40.2', ab.sampleRate, 'aac'], ['mp4a.40.2', 48000, 'aac'], ['mp4a.40.2', 44100, 'aac'], ['opus', 48000, 'opus']]) {
      const t = { codec: c, sampleRate: sr, numberOfChannels: ch, bitrate: 160000 };
      try { const r = await AudioEncoder.isConfigSupported(t); if (r && r.supported) { cfg = t; codec = k; break; } } catch (e) { }
    }
    if (!cfg) throw new Error('no aac/opus encoder');
    let pcm = [...Array(ch)].map((_, i) => ab.getChannelData(i)), rate = ab.sampleRate;
    if (cfg.sampleRate !== rate) { // resample once with the browser
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const oc = new O(ch, Math.ceil(ab.duration * cfg.sampleRate), cfg.sampleRate);
      const src = oc.createBufferSource(); src.buffer = ab; src.connect(oc.destination); src.start();
      const rb = await oc.startRendering(); pcm = [...Array(ch)].map((_, i) => rb.getChannelData(i)); rate = cfg.sampleRate;
    }
    const out = []; let meta = null, err = null;
    const enc = new AudioEncoder({ output: (chunk, m) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); out.push({ data: d, ts: chunk.timestamp, dur: chunk.duration || 0, type: chunk.type }); if (m && m.decoderConfig && !meta) meta = m.decoderConfig; }, error: e => { err = e; } });
    enc.configure(cfg);
    const N = Math.min(pcm[0].length, Math.ceil((duration + .2) * rate)), step = 4096;
    for (let i = 0; i < N; i += step) {
      const n = Math.min(step, N - i), planar = new Float32Array(n * ch);
      for (let c = 0; c < ch; c++) planar.set(pcm[c].subarray(i, i + n), c * n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(i / rate * 1e6), data: planar });
      enc.encode(ad); ad.close();
      if (enc.encodeQueueSize > 20) await new Promise(r => setTimeout(r, 0));
      if (err) throw err;
    }
    await enc.flush(); enc.close();
    if (err) throw err;
    if (!out.length) throw new Error('audio encode empty');
    const t0 = out[0].ts; out.forEach(o => { o.ts = Math.max(0, o.ts - t0); });
    return { mux: codec, codec: cfg.codec, channels: ch, sampleRate: rate, samples: out, meta: meta || { codec: cfg.codec, numberOfChannels: ch, sampleRate: rate } };
  }

  async function getAudio(blob, duration) {
    try {
      const a = await demuxAudio(blob), info = parseAsc(a.asc);
      // plain AAC-LC is copied as it is (fast, no quality loss); HE-AAC and odd setups are re-encoded
      if (info && info.aot === 2 && info.sr && info.ch >= 1 && info.ch <= 2) {
        return { mux: 'aac', codec: 'mp4a.40.2', channels: info.ch, sampleRate: info.sr, samples: a.samples, meta: { codec: 'mp4a.40.2', numberOfChannels: info.ch, sampleRate: info.sr, description: a.asc } };
      }
    } catch (e) { }
    return encodeAudio(blob, duration);
  }

  /* opts: {draw(ctx,t), duration, blob, fps, bitrate, width, height, onProgress(p, eta), isCancelled(), preview(canvas)} */
  async function run(opts) {
    const { draw, duration, blob, fps = 30, bitrate = 2.5e6, onProgress, isCancelled, width, height, preview } = opts;
    if (!window.VideoEncoder || !window.VideoFrame || !window.Mp4Muxer) throw new Error('no webcodecs');
    const W = width, H = height;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const cx = canvas.getContext('2d');
    const cfg = await pickVideoConfig(W, H, fps, bitrate);
    if (!cfg) throw new Error('no h264 encoder');
    const audio = await getAudio(blob, duration);
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({
      target, fastStart: 'in-memory',
      video: { codec: 'avc', width: W, height: H, frameRate: fps },
      audio: { codec: audio.mux, numberOfChannels: audio.channels, sampleRate: audio.sampleRate },
    });
    let encErr = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { encErr = e; } });
    enc.configure(cfg);
    const aMeta = { decoderConfig: audio.meta };
    const total = Math.max(1, Math.ceil(duration * fps)), gop = fps * 2, us = 1e6 / fps;
    let ai = 0; const t0 = performance.now();
    const addA = s => muxer.addAudioChunkRaw(s.data, 'key', s.ts, s.dur, ai === 1 ? aMeta : undefined);
    for (let i = 0; i < total; i++) {
      if (isCancelled && isCancelled()) { try { enc.close(); } catch (e) { } return null; }
      if (encErr) throw encErr;
      const t = i / fps;
      draw(cx, t);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * us), duration: Math.round(us) });
      enc.encode(frame, { keyFrame: i % gop === 0 });
      frame.close();
      // audio up to this moment, interleaved for a tidy file
      while (ai < audio.samples.length && audio.samples[ai].ts <= (i + 1) * us) { ai++; addA(audio.samples[ai - 1]); }
      while (enc.encodeQueueSize > 6) await new Promise(r => { let done = false; const f = () => { if (!done) { done = true; r(); } }; enc.addEventListener ? enc.addEventListener('dequeue', f, { once: true }) : 0; setTimeout(f, 30); });
      if (i % 25 === 0) {
        if (preview) try { preview(canvas); } catch (e) { }
        const p = i / total, el = (performance.now() - t0) / 1000;
        onProgress && onProgress(p, p > .02 ? el / p - el : NaN);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    await enc.flush(); enc.close();
    if (encErr) throw encErr;
    while (ai < audio.samples.length) { if (audio.samples[ai].ts > duration * 1e6 + 1e5) break; ai++; addA(audio.samples[ai - 1]); }
    if (!ai) throw new Error('no audio written');
    muxer.finalize();
    onProgress && onProgress(1, 0);
    const out = new Blob([target.buffer], { type: 'video/mp4' });
    out.audioCodec = audio.codec;
    return out;
  }

  window.FastExport = { run, demuxAudio, pickVideoConfig, parseAsc, getAudio };
})();
