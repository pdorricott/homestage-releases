/* Homestage 1.40: profiles, year in review, radio, smart playlists, subtitle tools, continue from the phone,
   friend activity and watch together. Hooks in app.js call into here with typeof checks. */
'use strict';

/* ---------- Profiles ----------
   Like separate accounts: each profile has its own folders (shared with others only through a profile group),
   playlists, likes, history, watch progress, My List, play counts, stats and recommendations. The active profile's data lives at the top of S, where the rest of the
   app already reads it; the others wait in S.pdata until someone switches to them. */
const PFIELDS = ['playlists', 'liked', 'recent', 'vprog', 'mylist', 'plays', 'listenDays', 'listenHours', 'years', 'recentQ', 'smart', 'libView', 'autoplay', 'history'];
const PCOLORS = ['#e50914', '#1db954', '#2e77d0', '#f59b23', '#9b5de5', '#e05297', '#14b8a6', '#8d99ae'];
const pBlank = () => ({ playlists: [], liked: [], recent: [], vprog: {}, mylist: [], plays: {}, listenDays: {}, listenHours: new Array(24).fill(0), years: {}, recentQ: { music: [], video: [] }, smart: [], libView: 'all', autoplay: true, history: [] });
function profBoot() {
  if (!Array.isArray(S.profiles) || !S.profiles.length) S.profiles = [{ id: 'p0', name: 'Me', color: PCOLORS[0] }];
  if (!S.profiles.some((p) => p.id === S.profile)) S.profile = S.profiles[0].id;
  S.pdata = S.pdata && typeof S.pdata === 'object' ? S.pdata : {};
  delete S.pdata[S.profile];
  if (!Array.isArray(S.smart)) S.smart = [];
  // 1.40.2: folders belong to a profile. Folders from before then belong to the first profile.
  S.fown = S.fown && typeof S.fown === 'object' ? S.fown : {};
  for (const f of S.sources || []) if (!S.fown[f] || !S.profiles.some((p) => p.id === S.fown[f])) S.fown[f] = S.profiles[0].id;
  if (!Array.isArray(S.pgroups)) S.pgroups = [];
  yearsBackfill();
}
/* Profile libraries. A profile sees the folders it added, plus the folders of any profile group it is in.
   Friends' libraries show for profiles that have "Friends' libraries" on (the first profile by default). */
