/* Loudness equalization, shared by Homestage's own player and the built-in SoundCloud page.

   Music gets one fixed level per song. The song's overall loudness is known before it starts (Homestage measures
   local files; the SoundCloud page remembers every track it has played), and the song is played with the one gain
   that brings it to -14 LUFS, the reference TIDAL normalizes to. That gain does not move while the song plays.
   Video (attach(el, { auto: true })) keeps a slow automatic control, because a film has no single level to match.
   "Strong" adds gentle compression, so quiet songs and quiet passages come up as well.

   Loudness is measured the standard way (ITU-R BS.1770: K-weighting, both channels, gated, in LUFS).
   Elements are only routed through Web Audio once leveling is on, so with it off playback is untouched. */
(function (G) {
  if (G.HSLoudCore) return;
  G.HSLoudCore = function make(opts) {
    opts = opts || {};
    const TARGET = -14; // LUFS
    const CAL = -0.9; // measured against ffmpeg's EBU R128 meter (pink, brown, white noise and a 1 kHz tone all read 0.9-1.1 dB high)
    // tau / fast / min / max belong to the automatic control used for video.
    const MODES = {
      normal: { comp: false, tau: 4, fast: 0.6, min: -14, max: 12 },
      strong: { comp: true, tau: 1.6, fast: 0.4, min: -18, max: 16 },
    };
    const canTap = opts.canTap || (() => true);
    // The volume that is really applied to an element. On the SoundCloud page el.volume is what SoundCloud asked for,
    // not what plays (Homestage's own volume is applied underneath), so that page passes its own reader.
    const volOf = opts.volOf || ((el) => el.volume);
    // learn: { cur(): { id, t, dur } in ms, load(): rows, save(rows) }. For a page whose songs can't be measured ahead.
    const learn = opts.learn || null;
    /* site: a page that already routes its media elements through Web Audio (SoundCloud does, for its fades). An element
       can only ever have one Web Audio source, and there it is the page's. So the leveler sits inside the page's own
       audio path: the page's source feeds the leveler, and the leveler feeds the nodes the page connected its source to.
       site = { byEl, recs, connect, disconnect, own, onchange }, kept by the hooks in main.js (SC_AUDIO_HOOKS);
       each record is { s: the page's source node, el, dests: the nodes the page connected it to }. */
    const site = opts.site || null;
    let mode = 'off', ctx = null, chain = null, timer = null, lastT = 0, curDb = 0, level = null, active = null, lastVol = null, volHold = 0;
    let liveRec = null; const outDests = new Set();
    const A = { db: 0, avg: null, fastUntil: 0 }; // the automatic control
    const srcs = new WeakMap(), cfg = new WeakMap();
    const els = new Set();
    const dbToLin = (d) => Math.pow(10, d / 20);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const nowS = () => performance.now() / 1000;

    // The one gain for a song whose loudness (LUFS) and highest sample (dBFS) are known.
    // Normal: turned down to the target, or up only as far as the loudest moment allows without touching it.
    // Strong: always to the target, the compressor and limiter deal with the peaks.
    function fixedGain(i, peak, m) {
      const g = TARGET - i;
      if ((m || mode) === 'strong') return clamp(g, -20, 16);
      return clamp(g, -20, Math.max(0, Math.min(12, -0.5 - (peak == null ? 0 : peak))));
    }
    /* The limiter. For a song at a fixed level it only has to catch a stray over, so it sits at 0 dBFS, where it
       leaves everything below full scale exactly as it is. Where limiting is part of the job (Strong, and video's
       automatic control) it starts at -2 dBFS. trim takes out what the browser's compressor nodes add on their own
       (make-up gain), measured with real music through the same chain, so the level that comes out is the one asked for. */
    function limSet() {
      const P = MODES[mode]; if (!P || !chain) return;
      const k = active && cfg.get(active);
      const hard = P.comp || !!(k && k.auto);
      chain.lim.threshold.value = hard ? -2 : 0;
      chain.trim.gain.value = dbToLin(P.comp ? -0.55 : hard ? -1.14 : 0);
    }
    function setActive(el) { if (active === el) return false; active = el; limSet(); return true; }

    function build(context) {
      ctx = context || (opts.context && opts.context()) || new AudioContext({ latencyHint: 'playback' });
      const input = ctx.createGain(), agc = ctx.createGain(), trim = ctx.createGain(), out = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -28; comp.knee.value = 12; comp.ratio.value = 2.5; comp.attack.value = 0.012; comp.release.value = 0.35;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = 0; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
      // Measurement, taken before any gain: stereo (mono is spread to both speakers), K-weighted, each channel analysed
      const up = ctx.createGain(); up.channelCount = 2; up.channelCountMode = 'explicit'; up.channelInterpretation = 'speakers';
      const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 1681.97; shelf.gain.value = 4;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38.13; hp.Q.value = 20 * Math.log10(0.5003); // Web Audio takes this Q in dB
      const split = ctx.createChannelSplitter(2), raw = ctx.createChannelSplitter(2);
      const mk = () => { const a = ctx.createAnalyser(); a.fftSize = 4096; a.smoothingTimeConstant = 0; return a; };
      const anL = mk(), anR = mk(), pkL = mk(), pkR = mk();
      const sink = ctx.createGain(); sink.gain.value = 0;
      up.connect(shelf); shelf.connect(hp); hp.connect(split);
      split.connect(anL, 0); split.connect(anR, 1); anL.connect(sink); anR.connect(sink);
      up.connect(raw); raw.connect(pkL, 0); raw.connect(pkR, 1); pkL.connect(sink); pkR.connect(sink); // unweighted, for the highest sample
      sink.connect(ctx.destination);
      if (!context) out.connect(ctx.destination); // inside a page's own audio path the output goes to the page's nodes (outWire)
      const buf = () => new Float32Array(4096);
      chain = { input, agc, comp, lim, trim, out, up, anL, anR, pkL, pkR, bL: buf(), bR: buf(), pL: buf(), pR: buf(), site: !!context };
    }
    // The leveler's own node work must not be mistaken for the page's by the hooks
    const own = (fn) => { if (site) site.own++; try { return fn(); } finally { if (site) site.own--; } };
    // The leveler's output goes where the page sent the source that is playing
    function outWire() {
      if (!chain || !chain.site) return;
      const want = liveRec && MODES[mode] ? liveRec.dests : null;
      for (const d of [...outDests]) if (!want || !want.has(d)) { try { chain.out.disconnect(d); } catch (e) {} outDests.delete(d); }
      if (want) for (const d of want) if (!outDests.has(d)) { try { chain.out.connect(d); outDests.add(d); } catch (e) {} }
    }
    // One of the page's sources: through the leveler while leveling is on, otherwise exactly as the page connected it
    const mine = (r) => !!(chain && chain.site && r.s.context === ctx && srcs.get(r.el) === r.s);
    function siteWire(r) {
      const on = !!MODES[mode] && mine(r);
      own(() => {
        try { site.disconnect.call(r.s); } catch (e) {}
        if (!on) for (const d of r.dests) { try { site.connect.call(r.s, d); } catch (e) {} }
        else if (r.dests.size) site.connect.call(r.s, chain.input); // a source the page has disconnected stays silent
      });
      if (on && !liveRec) liveRec = r;
      else if (!on && liveRec === r) liveRec = null;
      outWire();
    }
    // The page connects or disconnects one of its sources. true: the leveler has seen to it; false: the page's call goes ahead as it is
    if (site) site.onchange = (r) => { if (!MODES[mode] || !mine(r)) return false; siteWire(r); return true; };
    function route() {
      if (!chain) return;
      const { input, agc, comp, lim, trim, out, up } = chain;
      for (const n of [input, agc, comp, lim, trim]) { try { n.disconnect(); } catch (e) {} }
      input.connect(up);
      const P = MODES[mode];
      if (!P) { input.connect(out); if (chain.pi) input.connect(chain.pi); return; }
      input.connect(agc);
      if (P.comp) { agc.connect(comp); comp.connect(lim); } else agc.connect(lim);
      lim.connect(trim); trim.connect(out);
      limSet();
      if (chain.pi) input.connect(chain.pi);
    }
    // tc: seconds for a smooth move; 0 sets it at once (used while nothing is sounding)
    function apply(db, tc) {
      curDb = db;
      if (!chain) return;
      const g = chain.agc.gain, t = ctx.currentTime, v = dbToLin(db);
      if (tc > 0) g.setTargetAtTime(v, t, tc); else { try { g.cancelScheduledValues(t); } catch (e) {} g.setValueAtTime(v, t); }
    }
    function liveEl() {
      for (const el of els) if (!el.paused && !el.ended && el.readyState > 2) return el;
      return null;
    }
    const meanSq = (b) => { let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i]; return s / b.length; };
    const maxAbs = (b) => { let m = 0; for (let i = 0; i < b.length; i++) { const x = b[i] < 0 ? -b[i] : b[i]; if (x > m) m = x; } return m; };

    /* ---- Songs that can't be measured ahead (SoundCloud): remember each track's loudness as it plays ---- */
    // Integrated loudness of what has been heard: 0.4 s blocks every 0.1 s, gated as in EBU R128, kept as a histogram
    function meter() {
      const H = new Uint32Array(820); // -70 .. +12 LUFS in steps of 0.1
      let ring = [];
      const sum = (from) => { let s = 0, c = 0; for (let i = Math.max(0, from); i < H.length; i++) if (H[i]) { s += H[i] * Math.pow(10, (i / 10 - 70) / 10); c += H[i]; } return c ? 10 * Math.log10(s / c) : null; };
      return {
        add(ms) {
          ring.push(ms); if (ring.length > 4) ring.shift(); if (ring.length < 4) return;
          const l = CAL - 0.691 + 10 * Math.log10((ring[0] + ring[1] + ring[2] + ring[3]) / 4 + 1e-12);
          if (l >= -70) H[Math.min(H.length - 1, Math.round((l + 70) * 10))]++;
        },
        gap() { ring = []; },
        value() { const all = sum(0); return all == null ? null : sum(Math.ceil((all - 10 + 70) * 10)); }, // second pass: only blocks within 10 LU of the first
      };
    }
    const table = new Map(); // track id -> [loudness x10, seconds heard, highest sample x10]; most recently played last
    let trk = null, typCache = null, loaded = false;
    function loadTable() {
      if (loaded || !learn) return; loaded = true;
      try { for (const r of learn.load() || []) if (r && r[0] != null && Number.isFinite(r[1])) table.set(String(r[0]), [r[1], r[2] || 0, r[3] == null ? null : r[3]]); } catch (e) {}
    }
    function saveTable() {
      while (table.size > 4000) table.delete(table.keys().next().value);
      typCache = null;
      try { learn.save([...table].map(([id, r]) => [id, r[0], r[1], r[2]])); } catch (e) {}
    }
    // The level for a track heard for the first time: what your SoundCloud songs usually need, and never a boost
    function typical() {
      if (typCache != null) return typCache;
      const g = [...table.values()].slice(-400).map((r) => TARGET - r[0] / 10).sort((a, b) => a - b);
      return (typCache = g.length < 3 ? -5 : clamp(g[g.length >> 1], -10, 0));
    }
    function gainFor(id) {
      loadTable();
      const r = table.get(String(id));
      return r ? fixedGain(r[0] / 10, r[2] == null ? null : r[2] / 10) : typical();
    }
    function finish(t, final) {
      if (!t || t.id == null) return;
      const secs = t.heard / 1000, dur = t.dur / 1000, i = t.m.value();
      if (i == null || secs < (dur > 0 ? Math.min(Math.max(30, dur * 0.5), dur * 0.9) : 30)) return;
      const old = table.get(String(t.id));
      if (old && secs < old[1] * 0.8) return; // a fuller listen is on record already
      table.delete(String(t.id));
      table.set(String(t.id), [Math.round(i * 10), Math.round(secs), t.peak > 0 ? Math.ceil(200 * Math.log10(t.peak)) : null]);
      t.saved = true;
      saveTable();
    }
    function newTrk(c) {
      trk = { id: c.id, dur: c.dur || 0, m: meter(), heard: 0, lastT: c.t || 0, adv: 0, peak: 0, saved: false, known: table.has(String(c.id)) };
      apply(gainFor(c.id), liveEl() ? 0.015 : 0); // between songs nothing sounds, so the new level is simply set
    }
    function trackSync() {
      if (!learn || !MODES[mode]) return null;
      let c = null; try { c = learn.cur(); } catch (e) {}
      if (!c || c.id == null) return null;
      loadTable();
      if (!trk || trk.id !== c.id) { finish(trk, true); newTrk(c); return c; }
      if (c.dur) trk.dur = c.dur;
      // the same song from the top again (repeat, or twice in a row): that listen is complete
      if (trk.dur && trk.lastT > trk.dur - 8000 && c.t < 3000 && c.t < trk.lastT - 3000) { finish(trk, true); newTrk(c); }
      return c;
    }
    function learnBlock(c, ms, pk, t) {
      if (!trk || !c || c.id !== trk.id) return;
      const d = c.t - trk.lastT; trk.lastT = c.t;
      if (d > 0 && d < 1500) { trk.heard += d; trk.adv = t; }
      else if (d !== 0) { trk.m.gap(); return; } // a jump: skip the block that straddles it
      if (t - trk.adv > 0.7) { trk.m.gap(); return; } // the song itself isn't moving: an ad, or buffering
      trk.m.add(ms);
      if (pk > trk.peak) trk.peak = pk;
      if (!trk.saved && trk.dur && trk.heard > trk.dur * 0.9) finish(trk);
    }

    function tick() {
      const P = MODES[mode]; if (!P || !chain) return;
      const t = nowS(), dt = Math.min(0.5, lastT ? t - lastT : 0.1); lastT = t;
      const c = trackSync();
      const el = liveEl(); if (!el || el.muted) return;
      const vol = +volOf(el); if (!(vol > 1e-5)) return; // silent (the volume slider reaches down to about 0.00007)
      // The volume was just moved: what the meter holds is part old volume, part new. Skip a moment.
      if (vol !== lastVol) { lastVol = vol; volHold = t + 0.3; if (trk) trk.m.gap(); }
      if (t < volHold) return;
      const { anL, anR, bL, bR } = chain;
      anL.getFloatTimeDomainData(bL); anR.getFloatTimeDomainData(bR);
      const ms = (meanSq(bL) + meanSq(bR)) / (vol * vol); // Chromium applies the element volume before Web Audio; measure as if at full volume
      const lufs = CAL - 0.691 + 10 * Math.log10(ms + 1e-12);
      level = lufs;
      if (learn) {
        const { pkL, pkR, pL, pR } = chain;
        pkL.getFloatTimeDomainData(pL); pkR.getFloatTimeDomainData(pR);
        learnBlock(c, ms, Math.max(maxAbs(pL), maxAbs(pR)) / vol, t);
        return;
      }
      const k = cfg.get(el);
      if (!k || !k.auto) return;
      if (setActive(el)) apply(A.db, 0);
      if (lufs < -45) return; // silence or a fade: hold the gain instead of pumping it up
      const tau = t < A.fastUntil ? P.fast : P.tau;
      A.avg = A.avg == null ? lufs : A.avg + (lufs - A.avg) * (1 - Math.exp(-dt / Math.max(0.2, tau * 0.4)));
      A.db = clamp(A.db + (TARGET - A.avg - A.db) * (1 - Math.exp(-dt / tau)), P.min, P.max);
      apply(A.db, 0.25);
    }
    function startTimer() { if (!timer) { lastT = 0; timer = setInterval(tick, 100); } }
    function stopTimer() { clearInterval(timer); timer = null; }
    const elDb = (el) => { const k = cfg.get(el); return k ? (k.auto ? A.db : k.db) : 0; };

    function attach(el, o) {
      if (!el || !MODES[mode]) return false;
      if (!srcs.has(el)) {
        const r = site ? site.byEl.get(el) : null; // the page has its own source for this element
        if (ctx && !!r !== !!chain.site) return false;
        if (r && ctx && r.s.context !== ctx) return false;
        if (!r && !canTap(el)) return false;
        if (!ctx) { build(r ? r.s.context : null); route(); }
        try {
          if (r) { srcs.set(el, r.s); siteWire(r); }
          else {
            // Homestage's gapless player hands over its own output (it is already in this context)
            const s = own(() => { if (el.hsTap) { const o = el.hsTap(ctx); if (!o) throw new Error('other audio context'); return o; } return ctx.createMediaElementSource(el); });
            own(() => s.connect(chain.input));
            srcs.set(el, s);
          }
          cfg.set(el, { auto: !!(o && o.auto), db: 0 });
          el.addEventListener('loadstart', () => { if (cfg.get(el).auto) { A.fastUntil = nowS() + 3; A.avg = null; } else if (learn) trackSync(); });
          el.addEventListener('play', () => {
            if (r) { if (liveRec !== r && srcs.get(el) === r.s) { liveRec = r; outWire(); } }
            else if (ctx.state !== 'running') ctx.resume().catch(() => {});
            if (learn) { trackSync(); return; }
            if (MODES[mode] && setActive(el)) apply(elDb(el), 0); // audio and video share the chain: whichever starts brings its own level
          });
          if (learn) el.addEventListener('playing', trackSync);
        } catch (e) {
          console.warn('loudness attach failed', e);
          srcs.delete(el);
          // Nothing is going through a leveler of its own that could not take its first element: let go of it, so that a
          // later element (one the page routes itself) can still be leveled inside the page's audio path
          if (!els.size && chain && !chain.site) { stopTimer(); try { ctx.close(); } catch (e2) {} ctx = null; chain = null; }
          return false;
        }
      }
      els.add(el);
      for (const x of els) if (x !== el && x !== opts.keep && !x.isConnected && x.paused) els.delete(x);
      if (learn) trackSync();
      else if (!active || !els.has(active)) { setActive(el); apply(elDb(el), 0); }
      if (!chain.site && ctx.state !== 'running') ctx.resume().catch(() => {}); // a page's own context is the page's to start and stop
      startTimer();
      return true;
    }
    // The fixed level for what this element is about to play (or, with ramp, is playing), in dB
    function setGain(el, db, ramp) {
      const k = cfg.get(el); if (!k || !Number.isFinite(db)) return false;
      k.db = db;
      if (!MODES[mode] || k.auto) return true;
      if (active === el || !active || active.paused || active.ended || !els.has(active)) {
        setActive(el);
        const sounding = !el.paused && !el.ended && el.readyState > 2;
        apply(db, ramp > 0 ? ramp : sounding ? 0.05 : 0);
      }
      return true;
    }
    // The level for the song that starts at AudioContext time `when` (gapless: the switch lands on that sample).
    // db null: the planned start is off, drop what was set for it.
    function gainAt(el, db, when) {
      const k = cfg.get(el); if (!k || !chain || k.auto || !MODES[mode] || (active && active !== el)) return false;
      const g = chain.agc.gain;
      try { g.cancelScheduledValues(when); } catch (e) {}
      if (db == null) return true;
      k.db = db; g.setValueAtTime(dbToLin(db), when);
      setTimeout(() => { curDb = db; }, Math.max(0, (when - ctx.currentTime) * 1000));
      return true;
    }
    function setMode(m) {
      const was = mode;
      mode = MODES[m] ? m : 'off';
      if (!MODES[mode]) {
        stopTimer();
        if (learn && trk) { finish(trk, true); trk = null; }
        if (chain) { route(); apply(0, 0); }
        if (site && chain) for (const r of site.recs) siteWire(r); // back to the page's own connections
        return;
      }
      if (chain) {
        route();
        if (site) for (const r of site.recs) if (srcs.get(r.el) === r.s) siteWire(r);
        if (was !== mode) { A.fastUntil = nowS() + 3; A.avg = null; }
        if (learn) { if (trk) apply(gainFor(trk.id), 0.2); else trackSync(); }
        else if (active) apply(elDb(active), 0.2);
      }
      if (els.size) startTimer();
    }
    if (learn && G.addEventListener) G.addEventListener('pagehide', () => { try { finish(trk, true); } catch (e) {} });
    // For checks: the level going in and coming out at this moment (dB, unweighted). The difference is the gain really applied.
    function probe(tail) {
      if (!chain) return null;
      if (!chain.pi) {
        const mk = (from) => { const a = ctx.createAnalyser(); a.fftSize = 4096; from.connect(a); const z = ctx.createGain(); z.gain.value = 0; a.connect(z); z.connect(ctx.destination); return a; };
        chain.pi = mk(chain.input); chain.po = mk(chain.out); chain.pb = new Float32Array(4096);
        return null; // armed: ask again in a moment
      }
      const db = (a) => { a.getFloatTimeDomainData(chain.pb); return 10 * Math.log10(meanSq(tail ? chain.pb.subarray(4096 - tail) : chain.pb) + 1e-12); };
      const i = db(chain.pi), o = db(chain.po);
      return { in: r1(i), out: r1(o), diff: Math.round((o - i) * 100) / 100, node: Math.round(2000 * Math.log10(chain.agc.gain.value)) / 100, limiting: r1(chain.lim.reduction) };
    }
    const tapped = (el) => srcs.has(el);
    const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
    function info() {
      const o = { mode, target: TARGET, gainDb: r1(curDb), level: r1(level), ctx: ctx ? ctx.state : null, attached: els.size, auto: !!(active && cfg.get(active) && cfg.get(active).auto) };
      if (site) { o.pagePath = !!(chain && chain.site); o.pageSources = site.recs.length; o.out = outDests.size; }
      if (learn) { loadTable(); o.learned = table.size; o.typical = r1(typical()); o.track = trk ? { id: trk.id, known: trk.known, heard: Math.round(trk.heard / 1000), i: r1(trk.m.value()), peak: trk.peak > 0 ? r1(20 * Math.log10(trk.peak)) : null, saved: trk.saved } : null; }
      return o;
    }
    return { attach, setGain, gainAt, setMode, info, probe, tapped, fixedGain, gainFor, MODES, TARGET };
  };
})(typeof window !== 'undefined' ? window : globalThis);
