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
    const tr = (info.audioTracks || [])[0];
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
  async function run(opts) {
    const { draw, duration, blob, fps = 30, bitrate = 2.5e6, onProgress, isCancelled, width, height, preview } = opts;
    if (!window.VideoEncoder || !window.VideoFrame || !window.Mp4Muxer) throw new Error('no webcodecs');
    const W = width, H = height;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const cx = canvas.getContext('2d');
    const cfg = await pickVideoConfig(W, H, fps, bitrate);
    if (!cfg) throw new Error('no h264 encoder');
    const audio = await demuxAudio(blob);
    const target = new Mp4Muxer.ArrayBufferTarget();
    const muxer = new Mp4Muxer.Muxer({
      target, fastStart: 'in-memory',
      video: { codec: 'avc', width: W, height: H, frameRate: fps },
      audio: { codec: 'aac', numberOfChannels: audio.channels, sampleRate: audio.sampleRate },
    });
    let encErr = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { encErr = e; } });
    enc.configure(cfg);
    const aMeta = { decoderConfig: { codec: audio.codec, numberOfChannels: audio.channels, sampleRate: audio.sampleRate, description: audio.asc } };
    const total = Math.max(1, Math.ceil(duration * fps)), gop = fps * 2, us = 1e6 / fps;
    let ai = 0; const t0 = performance.now();
    for (let i = 0; i < total; i++) {
      if (isCancelled && isCancelled()) { try { enc.close(); } catch (e) { } return null; }
      if (encErr) throw encErr;
      const t = i / fps;
      draw(cx, t);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * us), duration: Math.round(us) });
      enc.encode(frame, { keyFrame: i % gop === 0 });
      frame.close();
      // audio up to this moment, interleaved for a tidy file
      while (ai < audio.samples.length && audio.samples[ai].ts <= (i + 1) * us) { const s = audio.samples[ai++]; muxer.addAudioChunkRaw(s.data, 'key', s.ts, s.dur, ai === 1 ? aMeta : undefined); }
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
    while (ai < audio.samples.length) { const s = audio.samples[ai++]; if (s.ts > duration * 1e6 + 1e5) break; muxer.addAudioChunkRaw(s.data, 'key', s.ts, s.dur, ai === 1 ? aMeta : undefined); }
    muxer.finalize();
    onProgress && onProgress(1, 0);
    return new Blob([target.buffer], { type: 'video/mp4' });
  }

  window.FastExport = { run, demuxAudio, pickVideoConfig };
})();