const pFriendsOn = (p) => (p ? (p.friends == null ? p.id === S.profiles[0].id : !!p.friends) : true);
function profFoldersOf(pid) {
  const out = new Set((S.sources || []).filter((f) => (S.fown || {})[f] === pid));
  for (const g of S.pgroups || []) if (g.members.includes(pid)) for (const f of g.folders) if ((S.sources || []).includes(f)) out.add(f);
  return (S.sources || []).filter((f) => out.has(f));
}
let PFS = null; // cache: { key, set, limited }
function pfsNow() {
  const key = S.profile + '|' + (S.sources || []).join('\n') + '|' + JSON.stringify(S.pgroups || []) + '|' + JSON.stringify(S.fown || {}) + '|' + pFriendsOn(profCur());
  if (PFS && PFS.key === key) return PFS;
  const fs = profFoldersOf(S.profile);
  PFS = { key, set: new Set(fs), friends: pFriendsOn(profCur()), limited: fs.length < (S.sources || []).length || !pFriendsOn(profCur()) };
  return PFS;
}
function profSees(x) { const c = pfsNow(); return x.owner ? c.friends : !x.source || c.set.has(x.source); }
function profLimited() { return !!(S.profiles && pfsNow().limited); }
function profFolders() { return profFoldersOf(S.profile); }
function profSeesFolder(f) { return pfsNow().set.has(f); }
function profOwns(f) { return (S.fown || {})[f] === S.profile; }
function profOwnFolder(f) { S.fown = S.fown || {}; S.fown[f] = S.profile; PFS = null; }
function profFolderGone(f) { if (S.fown) delete S.fown[f]; for (const g of S.pgroups || []) g.folders = g.folders.filter((x) => x !== f); PFS = null; }
function profFolderOwnerName(f) { const p = S.profiles.find((x) => x.id === (S.fown || {})[f]); return p ? p.name : 'another profile'; }
function profFolderNote(f) {
  if (!S.profiles || S.profiles.length < 2) return '';
  if (profOwns(f)) { const gs = (S.pgroups || []).filter((g) => g.folders.includes(f)).map((g) => g.name); return gs.length ? ` \u00b7 Shared in ${esc(gs.join(', '))}` : ''; }
  const gs = (S.pgroups || []).filter((g) => g.members.includes(S.profile) && g.folders.includes(f)).map((g) => g.name);
  return ` \u00b7 ${esc(profFolderOwnerName(f))}\u2019s, shared in ${esc(gs.join(', '))}`;
}
// For the phone: which folders each profile sees, and whether it sees friends (friends' files never go to phones)
function profVis() { const o = {}; for (const p of S.profiles || []) o[p.id] = profFoldersOf(p.id); return o; }
// the library changed for this profile: redo albums, artists and shows
function profLibChanged() { PFS = null; if (typeof buildIndexes === 'function') { buildIndexes(); if (typeof renderLibSwitch === 'function') renderLibSwitch(); renderAll(); } }
function profCur() { return S.profiles.find((p) => p.id === S.profile) || S.profiles[0]; }
// The data of one profile: the active one is S itself
function profData(pr) {
  if (!pr || pr === S.profile || !S.profiles || !S.profiles.some((p) => p.id === pr)) return S;
  const d = S.pdata[pr] || (S.pdata[pr] = pBlank());
  for (const [k, v] of Object.entries(pBlank())) if (d[k] == null) d[k] = v;
  return d;
}
function profSwitch(id) {
  if (id === S.profile || !S.profiles.some((p) => p.id === id)) return;
  const out = {}; for (const k of PFIELDS) out[k] = S[k];
  S.pdata[S.profile] = out;
  const inn = profData(id);
  for (const k of PFIELDS) S[k] = inn[k];
  delete S.pdata[id];
  S.profile = id;
  save();
  if (mview.name !== 'home') goM({ name: 'home' }, false);
  if (typeof vview !== 'undefined') vview = { name: 'home' };
  profBadge(); profLibChanged();
  toast(`Switched to ${profCur().name}`);
}
function profAvatar(p, size = 30) {
  return `<span class="pf-av" style="width:${size}px;height:${size}px;background:${esc(p.color || PCOLORS[0])};font-size:${Math.round(size * 0.45)}px">${esc(initials(p.name).slice(0, 1) || '?')}</span>`;
}
function profBadge() {
  let b = document.getElementById('pfBadge');
  const multi = S.profiles && S.profiles.length > 1;
  if (!b) {
    const set = document.querySelector('.topbar [data-action="library"]'); if (!set) return;
    b = document.createElement('button'); b.id = 'pfBadge'; b.className = 'icon-btn pf-badge'; b.dataset.action = 'pfMenu';
    set.parentNode.insertBefore(b, set);
  }
  b.hidden = !multi;
  if (multi) { const p = profCur(); b.innerHTML = profAvatar(p, 28); b.title = `Profile: ${p.name}`; b.setAttribute('aria-label', `Profile: ${p.name}. Switch profile`); }
}
// "Who's listening?" at start, when there is more than one profile and the window is shown
function profPicker(force) {
  if (!force && (!S.profiles || S.profiles.length < 2 || S.profAsk === false)) return;
  showOverlay(`<div class="pf-pick" role="dialog" aria-label="Choose a profile"><h1>Who\u2019s here?</h1><div class="pf-list">${S.profiles.map((p) => `<button class="pf-card" data-action="pfPick" data-id="${esc(p.id)}">${profAvatar(p, 110)}<b>${esc(p.name)}</b></button>`).join('')}</div>
    <button class="pill" data-action="pfManage">Manage profiles</button></div>`);
}
function profilesPageHTML() {
  const rows = S.profiles.map((p) => `<div class="toggle-row pf-row">${profAvatar(p, 36)}<div style="flex:1"><b>${esc(p.name)}${p.id === S.profile ? ' <small class="pf-cur">In use</small>' : ''}</b><span>${p.id === S.profile ? 'Active now' : 'Tap Use to switch'}</span></div>
    ${p.id === S.profile ? '' : `<button class="pill" data-action="pfPick" data-id="${esc(p.id)}">Use</button>`}
    <div class="pf-colors">${PCOLORS.map((c) => `<button class="pf-dot ${p.color === c ? 'on' : ''}" style="background:${c}" data-action="pfColor" data-id="${esc(p.id)}" data-c="${c}" aria-label="Color"></button>`).join('')}</div>
    <label class="pf-fr" title="Show friends' shared music and video in this profile"><input type="checkbox" data-change="pfFriends" data-id="${esc(p.id)}" ${pFriendsOn(p) ? 'checked' : ''}> Friends\u2019 libraries</label>
    <button class="pill" data-action="pfRename" data-id="${esc(p.id)}">Rename</button>${S.profiles.length > 1 ? `<button class="icon-btn" data-action="pfDelete" data-id="${esc(p.id)}" title="Delete profile" aria-label="Delete profile">${I.trash}</button>` : ''}</div>`).join('');
  const pn = (id) => (S.profiles.find((x) => x.id === id) || {}).name || '';
  const groups = (S.pgroups || []).map((g) => `<div class="pf-group"><div class="row" style="gap:8px"><input class="pf-gname" data-change="pgName" data-id="${esc(g.id)}" value="${esc(g.name)}" maxlength="30" aria-label="Group name"><span style="flex:1"></span><button class="icon-btn" data-action="pgDelete" data-id="${esc(g.id)}" title="Delete group" aria-label="Delete group">${I.trash}</button></div>
    <div class="pf-gcols"><div><b>People</b>${S.profiles.map((p) => `<label><input type="checkbox" data-change="pgMember" data-g="${esc(g.id)}" data-id="${esc(p.id)}" ${g.members.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}</div>
    <div><b>Folders</b>${(S.sources || []).map((f) => `<label title="${esc(f)}"><input type="checkbox" data-change="pgFolder" data-g="${esc(g.id)}" data-path="${esc(f)}" ${g.folders.includes(f) ? 'checked' : ''}> ${esc(baseName(f) || f)} <small>${esc(pn(S.fown[f]))}</small></label>`).join('') || '<small>No folders yet.</small>'}</div></div></div>`).join('');
  return `<h2>Profiles</h2><p class="set-lead">Each profile is its own account: its own folders, playlists, liked songs, smart playlists, watch progress, My List, play counts, recommendations, listening stats and year in review. A folder added in a profile belongs to it; other profiles see it only through a shared group.</p>
  <div class="set-card">${rows}<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn accent" data-action="pfAdd">${I.plus} Add profile</button></div></div>
  ${S.profiles.length > 1 ? `<h3 class="set-h">Shared groups</h3><div class="set-card"><p class="set-note" style="margin-top:0">Everyone in a group sees the group\u2019s folders in their library. Plays, likes and playlists stay separate.</p>${groups}<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="pill" data-action="pgAdd">${I.plus} New group</button></div></div>` : ''}
  <div class="set-card"><label class="toggle-row"><input type="checkbox" data-change="pfAsk" ${S.profAsk !== false ? 'checked' : ''}><div><b>Ask who\u2019s here when Homestage opens</b><span>Only when there is more than one profile.</span></div></label></div>
  <p class="set-note">On a phone, pick the profile in the phone\u2019s Settings. Each phone remembers its own choice.</p>`;
}
Object.assign(A, {
  pfMenu: (el) => { const r = el.getBoundingClientRect(); openMenu(r.right - 220, r.bottom + 6, `<div class="label">Profiles</div>${S.profiles.map((p) => `<button data-action="pfPick" data-id="${esc(p.id)}" class="${p.id === S.profile ? 'on' : ''}">${profAvatar(p, 22)} ${esc(p.name)}</button>`).join('')}<hr><button data-action="pfManage">Manage profiles</button>`); },
  pfPick: (el) => { closeMenu(); if ($('.pf-pick')) closeOverlay(); profSwitch(el.dataset.id); if ($('#setBody') && setPage === 'profiles') libraryDialog('profiles'); },
  pfManage: () => { closeMenu(); closeOverlay(); libraryDialog('profiles'); },
  pfAdd: () => promptDialog('Add profile', '', (name) => { const p = { id: 'p' + Date.now().toString(36), name: name.slice(0, 24), color: PCOLORS[S.profiles.length % PCOLORS.length], friends: false }; S.profiles.push(p); S.pdata[p.id] = pBlank(); save(); profBadge(); libraryDialog('profiles'); }, 'Add'),
  pfRename: (el) => { const p = S.profiles.find((x) => x.id === el.dataset.id); if (p) promptDialog('Rename profile', p.name, (name) => { p.name = name.slice(0, 24); save(); profBadge(); libraryDialog('profiles'); }); },
  pfColor: (el) => { const p = S.profiles.find((x) => x.id === el.dataset.id); if (p) { p.color = el.dataset.c; save(); profBadge(); libraryDialog('profiles'); } },
  pfDelete: (el) => {
    const p = S.profiles.find((x) => x.id === el.dataset.id); if (!p) return;
    confirmDialog(`Delete ${p.name}?`, `Its playlists, liked songs, watch progress and stats are removed. Its folders move to ${esc(S.profiles.find((x) => x.id !== p.id).name)}. Your files are not touched.`, () => {
      if (p.id === S.profile) profSwitch(S.profiles.find((x) => x.id !== p.id).id);
      S.profiles = S.profiles.filter((x) => x.id !== p.id); delete S.pdata[p.id];
      // their folders go to the first profile left; nothing leaves the library
      for (const [f, o] of Object.entries(S.fown || {})) if (o === p.id) S.fown[f] = S.profiles[0].id;
      for (const g of S.pgroups || []) g.members = g.members.filter((x) => x !== p.id);
      save(); profBadge(); profLibChanged(); libraryDialog('profiles');
    });
  },
});
Object.assign(A, {
  pgAdd: () => { S.pgroups = S.pgroups || []; S.pgroups.push({ id: 'g' + Date.now().toString(36), name: 'Family', members: [S.profile], folders: [] }); save(); libraryDialog('profiles'); },
  pgDelete: (el) => { S.pgroups = (S.pgroups || []).filter((g) => g.id !== el.dataset.id); save(); profLibChanged(); libraryDialog('profiles'); },
});
document.addEventListener('change', (e) => {
  const d = e.target.dataset, ch = d.change;
  if (ch === 'pfAsk') { S.profAsk = e.target.checked; save(); }
  const g = (S.pgroups || []).find((x) => x.id === (d.g || d.id));
  if (ch === 'pfFriends') { const p = S.profiles.find((x) => x.id === d.id); if (p) { p.friends = e.target.checked; save(); profLibChanged(); } }
  else if (ch === 'pgName' && g) { g.name = e.target.value.trim().slice(0, 30) || 'Group'; save(); }
  else if (ch === 'pgMember' && g) { g.members = g.members.filter((x) => x !== d.id); if (e.target.checked) g.members.push(d.id); save(); profLibChanged(); }
  else if (ch === 'pgFolder' && g) { g.folders = g.folders.filter((x) => x !== d.path); if (e.target.checked) g.folders.push(d.path); save(); profLibChanged(); }
});

/* ---------- Year in review ----------
   S.years[year] = { s: { song path: plays }, v: { video path: seconds watched } }, kept from 1.40 on.
   Play counts started in December 2026, so this year's are filled in from them once. */
function yearsBackfill() {
  S.years = S.years && typeof S.years === 'object' ? S.years : {};
  if (S.yearsFilled) return;
  S.yearsFilled = true;
  const fill = (D) => {
    D.years = D.years || {};
    for (const [p, x] of Object.entries(D.plays || {})) {
      if (!x || !x[0] || !x[1]) continue;
      const y = String(new Date(x[1]).getFullYear()), Y = D.years[y] || (D.years[y] = { s: {}, v: {} });
      if (!Y.s[p]) Y.s[p] = x[0];
    }
    for (const [p, x] of Object.entries(D.vprog || {})) {
      if (!x || !x.at || !x.t) continue;
      const y = String(new Date(x.at).getFullYear()), Y = D.years[y] || (D.years[y] = { s: {}, v: {} });
      if (!Y.v[p]) Y.v[p] = Math.round(x.done ? x.d || x.t : x.t);
    }
  };
  fill(S); for (const id of Object.keys(S.pdata || {})) fill(S.pdata[id]);
}
function yearOf(D) { const y = String(new Date().getFullYear()); D.years = D.years || {}; return D.years[y] || (D.years[y] = { s: {}, v: {} }); }
// a friend's file is only in the library while they are connected, so keep enough to show it in Year in review anyway
function yearsMeta(Y, p) {
  if (!/^friend:/.test(p)) return;
  Y.m = Y.m || {}; if (Y.m[p]) return;
  const t = L.tMap.get(p); if (t) { const a = L.albums.get(t.albumId); Y.m[p] = { k: 's', title: t.title, artist: t.artist, album: (a && a.name) || t.album || '', duration: t.duration || 0, genre: trackGenre(t) || '' }; return; }
  const v = L.vMap.get(p); if (v) Y.m[p] = { k: 'v', type: v.type, title: v.title, show: v.show || (L.shows.get(v.showId) || {}).title || '' };
}
function yearsAddSongs(D, paths) { const Y = yearOf(D); for (const p of paths) { Y.s[p] = (Y.s[p] || 0) + 1; yearsMeta(Y, p); } }
function yearsAddVideo(D, p, secs, max) { const Y = yearOf(D); Y.v[p] = max ? Math.max(Y.v[p] || 0, secs) : (Y.v[p] || 0) + secs; yearsMeta(Y, p); }
// a song or video for Year in review: from the library, or from what was kept when it was played
function yirTrack(Y, p) { const t = L.tMap.get(p); if (t) return t; const m = Y.m && Y.m[p]; return m && m.k === 's' ? { title: m.title, artist: m.artist, duration: m.duration, albumId: 'fm:' + lc(m.album + '|' + m.artist), _album: m.album, _genre: m.genre } : null; }
function yirVideo(Y, p) { const v = L.vMap.get(p); if (v) return v; const m = Y.m && Y.m[p]; return m && m.k === 'v' ? { type: m.type, title: m.title, showId: 'fs:' + lc(m.show), _show: m.show } : null; }
// Seconds of video watched here, counted while the player plays
setInterval(() => {
  if (typeof vp === 'undefined' || !vp || !vp.video || vp.video.paused) return;
  yearsAddVideo(S, vp.v.path, 5);
  if (Math.random() < 0.2) save();
}, 5000);
let yirYear = null;
function yirHTML() {
  const ys = Object.keys(S.years || {}).sort().reverse();
  const cur = String(new Date().getFullYear());
  if (!ys.includes(cur)) ys.unshift(cur);
  const y = yirYear && ys.includes(yirYear) ? yirYear : ys[0];
  const Y = (S.years || {})[y] || { s: {}, v: {} };
  const songs = Object.entries(Y.s).map(([p, n]) => [yirTrack(Y, p), n]).filter((x) => x[0]);
  const plays = songs.reduce((n, x) => n + x[1], 0);
  const mins = Math.round(songs.reduce((n, [t, k]) => n + k * (t.duration || 0), 0) / 60);
  const add = (m, k, n, o) => { if (!k) return; const e = m.get(k) || { n: 0, o }; e.n += n; m.set(k, e); };
  const ar = new Map(), al = new Map(), gn = new Map();
  for (const [t, n] of songs) { add(ar, t.artist, n, t); add(al, t.albumId, n, L.albums.get(t.albumId) || (t._album ? { name: t._album, artist: t.artist } : null)); const g = t._genre !== undefined ? t._genre : trackGenre(t); if (g) add(gn, g, n); }
  const top = (m) => [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  const tA = top(ar), tAl = top(al).filter((x) => x[1].o), tG = top(gn);
  const tS = songs.slice().sort((a, b) => b[1] - a[1]).slice(0, 5);
  // months from the daily log
  const mon = new Array(12).fill(0);
  for (const [d, x] of Object.entries(S.listenDays || {})) if (d.startsWith(y + '-')) mon[+d.slice(5, 7) - 1] += x[1] || 0;
  const bm = mon.indexOf(Math.max(...mon));
  const mName = (i) => new Date(2000, i, 1).toLocaleString(undefined, { month: 'long' });
  const vids = Object.entries(Y.v).map(([p, s]) => [yirVideo(Y, p), s]).filter((x) => x[0]);
  const vsec = vids.reduce((n, x) => n + x[1], 0);
  const shows = new Map(); let movies = 0;
  for (const [v, s] of vids) { if (v.type === 'episode') add(shows, v.showId, s, L.shows.get(v.showId) || (v._show ? { title: v._show } : null)); else movies++; }
  const tSh = top(shows).filter((x) => x[1].o);
  const eps = vids.filter((x) => x[0].type === 'episode').length;
  const chips = `<div class="chips st-range">${ys.map((x) => `<button class="chip ${x === y ? 'on' : ''}" data-action="yirYear" data-id="${x}">${x}</button>`).join('')}</div>`;
  const big = (v, l) => `<div class="yir-big"><b>${v}</b><span>${l}</span></div>`;
  const list = (rows) => rows.length ? `<ol class="yir-list">${rows.join('')}</ol>` : '<p class="st-empty">Nothing yet.</p>';
  const empty = !plays && !vsec;
  return `<h2>Year in review</h2><p class="set-lead">Your ${esc(y)} in music and video${S.profiles.length > 1 ? ` for ${esc(profCur().name)}` : ''}.</p>${chips}
  ${empty ? '<div class="set-card"><p class="st-empty">Nothing played in this year yet.</p></div>' : `
  <div class="yir-hero" style="--c:${esc(profCur().color || '#1db954')}">
    ${big(mins.toLocaleString(), 'minutes of music')}${big(plays.toLocaleString(), plays === 1 ? 'song played' : 'songs played')}${big(statsHours(vsec), 'of TV and movies')}
  </div>
  <div class="st-cols">
    <div class="set-card yir-card"><h3 class="set-h">Top artist</h3>${tA[0] ? `<div class="yir-one">${(() => { const a = [...L.artists.values()].find((x) => x.name === tA[0][0]); return a ? artistArt(a) : ''; })()}<div><b>${esc(tA[0][0])}</b><span>${playsTxt(tA[0][1].n)}</span></div></div>` : '<p class="st-empty">Nothing yet.</p>'}
      ${list(tA.slice(1, 5).map(([n, e]) => `<li><b>${esc(n)}</b><span>${playsTxt(e.n)}</span></li>`))}</div>
    <div class="set-card yir-card"><h3 class="set-h">Top songs</h3>${list(tS.map(([t, n]) => `<li><b>${esc(t.title)}</b><span>${esc(t.artist)} \u00b7 ${playsTxt(n)}</span></li>`))}</div>
  </div>
  <div class="st-cols">
    <div class="set-card yir-card"><h3 class="set-h">Top albums</h3>${list(tAl.slice(0, 5).map(([, e]) => `<li><b>${esc(e.o.name)}</b><span>${esc(e.o.artist || '')} \u00b7 ${playsTxt(e.n)}</span></li>`))}</div>
    <div class="set-card yir-card"><h3 class="set-h">Your year</h3><ul class="yir-facts">
      ${tG[0] ? `<li>Top genre <b>${esc(tG[0][0])}</b></li>` : ''}
      ${mon[bm] ? `<li>Biggest month <b>${mName(bm)}</b> (${statsHours(mon[bm])})</li>` : ''}
      <li>Artists <b>${tA.length.toLocaleString()}</b></li>
      ${tSh[0] ? `<li>Most watched show <b>${esc(tSh[0][1].o.title)}</b> (${statsHours(tSh[0][1].n)})</li>` : ''}
      ${eps ? `<li>Episodes watched <b>${eps.toLocaleString()}</b></li>` : ''}${movies ? `<li>Movies watched <b>${movies.toLocaleString()}</b></li>` : ''}
    </ul></div>
  </div>
  ${tS.length ? `<div class="row" style="justify-content:flex-start"><button class="btn accent" data-action="yirPlay" data-id="${esc(y)}">Play your top songs of ${esc(y)}</button></div>` : ''}`}
  <p class="set-note">Counts from 1.40 on are exact. Earlier ${esc(cur)} plays come from your play counts.</p>`;
}
Object.assign(A, {
  yirYear: (el) => { yirYear = el.dataset.id; libraryDialog('year'); },
  yirPlay: (el) => { const Y = S.years[el.dataset.id] || { s: {} }; const ps = Object.entries(Y.s).sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter((p) => L.tMap.has(p)).slice(0, 50); closeOverlay(); if (S.mode !== 'music') setMode('music'); playList(ps, 0, { shuffle: false }); },
});

/* ---------- Radio ----------
   Songs like a starting song, artist or album, from your own library: the same artist, then the same genre,
   then songs from nearby years, weighted toward what you play and like. */
function trackGenre(t) {
  const g = t.genre || ((L.albums.get(t.albumId) || {}).online || {}).genre || '';
  return String(g).split(/[;,/]/)[0].trim().toLowerCase();
}
function radioPick(seeds, n = 50, avoid = new Set()) {
  seeds = seeds.filter(Boolean); if (!seeds.length) return [];
  const artists = new Set(seeds.map((t) => lc(t.artist || ''))), genres = new Set(seeds.map(trackGenre).filter(Boolean));
  const yrs = seeds.map((t) => +t.year).filter(Boolean), y0 = yrs.length ? yrs.reduce((a, b) => a + b, 0) / yrs.length : 0;
  const liked = new Set(S.liked || []), P = S.plays || {};
  const scored = [];
  for (const t of vTracks()) {
    if (avoid.has(t.path) || t.remote) continue;
    let s = 0;
    if (artists.has(lc(t.artist || ''))) s += 5;
    const g = trackGenre(t); if (g && genres.has(g)) s += 4;
    if (y0 && t.year) s += Math.max(0, 2 - Math.abs(t.year - y0) / 5);
    if (liked.has(t.path)) s += 1.5;
    if (P[t.path]) s += Math.min(1.5, Math.log10(1 + P[t.path][0]));
    if (s < 2) continue;
    scored.push([t, s + Math.random() * 2.5]);
  }
  scored.sort((a, b) => b[1] - a[1]);
  // no more than three in a row from one artist
  const out = [], run = [];
  for (const [t] of scored) { if (out.length >= n) break; const a = lc(t.artist || ''); if (run.length >= 3 && run.every((x) => x === a)) continue; out.push(t.path); run.push(a); if (run.length > 3) run.shift(); }
  return out;
}
const RADIO = { on: false, name: '' };
function radioStart(seeds, name) {
  const first = seeds[0]; if (!first) return;
  const rest = radioPick(seeds, 50, new Set(seeds.map((t) => t.path)));
  RADIO.on = true; RADIO.name = name;
  if (S.mode !== 'music') setMode('music');
  playList([first.path, ...rest], 0, { shuffle: false });
  toast(`${name} radio`);
}
// The queue ran out: keep going with similar songs (Settings > Playback > Autoplay similar songs)
function radioContinue() {
  if (S.autoplay === false) return false;
  const recent = queue.slice(Math.max(0, queue.length - 5)).map((p) => L.tMap.get(p)).filter((t) => t && !t.remote);
  if (!recent.length) return false;
  const more = radioPick(recent, 25, new Set(queue.slice(-300)));
  if (!more.length) return false;
  queue.push(...more); qi++; startTrack(); renderQueue();
  return true;
}
Object.assign(A, {
  radioSong: (el) => { closeMenu(); const t = L.tMap.get(el.dataset.path); if (t) radioStart([t], t.title); },
  radioArtist: (el) => { const a = L.artists.get(el.dataset.id); if (!a) return; const ts = [...a.tracks]; radioStart([ts[Math.floor(Math.random() * ts.length)], ...ts.slice(0, 5)], a.name); },
  radioAlbum: (el) => { const a = L.albums.get(el.dataset.id); if (a) radioStart([a.tracks[0], ...a.tracks.slice(1, 6)], a.name); },
});

/* ---------- Smart playlists ----------
   Rules that fill themselves: S.smart = [{ id, name, match: 'all'|'any', rules: [{ f, op, v }], sort, limit }] */
const SMART_F = [
  ['plays', 'Plays', 'num'], ['lastplayed', 'Last played (days ago)', 'num'], ['added', 'Added (days ago)', 'num'],
  ['genre', 'Genre', 'text'], ['artist', 'Artist', 'text'], ['album', 'Album', 'text'], ['title', 'Title', 'text'],
  ['year', 'Year', 'num'], ['liked', 'Liked', 'bool'], ['minutes', 'Length (minutes)', 'num'], ['lossless', 'Lossless', 'bool'], ['never', 'Never played', 'bool'],
];
const SMART_OPS = { num: [['gt', 'more than'], ['lt', 'less than'], ['eq', 'is']], text: [['has', 'contains'], ['is', 'is'], ['not', 'does not contain']], bool: [['yes', 'yes'], ['no', 'no']] };
const SMART_SORT = [['random', 'Random'], ['plays', 'Most played'], ['recent', 'Recently played'], ['added', 'Recently added'], ['title', 'Title'], ['artist', 'Artist'], ['year', 'Year']];
function smartVal(t, f, D = S) {
  const P = (D.plays || {})[t.path];
  switch (f) {
    case 'plays': return P ? P[0] : 0;
    case 'lastplayed': return P && P[1] ? (Date.now() - P[1]) / 864e5 : Infinity;
    case 'added': return t.mtime ? (Date.now() - t.mtime) / 864e5 : Infinity;
    case 'genre': return trackGenre(t);
    case 'artist': return lc(t.artist || ''); case 'album': return lc(t.album || ''); case 'title': return lc(t.title || '');
    case 'year': return +t.year || 0;
    case 'liked': return (D.liked || []).includes(t.path);
    case 'minutes': return (t.duration || 0) / 60;
    case 'lossless': return !!(t.af && t.af.lossless) || /\.(flac|wav|alac|aiff?)$/i.test(t.path);
    case 'never': return !P || !P[0];
  }
  return null;
}
function smartTest(t, r, D) {
  const x = smartVal(t, r.f, D), kind = (SMART_F.find((f) => f[0] === r.f) || [])[2];
  if (kind === 'bool') return r.op === 'no' ? !x : !!x;
  if (kind === 'num') { const v = +r.v; if (!isFinite(v)) return true; return r.op === 'gt' ? x > v : r.op === 'lt' ? x < v : Math.round(x) === v; }
  const v = lc(String(r.v || '')); if (!v) return true;
  return r.op === 'is' ? x === v : r.op === 'not' ? !String(x).includes(v) : String(x).includes(v);
}
function smartTracksFor(D, sp) { return smartTracks(sp, D).map((t) => t.path); }
function smartTracks(sp, D = S) {
  if (!sp) return [];
  const rules = (sp.rules || []).filter((r) => r && r.f);
  let ts = vTracks().filter((t) => !t.remote && !t.owner && (!rules.length || (sp.match === 'any' ? rules.some((r) => smartTest(t, r, D)) : rules.every((r) => smartTest(t, r, D)))));
  const P = D.plays || {};
  const by = {
    plays: (a, b) => ((P[b.path] || [0])[0] - (P[a.path] || [0])[0]), recent: (a, b) => ((P[b.path] || [0, 0])[1] - (P[a.path] || [0, 0])[1]),
    added: (a, b) => (b.mtime || 0) - (a.mtime || 0), title: (a, b) => a.title.localeCompare(b.title), artist: (a, b) => a.artist.localeCompare(b.artist) || a.album.localeCompare(b.album) || (a.track ?? 999) - (b.track ?? 999), year: (a, b) => (b.year || 0) - (a.year || 0),
  }[sp.sort];
  if (by) ts.sort(by); else ts = ts.map((t) => [t, hashStr(t.path + sp.id + new Date().toDateString())]).sort((a, b) => a[1] - b[1]).map((x) => x[0]); // random, but the same all day
  return sp.limit > 0 ? ts.slice(0, sp.limit) : ts;
}
const SMART_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
function smartSidebarHTML() {
  return (S.smart || []).map((sp) => `<button class="pl-item ${mview.name === 'smart' && mview.id === sp.id ? 'on' : ''}" data-action="go" data-view="smart" data-id="${esc(sp.id)}" title="${esc(sp.name)}"><div class="pl-thumb"><div class="art" style="${gradFor(sp.id)};color:#fff">${SMART_ICON}</div></div><div class="pl-meta"><b>${esc(sp.name)}</b><span>Smart playlist</span></div></button>`).join('');
}
function smartView(sp) {
  if (!sp) return musicHome();
  const ts = smartTracks(sp), lid = 'smart:' + sp.id;
  const desc = (sp.rules || []).map((r) => { const f = SMART_F.find((x) => x[0] === r.f); if (!f) return ''; const op = (SMART_OPS[f[2]].find((o) => o[0] === r.op) || [, ''])[1]; return f[2] === 'bool' ? `${f[1]}: ${op}` : `${f[1]} ${op} ${r.v}`; }).filter(Boolean).join(sp.match === 'any' ? ' or ' : ', ');
  return `${backBtn()}${heroM({ kind: 'Smart playlist', title: sp.name, sub: `${ts.length} songs${ts.length ? ', ' + totalDur(ts) : ''}${desc ? ' \u00b7 ' + esc(desc) : ''}`, art: `<div class="art" style="${gradFor(sp.id)};color:#fff">${SMART_ICON.replace(/18/g, '72')}</div>`, color: colorFor(sp.id) })}
  <div class="actions">${ts.length ? `<button class="fab big" data-action="smartPlay" data-id="${esc(sp.id)}">${I.playL}</button><button class="ghost" data-action="shuffleList" data-list="${lid}" title="Shuffle play">${I.shuffle.replace(/18/g, '28')}</button>` : ''}<button class="pill" data-action="smartEdit" data-id="${esc(sp.id)}">Edit rules</button><button class="pill" data-action="smartDelete" data-id="${esc(sp.id)}">Delete</button></div>
  ${ts.length ? trackTable(ts, lid, {}) : `<div class="empty" style="padding-top:30px"><p>No songs match these rules yet.</p></div>`}`;
}
function smartRuleRow(r, i) {
  const f = SMART_F.find((x) => x[0] === r.f) || SMART_F[0], ops = SMART_OPS[f[2]];
  return `<div class="sm-rule" data-i="${i}"><select class="select" data-change="smF" data-i="${i}">${SMART_F.map(([k, l]) => `<option value="${k}" ${k === f[0] ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select class="select" data-change="smOp" data-i="${i}">${ops.map(([k, l]) => `<option value="${k}" ${k === r.op ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${f[2] === 'bool' ? '<span style="flex:1"></span>' : `<input type="${f[2] === 'num' ? 'number' : 'text'}" class="sm-v" data-i="${i}" value="${esc(r.v ?? '')}" placeholder="${f[2] === 'num' ? '0' : 'text'}">`}
    <button type="button" class="icon-btn" data-action="smDelRule" data-i="${i}" aria-label="Remove rule">${I.close}</button></div>`;
}
let SMD = null;
function smartDialog(sp) {
  SMD = sp ? JSON.parse(JSON.stringify(sp)) : { id: 'sp' + Date.now().toString(36), name: 'My smart playlist', match: 'all', rules: [{ f: 'plays', op: 'gt', v: 5 }], sort: 'plays', limit: 50, isNew: true };
  smartDraw();
}
function smartDraw() {
  const d = SMD;
  const n = smartTracks(d).length;
  showOverlay(`<div class="scrim" data-action="scrimClose"><form class="dialog sm-dlg" id="smDlg"><h2>${d.isNew ? 'New smart playlist' : 'Edit smart playlist'}</h2><p>Songs that match your rules are added and removed by themselves.</p>
    <input type="text" id="smName" value="${esc(d.name)}" maxlength="60" aria-label="Name">
    <div class="sm-match">Match <select class="select" data-change="smMatch"><option value="all" ${d.match !== 'any' ? 'selected' : ''}>all</option><option value="any" ${d.match === 'any' ? 'selected' : ''}>any</option></select> of these rules</div>
    <div id="smRules">${d.rules.map(smartRuleRow).join('')}</div>
    <button type="button" class="pill" data-action="smAddRule">${I.plus} Add rule</button>
    <div class="sm-match">Sort by <select class="select" data-change="smSort">${SMART_SORT.map(([k, l]) => `<option value="${k}" ${d.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select> and keep <input type="number" id="smLimit" min="0" value="${d.limit || 0}" style="width:80px"> songs (0 for all)</div>
    <p class="sm-count" id="smCount">${n.toLocaleString()} song${n === 1 ? '' : 's'} match</p>
    <div class="row"><button type="button" class="pill" data-action="closeOverlay">Cancel</button><button class="btn accent" type="submit">Save</button></div></form></div>`);
  $('#smDlg').addEventListener('submit', (e) => { e.preventDefault(); smartRead(); const sp = { ...SMD }; delete sp.isNew; sp.name = sp.name.trim() || 'Smart playlist'; const i = S.smart.findIndex((x) => x.id === sp.id); if (i >= 0) S.smart[i] = sp; else S.smart.push(sp); save(); closeOverlay(); renderSidebar(); goM({ name: 'smart', id: sp.id }); });
  $('#smDlg').addEventListener('input', (e) => { if (e.target.matches('.sm-v,#smLimit,#smName')) { smartRead(); const k = smartTracks(SMD).length; $('#smCount').textContent = `${k.toLocaleString()} song${k === 1 ? '' : 's'} match`; } });
}
function smartRead() {
  const d = SMD; if (!d || !$('#smDlg')) return;
  d.name = $('#smName').value; d.limit = Math.max(0, parseInt($('#smLimit').value, 10) || 0);
  $$('.sm-v').forEach((inp) => { const r = d.rules[+inp.dataset.i]; if (r) r.v = inp.value; });
}
document.addEventListener('change', (e) => {
  const c = e.target.dataset.change; if (!SMD || !c || !c.startsWith('sm')) return;
  smartRead();
  const r = SMD.rules[+e.target.dataset.i];
  if (c === 'smF' && r) { r.f = e.target.value; const k = SMART_F.find((x) => x[0] === r.f)[2]; r.op = SMART_OPS[k][0][0]; r.v = k === 'num' ? 0 : ''; }
  else if (c === 'smOp' && r) r.op = e.target.value;
  else if (c === 'smMatch') SMD.match = e.target.value;
  else if (c === 'smSort') SMD.sort = e.target.value;
  smartDraw();
});
Object.assign(A, {
  newMenu: (el) => { const r = el.getBoundingClientRect(); openMenu(r.left, r.bottom + 4, `<button data-action="newPlaylist">${I.plus} Playlist</button><button data-action="smartNew">${SMART_ICON} Smart playlist</button>`); },
  smartNew: () => { closeMenu(); smartDialog(null); },
  smartEdit: (el) => smartDialog(S.smart.find((x) => x.id === el.dataset.id)),
  smartDelete: (el) => { const sp = S.smart.find((x) => x.id === el.dataset.id); if (sp) confirmDialog(`Delete ${sp.name}?`, 'The songs stay in your library.', () => { S.smart = S.smart.filter((x) => x !== sp); save(); goM({ name: 'home' }); }); },
  smartPlay: (el) => { const sp = S.smart.find((x) => x.id === el.dataset.id); if (sp) playList(smartTracks(sp).map((t) => t.path), 0, { all: true }); },
  smAddRule: () => { smartRead(); SMD.rules.push({ f: 'genre', op: 'has', v: '' }); smartDraw(); },
  smDelRule: (el) => { smartRead(); SMD.rules.splice(+el.dataset.i, 1); smartDraw(); },
});

/* ---------- Subtitle tools ----------
   On/off, timing (earlier or later in 0.1 s steps, remembered per video), a subtitle file you choose, and the look. */
function subsStyle() {
  const st = S.subStyle || {};
  const size = { small: '1.6vw', normal: '2.2vw', large: '3vw', huge: '3.8vw' }[st.size || 'normal'];
  const bg = { none: 'transparent', soft: 'rgba(0,0,0,.45)', solid: 'rgba(0,0,0,.85)' }[st.bg || 'soft'];
  let el = document.getElementById('subStyleCss');
  if (!el) { el = document.createElement('style'); el.id = 'subStyleCss'; document.head.appendChild(el); }
  el.textContent = `.vp video::cue{font-size:${size};color:${st.color || '#ffffff'};background:${bg};text-shadow:${st.bg === 'none' ? '0 0 4px #000,0 0 2px #000' : 'none'};font-family:inherit}`;
}
subsStyle();
function subsDelay() { return ((S.subDelay || {})[vp && vp.v.path]) || 0; }
// move every cue by d seconds
function subsShift(d) {
  if (!vp) return; const tt = vp.video.textTracks[0]; if (!tt || !tt.cues) return;
  for (const c of Array.from(tt.cues)) { c.startTime = Math.max(0, c.startTime + d); c.endTime = Math.max(0, c.endTime + d); }
}
function subsSetDelay(v) {
  if (!vp) return;
  const old = subsDelay(); v = Math.round(v * 10) / 10;
  S.subDelay = S.subDelay || {}; if (v) S.subDelay[vp.v.path] = v; else delete S.subDelay[vp.v.path];
  subsShift(v - old); save();
  const m = $('#subMenu'); if (m) m.innerHTML = subsMenuHTML();
  toast(v ? `Subtitles ${Math.abs(v).toFixed(1)} s ${v > 0 ? 'later' : 'earlier'}` : 'Subtitle timing reset');
}
// a new track: put it at its saved timing
function subsTrackLoaded() { const d = subsDelay(); if (d) subsShift(d); }
function subsMenuHTML() {
  const has = vp && vp.video.textTracks.length, d = subsDelay();
  return `<div class="menu-head">Subtitles</div>
    ${has ? `<button data-action="vpSubs" class="${S.subsOn ? 'on' : ''}">${S.subsOn ? 'On' : 'Off'}</button>
    <div class="sub-delay"><button data-action="subDelay" data-d="-0.5" aria-label="Earlier">\u2212</button><span>Timing ${d ? (d > 0 ? '+' : '') + d.toFixed(1) + ' s' : '0.0 s'}</span><button data-action="subDelay" data-d="0.5" aria-label="Later">+</button></div>
    ${d ? '<button data-action="subDelay0">Reset timing</button>' : ''}` : '<div class="label">No subtitles found for this video</div>'}
    <button data-action="subLoad">Load a subtitle file\u2026</button>
    <button data-action="subStyleOpen">Subtitle style\u2026</button>`;
}
function subsAttach(txt) {
  if (!vp) return;
  const video = vp.video;
  for (const t of Array.from(video.querySelectorAll('track'))) t.remove();
  const tr = document.createElement('track');
  tr.kind = 'subtitles'; tr.label = 'Subtitles'; tr.srclang = 'en'; tr.default = true;
  tr.src = URL.createObjectURL(new Blob([txt], { type: 'text/vtt' }));
  tr.addEventListener('load', () => { for (const c of Array.from(tr.track.cues || [])) c.line = -4; if (video._txShiftSubs) video._txShiftSubs(); subsTrackLoaded(); });
  video.appendChild(tr);
  S.subsOn = true;
  setTimeout(() => { const tt = video.textTracks[video.textTracks.length - 1]; if (tt) tt.mode = 'showing'; }, 100);
  const b = $('#vpSubs'); if (b) { b.style.display = ''; b.classList.remove('off'); }
}
function subsSettingsHTML() {
  const st = S.subStyle || {};
  const sel = (k, opts, cur) => `<select class="select" data-change="subStyle" data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<h3 class="set-h">Subtitles</h3><div class="set-card">
    <div class="toggle-row"><div style="flex:1"><b>Size</b><span>How big subtitles are in the video player.</span></div>${sel('size', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['huge', 'Very large']], st.size || 'normal')}</div>
    <div class="toggle-row"><div style="flex:1"><b>Color</b></div>${sel('color', [['#ffffff', 'White'], ['#ffe14d', 'Yellow'], ['#9ff5c4', 'Green'], ['#a8d8ff', 'Blue']], st.color || '#ffffff')}</div>
    <div class="toggle-row"><div style="flex:1"><b>Background</b></div>${sel('bg', [['none', 'None (outline)'], ['soft', 'See-through'], ['solid', 'Solid']], st.bg || 'soft')}</div>
    <p class="set-note" style="margin:6px 0 0">In the player, the subtitles button also moves subtitles earlier or later and loads a subtitle file (.srt or .vtt) you choose.</p></div>
    <h3 class="set-h">Music</h3><div class="set-card"><label class="toggle-row"><input type="checkbox" data-change="autoplay" ${S.autoplay !== false ? 'checked' : ''}><div><b>Autoplay similar songs</b><span>When the queue ends, keep playing songs like the last ones from your library.</span></div></label></div>`;
}
document.addEventListener('change', (e) => {
  const c = e.target.dataset.change;
  if (c === 'subStyle') { S.subStyle = { ...(S.subStyle || {}), [e.target.dataset.k]: e.target.value }; save(); subsStyle(); }
  if (c === 'autoplay') { S.autoplay = e.target.checked; save(); }
});
Object.assign(A, {
  vpSubsMenu: (el) => {
    let m = $('#subMenu');
    if (!m) { m = document.createElement('div'); m.className = 'speed-menu sub-menu'; m.id = 'subMenu'; vp.wrap.appendChild(m); }
    m.innerHTML = subsMenuHTML(); m.classList.toggle('show'); if (typeof poke === 'function') poke();
  },
  subDelay: (el) => subsSetDelay(subsDelay() + +el.dataset.d),
  subDelay0: () => subsSetDelay(0),
  subLoad: async () => {
    const m = $('#subMenu'); if (m) m.classList.remove('show');
    const p = await hs.pickSubtitle().catch(() => null); if (!p || !vp) return;
    const txt = await hs.readSub(p).catch(() => null);
    if (!txt) { toast('Couldn\u2019t read that subtitle file.'); return; }
    subsAttach(txt); toast('Subtitles loaded');
  },
  subStyleOpen: () => { closePlayer(); libraryDialog('playback'); },
});

/* ---------- Continue from the phone ----------
   The phone reports what it plays; for a while after, Home offers to carry on here from the same spot. */
let PHN = null;
if (window.hs && hs.onPhoneNow) hs.onPhoneNow((x) => { PHN = x && x.p ? x : null; contBanner(); });
function contItem() {
  if (!PHN || Date.now() - PHN.at > 3 * 3600e3) return null;
  if (PHN.kind === 'video') { const v = L.vMap.get(PHN.p); return v && { kind: 'video', v, title: v.type === 'episode' ? `${v.show} \u00b7 ${v.label}` : v.title }; }
  const t = L.tMap.get(PHN.p); return t && { kind: 'music', t, title: `${t.title} \u00b7 ${t.artist}` };
}
function contBanner() {
  let b = document.getElementById('contBanner');
  const it = contItem();
  const busy = (typeof vp !== 'undefined' && vp) || (!audio.paused && curTrack());
  if (!it || busy || PHN.dismissed || (PHN.playing && Date.now() - PHN.at < 60000 && PHN.kind === 'video' && false)) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'contBanner'; b.className = 'cont-banner'; document.body.appendChild(b); }
  b.innerHTML = `<div><small>Continue from ${esc(PHN.dev || 'your phone')}</small><b>${esc(it.title)}</b><span>${fmt(PHN.t || 0)}</span></div><button class="btn accent" data-action="contGo">Play here</button><button class="icon-btn" data-action="contX" aria-label="Dismiss">${I.close}</button>`;
}
setInterval(contBanner, 30000);
Object.assign(A, {
  contGo: () => {
    const it = contItem(); if (!it) return; const t0 = PHN.t || 0; PHN.dismissed = true; contBanner();
    if (it.kind === 'video') { S.vprog[it.v.path] = { ...(S.vprog[it.v.path] || {}), t: t0, d: it.v.duration || (S.vprog[it.v.path] || {}).d || 0, at: Date.now(), done: false }; openPlayer(it.v.path); return; }
    const ids = (PHN.q || []).filter((p) => L.tMap.has(p)); const list = ids.length ? ids : [it.t.path];
    if (S.mode !== 'music') setMode('music');
    playList(list, Math.max(0, list.indexOf(it.t.path)), { shuffle: false });
    audio.addEventListener('loadedmetadata', () => { audio.currentTime = t0; }, { once: true });
  },
  contX: () => { if (PHN) PHN.dismissed = true; contBanner(); },
});

/* ---------- Friend activity ----------
   With "Share what I'm playing" on (Settings > Friends), friends see what you play; you see theirs in the
   Friends panel in the top bar. Nothing is shared unless you turn it on. */
const FA = { list: new Map(), sent: '' }; // friend id -> { name, now, hist: [] }
try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem('hsFriendAct') || '{}'))) FA.list.set(k, v); } catch {}
const faSave = debounce(() => { try { localStorage.setItem('hsFriendAct', JSON.stringify(Object.fromEntries(FA.list))); } catch {} }, 1000);
// What is playing, with what a friend needs to find it: the file id (if it's in a folder shared with them) and a key to match their own copy
function faNow() {
  if (typeof vp !== 'undefined' && vp && !vp.video.paused) { const v = vp.v; return { kind: 'video', title: v.type === 'episode' ? v.show : v.title, sub: v.type === 'episode' ? v.label || '' : (v.year ? String(v.year) : ''), p: v.path, key: itemKey(v) }; }
  const t = curTrack();
  if (t && !t.remote && !audio.paused) return { kind: 'music', title: t.title, sub: [t.artist, t.album].filter(Boolean).join(' \u00b7 '), p: t.path, key: itemKey(t) };
  // a phone playing from this PC (it reports every 15 s while it plays)
  if (PHN && PHN.playing && Date.now() - PHN.at < 45000) {
    const x = PHN.kind === 'video' ? L.vMap.get(PHN.p) : L.tMap.get(PHN.p);
    if (x && !x.owner) return PHN.kind === 'video' ? { kind: 'video', title: x.type === 'episode' ? x.show : x.title, sub: x.type === 'episode' ? x.label || '' : (x.year ? String(x.year) : ''), p: x.path, key: itemKey(x) }
      : { kind: 'music', title: x.title, sub: [x.artist, x.album].filter(Boolean).join(' \u00b7 '), p: x.path, key: itemKey(x) };
  }
  return null;
}
function itemKey(x) { return x.type === 'episode' ? ['e', lc(x.show || ''), x.season, x.episode + (x.part || '')].join('|') : x.type === 'movie' || L.vMap.has(x.path) ? ['m', lc(x.title || ''), x.year || ''].join('|') : ['t', lc(x.title || ''), lc(x.artist || '')].join('|'); }
// the id friends.js gives a file: the first 16 hex digits of the SHA-1 of its path
async function fileIdOf(p) {
  if (!p || /^friend:/.test(p)) return null;
  const b = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(String(p))));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
