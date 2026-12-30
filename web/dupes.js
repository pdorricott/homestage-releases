/* Homestage: duplicate detection across your files, TIDAL and SoundCloud.
   Priority when the same song shows up more than once: your file > TIDAL > SoundCloud. */
'use strict';

const DUP = { idxFor: null, idx: null, scan: null };
const dupRank = (t) => (!t ? 0 : !t.remote ? 3 : t.remote === 'tidal' ? 2 : 1);
const dupSrc = (t) => (!t ? '' : !t.remote ? 'Your file' : t.remote === 'tidal' ? 'TIDAL' : 'SoundCloud');

/* ---------- Normalizing titles and artists ---------- */
const dupFold = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, '-');
// Words that only describe the upload or release, not the recording
const DUP_NOISE = /\b(official\s*(music\s*)?(video|audio|visuali[sz]er|lyric\s*video|clip)?|music\s*video|lyrics?\s*(video)?|visuali[sz]er|audio(\s*only)?|hq|hd|4k|explicit|clean|dirty|uncensored|(\d{4}\s*)?(digital(ly)?\s*)?remaster(ed)?(\s*(version|edition))?(\s*\d{4})?|(album|single|radio|original|lp|ep|main)\s*(version|edit|mix)|mono|stereo|deluxe(\s*(edition|version))?|bonus\s*track|free\s*(download|dl)|out\s*now|premiere|full\s*(song|track)|from\s+.*)\b/g;
// Words that make it a different recording (kept so a remix never replaces the original)
const DUP_KEEP = /\b(remix|rmx|mix|live|acoustic|instrumental|sped\s*up|slowed|reverb|nightcore|cover|demo|vip|bootleg|flip|rework|unplugged|karaoke|a\s*cappella|acapella|extended|dub|reprise|interlude|edit|version|session)\b/;
const DUP_FEAT = /\b(feat|ft|featuring|prod|produced\s+by)\b\.?/;
function dupCleanPart(inner) {
  let s = dupFold(inner);
  if (DUP_FEAT.test(s) && !DUP_KEEP.test(s)) return '';
  s = s.replace(DUP_FEAT, ' ').replace(DUP_NOISE, ' ');
  return DUP_KEEP.test(s) ? s : '';
}
function dupTitle(raw) {
  let s = dupFold(raw);
  s = s.replace(/[([{]([^)\]}]*)[)\]}]/g, (m, inner) => ' ' + dupCleanPart(inner) + ' ');
  // "Song - Remastered 2011" loses the tail; "Artist - Song" keeps it (the SoundCloud split handles that form)
  s = s.replace(/\s+-\s+(.*)$/, (m, tail) => { const bare = tail.replace(DUP_FEAT, ' ').replace(DUP_NOISE, ' ').replace(/[^a-z0-9]+/g, ''); return bare ? (DUP_KEEP.test(tail) && !/[a-z]{2,}/.test(tail.replace(DUP_KEEP, '').replace(DUP_NOISE, '')) ? ' ' + dupCleanPart(tail) + ' ' : m) : ' '; });
  s = s.replace(/\s(feat|ft|featuring)\.?\s.*$/, ' ');
  s = s.replace(/\bprod\.?\s+(by\s+)?.*$/, ' ');
  s = s.replace(/\brmx\b/g, 'remix').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s;
}
const dupCompact = (s) => dupFold(s).replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '');
function dupArtists(raw) {
  const out = new Set();
  for (const part of dupFold(raw).split(/\s*(?:,|&|\+|\/|;|\bx\b|\bvs\.?|\bfeat\.?|\bft\.?|\bfeaturing|\band\b|\bwith\b)\s*/)) {
    const c = dupCompact(part.replace(/\b(official|music|records|recordings|vevo|topic|tv)\b/g, ''));
    if (c.length >= 2) out.add(c);
  }
  const whole = dupCompact(raw); if (whole.length >= 2) out.add(whole);
  return out;
}
const dupFeatured = (raw) => { const m = /[([]\s*(?:feat|ft|featuring)\.?\s+([^)\]]+)[)\]]|\s(?:feat|ft|featuring)\.?\s+(.+)$/i.exec(dupFold(raw)); return m ? m[1] || m[2] : ''; };

