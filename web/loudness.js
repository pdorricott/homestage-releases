/* ---------- Loudness equalization ----------
   Homestage's side of the shared leveler in loudness-core.js.
   Local music: Homestage measures each file once (main.js, with the bundled ffmpeg) and plays the song at one fixed
   level, so the volume never moves inside a song. Video keeps a slow automatic control. SoundCloud is leveled inside
   its own page with the same code and target, and for TIDAL Homestage switches on TIDAL's own normalization, which
   aims at the same -14 LUFS reference. */
const LN = (() => {
  const core = HSLoudCore({ keep: typeof audio !== 'undefined' ? audio : null, context: () => (typeof audio !== 'undefined' && audio.hsCtx ? audio.hsCtx() : null) });
  const MODES = core.MODES;
  const mode = () => (MODES[S.loudness] ? S.loudness : 'off');
  core.setMode(mode());
  const known = new Map(); // file -> { i: loudness in LUFS, peak: highest sample in dBFS }, or null if it couldn't be measured
  const recent = []; // what the last songs needed, for the rare song that has to start before its own measurement is in
  let seq = 0;
  const canMeasure = () => !!(window.hs && hs.loudMeasure);
  function attach(el, o) {
    if (mode() === 'off') return;
    if (core.info().mode !== mode()) core.setMode(mode()); // settings load after this file
    core.attach(el, o);
  }
  function typical() {
    if (recent.length < 3) return -4;
    const g = [...recent].sort((a, b) => a - b);
    return Math.max(-10, Math.min(0, g[g.length >> 1]));
  }
  const gainOf = (r) => (r && r.i != null ? core.fixedGain(r.i, r.peak, mode()) : typical());
  function measure(file, low) {
    if (known.has(file)) return Promise.resolve(known.get(file));
    return hs.loudMeasure(file, !!low).then((r) => {
      r = r && typeof r === 'object' ? r : null;
      if (!known.has(file) && r && r.i != null) { recent.push(core.TARGET - r.i); if (recent.length > 40) recent.shift(); }
      known.set(file, r);
      return r;
    }, () => null);
  }
  // A song is about to start: set its level. Returns null when that is done, or a promise to wait for before playing.
  // The wait only happens the first time a file is played (and then for a fraction of a second).
  function prepare(t) {
    const my = ++seq;
    if (mode() === 'off' || !t || t.remote || !canMeasure()) return null;
    attach(audio);
    if (known.has(t.path)) { core.setGain(audio, gainOf(known.get(t.path))); return null; }
    const job = measure(t.path);
    return Promise.race([job.then((r) => ({ r })), new Promise((res) => setTimeout(res, 1200))]).then((x) => {
      if (my !== seq) return;
      if (x) { core.setGain(audio, gainOf(x.r)); return; }
      // A very long file: start at the usual level and settle on the song's own once, as soon as it is known
      core.setGain(audio, typical());
      job.then((r) => { if (my === seq) core.setGain(audio, gainOf(r), 0.6); });
    });
  }
  // Measure what comes next while the current song plays, so songs follow each other without a pause
  function ahead() {
    if (mode() === 'off' || !canMeasure()) return;
    const next = [...userQueue.slice(0, 2), ...queue.slice(qi + 1, qi + 4)].slice(0, 3);
    for (const p of next) { const t = L.tMap.get(p); if (t && !t.remote && !known.has(p)) measure(p, true); }
  }
  // The mode changed or equalization was just switched on: bring the song that is loaded to its level
  function recur() {
    const t = typeof curTrack === 'function' ? curTrack() : null;
    if (!t || t.remote || mode() === 'off' || !canMeasure()) return;
    const my = ++seq;
    measure(t.path).then((r) => { if (my === seq) core.setGain(audio, gainOf(r), 0.2); });
    ahead();
  }
  function sync() {
    if (window.hs && hs.scLoudness) hs.scLoudness(mode()).catch(() => {});
    if (typeof tdLoudSync === 'function') tdLoudSync();
  }
  function set(m) {
    S.loudness = MODES[m] ? m : 'off';
    if (S.loudness !== 'off') S.loudLast = S.loudness;
    save();
    core.setMode(S.loudness);
    if (S.loudness !== 'off') {
      attach(audio);
      if (typeof vp !== 'undefined' && vp && vp.video) attach(vp.video, { auto: true });
      recur();
    }
    sync();
  }
  // Gapless: the next song starts at AudioContext time `when`; its level switches on that same sample. t null: called off.
  function gainAt(t, when) {
    if (mode() === 'off' || !canMeasure()) return;
    if (!t) { core.gainAt(audio, null, when); return; }
    attach(audio);
    core.gainAt(audio, known.has(t.path) ? gainOf(known.get(t.path)) : typical(), when);
  }
  function toggle() { set(mode() === 'off' ? S.loudLast || 'normal' : 'off'); }
  const info = () => ({ ...core.info(), known: known.size, typical: typical() });
  return { attach, prepare, ahead, gainAt, set, toggle, mode, info, probe: (n) => core.probe(n), sync, MODES, TARGET: core.TARGET };
})();