// a friend's item here: our own copy first, then theirs streamed from their PC
function findShared(fid, it, video) {
  if (!it) return null;
  const pool = video ? L.vMap : L.tMap;
  if (it.key) for (const [p, x] of pool) if (!x.owner && itemKey(x) === it.key) return p;
  if (it.id) { const pre = `friend://${fid}/${it.id}`; for (const p of pool.keys()) if (p.startsWith(pre)) return p; }
  return null;
}
// tell friends when what is playing changes, and every couple of minutes while it plays
setInterval(() => {
  if (!hs.friendsActivity) return;
  const n = faNow(), key = n ? n.kind + n.title + n.sub : '';
  if (key === FA.sent && (!n || Date.now() - (FA.sentAt || 0) < 120000)) return;
  FA.sent = key; FA.sentAt = Date.now();
  (async () => { if (n) { n.id = await fileIdOf(n.p); delete n.p; } hs.friendsActivity(n).catch(() => {}); })();
}, 4000);
function faGot(from, name, item) {
  const e = FA.list.get(from) || { name, now: null, hist: [] };
  e.name = name || e.name;
  if (item) {
    item.at = Date.now();
    const same = e.hist[0] && e.hist[0].title === item.title && e.hist[0].sub === item.sub;
    if (same) e.hist[0].at = item.at; else e.hist.unshift({ ...item }); e.hist = e.hist.slice(0, 25);
  }
  e.now = item || null; e.nowAt = Date.now();
  FA.list.set(from, e); faSave(); faBadge();
  if ($('.fa-panel')) faPanel(true);
}
function faBadge() {
  let b = document.getElementById('faBtn');
  const has = FA.list.size > 0 || (typeof FR !== 'undefined' && FR.st && FR.st.friends && FR.st.friends.some((f) => !f.pending));
  if (!b) {
    const set = document.querySelector('.topbar [data-action="library"]'); if (!set) return;
    b = document.createElement('button'); b.id = 'faBtn'; b.className = 'icon-btn'; b.dataset.action = 'faOpen'; b.title = 'Friend activity'; b.setAttribute('aria-label', 'Friend activity');
    b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.4 0 4 1.5 4.5 4"/></svg><i class="fa-dot"></i>';
    set.parentNode.insertBefore(b, set);
  }
  b.hidden = !has;
  const live = [...FA.list.values()].some((e) => e.now && Date.now() - (e.nowAt || 0) < 6 * 60000);
  b.classList.toggle('live', live);
}
function faAgo(ms) { const m = Math.round((Date.now() - ms) / 6e4); return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; }
function faFindLocal(fid, it) { return it ? findShared(fid, it, it.kind === 'video') : null; }
function faPanel(keep) {
  let p = $('.fa-panel');
  if (p && !keep) { p.remove(); return; }
  if (!p) { p = document.createElement('div'); p.className = 'fa-panel'; document.body.appendChild(p); }
  const rows = [...FA.list.entries()].sort((a, b) => (b[1].nowAt || 0) - (a[1].nowAt || 0)).map(([fid, e]) => {
    const live = e.now && Date.now() - (e.nowAt || 0) < 6 * 60000;
    const cur = live ? e.now : e.hist[0];
    const lp = cur && faFindLocal(fid, cur);
    return `<div class="fa-row"><span class="fa-av" style="${gradFor(fid)}">${esc(initials(e.name).slice(0, 1))}</span><div class="fa-txt"><b>${esc(e.name || 'Friend')}</b>${cur ? `<span class="fa-it">${cur.kind === 'video' ? 'Watching ' : ''}${esc(cur.title)}</span><small>${esc(cur.sub || '')}</small>` : '<small>Nothing yet</small>'}</div>
      <div class="fa-side">${live ? '<em class="fa-live">Live</em>' : cur ? `<small>${faAgo(cur.at)}</small>` : ''}${lp ? `<button class="pill" data-action="faPlay" data-p="${esc(lp)}" data-k="${cur.kind}">Play</button>` : ''}</div></div>
      ${e.hist.slice(live ? 0 : 1, 4).filter((h) => !live || h.title !== cur.title).map((h) => `<div class="fa-hist"><span>${esc(h.title)}</span><small>${faAgo(h.at)}</small></div>`).join('')}`;
  }).join('');
  p.innerHTML = `<div class="fa-head"><b>Friend activity</b><button class="icon-btn" data-action="faOpen" aria-label="Close">${I.close}</button></div>
    ${rows || '<p class="fa-empty">When friends turn on Share what I\u2019m playing, you\u2019ll see it here.</p>'}
    <p class="fa-note">${FRA.share ? 'You are sharing what you play.' : 'You are not sharing what you play.'} <button class="link" data-action="faSettings">Change</button></p>`;
}
const FRA = { share: true };
// Settings > Friends on the phone (remote.js /api/friends turns the paths into the phone's ids)
async function remoteFriends(c) {
  if (c && typeof c.activity === 'boolean' && hs.friendsSet) {
    FRA.share = c.activity; FA.sent = '';
    const st = await hs.friendsSet({ activity: c.activity }).catch(() => null);
    if (st && typeof FR !== 'undefined') { FR.st = st; if (typeof frRedraw === 'function') try { frRedraw(); } catch {} }
  }
  const st = (typeof FR !== 'undefined' && FR.st) || (hs.friendsState ? await hs.friendsState().catch(() => null) : null);
  if (!st) return { on: false, share: FRA.share, friends: [], act: [] };
  const live = (e) => e.now && Date.now() - (e.nowAt || 0) < 6 * 60000;
  const it = (fid, x) => { if (!x) return null; const lp = faFindLocal(fid, x); return { kind: x.kind, title: x.title, sub: x.sub || '', at: x.at || 0, ...(lp ? { p: lp } : {}) }; };
  const act = [];
  for (const [fid, e] of FA.list) {
    const on = live(e), cur = on ? e.now : e.hist[0];
    act.push({ fid, name: e.name || 'Friend', live: on, at: on ? e.nowAt : (cur && cur.at) || 0, cur: it(fid, cur), hist: e.hist.slice(on ? 0 : 1, 6).filter((h) => !on || h.title !== cur.title || h.sub !== cur.sub).slice(0, 4).map((h) => ({ title: h.title, sub: h.sub || '', at: h.at || 0 })) });
  }
  act.sort((a, b) => (b.live - a.live) || (b.at - a.at));
  for (const a of act) if (a.cur && a.cur.p) { const p = a.cur.p; delete a.cur.p; a.p = p; a.kind = a.cur.kind; }
  return {
    on: true, share: FRA.share, me: (st.me && st.me.name) || '', connected: !!st.connected, sharing: !!(st.share && st.share.on),
    friends: (st.friends || []).filter((f) => !f.pending).map((f) => ({ id: f.id, name: f.name, online: !!f.online, songs: f.songs || 0, videos: f.videos || 0, seenAt: f.seenAt || 0 })),
    act,
  };
}
window.remoteFriends = remoteFriends;
Object.assign(A, {
  faOpen: () => faPanel(false),
  faSettings: () => { const p = $('.fa-panel'); if (p) p.remove(); libraryDialog('friends'); },
  faPlay: (el) => { const p = $('.fa-panel'); if (p) p.remove(); if (el.dataset.k === 'video') openPlayer(el.dataset.p); else { if (S.mode !== 'music') setMode('music'); playList([el.dataset.p], 0, { shuffle: false }); } },
});
function faSettingsHTML() {
  return `<div class="set-card"><label class="toggle-row"><input type="checkbox" data-change="faShare" ${FRA.share ? 'checked' : ''}><div><b>Share what I\u2019m playing</b><span>Friends see the song, show or movie you are playing right now and your last few, in their Friend activity panel, including what you play on your phone. On unless you turn it off.</span></div></label></div>`;
}
document.addEventListener('change', (e) => { if (e.target.dataset.change === 'faShare') { FRA.share = e.target.checked; hs.friendsSet && hs.friendsSet({ activity: FRA.share }); FA.sent = ''; } });

