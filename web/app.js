/* Homestage renderer */
'use strict';
// window.hs is provided by preload
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A friend's file (friend://<friend id>/<file id>.<ext>) streams through the friend proxy on this PC (friends.js); FB: friend id -> proxy base
const FB = {};
// Which library is shown (top bar): 'all', 'local' (this PC's files) or a friend's id. A friend who isn't connected shows as All.
const FG = {}; // group id -> Set of friend ids (friends-ui.js)
const libView = () => { const v = (typeof S === 'object' && S.libView) || 'all'; return v === 'all' || v === 'local' || FB[v] || FG[v] ? v : 'all'; };
// VIEW_FULL: every file on this PC, whatever the profile or tab (the phone snapshot, which each phone then narrows to its profile)
let VIEW_FULL = false;
const profLimit = () => !VIEW_FULL && typeof profSees === 'function' && profLimited();
const inView = (x) => { if (VIEW_FULL) return true; if (typeof profSees === 'function' && !profSees(x)) return false; const v = libView(); return v === 'all' || (v === 'local' ? !x.owner : FG[v] ? FG[v].has(x.owner) : x.owner === v); };
const vTracks = () => (libView() === 'all' && !profLimit() || VIEW_FULL ? L.tracks : L.tracks.filter(inView));
const vVideos = () => (libView() === 'all' && !profLimit() || VIEW_FULL ? L.videos : L.videos.filter(inView));
const friendUrl = (p) => { const m = /^friend:\/\/([a-f0-9]{16})\/(.+)$/.exec(p); return m && FB[m[1]] ? FB[m[1]] + m[2] : 'about:blank'; };
const MB = hs.mediaBase || 'media://f/'; // in Chrome: Homestage on the PC (web/web.js)
const mediaUrl = (p) => /^friend:/.test(p) ? friendUrl(p) : MB + encodeURIComponent(p).replace(/['()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const splitPath = (p) => p.split(/[\\/]+/).filter(Boolean);
const dirOf = (p) => p.replace(/[\\/][^\\/]*$/, '');
const baseName = (p) => p.split(/[\\/]/).pop();
const stripExt = (n) => n.replace(/\.[^.]+$/, '');
const fmt = (s) => { if (!isFinite(s) || s == null) return '--:--'; s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const fmtLong = (s) => { if (!s) return ''; if (s < 60) return '< 1 min'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} hr ${m} min` : `${m} min`; };
const hashStr = (s) => { s = String(s ?? ''); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const lc = (s) => String(s || '').toLowerCase();
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- Icons ---------- */
const I = {
  phone: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  lyrics: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M4 11h10M4 16h6"/><circle cx="17.5" cy="16.5" r="2.5"/><path d="M20 16.5V6l-2 1"/></svg>',
  clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  moon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  loud: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>',
  play: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
  playL: '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
  pause: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  pauseL: '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M5 5.5v13a1 1 0 0 0 1.55.83L16 13v5.5a1 1 0 0 0 2 0v-13a1 1 0 0 0-2 0V11L6.55 4.67A1 1 0 0 0 5 5.5z"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19 5.5v13a1 1 0 0 1-1.55.83L8 13v5.5a1 1 0 0 1-2 0v-13a1 1 0 0 1 2 0V11l9.45-6.33A1 1 0 0 1 19 5.5z"/></svg>',
  shuffle: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  repeat: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
  repeat1: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/></svg>',
  heart: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/></svg>',
  heartF: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/></svg>',
  home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  note: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  disc: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>',
  mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m5 12 5 5 9-10"/></svg>',
  more: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  vol: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
  mute: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
  queue: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h13M3 12h13M3 18h9"/><path d="M18 14v7l4-3.5z" fill="currentColor"/></svg>',
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
  chevL: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m15 18-6-6 6-6"/></svg>',
  chevR: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  rw: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">10</text></svg>',
  ff: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/><text x="12" y="15.5" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">10</text></svg>',
  full: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/></svg>',
  cc: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M10 10.5a2.5 2.5 0 1 0 0 3M17 10.5a2.5 2.5 0 1 0 0 3"/></svg>',
  speed: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 14l4-5"/><path d="M3.5 18a10 10 0 1 1 17 0"/></svg>',
  info: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  folder: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  film: '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4"/></svg>',
  bigNote: '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  trash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  edit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
};
$('#brandMark').innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l10.8-6.8a1 1 0 0 0 0-1.72L9.5 4.34A1 1 0 0 0 8 5.2z"/><rect x="2" y="5" width="3" height="14" rx="1.2"/></svg>';

/* ---------- Persistent state ---------- */
const S = {
  sources: [], playlists: [], liked: [], recent: [], vprog: {}, mylist: [], plays: {},
  volume: 0.8, vvolume: 1, shuffle: false, repeat: 'off', mode: 'music', last: null, subsOn: true, tvOnline: true, loudness: 'off', loudLast: 'normal', tvOverride: {}, fileOverride: {}, movieOverride: {}, albumOverride: {},
  look: null, // Appearance: { bg, music, video, layout, size } or null for the usual look (look.js)
};
const save = debounce(() => hs.saveState(S), 300);
// Volume sliders. A straight-line gain did nearly all of its work in the first few percent; the 60 dB curve that
// replaced it (1.13) went the other way and left the lower half of the slider all but silent. Since 1.22.3 the gain
// is the square of the slider position: half way is -12 dB, a quarter -24 dB, a tenth -40 dB, the bottom silence.
// S.volume and S.vvolume stay what they always were, the gain that is applied (0..1); only the slider is drawn differently.
const VOL = {
  gain: (p) => { p = +p || 0; return p <= 0 ? 0 : p >= 1 ? 1 : p * p; },
  pos: (g) => { g = +g || 0; return g <= 0 ? 0 : g >= 1 ? 1 : Math.sqrt(g); },
  pct: (g) => VOL.pos(g) * 100, // where the slider stands for this gain, 0..100
};

/* ---------- Library ---------- */
const L = { tracks: [], tMap: new Map(), albums: new Map(), artists: new Map(), videos: [], vMap: new Map(), shows: new Map(), movies: [], subs: new Map(), folderArt: {}, scanning: false, metaPending: 0, thumbPending: 0 };

function cleanName(s) {
  return s.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const JUNK = /\b(2160p|1080p|720p|480p|4k|uhd|hdr|hdr10|dv|x264|x265|h264|h 264|h265|hevc|bluray|blu ray|brrip|bdrip|webrip|web dl|webdl|web|hdtv|dvdrip|xvid|aac|ac3|dts|ddp?5 1|5 1|7 1|remux|proper|repack|extended|unrated|amzn|nf|hulu|dsnp|yts|yify|rarbg)\b.*$/i;

function parseTrack(f) {
  const parts = splitPath(f.path);
  const srcParts = splitPath(f.source);
  const rel = parts.slice(srcParts.length);
  const name = stripExt(baseName(f.path));
  let title = name, artist = null, album = null, track = null;
  const m = /^(?:(\d{1,2})[-.](\d{1,3})|(\d{1,3}))[\s.\-_)]+(.+)$/.exec(name);
  if (m) { track = parseInt(m[2] || m[3], 10); title = m[4]; }
  if (title.includes(' - ')) { const [a, ...b] = title.split(' - '); if (!artist) artist = a.trim(); title = b.join(' - ').trim(); }
  if (rel.length >= 2) album = rel[rel.length - 2];
  if (rel.length >= 3 && !artist) artist = rel[rel.length - 3];
  if (rel.length >= 3 && /^(cd|disc|disk)\s*\d+$/i.test(album || '')) { album = rel[rel.length - 3]; artist = artist && artist !== album ? artist : (rel[rel.length - 4] || artist); }
  return { ...f, dir: dirOf(f.path), title: cleanName(title) || name, artist: artist || 'Unknown Artist', album: album || 'Singles', albumArtist: null, track, disc: null, year: null, duration: null, cover: null, genre: null };
}

function parseVideo(f) {
  const parts = splitPath(f.path);
  const srcParts = splitPath(f.source);
  const rel = parts.slice(srcParts.length);
  const name = stripExt(baseName(f.path));
  const parent = rel.length >= 2 ? rel[rel.length - 2] : null;
  const grand = rel.length >= 3 ? rel[rel.length - 3] : null;
  const v = { ...f, dir: dirOf(f.path), name, duration: null, thumb: null };
  const ov = S.fileOverride && S.fileOverride[f.path];
  if (ov && ov.show) {
    v.type = 'episode'; v.show = ov.show; v.showYear = ov.year || null; v.season = ov.season || 1; v.episode = ov.episode ?? null; v.epTitle = null; v.manual = true;
    v.showId = 'show:' + lc(ov.show).replace(/[^a-z0-9]+/g, ' ').trim();
    v.title = ov.show; setLabel(v);
    return v;
  }
  let m = /^(.*?)[\s._\-\[(]*[Ss](\d{1,2})[\s._-]*[Ee](\d{1,3})(?:[\s._-]*[Ee]?\d{1,3})?(.*)$/.exec(name) || /^(.*?)[\s._\-\[(]+(\d{1,2})x(\d{2,3})(.*)$/.exec(name);
  // a segment of a shared episode, like S01E01a / S01E01b (SpongeBob and other cartoons with two or three stories per episode)
  let part = null;
  if (m) { const pm = /^([a-dA-D])(?=$|[\s._\-\])])/.exec(m[4] || ''); if (pm) { part = pm[1].toLowerCase(); m = [m[0], m[1], m[2], m[3], (m[4] || '').slice(1)]; } }
  const seasonFolder = parent && /^(season|series|s)\s*(\d{1,2})$/i.exec(parent.trim());
  if (m || seasonFolder) {
    let show, season, ep, rest = '';
    if (m) { show = cleanName(m[1]).replace(/[-\s]+$/, ''); season = parseInt(m[2], 10); ep = parseInt(m[3], 10); rest = cleanName(m[4] || '').replace(/^[-\s]+/, '').replace(JUNK, '').trim(); }
    else {
      season = parseInt(seasonFolder[2], 10);
      const e = /(?:^|\D)(?:e|ep|episode)\s*(\d{1,3})/i.exec(name) || /^(\d{1,3})\b/.exec(name);
      ep = e ? parseInt(e[1], 10) : null;
      rest = cleanName(name).replace(JUNK, '').trim();
    }
    const folderShow = seasonFolder ? grand : (parent && !/^(season|series)/i.test(parent) ? parent : grand);
    if (!show) show = folderShow ? cleanName(folderShow) : 'Untitled Show';
    if (seasonFolder && grand) show = cleanName(grand);
    const ym = /[\s(\[]((?:19|20)\d{2})[)\]]?\s*$/.exec(show);
    if (ym) { v.showYear = parseInt(ym[1], 10); show = show.slice(0, ym.index).trim() || show; }
    v.type = 'episode'; v.show = show; v.season = season || 1; v.episode = ep; v.part = ep != null ? part : null; v.epTitle = rest && !/^\d+$/.test(rest) ? rest : null;
    v.showId = 'show:' + lc(show).replace(/[^a-z0-9]+/g, ' ').trim();
    v.title = `${show}`;
    setLabel(v);
  } else {
    let t = cleanName(name);
    const y = /^(.*?)[\s(\[]*((?:19|20)\d{2})[)\]]?(?:\s|$)/.exec(t);
    let year = null;
    if (y && y[1].trim().length > 1) { t = y[1]; year = parseInt(y[2], 10); }
    t = t.replace(JUNK, '').replace(/[\[(]\s*$/, '').trim() || cleanName(name);
    v.type = 'movie'; v.title = t; v.ftitle = t; v.year = year; v.fyear = year; v.id = 'movie:' + f.path;
    v.group = rel.length >= 2 ? rel[0] : null;
  }
  return v;
}

function epName(e) { return e.metaTitle || e.tvName || e.epTitle || null; }
function setLabel(v) { const n = epName(v); v.label = `S${v.season}${v.episode != null ? ':E' + v.episode + (v.part || '') : ''}${n ? ' · ' + n : ''}`; }

// Album order: disc, then track number, then title.
const albumOrder = (x, y) => (x.disc || 1) - (y.disc || 1) || (x.track ?? 999) - (y.track ?? 999) || x.title.localeCompare(y.title);
// What follows an artist's name when a song credits more people: "feat. X", "& X", ", X", "(with X)"...
const CREDIT_MORE = /^(?:\s*[;\/,&]|\s+(?:feat\.?|ft\.?|featuring|with|and|x|vs\.?)\s|\s*[(\[]\s*(?:feat|ft|with)\b)/i;
// The artist that every one of these song credits starts with ("Artist" for "Artist" and "Artist feat. Guest"), or null.
function sharedArtist(names) {
  const base = names.reduce((a, b) => (b.length < a.length ? b : a));
  const cuts = [base.length];
  for (let i = 1; i < base.length; i++) if (CREDIT_MORE.test(base.slice(i)) && !/\s/.test(base[i - 1])) cuts.push(i);
  for (const c of cuts.sort((a, b) => b - a)) {
    const cand = base.slice(0, c).trim(), lcand = lc(cand);
    if (cand && names.every((n) => { const l = lc(n); return l.startsWith(lcand) && (l.length === lcand.length || CREDIT_MORE.test(l.slice(lcand.length))); })) return cand;
  }
  return null;
}

function buildIndexes() {
  L.albums.clear(); L.artists.clear(); L.shows.clear();
  // Songs in one folder that carry the same album tag but no album-artist tag are one album, not one album per
  // song artist (soundtracks, compilations, albums with guest credits). They have to make up at least half of
  // the folder, so loose songs in a mixed folder that merely share an album name stay apart.
  const inDir = new Map(), sameAlbum = new Map();
  const TR = vTracks(), VI = vVideos();
  for (const t of TR) {
    t.groupArtist = null;
    inDir.set(t.dir, (inDir.get(t.dir) || 0) + 1);
    if (t.albumArtist || !t.tagAlbum || t.album === 'Singles') continue;
    const k = t.dir + '\n' + lc(t.album);
    if (!sameAlbum.has(k)) sameAlbum.set(k, []);
    sameAlbum.get(k).push(t);
  }
  for (const g of sameAlbum.values()) {
    const names = [...new Map(g.map((t) => [lc(t.artist), String(t.artist)])).values()];
    if (names.length < 2 || g.length * 2 < inDir.get(g[0].dir)) continue;
    const aa = sharedArtist(names) || 'Various Artists';
    for (const t of g) t.groupArtist = aa;
  }
  for (const t of TR) {
    const aa = t.albumArtist || t.groupArtist || t.artist;
    t.albumId = lc(t.album) + '|' + lc(t.album === 'Singles' ? t.artist : aa);
    let a = L.albums.get(t.albumId);
    if (!a) { a = { id: t.albumId, name: t.album, artist: aa, tracks: [], year: t.year, cover: null, mtime: 0, dir: t.dir }; L.albums.set(t.albumId, a); }
    a.tracks.push(t);
    if (!a.cover && t.cover) a.cover = t.cover;
    if (t.year && !a.year) a.year = t.year;
    a.mtime = Math.max(a.mtime, t.mtime);
    for (const name of String(t.artist).split(/\s*(?:;|\/|,| feat\.? | ft\.? | & )\s*/i).slice(0, 1)) {
      const id = lc(name);
      let ar = L.artists.get(id);
      if (!ar) { ar = { id, name, tracks: [], albums: new Set(), cover: null }; L.artists.set(id, ar); }
      ar.tracks.push(t); ar.albums.add(t.albumId);
    }
  }
  for (const a of L.albums.values()) {
    if (!a.cover && L.folderArt[a.dir]) a.cover = L.folderArt[a.dir];
    a.tracks.sort(albumOrder);
    for (const t of a.tracks) if (!t.cover && a.cover) t.coverFallback = a.cover;
  }
  for (const a of L.albums.values()) applyAlbum(a);
  for (const ar of L.artists.values()) {
    const al = [...ar.albums].map((id) => L.albums.get(id)).find((a) => a && a.cover);
    ar.cover = al ? al.cover : null;
  }
  L.movies = [];
  for (const v of VI) {
    if (v.type === 'episode') {
      let s = L.shows.get(v.showId);
      if (!s) { s = { id: v.showId, title: v.show, year: v.showYear || null, episodes: [], seasons: new Map(), mtime: 0, poster: null, dir: dirOf(v.dir) }; L.shows.set(v.showId, s); }
      if (!s.year && v.showYear) s.year = v.showYear;
      s.episodes.push(v); s.mtime = Math.max(s.mtime, v.mtime);
      if (!s.seasons.has(v.season)) s.seasons.set(v.season, []);
      s.seasons.get(v.season).push(v);
      const art = L.folderArt[v.dir] || L.folderArt[dirOf(v.dir)] || v.fposter;
      if (art && !s.poster) s.poster = art;
    } else {
      const art = L.folderArt[v.dir];
      if (art && v.group) v.poster = art;
      applyMovie(v);
      L.movies.push(v);
    }
  }
  for (const s of L.shows.values()) {
    for (const eps of s.seasons.values()) eps.sort((a, b) => (a.episode ?? 999) - (b.episode ?? 999) || (a.part || '').localeCompare(b.part || '') || a.name.localeCompare(b.name));
    s.episodes.sort((a, b) => a.season - b.season || (a.episode ?? 999) - (b.episode ?? 999) || (a.part || '').localeCompare(b.part || '') || a.name.localeCompare(b.name));
  }
  L.movies.sort((a, b) => a.title.localeCompare(b.title));
}

async function scanAll(quiet, opts = {}) {
  if (!S.sources.length) { L.tracks = []; L.videos = []; buildIndexes(); renderAll(); L.ready = true; return; }
  L.scanning = true; updateStatus();
  const files = await hs.scan(S.sources);
  const audio = [], video = []; L.subs.clear();
  for (const f of files) {
    if (f.kind === 'audio') audio.push(parseTrack(f));
    else if (f.kind === 'video') video.push(parseVideo(f));
    else if (f.kind === 'sub') {
      const key = lc(f.path.replace(/(\.[a-z]{2,3})?\.(srt|vtt)$/i, ''));
      if (!L.subs.has(key)) L.subs.set(key, f.path);
    }
  }
  // keep previously loaded metadata on rescan
  const oldT = L.tMap, oldV = L.vMap;
  L.tracks = audio.map((t) => { const o = oldT.get(t.path); return o && o.size === t.size && o.mtime === t.mtime ? o : t; });
  L.videos = video.map((v) => { const o = oldV.get(v.path); if (o && o.size === v.size) { v.thumb = o.thumb; v.duration = o.duration; v.metaTitle = o.metaTitle; v.metaDesc = o.metaDesc; v.vmetaDone = o.vmetaDone; v.tvName = o.tvName; v.tvDesc = o.tvDesc; v.airdate = o.airdate; if (v.type === 'episode') setLabel(v); } return v; });
  const firstScan = !L.everScanned; L.everScanned = true;
  friendsAppend();
  L.tMap = new Map(L.tracks.map((t) => [t.path, t]));
  mixInject();
  L.vMap = new Map(L.videos.map((v) => [v.path, v]));
  try { await carryMoved(); } catch (e) { console.warn('carry history', e); }
  const dirs = new Set();
  for (const t of L.tracks) dirs.add(t.dir);
  for (const v of L.videos) { dirs.add(v.dir); dirs.add(dirOf(v.dir)); }
  L.folderArt = await hs.folderArt([...dirs]);
  buildIndexes();
  L.scanning = false;
  renderAll();
  if (!quiet && files.length === 0) toast('No music or video files were found in that folder');
  hs.watch(S.sources);
  detectNew(firstScan, opts);
  loadAudioMeta().then(() => { L.ready = true; loadAlbumInfo(); }); // L.ready: complete enough to hand to the phone
  loadVideoMeta().then(() => { loadTvInfo(); loadMovieInfo(); loadThumbs(); });
}

async function loadAudioMeta() {
  const todo = L.tracks.filter((t) => !t.metaDone);
  if (!todo.length) return;
  L.metaPending = todo.length; updateStatus();
  let timer = null;
  const refreshNow = () => { clearTimeout(timer); timer = null; buildIndexes(); softRender(); };
  const refresh = () => { clearTimeout(timer); timer = setTimeout(refreshNow, 900); };
  for (let i = 0; i < todo.length; i += 24) {
    const batch = todo.slice(i, i + 24);
    let res = {};
    try { res = await hs.audioMeta(batch.map((t) => ({ path: t.path, size: t.size, mtime: t.mtime }))); } catch {}
    for (const t of batch) {
      const m = res[t.path]; t.metaDone = true;
      if (m && m.ok) {
        if (m.title) { t.title = m.title; t.tagTitle = true; }
        if (m.artist) t.artist = m.artist;
        if (m.album) { t.album = m.album; t.tagAlbum = true; }
        if (m.albumArtist) t.albumArtist = m.albumArtist;
        if (m.track) t.track = m.track;
        if (m.disc) { t.disc = m.disc; t.discAuto = false; }
        if (m.year) t.year = m.year;
        if (m.genre) t.genre = m.genre;
        if (m.duration) t.duration = m.duration;
        if (m.cover) t.cover = m.cover;
        if (m.af) t.af = m.af;
      }
    }
    L.metaPending = Math.max(0, todo.length - i - batch.length); updateStatus();
    refresh();
  }
  L.metaPending = 0; updateStatus();
  refreshNow(); // albums must be in their final shape before the online lookups that follow
}

async function loadVideoMeta() {
  const todo = L.videos.filter((v) => v.type === 'episode' && !v.vmetaDone);
  for (let i = 0; i < todo.length; i += 12) {
    const batch = todo.slice(i, i + 12);
    let res = {};
    try { res = await hs.videoMeta(batch.map((v) => ({ path: v.path, size: v.size, mtime: v.mtime }))); } catch {}
    for (const v of batch) {
      v.vmetaDone = true;
      const m = res[v.path];
      if (!m || !m.ok) continue;
      // ignore titles that are just the file name or the show name
      const t = m.title && m.title.length < 200 ? m.title : null;
      if (t && lc(t) !== lc(v.name) && lc(t) !== lc(v.show)) {
        v.metaTitle = t;
        setLabel(v);
      }
      if (m.description) v.metaDesc = m.description.length > 400 ? m.description.slice(0, 397) + '…' : m.description;
    }
    if (detailState) refreshDetail();
  }
}

const TV = new Map(); // showId -> TVmaze info
// Episode titles are compared loosely: "Stan of Arabia Pt 1" = "Stan of Arabia (1)", "Spring Breakup" = "Spring Break-Up"
const epNorm = (t) => String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/\b(part|pt)\.?\s*/g, '').replace(/\bof\s+2\b/g, '').replace(/[^a-z0-9]+/g, '');
function epBigrams(s) { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const b = s.slice(i, i + 2); m.set(b, (m.get(b) || 0) + 1); } return m; }
function epSim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (Math.min(a.length, b.length) >= 6 && (a.includes(b) || b.includes(a))) return 0.9;
  const A = epBigrams(a), B = epBigrams(b); let n = 0;
  for (const [k, c] of A) n += Math.min(c, B.get(k) || 0);
  return (2 * n) / Math.max(1, a.length - 1 + b.length - 1);
}
const epSame = (fileTitle, guideTitle) => epSim(epNorm(fileTitle), epNorm(guideTitle)) >= 0.8;
function applyTv(show, info) {
  if (info) TV.set(show.id, info);
  const byNum = new Map(), list = info && info.ok ? info.episodes.filter((e) => e.name) : [];
  for (const e of list) byNum.set(e.season + 'x' + e.number, e);
  const byTitle = (t) => {
    const n = epNorm(t); if (n.length < 3) return null;
    let best = null, bs = 0;
    for (const e of list) { const sc = epSim(n, epNorm(e.name)); if (sc > bs) { bs = sc; best = e; } }
    return bs >= 0.8 ? best : null;
  };
  // Some shows are numbered differently by the episode guide than by the files (American Dad!, Family Guy, ...).
  // When a file names its episode, trust that title over the number.
  let numOK = 0, moved = 0;
  const picks = show.episodes.map((ep) => {
    const num = ep.episode != null ? byNum.get(ep.season + 'x' + ep.episode) : null;
    if (!ep.epTitle || ep.manual) return { num, hit: null };
    if (num && epSame(ep.epTitle, num.name)) { numOK++; return { num, hit: num }; }
    const t = byTitle(ep.epTitle);
    if (t) moved++;
    return { num, hit: t };
  });
  const altNumbering = moved > numOK;
  show.episodes.forEach((ep, i) => {
    const { num, hit } = picks[i];
    const m = hit || (ep.epTitle && !ep.manual && (altNumbering || ep.part) ? null : num); // a segment (E01b) is never the whole guide episode
    ep.tvName = m && m.name ? m.name : null;
    ep.tvDesc = m && m.summary ? m.summary : null;
    ep.airdate = m && m.airdate ? m.airdate : null;
    ep.tvRef = m ? m.season + 'x' + m.number : null;
    setLabel(ep);
  });
}
async function loadTvInfo(onlyId) {
  if (S.tvOnline === false) return;
  const shows = [...L.shows.values()].filter((s) => !onlyId || s.id === onlyId);
  for (const s of shows) {
    if (!onlyId && TV.has(s.id)) { const t = TV.get(s.id); applyTv(s, t); if (t && t.ok) queueArt('s:' + s.id, t.id); continue; }
    let info = null;
    const force = (S.tvOverride || {})[s.id] || null;
    try { info = await hs.tvLookup(s.title, s.year, force); } catch {}
    if (info && info.ok && Date.now() - info.at > 6 * 36e5) {
      const have = new Set(info.episodes.map((e) => e.season + 'x' + e.number));
      if (s.episodes.some((e) => e.episode != null && !have.has(e.season + 'x' + e.episode))) { try { const r = await hs.tvLookup(s.title, s.year, force, true); if (r && r.ok) info = r; } catch {} }
    }
    if (!L.shows.has(s.id)) continue;
    if (!info || info.offline) { L.offline = true; continue; }
    applyTv(L.shows.get(s.id), info);
    if (info.ok) queueArt('s:' + s.id, info.id);
    if (detailState && detailState.id === s.id) refreshDetail();
    refreshReview();
  }
  softRender();
}

/* ---------- Official pictures for shows and movies ----------
   Fetched in the background once the episode or movie info has arrived, saved on this PC and reused offline. */
const ART = new Map(); // 's:<show id>' or 'm:<path>' -> { ok, ref, backdrop, tile, poster }
const artQueue = [];
let artBusy = false;
const artRefresh = debounce(() => softRender(), 700);
function queueArt(key, ref) {
  if (S.tvOnline === false || ref == null) return;
  const cur = ART.get(key);
  if ((cur && cur.ref === ref) || artQueue.some((x) => x.key === key && x.ref === ref)) return;
  artQueue.push({ key, ref });
  runArt();
}
async function runArt() {
  if (artBusy) return;
  artBusy = true;
  while (artQueue.length) {
    const { key, ref } = artQueue.shift();
    let a = null;
    try { a = await (key[0] === 's' ? hs.tvArt(ref) : hs.movieArt(ref)); } catch {}
    if (!a || a.offline) { L.offline = true; continue; }
    ART.set(key, a);
    if (a.ok) artRefresh();
  }
  artBusy = false;
}
function artOf(key, ref) { const a = S.tvOnline === false ? null : ART.get(key); return a && a.ok && ref != null && a.ref === ref ? a : {}; }
// Pictures for a show: art in its folder first, then official art, then a frame from an episode.
function showPics(s) {
  const tv = TV.get(s.id), a = artOf('s:' + s.id, tv && tv.ok ? tv.id : null);
  return { wide: s.poster || a.backdrop || null, tile: s.poster || a.tile || null, tall: s.poster ? null : a.poster || null, frame: (s.episodes.find((e) => e.thumb) || {}).thumb || null };
}
// Pictures for a movie: the official poster (Apple, otherwise Wikipedia), then a frame from the video.
function moviePics(m) {
  const on = m.type === 'movie' ? m.online : null, a = artOf('m:' + m.path, on ? on.key : null);
  return { wide: null, tile: null, tall: a.poster || (on && on.poster) || null, frame: m.thumb || m.poster || null };
}
const showBanner = (s) => { const p = showPics(s); return p.wide || p.frame; };

/* ---------- Online info: movies (Wikipedia) and albums (Apple Music) ---------- */
const MV = new Map(); // path -> info
const AL = new Map(); // albumId -> info
function applyMovie(v) {
  const info = MV.get(v.path);
  if (info && info.ok) { v.title = info.title || v.ftitle; v.year = info.year || v.fyear; v.online = info; }
  else { v.title = v.ftitle || v.title; v.year = v.fyear ?? v.year; v.online = null; }
}
const titleKey = (s) => lc(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
// An album released on several discs but saved without disc numbers (both discs numbered from 1, often in one
// folder): take each song's disc from the online track list by matching titles, so disc 1 plays before disc 2.
// Only when the titles clearly line up. The files are not changed; a disc number in a file's tags always wins.
function inferDiscs(a, online) {
  if (a.tracks.some((t) => t.disc) || new Set(online.map((x) => x.disc || 1)).size < 2) return false;
  const used = new Set(), hits = new Map();
  const pass = (key) => {
    const byTitle = new Map();
    for (const x of online) { const k = used.has(x) ? '' : key(x.name); if (!k) continue; if (!byTitle.has(k)) byTitle.set(k, []); byTitle.get(k).push(x); }
    for (const t of a.tracks) {
      if (hits.has(t)) continue;
      const c = (byTitle.get(key(t.title)) || []).filter((x) => !used.has(x));
      const m = c.find((x) => x.track === t.track) || c[0];
      if (m) { used.add(m); hits.set(t, m); }
    }
  };
  pass(titleKey);
  pass((s) => titleKey(String(s || '').replace(/\s*[(\[][^)\]]*[)\]]/g, ''))); // then ignoring "(feat. X)", "[Remastered]" and the like
  if (hits.size < 2 || hits.size < a.tracks.length * 0.8) return false;
  for (const [t, m] of hits) { t.disc = m.disc || 1; t.discAuto = true; }
  return true;
}
function applyAlbum(a) {
  // Discs worked out from the online track list are provisional: start clean, then work them out again.
  let resort = false;
  for (const t of a.tracks) if (t.discAuto) { t.disc = null; t.discAuto = false; resort = true; }
  const info = AL.get(a.id);
  a.online = info && info.ok ? info : null;
  if (a.online) {
    if (!a.cover && info.cover) { a.cover = info.cover; for (const t of a.tracks) if (!t.cover) t.coverFallback = a.cover; }
    if (!a.year && info.year) a.year = info.year;
    if (!a.genre) a.genre = info.genre;
    const online = info.tracks || [];
    if (inferDiscs(a, online)) resort = true;
    const byNum = new Map(online.map((x) => [(x.disc || 1) + ':' + x.track, x]));
    const claims = new Map();
    for (const t of a.tracks) { const k = (t.disc || 0) + ':' + t.track; claims.set(k, (claims.get(k) || 0) + 1); }
    for (const t of a.tracks) {
      if (t.tagTitle || t.track == null) continue;
      if (claims.get((t.disc || 0) + ':' + t.track) > 1) continue; // two files claim this position, so the number can't name the song
      const m = byNum.get((t.disc || 1) + ':' + t.track) || (!t.disc ? byNum.get('1:' + t.track) : null);
      if (m && m.name) t.title = m.name;
    }
  }
  if (resort) a.tracks.sort(albumOrder);
}
async function loadMovieInfo(onlyPath) {
  if (S.tvOnline === false) return;
  const list = L.movies.filter((m) => !onlyPath || m.path === onlyPath);
  for (const m of list) {
    if (!onlyPath && MV.has(m.path)) { const i = MV.get(m.path); if (i && i.ok) queueArt('m:' + m.path, i.key); continue; }
    let info = null;
    try { info = await hs.movieLookup(m.ftitle || m.title, m.fyear, (S.movieOverride || {})[m.path] || null); } catch {}
    if (!info || info.offline) { L.offline = true; continue; }
    MV.set(m.path, info);
    if (info.ok) queueArt('m:' + m.path, info.key);
    const cur = L.vMap.get(m.path); if (cur) applyMovie(cur);
    if (detailState && detailState.id === 'movie:' + m.path) refreshDetail();
    refreshReview();
  }
  L.movies.sort((a, b) => a.title.localeCompare(b.title));
  softRender();
}
async function loadAlbumInfo(onlyId) {
  if (S.tvOnline === false) return;
  const list = [...L.albums.values()].filter((a) => (!onlyId || a.id === onlyId) && a.name !== 'Singles');
  let changed = false;
  for (const a of list) {
    if (!onlyId && AL.has(a.id)) continue;
    let info = null;
    try { info = await hs.albumLookup(a.artist, a.name, (S.albumOverride || {})[a.id] || null); } catch {}
    if (!info || info.offline) { L.offline = true; continue; }
    AL.set(a.id, info); changed = true;
    if (info.ok) { const cur = L.albums.get(a.id); if (cur) applyAlbum(cur); }
    refreshReview();
    if (changed && list.length > 1 && list.indexOf(a) % 8 === 7) { buildIndexes(); softRender(); }
  }
  if (changed) { buildIndexes(); softRender(); }
}
function retryOnline() {
  if (S.tvOnline === false || !L.offline) return;
  L.offline = false;
  loadTvInfo(); loadMovieInfo(); loadAlbumInfo();
}
window.addEventListener('online', () => setTimeout(retryOnline, 2000));

/* ---------- New files: watch folders, then ask what they are ---------- */
const SEEN_KEY = 'homestage.seen.v1';
function loadSeen() { try { const a = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null'); return a ? new Set(a) : null; } catch { return null; } }
function saveSeen(set) { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...set])); } catch {} }
L.newPaths = new Set();
/* Moved or renamed files keep their history (1.47.2). Plays, likes, playlists, watch progress and the rest are kept by
   file path, so a renamed folder made its songs look new. After a scan, paths in the saved state whose files are gone
   (on a drive that's still there) are matched to files that turned up with no history: same file name, and the most
   folders in common around the part that changed. Then every mention of the old path is changed to the new one. */
const MOVE_EXT = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus|weba|alac|aif|aiff|wma|mp4|m4v|mkv|webm|mov|avi|wmv|ts|ogv)$/i;
const isFilePath = (x) => typeof x === 'string' && x.length < 600 && /^([A-Za-z]:[\\/]|\/)/.test(x) && MOVE_EXT.test(x);
function stateWalk(o, fn, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 8) return;
  if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { if (typeof o[i] === 'string') fn(o[i]); else stateWalk(o[i], fn, depth + 1); } return; }
  for (const [k, v] of Object.entries(o)) { fn(k); if (typeof v === 'string') fn(v); else stateWalk(v, fn, depth + 1); }
}
function stateRewrite(o, map, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 8) return;
  if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { if (typeof o[i] === 'string') { if (map.has(o[i])) o[i] = map.get(o[i]); } else stateRewrite(o[i], map, depth + 1); } return; }
  for (const k of Object.keys(o)) {
    let v = o[k];
    if (typeof v === 'string') { if (map.has(v)) o[k] = v = map.get(v); } else stateRewrite(v, map, depth + 1);
    if (map.has(k)) { const nk = map.get(k); if (!(nk in o)) o[nk] = v; delete o[k]; }
  }
}
async function carryMoved() {
  const have = (p) => L.tMap.has(p) || L.vMap.has(p);
  const ref = new Set();
  stateWalk({ ...S, sources: null }, (x) => { if (isFilePath(x)) ref.add(x); });
  const lost = [...ref].filter((p) => !have(p));
  if (!lost.length) return 0;
  const fresh = [...L.tracks, ...L.videos].filter((t) => !t.owner && !t.remote && !/^friend:/.test(t.path) && !ref.has(t.path)).map((t) => t.path);
  if (!fresh.length) return 0;
  const segs = (p) => p.split(/[\\/]+/);
  const base = (p) => lc(segs(p).pop());
  const byName = new Map();
  for (const p of fresh) { const b = base(p); if (!byName.has(b)) byName.set(b, []); byName.get(b).push(p); }
  const cands = lost.filter((p) => byName.has(base(p)));
  if (!cands.length) return 0;
  // only files that are really gone, on a drive or folder that's still there (not an unplugged drive)
  const roots = [...new Set(cands.map((p) => (/^[A-Za-z]:/.test(p) ? p.slice(0, 3) : '/' + (segs(p)[1] || ''))))];
  const ex = await hs.exists([...cands, ...roots]).catch(() => null);
  if (!ex) return 0;
  const rootOf = (p) => (/^[A-Za-z]:/.test(p) ? p.slice(0, 3) : '/' + (segs(p)[1] || ''));
  const score = (a, b) => { const x = segs(lc(a)), y = segs(lc(b)); let h = 0, t = 0; while (h < x.length && h < y.length && x[h] === y[h]) h++; while (t < x.length - h && t < y.length - h && x[x.length - 1 - t] === y[y.length - 1 - t]) t++; const a1 = x[h] || '', b1 = y[h] || ''; let c = 0; while (c < a1.length && c < b1.length && a1[c] === b1[c]) c++; return h + t + Math.min(c, 99) / 100; }; // ties: the renamed folder that looks most like the old name
  const map = new Map(), used = new Set();
  for (const p of cands) {
    if (ex[p] || !ex[rootOf(p)]) continue;
    const list = byName.get(base(p)).filter((q) => !used.has(q));
    if (!list.length) continue;
    let best = null, bs = -1, tie = false;
    for (const q of list) { const sc = score(p, q); if (sc > bs) { bs = sc; best = q; tie = false; } else if (sc === bs) tie = true; }
    if (tie || !best) continue;
    map.set(p, best); used.add(best);
  }
  if (!map.size) return 0;
  stateRewrite(S, map);
  if (S.last && S.last.path && map.has(S.last.path)) S.last.path = map.get(S.last.path);
  // they aren't new songs either
  const seen = loadSeen(); if (seen) { for (const q of map.values()) seen.add(q); saveSeen(seen); }
  for (const q of map.values()) L.newPaths.delete(q);
  save();
  console.log('carried history for ' + map.size + ' moved files');
  if (map.size >= 3) toast(`Kept the plays and history of ${map.size} songs and videos that moved`, 5000);
  return map.size;
}
function detectNew(firstScan, opts) {
  const all = [...L.videos.filter((v) => !v.owner).map((v) => v.path), ...L.tracks.filter((t) => !t.owner).map((t) => t.path)];
  let seen = loadSeen();
  if (!seen || opts.seed) {
    seen = seen || new Set();
    for (const p of all) seen.add(p);
    saveSeen(seen); return;
  }
  const now = new Set(all);
  let pruned = false;
  for (const p of seen) if (!now.has(p)) { seen.delete(p); pruned = true; }
  if (pruned) saveSeen(seen);
  for (const p of [...L.newPaths]) if (!now.has(p)) L.newPaths.delete(p);
  for (const p of all) if (!seen.has(p)) L.newPaths.add(p);
  renderNewBanner();
  refreshReview();
}
function markAllSeen() {
  const seen = loadSeen() || new Set();
  for (const p of L.newPaths) seen.add(p);
  saveSeen(seen); L.newPaths.clear(); renderNewBanner();
}
function newGroups() {
  const shows = new Map(), movies = [], albums = new Map();
  for (const p of L.newPaths) {
    const v = L.vMap.get(p);
    if (v) {
      if (v.type === 'episode') { const g = shows.get(v.showId) || { id: v.showId, n: 0 }; g.n++; shows.set(v.showId, g); }
      else movies.push(v);
      continue;
    }
    const t = L.tMap.get(p);
    if (t) { const g = albums.get(t.albumId) || { id: t.albumId, n: 0 }; g.n++; albums.set(t.albumId, g); }
  }
  return { shows: [...shows.values()], movies, albums: [...albums.values()] };
}
function plural(n, w) { return `${n} ${w}${n === 1 ? '' : 's'}`; }
function renderNewBanner() {
  let el = $('#newBanner');
  if (!L.newPaths.size) { if (el) el.remove(); return; }
  const g = newGroups();
  const eps = g.shows.reduce((a, x) => a + x.n, 0), songs = g.albums.reduce((a, x) => a + x.n, 0);
  const parts = [eps ? plural(eps, 'episode') : null, g.movies.length ? plural(g.movies.length, 'movie') : null, songs ? plural(songs, 'song') : null].filter(Boolean);
  if (!parts.length) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'newBanner'; el.className = 'new-banner'; document.body.appendChild(el); }
  el.innerHTML = `<div><b>New in your library</b><span>${esc(parts.join(' · '))}</span></div><button class="btn accent" data-action="reviewNew">Review</button><button class="icon-btn" data-action="dismissNew" aria-label="Dismiss" title="Dismiss">${I.close}</button>`;
}
let reviewOpen = false, fixReturn = null;
function statusLine(ok, text, pending) { return `<span class="nf-status ${ok ? 'ok' : pending ? 'wait' : 'no'}">${ok ? I.check : ''}${esc(text)}</span>`; }
function reviewDialog() {
  const g = newGroups();
  reviewOpen = true; fixReturn = 'review';
  const off = S.tvOnline === false;
  const row = (title, sub, status, btns) => `<div class="nf-row"><div class="nf-main"><b>${esc(title)}</b><span>${esc(sub)}</span>${status}</div><div class="nf-btns">${btns}</div></div>`;
  const showsHTML = g.shows.map((x) => {
    const s = L.shows.get(x.id); if (!s) return '';
    const tv = TV.get(s.id);
    const st = off ? '' : tv && tv.ok ? statusLine(true, `Matched to ${tv.name}${tv.premiered ? ' (' + tv.premiered.slice(0, 4) + ')' : ''} on TVmaze`) : tv ? statusLine(false, 'No match found online') : statusLine(false, 'Looking up…', true);
    return row(s.title, `TV show · ${plural(x.n, 'new episode')}`, st, `<button class="pill sm" data-action="tvFix" data-id="${esc(s.id)}">${tv && tv.ok ? 'Change show' : 'Pick show'}</button><button class="pill sm" data-action="assignEp" data-paths="${esc(JSON.stringify(s.episodes.filter((e) => L.newPaths.has(e.path)).map((e) => e.path)))}">Fix episode numbers</button>`);
  }).join('');
  const moviesHTML = g.movies.map((m) => {
    const info = MV.get(m.path);
    const st = off ? '' : info && info.ok ? statusLine(true, `Matched to ${info.key} on Wikipedia`) : info ? statusLine(false, 'No match found online') : statusLine(false, 'Looking up…', true);
    return row(m.title + (m.year ? ` (${m.year})` : ''), `Movie · ${baseName(m.path)}`, st, `<button class="pill sm" data-action="movieFix" data-path="${esc(m.path)}">${info && info.ok ? 'Change movie' : 'Pick movie'}</button><button class="pill sm" data-action="assignEp" data-paths="${esc(JSON.stringify([m.path]))}">It's a TV episode</button>`);
  }).join('');
  const albumsHTML = g.albums.map((x) => {
    const a = L.albums.get(x.id); if (!a) return '';
    const info = AL.get(a.id);
    const st = off || a.name === 'Singles' ? '' : info && info.ok ? statusLine(true, `Matched to ${info.name} by ${info.artist} on ${info.source || 'Apple Music'}`) : info ? statusLine(false, 'No match found online') : statusLine(false, 'Looking up…', true);
    return row(a.name, `Album · ${a.artist} · ${plural(x.n, 'new song')}`, st, a.name === 'Singles' ? '' : `<button class="pill sm" data-action="albumFix" data-id="${esc(a.id)}">${info && info.ok ? 'Change album' : 'Pick album'}</button>`);
  }).join('');
  const multiMovies = g.movies.length > 1 ? `<button class="pill sm" data-action="assignEp" data-paths="${esc(JSON.stringify(g.movies.map((m) => m.path)))}">These movies are all TV episodes</button>` : '';
  showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog wide" id="reviewDlg"><h2>New in your library</h2><p>${off ? 'Online lookups are off, so nothing was matched automatically. You can still tell Homestage what each file is.' : 'Homestage found these and looked them up online. If something matched wrong, or a file is really a TV episode, fix it here.'}</p>
    <div class="nf-list">${showsHTML ? `<h4>TV shows</h4>${showsHTML}` : ''}${moviesHTML ? `<h4>Movies ${multiMovies}</h4>${moviesHTML}` : ''}${albumsHTML ? `<h4>Music</h4>${albumsHTML}` : ''}</div>
    <div class="row"><button class="btn accent" data-action="reviewDone">Done</button></div></div></div>`);
}
const refreshReview = debounce(() => { if (reviewOpen && $('#reviewDlg')) { const sc = $('.nf-list') ? $('.nf-list').scrollTop : 0; reviewDialog(); if ($('.nf-list')) $('.nf-list').scrollTop = sc; } }, 400);
function afterFix(def) {
  if (fixReturn === 'review' && L.newPaths.size) reviewDialog();
  else { fixReturn = null; def(); }
}

/* Movie identify dialog */
async function movieFixDialog(path) {
  const m = L.vMap.get(path); if (!m) return;
  const back = fixReturn === 'review' ? 'reviewNew' : 'openMovie';
  const render = (results, q, busy) => showOverlay(`<div class="scrim" data-action="scrimClose"><form class="dialog" id="mvdlg"><h2>Find the right movie</h2><p>Pick the movie that matches “${esc(baseName(m.path))}”. Info comes from Wikipedia. You can also paste a link to the movie's Wikipedia page.</p>
    <input type="text" id="mvq" value="${esc(q)}" placeholder="Movie title and year, or paste a Wikipedia link">
    <div class="tv-results">${busy ? '<p>Searching…</p>' : results === null ? '<p>Couldn\'t reach Wikipedia. Check your internet connection.</p>' : results.length ? results.map((r) => `<button type="button" class="src" data-action="moviePick" data-path="${esc(path)}" data-key="${esc(r.key)}">${r.thumb ? `<img class="res-thumb" src="${esc(r.thumb)}" alt="">` : ''}<div><b>${esc(r.title)}</b><span>${esc(r.desc || '')}</span></div></button>`).join('') : '<p>No matches. Try a different spelling or add the year.</p>'}</div>
    <div class="row">${(S.movieOverride || {})[path] ? `<button type="button" class="pill" data-action="movieClear" data-path="${esc(path)}">Use automatic match</button>` : ''}<button type="button" class="pill" data-action="${back}" data-id="${esc(m.id)}">Back</button><button class="btn accent" type="submit">Search</button></div></form></div>`);
  const bind = () => { const f = $('#mvdlg'); if (f) f.addEventListener('submit', (e) => { e.preventDefault(); run($('#mvq').value.trim() || m.ftitle); }); };
  const run = async (q) => { render([], q, true); bind(); const r = await hs.movieSearch(q); render(r, q, false); bind(); };
  run(`${m.ftitle || m.title}${m.fyear ? ' ' + m.fyear : ''}`);
}

/* Album identify dialog */
async function albumFixDialog(id) {
  const a = L.albums.get(id); if (!a) return;
  const back = fixReturn === 'review' ? 'reviewNew' : 'closeOverlay';
  const render = (results, q, busy) => showOverlay(`<div class="scrim" data-action="scrimClose"><form class="dialog" id="aldlg"><h2>Find the right album</h2><p>Pick the album that matches “${esc(a.name)}”. Cover art, year, genre and missing song titles come from Apple Music, Deezer or MusicBrainz. Tags already in your files are kept.</p>
    <input type="text" id="alq" value="${esc(q)}" placeholder="Artist and album">
    <div class="tv-results">${busy ? '<p>Searching…</p>' : results === null ? '<p>Couldn\'t reach the album databases. Check your internet connection.</p>' : results.length ? results.map((r) => `<button type="button" class="src" data-action="albumPick" data-album="${esc(id)}" data-itid="${r.id}">${r.thumb ? `<img class="res-thumb sq" src="${esc(r.thumb)}" alt="">` : '<span class="res-thumb sq"></span>'}<div><b>${esc(r.name)}</b><span>${[r.artist, r.year, r.tracks ? r.tracks + ' songs' : null, r.source].filter(Boolean).map(esc).join(' · ')}</span></div></button>`).join('') : '<p>No matches. Try a different spelling.</p>'}</div>
    <div class="row">${(S.albumOverride || {})[id] ? `<button type="button" class="pill" data-action="albumClear" data-id="${esc(id)}">Use automatic match</button>` : ''}<button type="button" class="pill" data-action="${back}">Back</button><button class="btn accent" type="submit">Search</button></div></form></div>`);
  const bind = () => { const f = $('#aldlg'); if (f) f.addEventListener('submit', (e) => { e.preventDefault(); run($('#alq').value.trim() || a.name); }); };
  const run = async (q) => { render([], q, true); bind(); const r = await hs.albumSearch(q); render(r, q, false); bind(); };
  run(`${/^(unknown artist|various(\s+artists?)?)$/i.test(a.artist) ? '' : a.artist + ' '}${a.name}`);
}

/* "It's a TV episode" / fix episode numbers: assign files to a show + season/episode */
function guessNums(name, i) {
  let m = /[Ss](\d{1,2})[\s._-]*[Ee](\d{1,3})/.exec(name) || /(\d{1,2})x(\d{2,3})/.exec(name);
  if (m) return { season: +m[1], episode: +m[2] };
  m = /(?:^|\D)(?:e|ep|episode|part|pt)[\s._-]*(\d{1,3})(?!\d)/i.exec(name);
  if (m) return { season: null, episode: +m[1] };
  m = /(?:^|[^\d])(\d)(\d{2})(?:[^\d]|$)/.exec(name);
  if (m && !/(19|20)\d\d/.test(m[0])) return { season: +m[1], episode: +m[2] };
  m = /(?:^|[\s._-])(\d{1,3})(?:[\s._-]|$)/.exec(name);
  if (m && +m[1] < 400) return { season: null, episode: +m[1] };
  return { season: null, episode: i + 1 };
}
async function assignEpDialog(paths) {
  paths = paths.filter((p) => L.vMap.has(p)); if (!paths.length) return;
  const back = fixReturn === 'review' ? 'reviewNew' : 'closeOverlay';
  const first = L.vMap.get(paths[0]);
  const defQ = first.type === 'episode' ? first.show : (first.ftitle || first.title);
  const pickStep = (results, q, busy) => {
    showOverlay(`<div class="scrim" data-action="scrimClose"><form class="dialog" id="asdlg"><h2>Which show is this?</h2><p>${paths.length === 1 ? `“${esc(baseName(paths[0]))}”` : `${paths.length} files`} will be filed under the show you pick, with episode titles and descriptions from TVmaze.</p>
      <input type="text" id="asq" value="${esc(q)}" placeholder="Show name">
      <div class="tv-results">${busy ? '<p>Searching…</p>' : results === null ? '<p>Couldn\'t reach TVmaze. Check your internet connection.</p>' : results.length ? results.map((r) => `<button type="button" class="src" data-tvid="${r.id}" data-name="${esc(r.name)}" data-year="${r.premiered ? r.premiered.slice(0, 4) : ''}"><div><b>${esc(r.name)}</b><span>${[r.premiered ? r.premiered.slice(0, 4) : null, r.network, r.country].filter(Boolean).map(esc).join(' · ')}</span></div></button>`).join('') : '<p>No matches. Try a different spelling.</p>'}</div>
      <div class="row"><button type="button" class="pill" data-action="${back}">Back</button><button class="btn accent" type="submit">Search</button></div></form></div>`);
    const f = $('#asdlg');
    f.addEventListener('submit', (e) => { e.preventDefault(); run($('#asq').value.trim() || defQ); });
    $$('.tv-results .src', f).forEach((b) => b.addEventListener('click', () => numStep(+b.dataset.tvid, b.dataset.name, +b.dataset.year || null)));
  };
  const run = async (q) => { pickStep([], q, true); const r = await hs.tvSearch(q); pickStep(r, q, false); };
  const numStep = async (tvid, name, year) => {
    showOverlay(`<div class="scrim"><div class="dialog"><h2>${esc(name)}</h2><p>Loading episode list…</p></div></div>`);
    const info = await hs.tvEpisodes(tvid);
    const eps = info && info.ok ? info.episodes.filter((e) => e.number != null) : [];
    const opts = (sel) => eps.length ? eps.map((e) => `<option value="${e.season}x${e.number}" ${sel === e.season + 'x' + e.number ? 'selected' : ''}>S${e.season}:E${e.number} · ${esc(e.name || '')}</option>`).join('') : '';
    const seasons = [...new Set(eps.map((e) => e.season))];
    const rows = paths.map((p, i) => {
      const v = L.vMap.get(p);
      let g = v.type === 'episode' && v.episode != null && !v.manual ? { season: v.season, episode: v.episode } : guessNums(v.name, i);
      if (g.season == null) g.season = seasons.length === 1 ? seasons[0] : 1;
      const key = g.season + 'x' + g.episode;
      const ok = eps.some((e) => e.season + 'x' + e.number === key);
      return `<div class="as-row"><span title="${esc(p)}">${esc(baseName(p))}</span>${eps.length ? `<select class="select" data-p="${esc(p)}">${ok ? '' : `<option value="${key}" selected>S${g.season}:E${g.episode}</option>`}${opts(key)}</select>` : `<span class="as-num">S<input type="number" min="0" value="${g.season}" data-p="${esc(p)}" data-k="s">E<input type="number" min="0" value="${g.episode}" data-p="${esc(p)}" data-k="e"></span>`}</div>`;
    }).join('');
    showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog wide" id="asnum"><h2>${esc(name)}</h2><p>Check that each file has the right episode. Homestage guessed from the file names.</p>
      <div class="as-list">${rows}</div>
      <div class="row"><button type="button" class="pill" data-action="${back}">Cancel</button><button class="btn accent" id="asSave">Save</button></div></div></div>`);
    $('#asSave').addEventListener('click', () => {
      const dlg = $('#asnum');
      S.fileOverride = S.fileOverride || {};
      for (const p of paths) {
        let season, episode;
        const sel = $(`select[data-p="${CSS.escape(p)}"]`, dlg);
        if (sel) { [season, episode] = sel.value.split('x').map(Number); }
        else { season = +$(`input[data-p="${CSS.escape(p)}"][data-k="s"]`, dlg).value; episode = +$(`input[data-p="${CSS.escape(p)}"][data-k="e"]`, dlg).value; }
        S.fileOverride[p] = { show: name, year, tvId: tvid, season, episode };
        MV.delete(p);
      }
      const showId = 'show:' + lc(name).replace(/[^a-z0-9]+/g, ' ').trim();
      S.tvOverride = S.tvOverride || {}; S.tvOverride[showId] = tvid; TV.delete(showId);
      save();
      toast(`Filed under ${name}`);
      scanAll(true).then(() => afterFix(() => openShowDetail(showId)));
    });
  };
  run(defQ);
}


