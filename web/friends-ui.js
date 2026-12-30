/* Friends: songs and videos shared from a friend's Homestage appear in the library next to your own.
   friends.js (main process) connects the PCs; this file merges what friends share and draws Settings > Friends. */
'use strict';
const FR = { libs: [], st: null, invite: null, busy: false, err: '' };

// Library items for everything friends share. Skips what is already in the library here (same song or episode).
function friendItems() {
  const tracks = [], videos = [], subs = [];
  const mine = new Set(), lk = (...a) => a.map((x) => lc(x)).join('|');
  const mineT = new Map();
  for (const t of L.tracks) if (!t.owner) mineT.set('t' + lk(t.title, t.artist, t.album), t);
  FR.better = new Map(); // your song path -> a friend's higher-quality copy (duplicate finder)
  for (const v of L.videos) if (!v.owner) mine.add(v.type === 'episode' ? 'e' + lk(v.showId, v.season, v.episode != null ? v.episode + (v.part || '') : v.name) : 'm' + lk(v.title || v.ftitle, v.year || v.fyear || ''));
  for (const f of FR.libs) {
    FB[f.id] = f.base;
    const P = (id, x) => `friend://${f.id}/${id}${x || ''}`, img = (id) => (id ? P(id) : null);
    const own = { owner: f.id, ownerName: f.name, source: 'friend://' + f.id, size: 0 };
    const alb = new Map(); for (const a of f.lib.albums || []) for (const id of a.tracks) alb.set(id, a);
    for (const t of f.lib.tracks || []) {
      if (!t.id) continue;
      const af = Array.isArray(t.af) ? { codec: t.af[0], bits: t.af[1], sr: t.af[2], kbps: t.af[3], ch: t.af[4], lossless: !!t.af[5] } : null;
      const my = mineT.get('t' + lk(t.title, t.artist, t.album));
      if (my) {
        const d1 = +my.duration || 0, d2 = +t.dur || 0;
        if (af && my.af && (!d1 || !d2 || Math.abs(d1 - d2) <= 3) && frBetter(my.af, af)) {
          const prev = FR.better.get(my.path);
          if (!prev || frBetter(prev.af, af)) FR.better.set(my.path, { local: my, owner: f.id, ownerName: f.name, path: P(t.id, t.x), af });
        }
        continue;
      }
      const a = alb.get(t.id) || {};
      tracks.push({ ...own, kind: 'audio', path: P(t.id, t.x), dir: `friend://${f.id}/al/${t.albumId || ''}`, mtime: a.mtime || f.lib.at || 0,
        title: t.title || 'Untitled', artist: t.artist || 'Unknown Artist', album: t.album || 'Singles', albumArtist: a.artist && a.artist !== t.artist ? a.artist : null,
        track: t.n ?? null, disc: t.disc ?? null, year: t.year || a.year || null, duration: t.dur || null, cover: img(t.cover || a.cover), genre: a.genre || null,
        af, metaDone: true, tagTitle: true, tagAlbum: true });
    }
    for (const s of f.lib.shows || []) for (const e of s.episodes) {
      if (!e.id || mine.has('e' + lk(s.id, e.season, e.episode != null ? e.episode + (e.part || '') : e.name))) continue;
      const v = { ...own, kind: 'video', type: 'episode', path: P(e.id, e.x), dir: `friend://${f.id}/show/${s.id}`, name: e.name || e.label || s.title, mtime: s.mtime || 0,
        show: s.title, showYear: s.year || null, showId: s.id, season: e.season || 1, episode: e.episode ?? null, part: e.part || null, epTitle: e.name || null, tvDesc: e.desc || null,
        duration: e.dur || null, thumb: img(e.thumb), thumbTried: true, vmetaDone: true, fposter: img(s.backdrop || s.poster), title: s.title };
      setLabel(v); videos.push(v);
      if (e.sub) subs.push([lc(v.path.replace(/\.[^.]+$/, '')), P(e.sub, e.sx || '.srt')]);
    }
    for (const m of f.lib.movies || []) {
      if (!m.id || mine.has('m' + lk(m.title, m.year || ''))) continue;
      const v = { ...own, kind: 'video', type: 'movie', path: P(m.id, m.x), dir: `friend://${f.id}/movies`, name: m.title, mtime: m.mtime || 0,
        title: m.title, ftitle: m.title, year: m.year || null, fyear: m.year || null, poster: img(m.poster), thumb: img(m.thumb), thumbTried: true, vmetaDone: true,
        duration: m.dur || null, metaDesc: m.summary || null };
      videos.push(v);
      if (m.sub) subs.push([lc(v.path.replace(/\.[^.]+$/, '')), P(m.sub, m.sx || '.srt')]);
    }
  }
  return { tracks, videos, subs };
}
// Is audio format b clearly better than a? Lossless beats lossy; more bits or a higher sample rate beats lossless; a much higher bitrate beats lossy.
function frBetter(a, b) {
  if (!a || !b) return false;
  if (b.lossless !== a.lossless) return !!b.lossless;
  if (b.lossless) return (b.bits || 16) > (a.bits || 16) ? (b.sr || 0) >= (a.sr || 0) : (b.bits || 16) === (a.bits || 16) && (b.sr || 0) > (a.sr || 0);
  return (b.kbps || 0) >= (a.kbps || 0) + 64 && (b.kbps || 0) >= (a.kbps || 0) * 1.25;
}
function frQual(af) {
  if (!af) return '';
  return af.lossless ? `${af.codec || 'Lossless'} ${af.bits || 16}-bit/${af.sr ? +(af.sr / 1000).toFixed(1) : '?'} kHz` : `${af.codec || 'Lossy'} ${af.kbps ? af.kbps + ' kbps' : ''}`.trim();
}
// Called by scanAll after it rebuilds the lists from the folders (friend items are added again each time)
function friendsAppend() {
  L.tracks = L.tracks.filter((t) => !t.owner); L.videos = L.videos.filter((v) => !v.owner);
  for (const [k, p] of [...L.subs]) if (/^friend:/.test(p)) L.subs.delete(k);
  const x = friendItems();
  L.tracks.push(...x.tracks); L.videos.push(...x.videos);
  for (const [k, p] of x.subs) if (!L.subs.has(k)) L.subs.set(k, p);
}
// Friends came online, went away or changed what they share: redo the friend part of the library
function friendsApply() {
  const before = L.tracks.length + L.videos.length;
  friendsAppend();
  L.tMap = new Map(L.tracks.map((t) => [t.path, t]));
  if (typeof mixInject === 'function') mixInject();
  L.vMap = new Map(L.videos.map((v) => [v.path, v]));
  buildIndexes();
  if (before !== L.tracks.length + L.videos.length || FR.libs.length) softRender();
  renderLibSwitch();
}
// Top bar: All / My files / each connected friend. Hidden until a friend shares something.
function renderLibSwitch() {
  const el = document.getElementById('libSwitch'); if (!el) return;
  const libs = FR.libs.filter((f) => f.lib && (f.lib.tracks.length || f.lib.movies.length || f.lib.shows.length));
  el.hidden = !libs.length;
  if (!libs.length) { el.innerHTML = ''; return; }
  const cur = libView();
  frGroupMap();
  const gtabs = [], solo = [];
  const gs = (FR.st && FR.st.groups) || [];
  for (const g of gs) { const ids = FG[g.id]; if (ids && libs.some((f) => ids.has(f.id))) gtabs.push(g); }
  const grouped = new Set(gtabs.flatMap((g) => [...FG[g.id]]));
  for (const f of libs) if (!grouped.has(f.id)) solo.push(f);
  const b = (id, label, title) => `<button data-action="libView" data-id="${esc(id)}" class="${cur === id ? 'on' : ''}" role="tab" aria-selected="${cur === id}" title="${esc(title)}">${esc(label)}</button>`;
  el.innerHTML = b('all', 'All', 'Everything: your files and your friends’') + b('local', 'My files', 'Only the files on this PC') + gtabs.map((g) => b(g.id, g.name, `What the people in ${g.name} share: ` + libs.filter((f) => FG[g.id].has(f.id)).map((f) => f.name).join(', '))).join('') + solo.map((f) => b(f.id, f.name, `Only what ${f.name} shares`)).join('');
}
window.renderLibSwitch = renderLibSwitch;
// The library tabs past All and My files, for the phone too: [{ id, name, m: [friend ids] }] (none until a friend shares something)
function libTabsData() {
  const libs = FR.libs.filter((f) => f.lib && (f.lib.tracks.length || f.lib.movies.length || f.lib.shows.length));
  if (!libs.length) return [];
  frGroupMap();
  const out = [], grouped = new Set();
  for (const g of (FR.st && FR.st.groups) || []) { const ids = FG[g.id]; const m = ids ? libs.filter((f) => ids.has(f.id)).map((f) => f.id) : []; if (m.length) { out.push({ id: g.id, name: g.name, m }); m.forEach((x) => grouped.add(x)); } }
  for (const f of libs) if (!grouped.has(f.id)) out.push({ id: f.id, name: f.name, m: [f.id] });
  return out;
}
window.libTabsData = libTabsData;
// Group id -> friend ids in it (used by the library tabs)
function frGroupMap() {
  for (const k of Object.keys(FG)) delete FG[k];
  const st = FR.st; if (!st) return;
  const idOf = new Map(st.friends.filter((f) => f.id).map((f) => [f.key, f.id]));
  for (const g of st.groups || []) FG[g.id] = new Set(g.members.map((k) => idOf.get(k)).filter(Boolean));
}
let frLoading = null;
async function friendsLoad(force) {
  if (!hs.friendsLibraries) return;
  if (frLoading) return frLoading;
  frLoading = (async () => {
    try {
      const libs = await hs.friendsLibraries(!!force);
      const sig = (a) => a.map((f) => f.id + ':' + f.lib.at + ':' + f.lib.tracks.length + ':' + f.lib.movies.length + ':' + f.lib.shows.length + ':' + f.base).join(',');
      const was = sig(FR.libs);
      FR.libs = Array.isArray(libs) ? libs : [];
      if (sig(FR.libs) !== was) friendsApply();
    } catch {}
  })();
  try { await frLoading; } finally { frLoading = null; }
}
window.friendsLoad = friendsLoad;