// Signature of a track: possible titles, artist names, duration
function dupSig(t) {
  if (!t) return null;
  if (t.__sig && t.__sigFor === t.title + '|' + t.artist) return t.__sig;
  const titles = new Set(), artists = new Set();
  const add = (x) => { const v = dupTitle(x); if (v) titles.add(v); };
  const addA = (x) => { for (const a of dupArtists(x)) artists.add(a); };
  add(t.title); addA(t.artist); addA(dupFeatured(t.title));
  {
    // SoundCloud uploads (and some untagged files) are titled "Artist - Song"
    const m = /^(.+?)\s+[-\u2013\u2014|]\s+(.+)$/.exec(String(t.title || ''));
    if (m && /[a-z0-9]{2,}/.test(dupFold(m[2]).replace(DUP_FEAT, ' ').replace(DUP_NOISE, ' '))) { add(m[2]); addA(m[1]); }
  }
  const sig = { titles, artists, dur: +t.duration || 0, sc: t.remote === 'sc' };
  try { Object.defineProperty(t, '__sig', { value: sig, configurable: true, writable: true }); Object.defineProperty(t, '__sigFor', { value: t.title + '|' + t.artist, configurable: true, writable: true }); } catch {}
  return sig;
}
function dupArtistMatch(a, b) {
  for (const x of a.artists) for (const y of b.artists) {
    if (x === y) return true;
    if (x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x))) return true;
  }
  return false;
}
// Are two tracks the same song? Only compares across sources: two of your own files are never treated as duplicates.
function dupSame(t1, t2) {
  if (!t1 || !t2 || t1 === t2) return false;
  if (!t1.remote && !t2.remote) return false;
  const a = dupSig(t1), b = dupSig(t2);
  if (!a || !b || !a.titles.size || !b.titles.size) return false;
  let title = false;
  for (const x of a.titles) if (b.titles.has(x)) { title = true; break; }
  if (!title) return false;
  const both = a.dur > 0 && b.dur > 0, diff = both ? Math.abs(a.dur - b.dur) : 0;
  if (both && diff > Math.max(6, 0.04 * Math.max(a.dur, b.dur))) return false; // different length: probably a different version
  if (dupArtistMatch(a, b)) return true;
  // SoundCloud uploads from label / repost accounts: accept when the length matches almost exactly
  return (a.sc || b.sc) && both && diff <= 2 && [...a.titles].some((x) => x.length >= 6);
}

/* ---------- Your music files, indexed by title ---------- */
function dupLocalIndex() {
  if (DUP.idxFor === L.tracks && DUP.idxPr === S.profile + (typeof PFS !== 'undefined' && PFS ? PFS.key : '') && DUP.idx) return DUP.idx;
  const idx = new Map();
  for (const t of L.tracks) if (!t.owner && (typeof profSees !== 'function' || profSees(t))) for (const k of dupSig(t).titles) { if (!idx.has(k)) idx.set(k, []); idx.get(k).push(t); }
  DUP.idxFor = L.tracks; DUP.idxPr = S.profile + (typeof PFS !== 'undefined' && PFS ? PFS.key : ''); DUP.idx = idx;
  return idx;
}
function dupLocalFor(t) {
  const idx = dupLocalIndex(), seen = new Set(), hits = [];
  for (const k of dupSig(t).titles) for (const c of idx.get(k) || []) if (!seen.has(c.path)) { seen.add(c.path); if (dupSame(t, c)) hits.push(c); }
  if (!hits.length) return null;
  // Closest length wins
  const d = +t.duration || 0;
  hits.sort((x, y) => (d ? Math.abs((x.duration || 0) - d) - Math.abs((y.duration || 0) - d) : 0));
  return hits[0];
}

