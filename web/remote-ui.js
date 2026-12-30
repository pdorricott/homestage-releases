/* ---------- Phone and tablet (Homestage Mobile) ----------
   Homestage can run a small server on this PC so phones and tablets on the same Wi-Fi can stream the
   local music and video library. The server lives in the main process (remote.js); this file gives it a
   snapshot of the library, takes watch progress back from the phone, and draws the Settings section. */
const RM = { info: null, bg: null };

// Library snapshot for the phone. Paths stay on the PC: the server swaps every path for an opaque id
// and only ever serves files that appear in this snapshot.
function remoteSnapshot0() {
  const FI = (f) => (S.sources || []).indexOf(f); // the folder a file is in, for the phone to narrow to a profile
  const cov = (t) => t.cover || t.coverFallback || null;
  const subOf = (p) => L.subs.get(lc(p.replace(/\.[^.]+$/, ''))) || null;
  // File details for the phone's Now Playing, kept short: [format, bit depth, sample rate, kbps, channels, 1 when lossless]
  const afOf = (a) => (a && (a.codec || a.sr || a.kbps) ? [a.codec || '', a.bits || 0, a.sr || 0, a.kbps || 0, a.ch || 0, a.lossless ? 1 : 0] : null);
  const tracks = L.tracks.map((t) => ({ p: t.path, title: t.title, artist: t.artist, album: t.album, albumId: t.albumId, n: t.track ?? null, disc: t.disc ?? null, dur: t.duration || null, cover: cov(t), year: t.year || null, m: t.mtime || 0, af: afOf(t.af), s: FI(t.source), ...(t.owner ? { o: t.owner } : {}) }));
  const albums = [...L.albums.values()].map((a) => ({ id: a.id, name: a.name, artist: a.artist, year: a.year || null, cover: a.cover || null, mtime: a.mtime || 0, genre: (a.online && a.online.genre) || null, tracks: a.tracks.map((t) => t.path) })).filter((a) => a.tracks.length);
  const shows = [...L.shows.values()].map((s) => {
    const tv = TV.get(s.id);
    return {
      id: s.id, title: s.title, year: s.year || null, poster: showPics(s).tall || showThumb(s), backdrop: showPics(s).wide, mtime: s.mtime || 0,
      summary: tv && tv.ok ? tv.summary || null : null, genres: tv && tv.ok ? tv.genres || [] : [], network: tv && tv.ok ? tv.network || null : null,
      episodes: s.episodes.map((e) => ({ p: e.path, season: e.season, episode: e.episode ?? null, part: e.part || undefined, name: epName(e) || null, label: e.label || null, desc: e.tvDesc || e.metaDesc || null, dur: e.duration || null, thumb: e.thumb || null, sub: subOf(e.path), s: FI(e.source), ...(e.owner ? { o: e.owner } : {}) })),
    };
  });
  const movies = L.movies.map((m) => ({ p: m.path, title: m.title, year: m.year || null, poster: moviePics(m).tall || m.poster || null, thumb: m.thumb || null, summary: (m.online && m.online.summary) || m.metaDesc || null, tagline: (m.online && m.online.tagline) || null, dur: m.duration || null, mtime: m.mtime || 0, sub: subOf(m.path), s: FI(m.source), ...(m.owner ? { o: m.owner } : {}) }));
  const vids = new Set(L.videos.map((v) => v.path));
  const prog = {};
  for (const [p, x] of Object.entries(S.vprog || {})) if (vids.has(p) && x) prog[p] = { t: x.t || 0, d: x.d || 0, done: !!x.done, at: x.at || 0 };
  const local = (arr) => (arr || []).filter((p) => typeof p === 'string' && L.tMap.has(p));
  // What each profile has of its own (1.40). Smart playlists are sent filled in, as playlists the phone can't edit.
  const mine = (D) => {
    const pr = {};
    for (const [p, x] of Object.entries(D.vprog || {})) if (vids.has(p) && x) pr[p] = { t: x.t || 0, d: x.d || 0, done: !!x.done, at: x.at || 0 };
    const smart = typeof smartTracks === 'function' ? (D.smart || []).map((sp) => ({ id: sp.id, name: sp.name, smart: true, tracks: smartTracksFor(D, sp) })) : [];
    return { prog: pr, playlists: [...(D.playlists || []).map((p) => ({ id: p.id, name: p.name, tracks: local(p.tracks) })), ...smart], liked: local(D.liked), mylist: (D.mylist || []).filter((x) => typeof x === 'string') };
  };
  const me = mine(S);
  const profiles = (S.profiles || []).length > 1 ? S.profiles.map((p) => ({ id: p.id, name: p.name, color: p.color })) : null;
  const pdata = profiles ? Object.fromEntries(S.profiles.map((p) => [p.id, p.id === S.profile ? me : mine(profData(p.id))])) : null;
  return {
    name: 'Homestage', at: Date.now(), tracks, albums, shows: shows.filter((s) => s.episodes.length), movies, ...me, prog: { ...prog, ...me.prog },
    profiles, active: S.profile || null, pdata,
    vis: profiles && typeof profVis === 'function' ? Object.fromEntries(Object.entries(profVis()).map(([k, fs]) => [k, fs.map(FI).filter((i) => i >= 0)])) : null,
    // friends' libraries (1.43): which profiles see them, and the same tabs as the top bar here (All, My files, groups, friends)
    fr: profiles && typeof pFriendsOn === 'function' ? Object.fromEntries(S.profiles.map((p) => [p.id, pFriendsOn(p)])) : null,
    ltabs: typeof libTabsData === 'function' ? libTabsData() : [],
  };
}
// The phone gets every file on this PC (each phone is then given only its own profile's folders), whatever this
// window shows right now: another profile, or one friend's tab
function remoteSnapshot() {
  const narrowed = (typeof profLimited === 'function' && profLimited()) || libView() !== 'all';
  if (!narrowed) return remoteSnapshot0();
  VIEW_FULL = true; buildIndexes();
  try { return remoteSnapshot0(); } finally { VIEW_FULL = false; buildIndexes(); }
}
window.remoteSnapshot = remoteSnapshot;
// Listening stats for the phone's Settings: [path, plays, last played] for local songs, the daily log and the hours
function remoteStats(pr) {
  const D = typeof profData === 'function' ? profData(pr) : S;
  const plays = [];
  for (const [p, x] of Object.entries(D.plays || {})) if (x && x[0] && L.tMap.has(p)) plays.push([p, x[0], x[1] || 0]);
  return { plays, days: D.listenDays || {}, hours: D.listenHours || [] };
}
window.remoteStats = remoteStats;

