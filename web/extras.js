/* Homestage 1.27: Skip Intro and the next-episode countdown, lyrics, recent searches with typo-tolerant matching,
   and the duplicate file finder. */
'use strict';

/* ---------- Skip Intro / credits ---------- */
// Other episodes of the same show to compare with: same season first, nearest episode first
function introOthers(v) {
  const s = L.shows.get(v.showId); if (!s) return [];
  const eps = (s.episodes || []).filter((e) => e.path !== v.path);
  const dist = (e) => (e.season === v.season ? 0 : 1000) + Math.abs((e.episode ?? 0) - (v.episode ?? 0));
  return eps.slice().sort((a, b) => dist(a) - dist(b)).slice(0, 4).map((e) => e.path);
}
function introLoad(v) {
  if (!vp || v.type !== 'episode') return;
  const me = vp;
  hs.introGet(v.path, introOthers(v)).then((r) => {
    if (vp !== me || !r) return;
    me.intro = r.intro && r.intro[1] - r.intro[0] >= 10 ? r.intro : null;
    me.credits = r.credits != null && isFinite(r.credits) ? r.credits : null;
    // the next episode is heard now, while this one plays, so its Skip Intro is ready the moment it starts
    if (me.nextEp && me.nextEp.type === 'episode') hs.introGet(me.nextEp.path, introOthers(me.nextEp)).catch(() => {});
  }).catch(() => {});
}
function introTick(video) {
  const b = $('#vpSkipIntro'); if (!b || !vp) return;
  const t = video.currentTime, i = vp.intro;
  const on = !!(i && t >= i[0] && t < i[1] - 2);
  vp.introOn = on;
  b.classList.toggle('show', on);
}
function skipIntro() { if (vp && vp.intro) { vp.video.currentTime = vp.intro[1]; vp.introOn = false; $('#vpSkipIntro').classList.remove('show'); poke(); } }

// The Up next card: from the start of the credits (when they were found) or the last 25 seconds, with a countdown
const NEXT_SECS = 10;
function nextTick(video) {
  const n = $('#vpNext'); if (!n || !vp) return;
  const d = video.duration, t = video.currentTime;
  const inCredits = vp.credits != null && t >= vp.credits && d - vp.credits <= 360;
  const zone = !!(vp.nextEp && d && d > 120 && (inCredits || d - t < 25)) && !SLEEP.end;
  if (!zone) { if (n.classList.contains('show')) { n.classList.remove('show'); clearInterval(vp.cdIv); vp.cdIv = null; } vp.nextCancel = false; return; }
  if (n.classList.contains('show')) return;
  const e = vp.nextEp;
  vp.cdLeft = Math.min(NEXT_SECS, Math.max(1, d - t + (inCredits ? 0 : 0)));
  const label = vp.ctx.shuffle ? 'Up next (shuffle)' : e.type === 'episode' ? 'Next episode' : 'Up next';
  n.innerHTML = `<div class="nx-copy"><small id="vpNextLbl">${label}</small><b>${esc(e.type === 'episode' ? e.label : e.title)}</b></div>
    <div class="nx-btns"><button class="btn nx-play" data-action="vpNextEp"><span class="nx-fill" id="vpNextFill"></span><span class="nx-txt">${I.play} Play now</span></button>
    <button class="pill nx-cancel" data-action="vpNextCancel">Watch credits</button></div>`;
  n.classList.add('show');
  // The countdown only runs once the credits are rolling. Without found credits the card just waits for the
  // episode to finish, so the last scene is never cut off.
  if (vp.nextCancel || !inCredits) { n.classList.add('static'); const l = $('#vpNextLbl'); if (l) l.textContent = label; if (!inCredits) { const c = $('.nx-cancel', n); if (c) c.remove(); } return; }
  n.classList.remove('static');
  const me = vp, total = vp.cdLeft;
  let last = Date.now();
  const paint = () => { const f = $('#vpNextFill'), l = $('#vpNextLbl'); if (f) f.style.width = (100 * (1 - me.cdLeft / total)) + '%'; if (l) l.textContent = `${label} in ${Math.ceil(me.cdLeft)}`; };
  paint();
  clearInterval(me.cdIv);
  me.cdIv = setInterval(() => {
    const now = Date.now(), dt = (now - last) / 1000; last = now;
    if (vp !== me || me.nextCancel) { clearInterval(me.cdIv); return; }
    if (me.video.paused) return; // the countdown waits while the video is paused
    me.cdLeft -= dt; paint();
    if (me.cdLeft <= 0) { clearInterval(me.cdIv); if (vp === me && me.nextEp) A.vpNextEp(); }
  }, 200);
}