async function loadThumbs() {
  let todo = L.videos.filter((v) => !v.thumb && !v.thumbTried);
  // previews made before come back in one go, without the "Making video previews" count
  if (todo.length && hs.thumbMany) {
    try {
      const got = await hs.thumbMany(todo.map((v) => ({ p: v.path, size: v.size, mtime: v.mtime })));
      todo.forEach((v, i) => { const g = got[i]; if (!g) return; v.thumbTried = true; if (g !== 'fail') { v.thumb = g; const d = S.vprog[v.path]; if (d && d.d && !v.duration) v.duration = d.d; } });
      if (got.some(Boolean)) softRender();
    } catch {}
    todo = todo.filter((v) => !v.thumbTried);
  }
  L.thumbPending = todo.length; updateStatus();
  const refresh = debounce(() => softRender(), 1200);
  for (const v of todo) {
    v.thumbTried = true;
    try {
      const cached = await hs.thumbGet(v.path, v.size, v.mtime);
      if (cached) { v.thumb = cached; const d = S.vprog[v.path]; if (d && d.d) v.duration = d.d; }
      else { await makeThumb(v); if (!v.thumb && hs.thumbFail) hs.thumbFail(v.path, v.size, v.mtime); }
    } catch {}
    L.thumbPending--; updateStatus();
    refresh();
  }
  L.thumbPending = 0; updateStatus();
}

