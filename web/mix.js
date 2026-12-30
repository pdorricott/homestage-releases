/* Homestage: mixed playlists. Homestage playlists can hold local files, TIDAL tracks and SoundCloud tracks.
   Homestage runs the queue itself and hands each remote song to its app, one song at a time. */
'use strict';

// Remote tracks are stored in playlists/queues as keys: "tidal:<id>" or "sc:<id>", with details in S.remote.
const MIX = { on: false, key: null, src: null, rid: null, url: null, seen: false, t0: 0, sent: 0, back: 0, last: 0, lastDur: 0, advancing: false, skips: 0, internal: false };
const mixKey = (src, id) => `${src}:${id}`;
const mixSrcName = (src) => (src === 'tidal' ? 'TIDAL' : 'SoundCloud');

function mixTrackObj(key, m) {
  return { path: key, remote: m.src, rid: String(m.rid), title: m.title || 'Unknown', artist: m.artist || '', artistId: m.artistId || null, album: m.album || mixSrcName(m.src), albumRid: m.albumRid || null, albumId: key, duration: m.duration || 0, cover: m.cover || null, url: m.url || null };
}
function mixInject() {
  S.remote = S.remote || {};
  for (const [k, m] of Object.entries(S.remote)) L.tMap.set(k, mixTrackObj(k, m));
}
function mixRegister(m) {
  S.remote = S.remote || {};
  const key = mixKey(m.src, m.rid);
  S.remote[key] = m;
  L.tMap.set(key, mixTrackObj(key, m));
  return key;
}
function mixPrune() {
  if (!S.remote) return;
  const used = new Set([...S.liked, ...S.playlists.flatMap((p) => p.tracks), ...(S.last && S.last.queue ? S.last.queue : []), ...queue, ...userQueue]);
  for (const k of Object.keys(S.remote)) if (!used.has(k)) { delete S.remote[k]; L.tMap.delete(k); }
}
// From the TIDAL / SoundCloud track lists
function mixMetaTidal(t) {
  const arts = t.artists && t.artists.length ? t.artists : t.artist ? [t.artist] : [];
  return { src: 'tidal', rid: String(t.id), title: t.name || t.title, artist: arts.map((a) => a.name).join(', '), artistId: arts[0] ? String(arts[0].id) : null, album: t.album ? t.album.title : '', albumRid: t.album ? String(t.album.id) : null, duration: (t.duration_ms || (t.duration ? t.duration * 1000 : 0)) / 1000, cover: t.cover || (t.album && t.album.cover ? tdImg(t.album.cover, 320) : null) };
}
function mixMetaSc(t) {
  return { src: 'sc', rid: String(t.id), title: t.title, artist: t.user ? t.user.username : '', artistId: t.user ? String(t.user.id) : null, duration: (t.duration || t.full_duration || 0) / 1000, cover: scBig(t.artwork_url || (t.user && t.user.avatar_url), 't300x300'), url: t.permalink_url };
}