// Progress from the phone, so "Continue watching" is the same on both.
if (window.hs && hs.onRemoteProgress) hs.onRemoteProgress((x) => {
  if (!x || !x.p || !L.vMap.has(x.p)) return;
  const D = typeof profData === 'function' ? profData(x.pr) : S;
  D.vprog = D.vprog || {};
  const cur = D.vprog[x.p];
  if (cur && cur.at > x.at) return;
  D.vprog[x.p] = { t: x.t, d: x.d, at: x.at || Date.now(), done: !!x.done };
  if (typeof yearsAddVideo === 'function' && x.t) yearsAddVideo(D, x.p, Math.round(x.t), true);
  save();
  if (S.mode === 'video' && typeof softRender === 'function') softRender();
});

function remoteSectionHTML() {
  const i = RM.info || {};
  const on = !!i.enabled;
  const urls = (i.urls || []);
  const status = !on ? '' : i.error ? `<span class="nf-status err">${esc(i.error)}</span>`
    : urls.length ? `<span class="nf-status ok">${I.check}Running${i.clients ? ` \u00b7 ${i.clients} device${i.clients === 1 ? '' : 's'} connected recently` : ''}</span>`
    : '<span class="nf-status err">No Wi-Fi or network connection found on this computer.</span>';
  return `<div class="nf-card rm-card" id="rmCard">
    <label class="toggle-row"><input type="checkbox" data-change="remoteOn" ${on ? 'checked' : ''}><div><b>Phone and tablet</b><span>Stream your music and videos to a phone or tablet on the same Wi-Fi. Open the address below in the phone\u2019s browser, or scan the code with its camera, then add it to the home screen. Homestage has to be running on this PC, in its window or in the background. When TIDAL or SoundCloud is playing here, the phone shows \u201cPlaying on your PC\u201d and can listen to it live (a second or two behind); the PC goes quiet meanwhile.</span></div></label>
    ${on ? `<div class="rm-body">
      ${i.qr ? `<img class="rm-qr" src="${i.qr}" alt="QR code for Homestage on your phone">` : ''}
      <div class="rm-info">
        ${urls.length ? urls.map((u, k) => `<div class="rm-url ${k ? 'alt' : ''}"><code>${esc(u.url)}</code><small>${esc(u.name)}</small></div>`).join('') : ''}
        <div class="rm-code">Pairing code <b>${esc(i.code || '')}</b></div>
        <p class="rm-note">The phone asks for this code the first time. The QR code includes it. ${/Mac/.test(navigator.platform) ? 'If the Mac asks whether Homestage may accept incoming connections or find devices on your network, allow it.' : 'If Windows asks whether Homestage may use the network, allow private networks.'}</p>
        <p class="rm-note"><b>Android app.</b> Open the address on your Android phone and choose Get the app. The app keeps music playing with the screen off, adds lock screen and headphone controls, and puts your music in Android Auto.</p>
        <p class="rm-note">On Android, if Chrome says the site can\u2019t be reached (ERR_TOO_MANY_RETRIES), open Settings, Apps, Chrome, Permissions and set Nearby devices to Allow.</p>
        <div class="td-row">${status}<span class="rm-pills"><button class="pill" data-action="remoteUsage">Data usage</button><button class="pill" data-action="remoteNewCode">New pairing code</button></span></div>
      </div></div>
      ${funnelHTML(i.funnel)}` : ''}
    ${bgHTML(on)}
  </div>`;
}
// Keep the phone server available without the Homestage window: stay in the tray, start with Windows.
function bgHTML(on) {
  const b = RM.bg;
  const mac = /Mac/.test(navigator.platform);
  if (!b || (!on && !b.keep && !(typeof FR === 'object' && FR.st && FR.st.friends.length))) return ''; // nothing to keep running
  return `<label class="toggle-row rm-bg"><input type="checkbox" data-change="bgKeep" ${b.keep ? 'checked' : ''}><div><b>Keep running in the background</b><span>${mac ? 'Closing the Homestage window leaves the phone server and friend sharing running. Homestage stays in the menu bar at the top of the screen: click its icon to switch the phone server or sharing on or off, see who is connected, or quit. While it serves, the Mac stays awake (the display can still sleep).' : 'Closing the Homestage window leaves the phone server and friend sharing running. Homestage stays in the system tray next to the clock: click its icon to open Homestage, right-click it to switch the phone server or sharing on or off, or to quit.'}</span>${b.keep && !b.trayOk ? '<span class="nf-status err">Homestage couldn\u2019t add its tray icon, so closing the window still quits.</span>' : ''}</div></label>
    ${b.autostartOk ? `<label class="toggle-row rm-bg ${b.keep ? '' : 'off'}"><input type="checkbox" data-change="bgAuto" ${b.autostart ? 'checked' : ''} ${b.keep ? '' : 'disabled'}><div><b>${mac ? 'Open at login' : 'Start with Windows'}</b><span>Starts Homestage in the background when you sign in to this ${mac ? 'Mac' : 'PC'}, so your phone and friends can connect without you opening Homestage first.</span></div></label>` : ''}
    ${mac ? '' : `<label class="toggle-row rm-bg"><input type="checkbox" data-change="bgAwake" ${typeof FR === 'object' && FR.st && FR.st.awake ? 'checked' : ''}><div><b>Keep this PC awake while serving</b><span>A PC that is asleep can\u2019t be reached, so with this on Homestage stops Windows from going to sleep while the phone server or friend sharing is on. The screen still turns off as usual.</span></div></label>`}`;
}
async function bgSet(c) {
  RM.bg = await hs.bgSet(c);
  const el = document.querySelector('#rmCard'); if (el) el.outerHTML = remoteSectionHTML();
}
// "Cast to TVs anywhere": Tailscale Funnel gives Homestage a public HTTPS address that a Chromecast can reach
// from any network. Only cast links and phones already paired with this PC can use it.
function funnelHTML(f) {
  if (!f) return '';
  let state = '';
  if (f.on) {
    if (!f.installed) state = '<span class="nf-status err">Tailscale isn\u2019t installed on this computer.</span>';
    else if (!f.running || !f.host) state = '<span class="nf-status err">Tailscale isn\u2019t signed in on this computer. Open Tailscale and sign in.</span>';
    else if (f.msg && f.msg.enableUrl) state = `<span class="nf-status err">Tailscale needs a one-time approval to turn on Funnel for this computer.</span><button class="pill" data-action="remoteOpenLink" data-url="${esc(f.msg.enableUrl)}">Approve in Tailscale</button><button class="pill" data-action="remoteRecheck">Check again</button>`;
    else if (f.msg && f.msg.error) state = `<span class="nf-status err">${esc(f.msg.error)}</span><button class="pill" data-action="remoteRecheck">Check again</button>`;
    else if (f.active) state = `<span class="nf-status ok">${I.check}Ready \u00b7 <code>https://${esc(f.host)}</code></span>`;
    else state = '<span class="nf-status wait">Turning on\u2026</span><button class="pill" data-action="remoteRecheck">Check again</button>';
  }
  return `<label class="toggle-row rm-funnel"><input type="checkbox" data-change="remoteFunnel" ${f.on ? 'checked' : ''}><div><b>Cast to TVs anywhere</b><span>Lets your phone cast videos to a TV with Chromecast built in, even when you\u2019re away from home. Uses Tailscale Funnel, which gives Homestage a public secure address; only phones paired with this PC and the TV you cast to can use it. Video is sent at up to about 3.5 Mbps by default because Funnel limits speed.</span></div></label>
    ${f.on ? `<div class="td-row rm-funnel-state">${state}</div>` : ''}`;
}
async function remoteFunnel(on) {
  const el = document.querySelector('#rmCard');
  if (el && on) { const st = el.querySelector('.rm-funnel'); if (st) st.insertAdjacentHTML('afterend', '<div class="td-row rm-funnel-state"><span class="nf-status wait">Turning on\u2026</span></div>'); }
  RM.info = await hs.remoteConfig({ funnel: !!on });
  const e2 = document.querySelector('#rmCard'); if (e2) e2.outerHTML = remoteSectionHTML();
  if (on) { clearInterval(RM.poll); let n = 0; RM.poll = setInterval(() => { if (++n > 90 || !document.querySelector('#rmCard') || (RM.info && RM.info.funnel && RM.info.funnel.active)) { clearInterval(RM.poll); return; } remoteRefresh(); }, 10000); }
}
async function remoteRefresh() {
  if (!hs.remoteStatus) return;
  try { RM.info = await hs.remoteStatus(); } catch { RM.info = null; }
  try { RM.bg = hs.bgInfo ? await hs.bgInfo() : null; } catch { RM.bg = null; }
  const el = document.querySelector('#rmCard'); if (el) el.outerHTML = remoteSectionHTML();
}
async function remoteSet(on) {
  RM.info = await hs.remoteConfig({ enabled: !!on });
  try { RM.bg = hs.bgInfo ? await hs.bgInfo() : null; } catch {} // switching the phone server on can switch the background options on with it
  const el = document.querySelector('#rmCard'); if (el) el.outerHTML = remoteSectionHTML();
}
async function remoteNewCode() {
  RM.info = await hs.remoteNewCode();
  const el = document.querySelector('#rmCard'); if (el) el.outerHTML = remoteSectionHTML();
  toast('New pairing code. Phones paired before will need to scan the new code.');
}
if (window.hs && hs.remoteStatus) setTimeout(remoteRefresh, 1500);
// The tray icon can switch the phone server and "Start with Windows" too; keep Settings in step
if (window.hs && hs.onBgChanged) hs.onBgChanged(() => remoteRefresh());