function makeThumb(v) {
  if (hs.web) return hs.txThumb(v.path, v.size, v.mtime).then((r) => { if (r && r.file) v.thumb = r.file; if (r && r.duration) v.duration = r.duration; }, () => {}); // made on the PC rather than sent over
  return new Promise((resolve) => {
    const el = document.createElement('video');
    el.muted = true; el.preload = 'metadata'; el.crossOrigin = 'anonymous';
    let done = false;
    const finish = () => { if (done) return; done = true; el.removeAttribute('src'); el.load(); resolve(); };
    const to = setTimeout(finish, 15000);
    el.addEventListener('loadedmetadata', () => {
      v.duration = el.duration;
      const t = isFinite(el.duration) ? Math.min(el.duration * 0.18, 420) : 10;
      el.currentTime = Math.max(1, t);
    });
    el.addEventListener('seeked', async () => {
      try {
        const w = 640, h = 360, c = document.createElement('canvas');
        c.width = w; c.height = h;
        const g = c.getContext('2d');
        const vr = el.videoWidth / el.videoHeight || 16 / 9, cr = w / h;
        let sw = el.videoWidth, sh = el.videoHeight, sx = 0, sy = 0;
        if (vr > cr) { sw = sh * cr; sx = (el.videoWidth - sw) / 2; } else { sh = sw / cr; sy = (el.videoHeight - sh) / 2; }
        g.drawImage(el, sx, sy, sw, sh, 0, 0, w, h);
        const px = g.getImageData(0, 0, w, h).data; let sum = 0;
        for (let i = 0; i < px.length; i += 400) sum += px[i] + px[i + 1] + px[i + 2];
        if (sum > 0) v.thumb = await hs.thumbSave(v.path, v.size, v.mtime, c.toDataURL('image/jpeg', 0.82));
        else { const r = await hs.txThumb(v.path, v.size, v.mtime).catch(() => null); if (r && r.file) v.thumb = r.file; } // a black frame: let ffmpeg try
      } catch {}
      clearTimeout(to); finish();
    });
    el.addEventListener('error', async () => {
      clearTimeout(to);
      // The built-in decoder can't read this file (e.g. AVI/XviD): let ffmpeg grab the frame.
      try { const r = await hs.txThumb(v.path, v.size, v.mtime); if (r) { if (r.file) v.thumb = r.file; if (r.duration) v.duration = r.duration; } } catch {}
      finish();
    });
    el.src = mediaUrl(v.path);
  });
}

function updateStatus() {
  let el = $('#scanStatus');
  const msg = L.scanning ? 'Scanning your folders…' : L.metaPending ? `Reading song details · ${L.metaPending} left` : L.thumbPending ? `Making video previews · ${L.thumbPending} left` : '';
  if (!msg) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'scanStatus'; el.className = 'scan-status'; document.body.appendChild(el); }
  el.innerHTML = `<span class="spin"></span>${esc(msg)}`;
}

/* ---------- Art helpers ---------- */
function gradFor(key) { const h = hashStr(key) % 360; return `background:linear-gradient(135deg,hsl(${h} 52% 44%),hsl(${(h + 48) % 360} 58% 20%))`; }
function initials(s) { return String(s || '?').replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '♪'; }
function artHTML(src, key, label, extra = '') {
  if (src) return `<div class="art ${extra}"><img loading="lazy" src="${/^https?:/.test(src) ? esc(src) : mediaUrl(src)}" alt="" data-rm></div>`;
  return `<div class="art ${extra}" style="${gradFor(key)}">${esc(initials(label))}</div>`;
}
const trackArt = (t, extra) => artHTML(t.cover || t.coverFallback, t.albumId, t.album, extra);
const albumArt = (a, extra) => artHTML(a.cover, a.id, a.name, extra);
const artistArt = (a, extra) => artHTML(a.cover, a.id, a.name, extra);

/* ---------- Music view state ---------- */
let mview = { name: 'home' };
const mhist = [];
let vview = { name: 'home' };
let songSort = { key: 'title', dir: 1 };
const lists = new Map(); // listId -> [paths]

function goM(v, push = true) {
  const main = $('#main');
  if (push) {
    const shelves = $$('.shelf', main).map((x) => x.scrollLeft);
    mhist.push({ ...mview, scroll: main.scrollTop, shelves, q: $('#search').value });
    if (mhist.length > 60) mhist.shift();
  }
  mview = v;
  $('#search').value = !push && v.q ? v.q : '';
  main.scrollTop = 0;
  renderMain();
  renderSidebar();
  // An album opened before its turn in the online lookup queue is looked up straight away.
  if (v.name === 'album' && S.tvOnline !== false && !L.metaPending && !AL.has(v.id) && L.albums.has(v.id) && L.albums.get(v.id).name !== 'Singles') loadAlbumInfo(v.id);
  if (!push) {
    main.scrollTop = v.scroll || 0;
    if (v.shelves) $$('.shelf', main).forEach((x, i) => { x.scrollLeft = v.shelves[i] || 0; });
  }
}

/* ---------- Rendering ---------- */
function renderAll() { renderSidebar(); renderMain(); renderPlayer(); renderQueue(); }
function softRender() {
  if ($('.menu') || ($('#overlay').children.length && !$('.detail'))) return;
  const m = $('#main'), st = m.scrollTop;
  const trackScroll = $$('.v-track').map((t) => t.scrollLeft);
  renderMain(); renderSidebar();
  m.scrollTop = st;
  $$('.v-track').forEach((t, i) => { t.style.scrollBehavior = 'auto'; t.scrollLeft = trackScroll[i] || 0; t.style.scrollBehavior = ''; });
  if ($('.detail')) refreshDetail();
  renderPlayer();
}

function renderSidebar() {
  if (S.mode !== 'music') return;
  const on = (n) => (mview.name === n ? 'on' : '');
  const pl = S.playlists.map((p) => {
    const first = p.tracks.map((x) => L.tMap.get(x)).find(Boolean);
    const thumb = first ? trackArt(first) : `<div class="art" style="${gradFor(p.id)}">${I.note}</div>`;
    return `<button class="pl-item ${mview.name === 'playlist' && mview.id === p.id ? 'on' : ''}" data-action="go" data-view="playlist" data-id="${p.id}" title="${esc(p.name)}"><div class="pl-thumb">${thumb}</div><div class="pl-meta"><b>${esc(p.name)}</b><span>Playlist · ${p.tracks.length} song${p.tracks.length === 1 ? "" : "s"}</span></div></button>`;
  }).join('');
  $('#sidebar').innerHTML = `
    <div class="side-card">
      <button class="nav-item ${on('home')}" data-action="go" data-view="home" title="Home">${I.home}Home</button>
      <button class="nav-item ${on('songs')}" data-action="go" data-view="songs" title="Songs">${I.note}Songs</button>
      <button class="nav-item ${on('albums')}" data-action="go" data-view="albums" title="Albums">${I.disc}Albums</button>
      <button class="nav-item ${on('artists')}" data-action="go" data-view="artists" title="Artists">${I.mic}Artists</button>
      <button class="nav-item ${on('history')}" data-action="go" data-view="history" title="Listening history">${I.clock.replace('width="16" height="16"', 'width="22" height="22"')}History</button>
      <button class="nav-item" ${hs.local ? 'hidden style="display:none"' : ''} data-action="phoneSetup" title="Homestage on your phone">${I.phone}On your phone</button>
    </div>
    ${tidalSidebarCard()}
    ${scSidebarCard()}
    <div class="side-card grow">
      <div class="side-head"><span>Your Library</span><button class="icon-btn" style="width:32px;height:32px" data-action="newMenu" title="Create playlist or smart playlist" aria-label="Create playlist">${I.plus}</button></div>
      <div class="side-list">
        <button class="pl-item ${on('liked')}" data-action="go" data-view="liked" title="Liked Songs"><div class="pl-thumb" style="background:linear-gradient(135deg,#4b2bd8,#a6d8c8);color:#fff">${I.heartF}</div><div class="pl-meta"><b>Liked Songs</b><span>Playlist · ${S.liked.filter((p) => L.tMap.has(p)).length} liked</span></div></button>
        ${pl}
        ${typeof smartSidebarHTML === 'function' ? smartSidebarHTML() : ''}
      </div>
    </div>`;
}

function renderMain() {
  const q = $('#search').value.trim();
  if (S.mode === 'music') {
    document.body.classList.remove('scrolled');
    $('#main').innerHTML = q ? (tdView() ? tidalSearchView(q) : scView() ? scSearchView(q) : musicSearch(q)) : musicView();
  } else {
    $('#main').innerHTML = q ? videoSearch(q) : videoView();
    setupTracks();
  }
}

function backBtn() {
  return mhist.length ? `<button class="icon-btn" style="position:absolute;top:14px;left:18px;z-index:5;background:rgba(0,0,0,.45);color:#fff" data-action="mback" aria-label="Back">${I.chevL}</button>` : '';
}

function noLibrary(kind) {
  return `<div class="empty">${kind === 'video' ? I.film : I.bigNote}<h2>${kind === 'video' ? 'Your movies and shows live here' : 'Your music lives here'}</h2>
  <p>Point Homestage at the folders where you keep your ${kind === 'video' ? 'videos — movies, TV episodes, home videos' : 'music'}. Everything stays on your computer; nothing is uploaded.</p>
  <button class="btn accent" data-action="addFolder">${I.folder} Add a folder</button></div>`;
}

function musicView() {
  const v = mview;
  if (String(v.name || '').startsWith('tidal')) return tidalView(v);
  if (/^sc([A-Z]|$)/.test(String(v.name || ''))) return scMainView(v);
  if (!vTracks().length) return noLibrary('music');
  if (v.name === 'home') return musicHome();
  if (v.name === 'songs') return songsView();
  if (v.name === 'albums') return albumsView();
  if (v.name === 'artists') return artistsView();
  if (v.name === 'album') return albumView(L.albums.get(v.id));
  if (v.name === 'artist') return artistView(L.artists.get(v.id));
  if (v.name === 'playlist') return playlistView(S.playlists.find((p) => p.id === v.id));
  if (v.name === 'liked') return likedView();
  if (v.name === 'history') return historyView();
  if (v.name === 'smart' && typeof smartView === 'function') return smartView((S.smart || []).find((p) => p.id === v.id));
  if (v.name === 'top') return topView();
  if (v.name === 'lyrics') return lyricsView();
  return musicHome();
}

function topShelf() {
  const al = [...L.albums.values()].map((a) => [a, sumPlays(a.tracks)]).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 14);
  if (!al.length) return '';
  return `<div class="sec-head"><h2>Your most played</h2><button data-action="go" data-view="top">Show all</button></div><div class="shelf">${al.map(([a, n]) => albumCard(a).replace(/<span>[^]*?<\/span><\/div>$/, `<span>${esc(playsTxt(n))}</span></div>`)).join('')}</div>`;
}
function topView() {
  const songs = vTracks().filter((t) => playsOf(t.path) > 0).sort((a, b) => playsOf(b.path) - playsOf(a.path)).slice(0, 50);
  const rank = (list, kind) => list.map(([x, n], i) => `<div class="top-row" data-action="go" data-view="${kind}" data-id="${esc(x.id)}" role="button" tabindex="0"><span class="top-n">${i + 1}</span>${kind === 'album' ? albumArt(x) : artistArt(x)}<div><b>${esc(x.name)}</b>${kind === 'album' ? `<span>${esc(x.artist)}</span>` : ''}</div><span class="top-c">${esc(playsTxt(n))}</span></div>`).join('');
  const top = (m, kind) => [...m.values()].map((x) => [x, sumPlays(x.tracks)]).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 20);
  const total = Object.values(S.plays || {}).reduce((n, x) => n + x[0], 0);
  if (!total) return `${backBtn()}<div class="page" style="padding-top:72px"><h1 class="greet">Your most played</h1><p style="color:var(--text-2)">Play some music. A song counts once you have listened for 30 seconds.</p></div>`;
  return `${backBtn()}<div class="page" style="padding-top:72px;padding-bottom:0"><h1 class="greet">Your most played</h1><p style="color:var(--text-2);margin-top:-8px">${esc(playsTxt(total))} in total. A song counts once you have listened for 30 seconds.</p>
    <div class="top-cols"><div><div class="sec-head"><h2>Albums</h2></div>${rank(top(L.albums, 'album'), 'album')}</div><div><div class="sec-head"><h2>Artists</h2></div>${rank(top(L.artists, 'artist'), 'artist')}</div></div>
    <div class="sec-head"><h2>Songs</h2></div></div>${trackTable(songs, 'top', {})}`;
}
function albumCard(a) {
  return `<div class="card" data-action="go" data-view="album" data-id="${esc(a.id)}" role="button" tabindex="0"><div class="art-wrap">${albumArt(a)}<button class="fab" data-action="playAlbum" data-id="${esc(a.id)}" aria-label="Play ${esc(a.name)}">${I.play}</button></div><b>${esc(a.name)}</b><span>${a.year ? a.year + ' · ' : ''}${esc(a.artist)}</span></div>`;
}
function artistCard(a) {
  return `<div class="card round" data-action="go" data-view="artist" data-id="${esc(a.id)}" role="button" tabindex="0"><div class="art-wrap">${artistArt(a)}<button class="fab" data-action="playArtist" data-id="${esc(a.id)}" aria-label="Play ${esc(a.name)}">${I.play}</button></div><b>${esc(a.name)}</b><span>Artist</span></div>`;
}

function musicHome() {
  const h = new Date().getHours();
  const greet = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const albums = [...L.albums.values()];
  const recentIds = [];
  for (const r of S.recent) { if (!recentIds.find((x) => x.type === r.type && x.id === r.id)) recentIds.push(r); }
  const recentCards = recentIds.map((r) => {
    if (r.type === 'album' && L.albums.has(r.id)) return albumCard(L.albums.get(r.id));
    if (r.type === 'artist' && L.artists.has(r.id)) return artistCard(L.artists.get(r.id));
    if (r.type === 'playlist') { const p = S.playlists.find((x) => x.id === r.id); if (p) return playlistCard(p); }
    return '';
  }).filter(Boolean).slice(0, 12);
  const quick = [`<button class="quick-item" data-action="go" data-view="liked"><div class="art" style="background:linear-gradient(135deg,#4b2bd8,#a6d8c8);color:#fff">${I.heartF}</div><b>Liked Songs</b><span class="fab" data-action="playLiked">${I.play}</span></button>`];
  const pool = (recentIds.length ? recentIds.filter((r) => r.type === 'album').map((r) => L.albums.get(r.id)).filter(Boolean) : []).concat(albums.sort((a, b) => b.mtime - a.mtime));
  const seen = new Set();
  for (const a of pool) { if (quick.length >= 8) break; if (seen.has(a.id)) continue; seen.add(a.id); quick.push(`<button class="quick-item" data-action="go" data-view="album" data-id="${esc(a.id)}">${albumArt(a)}<b>${esc(a.name)}</b><span class="fab" data-action="playAlbum" data-id="${esc(a.id)}">${I.play}</span></button>`); }
  const recentAdded = [...L.albums.values()].sort((a, b) => b.mtime - a.mtime).slice(0, 14);
  const artists = [...L.artists.values()].sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 14);
  const mixAlbums = shuffleArr([...L.albums.values()]).slice(0, 14);
  return `<div class="page" style="background:linear-gradient(180deg,color-mix(in srgb,var(--music) 16%,transparent),transparent 320px)">
    <h1 class="greet">${greet}</h1>
    <div class="quick">${quick.join('')}</div>
    ${recentCards.length ? `<div class="sec-head"><h2>Recently played</h2></div><div class="shelf">${recentCards.join('')}</div>` : ''}
    ${topShelf()}
    <div class="sec-head"><h2>Recently added</h2><button data-action="go" data-view="albums">Show all</button></div><div class="shelf">${recentAdded.map(albumCard).join('')}</div>
    <div class="sec-head"><h2>Your top artists</h2><button data-action="go" data-view="artists">Show all</button></div><div class="shelf">${artists.map(artistCard).join('')}</div>
    <div class="sec-head"><h2>Jump back in</h2></div><div class="shelf">${mixAlbums.map(albumCard).join('')}</div>
  </div>`;
}
function playlistCard(p) {
  const first = p.tracks.map((x) => L.tMap.get(x)).find(Boolean);
  const art = first ? trackArt(first) : `<div class="art" style="${gradFor(p.id)}">${I.note}</div>`;
  return `<div class="card" data-action="go" data-view="playlist" data-id="${p.id}" role="button" tabindex="0"><div class="art-wrap">${art}<button class="fab" data-action="playPlaylist" data-id="${p.id}">${I.play}</button></div><b>${esc(p.name)}</b><span>Playlist · ${p.tracks.length} song${p.tracks.length === 1 ? "" : "s"}</span></div>`;
}