/* ---------- Table cells and menus for remote rows ---------- */
const mixBadge = (src) => `<span class="mix-badge ${src}">${src === 'tidal' ? 'TIDAL' : 'SOUNDCLOUD'}</span>`;
function mixArtistLink(t) {
  if (!t.artistId) return esc(t.artist);
  return t.remote === 'tidal' ? `<span class="link" data-action="tdGo" data-view="tidalArtist" data-id="${esc(t.artistId)}">${esc(t.artist)}</span>` : `<span class="link" data-action="scGo" data-view="scUser" data-id="${esc(t.artistId)}">${esc(t.artist)}</span>`;
}
function mixRowCells(t, opts) {
  const album = t.remote === 'tidal' && t.albumRid ? `<span class="t-album link" data-action="tdGo" data-view="tidalAlbum" data-id="${esc(t.albumRid)}">${esc(t.album)}</span>` : `<span class="t-album">${esc(t.remote === 'sc' ? 'SoundCloud' : t.album)}</span>`;
  return `<div class="t-title">${opts.noArt ? '' : trackArt(t)}<div><b>${esc(t.title)} ${mixBadge(t.remote)}</b><span>${mixArtistLink(t)}</span></div></div>
      ${opts.noAlbum ? '<span></span>' : album}`;
}
function mixTrackMenu(t, inPl) {
  const p = t.path;
  return `
    <button data-action="mPlayNext" data-path="${esc(p)}">Play next</button>
    <button data-action="mAddQueue" data-path="${esc(p)}">Add to queue</button>
    <hr><div class="label">Add to playlist</div>
    <button data-action="mNewPl" data-path="${esc(p)}">${I.plus} New playlist</button>
    ${S.playlists.map((pl) => `<button data-action="mAddPl" data-pl="${pl.id}" data-path="${esc(p)}">${esc(pl.name)}</button>`).join('')}
    <hr>${inPl ? `<button data-action="mRemovePl" data-pl="${inPl}" data-path="${esc(p)}">Remove from this playlist</button>` : ''}
    <button data-action="like" data-path="${esc(p)}">${S.liked.includes(p) ? 'Remove from Liked Songs' : 'Save to Liked Songs'}</button>
    ${t.artistId ? (t.remote === 'tidal' ? `<button data-action="tdGo" data-view="tidalArtist" data-id="${esc(t.artistId)}">Go to artist on TIDAL</button>` : `<button data-action="scGo" data-view="scUser" data-id="${esc(t.artistId)}">Go to artist on SoundCloud</button>`) : ''}
    ${t.remote === 'tidal' && t.albumRid ? `<button data-action="tdGo" data-view="tidalAlbum" data-id="${esc(t.albumRid)}">Go to album on TIDAL</button>` : ''}`;
}
// "Add to playlist" block for TIDAL / SoundCloud menus. data-src + data-list + data-idx identify the track.
function mixAddBlock(src, list, idx) {
  const d = `data-src="${src}" data-list="${esc(list)}" data-idx="${idx}"`;
  return `<hr><div class="label">Add to Homestage playlist</div>
    <button data-action="mixNewPl" ${d}>${I.plus} New playlist</button>
    ${S.playlists.map((pl) => `<button data-action="mixAddPl" data-pl="${pl.id}" ${d}>${esc(pl.name)}</button>`).join('')}
    <button data-action="mixLike" ${d}>Save to Homestage Liked Songs</button>`;
}
function mixAllBlock(src, list) {
  const d = `data-src="${src}" data-list="${esc(list)}" data-idx="-1"`;
  return `<div class="label">Add all to Homestage playlist</div>
    <button data-action="mixNewPl" ${d}>${I.plus} New playlist</button>
    ${S.playlists.map((pl) => `<button data-action="mixAddPl" data-pl="${pl.id}" ${d}>${esc(pl.name)}</button>`).join('')}`;
}
function mixKeysFrom(el) {
  const src = el.dataset.src, idx = +el.dataset.idx;
  const L2 = (src === 'tidal' ? TD.lists : SC.lists).get(el.dataset.list);
  if (!L2) return [];
  const ts = idx >= 0 ? [L2.tracks[idx]].filter(Boolean) : L2.tracks;
  return ts.filter((t) => t && t.id != null && (t.name || t.title)).map((t) => mixRegister(src === 'tidal' ? mixMetaTidal(t) : mixMetaSc(t)));
}
function mixAddTo(pl, keys) {
  let n = 0;
  for (const k of keys) if (!pl.tracks.includes(k)) { pl.tracks.push(k); n++; }
  save(); renderSidebar();
  if (mview.name === 'playlist' && mview.id === pl.id) renderMain();
  return n;
}

/* ---------- Playback engine ---------- */
function hsIsPlaying() {
  if (MIX.on) return MIX.src === 'tidal' ? TD.active && tdPlaying() : SC.active && scPlaying();
  return !audio.paused || startWait;
}
function mixOnline(src) { return src === 'tidal' ? TD.status === 'online' : SC.status === 'online'; }
function mixCurMatches() {
  if (MIX.src === 'tidal') return tdCurId() === MIX.rid;
  const id = scCurId();
  if (id) return id === MIX.rid;
  const u = scCurUrl();
  return !!(u && MIX.url && u === MIX.url);
}
const mixElapsed = () => (MIX.on ? (MIX.src === 'tidal' ? tdNow() : scNow()) : audio.currentTime);
const mixDur = () => { const st = MIX.src === 'tidal' ? TD.st : SC.st; return (st && +st.duration) || (curTrack() && curTrack().duration) || 0; };