/* ---------- Watch together ----------
   Invite an online friend from the video player. They stream the video from you (it has to be in a folder you
   share with them) and play, pause and seeking stay in step on both sides. */
const WT = { sid: null, peer: null, peerName: '', host: false, applying: 0, lastSent: 0, hb: null };
function wtSend(msg) { if (!WT.peer || !hs.friendsSend) return; hs.friendsSend(WT.peer, { t: 'wt', sid: WT.sid, ...msg }).catch(() => {}); }
function wtState(op) { if (!vp) return; wtSend({ op: op || 'state', playing: !vp.video.paused, pos: vp.video.currentTime || 0, at: Date.now() }); }
function wtBar() {
  let b = $('#wtBar');
  if (!vp) return;
  if (!WT.sid) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'wtBar'; b.className = 'wt-bar'; vp.wrap.appendChild(b); }
  b.innerHTML = `<span class="fa-live">Together</span> Watching with ${esc(WT.peerName || 'a friend')} <button class="link" data-action="wtLeave">Leave</button>`;
}
// the player opened: follow its play, pause and seeks
function wtHook(p) {
  const video = p.video;
  const tell = (op) => () => { if (!WT.sid || Date.now() < WT.applying) return; wtState(op); };
  video.addEventListener('play', tell('state')); video.addEventListener('pause', tell('state')); video.addEventListener('seeked', tell('state'));
  wtBar();
  const btn = document.createElement('button'); btn.className = 'wt-btn'; btn.dataset.action = 'wtInvite'; btn.title = 'Watch together'; btn.setAttribute('aria-label', 'Watch together');
  btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.4 0 4 1.5 4.5 4"/></svg>';
  const sp = $('[data-action="vpSpeed"]', p.wrap); if (sp) sp.parentNode.insertBefore(btn, sp);
}
function wtApply(m) {
  if (!vp) return;
  const v = vp.video; WT.applying = Date.now() + 800;
  const lag = m.playing ? Math.max(0, (Date.now() - (m.at || Date.now())) / 1000) : 0;
  const target = (m.pos || 0) + Math.min(lag, 2);
  if (Math.abs((v.currentTime || 0) - target) > 1.2) v.currentTime = target;
  if (m.playing && v.paused) v.play().catch(() => {});
  if (!m.playing && !v.paused) v.pause();
}
function wtEnd(msg) { clearInterval(WT.hb); if (WT.sid && msg !== false) toast(msg || 'Watch together ended'); WT.sid = null; WT.peer = null; wtBar(); }
function wtOnMsg(from, name, m) {
  if (m.op === 'invite') {
    const lp = findShared(from, m, true);
    if (!lp) { hs.friendsSend(from, { t: 'wt', sid: m.sid, op: 'cant' }).catch(() => {}); return; }
    showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog"><h2>Watch together?</h2><p>${esc(name || 'A friend')} invited you to watch ${esc(m.title || 'a video')} together.</p><div class="row"><button class="pill" data-action="wtNo" data-sid="${esc(m.sid)}" data-f="${esc(from)}">Not now</button><button class="btn accent" data-action="wtYes" data-sid="${esc(m.sid)}" data-f="${esc(from)}" data-n="${esc(name || '')}" data-p="${esc(lp)}" data-pos="${+m.pos || 0}">Join</button></div></div></div>`);
    return;
  }
  if (m.sid !== WT.sid) return;
  if (m.op === 'cant') { toast(`${WT.peerName} can\u2019t see this video. Share its folder with them in Settings > Friends.`, 6000); wtEnd(false); return; }
  if (m.op === 'no') { toast(`${WT.peerName} can\u2019t join right now`); wtEnd(false); return; }
  if (m.op === 'join') { toast(`${WT.peerName} joined`); wtBar(); wtState(); return; }
  if (m.op === 'leave') { wtEnd(`${WT.peerName} left watch together`); return; }
  if (m.op === 'state' || m.op === 'hb') wtApply(m);
}
Object.assign(A, {
  wtInvite: async () => {
    if (!vp) return;
    if (WT.sid) { wtLeaveNow(); return; }
    const st = hs.friendsState ? await hs.friendsState().catch(() => null) : null;
    const on = st ? st.friends.filter((f) => f.online && f.id) : [];
    if (!on.length) { toast('None of your friends are online right now.'); return; }
    if (/^friend:/.test(vp.v.path)) { toast('Watch together works with videos from your own library.'); return; }
    const r = $('.wt-btn').getBoundingClientRect();
    openMenu(r.left - 120, r.top - 40 - on.length * 36, `<div class="label">Watch together with</div>${on.map((f) => `<button data-action="wtAsk" data-id="${esc(f.id)}" data-n="${esc(f.name)}">${esc(f.name)}</button>`).join('')}`);
  },
  wtAsk: async (el) => {
    closeMenu(); if (!vp) return;
    const fileId = await fileIdOf(vp.v.path);
    WT.sid = Math.random().toString(36).slice(2, 10); WT.peer = el.dataset.id; WT.peerName = el.dataset.n; WT.host = true;
    vp.video.pause();
    hs.friendsSend(WT.peer, { t: 'wt', sid: WT.sid, op: 'invite', id: fileId, key: itemKey(vp.v), title: vp.v.type === 'episode' ? `${vp.v.show} ${vp.v.label}` : vp.v.title, pos: vp.video.currentTime || 0 }).then((ok) => { if (!ok) { toast(`Couldn\u2019t reach ${WT.peerName}`); wtEnd(false); } });
    toast(`Invited ${WT.peerName}. Waiting for them to join\u2026`, 5000); wtBar();
    clearInterval(WT.hb); WT.hb = setInterval(() => { if (WT.sid && vp && WT.host) wtState('hb'); }, 8000);
  },
  wtYes: (el) => {
    closeOverlay();
    WT.sid = el.dataset.sid; WT.peer = el.dataset.f; WT.peerName = el.dataset.n; WT.host = false;
    S.vprog[el.dataset.p] = { ...(S.vprog[el.dataset.p] || {}), t: +el.dataset.pos || 0, at: Date.now(), done: false };
    openPlayer(el.dataset.p);
    const wait = setInterval(() => { if (vp && vp.video.readyState >= 2) { clearInterval(wait); vp.video.pause(); wtSend({ op: 'join' }); wtBar(); } }, 300);
    setTimeout(() => clearInterval(wait), 30000);
  },
  wtNo: (el) => { closeOverlay(); hs.friendsSend(el.dataset.f, { t: 'wt', sid: el.dataset.sid, op: 'no' }).catch(() => {}); },
  wtLeave: () => wtLeaveNow(),
});
function wtClosed() { if (WT.sid) wtLeaveNow(); }
function wtLeaveNow() { wtSend({ op: 'leave' }); wtEnd(false); toast('You left watch together'); }
if (window.hs && hs.onFriendMsg) hs.onFriendMsg((x) => {
  if (!x || !x.m) return;
  if (x.m.t === 'now') faGot(x.from, x.name, x.m.item || null);
  else if (x.m.t === 'wt') wtOnMsg(x.from, x.name, x.m);
});
(async () => { try { const st = hs.friendsState ? await hs.friendsState() : null; if (st) FRA.share = !!st.activity; } catch {} setTimeout(faBadge, 3000); })();