// ---------- Settings > Friends ----------
function friendsSettingsHTML() {
  const st = FR.st;
  if (!st) return '<div class="nf-card" id="frCard"><p class="rm-note">Friends aren\u2019t available in this copy of Homestage.</p></div>';
  if (FR.invite && !st.friends.some((f) => f.key === FR.invite.key && f.pending)) FR.invite = null; // used or removed
  const sh = st.share, groups = st.groups || [];
  const gname = (id) => (groups.find((g) => g.id === id) || {}).name || '';
  const conn = st.error ? `<span class="nf-status err">${esc(st.error)}</span>` : st.connected ? `<span class="nf-status ok">${I.check}Connected</span>` : st.friends.length ? '<span class="nf-status">Connecting\u2026</span>' : '';
  const fr = st.friends.map((f) => `<div class="src fr-row"><div style="flex:1"><b>${esc(f.name)}</b><span>${f.expired ? 'Invite expired. Remove it and make a new one.' : f.pending ? 'Waiting for them to add your invite code (works for 7 days)' : f.online ? (f.sharing && (f.songs || f.videos) ? `Online \u00b7 ${f.songs} song${f.songs === 1 ? '' : 's'}, ${f.videos} video${f.videos === 1 ? '' : 's'}` : 'Online \u00b7 not sharing anything with you right now') : 'Offline'}<br>${f.groups.length ? 'In ' + f.groups.map((g) => esc(gname(g))).join(', ') : 'Not in a group, so they can\u2019t see your files'}</span></div>
    ${f.pending && FR.invite && FR.invite.key === f.key ? '' : f.pending ? `<button class="pill" data-action="frShowCode" data-key="${esc(f.key)}">Show code</button>` : ''}<button class="pill" data-action="frRemove" data-key="${esc(f.key)}">Remove</button></div>`).join('');
  const inv = FR.invite ? `<div class="fr-invite"><b>Invite code</b><span>Send this to your friend. They paste it in Homestage under Settings, Friends, Add a friend. It works once, for one friend.</span>
    ${FR.invite.code ? `<textarea class="fr-code" readonly rows="3">${esc(FR.invite.code)}</textarea><div class="row" style="justify-content:flex-end;gap:8px"><button class="pill" data-action="frCopy">Copy code</button><button class="pill" data-action="frInviteDone">Done</button></div>` : '<p class="rm-note">Getting your connection ready\u2026</p>'}</div>` : '';
  return `<div class="nf-card" id="frCard">
    <div class="fr-namerow"><div style="flex:1"><b>Your name</b><span>What your friends see.</span></div><input class="fr-name" data-change="frName" value="${esc(st.me.name)}" maxlength="40" aria-label="Your name"></div>
    <label class="toggle-row"><input type="checkbox" data-change="frShare" ${sh.on ? 'checked' : ''}><div><b>Share my library with friends</b><span>Friends can play and stream what you share while Homestage is open on this PC (or running in the tray). Files stay on this PC.</span></div></label>
    ${/Mac/.test(navigator.platform) ? '' : `<label class="toggle-row" style="margin-top:10px"><input type="checkbox" data-change="frAwake" ${st.awake ? 'checked' : ''}><div><b>Keep this PC awake while serving</b><span>A PC that is asleep can\u2019t be reached, so with this on Homestage stops Windows from going to sleep while friends or your phone can use your library. The screen still turns off as usual. Works best with Homestage set to keep running in the tray (Phone and background).</span></div></label>`}
  </div>
  <h3 class="set-h">Groups</h3>
  <p class="set-lead">Each group picks what its people can see. A friend sees what any of their groups shares and never who else is in a group. A friend in no group sees nothing. New friends join ${groups[0] ? '\u201c' + esc(groups[0].name) + '\u201d' : 'the first group'}; change that here.</p>
  ${groups.map((g) => frGroupHTML(g, st)).join('')}
  <div class="row" style="justify-content:flex-start;margin:8px 0 18px"><button class="pill" data-action="frGroupAdd">New group</button></div>
  <h3 class="set-h">Friends</h3><div class="nf-card">
    ${fr || '<p class="rm-note">No friends yet. Invite a friend, or add one with the code they sent you.</p>'}
    ${inv}
    ${FR.adding ? `<div class="fr-invite"><b>Add a friend</b><span>Paste the invite code your friend sent you.</span><textarea class="fr-code" id="frPaste" rows="3" placeholder="HS1-\u2026"></textarea>${FR.err ? `<p class="nf-status err">${esc(FR.err)}</p>` : ''}<div class="row" style="justify-content:flex-end;gap:8px"><button class="pill" data-action="frAddCancel">Cancel</button><button class="btn accent" data-action="frAddGo" ${FR.busy ? 'disabled' : ''}>${FR.busy ? 'Connecting\u2026' : 'Add friend'}</button></div></div>` : ''}
    <div class="td-row">${conn}<span class="rm-pills"><button class="pill" data-action="frInvite">Invite a friend</button><button class="pill" data-action="frAdd">Add a friend</button>${st.friends.some((f) => !f.pending) ? '<button class="pill" data-action="frRefresh">Refresh</button>' : ''}${FR.better && FR.better.size ? `<button class="pill" data-action="frBetter" title="Songs a friend has in higher quality than yours">Better copies (${FR.better.size})</button>` : ''}</span></div>
    <p class="rm-note">Homestage connects your PCs through a private Cloudflare link it sets up by itself; there is nothing to install or sign up for. Your friend\u2019s music and videos show up in your library, marked as shared, whenever their Homestage is running.</p>
  </div>`;
}
function frGroupHTML(g, st) {
  const folders = Array.isArray(g.folders) ? g.folders : null, d = `data-g="${esc(g.id)}"`;
  const people = st.friends.map((f) => `<label><input type="checkbox" data-change="frGMember" ${d} data-key="${esc(f.key)}" ${g.members.includes(f.key) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('');
  return `<div class="nf-card fr-group">
    <div class="fr-namerow"><input class="fr-name fr-gname" data-change="frGName" ${d} value="${esc(g.name)}" maxlength="40" aria-label="Group name"><button class="pill" data-action="frGroupDel" ${d}>Delete group</button></div>
    <div class="fr-what"><label><input type="checkbox" data-change="frGMusic" ${d} ${g.music ? 'checked' : ''}> Music</label><label><input type="checkbox" data-change="frGVideo" ${d} ${g.video ? 'checked' : ''}> TV shows and movies</label></div>
    <div class="fr-folders"><b>Folders</b>${S.sources.map((p) => `<label><input type="checkbox" data-change="frGFolder" ${d} data-path="${esc(p)}" ${!folders || folders.includes(p) ? 'checked' : ''}> ${esc(p)}</label>`).join('') || '<span class="rm-note">Add folders under Library first.</span>'}</div>
    <div class="fr-folders"><b>People</b>${people || '<span class="rm-note">No friends yet. Invite someone below.</span>'}</div>
  </div>`;
}
function frBetterRows(list) {
  return list.map((b, i) => `<label class="dup-row"><input type="checkbox" data-dup="b" data-i="${i}">${dupRowArt(b.local)}<div class="dup-txt"><b>${esc(b.local.title)}</b><span>${esc(b.local.artist)}</span></div><div class="dup-to"><span class="dup-q">${esc(frQual(b.local.af))}</span><span class="dup-arrow">\u2192</span><span class="dup-file">${esc(b.ownerName)}\u2019s copy \u00b7 ${esc(frQual(b.af))}</span></div></label>`).join('');
}
function frBetterSection(list, bare) {
  if (!list.length) return '';
  return `${bare ? '' : `<h3 class="dup-h">Better copies from friends (${list.length})</h3>`}<p class="rm-note">Only songs a friend has in higher quality. Tick the ones to download; your file goes to the Recycle Bin and the friend\u2019s copy takes its place.</p><div class="dup-list">${frBetterRows(list)}</div>`;
}
function frBetterDialog() {
  friendItems();
  const list = [...(FR.better || new Map()).values()];
  if (!list.length) { toast('None of your songs have a better copy in what your friends share'); return; }
  DUP.better = list; DUP.scan = null;
  showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog wide" id="dupDlg"><h2>Better copies from friends (${list.length})</h2>${frBetterSection(list, true)}
    <div class="row"><button class="pill" data-action="closeOverlay">Cancel</button><button class="btn accent" data-action="dupApply">Apply</button></div></div></div>`);
}
// Download the ticked friend copies over your files. Playlists, likes and play counts follow the file if its name changes.
async function frBetterApply(list) {
  if (!list.length) return 0;
  toast(`Downloading ${list.length} song${list.length === 1 ? '' : 's'} from your friends\u2026`, 4000);
  let ok = 0, err = '';
  for (const b of list) {
    const r = await hs.friendsReplace(b.local.path, b.path);
    if (!r || !r.ok) { err = (r && r.error) || 'failed'; continue; }
    ok++;
    if (r.path !== b.local.path) {
      const js = JSON.stringify(S), a = JSON.stringify(b.local.path), z = JSON.stringify(r.path);
      if (js.includes(a)) Object.assign(S, JSON.parse(js.split(a).join(z)));
    }
  }
  save();
  toast(ok ? `Replaced ${ok} song${ok === 1 ? '' : 's'} with better copies${err ? ` (${list.length - ok} failed: ${err})` : ''}` : `Couldn\u2019t download: ${err}`, 5000);
  await scanAll(true);
  return ok;
}
window.frBetterSection = frBetterSection; window.frBetterApply = frBetterApply;
function frRedraw() {
  const el = document.querySelector('#setBody[data-page="friends"]');
  if (!el) return;
  const pasted = $('#frPaste') ? $('#frPaste').value : null, keep = el.scrollTop;
  libraryDialog('friends').then(() => { if (pasted != null && $('#frPaste')) $('#frPaste').value = pasted; const b = $('#setBody'); if (b) b.scrollTop = keep; });
}
async function friendsState() { if (hs.friendsState) { FR.st = await hs.friendsState(); frGroupMap(); } return FR.st; }
window.friendsState = friendsState;
// While an invite waits for this PC's address, make the code as soon as the address is known
async function frFillInvite() {
  if (!FR.invite || FR.invite.code || !FR.st || !FR.st.connected) return;
  FR.invite.code = await hs.friendsInviteCode(FR.invite.key);
}
let frT = null;
if (hs.onFriends) hs.onFriends((st) => {
  FR.st = st;
  const was = JSON.stringify(Object.entries(FG).map(([k, v]) => [k, [...v]]));
  frGroupMap();
  if (was !== JSON.stringify(Object.entries(FG).map(([k, v]) => [k, [...v]])) && /^g/.test(S.libView || '')) { buildIndexes(); softRender(); }
  renderLibSwitch();
  frFillInvite().then(frRedraw);
  clearTimeout(frT); frT = setTimeout(() => friendsLoad(), 800);
});
const frSave = async (c) => { FR.st = await hs.friendsSet(c); frRedraw(); };
document.addEventListener('change', (e) => {
  const t = e.target, c = t.dataset && t.dataset.change;
  if (!c || !/^fr/.test(c) || !FR.st) return;
  if (c === 'frName') frSave({ name: t.value });
  if (c === 'frShare') frSave({ share: { on: t.checked } });
  if (c === 'frAwake') frSave({ awake: t.checked });
  const g = t.dataset.g && (FR.st.groups || []).find((x) => x.id === t.dataset.g);
  if (!g) return;
  if (c === 'frGName') frSave({ group: { id: g.id, name: t.value } });
  if (c === 'frGMusic') frSave({ group: { id: g.id, music: t.checked } });
  if (c === 'frGVideo') frSave({ group: { id: g.id, video: t.checked } });
  if (c === 'frGMember') frSave({ group: { id: g.id, member: { key: t.dataset.key, on: t.checked } } });
  if (c === 'frGFolder') {
    let f = Array.isArray(g.folders) ? g.folders.filter((x) => S.sources.includes(x)) : [...S.sources];
    f = t.checked ? [...new Set([...f, t.dataset.path])] : f.filter((x) => x !== t.dataset.path);
    frSave({ group: { id: g.id, folders: S.sources.every((s) => f.includes(s)) ? null : f } });
  }
});
Object.assign(A, {
  libView: (el) => { S.libView = el.dataset.id; save(); buildIndexes(); renderAll(); renderLibSwitch(); },
  frInvite: async () => {
    const r = await hs.friendsInvite();
    await friendsState();
    const f = FR.st.friends[FR.st.friends.length - 1];
    FR.invite = { key: f && f.key, code: r && !r.waitingForAddress ? r.code : null };
    await frFillInvite(); frRedraw();
  },
  frShowCode: async (el) => { FR.invite = { key: el.dataset.key, code: null }; await friendsState(); await frFillInvite(); frRedraw(); },
  frCopy: () => { if (FR.invite && FR.invite.code) { navigator.clipboard.writeText(FR.invite.code).then(() => toast('Invite code copied'), () => {}); } },
  frInviteDone: () => { FR.invite = null; frRedraw(); },
  frAdd: () => { FR.adding = true; FR.err = ''; frRedraw(); },
  frAddCancel: () => { FR.adding = false; FR.err = ''; frRedraw(); },
  frAddGo: async () => {
    const code = $('#frPaste') ? $('#frPaste').value.trim() : '';
    if (!code) return;
    FR.busy = true; FR.err = ''; frRedraw();
    const r = await hs.friendsAccept(code);
    FR.busy = false;
    if (r && r.error) { FR.err = r.error; frRedraw(); if ($('#frPaste')) $('#frPaste').value = code; return; }
    FR.adding = false;
    toast(r.online ? `Connected with ${r.name}` : `${r.name} added. You\u2019ll see their library when their Homestage is running.`, 5000);
    await friendsState(); frRedraw(); friendsLoad(true);
  },
  frRemove: (el) => {
    const f = FR.st && FR.st.friends.find((x) => x.key === el.dataset.key);
    if (!f || !confirm(f.pending ? 'Cancel this invite? The code will stop working.' : `Remove ${f.name}? Their music and videos leave your library, and they can no longer play yours.`)) return;
    if (FR.invite && FR.invite.key === f.key) FR.invite = null;
    hs.friendsRemove(f.key).then(async () => { await friendsState(); frRedraw(); FR.libs = FR.libs.filter((x) => x.id !== f.id); friendsApply(); });
  },
  frGroupAdd: () => promptDialog('New group', `Group ${((FR.st && FR.st.groups) || []).length + 1}`, (name) => frSave({ groupAdd: { name } }), 'Create'),
  frGroupDel: (el) => {
    const g = FR.st && (FR.st.groups || []).find((x) => x.id === el.dataset.g); if (!g) return;
    if (!confirm(`Delete \u201c${g.name}\u201d? Its people stop seeing what this group shares (unless another group shares it with them).`)) return;
    frSave({ groupDel: g.id });
  },
  frBetter: () => frBetterDialog(),
  frRefresh: async () => { toast('Checking your friends\u2026'); await friendsLoad(true); await friendsState(); frRedraw(); },
});
// First look once the library is in
(function frBoot() { if (typeof L === 'object' && L.ready) { friendsState(); friendsLoad(); setInterval(() => friendsLoad(), 10 * 60000); } else setTimeout(frBoot, 1500); })();