/* ---------- Adding to a playlist ---------- */
// Adds keys to pl.tracks. A copy from a lower-priority source is skipped; a higher-priority one replaces the existing copy in place.
function dupMerge(pl, keys) {
  const r = { added: 0, already: 0, skipped: [], replaced: [] };
  for (const k of keys) {
    if (pl.tracks.includes(k)) { r.already++; continue; }
    const t = L.tMap.get(k);
    const j = t ? pl.tracks.findIndex((x) => dupSame(t, L.tMap.get(x))) : -1;
    if (j < 0) { pl.tracks.push(k); r.added++; continue; }
    const old = L.tMap.get(pl.tracks[j]);
    if (dupRank(t) > dupRank(old)) { r.replaced.push({ from: old, to: t }); pl.tracks[j] = k; }
    else r.skipped.push({ t, kept: old });
  }
  return r;
}
function dupToast(pl, r, total) {
  const parts = [];
  if (r.added) parts.push(total > 1 ? `Added ${r.added} song${r.added === 1 ? '' : 's'} to ${pl.name}` : `Added to ${pl.name}`);
  if (r.replaced.length) parts.push(r.replaced.length === 1 ? `swapped the ${dupSrc(r.replaced[0].from)} copy of \u201c${r.replaced[0].to.title}\u201d for ${r.replaced[0].to.remote ? 'the ' + dupSrc(r.replaced[0].to) + ' version' : 'your file'}` : `swapped ${r.replaced.length} songs for better versions`);
  if (r.skipped.length) {
    const s = r.skipped;
    parts.push(s.length === 1 ? `skipped \u201c${s[0].t.title}\u201d (already there from ${dupSrc(s[0].kept)})` : `skipped ${s.length} duplicates already in the playlist`);
  }
  if (!parts.length) { toast(`Already in ${pl.name}`); return; }
  let msg = parts.join(', '); msg = msg[0].toUpperCase() + msg.slice(1);
  toast(msg, parts.length > 1 ? 4500 : 3000);
}
function dupAfter(pl) {
  save(); renderSidebar();
  if (typeof mixPrune === 'function') mixPrune();
  if (mview.name === 'playlist' && mview.id === pl.id) { const m = $('#main'), st = m.scrollTop; renderMain(); m.scrollTop = st; }
}
// Route every "add to playlist" path through the duplicate check
mixAddTo = function (pl, keys) { const r = dupMerge(pl, keys); dupAfter(pl); DUP.last = r; return r.added + r.replaced.length; };
Object.assign(A, {
  mixAddPl: (el) => {
    closeMenu(); const pl = S.playlists.find((p) => p.id === el.dataset.pl); if (!pl) return;
    const keys = mixKeysFrom(el); if (!keys.length) return;
    const r = dupMerge(pl, keys); dupAfter(pl); dupToast(pl, r, keys.length);
  },
  mAddPl: (el) => {
    const pl = S.playlists.find((p) => p.id === el.dataset.pl); closeMenu(); if (!pl) return;
    const r = dupMerge(pl, [el.dataset.path]); dupAfter(pl); dupToast(pl, r, 1);
  },
  mAlbumPl: (el) => {
    const a = L.albums.get(el.dataset.id); const pl = S.playlists.find((p) => p.id === el.dataset.pl); closeMenu(); if (!a || !pl) return;
    const r = dupMerge(pl, a.tracks.map((t) => t.path)); dupAfter(pl); dupToast(pl, r, a.tracks.length);
  },
});
{
  const origNew = A.mixNewPl;
  A.mixNewPl = (el) => {
    const keys = mixKeysFrom(el);
    if (keys.length <= 1) return origNew(el);
    closeMenu();
    promptDialog('Create playlist', `My Playlist #${S.playlists.length + 1}`, (name) => {
      const p = { id: 'pl' + Date.now().toString(36), name, tracks: [], created: Date.now() };
      const r = dupMerge(p, keys);
      S.playlists.push(p); save(); renderSidebar(); dupToast(p, r, keys.length);
    }, 'Create');
  };
}