/* ---------- Welcome (1.40.3) ----------
   A new copy asks the person's name once: it names their profile and is the name friends see. */
async function welcomeName() {
  if (S.named) return false;
  // someone already using Homestage (an update): nothing to ask
  if ((S.sources || []).length || Object.keys(S.plays || {}).length || (S.profiles || []).length > 1 || (S.profiles && S.profiles[0] && S.profiles[0].name !== 'Me')) { S.named = true; save(); return false; }
  let guess = '';
  try { const st = hs.friendsState ? await hs.friendsState() : null; guess = (st && st.me && st.me.name) || ''; } catch {}
  showOverlay(`<div class="scrim"><form class="dialog wl-dlg" id="wlDlg"><h2>Welcome to Homestage</h2><p>What should we call you? This names your profile${hs.local ? '' : ', and it\u2019s the name friends see if you connect with them'}.</p>
    <input type="text" id="wlName" value="${esc(guess)}" maxlength="24" placeholder="Your name" aria-label="Your name" autocomplete="off">
    <div class="row"><button type="button" class="pill" data-action="wlSkip">Skip</button><button type="submit" class="btn accent">Continue</button></div></form></div>`);
  const inp = $('#wlName'); inp.focus(); inp.select();
  $('#wlDlg').addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value.trim().slice(0, 24); if (!v) { inp.focus(); return; } welcomeDone(v); });
  return true;
}
function welcomeDone(name) {
  S.named = true;
  if (name && S.profiles && S.profiles[0]) { S.profiles[0].name = name; if (hs.friendsSet) hs.friendsSet({ name }).catch(() => {}); }
  save(); closeOverlay(); profBadge();
  setTimeout(() => phoneSetup(true), 400); // a new copy: offer the phone straight after
}
A.wlSkip = () => welcomeDone('');