/* ---------- Sorting ---------- */
const SORT_OPTS = {
  tracks: [['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['duration', 'Duration'], ['plays', 'Most played'], ['added', 'Recently added']],
  albums: [['name', 'Name'], ['artist', 'Artist'], ['year', 'Release year'], ['plays', 'Most played'], ['added', 'Recently added']],
  artists: [['name', 'Name'], ['songs', 'Most songs'], ['plays', 'Most played']],
  movies: [['title', 'Title'], ['year', 'Release year'], ['added', 'Recently added']],
  shows: [['title', 'Title'], ['year', 'First aired'], ['added', 'Recently added']],
};
// Default order per scope ('default' = the list's own order, e.g. custom playlist order)
const SORT_DEF = { songs: 'title', liked: 'default', album: 'default', artist: 'default', albums: 'name', artists: 'name', movies: 'title', shows: 'title' };
const SORT_DEF_LABEL = { liked: 'Recently liked', album: 'Track number', artist: 'Album', pl: 'Custom order' };
const sortBase = (sc) => (sc.startsWith('pl:') ? 'pl' : sc);
function sortGet(sc) {
  const s = (S.sorts || {})[sc];
  if (s && s.key) return s;
  return { key: SORT_DEF[sortBase(sc)] || 'default', dir: 1 };
}
function sortSet(sc, key, dir) { if (!S.sorts) S.sorts = {}; S.sorts[sc] = { key, dir }; save(); }
const sTxt = (s) => String(s || '').trim();
const sNoThe = (s) => sTxt(s).replace(/^(the|a|an)\s+/i, '');
const sCmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sColl = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
const sTrackNo = (a, b) => (a.disc || 1) - (b.disc || 1) || (a.track ?? 999) - (b.track ?? 999);
function sortList(sc, items, kind) {
  const { key, dir } = sortGet(sc);
  if (key === 'default') return dir === -1 ? [...items].reverse() : items;
  const idx = new Map(items.map((x, i) => [x, i]));
  const keep = (a, b) => idx.get(a) - idx.get(b);
  let f;
  if (kind === 'tracks') {
    f = {
      title: (a, b) => sColl.compare(sTxt(a.title), sTxt(b.title)) || sColl.compare(sNoThe(a.artist), sNoThe(b.artist)),
      artist: (a, b) => sColl.compare(sNoThe(a.artist), sNoThe(b.artist)) || sColl.compare(sTxt(a.album), sTxt(b.album)) || sTrackNo(a, b) || sColl.compare(sTxt(a.title), sTxt(b.title)),
      album: (a, b) => sColl.compare(sTxt(a.album), sTxt(b.album)) || sTrackNo(a, b) || sColl.compare(sTxt(a.title), sTxt(b.title)),
      duration: (a, b) => (a.duration || 0) - (b.duration || 0),
      plays: (a, b) => playsOf(b.path) - playsOf(a.path),
      added: (a, b) => (b.mtime || 0) - (a.mtime || 0),
    }[key];
  } else if (kind === 'albums') {
    f = {
      name: (a, b) => sColl.compare(sTxt(a.name), sTxt(b.name)),
      artist: (a, b) => sColl.compare(sNoThe(a.artist), sNoThe(b.artist)) || (a.year || 0) - (b.year || 0) || sColl.compare(sTxt(a.name), sTxt(b.name)),
      year: (a, b) => (b.year || 0) - (a.year || 0) || sColl.compare(sTxt(a.name), sTxt(b.name)),
      added: (a, b) => (b.mtime || 0) - (a.mtime || 0),
      plays: (a, b) => sumPlays(b.tracks) - sumPlays(a.tracks),
    }[key];
  } else if (kind === 'artists') {
    f = {
      name: (a, b) => sColl.compare(sNoThe(a.name), sNoThe(b.name)),
      songs: (a, b) => b.tracks.length - a.tracks.length || sColl.compare(sNoThe(a.name), sNoThe(b.name)),
      plays: (a, b) => sumPlays(b.tracks) - sumPlays(a.tracks),
    }[key];
  } else {
    f = {
      title: (a, b) => sColl.compare(sNoThe(a.title), sNoThe(b.title)) || (a.year || 0) - (b.year || 0),
      year: (a, b) => (b.year || 0) - (a.year || 0) || sColl.compare(sNoThe(a.title), sNoThe(b.title)),
      added: (a, b) => (b.mtime || 0) - (a.mtime || 0),
    }[key];
  }
  if (!f) return items;
  return [...items].sort((a, b) => f(a, b) * dir || keep(a, b));
}
function sortLabel(sc, kind) {
  const { key } = sortGet(sc);
  if (key === 'default') return SORT_DEF_LABEL[sortBase(sc)] || 'Default';
  const o = SORT_OPTS[kind].find((x) => x[0] === key);
  return o ? o[1] : 'Default';
}
function sortBtn(sc, kind) {
  const { dir } = sortGet(sc);
  return `<button class="sort-btn" data-action="sortMenu" data-scope="${esc(sc)}" data-kind="${kind}" title="Change sort order"><span class="sort-k">Sort by</span> ${esc(sortLabel(sc, kind))}${dir === -1 ? '<span class="sort-dir">(reversed)</span>' : ''}<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg></button>`;
}
function sortMenu(el) {
  const sc = el.dataset.scope, kind = el.dataset.kind;
  const cur = sortGet(sc);
  const defL = SORT_DEF_LABEL[sortBase(sc)];
  const opts = (defL ? [['default', defL]] : []).concat(SORT_OPTS[kind]);
  const chk = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>';
  const r = el.getBoundingClientRect();
  openMenu(Math.max(8, r.right - 220), r.bottom + 4, `<div class="label">Sort by</div>${opts.map(([k, l]) => `<button class="sort-opt ${cur.key === k ? 'on' : ''}" data-action="sortPick" data-scope="${esc(sc)}" data-key="${k}"><span class="sort-chk">${cur.key === k ? chk : ''}</span>${esc(l)}</button>`).join('')}<hr><button data-action="sortPick" data-scope="${esc(sc)}" data-key="${cur.key}" data-flip="1"><span class="sort-chk">${cur.dir === -1 ? chk : ''}</span>Reverse order</button>`);
}
// Play a list in the order it is currently sorted on screen
function sortedPaths(sc, paths) {
  if (sortGet(sc).key === 'default' && sortGet(sc).dir === 1) return paths;
  const ts = paths.map((x) => L.tMap.get(x)).filter(Boolean);
  return sortList(sc, ts, 'tracks').map((t) => t.path);
}

// File details shown next to the run time: "FLAC · 1,411 kbps" over "16-bit · 44.1 kHz"
function afKHz(sr) { const k = sr / 1000; return (Number.isInteger(k) ? k : +k.toFixed(1)) + ' kHz'; }
function afCell(t) {
  const a = t && t.af;
  if (!a || (!a.codec && !a.sr && !a.kbps)) return '<span class="t-af"></span>';
  const l1 = [a.codec, a.kbps ? a.kbps.toLocaleString() + ' kbps' : ''].filter(Boolean).join(' \u00b7 ');
  const l2 = [a.bits ? a.bits + '-bit' : '', a.sr ? afKHz(a.sr) : ''].filter(Boolean).join(' \u00b7 ');
  const ch = a.ch === 1 ? 'Mono' : a.ch === 2 ? 'Stereo' : a.ch ? a.ch + ' channels' : '';
  const tip = [a.codec, a.lossless ? 'lossless' : a.codec ? 'lossy' : '', a.bits ? a.bits + '-bit' : '', a.sr ? afKHz(a.sr) : '', a.kbps ? a.kbps.toLocaleString() + ' kbps' + (a.vbr ? ' (VBR)' : '') : '', ch].filter(Boolean).join(' \u00b7 ');
  const hi = a.lossless && ((a.bits && a.bits > 16) || (a.sr && a.sr > 48000));
  return `<span class="t-af${a.lossless ? ' ll' : ''}${hi ? ' hr' : ''}" title="${esc(tip)}"><b>${esc(l1)}</b>${l2 ? `<i>${esc(l2)}</i>` : ''}</span>`;
}

function trackTable(tracks, listId, opts = {}) {
  lists.set(listId, tracks.map((t) => t.path));
  const cur = curTrack();
  const nowOn = hsIsPlaying();
  const playingCls = nowOn ? '' : 'paused';
  const ss = opts.sortScope ? ` data-scope="${esc(opts.sortScope)}"` : '';
  const sk = opts.sortScope ? sortGet(opts.sortScope) : null;
  const ar = (k) => (sk && sk.key === k ? `<span class="sort-ar">${sk.dir === -1 ? '▼' : '▲'}</span>` : '');
  const head = `<div class="trow head"><span class="t-num">#</span><button data-action="sort" data-key="title"${ss}>Title${ar('title')}</button>${opts.noAlbum ? '<span></span>' : `<button data-action="sort" data-key="album"${ss}>Album${ar('album')}</button>`}<span></span><span class="t-af h">Quality</span><button class="t-plays" data-action="sort" data-key="plays"${ss} title="Times played">Plays${ar('plays')}</button><button class="t-dur" data-action="sort" data-key="duration"${ss} title="Duration">⏱${ar('duration')}</button><span></span></div>`;
  let disc = null;
  const rows = tracks.map((t, i) => {
    const isCur = cur && cur.path === t.path;
    const liked = S.liked.includes(t.path);
    let divider = '';
    if (opts.discs && (t.disc || 1) !== disc) { disc = t.disc || 1; divider = `<div class="disc-h">${I.disc}Disc ${disc}</div>`; }
    if (opts.dayOf && opts.dayOf(i) !== disc) { disc = opts.dayOf(i); divider = `<div class="disc-h">${esc(disc)}</div>`; }
    const num = isCur && nowOn ? `<span class="n"><span class="eq ${playingCls}"><i></i><i></i><i></i></span></span>` : `<span class="n">${opts.trackNums ? (t.track ?? i + 1) : i + 1}</span>`;
    return `${divider}<div class="trow ${isCur ? 'playing' : ''}" data-num="${opts.trackNums ? (t.track ?? i + 1) : i + 1}" data-action="rowSelect" data-dbl="playRow" data-list="${listId}" data-idx="${i}">
      <span class="t-num">${num}<button class="pbtn" data-action="playRow" data-list="${listId}" data-idx="${i}" aria-label="Play">${isCur && nowOn ? I.pause : I.play}</button></span>
      ${t.remote ? mixRowCells(t, opts) : `<div class="t-title">${opts.noArt ? '' : trackArt(t)}<div><b>${esc(t.title)}</b><span class="link" data-action="go" data-view="artist" data-id="${esc(lc(String(t.artist).split(/\s*(?:;|\/|,| feat\.? | ft\.? | & )\s*/i)[0]))}">${esc(t.artist)}</span></div></div>
      ${opts.noAlbum ? '<span></span>' : `<span class="t-album link" data-action="go" data-view="album" data-id="${esc(t.albumId)}">${esc(t.album)}</span>`}`}
      <button class="t-like ghost ${liked ? 'on' : ''}" data-action="like" data-path="${esc(t.path)}" aria-label="Like">${liked ? I.heartF : I.heart}</button>
      ${t.remote ? (typeof mixAfCell === 'function' ? mixAfCell(t) : '<span class="t-af"></span>') : afCell(t)}
      <span class="t-plays"${opts.timeOf ? ' title="Played at"' : ''}>${opts.timeOf ? opts.timeOf(i) : t.remote ? '' : playsOf(t.path) ? playsOf(t.path).toLocaleString() : ''}</span>
      <span class="t-dur">${fmt(t.duration)}</span>
      <button class="t-more" data-action="trackMenu" data-path="${esc(t.path)}" data-list="${listId}" data-idx="${i}" aria-label="More options">${I.more}</button>
    </div>`;
  }).join('');
  return `<div class="tracks${opts.timeOf ? ' hist' : ''}">${opts.noHead ? '' : head}${rows}</div>`;
}

function heroM({ kind, title, sub, art, round, color }) {
  return `<div class="hero-m ${round ? 'round' : ''}"><div class="hero-bg" style="background:linear-gradient(180deg,${color} 0%,color-mix(in srgb,var(--panel) 60%,transparent) 100%)"></div>${art}<div><div class="kind">${kind}</div><h1>${esc(title)}</h1><div class="sub">${sub}</div></div></div>`;
}
const colorFor = (k) => `hsl(${hashStr(k) % 360} 45% 34%)`;
const totalDur = (ts) => fmtLong(ts.reduce((s, t) => s + (t.duration || 0), 0));

function songsView() {
  const ts = sortList('songs', [...vTracks()], 'tracks');
  return `${backBtn()}${heroM({ kind: 'Library', title: 'All Songs', sub: `${ts.length} songs · ${totalDur(ts)}`, art: `<div class="art" style="background:linear-gradient(135deg,#1f8a52,#0d2a1d)">${I.bigNote}</div>`, color: '#1f6b43' })}
  <div class="actions"><button class="fab big" data-action="playList" data-list="songs" aria-label="Play all">${I.playL}</button><button class="ghost ${S.shuffle ? 'on' : ''}" data-action="shuffleList" data-list="songs" title="Shuffle play">${I.shuffle.replace(/18/g, '28')}</button>${likeAllBtn('songs', ts)}${sortBtn('songs', 'tracks')}</div>
  ${trackTable(ts, 'songs', { sortScope: 'songs' })}`;
}
function albumsView() {
  const al = sortList('albums', [...L.albums.values()], 'albums');
  return `<div class="page"><div class="title-row"><h1 class="greet">Albums</h1>${sortBtn('albums', 'albums')}</div><div class="grid">${al.map(albumCard).join('')}</div></div>`;
}
function artistsView() {
  const ar = sortList('artists', [...L.artists.values()], 'artists');
  return `<div class="page"><div class="title-row"><h1 class="greet">Artists</h1>${sortBtn('artists', 'artists')}</div><div class="grid">${ar.map(artistCard).join('')}</div></div>`;
}
function albumView(a) {
  if (!a) return musicHome();
  const ts = sortList('album', a.tracks, 'tracks');
  const inOrder = sortGet('album').key === 'default';
  const discs = inOrder && new Set(a.tracks.map((t) => t.disc || 1)).size > 1;
  // "Various Artists" and joint credits have no artist page of their own; link the lead artist when there is one.
  const arId = L.artists.has(lc(a.artist)) ? lc(a.artist) : lc(String(a.artist).split(/\s*(?:;|\/|,| feat\.? | ft\.? | & )\s*/i)[0]);
  const by = L.artists.has(arId) ? `<b class="link" data-action="go" data-view="artist" data-id="${esc(arId)}">${esc(a.artist)}</b>` : `<b>${esc(a.artist)}</b>`;
  return `${backBtn()}${heroM({ kind: 'Album', title: a.name, sub: `${by}${a.year ? ' · ' + a.year : ''} · ${ts.length} songs, ${totalDur(ts)}${sumPlays(ts) ? ' · ' + playsTxt(sumPlays(ts)) : ''}`, art: albumArt(a), color: colorFor(a.id) })}
  <div class="actions"><button class="fab big" data-action="playAlbum" data-id="${esc(a.id)}" aria-label="Play">${I.playL}</button><button class="ghost" data-action="shuffleList" data-list="album:${esc(a.id)}" title="Shuffle play">${I.shuffle.replace(/18/g, '28')}</button>${likeAllBtn('album:' + a.id, ts)}<button class="ghost" data-action="albumMenu" data-id="${esc(a.id)}" title="More">${I.more.replace(/18/g, '28')}</button>${sortBtn('album', 'tracks')}</div>
  ${S.tvOnline !== false && a.name !== 'Singles' ? `<div class="tv-src album-src">${a.online ? `Album info from ${esc(a.online.source || 'Apple Music')}: <b>${esc(a.online.name)}</b> by ${esc(a.online.artist)}${a.online.genre ? ' · ' + esc(a.online.genre) : ''}` : AL.has(a.id) ? 'No online info found for this album.' : 'Looking up album info…'}<button class="link" data-action="albumFix" data-id="${esc(a.id)}">${a.online ? 'Wrong album?' : 'Search manually'}</button></div>` : ''}
  ${trackTable(ts, 'album:' + a.id, { noAlbum: true, noArt: true, trackNums: inOrder, discs, sortScope: 'album' })}`;
}
function artistView(a) {
  if (!a) return musicHome();
  const albums = [...a.albums].map((id) => L.albums.get(id)).filter(Boolean).sort((x, y) => (y.year || 0) - (x.year || 0));
  const ts = sortList('artist', [...a.tracks].sort((x, y) => x.album.localeCompare(y.album) || (x.track ?? 999) - (y.track ?? 999)), 'tracks');
  return `${backBtn()}${heroM({ kind: 'Artist', title: a.name, sub: `${albums.length} album${albums.length === 1 ? '' : 's'} · ${ts.length} songs${sumPlays(ts) ? ' · ' + playsTxt(sumPlays(ts)) : ''}`, art: artistArt(a), round: true, color: colorFor(a.id) })}
  <div class="actions"><button class="fab big" data-action="playArtist" data-id="${esc(a.id)}">${I.playL}</button><button class="ghost" data-action="shuffleList" data-list="artist:${esc(a.id)}" title="Shuffle play">${I.shuffle.replace(/18/g, '28')}</button>${likeAllBtn('artist:' + a.id, ts)}<button class="pill" data-action="radioArtist" data-id="${esc(a.id)}">Radio</button></div>
  <div class="page" style="padding-top:0"><div class="sec-head"><h2>Discography</h2></div><div class="shelf">${albums.map(albumCard).join('')}</div><div class="sec-head"><h2>All songs</h2>${sortBtn('artist', 'tracks')}</div></div>
  ${trackTable(ts, 'artist:' + a.id, { sortScope: 'artist' })}`;
}
function playlistView(p) {
  if (!p) return musicHome();
  const ts0 = p.tracks.map((x) => L.tMap.get(x)).filter(Boolean);
  const first = ts0[0];
  const ts = sortList('pl:' + p.id, ts0, 'tracks');
  return `${backBtn()}${heroM({ kind: 'Playlist', title: p.name, sub: `${ts.length} songs${ts.length ? ', ' + totalDur(ts) : ''}`, art: first ? trackArt(first) : `<div class="art" style="${gradFor(p.id)}">${I.bigNote}</div>`, color: colorFor(p.id) })}
  <div class="actions">${ts.length ? `<button class="fab big" data-action="playPlaylist" data-id="${p.id}">${I.playL}</button><button class="ghost" data-action="shuffleList" data-list="pl:${p.id}" title="Shuffle play">${I.shuffle.replace(/18/g, '28')}</button>${likeAllBtn('pl:' + p.id, ts)}` : ''}<button class="pill" data-action="renamePlaylist" data-id="${p.id}">Rename</button><button class="pill" data-action="deletePlaylist" data-id="${p.id}">Delete</button>${ts.length > 1 ? sortBtn('pl:' + p.id, 'tracks') : ''}</div>
  ${ts.length ? trackTable(ts, 'pl:' + p.id, { playlist: p.id, sortScope: 'pl:' + p.id }) : `<div class="empty" style="padding-top:30px"><p>This playlist is empty. Use the <b>···</b> menu on any song to add it here.</p></div>`}`;
}
/* Listening history (1.48): every song played, newest first, by day. S.history: [[path, played ms], ...] oldest first. */
const HIST_MAX = 5000;
function histSeed(o = S) { // the first time: one entry per song from the play counts' "last played"
  if (Array.isArray(o.history)) return;
  o.history = Object.entries(o.plays || {}).filter(([, x]) => x && x[1]).sort((a, b) => a[1][1] - b[1][1]).slice(-1000).map(([p, x]) => [p, x[1]]);
}
function histDay(ms) {
  const d = new Date(ms), t = new Date(); t.setHours(0, 0, 0, 0);
  const days = Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  if (days === 0) return 'Today'; if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
}
function historyView() {
  histSeed();
  const ents = [];
  for (let i = S.history.length - 1; i >= 0 && ents.length < 1500; i--) { const [p, at] = S.history[i]; const t = L.tMap.get(p); if (t) ents.push({ t, at }); }
  const days = ents.map((e) => histDay(e.at));
  const n = ents.length;
  return `${backBtn()}${heroM({ kind: 'History', title: 'Listening history', sub: n ? `${n.toLocaleString()} ${n === 1 ? 'play' : 'plays'}` : 'Nothing yet', art: `<div class="art" style="background:linear-gradient(135deg,#1f2a44,#e0823a);color:#fff">${I.clock.replace(/16/g, '72')}</div>`, color: '#1f2a44' })}
  <div class="actions">${n ? `<button class="fab big" data-action="playRow" data-list="history" data-idx="0">${I.playL}</button><button class="pill" data-action="clearHistory">Clear history</button>` : ''}</div>
  ${n ? trackTable(ents.map((e) => e.t), 'history', { noHead: true, dayOf: (i) => days[i], timeOf: (i) => new Date(ents[i].at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) }) : `<div class="empty" style="padding-top:30px"><p>Songs you listen to will show up here, newest first.</p></div>`}`;
}
function likedView() {
  const ts = sortList('liked', S.liked.map((x) => L.tMap.get(x)).filter(Boolean).reverse(), 'tracks');
  return `${backBtn()}${heroM({ kind: 'Playlist', title: 'Liked Songs', sub: `${ts.length} songs`, art: `<div class="art" style="background:linear-gradient(135deg,#4b2bd8,#a6d8c8);color:#fff">${I.heartF.replace(/18/g, '72')}</div>`, color: '#4b2bd8' })}
  <div class="actions">${ts.length ? `<button class="fab big" data-action="playLiked">${I.playL}</button><button class="ghost" data-action="shuffleList" data-list="liked" title="Shuffle play">${I.shuffle.replace(/18/g, '28')}</button>${ts.length > 1 ? sortBtn('liked', 'tracks') : ''}` : ''}</div>
  ${ts.length ? trackTable(ts, 'liked', { sortScope: 'liked' }) : `<div class="empty" style="padding-top:30px"><p>Songs you like will appear here. Tap the heart next to any song.</p></div>`}`;
}
function musicSearch(q) {
  const ts = sFind(q, vTracks(), (t) => [t.title, t.artist, t.album], 60);
  const ar = sFind(q, [...L.artists.values()], (a) => [a.name], 12);
  const al = sFind(q, [...L.albums.values()], (a) => [a.name, a.artist], 12);
  if (!ts.length && !ar.length && !al.length) return `<div class="empty"><h2>No results for “${esc(q)}”</h2><p>Check the spelling, or try fewer words.</p></div>`;
  return `<div class="page" style="padding-bottom:0">
    ${ar.length ? `<div class="sec-head"><h2>Artists</h2></div><div class="shelf">${ar.map(artistCard).join('')}</div>` : ''}
    ${al.length ? `<div class="sec-head"><h2>Albums</h2></div><div class="shelf">${al.map(albumCard).join('')}</div>` : ''}
    ${ts.length ? `<div class="sec-head"><h2>Songs</h2></div>` : ''}</div>${ts.length ? trackTable(ts, 'search') : ''}`;
}

/* ---------- Video views ---------- */
const prog = (p) => S.vprog[p];
const pct = (p) => { const x = prog(p); return x && x.d ? Math.min(100, (x.t / x.d) * 100) : 0; };
function isWatched(p) { const x = prog(p); return x && (x.done || (x.d && x.t / x.d > 0.93)); }
function nextEpisode(show) {
  const eps = show.episodes;
  let last = -1, lastAt = 0;
  eps.forEach((e, i) => { const x = prog(e.path); if (x && x.at > lastAt) { lastAt = x.at; last = i; } });
  if (last === -1) return { ep: eps[0], resume: false };
  const e = eps[last];
  if (!isWatched(e.path)) return { ep: e, resume: true };
  return { ep: eps[last + 1] || eps[0], resume: false };
}
const showThumb = (s) => s.poster || (s.episodes.find((e) => e.thumb) || {}).thumb || null;
function tileImg(src, key, label) {
  return src ? `<img loading="lazy" src="${mediaUrl(src)}" alt="" data-rm>` : `<div class="gen" style="${gradFor(key)}">${esc(label)}</div>`;
}
// A poster in a wide tile is shown whole, over a blurred copy of itself.
function tileArt(p, key, label) {
  if (!p.tile && p.tall) return `<i class="tblur" style="background-image:url('${mediaUrl(p.tall)}')"></i><img class="fit" loading="lazy" src="${mediaUrl(p.tall)}" alt="">`;
  return tileImg(p.tile || p.frame, key, label);
}
function videoTile(item, opts = {}) {
  // item: {kind:'show'|'movie'|'episode'}
  if (item.kind === 'show') {
    const s = item.show;
    const n = nextEpisode(s);
    const bar = opts.progress && n.ep ? pct(n.ep.path) : 0;
    return `<button class="tile ${bar ? 'has-bar' : ''}" data-action="openShow" data-id="${esc(s.id)}">${tileArt(showPics(s), s.id, s.title)}<div class="play-o"><span>${I.play}</span></div>
      ${(Date.now() - s.mtime) < 14 * 864e5 ? '<span class="badge">New episodes</span>' : ''}
      <div class="cap">${esc(s.title)}<small>${opts.progress && n.ep ? esc(n.ep.label) : `${s.seasons.size} season${s.seasons.size > 1 ? 's' : ''} · ${s.episodes.length} episodes`}</small></div>${bar ? `<div class="bar"><i style="width:${bar}%"></i></div>` : ''}</button>`;
  }
  const v = item.video;
  const bar = opts.progress ? pct(v.path) : 0;
  const isEp = v.type === 'episode';
  return `<button class="tile ${bar ? 'has-bar' : ''}" data-action="${isEp ? 'openShow' : 'openMovie'}" data-id="${esc(isEp ? v.showId : v.id)}" ${opts.direct ? `data-play="${esc(v.path)}"` : ''}>${tileArt(isEp ? { frame: v.thumb || v.poster } : moviePics(v), v.path, v.title)}<div class="play-o"><span>${I.play}</span></div>${isEp && opts.direct ? `<span class="tile-eps" role="button" tabindex="0" data-action="showEps" data-id="${esc(v.showId)}" data-season="${esc(String(v.season || ''))}" title="See all episodes">Episodes ${I.chevR.replace(/26/g, '14')}</span>` : ''}
    <div class="cap">${esc(v.title)}<small>${isEp ? esc(v.label) : [v.year, v.duration ? fmtLong(v.duration) : ''].filter(Boolean).join(' · ') || '&nbsp;'}</small></div>${bar ? `<div class="bar"><i style="width:${bar}%"></i></div>` : ''}</button>`;
}
function vRow(title, tiles, posters) {
  if (!tiles.length) return '';
  return `<section class="v-row"><h2>${esc(title)}</h2><div class="v-track-wrap"><button class="v-arrow l" data-action="vscroll" data-dir="-1" aria-label="Scroll left">${I.chevL}</button><div class="v-track ${posters ? 'posters' : ''}">${tiles.join('')}</div><button class="v-arrow r" data-action="vscroll" data-dir="1" aria-label="Scroll right">${I.chevR}</button></div></section>`;
}
function continueItems() {
  const entries = Object.entries(S.vprog).filter(([p, x]) => L.vMap.has(p) && inView(L.vMap.get(p)) && x.t > 20 && !isWatched(p)).sort((a, b) => b[1].at - a[1].at);
  const seenShow = new Set(), out = [];
  for (const [p] of entries) {
    const v = L.vMap.get(p);
    if (v.type === 'episode') { if (seenShow.has(v.showId)) continue; seenShow.add(v.showId); }
    out.push({ kind: 'video', video: v });
  }
  // shows where last ep finished and a next one exists
  return out.slice(0, 20);
}
let heroPick = null;
function videoView() {
  if (!vVideos().length) return noLibrary('video');
  const v = vview.name;
  const shows = [...L.shows.values()];
  const movies = L.movies;
  if (v === 'shows') return `<div class="v-rows flat"><div class="v-title-row"><h1 class="v-page-title">TV Shows</h1>${shows.length > 1 ? sortBtn('shows', 'shows') : ''}</div><div class="v-grid">${sortList('shows', shows, 'shows').map((s) => videoTile({ kind: 'show', show: s })).join('') || '<p style="color:var(--text-2)">No TV episodes found. Episodes named like “Show S01E02” are grouped here automatically.</p>'}</div></div>`;
  if (v === 'movies') return `<div class="v-rows flat"><div class="v-title-row"><h1 class="v-page-title">Movies</h1>${movies.length > 1 ? `<button class="btn dark" data-action="shuffleMovies">${I.shuffle.replace(/18/g, '22')} Shuffle movies</button>` : ''}${movies.length > 1 ? sortBtn('movies', 'movies') : ''}</div><div class="v-grid">${sortList('movies', movies, 'movies').map((m) => videoTile({ kind: 'video', video: m })).join('') || '<p style="color:var(--text-2)">No movies found.</p>'}</div></div>`;
  if (v === 'mylist') {
    const items = S.mylist.map((id) => (L.shows.has(id) ? { kind: 'show', show: L.shows.get(id) } : L.vMap.get(id.replace(/^movie:/, '')) ? { kind: 'video', video: L.vMap.get(id.replace(/^movie:/, '')) } : null)).filter(Boolean);
    return `<div class="v-rows flat"><h1 class="v-page-title">My List</h1>${items.length ? `<div class="v-grid">${items.map((i) => videoTile(i)).join('')}</div>` : '<p style="color:var(--text-2);margin:0 4%">Add shows and movies to your list with the + button on their page.</p>'}</div>`;
  }
  if (v === 'folders') {
    const groups = new Map();
    for (const x of vVideos()) { const k = x.dir; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
    const rows = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, vs]) => vRow(baseName(d) || d, vs.sort((a, b) => a.name.localeCompare(b.name)).map((x) => videoTile({ kind: 'video', video: x }, { progress: true, direct: true }))));
    return `<div class="v-rows flat"><h1 class="v-page-title">Folders</h1>${rows.join('')}</div>`;
  }
  // Home
  const cont = continueItems();
  if (!heroPick || !(L.shows.has(heroPick) || L.vMap.has(heroPick))) {
    const cands = [...shows.filter((s) => showBanner(s) || showPics(s).tall).map((s) => s.id), ...movies.filter((m) => m.thumb || m.poster || moviePics(m).tall).map((m) => m.path)];
    const all = cands.length ? cands : [...shows.map((s) => s.id), ...movies.map((m) => m.path)];
    heroPick = all[Math.floor(Math.random() * all.length)];
  }
  const hero = heroHTML(heroPick);
  const recent = [...vVideos()].sort((a, b) => b.mtime - a.mtime);
  const recentTiles = []; const seen = new Set();
  for (const x of recent) { if (recentTiles.length >= 18) break; const k = x.type === 'episode' ? x.showId : x.path; if (seen.has(k)) continue; seen.add(k); recentTiles.push(x.type === 'episode' ? videoTile({ kind: 'show', show: L.shows.get(x.showId) }) : videoTile({ kind: 'video', video: x })); }
  const groups = new Map();
  for (const m of movies) if (m.group) { if (!groups.has(m.group)) groups.set(m.group, []); groups.get(m.group).push(m); }
  const groupRows = [...groups.entries()].filter(([, ms]) => ms.length >= 2 && ms.length < movies.length).map(([g, ms]) => vRow(cleanName(g), ms.map((m) => videoTile({ kind: 'video', video: m }))));
  const listItems = S.mylist.map((id) => (L.shows.has(id) ? { kind: 'show', show: L.shows.get(id) } : L.vMap.get(id.replace(/^movie:/, '')) ? { kind: 'video', video: L.vMap.get(id.replace(/^movie:/, '')) } : null)).filter(Boolean);
  return `${hero}<div class="v-rows">
    ${vRow('Continue Watching', cont.map((c) => videoTile(c, { progress: true, direct: true })))}
    ${vRow('My List', listItems.map((i) => videoTile(i)))}
    ${vRow('Recently Added', recentTiles)}
    ${vRow('TV Shows', shows.sort((a, b) => b.mtime - a.mtime).map((s) => videoTile({ kind: 'show', show: s })))}
    ${vRow('Movies', shuffleSeeded(movies).map((m) => videoTile({ kind: 'video', video: m })))}
    ${groupRows.join('')}
  </div>`;
}
let seed = Math.random();
function shuffleSeeded(arr) { return [...arr].sort((a, b) => (hashStr(a.path + seed) % 1000) - (hashStr(b.path + seed) % 1000)); }
function heroHTML(id) {
  let title, desc, img, playAttr, infoAttr, tag, tall = null;
  if (L.shows.has(id)) {
    const s = L.shows.get(id); const n = nextEpisode(s);
    const p = showPics(s); title = s.title; tall = p.wide ? null : p.tall; img = p.wide || (tall ? null : p.frame); tag = 'Series';
    desc = `${s.seasons.size} season${s.seasons.size > 1 ? 's' : ''} · ${s.episodes.length} episodes${n.resume ? ` · Resume ${n.ep.label}` : n.ep ? ` · Up next: ${n.ep.label}` : ''}`;
    const tvi = TV.get(s.id); if (tvi && tvi.ok && tvi.summary) desc = tvi.summary.length > 220 ? tvi.summary.slice(0, 217).replace(/\s+\S*$/, '') + '…' : tvi.summary;
    playAttr = `data-action="playShow" data-id="${esc(s.id)}"`; infoAttr = `data-action="openShow" data-id="${esc(s.id)}"`;
  } else {
    const m = L.vMap.get(id); if (!m) return '';
    const p = moviePics(m); title = m.title; tall = p.tall; img = tall ? null : p.frame; tag = m.type === 'episode' ? 'Episode' : 'Film';
    desc = [m.year, m.duration ? fmtLong(m.duration) : '', pct(m.path) > 1 ? `${Math.round(pct(m.path))}% watched` : ''].filter(Boolean).join(' · ') || baseName(m.dir);
    playAttr = `data-action="playVideo" data-path="${esc(m.path)}"`; infoAttr = `data-action="openMovie" data-id="${esc(m.id)}"`;
  }
  return `<section class="v-hero ${tall ? 'tall' : ''}"><div class="bg" style="${img || tall ? `background-image:url('${mediaUrl(img || tall)}')` : gradFor(id)}"></div>${tall ? `<img class="hero-poster" src="${mediaUrl(tall)}" alt="">` : ''}
    <div class="v-hero-copy"><div class="tag">${tag}</div><h1>${esc(title)}</h1><p>${esc(desc)}</p>
    <div class="btns"><button class="btn" ${playAttr}>${I.playL} Play</button><button class="btn dark" ${infoAttr}>${I.info} More Info</button></div></div></section>`;
}
function videoSearch(q) {
  const shows = sFind(q, [...L.shows.values()], (s) => [s.title], 40);
  const vids = sFind(q, vVideos().filter((v) => v.type === 'movie' || (v.type === 'episode' && !shows.find((s) => s.id === v.showId))), (v) => (v.type === 'movie' ? [v.title, v.year || ''] : [v.epTitle || '', v.name, v.show]), 80);
  const tiles = [...shows.map((s) => videoTile({ kind: 'show', show: s })), ...vids.slice(0, 80).map((v) => videoTile({ kind: 'video', video: v }, { direct: v.type === 'episode' }))];
  return `<div class="v-rows flat"><h1 class="v-page-title">Results for “${esc(q)}”</h1>${tiles.length ? `<div class="v-grid">${tiles.join('')}</div>` : '<p style="color:var(--text-2);margin:0 4%">Nothing matched. Try a different title.</p>'}</div>`;
}
function setupTracks() { /* arrows handled by delegation */ }