/* ---------- Lyrics ---------- */
const LY = { path: null, data: null, loading: false, idx: -1, userScroll: 0 };
function lyricsTrack() { return TD.active || SC.active ? null : curTrack(); }
function lyricsLoad(t) {
  LY.path = t.path; LY.data = null; LY.loading = true; LY.idx = -1;
  hs.lyricsGet({ path: t.path, title: t.title, artist: t.albumArtist && /^various/i.test(t.albumArtist) ? t.artist : t.artist, album: t.album, duration: t.duration || audio.duration || 0 })
    .then((r) => { if (LY.path !== t.path) return; LY.data = r || { none: true }; })
    .catch(() => { if (LY.path === t.path) LY.data = { none: true, offline: true }; })
    .finally(() => { if (LY.path !== t.path) return; LY.loading = false; if (S.mode === 'music' && mview.name === 'lyrics' && !$('#search').value.trim()) renderMain(); renderPlayer(); });
}
function lyricsView() {
  const t = lyricsTrack();
  if (!t) return `${backBtn()}<div class="lyr-page"><div class="lyr-empty"><h2>Lyrics</h2><p>${TD.active || SC.active ? 'Lyrics are shown for songs in your own library.' : 'Play a song to see its lyrics.'}</p></div></div>`;
  if (LY.path !== t.path) lyricsLoad(t);
  const d = LY.data;
  const head = `<div class="lyr-head"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div>`;
  let body;
  if (LY.loading || !d) body = `<div class="lyr-empty"><p>Looking for lyrics…</p></div>`;
  else if (d.instrumental) body = `<div class="lyr-empty"><h2>Instrumental</h2><p>This song has no words.</p></div>`;
  else if (d.none) body = `<div class="lyr-empty"><h2>No lyrics found</h2><p>${d.offline ? 'Homestage couldn’t reach LRCLIB. Check your internet connection.' : 'LRCLIB doesn’t have this song yet. You can also put a .lrc file with the same name next to the song.'}</p></div>`;
  else if (d.synced) body = `<div class="lyr-lines synced">${d.synced.map(([s, l], i) => `<p data-action="lyrSeek" data-t="${s}" data-i="${i}" class="${l ? '' : 'gap'}">${l ? esc(l) : '♪'}</p>`).join('')}</div>`;
  else body = `<div class="lyr-lines">${d.plain.split('\n').map((l) => `<p class="${l.trim() ? '' : 'gap'}">${esc(l) || '&nbsp;'}</p>`).join('')}</div>`;
  const src = d && !d.none && !d.instrumental ? `<div class="lyr-src">Lyrics from ${esc(d.source)}${d.synced ? '' : ' · not synced to the music'}</div>` : '';
  return `${backBtn()}<div class="lyr-page">${head}${body}${src}</div>`;
}
function lyricsSync() {
  if (S.mode !== 'music' || mview.name !== 'lyrics' || !LY.data || !LY.data.synced) return;
  const t = lyricsTrack(); if (!t || t.path !== LY.path) return;
  const now = audio.currentTime + 0.25, L2 = LY.data.synced;
  let i = -1; for (let k = 0; k < L2.length; k++) { if (L2[k][0] <= now) i = k; else break; }
  if (i === LY.idx) return;
  LY.idx = i;
  $$('.lyr-lines.synced p').forEach((p, k) => { p.classList.toggle('on', k === i); p.classList.toggle('past', k < i); });
  const cur = $(`.lyr-lines.synced p[data-i="${i}"]`);
  if (cur && Date.now() - LY.userScroll > 3000) {
    const m = $('#main'), r = cur.getBoundingClientRect(), mr = m.getBoundingClientRect();
    m.scrollTo({ top: m.scrollTop + (r.top - mr.top) - mr.height * 0.38, behavior: 'smooth' });
  }
}
audio.addEventListener('timeupdate', lyricsSync);
audio.addEventListener('loadstart', () => { if (S.mode === 'music' && mview.name === 'lyrics' && !$('#search').value.trim()) setTimeout(() => { renderMain(); lyricsSync(); }, 50); });
$('#main').addEventListener('wheel', () => { LY.userScroll = Date.now(); }, { passive: true });

