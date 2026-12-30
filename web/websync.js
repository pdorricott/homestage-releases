/* Homestage in Chrome (1.50): keeping the settings of the desktop window and browser copies in step.
   Each side works on its own S. Only what changed travels, as a list of { p: path, v: value } or { p, d: 1 } (deleted), so two
   open copies never overwrite each other's playlists, likes or history. Every profile's data is addressed as pdata/<profile>/...,
   whichever profile is active on either side. What belongs to one screen (volume, queue, tab, active profile) stays there. */
(function (root) {
  'use strict';
  const PF = ['playlists', 'liked', 'recent', 'vprog', 'mylist', 'plays', 'listenDays', 'listenHours', 'years', 'recentQ', 'smart', 'libView', 'autoplay', 'history'];
  const LOCAL = ['volume', 'vvolume', 'shuffle', 'repeat', 'mode', 'last', 'profile'];
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const copy = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const bad = (k) => k === '__proto__' || k === 'constructor' || k === 'prototype';

  // One copy of the state with every profile's data under pdata, without what stays on one screen
  function canon(S) {
    const o = {};
    for (const k of Object.keys(S)) if (!LOCAL.includes(k) && !PF.includes(k) && k !== 'pdata') o[k] = S[k];
    o.pdata = { ...(S.pdata || {}) };
    if (S.profile) { const me = {}; for (const k of PF) if (S[k] !== undefined) me[k] = S[k]; o.pdata[S.profile] = me; }
    for (const id of Object.keys(o.pdata)) { const { libView, ...d } = o.pdata[id] || {}; o.pdata[id] = d; }
    return copy(o);
  }
  // The other way round, with one profile active
  function open(c, profile) {
    const o = copy(c), ids = (o.profiles || []).map((p) => p.id);
    const id = ids.includes(profile) ? profile : ids[0];
    if (!id) return o;
    Object.assign(o, (o.pdata || {})[id] || {});
    delete o.pdata[id]; o.profile = id;
    return o;
  }
  function diff(a, b, at = [], out = []) {
    for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
      const x = a ? a[k] : undefined, y = b ? b[k] : undefined;
      if (same(x, y)) continue;
      if (y === undefined) out.push({ p: [...at, k], d: 1 });
      else if (isObj(x) && isObj(y)) diff(x, y, [...at, k], out);
      else out.push({ p: [...at, k], v: copy(y) });
    }
    return out;
  }
  const valid = (ops) => Array.isArray(ops) && ops.every((o) => o && Array.isArray(o.p) && o.p.length > 0 && o.p.length < 12 && o.p.every((k) => typeof k === 'string' && !bad(k)) && !LOCAL.includes(o.p[0]) && !PF.includes(o.p[0]));
  const get = (o, p) => { for (const k of p) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; } return o; };
  function put(o, op, p) {
    for (const k of p.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    const k = p[p.length - 1];
    if (op.d) delete o[k]; else o[k] = copy(op.v);
  }
  const inS = (S, p) => (p[0] === 'pdata' && p[1] === S.profile && p.length > 2 ? p.slice(2) : p);
  // Bring changes from the other side into S. base (browser copies): what both sides last agreed on; something changed here
  // since then and not sent yet is newer, and stays. Returns the first path steps that changed.
  function apply(S, ops, base) {
    const hit = new Set();
    for (const op of ops) {
      const p = inS(S, op.p);
      if (op.p[0] === 'pdata' && op.p.length === 2 && op.p[1] === S.profile) { // all of the active profile at once
        if (!op.d) for (const [k, v] of Object.entries(op.v || {})) if (PF.includes(k) && (!base || same(S[k], get(base, [...op.p, k])))) S[k] = copy(v);
        if (base) put(base, op, op.p);
        hit.add('pdata'); continue;
      }
      if (!base || same(get(S, p), get(base, op.p))) { if (!same(get(S, p), op.d ? undefined : op.v)) { put(S, op, p); hit.add(op.p[0]); } }
      if (base) put(base, op, op.p);
    }
    if (Array.isArray(S.profiles) && S.profiles.length && !S.profiles.some((x) => x.id === S.profile)) { // the active profile was deleted elsewhere
      const c = open({ ...S, pdata: S.pdata || {} }, S.profiles[0].id);
      for (const k of PF) S[k] = c[k];
      S.pdata = c.pdata; S.profile = c.profile; hit.add('profiles');
    }
    return hit;
  }
  const api = { canon, open, diff, apply, valid, copy, LOCAL, PF };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WebSync = api;
})(typeof window === 'object' ? window : globalThis);

// The page side, in the desktop window and in Chrome: take in what changed on the other side and redraw what it touches
if (typeof window === 'object') window.webTakeIn = function webTakeIn(hit) {
  const any = (...k) => k.some((x) => hit.has(x));
  if (!hit.size) return;
  if (typeof PFS !== 'undefined') PFS = null;
  if (any('look') && window.Look) { Look.apply(S.look); if (hs.lookZoom) hs.lookZoom(Look.sizeOf(S.look).id); }
  if (any('tvOverride', 'movieOverride', 'albumOverride', 'fileOverride')) for (const m of [typeof TV !== 'undefined' && TV, typeof MV !== 'undefined' && MV, typeof AL !== 'undefined' && AL]) if (m && m.clear) m.clear();
  if (typeof profBadge === 'function' && any('profiles')) profBadge();
  if (any('sources', 'tvOverride', 'movieOverride', 'albumOverride', 'fileOverride')) scanAll(true);
  else if (any('fown', 'pgroups', 'profiles')) { if (typeof profLibChanged === 'function') profLibChanged(); }
  else { clearTimeout(webTakeIn.t); webTakeIn.t = setTimeout(() => softRender(), 250); }
};
// Called by main.js in the desktop window with what a browser copy changed
if (typeof window === 'object') window.webPatch = function webPatch(ops) {
  if (typeof S !== 'object' || !S.profiles || !WebSync.valid(ops)) return false;
  const hit = WebSync.apply(S, ops);
  hs.saveState(S); // at once, so the other browser copies hear of it
  webTakeIn(hit);
  return true;
};
