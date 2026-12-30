/* Homestage on Discord: what is playing in this window, shown on your Discord profile ("Rich Presence").
   The window says what is playing; the main process hands it to the Discord app running on this PC.
   Off until it is switched on in Settings. */
'use strict';

const DC = { on: false, status: null, last: null, idleAt: 0 };
const dcCfg = () => (S.discord = Object.assign({ enabled: false, appId: '', videos: true, line: 'name' }, S.discord || {}));
const dcValidId = (s) => /^\d{17,21}$/.test(String(s || ''));

// What is playing right now. null: nothing (paused counts as nothing). undefined: still loading, leave Discord as it is.
function dcNow() {
  const now = Date.now();
  const span = (pos, dur, rate = 1) => ({ start: now - (pos / rate) * 1000, end: dur > 0 ? now + (Math.max(0, dur - pos) / rate) * 1000 : 0 });
  if (vp) {
    const el = vp.video, v = vp.v;
    if (el.paused || el.ended) return null;
    if (el.readyState < 1) return undefined;
    const ep = v.type === 'episode', tv = ep ? TV.get(v.showId) : null;
    const dur = isFinite(el.duration) ? el.duration : 0;
    return {
      kind: 'video', title: ep ? v.show : v.title, sub: ep ? v.label : v.year ? String(v.year) : '', album: '',
      art: ep ? (tv && tv.ok && tv.id ? { show: tv.id } : null) : v.online && v.online.key ? { movie: v.online.key } : null,
      ...span(el.currentTime || 0, dur, el.playbackRate || 1), // at 1.5× the end comes sooner, and the bar still fills evenly
    };
  }
  if (TD.active) {
    const t = TD.st && TD.st.track;
    if (!t || !tdPlaying()) return null;
    const cover = tdImg(t.album && t.album.cover, 640) || TD.st.coverUrl || null;
    return { kind: 'music', title: t.title, sub: tdArtistNames(t), album: t.album ? t.album.title : '', art: cover ? { url: cover } : null, ...span(tdNow(), +TD.st.duration || 0) };
  }
  if (SC.active) {
    const t = SC.st && SC.st.track;
    if (!t || !scPlaying()) return null;
    return { kind: 'music', title: t.title, sub: t.artist || '', album: '', art: t.art ? { url: scBig(t.art) } : null, ...span(scNow(), +SC.st.duration || 0) };
  }
  const t = curTrack();
  if (!t || t.remote || audio.paused || audio.ended) return null;
  if (audio.readyState < 1) return undefined;
  const a = L.albums.get(t.albumId);
  const dur = isFinite(audio.duration) ? audio.duration : t.duration || 0;
  return {
    kind: 'music', title: t.title, sub: t.artist && t.artist !== 'Unknown Artist' ? t.artist : '', album: t.album && t.album !== 'Singles' ? t.album : '',
    // Discord can only show a cover that is on the web, so this is the album's cover at Apple Music when Homestage matched it
    art: a && a.online && a.online.artUrl ? { url: a.online.artUrl } : a && a.online && a.online.id ? { album: a.online.id } : null,
    ...span(audio.currentTime || 0, dur),
  };
}
function dcTick() {
  if (!DC.on) return;
  const c = dcCfg();
  if (!c.enabled) { DC.last = null; DC.idleAt = 0; return; }
  let d; try { d = dcNow(); } catch { d = null; }
  if (d === undefined) return;
  if (d && d.kind === 'video' && !c.videos) d = null;
  const now = Date.now();
  if (!d) {
    if (!DC.last) return;
    if (!DC.idleAt) DC.idleAt = now;
    if (now - DC.idleAt < 2500) return; // between two songs nothing plays for a moment
    DC.last = null; DC.idleAt = 0;
    hs.discordSet(null);
    return;
  }
  DC.idleAt = 0;
  const id = [d.kind, d.title, d.sub, d.album, JSON.stringify(d.art)].join('\n'), p = DC.last;
  // The same song still playing where it should be: nothing to tell. Skipping within the song moves the start.
  if (p && p.id === id && !!p.end === !!d.end && Math.abs(d.start - p.start) < 3000 && Math.abs(d.end - p.end) < 3000) return;
  DC.last = { id, start: d.start, end: d.end };
  hs.discordSet(d);
}
function dcApply() {
  const c = dcCfg();
  if (!DC.on || !hs.discordConfig) return;
  DC.last = null; DC.idleAt = 0;
  hs.discordSet(null); // forget what was said before the change
  hs.discordConfig({ enabled: c.enabled, appId: c.appId, videos: c.videos, line: c.line }).then((st) => { if (st) { DC.status = st; dcPaint(); } }).catch(() => {});
  dcTick();            // and say what is playing now
}
// Called once the window is on screen (never for the hidden window that only serves the phone)
function dcInit() {
  if (DC.on || !window.hs || !hs.discordConfig) return;
  DC.on = true;
  hs.onDiscordStatus((st) => { DC.status = st; dcPaint(); });
  dcApply();
  setInterval(dcTick, 1000);
}