/* ---------- Homestage on your phone (1.41.0) ----------
   One window that switches the phone server on and walks through it: scan the code with the iPhone camera,
   add Homestage to the home screen. It notices when the phone connects. Offered once on a new copy after the
   name step, and always there as "On your phone" in the sidebar and in Settings. */
const PS = { os: 'ios', base: 0, poll: null, done: false };
async function phoneSetup(first) {
  if (!window.hs || !hs.remoteStatus) return;
  let i = null;
  try { i = await hs.remoteStatus(); } catch {}
  PS.wasOff = !!(i && !i.enabled);
  if (i && !i.enabled) { try { i = await hs.remoteConfig({ enabled: true }); } catch {} } // turning it on also keeps Homestage in the tray and starting with Windows
  if (typeof RM === 'object') RM.info = i;
  PS.base = (i && i.clients) || 0; PS.done = false; PS.first = !!first;
  showOverlay(`<div class="scrim"><div class="dialog wide ps-dlg" id="psDlg">${psHTML(i)}</div></div>`);
  clearInterval(PS.poll);
  let n = 0;
  PS.poll = setInterval(async () => {
    if (!$('#psDlg') || ++n > 400) { clearInterval(PS.poll); return; }
    let j = null; try { j = await hs.remoteStatus(); } catch {}
    if (!j) return;
    const got = (j.clients || 0) > PS.base, aw = (x) => JSON.stringify(x && x.away && [x.away.ready, x.away.error]);
    if (got && !PS.done) { PS.done = true; if (!/Mac/.test(navigator.platform) && hs.friendsSet) hs.friendsSet({ awake: true }).catch(() => {}); } // a sleeping PC can't be reached
    if (got || j.qr !== (i && i.qr) || j.qrAndroid !== (i && i.qrAndroid) || aw(j) !== aw(i) || (j.error || '') !== ((i && i.error) || '')) { i = j; if (typeof RM === 'object') RM.info = j; const d = $('#psDlg'); if (d) d.innerHTML = psHTML(j); }
  }, 3000);
}
function psHTML(i) {
  i = i || {};
  const ios = PS.os === 'ios';
  const aw = i.away || {}, any = !!aw.ready; // any: the code works from anywhere (Homestage's own secure connection)
  const url = any ? '' : (i.urls && i.urls[0] && i.urls[0].url) || '';
  const steps = ios ? [
    any ? 'Your iPhone can be on any Wi-Fi or on cellular.' : 'Connect your iPhone to the same Wi-Fi as this computer.',
    'Open the <b>Camera</b> app and point it at the code. Tap the <b>Homestage</b> link that pops up.',
    'In Safari, tap the <b>Share</b> button (a square with an arrow; on newer iPhones tap <b>\u2022\u2022\u2022</b> first, then Share). Scroll down, tap <b>Add to Home Screen</b>, then <b>Add</b>.',
    'From now on, open <b>Homestage</b> from your home screen like any other app' + (any ? ', at home or away.' : '.')
  ] : [
    any ? 'Your phone can be on any Wi-Fi or on mobile data.' : 'Connect your phone to the same Wi-Fi as this computer.',
    'Open the <b>Camera</b> app and point it at the code. Tap the link that pops up.',
    ...(i.qrAndroid ? [
      'Tap <b>Download the app</b>. If Android asks, allow Chrome to install apps, then tap <b>Install</b>.',
      'Go back to Chrome and tap <b>Open Homestage</b>. The app opens already connected to this computer.',
      'Already have the app? Tap <b>Scan the QR code</b> in it and scan this code.'
    ] : [
      any ? 'In Chrome, tap the <b>\u22ee</b> menu, then <b>Add to Home screen</b>.' : 'Tap <b>Get the app</b> to install Homestage for Android, or use it right in Chrome.',
      'From now on, open <b>Homestage</b> from your home screen.'
    ])
  ];
  const qr = !ios && i.qrAndroid ? i.qrAndroid : i.qr;
  const awayLine = !i.enabled ? '' : any ? `<div class="ps-away ok">${I.check || ''}Works away from home too, whenever this computer is on.</div>`
    : aw.error ? `<div class="ps-away err">Away from home isn\u2019t ready: ${esc(aw.error)} The code below works on your home Wi-Fi meanwhile.</div>`
    : aw.on ? '<div class="ps-away wait"><span class="ps-dot"></span>Setting up access away from home\u2026 The code updates by itself in a moment.</div>' : '';
  const status = i.error ? `<div class="ps-status err">${esc(i.error)}</div>`
    : PS.done ? `<div class="ps-status ok">${I.check || ''}Your phone is connected. You\u2019re all set.</div>`
    : `<div class="ps-status wait"><span class="ps-dot"></span>Waiting for your phone\u2026</div>`;
  return `<h2>Homestage on your phone</h2>
    <p>Play everything from this computer on your ${ios ? 'iPhone' : 'phone'}, no ${ios ? 'App Store' : 'Play Store'} needed. Homestage keeps running in the background ${/Mac/.test(navigator.platform) ? '(in the menu bar)' : '(next to the clock)'} so your phone can always reach it while this computer is on.</p>
    ${awayLine}
    <div class="ps-tabs" role="tablist"><button class="${ios ? 'on' : ''}" data-action="psOs" data-os="ios">iPhone or iPad</button><button class="${ios ? '' : 'on'}" data-action="psOs" data-os="android">Android</button></div>
    <div class="ps-body">
      <div class="ps-qr">${qr ? `<img src="${qr}" alt="${ios ? 'QR code to open Homestage on your phone' : 'QR code to download Homestage for Android'}">` : `<div class="ps-noqr">${i.running && !(i.urls || []).length ? 'No Wi-Fi or network connection found on this computer.' : 'Starting\u2026'}</div>`}${url ? `<code>${esc(url)}</code>` : ''}</div>
      <ol class="ps-steps">${steps.map((t) => `<li>${t}</li>`).join('')}</ol>
    </div>
    ${status}
    <p class="ps-note">${any ? '' : `If it asks for a code, enter <b>${esc(i.code || '')}</b>. `}${/Mac/.test(navigator.platform) ? 'If the Mac asks whether Homestage may accept incoming connections, choose Allow.' : 'If Windows asks whether Homestage may use the network, choose Allow.'} ${any ? 'Your computer has to be on and awake, with Homestage running.' : 'It works at home on your Wi-Fi.'}</p>
    <div class="row"><button class="${PS.done ? 'btn accent' : 'pill'}" data-action="psClose">${PS.done ? 'Done' : PS.first ? 'Later' : 'Close'}</button></div>`;
}
A.phoneSetup = () => phoneSetup(false);
A.psOs = (el) => { PS.os = el.dataset.os; const d = $('#psDlg'); if (d) d.innerHTML = psHTML(typeof RM === 'object' ? RM.info : null); };
A.psClose = async () => { clearInterval(PS.poll); closeOverlay();
  if (PS.wasOff && !PS.done) { try { if (typeof RM === 'object') RM.info = await hs.remoteConfig({ enabled: false }); } catch {} } // closed before any phone connected: leave things as they were
  if (typeof remoteRefresh === 'function') remoteRefresh(); };
