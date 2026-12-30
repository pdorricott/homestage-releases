/* Settings > Listening stats: everything Homestage knows about what you listen to.
   Play counts (S.plays) cover local songs played here and on the phone. Listening time is worked out from them
   (plays x song length). The daily log and hours of the day (S.listenDays, S.listenHours) start with 1.28. */
let statsRange = 'all';
const STATS_RANGES = [['all', 'All time'], ['30', 'Last 30 days'], ['7', 'Last 7 days']];
function statsHours(sec) {
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h >= 100 ? `${h.toLocaleString()} h` : h ? `${h} h ${m} min` : `${m} min`;
}
const statsDayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function statsPageHTML() {
  const P = S.plays || {};
  const days = statsRange === 'all' ? 0 : +statsRange, since = days ? Date.now() - days * 864e5 : 0;
  // Songs in range: all time uses the counts; a recent range uses songs last played in it (the counts are lifetime)
  const rows = [];
  for (const [p, x] of Object.entries(P)) { if (!x || !x[0] || x[1] < since) continue; const t = L.tMap.get(p); if (t) rows.push([t, x[0], x[1]]); }
  const range = `<div class="chips st-range" role="group" aria-label="Time range">${STATS_RANGES.map(([id, l]) => `<button class="chip ${statsRange === id ? 'on' : ''}" data-action="statsRange" data-id="${id}" aria-pressed="${statsRange === id}">${l}</button>`).join('')}</div>`;
  const head = `<h2>Listening stats</h2><p class="set-lead">Songs from your library played on this PC or your phone. A song counts once you have listened for 30 seconds.</p>${range}`;
  if (!rows.length) return head + `<div class="set-card"><p class="st-empty">${statsRange === 'all' ? 'No listens yet. Play some music and your stats will show up here.' : 'Nothing played in this time.'}</p></div>`;

  // Totals. For a recent range the daily log gives the exact plays and time; songs without it fall back to counts.
  const log = S.listenDays || {};
  let plays = 0, sec = 0;
  if (days) {
    for (let i = 0; i < days; i++) { const d = log[statsDayKey(new Date(Date.now() - i * 864e5))]; if (d) { plays += d[0]; sec += d[1]; } }
  }
  if (!plays) { plays = rows.reduce((n, r) => n + r[1], 0); sec = rows.reduce((n, r) => n + r[1] * (r[0].duration || 0), 0); }
  const ar = new Map(), al = new Map(), gen = new Map();
  const add = (m, k, o, n, s) => { if (!k) return; const e = m.get(k) || { o, n: 0, s: 0 }; e.n += n; e.s += s; m.set(k, e); };
  for (const [t, n] of rows) {
    const s = n * (t.duration || 0);
    add(ar, t.artist || 'Unknown artist', t, n, s);
    add(al, t.albumId, L.albums.get(t.albumId), n, s);
    if (t.genre) add(gen, String(t.genre).split(/[;,/]/)[0].trim(), null, n, s);
  }
  const byN = (m) => [...m.entries()].sort((a, b) => b[1].n - a[1].n || b[1].s - a[1].s);
  const artists = byN(ar), albums = byN(al).filter((x) => x[1].o), genres = byN(gen);
  const tile = (v, l) => `<div class="st-tile"><b>${v}</b><span>${l}</span></div>`;
  const tiles = `<div class="st-tiles">${tile(statsHours(sec), 'Listening time')}${tile(plays.toLocaleString(), plays === 1 ? 'Play' : 'Plays')}${tile(rows.length.toLocaleString(), 'Songs')}${tile(artists.length.toLocaleString(), 'Artists')}${tile(albums.length.toLocaleString(), 'Albums')}</div>`;

  // Ranked lists
  const artistObj = (name) => [...L.artists.values()].find((a) => a.name === name);
  const meta = (e) => `${playsTxt(e.n)} \u00b7 ${statsHours(e.s)}`;
  const rArtists = artists.slice(0, 10).map(([name, e], i) => { const a = artistObj(name); return `<div class="top-row" ${a ? `data-action="statsGo" data-view="artist" data-id="${esc(a.id)}" role="button" tabindex="0"` : ''}><span class="top-n">${i + 1}</span>${a ? artistArt(a) : '<div class="art"></div>'}<div><b>${esc(name)}</b><span>${meta(e)}</span></div></div>`; }).join('');
  const rAlbums = albums.slice(0, 10).map(([id, e], i) => `<div class="top-row" data-action="statsGo" data-view="album" data-id="${esc(id)}" role="button" tabindex="0"><span class="top-n">${i + 1}</span>${albumArt(e.o)}<div><b>${esc(e.o.name)}</b><span>${esc(e.o.artist || '')} \u00b7 ${meta(e)}</span></div></div>`).join('');
  const songs = rows.slice().sort((a, b) => b[1] - a[1]).slice(0, 10);
  const rSongs = songs.map(([t, n], i) => { const a = L.albums.get(t.albumId); return `<div class="top-row" data-action="statsGo" data-view="album" data-id="${esc(t.albumId)}" role="button" tabindex="0"><span class="top-n">${i + 1}</span>${a ? albumArt(a) : '<div class="art"></div>'}<div><b>${esc(t.title)}</b><span>${esc(t.artist || '')} \u00b7 ${playsTxt(n)}</span></div></div>`; }).join('');
  const recent = rows.slice().sort((a, b) => b[2] - a[2]).slice(0, 8);
  const ago = (ms) => { const m = Math.round((Date.now() - ms) / 6e4); return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  const rRecent = recent.map(([t, , last]) => { const a = L.albums.get(t.albumId); return `<div class="top-row" data-action="statsGo" data-view="album" data-id="${esc(t.albumId)}" role="button" tabindex="0">${a ? albumArt(a) : '<div class="art"></div>'}<div><b>${esc(t.title)}</b><span>${esc(t.artist || '')} \u00b7 ${ago(last)}</span></div></div>`; }).join('');
  const maxG = genres.length ? genres[0][1].n : 1;
  const rGenres = genres.slice(0, 8).map(([g, e]) => `<div class="st-bar"><span>${esc(g)}</span><i><em style="width:${Math.max(3, (e.n / maxG) * 100)}%"></em></i><small>${e.n.toLocaleString()}</small></div>`).join('');

  // The last 30 days and the hours of the day, from the daily log
  const d30 = []; for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5), x = log[statsDayKey(d)]; d30.push([d, x ? x[1] : 0, x ? x[0] : 0]); }
  const maxD = Math.max(1, ...d30.map((x) => x[1]));
  const chart = d30.some((x) => x[2]) ? `<div class="st-chart" role="img" aria-label="Listening time on each of the last 30 days">${d30.map(([d, s, n]) => `<i title="${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${n ? `${playsTxt(n)}, ${statsHours(s)}` : 'nothing'}"><em style="height:${n ? Math.max(4, (s / maxD) * 100) : 0}%"></em></i>`).join('')}</div><div class="st-axis"><span>30 days ago</span><span>Today</span></div>` : '<p class="st-empty">Starts filling in from today. Every song you play is added here by day.</p>';
  const hrs = S.listenHours || [], maxH = Math.max(1, ...hrs.map((x) => x || 0));
  const hours = hrs.some((x) => x) ? `<div class="st-chart st-hours" role="img" aria-label="Plays by hour of the day">${Array.from({ length: 24 }, (_, h) => `<i title="${h}:00 to ${h + 1}:00: ${playsTxt(hrs[h] || 0)}"><em style="height:${hrs[h] ? Math.max(4, (hrs[h] / maxH) * 100) : 0}%"></em></i>`).join('')}</div><div class="st-axis"><span>Midnight</span><span>Noon</span><span>11 PM</span></div>` : '<p class="st-empty">Shows when you listen most, starting from today.</p>';

  return head + tiles + `
    <div class="st-cols"><div class="set-card"><h3 class="set-h">Top artists</h3>${rArtists}</div><div class="set-card"><h3 class="set-h">Top albums</h3>${rAlbums}</div></div>
    <div class="st-cols"><div class="set-card"><h3 class="set-h">Top songs</h3>${rSongs}</div><div class="set-card"><h3 class="set-h">Recently played</h3>${rRecent}</div></div>
    <div class="set-card"><h3 class="set-h">Listening time, last 30 days</h3>${chart}</div>
    <div class="st-cols"><div class="set-card"><h3 class="set-h">When you listen</h3>${hours}</div><div class="set-card"><h3 class="set-h">Top genres</h3>${rGenres || '<p class="st-empty">Your songs have no genre tags yet.</p>'}</div></div>
    <p class="set-note">Listening time is estimated from plays and song lengths. Recent ranges include songs last played in that time with their total plays.</p>
    <div class="row" style="justify-content:flex-start"><button class="pill" data-action="statsGo" data-view="top">Open Your most played</button></div>`;
}
Object.assign(A, {
  statsRange: (el) => { statsRange = el.dataset.id; libraryDialog('stats'); },
  statsGo: (el) => { closeOverlay(); if (S.mode !== 'music') setMode('music'); goM({ name: el.dataset.view, id: el.dataset.id }); },
});