/* ---------- Settings ---------- */
function dcStatusLine() {
  const c = dcCfg(), st = DC.status || {};
  let m;
  if (!c.enabled) m = ['wait', 'Off'];
  else if (!c.appId) m = ['wait', 'Paste your Application ID to finish'];
  else if (!dcValidId(c.appId)) m = /^\d{1,16}$/.test(c.appId) ? ['wait', 'An Application ID is a number about 19 digits long'] : ['no', 'That isn\u2019t an Application ID. It is a number about 19 digits long.'];
  else if (st.state === 'ready') m = st.error ? ['no', `Connected${st.user ? ' as ' + st.user : ''}, but Discord didn\u2019t accept the last update`] : ['ok', `Connected${st.user ? ' as ' + st.user : ''}`];
  else if (st.state === 'nodiscord') m = ['no', 'Discord isn\u2019t open on this PC. Homestage connects as soon as it is.'];
  else if (st.state === 'rejected') m = ['no', 'Discord doesn\u2019t know this Application ID. Check that all of it was copied.'];
  else m = ['wait', 'Connecting to Discord\u2026'];
  return `<span id="dcStatus" class="nf-status ${m[0]}" title="${esc(st.error || '')}">${m[0] === 'ok' ? I.check : ''}${esc(m[1])}</span>`;
}
function discordSettingsHTML() {
  if (!window.hs || !hs.discordConfig) return '';
  const c = dcCfg(), need = !dcValidId(c.appId) || (DC.status && DC.status.state === 'rejected');
  return `<div class="td-settings dc-settings ${c.enabled ? '' : 'dc-off'} ${need ? 'dc-need' : ''}" id="dcBox">
    <label class="toggle-row" style="margin-bottom:8px"><input type="checkbox" data-dc="enabled" ${c.enabled ? 'checked' : ''}><div><b>Discord</b><span>Show the song or video you\u2019re playing on your Discord profile, while Discord is open on this PC. It comes off when you pause or close Homestage.</span></div></label>
    <div class="dc-body">
      <ol class="dc-steps"><li>Open Discord\u2019s developer page and sign in.</li><li>Choose New Application and name it Homestage. The name is what Discord shows after \u201cListening to\u201d.</li><li>Copy its Application ID and paste it here. This is only needed once.</li></ol>
      <div class="td-fields dc-fields"><label>Application ID<input type="text" id="dcAppId" value="${esc(c.appId)}" inputmode="numeric" spellcheck="false" autocomplete="off" placeholder="A number about 19 digits long"></label><button class="pill" data-action="dcPortal">Open Discord\u2019s developer page</button></div>
      <div class="dc-opt"><div><b>Short status</b><span>What your friends list shows after \u201cListening to\u201d.</span></div><select class="select" data-dc="line" aria-label="Short status on Discord">${[['name', 'Homestage'], ['title', 'The song'], ['artist', 'The artist']].map(([v, l]) => `<option value="${v}" ${c.line === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <label class="toggle-row dc-vid"><input type="checkbox" data-dc="videos" ${c.videos ? 'checked' : ''}><div><b>Show videos too</b><span>Movies and episodes appear as \u201cWatching\u201d.</span></div></label>
      <p class="dc-note">Covers appear for TIDAL, SoundCloud and albums Homestage found online. For anything else Discord shows your application\u2019s icon.</p>
    </div>
    <div class="td-row">${dcStatusLine()}</div></div>`;
}
// Keep what is being typed: only the status line and the setup steps change while Settings is open
function dcPaint() {
  const box = $('#dcBox'); if (!box) return;
  const c = dcCfg(), el = $('#dcStatus');
  if (el) el.outerHTML = dcStatusLine();
  box.classList.toggle('dc-off', !c.enabled);
  if (document.activeElement !== $('#dcAppId')) box.classList.toggle('dc-need', !dcValidId(c.appId) || !!(DC.status && DC.status.state === 'rejected'));
}
const dcIdTyped = debounce(() => { save(); dcApply(); }, 500);
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t || t.id !== 'dcAppId') return;
  // Pasting the whole line from Discord's page is fine: only the number is kept
  const digits = (t.value.match(/\d{17,21}/) || [t.value.trim()])[0];
  dcCfg().appId = digits;
  dcIdTyped();
});
document.addEventListener('change', (e) => {
  const t = e.target, k = t && t.dataset ? t.dataset.dc : null;
  if (t && t.id === 'dcAppId') { t.value = dcCfg().appId; dcPaint(); return; }
  if (!k) return;
  const c = dcCfg();
  if (k === 'enabled') c.enabled = t.checked;
  else if (k === 'videos') c.videos = t.checked;
  else if (k === 'line') c.line = t.value;
  else return;
  save(); dcApply(); dcPaint();
});
Object.assign(A, {
  dcPortal: () => window.open('https://discord.com/developers/applications'),
});

/* ---------- For the phone relay: what SoundCloud or TIDAL is playing, and the buttons (main.js / relay.js) ---------- */
function liveNow() {
  if (TD.active) {
    const t = TD.st && TD.st.track;
    return { src: 'td', playing: tdPlaying(), title: t ? t.title : '', artist: t ? tdArtistNames(t) : '', art: t ? tdImg(t.album && t.album.cover, 640) || TD.st.coverUrl || null : null, pos: tdNow(), dur: TD.st ? +TD.st.duration || 0 : 0 };
  }
  if (SC.active) {
    const t = SC.st && SC.st.track;
    return { src: 'sc', playing: scPlaying(), title: t ? t.title : '', artist: t ? t.artist || '' : '', art: t && t.art ? scBig(t.art) : null, pos: scNow(), dur: SC.st ? +SC.st.duration || 0 : 0 };
  }
  return { src: null };
}
function liveCmd(c) {
  if (!TD.active && !SC.active) return false;
  if (c === 'toggle') A.toggle(); else if (c === 'next') A.next(); else if (c === 'prev') A.prev(); else return false;
  return true;
}