/* ---------- Video detail modals ---------- */
let detailState = null;
function openShowDetail(id, season) {
  const s = L.shows.get(id); if (!s) return;
  const n = nextEpisode(s);
  detailState = { type: 'show', id, season: season ?? (n.ep ? n.ep.season : [...s.seasons.keys()].sort((a, b) => a - b)[0]) };
  renderDetail();
}
function openMovieDetail(id) { detailState = { type: 'movie', id }; renderDetail(); }
function refreshDetail() { if (detailState) { const sc = $('.scrim'); const st = sc ? sc.scrollTop : 0; renderDetail(); if ($('.scrim')) $('.scrim').scrollTop = st; } }
function renderDetail() {
  const d = detailState; let html = '';
  if (d.type === 'show') {
    const s = L.shows.get(d.id); if (!s) return closeOverlay();
    const n = nextEpisode(s);
    const seasons = [...s.seasons.keys()].sort((a, b) => a - b);
    const eps = s.seasons.get(d.season) || [];
    const inList = S.mylist.includes(s.id);
    const tv = TV.get(s.id);
    html = `<div class="detail" role="dialog" aria-label="${esc(s.title)}"><div class="detail-hero" style="${showBanner(s) ? `background-image:url('${mediaUrl(showBanner(s))}')` : gradFor(s.id)}">
      <button class="close" data-action="closeOverlay" aria-label="Close">${I.close}</button>
      <div class="copy"><h1>${esc(s.title)}</h1><div class="btns"><button class="btn" data-action="playShow" data-id="${esc(s.id)}">${I.playL} ${n.resume ? 'Resume' : 'Play'}</button><button class="btn dark" data-action="shuffleShow" data-id="${esc(s.id)}" title="Play random episodes">${I.shuffle.replace(/18/g, '22')} Shuffle</button><button class="circle" data-action="toggleList" data-id="${esc(s.id)}" title="${inList ? 'Remove from My List' : 'Add to My List'}">${inList ? I.check : I.plus}</button></div></div></div>
      <div class="detail-body"><div class="detail-meta"><span class="hl">${n.ep ? (n.resume ? 'Continue ' : 'Up next ') + esc(n.ep.label) : ''}</span>${tv && tv.ok && tv.premiered ? `<span>${tv.premiered.slice(0, 4)}</span>` : ''}<span>${seasons.length} season${seasons.length > 1 ? 's' : ''}</span><span>${s.episodes.length} episodes</span>${tv && tv.ok && tv.network ? `<span>${esc(tv.network)}</span>` : ''}</div>
      ${tv && tv.ok ? `<div class="show-info">${tv.summary ? `<p>${esc(tv.summary)}</p>` : ''}${tv.genres && tv.genres.length ? `<div class="genres">${tv.genres.map((g) => `<span>${esc(g)}</span>`).join('')}</div>` : ''}</div>` : ''}
      ${S.tvOnline !== false ? `<div class="tv-src">${tv && tv.ok ? `Episode info and artwork from TVmaze: <b>${esc(tv.name)}</b>${tv.premiered ? ` (${tv.premiered.slice(0, 4)})` : ''}` : tv ? 'No online episode info found for this show.' : 'Looking up episode info…'} <button class="link" data-action="tvFix" data-id="${esc(s.id)}">${tv && tv.ok ? 'Wrong show?' : 'Search manually'}</button><button class="link" data-action="assignEp" data-paths="${esc(JSON.stringify(s.episodes.map((e) => e.path)))}">Fix episode numbers</button></div>` : ''}
      <div class="ep-head"><h3>Episodes</h3>${seasons.length > 1 ? `<select class="select" data-change="season">${seasons.map((x) => `<option value="${x}" ${x === d.season ? 'selected' : ''}>Season ${x}</option>`).join('')}</select>` : `<span style="color:#bcbbc1">Season ${d.season}</span>`}</div>
      ${eps.map((e, i) => `<button class="ep ${n.ep === e ? 'cur' : ''}" data-action="playVideo" data-path="${esc(e.path)}"><span class="num">${e.episode != null ? e.episode + (e.part || '') : i + 1}</span><div class="thumb">${e.thumb ? `<img loading="lazy" src="${mediaUrl(e.thumb)}" alt="">` : `<div style="position:absolute;inset:0;${gradFor(e.path)}"></div>`}${pct(e.path) > 1 ? `<div class="bar"><i style="width:${pct(e.path)}%"></i></div>` : ''}</div><div><b>${esc(epName(e) || 'Episode ' + (e.episode ?? i + 1))}<small>${e.duration ? fmtLong(e.duration) : ''}${isWatched(e.path) ? ' · Watched' : ''}</small></b>${(e.tvDesc || e.metaDesc) ? `<span class="ep-desc">${esc(e.tvDesc || e.metaDesc)}</span>` : ''}</div></button>`).join('')}
      </div></div>`;
  } else {
    const m = L.vMap.get(d.id.replace(/^movie:/, '')); if (!m) return closeOverlay();
    const inList = S.mylist.includes(m.id);
    const on = m.online;
    const p = pct(m.path);
    html = `<div class="detail" role="dialog" aria-label="${esc(m.title)}"><div class="detail-hero" style="${m.thumb || m.poster ? `background-image:url('${mediaUrl(m.thumb || m.poster)}')` : gradFor(m.path)}">
      <button class="close" data-action="closeOverlay" aria-label="Close">${I.close}</button>
      <div class="copy"><h1>${esc(m.title)}</h1><div class="btns"><button class="btn" data-action="playVideo" data-path="${esc(m.path)}">${I.playL} ${p > 1 && !isWatched(m.path) ? 'Resume' : 'Play'}</button>${p > 1 ? `<button class="btn dark" data-action="playVideo" data-path="${esc(m.path)}" data-restart="1">Start over</button>` : ''}<button class="circle" data-action="toggleList" data-id="${esc(m.id)}" title="${inList ? 'Remove from My List' : 'Add to My List'}">${inList ? I.check : I.plus}</button></div></div></div>
      <div class="detail-body"><div class="detail-meta">${m.year ? `<span class="hl">${m.year}</span>` : ''}${m.duration ? `<span>${fmtLong(m.duration)}</span>` : ''}${on && on.director ? `<span>Directed by ${esc(on.director)}</span>` : ''}<span>${(m.size / 1073741824).toFixed(2)} GB</span>${p > 1 ? `<span>${Math.round(p)}% watched</span>` : ''}</div>
      ${on ? `<div class="show-info movie-info">${moviePics(m).tall ? `<img class="poster" src="${mediaUrl(moviePics(m).tall)}" alt="">` : ''}<div>${on.tagline ? `<div class="tagline">${esc(on.tagline)}</div>` : ''}${on.summary ? `<p>${esc(on.summary)}</p>` : ''}</div></div>` : ''}
      <div class="tv-src">${S.tvOnline === false ? '' : on ? `Movie info from Wikipedia: <b>${esc(on.key)}</b>` : MV.has(m.path) ? 'No online info found for this movie.' : 'Looking up movie info…'}${S.tvOnline === false ? '' : `<button class="link" data-action="movieFix" data-path="${esc(m.path)}">${on ? 'Wrong movie?' : 'Search manually'}</button>`}<button class="link" data-action="assignEp" data-paths="${esc(JSON.stringify([m.path]))}">This is a TV episode</button></div>
      ${m.owner ? `<p style="color:#bcbbc1;margin:0 0 14px">Shared by ${esc(m.ownerName || 'a friend')}</p>` : `<p style="color:#bcbbc1;word-break:break-all;margin:0 0 14px">${esc(m.path)}</p><button class="pill" data-action="reveal" data-path="${esc(m.path)}">Show in folder</button>`}</div></div>`;
  }
  showOverlay(`<div class="scrim" data-action="scrimClose">${html}</div>`);
}
function showOverlay(html) { $('#overlay').innerHTML = html; }
function closeOverlay() { $('#overlay').innerHTML = ''; detailState = null; }

/* ---------- Music playback ---------- */
// Local songs play through the gapless player (gapless.js): the next song starts on the exact sample the last one ends
// url -> song, rebuilt when the library changes (a big library made every lookup slow)
let tbuList = null, tbuMap = null;
const trackByUrl = (u) => {
  const c = typeof curTrack === 'function' ? curTrack() : null; if (c && !c.remote && mediaUrl(c.path) === u) return c;
  if (tbuList !== L.tracks) { tbuList = L.tracks; tbuMap = new Map(); for (const t of L.tracks) if (!t.remote) tbuMap.set(mediaUrl(t.path), t); }
  return tbuMap.get(u) || null;
};
const audio = HSGapless($('#audio'), {
  direct: (u) => { const t = trackByUrl(u); return !t || !!t.owner; }, // a friend's song streams as it plays rather than downloading first
  durOf: (u) => { const t = trackByUrl(u); return t && t.duration ? t.duration : null; },
  next: () => gaplessNext(),
  read: (u) => { const t = trackByUrl(u); return t && !t.owner && !t.remote && hs.readMedia ? hs.readMedia(t.path).catch(() => null) : null; },
  why: () => gaplessWhy(),
  onBoundary: (u, when) => { if (u == null) { LN.gainAt(null, when); return; } const t = trackByUrl(u); if (t) LN.gainAt(t, when); },
});
// Why nothing is lined up after this song (for the playback report)
function gaplessWhy() {
  if (S.gapless === false) return 'gapless is off'; if (MIX.on) return 'mixed playlist'; if (typeof TD !== 'undefined' && TD.active) return 'TIDAL is active';
  if (typeof SC !== 'undefined' && SC.active) return 'SoundCloud is active'; if (vp) return 'a video is open';
  const p = userQueue.length ? userQueue[0] : queue[qi + 1]; const t = p && L.tMap.get(p);
  return !p ? 'end of the queue' : !t ? 'next song not in the library' : t.remote ? 'next song is ' + t.remote : t.owner ? 'next song is a friend\u2019s' : 'unknown';
}
// What plays after the current song, when that is a local file (null: no gapless start, Homestage simply moves on)
function gaplessNext() {
  if (S.gapless === false || MIX.on || (typeof TD !== 'undefined' && TD.active) || (typeof SC !== 'undefined' && SC.active) || vp) return null;
  let p = null;
  if (S.repeat === 'one') p = queue[qi];
  else if (userQueue.length) p = userQueue[0];
  else if (qi + 1 < queue.length) p = queue[qi + 1];
  else if (S.repeat === 'all' && queue.length > 1 && !S.shuffle) p = queue[0];
  const t = p && L.tMap.get(p);
  return t && !t.remote && !t.owner ? mediaUrl(t.path) : null;
}
audio.crossOrigin = 'anonymous'; // lets loudness equalization read local audio (media:// sends CORS headers)
let queue = [], qi = -1, origQueue = null, ctxLabel = null, userQueue = [];
audio.volume = S.volume;
function curTrack() { return qi >= 0 ? L.tMap.get(queue[qi]) : null; }
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// opts.all: a Play button for the whole list (rather than a click on one song). opts.shuffle: turn shuffle on or off first.
function playList(paths, start = 0, opts = {}) {
  start = paths.slice(0, start).filter((p) => L.tMap.has(p)).length; // where the chosen song lands once missing files are dropped
  paths = paths.filter((p) => L.tMap.has(p));
  if (!paths.length) return;
  start = Math.min(start, paths.length - 1);
  origQueue = [...paths];
  if (opts.shuffle !== undefined) S.shuffle = opts.shuffle;
  if (S.shuffle) {
    // With shuffle on, a Play button starts anywhere in the list; a click on a song starts with that song.
    const fi = opts.all || opts.shuffle ? Math.floor(Math.random() * paths.length) : start;
    queue = [paths[fi], ...shuffleArr(paths.filter((_, i) => i !== fi))]; qi = 0;
  } else { queue = [...paths]; qi = start; }
  if (opts.recent) { S.recent.unshift({ ...opts.recent, at: Date.now() }); S.recent = S.recent.slice(0, 40); }
  startTrack();
}
// What is remembered for the next start: the queue as it plays and, while shuffle is on, the list's own order too
const lastState = () => ({ queue: queue.slice(0, 1000), qi, t: 0, orig: S.shuffle && origQueue ? origQueue.slice(0, 1000) : undefined });
// startWait: a song is loaded and starts the moment its level is known (loudness equalization, first play of a file)
let startSeq = 0, startWait = false;
// How long each song took to sound after it was started (playback report)
const PBT = { at: 0, path: null, title: null };
audio.addEventListener('playing', () => { if (!PBT.at) return; const ms = Math.round(performance.now() - PBT.at); PBT.at = 0; audio.hsNote && audio.hsNote(`sounding ${ms} ms after start: ${PBT.title}${startWait ? ' (waited for its level)' : ''}`); });
// Settings > Playback > Save playback report: what the player did lately, to find out why songs don't run into each other
async function playReport() {
  const ext = {}; let noDur = 0, long = 0;
  for (const t of L.tracks) { if (t.remote || t.owner) continue; const e = (t.path.match(/\.[^.\\/]+$/) || [''])[0].toLowerCase(); ext[e] = (ext[e] || 0) + 1; if (!t.duration) noDur++; else if (t.duration > 900) long++; }
  const c = curTrack();
  const extra = { settings: { loudness: S.loudness, gapless: S.gapless !== false, shuffle: !!S.shuffle, repeat: S.repeat, autoplay: S.autoplay }, library: { songs: L.tracks.length, types: ext, noLength: noDur, over15min: long },
    queue: { length: queue.length, at: qi, waiting: userQueue.length }, current: c ? { file: c.path, length: c.duration || null, owner: c.owner || null } : null,
    player: audio.hsInfo ? audio.hsInfo() : null, why: gaplessWhy(), tidal: typeof TD !== 'undefined' ? !!TD.active : null, soundcloud: typeof SC !== 'undefined' ? !!SC.active : null, mix: !!MIX.on, loudness: LN.info(), hidden: document.visibilityState };
  const r = await hs.playReport({ extra, log: audio.hsLog ? audio.hsLog() : [] });
  toast(r && r.ok ? 'Saved to your Downloads folder: Homestage-Playback-report.txt' : 'Couldn\u2019t save the report.', 6000);
}
function startTrack(resumeAt) {
  const t = curTrack(); if (!t) return;
  if (!t.remote) { PBT.at = performance.now(); PBT.path = t.path; PBT.title = t.title; }
  if (hs.web && t.remote) { toast('Songs from TIDAL and SoundCloud play in Homestage on your computer, not in Chrome.', 5000); const k = queue.findIndex((p, i) => i > qi && L.tMap.has(p) && !L.tMap.get(p).remote); if (k > qi) { qi = k; startTrack(); } else renderPlayer(); return; }
  const my = ++startSeq; startWait = false;
  stopVideoIfAny();
  if (t.remote) { S.last = lastState(); save(); mixStart(t); renderQueue(); refreshRows(); return; }
  MIX.on = false;
  audio.src = mediaUrl(t.path);
  if (resumeAt) audio.currentTime = resumeAt;
  const wait = LN.prepare(t);
  if (wait) {
    startWait = true;
    // TIDAL and SoundCloud stop now rather than when the song sounds (their "play" listeners would do it a moment later)
    if (TD.active || tdPlaying()) { tdPauseIfPlaying(); TD.active = false; }
    if (SC.active || scPlaying()) { scPauseIfPlaying(); SC.active = false; }
    wait.then(() => {
      if (my !== startSeq || !startWait) return;
      startWait = false;
      if (TD.active || SC.active || vp) { renderPlayer(); return; } // something else was started in the meantime
      audio.play().catch(() => {});
    });
  } else audio.play().catch(() => {});
  LN.ahead();
  S.last = lastState();
  save();
  updateMediaSession(t);
  renderPlayer(); renderQueue(); refreshRows();
}
function togglePlay() {
  if (TD.active) { tdToggle(); return; }
  if (SC.active) { scToggle(); return; }
  if (!curTrack()) { if (vTracks().length) playList(vTracks().map((t) => t.path), 0, { shuffle: true }); return; }
  if (!audio.src) { startTrack(S.last && S.last.t); return; }
  if (startWait) { startWait = false; renderPlayer(); refreshRows(); return; } // paused before it began
  audio.paused ? audio.play() : audio.pause();
}
function nextTrack(auto) {
  MIX.back = 0;
  if (userQueue.length) { const p = userQueue.shift(); queue.splice(qi + 1, 0, p); }
  if (auto && S.repeat === 'one') { if (curTrack() && curTrack().remote) { startTrack(); return; } audio.currentTime = 0; audio.play(); return; }
  if (qi + 1 < queue.length) { qi++; startTrack(); }
  else if (S.repeat === 'all' && queue.length) {
    // Round again. With shuffle on that is a new random order, not the same one, and not the song that just played first.
    if (S.shuffle && queue.length > 2) { const last = queue[qi]; shuffleArr(queue); if (queue[0] === last) { const j = 1 + Math.floor(Math.random() * (queue.length - 1)); [queue[0], queue[j]] = [queue[j], queue[0]]; } }
    qi = 0; startTrack();
  }
  else { if (MIX.on) { mixEnd(); return; } if (auto && typeof radioContinue === 'function' && radioContinue()) return; audio.pause(); audio.currentTime = 0; renderPlayer(); refreshRows(); }
}
function prevTrack() {
  if (MIX.on) { if (mixElapsed() > 3 || qi <= 0) { mixSeek0(); return; } MIX.back = Date.now(); qi--; startTrack(); return; }
  if (audio.currentTime > 3 || qi <= 0) { audio.currentTime = 0; return; }
  MIX.back = Date.now(); qi--; startTrack();
}
function toggleShuffle() {
  S.shuffle = !S.shuffle;
  const cur = queue[qi];
  if (S.shuffle) queue = [...queue.slice(0, qi + 1), ...shuffleArr(queue.slice(qi + 1))]; // what is still to come, in random order
  else if (origQueue && qi >= 0) {
    // Back to the list's own order, carrying on from the song that is playing
    let i = origQueue.indexOf(cur);
    if (i >= 0) { queue = [...origQueue]; qi = i; }
    else {
      // The current song was added to the queue by hand: put it after the last song of the list that was played
      for (let j = qi - 1; j >= 0 && i < 0; j--) i = origQueue.indexOf(queue[j]);
      queue = [...origQueue.slice(0, i + 1), cur, ...origQueue.slice(i + 1)]; qi = i + 1;
    }
  }
  if (S.last && qi >= 0) { const t = S.last.t; S.last = lastState(); S.last.t = t; }
  save(); renderPlayer(); renderQueue();
}
function cycleRepeat() { S.repeat = S.repeat === 'off' ? 'all' : S.repeat === 'all' ? 'one' : 'off'; save(); renderPlayer(); }
// Like (or unlike) a whole album, artist, playlist or song list at once
function likeAllBtn(list, ts) {
  const all = ts.length && ts.every((t) => S.liked.includes(t.path));
  return `<button class="ghost likeall ${all ? 'on' : ''}" data-action="likeAll" data-list="${esc(list)}" title="${all ? 'Remove all from Liked Songs' : 'Like all songs'}" aria-label="${all ? 'Remove all from Liked Songs' : 'Like all songs'}">${(all ? I.heartF : I.heart).replace(/18/g, '28')}</button>`;
}
function likeAll(paths) {
  paths = paths.filter((p) => L.tMap.has(p)); if (!paths.length) return;
  const all = paths.every((p) => S.liked.includes(p));
  if (all) { const rm = new Set(paths); S.liked = S.liked.filter((p) => !rm.has(p)); toast(paths.length === 1 ? 'Removed from Liked Songs' : `Removed ${paths.length} songs from Liked Songs`); }
  else { const add = paths.filter((p) => !S.liked.includes(p)); S.liked.push(...add); toast(add.length === 1 ? 'Added to Liked Songs' : `Added ${add.length} songs to Liked Songs`); }
  save(); renderSidebar(); renderMain();
}
function toggleLike(p) {
  const i = S.liked.indexOf(p);
  if (i >= 0) { S.liked.splice(i, 1); toast('Removed from Liked Songs'); } else { S.liked.push(p); toast('Added to Liked Songs'); }
  save(); renderPlayer(); renderSidebar();
  if (mview.name === 'liked') renderMain(); else $$(`.t-like[data-path="${CSS.escape(p)}"]`).forEach((b) => { const on = S.liked.includes(p); b.classList.toggle('on', on); b.innerHTML = on ? I.heartF : I.heart; });
}
function refreshRows() {
  if (S.mode !== 'music') return;
  const cur = curTrack();
  $$('.trow:not(.head)').forEach((r) => {
    const p = (lists.get(r.dataset.list) || [])[+r.dataset.idx];
    const on = cur && p === cur.path;
    r.classList.toggle('playing', !!on);
    const n = $('.n', r), b = $('.pbtn', r);
    if (on && hsIsPlaying()) { n.innerHTML = '<span class="eq"><i></i><i></i><i></i></span>'; b.innerHTML = I.pause; }
    else { n.textContent = r.dataset.num; b.innerHTML = I.play; }
  });
}

