/* Gapless playback for local music.

   A media element can't start the next song at the exact sample the last one ended on: the switch always leaves a
   short gap (loading, starting up), which breaks albums whose songs run into each other. So local songs are decoded
   into memory and played with Web Audio, and the next song is decoded while the current one plays and scheduled to
   start on the very sample the current one ends. Chromium's decoder already removes the silence MP3 and AAC encoders
   add at the start and end of a file, so a live album or a DJ mix plays straight through.

   HSGapless(el, opts) returns an object that behaves like the <audio> element it wraps (src, currentTime, duration,
   paused, play(), pause(), volume, events ...), so the rest of the app doesn't change. Very long files (and anything
   Web Audio can't decode) play through the element itself, routed into the same audio path.

   opts: durOf(url) -> seconds or null (from the tags), next() -> the url that plays after this one, or null,
         onBoundary(url, ctxTime) -> the next song starts at that AudioContext time (null: the planned start is off). */
(function (G) {
  const MAX_BUF_S = 15 * 60; // longer songs play through the element (a decoded song takes about 23 MB a minute)
  const MAX_UNKNOWN_BYTES = 40e6; // length unknown: decode files up to this size
  const PREP_S = 30; // the next song is decoded by this long before the current one ends, at the latest
  const EARLY_S = 8; // ... and normally from this far into the current song, so a slow disk or a big file never makes it late

  // A silent loop on a real element while Web Audio plays, so Windows media keys and the media overlay keep working
  function silentUrl() {
    const sr = 8000, n = sr * 10, b = new ArrayBuffer(44 + n), d = new DataView(b);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, sr, true); d.setUint32(28, sr, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true);
    for (let i = 0; i < n; i++) d.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }

  G.HSGapless = function HSGapless(el, opts) {
    opts = opts || {};
    const ev = new EventTarget();
    let ctx = null, vol = null, out = null, elSrc = null, keep = null;
    let volume = 1, muted = false, crossOrigin = null;
    // cur: the song that is loaded. mode 'buf' (decoded) or 'el' (the element plays it)
    let cur = { url: '', mode: null, buf: null, node: null, startCtx: 0, startOff: 0, pos: 0, ready: false, ended: false, seek: null, seq: 0, handoffAt: 0, error: null };
    let nxt = null; // { url, buf, job, node, when, timer }
    let paused = true, seq = 0, poll = null;

    // What happened lately, for Settings > Playback > Save playback report
    const log = [];
    const note = (m) => { log.push(new Date().toISOString().slice(11, 23) + ' ' + m); if (log.length > 200) log.shift(); };
    const short = (u) => { try { return decodeURIComponent(String(u)).replace(/^media:\/\/f\//, '').split(/[\\/]/).slice(-2).join('/'); } catch (e) { return String(u).slice(-60); } };
    const emit = (type) => { try { ev.dispatchEvent(new Event(type)); } catch (e) { console.error('gapless event', type, e); } };
    function ensureCtx() {
      if (ctx) return ctx;
      ctx = new AudioContext({ latencyHint: 'playback' });
      vol = ctx.createGain(); out = ctx.createGain();
      vol.connect(out); out.connect(ctx.destination);
      applyVol();
      return ctx;
    }
    function applyVol() { if (vol) vol.gain.setValueAtTime(muted ? 0 : volume, ctx.currentTime); }
    function keepAlive(on) {
      try {
        if (on) { if (!keep) { keep = new Audio(silentUrl()); keep.loop = true; } keep.play().catch(() => {}); }
        else if (keep) keep.pause();
      } catch (e) {}
    }
    // ---------- the element, for songs that aren't decoded ----------
    let elHooked = false;
    function elRoute() {
      ensureCtx();
      if (!elSrc) { el.volume = 1; elSrc = ctx.createMediaElementSource(el); elSrc.connect(vol); }
      if (!elHooked) {
        elHooked = true;
        for (const t of ['loadstart', 'durationchange', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough', 'playing', 'timeupdate', 'seeking', 'seeked', 'waiting', 'stalled'])
          el.addEventListener(t, () => { if (cur.mode === 'el') emit(t); });
        el.addEventListener('pause', () => { if (cur.mode !== 'el' || el.ended) return; paused = true; emit('pause'); });
        el.addEventListener('ended', () => { if (cur.mode !== 'el') return; if (nxt && nxt.node) { handoff(); elOff(); keepAlive(true); return; } cur.ended = true; paused = true; emit('ended'); });
        el.addEventListener('error', () => { if (cur.mode !== 'el' || !el.getAttribute('src')) return; cur.error = el.error; emit('error'); });
      }
    }
    function useEl(c) {
      if (c !== cur) return;
      elRoute();
      c.mode = 'el'; c.ready = true; c.buf = null;
      el.src = c.url;
      if (c.seek != null) { const t = c.seek; c.seek = null; el.addEventListener('loadedmetadata', () => { if (cur === c) el.currentTime = t; }, { once: true }); }
      if (!paused) { ctx.resume().catch(() => {}); el.play().catch(() => {}); if (!poll) poll = setInterval(tick, 250); }
    }
    function elOff() { if (el.getAttribute('src')) { el.pause(); el.removeAttribute('src'); try { el.load(); } catch (e) {} } }

    // ---------- decoding ----------
    async function decode(url) {
      ensureCtx();
      const dur = opts.durOf ? opts.durOf(url) : null;
      if (dur != null && dur > MAX_BUF_S) return null;
      const t0 = performance.now();
      let ab = null;
      const u8 = opts.read ? await opts.read(url) : null; // straight from disk, much faster than streaming it in
      if (u8 && u8.byteLength) ab = u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength ? u8.buffer : u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
      else { const r = await fetch(url); if (!r.ok) throw new Error('fetch ' + r.status); ab = await r.arrayBuffer(); }
      const t1 = performance.now(), mb = ab.byteLength / 1e6;
      if (dur == null && ab.byteLength > MAX_UNKNOWN_BYTES) { note('too big to decode, length unknown: ' + short(url)); return null; }
      const b = await ctx.decodeAudioData(ab);
      note(`decoded ${short(url)}: ${mb.toFixed(1)} MB read in ${Math.round(t1 - t0)} ms, decoded in ${Math.round(performance.now() - t1)} ms`);
      return b.duration > MAX_BUF_S ? null : b;
    }
    function load(c) {
      if (opts.direct && opts.direct(c.url)) { note('streams as it plays: ' + short(c.url)); useEl(c); return; }
      // already decoded as the next song (a click on Next, or the queue moving on)
      if (nxt && nxt.url === c.url && nxt.buf) { note('starts from the copy made ahead: ' + short(c.url)); const b = nxt.buf; dropNext(); setBuf(c, b); return; }
      note((nxt && nxt.url === c.url && nxt.job ? 'waits for the copy being made: ' : (opts.instant !== false ? 'streams right away (not made ahead): ' : 'loads from the start (not made ahead): ')) + short(c.url) + (nxt && nxt.url !== c.url ? ' (made ahead instead: ' + short(nxt.url) + ')' : ''));
      if (opts.instant !== false) {
        // not made ahead (a click, a skip): it streams through the element right away instead of loading the whole file
        // first; the songs after it are made ahead as usual
        if (nxt && nxt.url === c.url) dropNext();
        useEl(c); return;
      }
      const job = nxt && nxt.url === c.url && nxt.job ? nxt.job : decode(c.url);
      if (nxt && nxt.url === c.url) dropNext();
      job.then((b) => { if (c !== cur) return; if (b) setBuf(c, b); else useEl(c); }, (e) => { if (c !== cur) return; console.warn('gapless decode failed, using the element', e && e.message); note('could not decode, plays through the element: ' + short(c.url) + ' ' + (e && e.message)); useEl(c); });
    }
    function setBuf(c, b) {
      if (c !== cur) return;
      c.mode = 'buf'; c.buf = b; c.ready = true;
      if (c.seek != null) { c.pos = Math.max(0, Math.min(b.duration, c.seek)); c.seek = null; }
      for (const t of ['durationchange', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough']) emit(t);
      if (cur !== c) return; // a listener moved on to another song
      if (c.seek != null) { c.pos = Math.max(0, Math.min(b.duration, c.seek)); c.seek = null; } // a loadedmetadata listener asked for a spot
      if (!paused) startNode(c.pos);
    }

    // ---------- Web Audio playback ----------
    function startNode(off) {
      const c = cur; if (c.mode !== 'buf' || !c.buf) return;
      stopNode();
      ensureCtx(); ctx.resume().catch(() => {});
      const n = ctx.createBufferSource(); n.buffer = c.buf; n.connect(vol);
      const when = ctx.currentTime + 0.03;
      c.node = n; c.startCtx = when; c.startOff = Math.max(0, Math.min(off, c.buf.duration)); c.ended = false;
      n.onended = () => { if (cur.node === n && !paused) { if (nxt && nxt.node) handoff(); else natEnd(); } }; // the next song may already be sounding
      n.start(when, c.startOff);
      keepAlive(true);
      emit('playing');
      tick();
      if (!poll) poll = setInterval(tick, 250);
    }
    function stopNode() {
      const n = cur.node; cur.node = null;
      if (n) { n.onended = null; try { n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }
      unschedule();
    }
    const pos = () => {
      const c = cur;
      if (c.mode === 'el') return el.currentTime || 0;
      if (c.seek != null) return c.seek;
      if (c.node && !paused) return Math.max(c.startOff, Math.min(c.buf.duration, c.startOff + ctx.currentTime - c.startCtx));
      return c.pos;
    };
    function natEnd() {
      const c = cur; if (c.ended) return;
      c.ended = true; c.pos = c.buf ? c.buf.duration : 0; c.node = null;
      note('ended with nothing lined up' + (nxt ? ` (next ${short(nxt.url)}: ${nxt.buf ? 'decoded' : nxt.job ? 'still decoding' : 'failed'})` : ' (no next song given)'));
      paused = true; keepAlive(false); clearInterval(poll); poll = null;
      emit('timeupdate'); emit('pause'); emit('ended');
    }
    // The next song took over on the exact sample: it becomes the loaded song, and the app hears 'ended' as usual
    function handoff() {
      const n = nxt; if (!n || !n.node) return;
      clearTimeout(n.timer);
      const old = cur.node; if (old) { old.onended = null; try { old.disconnect(); } catch (e) {} }
      cur = { url: n.url, mode: 'buf', buf: n.buf, node: n.node, startCtx: n.when, startOff: 0, pos: 0, ready: true, ended: false, seek: null, seq: ++seq, handoffAt: performance.now(), error: null };
      const node = n.node; node.onended = () => { if (cur.node === node && !paused) { if (nxt && nxt.node) handoff(); else natEnd(); } };
      nxt = null;
      note('joined on the sample: ' + short(cur.url));
      emit('timeupdate'); emit('ended');
    }
    function dropNext() { if (!nxt) return; unschedule(); nxt = null; }
    function unschedule() {
      if (!nxt || !nxt.node) return;
      clearTimeout(nxt.timer);
      const n = nxt.node; nxt.node = null; n.onended = null;
      try { n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {}
      if (opts.onBoundary) opts.onBoundary(null, nxt.when);
    }
    function tick() {
      const c = cur;
      if (c.mode === 'el') { elTick(c); return; }
      if (c.mode !== 'buf' || paused || !c.node) return;
      if (nxt && nxt.node && ctx.currentTime >= nxt.when) { handoff(); return; }
      emit('timeupdate');
      const left = c.buf.duration - pos();
      if (left > PREP_S && pos() - c.startOff < EARLY_S) return;
      const want = opts.next ? opts.next() : null;
      if (nxt && nxt.url !== want) { note('next song changed: ' + short(nxt.url) + ' -> ' + (want ? short(want) : 'none')); dropNext(); }
      if (!want) { if (!c.noNext) { c.noNext = 1; note('no next song to line up' + (opts.why ? ': ' + opts.why() : '')); } return; }
      if (!nxt) {
        const n = (nxt = { url: want, buf: null, job: null, node: null, when: 0, timer: 0 });
        note('making the next song ahead: ' + short(want) + ', ' + Math.round(left) + ' s left');
        n.job = decode(want);
        n.job.then((b) => { if (nxt === n) { n.buf = b; if (!b) { n.job = null; note('next song too long to make ahead: ' + short(want)); } tick(); } }, (e) => { if (nxt === n) { n.job = null; note('next song could not be decoded: ' + short(want) + ' ' + (e && e.message)); } });
        return;
      }
      if (nxt.buf && !nxt.node) {
        // start the next song exactly where this one runs out
        const when = c.startCtx + (c.buf.duration - c.startOff);
        if (when <= ctx.currentTime + 0.01) { if (!nxt.late) { nxt.late = 1; note('too late to line up: ' + short(nxt.url)); } return; } // it simply starts after 'ended'
        const n = ctx.createBufferSource(); n.buffer = nxt.buf; n.connect(vol); n.start(when, 0);
        nxt.node = n; nxt.when = when;
        note(`lined up ${short(nxt.url)} for ${(when - ctx.currentTime).toFixed(1)} s from now`);
        if (opts.onBoundary) opts.onBoundary(nxt.url, when);
        nxt.timer = setTimeout(() => { if (nxt && nxt.node === n) handoff(); }, Math.max(0, (when - ctx.currentTime) * 1000) + 5);
      }
    }

    // A song playing through the element: the next one is still made ahead, and started as the element runs out
    // (within a few milliseconds rather than on the exact sample)
    function elTick(c) {
      if (paused || el.paused) return;
      const d = el.duration, at = el.currentTime || 0;
      if (!isFinite(d) || !d) return;
      const left = d - at;
      if (left > PREP_S && at < EARLY_S) return;
      const want = opts.next ? opts.next() : null;
      if (nxt && nxt.url !== want) { note('next song changed: ' + short(nxt.url) + ' -> ' + (want ? short(want) : 'none')); dropNext(); }
      if (!want) return;
      if (!nxt) {
        const n = (nxt = { url: want, buf: null, job: null, node: null, when: 0, timer: 0 });
        note('making the next song ahead: ' + short(want) + ', ' + Math.round(left) + ' s left');
        n.job = decode(want);
        n.job.then((b) => { if (nxt === n) { n.buf = b; if (!b) n.job = null; } }, (e) => { if (nxt === n) { n.job = null; note('next song could not be decoded: ' + short(want) + ' ' + (e && e.message)); } });
        return;
      }
      if (nxt.buf && !nxt.node && left < 1.2 && left > 0.02) {
        const when = ctx.currentTime + left;
        const n = ctx.createBufferSource(); n.buffer = nxt.buf; n.connect(vol); n.start(when, 0);
        nxt.node = n; nxt.when = when;
        if (opts.onBoundary) opts.onBoundary(nxt.url, when);
        note(`lined up ${short(nxt.url)} after the streamed song, ${left.toFixed(2)} s from now`);
        nxt.timer = setTimeout(() => { if (nxt && nxt.node === n && cur === c) { handoff(); elOff(); keepAlive(true); } }, left * 1000 + 30);
      }
    }

    // ---------- the element-like surface ----------
    const api = {
      addEventListener: (t, f, o) => ev.addEventListener(t, f, o),
      removeEventListener: (t, f, o) => ev.removeEventListener(t, f, o),
      dispatchEvent: (e) => ev.dispatchEvent(e),
      get src() { return cur.url; },
      set src(u) {
        u = u ? String(u) : '';
        // the song already took over on the sample (gapless): carry on, just tell the listeners it's loaded
        if (u && u === cur.url && cur.handoffAt && performance.now() - cur.handoffAt < 5000 && cur.mode === 'buf') {
          cur.handoffAt = 0;
          emit('loadstart'); for (const t of ['durationchange', 'loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough']) emit(t);
          return;
        }
        stopNode(); elOff();
        const wasPlaying = !paused;
        cur = { url: u, mode: null, buf: null, node: null, startCtx: 0, startOff: 0, pos: 0, ready: false, ended: false, seek: null, seq: ++seq, handoffAt: 0, error: null };
        if (wasPlaying) { paused = true; keepAlive(false); clearInterval(poll); poll = null; emit('pause'); }
        emit('emptied'); emit('loadstart');
        if (u) load(cur);
      },
      getAttribute: (k) => (k === 'src' ? cur.url || null : el.getAttribute(k)),
      removeAttribute: (k) => { if (k === 'src') api.src = ''; else el.removeAttribute(k); },
      load: () => {},
      play() {
        if (!cur.url) return Promise.resolve();
        ensureCtx(); ctx.resume().catch(() => {});
        if (!paused && !cur.ended) return Promise.resolve();
        if (cur.ended) { cur.pos = 0; cur.ended = false; if (cur.mode === 'el') el.currentTime = 0; }
        paused = false;
        emit('play');
        if (cur.mode === 'el') { if (!poll) poll = setInterval(tick, 250); return el.play().catch(() => {}); }
        if (cur.mode === 'buf') startNode(cur.pos);
        return Promise.resolve();
      },
      pause() {
        if (paused) return;
        if (cur.mode === 'buf') { cur.pos = pos(); stopNode(); }
        paused = true; keepAlive(false); clearInterval(poll); poll = null;
        if (cur.mode === 'el') { el.pause(); return; }
        emit('pause');
      },
      get currentTime() { return pos(); },
      set currentTime(t) {
        t = Math.max(0, +t || 0);
        const c = cur;
        if (c.mode === 'el') { el.currentTime = t; return; }
        if (!c.ready) { c.seek = t; return; }
        // repeat-one after a gapless restart: the song is already at the start, don't jump
        if (c.handoffAt && performance.now() - c.handoffAt < 600 && Math.abs(t - pos()) < 0.4) return;
        t = Math.min(t, c.buf.duration);
        emit('seeking');
        if (c.node && !paused) startNode(t); else { c.pos = t; c.ended = false; unschedule(); }
        emit('seeked'); emit('timeupdate');
      },
      get duration() { return cur.mode === 'el' ? el.duration : cur.buf ? cur.buf.duration : NaN; },
      get paused() { return paused; },
      get ended() { return cur.ended; },
      get readyState() { return cur.mode === 'el' ? el.readyState : cur.ready ? 4 : 0; },
      get networkState() { return cur.mode === 'el' ? el.networkState : cur.ready ? 1 : 2; },
      get error() { return cur.error; },
      get seeking() { return false; },
      get volume() { return volume; },
      set volume(v) { volume = Math.max(0, Math.min(1, +v)); applyVol(); emit('volumechange'); },
      get muted() { return muted; },
      set muted(m) { muted = !!m; applyVol(); emit('volumechange'); },
      get crossOrigin() { return crossOrigin; },
      set crossOrigin(v) { crossOrigin = v; el.crossOrigin = v; },
      get preload() { return 'auto'; }, set preload(v) {},
      get playbackRate() { return 1; }, set playbackRate(v) {},
      get loop() { return false; }, set loop(v) {},
      get isConnected() { return true; },
      get buffered() { return { length: cur.ready ? 1 : 0, start: () => 0, end: () => api.duration || 0 }; },
      // for the loudness leveler: one audio path, so it is fed from here instead of the element
      hsCtx: () => ensureCtx(),
      hsTap(c2) { if (c2 !== ensureCtx()) return null; try { out.disconnect(); } catch (e) {} return out; },
      hsLog: () => log.slice(),
      hsNote: (m) => note(m),
      hsInfo: () => ({ mode: cur.mode, ready: cur.ready, next: nxt ? { url: nxt.url, decoded: !!nxt.buf, scheduled: !!nxt.node, when: nxt.when } : null, ctxTime: ctx ? ctx.currentTime : 0, rate: ctx ? ctx.sampleRate : 0 }),
      el,
    };
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