async function mixStart(t) {
  if (!audio.paused) audio.pause();
  Object.assign(MIX, { on: true, key: t.path, src: t.remote, rid: String(t.rid), url: t.url, seen: false, t0: Date.now(), last: 0, lastDur: t.duration || 0, advancing: false });
  if (!mixOnline(t.remote)) {
    MIX.skips++;
    toast(`${mixSrcName(t.remote)} isn\u2019t connected, skipping \u201c${t.title}\u201d`, 3000);
    if (MIX.skips > Math.min(queue.length, 50)) { MIX.skips = 0; mixEnd(); return; }
    setTimeout(() => { if (MIX.key === t.path && queue[qi] === t.path) nextTrack(true); }, 900);
    return;
  }
  MIX.internal = true; MIX.sent = 0;
  let ok = true;
  try {
    if (t.remote === 'tidal') { if (typeof scYield === 'function') scYield(); await tdPlay({ itemId: String(t.rid) }); }
    else ok = await scPlayUrl(t.url, 0, 'page', { id: t.rid, title: t.title });
  } finally { MIX.internal = false; }
  if (t.remote === 'sc' && MIX.on && MIX.key === t.path) {
    if (ok) MIX.sent = Date.now();
    else if (SC_CANT[SC.playFail]) { // SoundCloud can't play this one (the message said why): on to the next song
      MIX.skips++;
      if (!(SC.st && SC.st.ad)) scDo('pause', null, { quiet: true }); // the song before it stops here, as it would have
      if (MIX.skips > Math.min(queue.length, 50)) { MIX.skips = 0; mixEnd(); return; }
      // going backwards with Previous: keep going back, so Previous can get past it
      const back = MIX.back && qi > 0 && Date.now() - MIX.back < 8000;
      setTimeout(() => {
        if (MIX.key !== t.path || queue[qi] !== t.path) return;
        if (back) { MIX.back = Date.now(); qi--; startTrack(); } else { MIX.back = 0; nextTrack(); }
      }, 700);
      return;
    }
  }
  renderPlayer();
}
function mixEnd() {
  if (MIX.src === 'tidal') tdPauseIfPlaying(); else if (MIX.src === 'sc') scPauseIfPlaying();
  MIX.on = false;
  renderPlayer(); refreshRows();
}
function mixOff() { MIX.on = false; }
function mixSeek0() {
  if (MIX.src === 'tidal') { if (TD.st) { TD.st.currentTime = 0; TD.stAt = Date.now(); } tdPost('/seek', { time: 0 }, { quiet: true }); }
  else { if (SC.st) { SC.st.elapsed = 0; SC.stAt = Date.now(); } scDo('seek', { time: 0 }, { quiet: true }); }
}
function mixAdvance() {
  if (MIX.advancing) return;
  MIX.advancing = true;
  // Stop the remote app moving on to its own next song.
  const nextKey = S.repeat === 'one' ? queue[qi] : userQueue[0] || queue[qi + 1] || (S.repeat === 'all' ? queue[0] : null);
  const nextT = nextKey && L.tMap.get(nextKey);
  if (!nextT || nextT.remote !== MIX.src || MIX.src === 'sc') { if (MIX.src === 'tidal') tdPauseIfPlaying(); else scPauseIfPlaying(); }
  MIX.skips = 0;
  nextTrack(true);
}
// Watch the remote app and move to the next song when the current one finishes.
function mixWatch() {
  if (!MIX.on || MIX.advancing) return;
  const st = MIX.src === 'tidal' ? TD.st : SC.st;
  const active = MIX.src === 'tidal' ? TD.active : SC.active;
  if (!active) { // user switched to something else (local song, other app) outside the playlist
    if (Date.now() - MIX.t0 > 3000) MIX.on = false;
    return;
  }
  if (!st) return;
  // A SoundCloud ad break: the song starts when it ends. Nothing to time or to skip until then.
  if (MIX.src === 'sc' && st.ad) { if (!MIX.seen) { MIX.t0 = Date.now(); if (MIX.sent) MIX.sent = MIX.t0; } return; }
  const match = mixCurMatches();
  const now = MIX.src === 'tidal' ? tdNow() : scNow();
  const dur = +st.duration || MIX.lastDur || 0;
  if (!MIX.seen) {
    if (match && st.playing) { MIX.seen = true; MIX.last = now; MIX.lastDur = dur; }
    // SoundCloud took the song and then began a different one: it passed this song over
    else if (MIX.src === 'sc' && MIX.sent && st.playing && !match && Date.now() - MIX.sent > 3000 && SC.stAt > MIX.sent + 1000) { toast(`SoundCloud couldn\u2019t play \u201c${(curTrack() || {}).title || 'this song'}\u201d, skipping`); MIX.sent = 0; mixAdvance(); }
    else if (Date.now() - MIX.t0 > 25000) { toast(`Couldn\u2019t start \u201c${(curTrack() || {}).title || 'this song'}\u201d, skipping`); MIX.seen = true; mixAdvance(); }
    return;
  }
  if (match) {
    MIX.lastDur = dur || MIX.lastDur;
    const lead = MIX.src === 'sc' ? 1.0 : 0.4;
    if (dur && st.playing && now >= dur - lead) { mixAdvance(); return; }
    // Song ended and the app stopped by itself
    if (!st.playing && dur && MIX.last >= dur - 3 && now >= dur - 3) { mixAdvance(); return; }
    MIX.last = now;
    return;
  }
  // The app moved to a different song.
  if (MIX.lastDur && MIX.last >= MIX.lastDur - 8) mixAdvance(); // it finished and autoplayed
  // The SoundCloud browser isn't showing, so nobody picked that song: SoundCloud dropped ours (its stream failed). On with the queue.
  else if (MIX.src === 'sc' && scBuiltin() && !(SC.engine && SC.engine.visible)) mixAdvance();
  else MIX.on = false; // picked something else in the app; leave the playlist
}
setInterval(mixWatch, 400);
// SoundCloud reports its own state (about once a second, and whenever something changes). The queue is looked at then
// too, so the end of a song is noticed on time whatever happens to this window's timers.
{ const _apply = scApplyState; scApplyState = function (d) { _apply(d); try { mixWatch(); } catch (e) {} }; }