/* ---------- Play counts (local songs) ----------
   A song counts as one listen after 30 seconds of actual listening, or half of it when it is shorter than a minute.
   S.plays: path -> [count, last played ms]. Albums and artists add up their songs. */
const playsOf = (p) => { const x = S.plays && S.plays[p]; return x ? x[0] : 0; };
const sumPlays = (ts) => ts.reduce((n, t) => n + playsOf(t.path), 0);
const playsTxt = (n) => (n === 1 ? '1 play' : n.toLocaleString() + ' plays');
const LST = { p: null, t: 0, sec: 0, done: false };
function listenTick() {
  if (TD.active || SC.active) return;
  const t = curTrack(); if (!t || t.remote) return;
  const now = audio.currentTime || 0;
  if (LST.p !== t.path) { LST.p = t.path; LST.t = now; LST.sec = 0; LST.done = false; return; }
  const d = now - LST.t; LST.t = now;
  if (audio.paused || d <= 0 || d > 2 || LST.done) return;
  LST.sec += d;
  const dur = audio.duration || t.duration || 0;
  if (LST.sec >= 30 || (dur && dur < 60 && LST.sec >= dur / 2)) {
    LST.done = true;
    addPlays([t.path]);
  }
}
// also called by the main process when the phone reports songs it played (its own copies or ones sent from here)
function addPlays(paths, pr) {
  // pr: the profile a phone plays for (profiles, 1.40); the one in use here when not given
  const S = profData(pr); // eslint-disable-line no-shadow (features.js)
  S.plays = S.plays || {};
  const set = new Set();
  // A daily log (from 1.28) for Listening stats: day -> [plays, seconds], and plays by hour of the day
  S.listenDays = S.listenDays || {}; S.listenHours = S.listenHours || new Array(24).fill(0);
  const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (!Array.isArray(S.history)) histSeed(S);
  for (const p of paths || []) {
    if (typeof p !== 'string' || !p) continue; const x = S.plays[p] || [0, 0]; S.plays[p] = [x[0] + 1, Date.now()]; set.add(p);
    S.history.push([p, Date.now()]); if (S.history.length > HIST_MAX) S.history.splice(0, S.history.length - HIST_MAX);
    const t = L.tMap.get(p), d = S.listenDays[day] || [0, 0]; S.listenDays[day] = [d[0] + 1, d[1] + Math.round((t && t.duration) || 0)]; S.listenHours[now.getHours()]++;
  }
  if (!set.size) return 0;
  if (mview && mview.name === 'history') renderMain();
  if (typeof yearsAddSongs === 'function') yearsAddSongs(S, [...paths].filter((p) => set.has(p)));
  save();
  $$('.trow:not(.head)').forEach((r) => { const p = (lists.get(r.dataset.list) || [])[+r.dataset.idx]; if (set.has(p)) { const c = $('.t-plays', r); if (c) c.textContent = playsOf(p).toLocaleString(); } });
  return set.size;
}
// The phone's song menu (remote.js /api/edit): like, unlike, add to a playlist, or make a new one
function remoteEdit(e) {
  const S = profData(e.pr); // eslint-disable-line no-shadow (features.js)
  const paths = (e.paths || []).filter((p) => L.tMap.has(p));
  let out = { ok: true };
  if (e.op === 'like') { for (const p of paths) if (!S.liked.includes(p)) S.liked.push(p); }
  else if (e.op === 'unlike') S.liked = S.liked.filter((p) => !paths.includes(p));
  else if (e.op === 'addpl') { const pl = S.playlists.find((x) => x.id === e.pl); if (!pl) return { ok: false, error: 'playlist' }; const add = paths.filter((p) => !pl.tracks.includes(p)); pl.tracks.push(...add); out.added = add.length; out.name = pl.name; }
  else if (e.op === 'newpl') { const p = { id: 'pl' + Date.now().toString(36), name: (e.name || '').trim() || `My Playlist #${S.playlists.length + 1}`, tracks: paths.slice(), created: Date.now() }; S.playlists.push(p); out.id = p.id; out.name = p.name; }
  save(); renderSidebar();
  if (S.mode === 'music') { try { renderMain(); } catch {} }
  return out;
}
// a song played again (repeat one, or from the start) can count again
function listenReset() { LST.p = null; }
// While browsing videos the player shrinks to a small floating bar (styles.css, body.mode-video.music-on).
// Its X hides it until the next song; clicking the song goes back to Music.
let miniKey = null;
function renderPlayer() {
  renderPlayer0();
  const t = curTrack();
  const key = TD.active ? 'td:' + ((TD.st && TD.st.title) || '') : SC.active ? 'sc:' + ((SC.st && SC.st.track && SC.st.track.id) || '') : t ? t.path : null;
  if (key !== miniKey) { miniKey = key; document.body.classList.remove('mini-hidden'); }
  document.body.classList.toggle('music-on', !!key);
  const pl = $('#player');
  if (pl && !$('.mini-x', pl)) pl.insertAdjacentHTML('beforeend', `<button class="mini-x" data-action="miniHide" title="Hide" aria-label="Hide player">${I.close.replace(/"20"/g, '"15"')}</button>`);
}
document.addEventListener('click', (e) => {
  if (S.mode !== 'video' || !e.target.closest('#player .np') || e.target.closest('button')) return;
  e.stopPropagation(); e.preventDefault();
  setMode('music');
}, true);
function renderPlayer0() {
  if (TD.active) { $('#player').innerHTML = tidalPlayerHTML(); mixDecorate(); return; }
  if (SC.active) { $('#player').innerHTML = scPlayerHTML(); mixDecorate(); return; }
  const t = curTrack();
  const liked = t && S.liked.includes(t.path);
  const p = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  $('#player').innerHTML = `
    <div class="np">${t ? `${trackArt(t)}<div class="np-text"><b class="link" data-action="go" data-view="album" data-id="${esc(t.albumId)}">${esc(t.title)}</b><span class="link" data-action="go" data-view="artist" data-id="${esc(lc(String(t.artist).split(/\s*(?:;|\/|,| feat\.? | ft\.? | & )\s*/i)[0]))}">${esc(t.artist)}</span></div><button class="ghost ${liked ? 'on' : ''}" data-action="like" data-path="${esc(t.path)}" aria-label="Like" style="margin-left:6px">${liked ? I.heartF : I.heart}</button>` : '<div class="np-text"><span>Nothing playing</span></div>'}</div>
    <div class="ctrl"><div class="ctrl-btns">
      <button class="ghost ${S.shuffle ? 'on' : ''}" data-action="shuffle" title="Shuffle">${I.shuffle}</button>
      <button class="ghost" data-action="prev" title="Previous">${I.prev}</button>
      <button class="play-main" data-action="toggle" title="Play/Pause (Space)">${audio.paused && !startWait ? I.play : I.pause}</button>
      <button class="ghost" data-action="next" title="Next">${I.next}</button>
      <button class="ghost ${S.repeat !== 'off' ? 'on' : ''}" data-action="repeat" title="Repeat: ${S.repeat}">${S.repeat === 'one' ? I.repeat1 : I.repeat}</button>
    </div><div class="seek"><span id="tCur">${fmt(audio.currentTime || 0)}</span><input class="range" id="seekBar" type="range" min="0" max="1000" value="${Math.round(p * 10)}" style="--p:${p}%" aria-label="Seek"><span id="tDur">${fmt(audio.duration || (t && t.duration))}</span></div></div>
    <div class="right-ctrl"><button class="ghost ${LN.mode() !== 'off' ? 'on' : ''}" data-action="loudToggle" title="Loudness equalization: ${LN.mode() === 'off' ? 'off' : LN.mode()} (local files)" aria-label="Loudness equalization">${I.loud}</button><button class="ghost ${mview.name === 'lyrics' && S.mode === 'music' ? 'on' : ''}" data-action="lyrics" title="Lyrics" aria-label="Lyrics">${I.lyrics}</button><button class="ghost ${document.body.classList.contains('show-queue') ? 'on' : ''}" data-action="queue" title="Queue">${I.queue}</button><span class="vol-wrap"><button class="ghost" data-action="mute" title="Mute">${audio.volume === 0 || audio.muted ? I.mute : I.vol}</button><span class="vol-pop"><input class="range" id="volBar" type="range" min="0" max="100" value="${Math.round(VOL.pct(audio.volume))}" style="--p:${VOL.pct(audio.volume)}%" aria-label="Volume"></span></span></div>`;
}
function renderQueue() {
  if (!document.body.classList.contains('show-queue')) return;
  if (TD.active && !MIX.on) { $('#queue').innerHTML = tidalQueueHTML(); return; }
  if (SC.active && !MIX.on) { $('#queue').innerHTML = scQueueHTML(); return; }
  const t = curTrack();
  const item = (p, i, cls = '') => { const x = L.tMap.get(p); return x ? `<button class="q-item ${cls}" data-action="qjump" data-i="${i}">${trackArt(x)}<div><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></div></button>` : ''; };
  const upNext = queue.slice(qi + 1, qi + 60).map((p, k) => item(p, qi + 1 + k)).join('');
  $('#queue').innerHTML = `<h3>Queue</h3>${t ? `<h4>Now playing</h4>${item(t.path, qi, 'now')}` : '<p style="color:var(--text-2)">Nothing playing yet.</p>'}
    ${userQueue.length ? `<h4>Next in queue</h4>${userQueue.map((p) => { const x = L.tMap.get(p); return x ? `<div class="q-item">${trackArt(x)}<div><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></div></div>` : ''; }).join('')}` : ''}
    ${upNext ? `<h4>Next up</h4>${upNext}` : ''}`;
}
audio.addEventListener('timeupdate', () => {
  if (TD.active || SC.active) return;
  const sb = $('#seekBar'); if (!sb || sb.dataset.drag) return;
  const p = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  sb.value = Math.round(p * 10); sb.style.setProperty('--p', p + '%');
  $('#tCur').textContent = fmt(audio.currentTime); $('#tDur').textContent = fmt(audio.duration);
  if (S.last) { S.last.t = audio.currentTime; }
});
setInterval(() => { if (!audio.paused) save(); }, 5000);
audio.addEventListener('ended', () => { listenReset(); nextTrack(true); });
audio.addEventListener('timeupdate', listenTick);
audio.addEventListener('play', () => { renderPlayer(); refreshRows(); });
audio.addEventListener('pause', () => { renderPlayer(); refreshRows(); });
audio.addEventListener('loadedmetadata', () => { const t = curTrack(); if (t && !t.duration) t.duration = audio.duration; $('#tDur') && ($('#tDur').textContent = fmt(audio.duration)); });
// Artwork that fails to load is taken out, so the tile shows its own background instead of a broken picture.
// (An onerror attribute can't do this: the page's security policy doesn't run inline handlers.)
document.addEventListener('error', (e) => { const el = e.target; if (el && el.tagName === 'IMG' && el.hasAttribute('data-rm')) el.remove(); }, true);
// A song the player can't read gets one more go from a lossless copy made by ffmpeg, before it's skipped.
let convTried = null;
audio.addEventListener('error', () => {
  if (!audio.src) return; const t = curTrack();
  if (t && !t.remote && !t.owner && !/^friend:/.test(t.path) && convTried !== t.path && !hs.local) {
    convTried = t.path; const at = audio.currentTime || 0;
    audio.hsNote && audio.hsNote('could not play, trying a converted copy: ' + t.title);
    audio.src = (hs.convBase || 'media://c/') + mediaUrl(t.path).slice(MB.length);
    if (at > 1) audio.addEventListener('loadedmetadata', () => { audio.currentTime = at; }, { once: true });
    audio.play().catch(() => {}); return;
  }
  toast(hs.local ? `Chrome can’t play “${t ? t.title : 'this file'}”${t && t.af && t.af.codec ? ` (${t.af.codec})` : ''}. The desktop app can.` : `Can't play “${t ? t.title : 'this file'}” — format not supported`); setTimeout(() => nextTrack(), 1200);
});

function updateMediaSession(t) {
  if (!('mediaSession' in navigator)) return;
  const art = t.cover || t.coverFallback;
  navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: [] });
  navigator.mediaSession.setActionHandler('play', () => audio.play());
  navigator.mediaSession.setActionHandler('pause', () => audio.pause());
  navigator.mediaSession.setActionHandler('nexttrack', () => nextTrack());
  navigator.mediaSession.setActionHandler('previoustrack', () => prevTrack());
}

/* ---------- Video playback ---------- */
let vp = null; // {video, item, list}
function stopVideoIfAny() { if (vp) closePlayer(); }
function playShow(id) {
  const s = L.shows.get(id); if (!s) return;
  const n = nextEpisode(s);
  if (n.ep) openPlayer(n.ep.path);
}
function defaultCtx(v) {
  if (v.type === 'episode') return { list: L.shows.get(v.showId).episodes.map((e) => e.path), shuffle: false, played: new Set() };
  return { list: null, shuffle: false, played: new Set() };
}
function pickNext(ctx, v) {
  if (!ctx.list) return null;
  if (ctx.shuffle) {
    const pool = ctx.list.filter((p) => p !== v.path && !ctx.played.has(p));
    if (!pool.length) return null;
    return L.vMap.get(pool[Math.floor(Math.random() * pool.length)]) || null;
  }
  const i = ctx.list.indexOf(v.path); if (i < 0) return null;
  // a second copy of the same episode (saved in two folders) is passed over, so Next never replays it
  const same = (x) => x && v.type === 'episode' && x.type === 'episode' && x.showId === v.showId && x.season === v.season && x.episode != null && x.episode === v.episode && (x.part || '') === (v.part || '');
  for (let k = i + 1; k < ctx.list.length; k++) { const x = L.vMap.get(ctx.list[k]); if (x && !same(x)) return x; }
  return null;
}
function openPlayer(path, restart, ctx) {
  tdPauseIfPlaying(); scPauseIfPlaying();
  const v = L.vMap.get(path); if (!v) return;
  audio.pause();
  if (vp) teardownPlayer();
  ctx = ctx || defaultCtx(v);
  ctx.played.add(v.path);
  const nextEp = pickNext(ctx, v);
  const title = v.type === 'episode' ? `${esc(v.show)}<small>${esc(v.label)}</small>` : esc(v.title);
  const wrap = document.createElement('div');
  wrap.className = 'vp ui paused';
  wrap.innerHTML = `<video id="vpVideo" crossorigin="anonymous" preload="auto"></video>
    <div class="vp-center">${I.playL.replace(/26/g, '40')}</div>
    <div class="vp-msg"><h3>This video can't be played</h3><p>Homestage couldn't read or convert this file. It may be damaged or use a very unusual format. You can open it in another player.</p><button class="pill" data-action="reveal" data-path="${esc(v.path)}">Show in folder</button></div>
    <div class="vp-top"><button data-action="closePlayer" aria-label="Back" style="color:#fff">${I.back.replace(/22/g, '30')}</button><h2>${title}</h2></div>
    <div class="vp-next" id="vpNext"></div>
    <button class="vp-skipintro" id="vpSkipIntro" data-action="skipIntro">Skip Intro</button>
    <div class="speed-menu sleep-menu" id="sleepMenu">${sleepMenuHTML()}</div>
    <div class="speed-menu" id="speedMenu">${[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => `<button data-action="speed" data-s="${s}" class="${s === 1 ? 'on' : ''}">${s === 1 ? 'Normal' : s + '×'}</button>`).join('')}</div>
    <div class="vp-bottom"><div class="vp-seek"><input class="range" id="vpSeek" type="range" min="0" max="1000" value="0" aria-label="Seek"><span id="vpTime">0:00</span></div>
      <div class="vp-btns"><button data-action="vpToggle" id="vpPlay" aria-label="Play/Pause">${I.playL.replace(/26/g, '30')}</button><button data-action="vpSkip" data-s="-10" aria-label="Back 10 seconds">${I.rw}</button><button data-action="vpSkip" data-s="10" aria-label="Forward 10 seconds">${I.ff}</button>
      <button data-action="vpMute" id="vpMute" aria-label="Mute">${I.vol.replace(/18/g, '26')}</button><input class="range" id="vpVol" type="range" min="0" max="100" value="${Math.round(VOL.pct(S.vvolume))}" style="--p:${VOL.pct(S.vvolume)}%" aria-label="Volume">
      <span class="sp">${v.type === 'episode' ? `${esc(v.show)} · ${esc(v.label)}` : esc(v.title)}</span>
      <button data-action="vpShuffle" id="vpShuffle" class="${ctx.shuffle ? '' : 'off'}" aria-label="Shuffle" title="Shuffle ${v.type === 'episode' ? 'episodes' : 'movies'}">${I.shuffle.replace(/18/g, '24')}</button>
      <button data-action="vpNextEp" id="vpNextBtn" style="${nextEp ? '' : 'display:none'}" aria-label="Next" title="Next">${I.next.replace(/18/g, '26')}</button>
      <button data-action="vpSubsMenu" id="vpSubs" class="${S.subsOn ? '' : 'off'}" aria-label="Subtitles" title="Subtitles: on or off, timing, load a file">${I.cc}</button>
      <button data-action="vpSleep" id="vpSleep" class="sleep-btn ${sleepOn() ? 'active' : ''}" aria-label="Sleep timer" title="Sleep timer">${I.moon}<span id="vpSleepLbl">${sleepLabel()}</span></button>
      <button data-action="vpSpeed" aria-label="Playback speed" title="Playback speed">${I.speed}</button>
      <button data-action="vpFull" aria-label="Full screen" title="Full screen (F)">${I.full}</button></div></div>`;
  document.body.appendChild(wrap);
  const video = $('#vpVideo', wrap);
  vp = { wrap, video, v, nextEp, ctx, hideT: null, lastSave: 0 };
  if (typeof introLoad === 'function') introLoad(v);
  video.volume = S.vvolume;
  LN.attach(video, { auto: true }); // video: the slow automatic control (a film has no single level to match)
  const pr = prog(v.path);
  const resume = !restart && pr && pr.t > 10 && !isWatched(v.path) ? pr.t : 0;
  video.addEventListener('loadedmetadata', () => { if (resume) video.currentTime = resume; v.duration = video.duration; video.play().catch(() => {}); }, { once: true });
  wrap.classList.add('loading');
  hs.txPrepare(v.path).then((info) => {
    if (!vp || vp.video !== video) return;
    wrap.classList.remove('loading');
    if (info && info.mode !== 'direct' && info.id) { vp.tx = info; txAttach(video, info, resume); }
    else video.src = mediaUrl(v.path);
  }).catch(() => { if (vp && vp.video === video) { wrap.classList.remove('loading'); video.src = mediaUrl(v.path); } });
  video.addEventListener('play', () => { if (!vp || vp.video !== video) return; wrap.classList.remove('paused'); $('#vpPlay').innerHTML = I.pauseL.replace(/26/g, '30'); poke(); });
  video.addEventListener('pause', () => { if (!vp || vp.video !== video) return; wrap.classList.add('paused'); $('#vpPlay').innerHTML = I.playL.replace(/26/g, '30'); saveProg(true); });
  video.addEventListener('timeupdate', () => { if (!vp || vp.video !== video) return;
    const p = video.duration ? (video.currentTime / video.duration) * 100 : 0;
    const sk = $('#vpSeek'); if (!sk.dataset.drag) { sk.value = Math.round(p * 10); sk.style.setProperty('--p', p + '%'); }
    $('#vpTime').textContent = `${fmt(video.currentTime)} / ${fmt(video.duration)}`;
    if (Date.now() - vp.lastSave > 5000) saveProg();
    introTick(video); nextTick(video);
  });
  video.addEventListener('ended', () => { S.vprog[v.path] = { t: video.duration, d: video.duration, at: Date.now(), done: true }; save(); if (SLEEP.end) { sleepClear(); vp.wrap.classList.add('ui', 'paused'); toast('Sleep timer: stopped at the end of this ' + (v.type === 'episode' ? 'episode' : 'video')); sleepQuitSoon(); return; } if (vp.nextCancel && vp.nextEp) { vp.wrap.classList.add('ui', 'paused'); return; } if (vp.nextEp) openPlayer(vp.nextEp.path, vp.ctx.shuffle, vp.ctx); else closePlayer(); });
  video.addEventListener('error', () => { if (!vp || vp.video !== video) return; wrap.classList.add('err', 'ui'); });
  video.addEventListener('click', () => (video.paused ? video.play() : video.pause()));
  video.addEventListener('dblclick', () => toggleFull());
  wrap.addEventListener('mousemove', poke);
  // subtitles
  const subKey = lc(v.path.replace(/\.[^.]+$/, ''));
  const subPath = L.subs.get(subKey);
  if (subPath) {
    hs.readSub(subPath).then((txt) => {
      if (!txt || !vp || vp.video !== video) return;
      const tr = document.createElement('track');
      tr.kind = 'subtitles'; tr.label = 'Subtitles'; tr.srclang = 'en'; tr.default = S.subsOn;
      tr.src = URL.createObjectURL(new Blob([txt], { type: 'text/vtt' }));
      tr.addEventListener('load', () => { for (const c of Array.from(tr.track.cues || [])) { c.line = -4; } if (video._txShiftSubs) video._txShiftSubs(); if (typeof subsTrackLoaded === 'function') subsTrackLoaded(); });
      video.appendChild(tr);
      setTimeout(() => { if (video.textTracks[0]) video.textTracks[0].mode = S.subsOn ? 'showing' : 'hidden'; }, 100);
      $('#vpSubs').style.display = '';
    });
  }
  if (typeof wtHook === 'function') wtHook(vp);
  poke();
}
/* Converted playback: ffmpeg streams a playable copy starting at some point in the file.
   The element's own clock starts at 0 for each stream, so currentTime/duration are
   shadowed on this element to present the real movie timeline. */