/* ---------- Search: any word order, small typos, accents ---------- */
const sFold = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['\u2018\u2019`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SIDX = new WeakMap();
function sWords(obj, fields) {
  let w = SIDX.get(obj);
  const key = fields.join('\u0001');
  if (w && w.key === key) return w;
  const text = sFold(key);
  w = { key, text, words: text.split(' ').filter(Boolean), compact: text.replace(/ /g, '') };
  SIDX.set(obj, w); return w;
}
function sEdit(a, b, max) { // Damerau-Levenshtein, gives up past max
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = null, p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let lo = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      c.push(v); if (v < lo) lo = v;
    }
    if (lo > max) return max + 1;
    p2 = p; p = c;
  }
  return p[b.length];
}
// 0: no match. Higher is better. Every word typed has to match something (exactly, the start of a word, or nearly).
function sScore(qf, obj, fields) {
  if (!qf) return 0;
  const w = sWords(obj, fields);
  let score = 0;
  if (w.text.includes(qf)) score += 6 + (w.text.startsWith(qf) ? 3 : 0);
  if (qf.length >= 3 && w.compact.includes(qf.replace(/ /g, ''))) score += 2;
  for (const tok of qf.split(' ')) {
    let best = 0;
    for (const word of w.words) {
      if (word === tok) { best = 4; break; }
      if (word.startsWith(tok)) best = Math.max(best, 3);
      else if (tok.length >= 3 && word.includes(tok)) best = Math.max(best, 2);
      else if (tok.length >= 4 && best < 1) {
        const max = tok.length >= 8 ? 2 : 1;
        // compare with the whole word, and with its start while it's still being typed
        if (sEdit(tok, word, max) <= max || (word.length > tok.length && sEdit(tok, word.slice(0, tok.length), max) <= max)) best = 1;
      }
    }
    if (!best) return 0;
    score += best;
  }
  return score;
}
function sFind(q, list, fieldsOf, limit) {
  const qf = sFold(q); if (!qf) return [];
  const out = [];
  for (const x of list) { const s = sScore(qf, x, fieldsOf(x)); if (s) out.push([x, s]); }
  out.sort((a, b) => b[1] - a[1]);
  return out.slice(0, limit).map((x) => x[0]);
}