// Starting TIDAL or SoundCloud directly (not from a Homestage playlist) leaves playlist mode.
{
  const _tdPlay = tdPlay;
  tdPlay = function (body, jump) { if (!MIX.internal) MIX.on = false; return _tdPlay(body, jump); };
  const _scPlayUrl = scPlayUrl;
  scPlayUrl = function (url, index, kind, more) { if (!MIX.internal) MIX.on = false; return _scPlayUrl(url, index, kind, more); };
}
// In playlist mode, next/prev/shuffle/repeat follow the Homestage queue.
for (const [k, fn] of Object.entries({ next: () => { MIX.skips = 0; nextTrack(); }, prev: () => prevTrack(), shuffle: () => toggleShuffle(), repeat: () => cycleRepeat() })) {
  const orig = A[k];
  A[k] = (el, e) => (MIX.on ? fn(el, e) : orig(el, e));
}
for (const k of ['tdLocal', 'scLocal']) { const orig = A[k]; A[k] = (el, e) => { MIX.on = false; return orig(el, e); }; }
// Player bar in playlist mode: show Homestage's shuffle and repeat, and a playlist hint.
function mixDecorate() {
  if (!MIX.on) return;
  const sh = $('#player [data-action=shuffle]'), rp = $('#player [data-action=repeat]');
  if (sh) sh.classList.toggle('on', !!S.shuffle);
  if (rp) { rp.classList.toggle('on', S.repeat !== 'off'); rp.innerHTML = S.repeat === 'one' ? I.repeat1 : I.repeat; rp.title = 'Repeat: ' + S.repeat; }
  const b = $('#player .np-text > span'); if (b && !$('.mix-from', b)) b.insertAdjacentHTML('beforeend', ' <span class="mix-from" title="Playing from your Homestage queue">\u00b7 Homestage queue</span>');
}

/* ---------- Actions ---------- */
Object.assign(A, {
  mixAddPl: (el) => { closeMenu(); const pl = S.playlists.find((p) => p.id === el.dataset.pl); if (!pl) return; const keys = mixKeysFrom(el); if (!keys.length) return; const n = mixAddTo(pl, keys); toast(n ? (keys.length > 1 ? `Added ${n} songs to ${pl.name}` : `Added to ${pl.name}`) : `Already in ${pl.name}`); },
  mixNewPl: (el) => {
    closeMenu(); const keys = mixKeysFrom(el); if (!keys.length) return;
    if (keys.length === 1) { newPlaylist(keys[0]); return; }
    promptDialog('Create playlist', `My Playlist #${S.playlists.length + 1}`, (name) => {
      const p = { id: 'pl' + Date.now().toString(36), name, tracks: [...new Set(keys)], created: Date.now() };
      S.playlists.push(p); save(); renderSidebar(); toast(`Added ${p.tracks.length} songs to ${name}`);
    }, 'Create');
  },
  mixLike: (el) => { closeMenu(); const [k] = mixKeysFrom(el); if (!k) return; if (S.liked.includes(k)) { toast('Already in Liked Songs'); return; } toggleLike(k); },
  mixAllMenu: (el) => { const r = el.getBoundingClientRect(); openMenu(r.left, r.bottom + 4, mixAllBlock(el.dataset.src, el.dataset.list)); },
});
// Clean up details of remote songs that are no longer in any playlist.
{
  const origRemove = A.mRemovePl;
  A.mRemovePl = (el, e) => { origRemove(el, e); mixPrune(); save(); };
  const origDel = A.deletePlaylist;
  A.deletePlaylist = (el, e) => { origDel(el, e); setTimeout(() => { mixPrune(); save(); }, 0); };
}