function txAttach(video, info, resumeAt) {
  const P = HTMLMediaElement.prototype;
  const ct = Object.getOwnPropertyDescriptor(P, 'currentTime'), du = Object.getOwnPropertyDescriptor(P, 'duration');
  let off = 0, subOff = 0, seq = 0, want = null;
  const realT = () => ct.get.call(video);
  const shiftSubs = () => {
    const tt = video.textTracks[0]; if (!tt || !tt.cues) return;
    const d = subOff - off; if (!d) return;
    for (const c of Array.from(tt.cues)) { c.startTime = Math.max(0, c.startTime + d); c.endTime = Math.max(0, c.endTime + d); }
    subOff = off;
  };
  video._txShiftSubs = () => { subOff = 0; shiftSubs(); };
  const load = async (t, play) => {
    const my = ++seq; want = t;
    const r = await hs.txStream(info.id, t);
    if (my !== seq || !vp || vp.video !== video) return;
    if (!r) { video.dispatchEvent(new Event('error')); return; }
    off = r.start; shiftSubs();
    video.src = r.url;
    const target = t - off;
    video.addEventListener('loadedmetadata', () => {
      if (my !== seq) return;
      if (target > 0.25) ct.set.call(video, target);
      want = null;
      if (play) video.play().catch(() => {});
    }, { once: true });
  };
  Object.defineProperty(video, 'duration', { configurable: true, get: () => info.duration || du.get.call(video) });
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => (want != null ? want : Math.max(0, off + (realT() || 0))),
    set: (t) => {
      t = Math.max(0, Math.min(+t || 0, (info.duration || 1e9) - 0.5));
      if (want != null && Math.abs(t - want) < 1) return;
      if (want == null && Math.abs(t - (off + realT())) < 0.3) return;
      // A live stream can't be seeked, so restart the conversion at the new point.
      load(t, !video.paused || want != null);
    },
  });
  load(resumeAt || 0, false);
}
function showNextCard() {
  const n = $('#vpNext'); if (n.classList.contains('show') || !vp.nextEp) return;
  const e = vp.nextEp;
  n.innerHTML = `<div><small>${vp.ctx.shuffle ? 'Up next (shuffle)' : e.type === 'episode' ? 'Next episode' : 'Up next'}</small><b>${esc(e.type === 'episode' ? e.label : e.title)}</b></div><button class="btn" data-action="vpNextEp" style="border-radius:5px;padding:9px 18px">${I.play} Play</button>`;
  n.classList.add('show');
}
function poke() {
  if (!vp) return;
  vp.wrap.classList.add('ui');
  clearTimeout(vp.hideT);
  vp.hideT = setTimeout(() => { if (vp && !vp.video.paused) vp.wrap.classList.remove('ui'); $('#speedMenu') && $('#speedMenu').classList.remove('show'); $('#sleepMenu') && $('#sleepMenu').classList.remove('show'); }, 2800);
}
function saveProg(force) {
  if (!vp) return;
  const { video, v } = vp;
  if (!video.duration || !isFinite(video.duration)) return;
  if (video.currentTime < 5 && !force) return;
  S.vprog[v.path] = { t: video.currentTime, d: video.duration, at: Date.now(), done: video.currentTime / video.duration > 0.93 };
  vp.lastSave = Date.now();
  save();
}
function teardownPlayer() {
  saveProg(true);
  vp.video.pause(); vp.video.removeAttribute('src'); vp.video.load();
  vp.wrap.remove(); clearTimeout(vp.hideT); clearInterval(vp.cdIv);
  vp = null;
}
/* Sleep timer (video player). Survives auto-play into the next episode; closing the player cancels it. */
const SLEEP = { at: 0, min: 0, end: false, iv: null, fading: false };
const SLEEP_OPTS = [[15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [90, '1 hour 30 minutes'], [120, '2 hours']];
function sleepOn() { return !!(SLEEP.at || SLEEP.end); }
function sleepLabel() { if (SLEEP.end) return 'End'; if (!SLEEP.at) return ''; const s = Math.max(0, Math.round((SLEEP.at - Date.now()) / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function sleepMenuHTML() {
  const cur = SLEEP.end ? 'end' : SLEEP.at ? String(SLEEP.min) : '0';
  return `<div class="menu-head">Sleep timer</div>` + [['0', 'Off'], ...SLEEP_OPTS.map(([m, l]) => [String(m), l]), ['end', vp && vp.v && vp.v.type !== 'episode' ? 'End of this movie' : 'End of this episode']].map(([m, l]) => `<button data-action="sleep" data-m="${m}" class="${m === cur ? 'on' : ''}">${l}</button>`).join('');
}
function sleepSync() { const b = $('#vpSleep'); if (!b) return; b.classList.toggle('active', sleepOn()); $('#vpSleepLbl').textContent = sleepLabel(); b.title = sleepOn() ? (SLEEP.end ? 'Sleep timer: end of this episode' : `Sleep timer: ${sleepLabel()} left`) : 'Sleep timer'; }
function sleepClear() { clearInterval(SLEEP.iv); SLEEP.iv = null; SLEEP.at = 0; SLEEP.min = 0; SLEEP.end = false; SLEEP.fading = false; sleepSync(); }
function sleepStart() {
  clearInterval(SLEEP.iv);
  SLEEP.iv = setInterval(() => {
    if (!SLEEP.at) return;
    const left = SLEEP.at - Date.now();
    sleepSync();
    if (left > 0 || SLEEP.fading || !vp) { if (!vp) sleepClear(); return; }
    // Time's up: fade out over 8 seconds, pause, then put the volume back for next time
    SLEEP.fading = true;
    const video = vp.video, v0 = video.volume, t0 = Date.now();
    const fade = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 8000);
      if (!vp || vp.video !== video) { clearInterval(fade); video.volume = v0; return; }
      video.volume = v0 * (1 - k);
      if (k >= 1) { clearInterval(fade); video.pause(); video.volume = v0; saveProg(true); vp.wrap.classList.add('ui', 'paused'); sleepClear(); toast('Sleep timer: paused'); sleepQuitSoon(); }
    }, 100);
  }, 1000);
}
// When the sleep timer ends, Homestage closes itself after a short countdown so it can't keep the PC awake.
// Moving the mouse, clicking or pressing a key in the window during the countdown keeps it open.
function sleepQuitSoon() {
  save();
  let n = 15;
  const cancel = () => { clearInterval(iv); for (const ev of ['mousedown', 'keydown', 'wheel', 'mousemove']) window.removeEventListener(ev, cancel, true); toast('Sleep timer: Homestage stays open'); };
  const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); save(); setTimeout(() => hs.sleepQuit && hs.sleepQuit(), 800); return; } toast(`Sleep timer: closing Homestage in ${n} s. Move the mouse to keep it open.`); }, 1000);
  setTimeout(() => { for (const ev of ['mousedown', 'keydown', 'wheel', 'mousemove']) window.addEventListener(ev, cancel, true); }, 1500);
}
function closePlayer() {
  if (!vp) return;
  if (typeof wtClosed === 'function') wtClosed();
  sleepClear();
  teardownPlayer();
  hs.setFullscreen(false);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (S.mode === 'video') { softRender(); }
}
async function toggleFull() { const on = await hs.setFullscreen(!window.__fs); window.__fs = on; }