// Recent searches, kept for music and video separately
function recentList() { S.recentQ = S.recentQ || { music: [], video: [] }; return S.recentQ[S.mode] || (S.recentQ[S.mode] = []); }
function recentAdd(q) {
  q = String(q || '').trim(); if (q.length < 2) return;
  const l = recentList(); const i = l.findIndex((x) => x.toLowerCase() === q.toLowerCase()); if (i >= 0) l.splice(i, 1);
  l.unshift(q); l.length = Math.min(l.length, 8); save();
}
function recentShow() {
  let box = $('#searchRecent');
  const inp = $('#search');
  const tidalOrSc = S.mode === 'music' && ((typeof tdView === 'function' && tdView()) || (typeof scView === 'function' && scView()));
  const l = recentList();
  if (inp.value.trim() || !l.length || tidalOrSc || document.activeElement !== inp) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'searchRecent'; box.className = 'search-recent'; inp.closest('.search').appendChild(box); }
  box.innerHTML = `<div class="sr-head"><b>Recent searches</b><button data-action="recentClear">Clear</button></div>${l.map((q, i) => `<div class="sr-row"><button class="sr-q" data-action="recentUse" data-i="${i}">${I.clock || ''}<span>${esc(q)}</span></button><button class="sr-x" data-action="recentDel" data-i="${i}" aria-label="Remove">✕</button></div>`).join('')}`;
}
{
  const inp = $('#search');
  inp.addEventListener('focus', recentShow);
  inp.addEventListener('input', recentShow);
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) { const b = $('#searchRecent'); if (b) b.remove(); } }, 180));
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') recentAdd(inp.value); if (e.key === 'Escape') { const b = $('#searchRecent'); if (b) b.remove(); } });
  // opening a result counts as using the search
  $('#main').addEventListener('click', () => { const q = inp.value.trim(); if (q) recentAdd(q); }, true);
  document.addEventListener('mousedown', (e) => { const b = $('#searchRecent'); if (b && b.contains(e.target)) e.preventDefault(); }, true); // keep the box open while clicking it
}

/* ---------- Duplicate files ---------- */
function dupFiles() {
  const ign = S.dupIgnore || {};
  const groups = [];
  // songs: same title and artist (ignoring "Remastered", "feat." and the like) and about the same length
  const seen = new Set();
  const idx = dupLocalIndex();
  for (const t of L.tracks) {
    if (seen.has(t.path) || t.owner || (typeof profSees === 'function' && !profSees(t))) continue; // a friend's files are theirs to tidy, another profile's are theirs
    const a = dupSig(t); const cand = new Set();
    for (const k of a.titles) for (const o of idx.get(k) || []) if (o !== t && !seen.has(o.path)) cand.add(o);
    const g = [t];
    for (const o of cand) {
      const b = dupSig(o);
      const both = a.dur > 0 && b.dur > 0;
      if (both && Math.abs(a.dur - b.dur) > 3) continue;
      if (!dupArtistMatch(a, b)) continue;
      g.push(o);
    }
    if (g.length > 1) { g.forEach((x) => seen.add(x.path)); groups.push({ kind: 'song', items: g }); }
  }
  // episodes: same show, season and episode. Movies: same title and year.
  const vk = new Map();
  for (const v of L.videos) {
    if (v.owner || (typeof profSees === 'function' && !profSees(v))) continue;
    const k = v.type === 'episode' ? (v.episode != null ? `e|${v.showId}|${v.season}|${v.episode}${v.part || ''}` : null) : v.type === 'movie' ? `m|${sFold(v.title)}|${v.year || ''}` : null;
    if (!k) continue; if (!vk.has(k)) vk.set(k, []); vk.get(k).push(v);
  }
  for (const [, g] of vk) if (g.length > 1) groups.push({ kind: g[0].type, items: g });
  for (const g of groups) g.key = g.items.map((x) => x.path).sort().join('\n');
  return groups.filter((g) => !ign[g.key]);
}
const dupBytes = (n) => (!n ? '' : n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : (n / 1e6).toFixed(1) + ' MB');
function dupFmt(x) {
  const ext = (x.path.match(/\.([^.\\/]+)$/) || [])[1] || '';
  if (x.af && x.af.codec) return [x.af.codec, x.af.kbps ? x.af.kbps + ' kbps' : ''].filter(Boolean).join(' · ');
  return ext.toUpperCase();
}
function dupDialog() {
  const gs = dupFiles();
  const kindName = { song: 'Song', episode: 'Episode', movie: 'Movie' };
  const row = (x) => `<div class="dupf-item"><div class="dupf-meta"><b title="${esc(x.path)}">${esc(x.path.split(/[\\/]/).pop())}</b><span title="${esc(x.dir)}">${esc(x.dir)}</span><span>${[dupFmt(x), dupBytes(x.size), x.duration ? fmt(x.duration) : ''].filter(Boolean).join(' · ')}</span></div>
    <button class="pill" data-action="reveal" data-path="${esc(x.path)}">Show in folder</button><button class="pill danger" data-action="dupTrash" data-path="${esc(x.path)}">Move to Recycle Bin</button></div>`;
  const body = gs.length ? gs.map((g, gi) => {
    const x = g.items[0];
    const title = g.kind === 'song' ? `${esc(x.title)} <small>${esc(x.artist)}</small>` : g.kind === 'episode' ? `${esc(x.show)} <small>${esc(x.label || '')}</small>` : `${esc(x.title)}${x.year ? ` <small>${x.year}</small>` : ''}`;
    return `<div class="dupf-group"><div class="dupf-head"><span class="dupf-kind">${kindName[g.kind]}</span><b>${title}</b><button class="dupf-ign" data-action="dupIgnore" data-gi="${gi}">Not duplicates</button></div>${g.items.map(row).join('')}</div>`;
  }).join('') : `<p style="margin:10px 0 20px">No duplicates found. Every song, episode and movie in your library is saved once.</p>`;
  DUPF = gs;
  showOverlay(`<div class="scrim" data-action="scrimClose"><div class="dialog dupf"><h2>Duplicates</h2><p>${gs.length ? `${gs.length} ${gs.length === 1 ? 'item is' : 'items are'} saved more than once. Files you move to the Recycle Bin can be restored from there.` : ''}</p>${body}<div class="row"><button class="pill" data-action="libraryDialog">Back</button><button class="btn accent" data-action="closeOverlay">Done</button></div></div></div>`);
}
let DUPF = [];

