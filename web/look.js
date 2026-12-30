/* Homestage look: the colors of the app and the layout of its window, chosen in Appearance on the PC.
   One file for both sides. The PC window loads it as a script (window.Look) and puts the saved look on the page
   before anything is drawn; the main process requires it to work out the same colors for the phone.
   A look is three colors: { bg, music, video }. Everything else on screen is worked out from those.
   It can also carry a layout and a size for the PC window (the phone keeps its own): { layout, size }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(null);
  else root.Look = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (win) {
  'use strict';
  const DEFAULT = { bg: '#0b0b0d', music: '#3ddc84', video: '#e5383b' };
  const THEMES = [
    { id: 'homestage', name: 'Homestage', bg: '#0b0b0d', music: '#3ddc84', video: '#e5383b' },
    { id: 'black', name: 'Black', bg: '#000000', music: '#3ddc84', video: '#e5383b' },
    { id: 'midnight', name: 'Midnight', bg: '#090d18', music: '#5b9dff', video: '#ff5c7a' },
    { id: 'ocean', name: 'Ocean', bg: '#071113', music: '#2fd4c4', video: '#ff7a59' },
    { id: 'orchid', name: 'Orchid', bg: '#100b16', music: '#b18cff', video: '#ff5fa2' },
    { id: 'ember', name: 'Ember', bg: '#120c0a', music: '#ff8a3d', video: '#ff5148' },
    { id: 'gold', name: 'Gold', bg: '#0f0d08', music: '#f2c14e', video: '#e5553b' },
    { id: 'mono', name: 'Mono', bg: '#111112', music: '#f2f1ee', video: '#f2f1ee' },
  ];
  // Ready-made layouts of the PC window (styles.css, html[data-layout]) and how large everything is drawn (the window's zoom).
  // The first layout and the middle size are the usual ones: a look doesn't mention them.
  const LAYOUTS = [
    { id: 'standard', name: 'Standard' },
    { id: 'slim', name: 'Slim sidebar' },
    { id: 'right', name: 'Sidebar right' },
    { id: 'top', name: 'Player on top' },
  ];
  // Styles: a whole look in one pick, after other players and a few of our own. A style is colors, a layout and a skin
  // (html[data-skin] in styles.css: the shapes, fonts and density of the window). Colors and layout can still be changed after.
  const SKINS = ['homestage', 'spotify', 'tidal', 'roon', 'foobar', 'apple', 'winamp', 'vinyl', 'neon', 'gallery', 'cinema'];
  const STYLES = [
    { id: 'homestage', name: 'Homestage', skin: 'homestage', bg: '#0b0b0d', music: '#3ddc84', video: '#e5383b', layout: 'standard', size: 'standard', blurb: 'The usual look' },
    { id: 'spotify', name: 'Spotify', skin: 'spotify', bg: '#000000', music: '#1ed760', video: '#e5383b', layout: 'standard', size: 'standard', blurb: 'Black, rounded panels, green' },
    { id: 'tidal', name: 'TIDAL', skin: 'tidal', bg: '#000000', music: '#33e0e6', video: '#33e0e6', layout: 'standard', size: 'standard', blurb: 'Flat black, edge to edge, cyan' },
    { id: 'roon', name: 'Roon', skin: 'roon', bg: '#15151b', music: '#8b80ff', video: '#8b80ff', layout: 'slim', size: 'standard', blurb: 'Big artwork, editorial headings' },
    { id: 'foobar', name: 'foobar2000', skin: 'foobar', bg: '#1b1b1d', music: '#4a9bff', video: '#4a9bff', layout: 'top', size: 'small', blurb: 'Dense list, square, toolbar on top' },
    { id: 'apple', name: 'Apple Music', skin: 'apple', bg: '#1c1c1e', music: '#fa2d48', video: '#0a84ff', layout: 'top', size: 'standard', blurb: 'Soft corners, player on top' },
    { id: 'winamp', name: 'Winamp', skin: 'winamp', bg: '#14141f', music: '#2ee82e', video: '#ffc93c', layout: 'top', size: 'small', blurb: 'Classic skin, LCD display' },
    { id: 'vinyl', name: 'Vinyl', skin: 'vinyl', bg: '#140f0b', music: '#e8a54b', video: '#d9563b', layout: 'standard', size: 'standard', blurb: 'Warm wood tones, serif type' },
    { id: 'neon', name: 'Neon', skin: 'neon', bg: '#0c0618', music: '#ff3ff2', video: '#29e3ff', layout: 'standard', size: 'standard', blurb: 'Synthwave glow' },
    { id: 'gallery', name: 'Gallery', skin: 'gallery', bg: '#0e0e0e', music: '#f2f1ee', video: '#f2f1ee', layout: 'slim', size: 'large', blurb: 'Minimal, artwork first' },
    { id: 'cinema', name: 'Cinema', skin: 'cinema', bg: '#0f0d0a', music: '#e5a00d', video: '#e5a00d', layout: 'right', size: 'standard', blurb: 'Plex-style amber, sidebar right' },
  ];
  const SIZES = [
    { id: 'small', name: 'Small', zoom: 0.9 },
    { id: 'standard', name: 'Standard', zoom: 1 },
    { id: 'large', name: 'Large', zoom: 1.15 },
  ];
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0];

  // ---------- color arithmetic ----------
  const parse = (v) => {
    const m = /^\s*#?([0-9a-f]{3}|[0-9a-f]{6})\s*$/i.exec(typeof v === 'string' ? v : '');
    if (!m) return null;
    const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); // 0 black .. 1 white, as the eye sees it
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const toHsl = (c) => {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  };
  const fromHsl = (x) => {
    const h = x[0], s = x[1], l = x[2], a = s * Math.min(l, 1 - l);
    const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    return [f(0), f(8), f(4)];
  };

  // ---------- what a look may be ----------
  // The app is drawn light-on-dark (white titles over artwork, light text on panels), so whatever is picked:
  //  - the background stays dark: a lighter pick becomes a dark shade of the same color;
  //  - a music or video color too dark to stand out on the panels is lightened until it does.
  const BG_LUM_MAX = 0.0125, BG_LUM_TO = 0.009; // about #1d1d1d and #181818 for a grey
  // The steps from the background up to the lightest edge, written as the colors they have in the usual look.
  // Another background gets the same steps: each one is lifted toward white by the same share of what is left.
  const LADDER = {
    '--bg-2': '#121215', '--panel': '#16161a', '--detail': '#18181b', '--panel-2': '#1d1d22', '--surface': '#1f1f24', '--raised': '#24242a', '--hover': '#26262d',
    '--line': '#2a2a31', '--field': '#2c2c33', '--line-2': '#34343c', '--edge': '#3a3a42', '--track': '#4d4d55', '--edge-2': '#55555f',
  };
  const D_BG = [11, 11, 13];
  const lift = (bg, key) => { const t = parse(LADDER[key]); return bg.map((v, i) => v + (255 - v) * ((t[i] - D_BG[i]) / (255 - D_BG[i]))); };
  function normalize(look) {
    const src = look && typeof look === 'object' ? look : {};
    let bg = parse(src.bg) || parse(DEFAULT.bg);
    if (lum(bg) > BG_LUM_MAX) {
      const x = toHsl(bg); x[1] = Math.min(x[1], 0.7);
      let lo = 0, hi = x[2];
      for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (lum(fromHsl([x[0], x[1], mid])) > BG_LUM_TO) hi = mid; else lo = mid; }
      bg = fromHsl([x[0], x[1], lo]).map(Math.round);
    }
    const panel = lift(bg, '--panel-2');
    const accent = (v, d) => {
      let c = parse(v) || parse(d);
      if (contrast(c, panel) >= 3.2) return c;
      const x = toHsl(c);
      for (let i = 0; i < 80 && contrast(c, panel) < 3.2 && x[2] < 0.97; i++) { x[2] += 0.0125; c = fromHsl(x).map(Math.round); }
      return c;
    };
    const out = { bg: hex(bg), music: hex(accent(src.music, DEFAULT.music)), video: hex(accent(src.video, DEFAULT.video)) };
    if (src.layout !== 'standard' && LAYOUTS.some((l) => l.id === src.layout)) out.layout = src.layout;
    if (src.skin !== 'homestage' && SKINS.includes(src.skin)) out.skin = src.skin;
    if (src.size !== 'standard' && SIZES.some((z) => z.id === src.size)) out.size = src.size;
    return out;
  }
  const same = (a, b) => a.bg === b.bg && a.music === b.music && a.video === b.video; // the colors only
  const isDefault = (look) => !look || same(normalize(look), DEFAULT); // the usual colors (whatever the layout)
  const isPlain = (look) => { if (!look) return true; const n = normalize(look); return same(n, DEFAULT) && !n.layout && !n.size && !n.skin; }; // nothing changed at all
  const themeOf = (look) => { const n = normalize(look); return THEMES.find((t) => same(n, t)) || null; };
  const layoutOf = (look) => { const n = normalize(look); return LAYOUTS.find((l) => l.id === n.layout) || LAYOUTS[0]; };
  // The style in use: its skin, colors and layout all still match (the size may have been changed)
  const styleOf = (look) => { const n = normalize(look); return STYLES.find((t) => (n.skin || 'homestage') === t.skin && same(n, normalize(t)) && (n.layout || 'standard') === t.layout) || null; };
  const skinOf = (look) => normalize(look).skin || 'homestage';
  const sizeOf = (look) => { const n = normalize(look); return SIZES.find((z) => z.id === n.size) || SIZES[1]; };
  const zoom = (look) => sizeOf(look).zoom;
  // Text or icons drawn on top of a music / video colored button: dark on a bright color, white on a deep one
  const inkOn = (c) => (lum(c) >= 0.3 ? hex(mix(c, BLACK, 0.86)) : '#ffffff');

  // ---------- the colors of a look, as CSS variables (styles.css on the PC, m.css on the phone) ----------
  function vars(look, opts) {
    const n = normalize(look), bg = parse(n.bg), music = parse(n.music), video = parse(n.video);
    const out = { '--bg': n.bg, '--bg-rgb': bg.join(',') };
    for (const k of Object.keys(LADDER)) out[k] = hex(lift(bg, k));
    Object.assign(out, {
      '--music': n.music, '--music-ink': inkOn(music), '--video': n.video, '--video-ink': inkOn(video),
      '--ink': inkOn(music), '--ink-v': inkOn(video), // on the PC: what is drawn on the accent color in Music and in Video mode
      '--card-a': hex(mix(bg, music, 0.16)), '--card-b': hex(lift(bg, '--panel')), '--card-line': hex(mix(bg, music, 0.3)), // the phone's "get the app" card
    });
    // The faintest text (small labels) stays as readable on a lighter background as it is on the usual one
    const t3d = parse(opts && opts.phone ? '#7c7b84' : '#6f6e77'), need = contrast(t3d, parse(LADDER['--line'])) - 0.005;
    const line = parse(out['--line']);
    let t3 = t3d, moved = false;
    for (let i = 0; i < 40 && contrast(t3, line) < need; i++) { t3 = mix(t3, WHITE, 0.04); moved = true; }
    if (moved) out['--text-3'] = hex(t3);
    return out;
  }
  const KEYS = Object.keys(vars(DEFAULT)).concat('--text-3');
  // What the phone is sent: null for the usual look (its own stylesheet already has it)
  const phone = (look) => {
    if (isDefault(look)) return null;
    const n = normalize(look), v = vars(n, { phone: true });
    return { bg: n.bg, accent: n.music, ink: v['--music-ink'], vars: v };
  };

  // ---------- the PC window ----------
  // The usual look is the stylesheet as it is, so nothing is set for it.
  // (The size is the window's zoom: the main process sets it, see 'look:zoom' in main.js.)
  function apply(look, doc) {
    const d = doc || (win && win.document);
    if (!d || !d.documentElement) return;
    const root = d.documentElement, st = root.style, n = normalize(look);
    if (n.layout) root.setAttribute('data-layout', n.layout); else root.removeAttribute('data-layout');
    if (n.skin) root.setAttribute('data-skin', n.skin); else root.removeAttribute('data-skin');
    for (const k of KEYS) st.removeProperty(k);
    if (isDefault(look)) return;
    const v = vars(look);
    for (const k of Object.keys(v)) st.setProperty(k, v[k]);
  }
  const api = { DEFAULT, THEMES, LAYOUTS, SIZES, SKINS, STYLES, styleOf, skinOf, parse, hex, normalize, isDefault, isPlain, themeOf, layoutOf, sizeOf, zoom, vars, phone, apply, contrast, inkOn };
  // The saved look is handed over before the page starts (preload.js), so the window never opens in other colors first
  if (win && win.document && win.hs && win.hs.look0) { try { apply(win.hs.look0); } catch (e) { /* the usual look */ } }
  return api;
});