/* ---------- Menus, dialogs, toast ---------- */
function toast(msg, ms) {
  $$('.toast').forEach((t) => t.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  t.addEventListener('click', () => t.remove()); // long notes can be dismissed
  setTimeout(() => t.remove(), ms || 2400);
}
function openMenu(x, y, html) {
  closeMenu();
  const m = document.createElement('div'); m.className = 'menu'; m.innerHTML = html; document.body.appendChild(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 10) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 10) + 'px';
}
function closeMenu() { $$('.menu').forEach((m) => m.remove()); }
function trackMenu(el) {
  const p = el.dataset.path, t = L.tMap.get(p); if (!t) return;
  const r = el.getBoundingClientRect();
  const inPl = mview.name === 'playlist' ? mview.id : null;
  if (t.remote) { openMenu(r.left - 180, r.bottom + 4, mixTrackMenu(t, inPl)); return; }
  openMenu(r.left - 180, r.bottom + 4, `
    <button data-action="radioSong" data-path="${esc(p)}">Start radio</button>
    <button data-action="mPlayNext" data-path="${esc(p)}">Play next</button>
    <button data-action="mAddQueue" data-path="${esc(p)}">Add to queue</button>
    <hr><div class="label">Add to playlist</div>
    <button data-action="mNewPl" data-path="${esc(p)}">${I.plus} New playlist</button>
    ${S.playlists.map((pl) => `<button data-action="mAddPl" data-pl="${pl.id}" data-path="${esc(p)}">${esc(pl.name)}</button>`).join('')}
    <hr>${inPl ? `<button data-action="mRemovePl" data-pl="${inPl}" data-path="${esc(p)}">Remove from this playlist</button>` : ''}
    <button data-action="like" data-path="${esc(p)}">${S.liked.includes(p) ? 'Remove from Liked Songs' : 'Save to Liked Songs'}</button>
    <button data-action="go" data-view="album" data-id="${esc(t.albumId)}">Go to album</button>
    ${t.owner ? `<div class="label">Shared by ${esc(t.ownerName || 'a friend')}</div>` : `<button data-action="reveal" data-path="${esc(p)}">Show in folder</button>`}`);
}
function promptDialog(title, value, onOk, okLabel = 'Save') {
  showOverlay(`<div class="scrim" data-action="scrimClose"><form class="dialog" id="pdlg"><h2>${esc(title)}</h2><p></p><input type="text" id="pdlgIn" value="${esc(value)}" maxlength="80"><div class="row"><button type="button" class="pill" data-action="closeOverlay">Cancel</button><button class="btn accent" type="submit">${esc(okLabel)}</button></div></form></div>`);
  const inp = $('#pdlgIn'); inp.focus(); inp.select();
  $('#pdlg').addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) { closeOverlay(); onOk(v); } });
}
function confirmDialog(title, text, onOk, okLabel = 'Delete') {
  showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="pill" data-action="closeOverlay">Cancel</button><button class="btn accent" id="cdlgOk">${esc(okLabel)}</button></div></div></div>`);
  $('#cdlgOk').onclick = () => { closeOverlay(); onOk(); };
}
async function tvFixDialog(showId) {
  const s = L.shows.get(showId); if (!s) return;
  const render = (results, q, busy) => showOverlay(`<div class="scrim" data-action="scrimClose"><form class="dialog" id="tvdlg"><h2>Find the right show</h2><p>Pick the show that matches “${esc(s.title)}” so episode titles and descriptions line up.</p>
    <input type="text" id="tvq" value="${esc(q)}" placeholder="Show name">
    <div class="tv-results">${busy ? '<p>Searching…</p>' : results === null ? '<p>Couldn\'t reach TVmaze. Check your internet connection.</p>' : results.length ? results.map((r) => `<button type="button" class="src" data-action="tvPick" data-show="${esc(showId)}" data-tv="${r.id}"><div><b>${esc(r.name)}</b><span>${[r.premiered ? r.premiered.slice(0, 4) : null, r.network, r.country].filter(Boolean).map(esc).join(' · ')}</span></div></button>`).join('') : '<p>No matches. Try a different spelling.</p>'}</div>
    <div class="row"><button type="button" class="pill" data-action="${fixReturn === 'review' ? 'reviewNew' : 'openShow'}" data-id="${esc(showId)}">Back</button><button class="btn accent" type="submit">Search</button></div></form></div>`);
  const bind = () => { const f = $('#tvdlg'); if (f) f.addEventListener('submit', (e) => { e.preventDefault(); run($('#tvq').value.trim() || s.title); }); };
  const run = async (q) => { render([], q, true); bind(); const r = await hs.tvSearch(q); render(r, q, false); bind(); };
  run(s.title);
}
function newPlaylist(addPath) {
  promptDialog('Create playlist', `My Playlist #${S.playlists.length + 1}`, (name) => {
    const p = { id: 'pl' + Date.now().toString(36), name, tracks: addPath ? [addPath] : [], created: Date.now() };
    S.playlists.push(p); save(); renderSidebar();
    toast(addPath ? `Added to ${name}` : `Created ${name}`);
    if (!addPath) goM({ name: 'playlist', id: p.id });
  }, 'Create');
}
/* ---------- Settings: a page of its own with sections down the side (settings.js draws Listening stats) ---------- */
let setPage = 'library';
const SET_PAGES = [['library', 'Library'], ['playback', 'Playback'], ['appearance', 'Appearance'], ...(hs.edition === 'friend' ? [] : [['streaming', 'TIDAL and SoundCloud']]), ['phone', 'Phone and background'], ['chrome', 'Homestage in Chrome'], ['profiles', 'Profiles'], ['friends', 'Friends'], ['discord', 'Discord'], ['stats', 'Listening stats'], ['year', 'Year in review'], ['about', 'About']].filter(([id]) => !hs.local || !['phone', 'chrome', 'friends', 'discord'].includes(id)); // the web version has no phone server
async function libraryDialog(page) {
  if (page && SET_PAGES.some((x) => x[0] === page)) setPage = page;
  if (typeof remoteRefresh === 'function' && (setPage === 'phone' || setPage === 'chrome')) await remoteRefresh();
  if (setPage === 'friends' && typeof friendsState === 'function') await friendsState();
  const ex = setPage === 'library' && S.sources.length ? await hs.exists(S.sources) : {};
  const counts = {};
  for (const t of L.tracks) counts[t.source] = (counts[t.source] || { a: 0, v: 0 }), counts[t.source].a++;
  for (const v of L.videos) counts[v.source] = (counts[v.source] || { a: 0, v: 0 }), counts[v.source].v++;
  const body = {
    library: () => `<h2>Library</h2><p class="set-lead">Homestage watches these folders and picks up new music and video as soon as you add it. Files are played straight from your drive; nothing is copied.</p>
    <div class="set-card">${(typeof profFolders === 'function' ? profFolders() : S.sources).map((s) => { const c = counts[s] || { a: 0, v: 0 }; return `<div class="src ${ex[s] ? '' : 'missing'}">${I.folder}<div><b title="${esc(s)}">${esc(s)}</b><span>${ex[s] ? `${c.a} song${c.a === 1 ? '' : 's'} · ${c.v} video${c.v === 1 ? '' : 's'}<span class="src-size" data-size="${esc(s)}">${srcSizeText(s)}</span>` : 'Folder not found — is the drive connected?'}${typeof profFolderNote === 'function' ? profFolderNote(s) : ''}</span></div>${typeof profOwns !== 'function' || profOwns(s) ? `<button class="icon-btn" data-action="removeSource" data-path="${esc(s)}" title="Remove from library" aria-label="Remove">${I.trash}</button>` : ''}</div>`; }).join('') || '<p style="margin:0">No folders yet.</p>'}
    <div class="row" style="justify-content:flex-end;margin-top:12px"><span class="src-total" id="srcTotal">${srcTotalText()}</span><button class="pill" data-action="rescan">Rescan all</button><button class="btn accent" data-action="addFolder">${I.folder} Add folder</button></div></div>
    <h3 class="set-h">Info and cleanup</h3><div class="set-card"><label class="toggle-row"><input type="checkbox" id="tvOnline" data-change="tvOnline" ${S.tvOnline !== false ? 'checked' : ''}><div><b>Look up info online</b><span>TV episode titles, descriptions and artwork from TVmaze, movie summaries from Wikipedia with posters from Apple or Wikipedia, and album art, years and genres from Apple Music, Deezer or MusicBrainz. Only names are sent; your files stay on your PC.</span></div></label>
    <div class="toggle-row"><div style="flex:1"><b>Duplicates</b><span>Find songs, episodes and movies saved more than once, and clear out the extra copies.</span></div><button class="pill" data-action="dupFind">Find duplicates</button></div></div>`,
    playback: () => `<h2>Playback</h2><p class="set-lead">How songs sound when they play.</p><div class="set-card"><div class="toggle-row loud-row"><div style="flex:1"><b>Loudness equalization</b><span>Plays quiet and loud songs at a similar level, without you reaching for the volume. Normal gives each song one level and never changes it while the song plays; a quiet recording is raised only as far as its loudest moment allows. Strong also compresses, so quiet songs and quiet parts inside a song come up too. Video is evened out gradually as it plays.${hs.edition === 'friend' ? '' : ` Local music, video and SoundCloud aim at the same standard loudness TIDAL uses (-14 LUFS), and Homestage switches on TIDAL\u2019s own Normalize volume to match. A SoundCloud song plays at your usual level the first time and at its own exact level from then on. TIDAL uses one setting for both Normal and Strong, and it may leave very quiet albums a little quieter.`}</span>${typeof tdNormLine === 'function' ? tdNormLine() : ''}</div><select class="select" data-change="loudness" aria-label="Loudness equalization">${[['off', 'Off'], ['normal', 'Normal'], ['strong', 'Strong']].map(([v, l]) => `<option value="${v}" ${LN.mode() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div><div class="set-card"><div class="toggle-row"><div style="flex:1"><b>Playback report</b><span>If songs don\u2019t run straight into each other, this saves what the player did lately to your Downloads folder, so it can be looked into.</span></div><button class="pill" data-action="playReport">Save playback report</button></div></div>${typeof subsSettingsHTML === 'function' ? subsSettingsHTML() : ''}`,
    appearance: () => `<h2>Appearance</h2><p class="set-lead">Styles, colors, layout and size.</p><div class="set-card">${typeof lookSettingsHTML === 'function' ? lookSettingsHTML() : ''}</div>`,
    streaming: () => `<h2>TIDAL and SoundCloud</h2><p class="set-lead">Browse and play your streaming music next to your own files.</p><div class="set-card">${tidalSettingsHTML()}</div><div class="set-card">${scSettingsHTML()}</div>`,
    chrome: () => deskHTML(),
    phone: () => `<h2>Phone and background</h2><p class="set-lead">Play your library on your phone, use it as a remote, and keep Homestage running in the tray.</p><button class="btn accent ps-open" data-action="phoneSetup">${I.phone}Set up a phone step by step</button><div class="set-card">${typeof remoteSectionHTML === 'function' ? remoteSectionHTML() : ''}</div>`,
    friends: () => `<h2>Friends</h2><p class="set-lead">Share your library with friends and play theirs, straight from each other\u2019s PCs.</p>${typeof friendsSettingsHTML === 'function' ? friendsSettingsHTML() : ''}${typeof faSettingsHTML === 'function' ? faSettingsHTML() : ''}`,
    discord: () => `<h2>Discord</h2><p class="set-lead">Show what you are playing on your Discord profile.</p><div class="set-card">${typeof discordSettingsHTML === 'function' ? discordSettingsHTML() : ''}</div>`,
    stats: () => (typeof statsPageHTML === 'function' ? statsPageHTML() : ''),
    year: () => (typeof yirHTML === 'function' ? yirHTML() : ''),
    profiles: () => (typeof profilesPageHTML === 'function' ? profilesPageHTML() : ''),
    about: () => `<h2>About</h2><div class="set-card"><div class="toggle-row"><div style="flex:1"><b>Homestage</b><span>Version ${esc(APP.version || '')}. Your music, TV shows and movies in one place.</span></div></div>${typeof updateHTML === 'function' ? updateHTML() : ''}</div>`,
  };
  const nav = SET_PAGES.map(([id, l]) => `<button class="set-nav ${setPage === id ? 'on' : ''}" data-action="setPage" data-id="${id}" ${setPage === id ? 'aria-current="page"' : ''}>${l}</button>`).join('');
  const keep = $('#setBody') ? $('#setBody').scrollTop : 0, same = $('#setBody') && $('#setBody').dataset.page === setPage;
  showOverlay(`<div class="set-wrap" role="dialog" aria-label="Settings"><aside class="set-side"><div class="set-title">Settings</div>${nav}</aside>
    <div class="set-body" id="setBody" data-page="${setPage}"><button class="icon-btn set-x" data-action="closeOverlay" title="Close (Esc)" aria-label="Close settings">${I.close}</button><div class="set-inner">${body[setPage]()}</div></div></div>`);
  if (same) $('#setBody').scrollTop = keep;
  if (setPage === 'library' && S.sources.length) srcSizesLoad(S.sources.filter((x) => ex[x]));
}
// Folder sizes in Settings > Library, in the same units as File Explorer (1 GB = 1024 MB)
const SRC_SIZE = {};
function fmtSize(n) {
  const u = ['bytes', 'KB', 'MB', 'GB', 'TB']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return (i === 0 ? n : n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0)) + ' ' + u[i];
}
function srcSizeText(s) { const z = SRC_SIZE[s]; return z ? ` · ${fmtSize(z.bytes)}${z.free != null ? ` · ${fmtSize(z.free)} free on this drive` : ''}` : ' · Measuring\u2026'; }
function srcTotalText() {
  const z = S.sources.map((s) => SRC_SIZE[s]).filter(Boolean);
  return z.length > 1 && z.length === S.sources.length ? `Total ${fmtSize(z.reduce((a, b) => a + b.bytes, 0))}` : '';
}
let srcSizeBusy = false;
async function srcSizesLoad(list) {
  if (srcSizeBusy || !list.length || !hs.folderSizes) return;
  srcSizeBusy = true;
  try { Object.assign(SRC_SIZE, await hs.folderSizes(list)); } catch {} finally { srcSizeBusy = false; }
  for (const el of document.querySelectorAll('.src-size')) el.textContent = srcSizeText(el.dataset.size);
  const t = $('#srcTotal'); if (t) t.textContent = srcTotalText();
}
async function addFolder() {
  const picked = await hs.pickFolders();
  if (!picked.length) return;
  let added = 0;
  for (const p of picked) {
    if (!S.sources.includes(p)) { S.sources.push(p); if (typeof profOwnFolder === 'function') profOwnFolder(p); added++; }
    else if (typeof profSeesFolder === 'function' && !profSeesFolder(p)) toast(`That folder is already in ${profFolderOwnerName(p)}\u2019s library. To see it here, share it with a group in Settings > Profiles.`, 7000);
  }
  save();
  if ($('#setBody')) libraryDialog(); else if ($('.dialog')) closeOverlay();
  if (added) { toast('Adding to your library…'); await scanAll(false, { seed: true }); const kinds = { a: L.tracks.length, v: L.videos.length }; if (S.mode === 'music' && !kinds.a && kinds.v) setMode('video'); else if (S.mode === 'video' && !kinds.v && kinds.a) setMode('music'); }
}
function setMode(m) {
  S.mode = m; save();
  document.body.classList.toggle('mode-music', m === 'music');
  document.body.classList.toggle('mode-video', m === 'video');
  $$('.mode-switch button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  $('#search').placeholder = m === 'music' ? (tdView() ? 'Search TIDAL' : scView() ? 'Search SoundCloud' : 'Search songs, artists, albums') : 'Search movies and shows';
  $('#search').value = '';
  $('#main').scrollTop = 0;
  closeOverlay();
  updateVnav();
  renderAll();
}
function updateVnav() { $$('#vnav button').forEach((b) => b.classList.toggle('on', b.dataset.view === vview.name)); }

/* ---------- Actions ---------- */
const A = {
  mode: (el) => setMode(el.dataset.mode),
  vview: (el) => { vview = { name: el.dataset.view }; $('#search').value = ''; updateVnav(); $('#main').scrollTop = 0; renderMain(); },
  playReport: () => playReport(),
  go: (el) => { closeOverlay(); goM({ name: el.dataset.view, id: el.dataset.id }); tdSearchPlaceholder(); },
  mback: () => { const v = mhist.pop(); if (v) goM(v, false); tdSearchPlaceholder(); },
  addFolder: () => addFolder(),
  library: () => libraryDialog(),
  setPage: (el) => libraryDialog(el.dataset.id),
  removeSource: (el) => { S.sources = S.sources.filter((s) => s !== el.dataset.path); if (typeof profFolderGone === 'function') profFolderGone(el.dataset.path); save(); scanAll(true).then(libraryDialog); },
  rescan: () => { closeOverlay(); toast('Rescanning your folders…'); scanAll(true); },
  playRow: (el) => {
    const paths = lists.get(el.dataset.list) || []; const i = +el.dataset.idx;
    const cur = curTrack();
    if (cur && cur.path === paths[i] && queue.length) { togglePlay(); return; }
    const recent = el.dataset.list.startsWith('album:') ? { type: 'album', id: el.dataset.list.slice(6) } : el.dataset.list.startsWith('pl:') ? { type: 'playlist', id: el.dataset.list.slice(3) } : el.dataset.list.startsWith('artist:') ? { type: 'artist', id: el.dataset.list.slice(7) } : null;
    playList(paths, i, { recent });
  },
  rowSelect: () => {},
  playList: (el) => playList(lists.get(el.dataset.list) || [], 0, { all: true }),
  likeAll: (el) => { const ps = lists.get(el.dataset.list); if (ps) likeAll(ps); },
  shuffleList: (el) => { const ls = el.dataset.list; let paths = lists.get(ls); if (!paths) return; playList(paths, 0, { shuffle: true }); },
  playAlbum: (el) => { const a = L.albums.get(el.dataset.id); if (a) playList(sortedPaths('album', a.tracks.map((t) => t.path)), 0, { recent: { type: 'album', id: a.id }, all: true }); },
  playArtist: (el) => { const a = L.artists.get(el.dataset.id); if (a) playList(shuffleArr(a.tracks.map((t) => t.path)), 0, { recent: { type: 'artist', id: a.id }, all: true }); },
  remoteNewCode: () => remoteNewCode(),
  remoteUsage: () => { RU.period = 'today'; RU.armed = false; remoteUsage(true); },
  remoteUsagePeriod: (el) => { RU.period = el.dataset.p; remoteUsage(); },
  remoteUsageReset: () => remoteUsageReset(),
  remoteUsageBack: () => { clearInterval(RU.timer); libraryDialog(); },
  remoteOpenLink: (el) => { if (/^https:\/\/login\.tailscale\.com\//.test(el.dataset.url || '')) window.open(el.dataset.url); },
  remoteRecheck: () => remoteRefresh(),
  playPlaylist: (el) => { const p = S.playlists.find((x) => x.id === el.dataset.id); if (p) playList(sortedPaths('pl:' + p.id, p.tracks), 0, { recent: { type: 'playlist', id: p.id }, all: true }); },
  playLiked: () => playList(sortedPaths('liked', [...S.liked].reverse()), 0, { all: true }),
  toggle: () => togglePlay(), next: () => nextTrack(), prev: () => prevTrack(),
  shuffle: () => toggleShuffle(), repeat: () => cycleRepeat(),
  like: (el) => { closeMenu(); toggleLike(el.dataset.path); },
  mute: () => { audio.muted = !audio.muted; renderPlayer(); },
  loudToggle: () => { LN.toggle(); renderPlayer(); toast(LN.mode() === 'off' ? 'Loudness equalization off' : `Loudness equalization on (${LN.mode()})`); },
  queue: () => { document.body.classList.toggle('show-queue'); renderQueue(); renderPlayer(); },
  qjump: (el) => { qi = +el.dataset.i; startTrack(); },
  sort: (el) => { const k = el.dataset.key; const sc = el.dataset.scope || 'songs'; if (!el.dataset.scope && mview.name !== 'songs') goM({ name: 'songs' }); const c = sortGet(sc); sortSet(sc, k, c.key === k ? -c.dir : 1); renderMain(); },
  sortMenu: (el) => sortMenu(el),
  sortPick: (el) => { closeMenu(); const sc = el.dataset.scope, k = el.dataset.key; const c = sortGet(sc); sortSet(sc, k, el.dataset.flip ? -c.dir : (c.key === k ? c.dir : 1)); renderMain(); },
  trackMenu: (el) => trackMenu(el),
  albumMenu: (el) => { const a = L.albums.get(el.dataset.id); if (!a) return; const r = el.getBoundingClientRect(); openMenu(r.left, r.bottom + 4, `<button data-action="mQueueAlbum" data-id="${esc(a.id)}">Add album to queue</button><button data-action="mLikeAlbum" data-id="${esc(a.id)}">${a.tracks.every((t) => S.liked.includes(t.path)) ? 'Remove album from Liked Songs' : 'Like all songs'}</button><div class="label">Add album to playlist</div>${S.playlists.map((pl) => `<button data-action="mAlbumPl" data-pl="${pl.id}" data-id="${esc(a.id)}">${esc(pl.name)}</button>`).join('') || '<div class="label" style="text-transform:none">No playlists yet</div>'}<hr><button data-action="reveal" data-path="${esc(a.tracks[0].path)}">Show in folder</button>`); },
  mLikeAlbum: (el) => { const a = L.albums.get(el.dataset.id); closeMenu(); if (a) likeAll(a.tracks.map((t) => t.path)); },
  mQueueAlbum: (el) => { const a = L.albums.get(el.dataset.id); userQueue.push(...a.tracks.map((t) => t.path)); closeMenu(); toast('Added to queue'); renderQueue(); },
  mAlbumPl: (el) => { const a = L.albums.get(el.dataset.id); const pl = S.playlists.find((p) => p.id === el.dataset.pl); for (const t of a.tracks) if (!pl.tracks.includes(t.path)) pl.tracks.push(t.path); save(); closeMenu(); renderSidebar(); toast(`Added to ${pl.name}`); },
  mPlayNext: (el) => { closeMenu(); if (!curTrack()) { playList([el.dataset.path]); return; } queue.splice(qi + 1, 0, el.dataset.path); toast('Playing next'); renderQueue(); },
  mAddQueue: (el) => { closeMenu(); if (!curTrack()) { playList([el.dataset.path]); return; } userQueue.push(el.dataset.path); toast('Added to queue'); renderQueue(); },
  mNewPl: (el) => { closeMenu(); newPlaylist(el.dataset.path); },
  mAddPl: (el) => { const pl = S.playlists.find((p) => p.id === el.dataset.pl); closeMenu(); if (!pl) return; if (pl.tracks.includes(el.dataset.path)) { toast(`Already in ${pl.name}`); return; } pl.tracks.push(el.dataset.path); save(); renderSidebar(); toast(`Added to ${pl.name}`); },
  mRemovePl: (el) => { const pl = S.playlists.find((p) => p.id === el.dataset.pl); closeMenu(); if (!pl) return; pl.tracks = pl.tracks.filter((x) => x !== el.dataset.path); save(); renderAll(); toast(`Removed from ${pl.name}`); },
  newPlaylist: () => newPlaylist(),
  renamePlaylist: (el) => { const pl = S.playlists.find((p) => p.id === el.dataset.id); promptDialog('Rename playlist', pl.name, (n) => { pl.name = n; save(); renderAll(); }); },
  clearHistory: () => confirmDialog('Clear listening history?', 'The list of songs you played will be emptied. Play counts and listening stats stay as they are.', () => { S.history = []; save(); renderMain(); }),
  deletePlaylist: (el) => { const pl = S.playlists.find((p) => p.id === el.dataset.id); confirmDialog('Delete playlist?', `“${pl.name}” will be removed. Your music files won't be touched.`, () => { S.playlists = S.playlists.filter((p) => p !== pl); save(); mhist.length = 0; goM({ name: 'home' }, false); }); },
  reveal: (el) => { closeMenu(); hs.reveal(el.dataset.path); },
  closeOverlay: () => closeOverlay(),
  scrimClose: (el, e) => { if (e.target === el) closeOverlay(); },
  vscroll: (el) => { const tr = el.parentElement.querySelector('.v-track'); tr.scrollBy({ left: +el.dataset.dir * tr.clientWidth * 0.85 }); },
  showEps: (el) => openShowDetail(el.dataset.id, el.dataset.season ? +el.dataset.season : undefined),
  openShow: (el) => { if (el.dataset.play) return openPlayer(el.dataset.play); openShowDetail(el.dataset.id); },
  openMovie: (el) => { if (el.dataset.play) return openPlayer(el.dataset.play); openMovieDetail(el.dataset.id); },
  playShow: (el) => { playShow(el.dataset.id); },
  playVideo: (el) => openPlayer(el.dataset.path, !!el.dataset.restart),
  toggleList: (el) => { const id = el.dataset.id; const i = S.mylist.indexOf(id); if (i >= 0) { S.mylist.splice(i, 1); toast('Removed from My List'); } else { S.mylist.unshift(id); toast('Added to My List'); } save(); refreshDetail(); softRender(); },
  closePlayer: () => closePlayer(),
  vpToggle: () => { const v = vp.video; v.paused ? v.play() : v.pause(); },
  vpSkip: (el) => { vp.video.currentTime = Math.max(0, vp.video.currentTime + +el.dataset.s); poke(); },
  vpMute: () => { vp.video.muted = !vp.video.muted; $('#vpMute').innerHTML = (vp.video.muted ? I.mute : I.vol).replace(/18/g, '26'); },
  vpNextEp: () => { if (vp && vp.nextEp) { saveProg(true); openPlayer(vp.nextEp.path, vp.ctx.shuffle, vp.ctx); } },
  vpShuffle: () => {
    const c = vp.ctx; c.shuffle = !c.shuffle;
    if (c.shuffle && !c.list) c.list = L.movies.map((m) => m.path);
    vp.nextEp = pickNext(c, vp.v);
    $('#vpShuffle').classList.toggle('off', !c.shuffle);
    $('#vpNextBtn').style.display = vp.nextEp ? '' : 'none';
    $('#vpNext').classList.remove('show');
    toast(c.shuffle ? 'Shuffle on' : 'Shuffle off'); poke();
  },
  shuffleShow: (el) => { const s = L.shows.get(el.dataset.id); if (!s) return; const ctx = { list: s.episodes.map((e) => e.path), shuffle: true, played: new Set() }; const first = ctx.list[Math.floor(Math.random() * ctx.list.length)]; closeOverlay(); openPlayer(first, true, ctx); },
  shuffleMovies: () => { const ctx = { list: L.movies.map((m) => m.path), shuffle: true, played: new Set() }; if (!ctx.list.length) return; openPlayer(ctx.list[Math.floor(Math.random() * ctx.list.length)], true, ctx); },
  tvFix: (el) => { if (!$('#reviewDlg')) fixReturn = null; tvFixDialog(el.dataset.id); },
  tvPick: (el) => { const sid = el.dataset.show; S.tvOverride = S.tvOverride || {}; S.tvOverride[sid] = +el.dataset.tv; save(); TV.delete(sid); afterFix(() => openShowDetail(sid)); loadTvInfo(sid); toast('Updating episode info…'); },
  movieFix: (el) => { if (!$('#reviewDlg')) fixReturn = null; movieFixDialog(el.dataset.path); },
  moviePick: (el) => { const p = el.dataset.path; S.movieOverride = S.movieOverride || {}; S.movieOverride[p] = el.dataset.key; save(); MV.delete(p); toast('Updating movie info…'); loadMovieInfo(p).then(() => afterFix(() => openMovieDetail('movie:' + p))); },
  movieClear: (el) => { const p = el.dataset.path; delete S.movieOverride[p]; save(); MV.delete(p); loadMovieInfo(p).then(() => afterFix(() => openMovieDetail('movie:' + p))); },
  openMovie: (el) => openMovieDetail(el.dataset.id),
  albumFix: (el) => { if (!$('#reviewDlg')) fixReturn = null; albumFixDialog(el.dataset.id); },
  miniHide: () => document.body.classList.add('mini-hidden'),
  albumPick: (el) => { const id = el.dataset.album; S.albumOverride = S.albumOverride || {}; S.albumOverride[id] = /^\d+$/.test(el.dataset.itid) ? +el.dataset.itid : el.dataset.itid; save(); AL.delete(id); toast('Updating album info…'); loadAlbumInfo(id).then(() => afterFix(() => { closeOverlay(); goM({ name: 'album', id }); })); },
  albumClear: (el) => { const id = el.dataset.id; delete S.albumOverride[id]; save(); AL.delete(id); loadAlbumInfo(id).then(() => afterFix(closeOverlay)); },
  assignEp: (el) => { if (!$('#reviewDlg')) fixReturn = null; assignEpDialog(JSON.parse(el.dataset.paths)); },
  reviewNew: () => reviewDialog(),
  reviewDone: () => { reviewOpen = false; fixReturn = null; markAllSeen(); closeOverlay(); },
  dismissNew: () => { markAllSeen(); },
  tvToggle: (el) => { S.tvOnline = el.checked; save(); if (S.tvOnline) { loadTvInfo(); loadMovieInfo(); loadAlbumInfo(); } else { TV.clear(); MV.clear(); AL.clear(); ART.clear(); artQueue.length = 0; for (const s of L.shows.values()) applyTv(s, null); buildIndexes(); softRender(); } },
  vpFull: () => toggleFull(),
  vpSpeed: () => { $('#sleepMenu').classList.remove('show'); $('#speedMenu').classList.toggle('show'); },
  vpSleep: () => { $('#speedMenu').classList.remove('show'); $('#sleepMenu').innerHTML = sleepMenuHTML(); $('#sleepMenu').classList.toggle('show'); },
  sleep: (el) => { const m = el.dataset.m; sleepClear(); if (m === 'end') SLEEP.end = true; else if (+m > 0) { SLEEP.at = Date.now() + +m * 60000; SLEEP.min = +m; } if (sleepOn()) sleepStart(); sleepSync(); $('#sleepMenu').classList.remove('show'); toast(m === 'end' ? 'Sleep timer: stop at the end of this one' : +m > 0 ? `Sleep timer: ${m} minutes` : 'Sleep timer off'); },
  speed: (el) => { vp.video.playbackRate = +el.dataset.s; $$('#speedMenu button').forEach((b) => b.classList.toggle('on', b === el)); $('#speedMenu').classList.remove('show'); },
  vpSubs: () => { S.subsOn = !S.subsOn; save(); const tt = vp.video.textTracks[0]; if (tt) tt.mode = S.subsOn ? 'showing' : 'hidden'; $('#vpSubs').classList.toggle('off', !S.subsOn); },
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu') && !e.target.closest('[data-action="trackMenu"],[data-action="albumMenu"]')) closeMenu();
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = A[el.dataset.action];
  if (fn) { if (el.dataset.action !== 'scrimClose') e.stopPropagation(); fn(el, e); }
});
document.addEventListener('dblclick', (e) => {
  const el = e.target.closest('[data-dbl]');
  if (el && !e.target.closest('button,.link')) A[el.dataset.dbl](el, e);
});
document.addEventListener('contextmenu', (e) => {
  const row = e.target.closest('.trow:not(.head)');
  if (!row) return;
  e.preventDefault();
  const p = (lists.get(row.dataset.list) || [])[+row.dataset.idx];
  const fake = { dataset: { path: p }, getBoundingClientRect: () => ({ left: e.clientX + 180, bottom: e.clientY }) };
  trackMenu(fake);
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input[type=text],input[type=search],select,textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
  if (vp) {
    const v = vp.video;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); v.paused ? v.play() : v.pause(); }
    else if (e.key === 'ArrowRight' || e.key === 'l') { v.currentTime += 10; poke(); }
    else if (e.key === 'ArrowLeft' || e.key === 'j') { v.currentTime = Math.max(0, v.currentTime - 10); poke(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); v.volume = VOL.gain(VOL.pos(v.volume) + 0.05); S.vvolume = v.volume; syncVpVol(); } // a twentieth of the slider
    else if (e.key === 'ArrowDown') { e.preventDefault(); v.volume = VOL.gain(VOL.pos(v.volume) - 0.05); S.vvolume = v.volume; syncVpVol(); }
    else if (e.key === 'f') toggleFull();
    else if (e.key === 'm') A.vpMute();
    else if (e.key === 'n') A.vpNextEp();
    else if (e.key === 'Escape') { if (window.__fs) toggleFull(); else closePlayer(); }
    return;
  }
  if (e.key === 'Escape') { closeMenu(); if ($('#overlay').children.length) closeOverlay(); return; }
  if (e.key === ' ' && S.mode === 'music') { e.preventDefault(); togglePlay(); }
  if (e.key === '/' ) { e.preventDefault(); $('#search').focus(); }
});
function syncVpVol() { const r = $('#vpVol'); if (r) { r.value = Math.round(VOL.pct(S.vvolume)); r.style.setProperty('--p', VOL.pct(S.vvolume) + '%'); } save(); }
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'seekBar') { t.dataset.drag = 1; t.style.setProperty('--p', t.value / 10 + '%'); $('#tCur').textContent = fmt((t.value / 1000) * (audio.duration || 0)); }
  if (t.id === 'volBar') { audio.volume = VOL.gain(t.value / 100); audio.muted = false; S.volume = audio.volume; t.style.setProperty('--p', t.value + '%'); save(); }
  if (t.id === 'vpSeek') { t.dataset.drag = 1; t.style.setProperty('--p', t.value / 10 + '%'); poke(); }
  if (t.id === 'vpVol') { vp.video.volume = VOL.gain(t.value / 100); vp.video.muted = false; S.vvolume = vp.video.volume; t.style.setProperty('--p', t.value + '%'); save(); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'seekBar') { if (audio.duration) audio.currentTime = (t.value / 1000) * audio.duration; delete t.dataset.drag; }
  if (t.id === 'vpSeek') { if (vp && vp.video.duration) vp.video.currentTime = (t.value / 1000) * vp.video.duration; delete t.dataset.drag; }
  if (t.dataset.change === 'tvOnline') { A.tvToggle(t); return; }
  if (t.dataset.change === 'loudness') { LN.set(t.value); renderPlayer(); return; }
  if (t.dataset.change === 'remoteOn') { remoteSet(t.checked); return; }
  if (t.dataset.change === 'remoteFunnel') { remoteFunnel(t.checked); return; }
  if (t.dataset.change === 'bgKeep') { bgSet({ keep: t.checked }); return; }
  if (t.dataset.change === 'bgAuto') { bgSet({ autostart: t.checked }); return; }
  if (t.dataset.change === 'bgAwake') { hs.friendsSet({ awake: t.checked }).then((st) => { if (typeof FR === 'object' && st) FR.st = st; }); return; }
  if (t.dataset.change === 'season') { detailState.season = +t.value; refreshDetail(); }
});
$('#search').addEventListener('input', debounce(() => { $('#main').scrollTop = 0; renderMain(); }, 160));
$('#main').addEventListener('scroll', () => { document.body.classList.toggle('scrolled', $('#main').scrollTop > 40); }, { passive: true });
window.addEventListener('beforeunload', () => { if (vp) saveProg(true); hs.saveState(S); });

/* ---------- Boot ---------- */
hs.onLibraryChanged(() => { if (L.scanning) { L.rescanAgain = true; return; } scanAll(true).then(() => { if (L.rescanAgain) { L.rescanAgain = false; scanAll(true); } }); });
setInterval(() => { if (!L.scanning && S.sources.length && !vp) scanAll(true); }, 15 * 60 * 1000);
setInterval(retryOnline, 5 * 60 * 1000);

// TIDAL, SoundCloud and the audio engine. When Windows starts Homestage in the background (tray icon only),
// these wait until the window is opened, so nothing else is launched or held open just for the phone server.
const APP = { version: '', started: false };
function startPlayers() {
  if (APP.started) return false;
  APP.started = true;
  tidalInit();
  scInit();
  if (typeof dcInit === 'function') dcInit();
  if (LN.mode() !== 'off') LN.attach(audio);
  LN.sync();
  return true;
}
// Once, after the update that added it: say that closing the window no longer quits Homestage
async function bgWelcome() {
  if (!hs.bgInfo) return;
  const b = await hs.bgInfo().catch(() => null);
  if (!b || !b.fresh) return;
  hs.bgSet({ seen: true });
  toast(`New: Homestage stays in the system tray when you close it${b.autostart ? ' and starts with Windows' : ''}, so your phone can always connect. You can change this in Settings.`, 12000);
}
(async function boot() {
  if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
  setTimeout(() => { L.ready = true; }, 45000); // the phone gets what is there by now, even if a very large first scan is still running
  const saved = await hs.loadState();
  if (saved) Object.assign(S, saved);
  if (typeof profBoot === 'function') profBoot();
  if (window.Look) Look.apply(S.look);
  mixInject();
  audio.volume = S.volume ?? 0.8;
  if (hs.onAppShown) hs.onAppShown(() => { if (startPlayers()) { renderSidebar(); softRender(); } setTimeout(bgWelcome, 1500); });
  const ai = hs.appInfo ? await hs.appInfo().catch(() => null) : null;
  if (ai) APP.version = ai.version || '';
  if (!ai || !ai.background) { startPlayers(); setTimeout(bgWelcome, 2500); }
  setMode(S.mode || 'music');
  if (typeof profBadge === 'function') { profBadge(); welcomeName().then((asked) => { if (!asked) profPicker(); }); }
  if (!S.sources.length) L.ready = true;
  if (S.sources.length) {
    await scanAll(true);
    if (S.last && S.last.queue && S.last.queue.length) {
      queue = S.last.queue.filter((p) => L.tMap.has(p)); qi = Math.min(S.last.qi || 0, queue.length - 1);
      origQueue = Array.isArray(S.last.orig) && S.last.orig.length ? S.last.orig.filter((p) => L.tMap.has(p)) : [...queue]; // turning shuffle off still finds the list's own order
      if (qi >= 0 && curTrack() && !curTrack().remote) { const t = curTrack(); audio.src = mediaUrl(t.path); LN.prepare(t); audio.addEventListener('loadedmetadata', () => { if (S.last.t) audio.currentTime = S.last.t; }, { once: true }); updateMediaSession(t); renderPlayer(); }
    }
  }
})();

/* Horizontal rows (discography, home shelves): arrow buttons so a mouse can reach items off-screen */
const SHELF_ICO = { prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>', next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>' };
function shelfSync(sh) {
  const w = sh.parentElement; if (!w || !w.classList.contains('shelf-wrap')) return;
  const p = w.querySelector(':scope > .shelf-nav.prev'), n = w.querySelector(':scope > .shelf-nav.next');
  const max = sh.scrollWidth - sh.clientWidth;
  p.hidden = sh.scrollLeft <= 4; n.hidden = sh.scrollLeft >= max - 4 || max <= 4;
}
function shelfEnhance(root) {
  for (const sh of (root || document).querySelectorAll('.shelf')) {
    if (sh.parentElement && sh.parentElement.classList.contains('shelf-wrap')) { shelfSync(sh); continue; }
    const w = document.createElement('div'); w.className = 'shelf-wrap';
    sh.parentNode.insertBefore(w, sh); w.appendChild(sh);
    for (const d of ['prev', 'next']) { const b = document.createElement('button'); b.type = 'button'; b.className = 'shelf-nav ' + d; b.setAttribute('aria-label', d === 'prev' ? 'Scroll left' : 'Scroll right'); b.innerHTML = SHELF_ICO[d]; b.hidden = true; w.appendChild(b); }
    sh.addEventListener('scroll', () => shelfSync(sh), { passive: true });
    shelfSync(sh);
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.shelf-nav'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const sh = b.parentElement.querySelector(':scope > .shelf'); if (!sh) return;
  sh.scrollBy({ left: (b.classList.contains('prev') ? -1 : 1) * Math.max(200, sh.clientWidth * 0.85), behavior: 'smooth' });
}, true);
// Shift + mouse wheel also scrolls a row sideways (Windows sends it as a vertical wheel)
// The scroll wheel over the volume button or slider turns the volume (handy when the window is narrow)
document.addEventListener('wheel', (e) => {
  const w = e.target.closest && e.target.closest('.vol-wrap'); if (!w || !e.deltaY) return;
  const b = document.getElementById('volBar'); if (!b) return;
  e.preventDefault();
  b.value = Math.max(0, Math.min(100, +b.value + (e.deltaY < 0 ? 4 : -4)));
  b.dispatchEvent(new Event('input', { bubbles: true }));
}, { passive: false });
document.addEventListener('wheel', (e) => {
  if (!e.shiftKey || e.deltaX) return;
  const sh = e.target.closest && e.target.closest('.shelf'); if (!sh) return;
  e.preventDefault(); sh.scrollLeft += e.deltaY;
}, { passive: false });
new MutationObserver(() => { clearTimeout(shelfEnhance.t); shelfEnhance.t = setTimeout(() => shelfEnhance(document.getElementById('main')), 30); }).observe(document.getElementById('main'), { childList: true, subtree: true });
window.addEventListener('resize', () => document.querySelectorAll('.shelf').forEach(shelfSync));