Object.assign(A, {
  skipIntro: () => skipIntro(),
  vpNextCancel: () => { if (!vp) return; vp.nextCancel = true; clearInterval(vp.cdIv); vp.cdIv = null; const n = $('#vpNext'); n.classList.add('static'); const l = $('#vpNextLbl'); if (l) l.textContent = l.textContent.replace(/ in \d+$/, ''); const f = $('#vpNextFill'); if (f) f.style.width = '0'; const c = $('.nx-cancel', n); if (c) c.remove(); },
  lyrics: () => { if (S.mode !== 'music') setMode('music'); if (mview.name === 'lyrics' && mhist.length) A.mback(); else if (mview.name !== 'lyrics') { $('#search').value = ''; goM({ name: 'lyrics' }); } renderPlayer(); },
  lyrSeek: (el) => { const t = +el.dataset.t; if (isFinite(t) && curTrack()) { audio.currentTime = t; if (audio.paused) audio.play().catch(() => {}); LY.userScroll = 0; LY.idx = -2; lyricsSync(); } },
  recentUse: (el) => { const q = recentList()[+el.dataset.i]; if (!q) return; const inp = $('#search'); inp.value = q; recentAdd(q); const b = $('#searchRecent'); if (b) b.remove(); $('#main').scrollTop = 0; renderMain(); inp.focus(); },
  recentDel: (el) => { recentList().splice(+el.dataset.i, 1); save(); recentShow(); },
  recentClear: () => { S.recentQ[S.mode] = []; save(); recentShow(); },
  dupFind: () => dupDialog(),
  dupIgnore: (el) => { const g = DUPF[+el.dataset.gi]; if (!g) return; S.dupIgnore = S.dupIgnore || {}; S.dupIgnore[g.key] = 1; save(); dupDialog(); },
  dupTrash: (el) => {
    const p = el.dataset.path; const name = p.split(/[\\/]/).pop();
    confirmDialog('Move to Recycle Bin?', `${name} will be moved to the Recycle Bin and removed from Homestage. You can restore it from the Recycle Bin.`, async () => {
      const ok = await hs.trash(p);
      if (!ok) { toast('Homestage couldn’t move that file. It may be open in another program.'); dupDialog(); return; }
      toast('Moved to the Recycle Bin');
      await scanAll(true);
      dupDialog();
    }, 'Move to Recycle Bin');
  },
});