/* ---------- Scan a playlist ---------- */
function dupScan(pl) {
  const keys = pl.tracks.slice();
  const swaps = [];   // streaming song -> your file
  const removes = []; // extra copies
  const swapBy = new Map();
  const after = keys.map((k) => {
    if (swapBy.has(k)) return swapBy.get(k);
    const t = L.tMap.get(k);
    if (t && t.remote) { const f = dupLocalFor(t); if (f) { swaps.push({ i: swaps.length, key: k, t, file: f }); swapBy.set(k, f.path); return f.path; } }
    return k;
  });
  // Duplicates after the swaps: keep the best copy (first one if they tie)
  const keep = new Map(); // index -> true
  const groups = [];
  for (let i = 0; i < after.length; i++) {
    const t = L.tMap.get(after[i]); if (!t) continue;
    let g = groups.find((G) => G.key === after[i] || dupSame(t, G.best));
    if (!g) { groups.push({ key: after[i], best: t, bestI: i, members: [i] }); continue; }
    g.members.push(i);
    if (dupRank(t) > dupRank(g.best)) { g.best = t; g.bestI = i; g.key = after[i]; }
  }
  for (const g of groups) for (const i of g.members) if (i !== g.bestI) {
    const orig = L.tMap.get(keys[i]);
    removes.push({ i: removes.length, idx: i, key: keys[i], t: orig, kept: g.best, same: after[i] === g.key });
  }
  return { pl, keys, swaps, removes };
}
const dupRowArt = (t) => `<div class="dup-art">${trackArt(t)}</div>`;
function dupScanDialog(pl) {
  const sc = DUP.scan = dupScan(pl);
  if (typeof friendItems === 'function') friendItems();
  const better = typeof FR === 'object' && FR.better ? [...new Set(pl.tracks)].map((k) => FR.better.get(k)).filter(Boolean) : [];
  DUP.better = better;
  if (!sc.swaps.length && !sc.removes.length && !better.length) { toast(`No duplicates in ${pl.name}`, 3500); return; }
  const sw = sc.swaps.map((s) => `<label class="dup-row"><input type="checkbox" data-dup="s" data-i="${s.i}" checked>${dupRowArt(s.t)}<div class="dup-txt"><b>${esc(s.t.title)}</b><span>${esc(s.t.artist)}</span></div><div class="dup-to"><span class="mix-badge ${s.t.remote}">${s.t.remote === 'tidal' ? 'TIDAL' : 'SOUNDCLOUD'}</span><span class="dup-arrow">\u2192</span><span class="dup-file" title="${esc(s.file.path)}">Your file \u00b7 ${esc(s.file.album || baseName(s.file.path))}</span></div></label>`).join('');
  const rm = sc.removes.map((r) => `<label class="dup-row"><input type="checkbox" data-dup="r" data-i="${r.i}" checked>${dupRowArt(r.t)}<div class="dup-txt"><b>${esc(r.t.title)}</b><span>${esc(r.t.artist)}</span></div><div class="dup-to">${r.same ? 'Same song listed twice' : `Remove the ${esc(dupSrc(r.t))} copy, keep ${r.kept.remote ? 'the ' + esc(dupSrc(r.kept)) + ' one' : 'your file'}`}</div></label>`).join('');
  showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog wide" id="dupDlg"><h2>Scan \u201c${esc(pl.name)}\u201d</h2><p>Untick anything that doesn\u2019t look right. Nothing changes until you press Apply.</p>
    ${sc.swaps.length ? `<h3 class="dup-h">Play from your files instead (${sc.swaps.length})</h3><div class="dup-list">${sw}</div>` : ''}
    ${sc.removes.length ? `<h3 class="dup-h">Duplicates to remove (${sc.removes.length})</h3><div class="dup-list">${rm}</div>` : ''}
    ${better.length ? frBetterSection(better) : ''}
    <div class="row"><button class="pill" data-action="closeOverlay">Cancel</button><button class="btn accent" data-action="dupApply">Apply</button></div></div></div>`);
}
function dupApply() {
  const pick = (DUP.better || []).filter((b, i) => { const x = $(`#dupDlg input[data-dup="b"][data-i="${i}"]`); return x && x.checked; });
  DUP.better = null;
  if (pick.length) setTimeout(() => frBetterApply(pick), 0);
  const sc = DUP.scan; if (!sc) { closeOverlay(); return; }
  if (!sc.swaps.length && !sc.removes.length) { closeOverlay(); return; }
  const pl = S.playlists.find((p) => p.id === sc.pl.id); if (!pl) return closeOverlay();
  if (pl.tracks.join('\n') !== sc.keys.join('\n')) { closeOverlay(); toast('The playlist changed while you were reviewing. Scan it again.'); return; }
  const on = (kind, i) => { const b = $(`#dupDlg input[data-dup="${kind}"][data-i="${i}"]`); return !b || b.checked; };
  const swapOf = new Map(sc.swaps.filter((s) => on('s', s.i)).map((s) => [s.key, s.file.path]));
  const drop = new Set(sc.removes.filter((r) => on('r', r.i)).map((r) => r.idx));
  const out = [];
  sc.keys.forEach((k, i) => { if (drop.has(i)) return; const nk = swapOf.get(k) || k; if (!out.includes(nk)) out.push(nk); });
  const nSw = swapOf.size, nRm = sc.keys.length - out.length;
  DUP.undo = { id: pl.id, tracks: sc.keys.slice() };
  pl.tracks = out;
  // Keep Liked Songs and the queue pointing at the same songs too, if they used a swapped streaming copy
  closeOverlay(); dupAfter(pl);
  toast([nSw ? `${nSw} song${nSw === 1 ? '' : 's'} now play${nSw === 1 ? 's' : ''} from your files` : '', nRm ? `removed ${nRm} duplicate${nRm === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'No changes', 4000);
}
Object.assign(A, {
  dupScan: (el) => { const pl = S.playlists.find((p) => p.id === el.dataset.id); if (pl) dupScanDialog(pl); },
  dupApply: () => dupApply(),
  dupUndo: () => { const u = DUP.undo; if (!u) return; const pl = S.playlists.find((p) => p.id === u.id); if (!pl) return; pl.tracks = u.tracks; DUP.undo = null; dupAfter(pl); toast('Scan changes undone'); },
});
// "Scan playlist" button on playlist pages (only once the playlist has songs)
{
  const origPV = playlistView;
  playlistView = function (p) {
    let html = origPV(p);
    if (p && p.tracks.length) {
      const undo = DUP.undo && DUP.undo.id === p.id ? `<button class="pill" data-action="dupUndo" title="Put the playlist back the way it was before the last scan">Undo scan</button>` : '';
      html = html.replace(`<button class="pill" data-action="renamePlaylist"`, `<button class="pill" data-action="dupScan" data-id="${p.id}" title="Find duplicate songs, and streaming songs you have as files">Scan playlist</button>${undo}<button class="pill" data-action="renamePlaylist"`);
    }
    return html;
  };
}