// ---------- Data usage: what the phone server has sent, by day ----------
const RU = { period: 'today', armed: false, timer: null };
const RU_KINDS = [['music', 'Music'], ['video', 'Videos'], ['live', 'Live from PC (TIDAL, SoundCloud)'], ['art', 'Artwork'], ['cast', 'Casting to TVs'], ['app', 'Android app downloads'], ['other', 'Pages and library lists']];
const RU_DEVS = [['app', 'Homestage Android app'], ['android', 'Browser on Android'], ['ios', 'Browser on iPhone or iPad'], ['browser', 'Other browsers'], ['tv', 'TVs (casting)']];
const RU_PERIODS = [['today', 'Today'], ['week', '7 days'], ['month', '30 days'], ['all', 'All time']];
function fmtBytes(n) {
  if (!n) return '0 MB';
  if (n < 1e6) return (n / 1e3).toFixed(n < 1e4 ? 1 : 0) + ' KB';
  if (n < 1e9) return (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB';
  return (n / 1e9).toFixed(2) + ' GB';
}
function usageRows(list, o, total) {
  const rows = list.filter(([k]) => o[k]).sort((a, b) => o[b[0]] - o[a[0]]);
  if (!rows.length) return '<p class="ru-empty">Nothing yet.</p>';
  return rows.map(([k, name]) => `<div class="ru-row"><div class="ru-lbl"><span>${esc(name)}</span><b>${fmtBytes(o[k])}</b></div><div class="ru-bar"><i style="width:${Math.max(1, Math.round((o[k] / (total || 1)) * 100))}%"></i></div></div>`).join('');
}
function usageHTML(u) {
  const t = u.periods[RU.period];
  const home = t.n.home || 0, away = t.n.away || 0;
  const max = Math.max(1, ...u.days.map((d) => d.home + d.away));
  const since = new Date(u.since).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  return `<div class="dlg-head"><h2>Phone data usage</h2></div>
    <p class="rm-note">Everything Homestage on this PC has sent to phones, tablets and TVs. Away from home (through Tailscale or the secure address) is what uses your phone\u2019s mobile data, unless the phone is on another Wi-Fi.</p>
    <div class="ru-tabs">${RU_PERIODS.map(([k, n]) => `<button class="pill ${RU.period === k ? 'on' : ''}" data-action="remoteUsagePeriod" data-p="${k}">${n}</button>`).join('')}</div>
    <div class="ru-total"><b>${fmtBytes(t.total)}</b><span>${fmtBytes(home)} at home \u00b7 ${fmtBytes(away)} away</span></div>
    <div class="ru-split"><i class="home" style="width:${t.total ? (home / t.total) * 100 : 0}%"></i><i class="away" style="width:${t.total ? (away / t.total) * 100 : 0}%"></i></div>
    <h3>By kind</h3>${usageRows(RU_KINDS, t.k, t.total)}
    <h3>By device</h3>${usageRows(RU_DEVS, t.d, t.total)}
    <h3>Last 30 days</h3>
    <div class="ru-chart">${u.days.map((d) => `<div class="ru-day" title="${esc(new Date(d.day + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}: ${fmtBytes(d.home + d.away)} (${fmtBytes(d.away)} away)"><i class="away" style="height:${(d.away / max) * 100}%"></i><i class="home" style="height:${(d.home / max) * 100}%"></i></div>`).join('')}</div>
    <div class="ru-legend"><span><i class="home"></i>At home</span><span><i class="away"></i>Away</span></div>
    <p class="rm-note">For a sense of scale: an hour of music is about 50 to 120 MB, an hour of live TIDAL or SoundCloud from the PC about 115 MB, and an hour of video from 1 to 3 GB. Counting since ${esc(since)}.</p>
    <div class="row"><button class="pill" data-action="remoteUsageReset">${RU.armed ? 'Click again to reset' : 'Reset'}</button><button class="btn accent" data-action="remoteUsageBack">Back</button></div>`;
}
async function remoteUsage(force) {
  let u = null; try { u = await hs.remoteUsage(); } catch {}
  if (!u) { toast('Turn on Phone and tablet first.'); return; }
  const box = document.querySelector('#ruDlg');
  if (box && !force) box.innerHTML = usageHTML(u);
  else showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog ru-dlg" id="ruDlg">${usageHTML(u)}</div></div>`);
  clearInterval(RU.timer);
  RU.timer = setInterval(() => { if (!document.querySelector('#ruDlg')) { clearInterval(RU.timer); return; } remoteUsage(); }, 5000);
}
async function remoteUsageReset() {
  if (!RU.armed) { RU.armed = true; remoteUsage(); setTimeout(() => { if (RU.armed) { RU.armed = false; if (document.querySelector('#ruDlg')) remoteUsage(); } }, 4000); return; }
  RU.armed = false; await hs.remoteUsage('reset'); remoteUsage(); toast('Data usage reset.');
}

// ---------- Phone as a remote for the video player here (remote.js /api/pc/*) ----------
// Music playing on the PC (own files, and TIDAL/SoundCloud songs mixed into a playlist). TIDAL/SoundCloud on their own use /api/live.
let pcMusicLive = false;
audio.addEventListener('playing', () => { pcMusicLive = true; });
function pcUpNext() { return [...userQueue, ...queue.slice(qi + 1)].filter((p) => L.tMap.has(p)).slice(0, 30); }
function pcMusicNow() {
  const t = curTrack();
  if (!t || ((TD.active || SC.active) && !MIX.on)) return { on: false };
  if (!MIX.on && !pcMusicLive) return { on: false }; // the song remembered from last time, loaded but not played yet
  const d = MIX.on ? mixDur() : isFinite(audio.duration) ? audio.duration || t.duration || 0 : t.duration || 0;
  return {
    on: true, kind: 'music', p: t.path, title: t.title || '', sub: t.artist || '', album: t.album || '',
    t: mixElapsed() || 0, d, paused: !hsIsPlaying(), vol: Math.round(VOL.pct(audio.volume)), muted: !!audio.muted,
    shuffle: !!S.shuffle, repeat: S.repeat, liked: S.liked.includes(t.path), up: pcUpNext(), streamed: !!t.remote, ctx: ctxLabel || '',
  };
}
function pcMusicCmd(c, a) {
  if (c === 'playm') { const ps = (a.ps || []).filter((p) => L.tMap.has(p)); if (!ps.length) return { ok: false }; if (a.add) { if (a.next) userQueue.unshift(...ps); else userQueue.push(...ps); if (!curTrack()) nextTrack(); renderQueue(); return { ok: true }; } playList(ps, Math.max(0, Math.min(ps.length - 1, a.i | 0)), { shuffle: !!a.shuffle, all: !!a.shuffle }); return { ok: true }; }
  if (!curTrack()) return { ok: false, idle: true };
  if (c === 'toggle') togglePlay();
  else if (c === 'play') { if (!hsIsPlaying()) togglePlay(); }
  else if (c === 'pause') { if (hsIsPlaying()) togglePlay(); }
  else if (c === 'next') nextTrack();
  else if (c === 'prev') prevTrack();
  else if (c === 'seek' || c === 'skip') { if (MIX.on) return { ok: false }; const to = c === 'seek' ? +a.t || 0 : audio.currentTime + (+a.s || 0); audio.currentTime = Math.max(0, Math.min(isFinite(audio.duration) ? audio.duration - 0.5 : to, to)); }
  else if (c === 'vol') { const pc = Math.max(0, Math.min(100, a.step != null ? Math.round(VOL.pct(audio.volume)) + +a.step : +a.v)); audio.volume = VOL.gain(pc / 100); audio.muted = false; S.volume = audio.volume; save(); }
  else if (c === 'mute') audio.muted = !audio.muted;
  else if (c === 'shuffle') toggleShuffle();
  else if (c === 'repeat') cycleRepeat();
  else if (c === 'like') toggleLike(curTrack().path);
  else if (c === 'qjump') {
    const p = a.p; let i = userQueue.indexOf(p);
    if (i >= 0) { userQueue.splice(i, 1); queue.splice(qi + 1, 0, p); qi++; startTrack(); }
    else { i = queue.indexOf(p, qi + 1); if (i < 0) return { ok: false }; qi = i; startTrack(); }
  } else return { ok: false };
  renderPlayer(); renderQueue();
  return { ok: true };
}
function pcNow() {
  if (!vp || !vp.video) return pcMusicNow();
  const { video, v } = vp;
  return {
    on: true, kind: 'video', p: v.path, showId: v.type === 'episode' ? v.showId : null,
    title: v.type === 'episode' ? v.show : v.title, sub: v.type === 'episode' ? v.label || '' : '',
    t: video.currentTime || 0, d: isFinite(video.duration) ? video.duration || 0 : 0,
    paused: video.paused, vol: Math.round(VOL.pct(video.volume)), muted: !!video.muted,
    next: vp.nextEp ? vp.nextEp.path : null, subs: video.textTracks.length ? !!S.subsOn : null, full: !!window.__fs,
    sleep: SLEEP.end ? 'end' : SLEEP.at ? Math.max(0, Math.round((SLEEP.at - Date.now()) / 1000)) : 0, sleepMin: SLEEP.min || 0, intro: !!vp.introOn,
  };
}
function pcPrevOf() {
  if (!vp || !vp.ctx || !vp.ctx.list) return null;
  const i = vp.ctx.list.indexOf(vp.v.path);
  return i > 0 ? vp.ctx.list[i - 1] : null;
}
function pcCmd(c, a) {
  if (c === 'playm' || (!vp && c !== 'open')) return pcMusicCmd(c, a);
  if (c === 'open') { if (!L.vMap.has(a && a.p)) return { ok: false }; openPlayer(a.p, !!a.restart); return { ok: true }; }
  if (!vp) return { ok: false, idle: true };
  const video = vp.video;
  if (c === 'toggle') video.paused ? video.play().catch(() => {}) : video.pause();
  else if (c === 'play') video.play().catch(() => {});
  else if (c === 'skipIntro') skipIntro();
  else if (c === 'pause') video.pause();
  else if (c === 'skip') video.currentTime = Math.max(0, video.currentTime + (+a.s || 0));
  else if (c === 'seek') video.currentTime = Math.max(0, +a.t || 0);
  else if (c === 'vol') { const pc = Math.max(0, Math.min(100, a.step != null ? Math.round(VOL.pct(video.volume)) + +a.step : +a.v)); video.volume = VOL.gain(pc / 100); video.muted = false; S.vvolume = video.volume; syncVpVol(); }
  else if (c === 'mute') A.vpMute();
  else if (c === 'next') A.vpNextEp();
  else if (c === 'prev') { if (video.currentTime > 15 || !pcPrevOf()) video.currentTime = 0; else { saveProg(true); openPlayer(pcPrevOf(), false, vp.ctx); } }
  else if (c === 'subs') { if (video.textTracks.length) A.vpSubs(); }
  else if (c === 'sleep') A.sleep({ dataset: { m: a.end ? 'end' : String(Math.max(0, Math.min(600, Math.round(+a.m || 0)))) } });
  else if (c === 'full') toggleFull();
  else if (c === 'close') closePlayer();
  else return { ok: false };
  if (vp && typeof poke === 'function') poke();
  return { ok: true };
}
window.pcNow = pcNow; window.pcCmd = pcCmd;

// ---------- Settings > Homestage in Chrome (desk.js) ----------
function deskHTML() {
  const d = (RM.info && RM.info.desk) || { on: false, urls: [] };
  const lead = '<h2>Homestage in Chrome</h2><p class="set-lead">This same window in a browser, on this computer or another one. The computer with your files has to be on, with Homestage running in its window or in the background.</p>';
  if (hs.web) return `${lead}<div class="set-card"><div class="toggle-row"><div style="flex:1"><b>You\u2019re using it now</b><span>Playlists, likes and history are the same as on your computer. The queue, volume and active profile are separate. TIDAL, SoundCloud and Discord stay in the desktop app.</span></div></div><p class="set-note">To give it its own window and icon, open the \u22ee menu in Chrome, choose Cast, save, and share, then Install page as app.</p></div>`;
  return `${lead}<div class="set-card" id="deskCard"><label class="toggle-row"><input type="checkbox" data-change="deskOn" ${d.on ? 'checked' : ''}><div><b>Allow Homestage in Chrome</b><span>Anyone signed in this way can use everything here: settings, playlists, and moving duplicate files to the Recycle Bin. Phones and friends can\u2019t get in with their own codes.</span></div></label>
    ${d.on ? `<div class="toggle-row"><div style="flex:1"><b>On this computer</b><span>Opens in Chrome, already signed in.</span></div><button class="btn accent" data-action="deskOpen">Open in Chrome</button></div>
    <div class="toggle-row"><div style="flex:1"><b>On another computer at home</b><span>${d.urls.length ? `Open <code>${esc(d.urls[0].url)}</code> and enter the browser code <b style="display:inline">${esc(d.code || '')}</b>.` : 'No Wi-Fi or network connection found.'}</span></div></div>
    <div class="toggle-row"><div style="flex:1"><b>Anywhere else</b><span>${d.away ? 'A personal link that finds this computer from any network. Treat it like a password.' : 'Getting the address ready. This needs an internet connection and can take a minute.'}</span></div>${d.away ? '<button class="pill" data-action="deskCopy">Copy link</button>' : ''}</div>
    <div class="toggle-row"><div style="flex:1"><b>Sign every browser out</b><span>Makes a new code and link.</span></div><button class="pill" data-action="deskNew">Sign out</button></div>` : ''}</div>`;
}
const deskRedraw = () => { if ($('#setBody') && setPage === 'chrome') libraryDialog('chrome'); };
Object.assign(A, {
  deskOpen: async () => { if (!(await hs.deskOpen())) toast('Homestage couldn\u2019t open Chrome. Is the phone server running?'); },
  deskCopy: async () => { try { await navigator.clipboard.writeText(RM.info.desk.away); toast('Link copied. Anyone with it can use your Homestage.', 5000); } catch { toast('Couldn\u2019t copy the link.'); } },
  deskNew: async () => { RM.info = await hs.remoteConfig({ deskNew: true }); deskRedraw(); toast('Every browser is signed out.'); },
});
document.addEventListener('change', async (e) => { if (e.target.dataset.change !== 'deskOn') return; RM.info = await hs.remoteConfig({ desk: e.target.checked }); deskRedraw(); });
