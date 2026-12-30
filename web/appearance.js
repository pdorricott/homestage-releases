/* Appearance: the theme and colors of Homestage, on the PC and (through the PC) in the app on the phone,
   and the layout and size of the PC window.
   The themes, the layouts and the color arithmetic are in look.js; this is the window where a look is picked. */
const lookNow = () => Look.normalize(S.look || Look.DEFAULT);
// Use a look: the page changes at once, it is saved with the other settings, and the phone is sent its colors by the PC
function lookSet(look) {
  const n = Look.normalize(look || Look.DEFAULT), was = Look.sizeOf(S.look).id;
  S.look = Look.isPlain(n) ? null : n;
  Look.apply(S.look);
  if (Look.sizeOf(n).id !== was && hs.lookZoom) hs.lookZoom(Look.sizeOf(n).id); // the size is the window's zoom
  save();
  return n;
}
const lookName = () => { const t = Look.themeOf(lookNow()); return t ? t.name : 'Your own colors'; };
const styleName = () => { const t = Look.styleOf(lookNow()); return t ? t.name : 'Your own mix'; };
const LOOK_ROWS = [['music', 'Music color'], ['video', 'Video color'], ['bg', 'Background']];

const LOOK_LAYOUT_TIPS = { standard: 'Sidebar on the left, player bar at the bottom', slim: 'A narrow strip of icons and covers instead of the full sidebar', right: 'The sidebar at the right edge of the window', top: 'The player bar under the top bar' };

function lookSettingsHTML() {
  const n = lookNow();
  return `<div class="toggle-row loud-row"><div style="flex:1"><b>Appearance</b><span>Style: ${esc(styleName())} \u00b7 Colors: ${esc(lookName())} \u00b7 Layout: ${Look.layoutOf(n).name} \u00b7 Size: ${Look.sizeOf(n).name}. The app on your phone uses the same colors.</span></div><button class="pill sm" data-action="appearance">Change</button></div>`;
}
// The window has two tabs, so it fits a small window as well: the colors, and the layout and size.
// It reopens on the tab that was used last (until Homestage is closed).
let lookTab = 'styles', lookFromSet = false;
const LOOK_TABS = [['styles', 'Styles'], ['colors', 'Colors'], ['layout', 'Layout and size']];
function appearanceDialog() {
  const n = lookNow(), cur = Look.themeOf(n), lay = Look.layoutOf(n).id, size = Look.sizeOf(n).id, sty = Look.styleOf(n);
  // A style card: a small drawing of the window in the style's own colors, shapes and layout
  const stcard = (t) => { const v = Look.vars(t); return `<button class="ap-theme ap-style ${sty && sty.id === t.id ? 'on' : ''}" data-action="lookStyle" data-id="${t.id}" aria-pressed="${!!sty && sty.id === t.id}" title="${t.name}: ${t.blurb}"><span class="ap-dg dg-${t.layout} st-${t.skin}" aria-hidden="true" style="background:${t.bg};--sp:${v['--panel']};--sa:${t.music}"><i class="g-bar"></i><i class="g-side"></i><i class="g-main"></i><i class="g-play"></i></span><span class="ap-name">${t.name}</span><span class="ap-blurb">${t.blurb}</span></button>`; };
  // A layout card: a small drawing of the window (top bar, sidebar, page, player bar) and its name
  const lcard = (l) => `<button class="ap-theme ap-lay ${lay === l.id ? 'on' : ''}" data-action="lookLayout" data-id="${l.id}" aria-pressed="${lay === l.id}" title="${LOOK_LAYOUT_TIPS[l.id]}"><span class="ap-dg dg-${l.id}" aria-hidden="true"><i class="g-bar"></i><i class="g-side"></i><i class="g-main"></i><i class="g-play"></i></span><span class="ap-name">${l.name}</span></button>`;
  const sbtn = (z) => `<button class="ap-size ${size === z.id ? 'on' : ''}" data-action="lookSize" data-id="${z.id}" aria-pressed="${size === z.id}"><span class="ap-aa" aria-hidden="true">Aa</span>${z.name}</button>`;
  const card = (t) => `<button class="ap-theme ${cur && cur.id === t.id ? 'on' : ''}" data-action="lookTheme" data-id="${t.id}" aria-pressed="${!!cur && cur.id === t.id}" title="${t.name}"><span class="ap-sw" style="background:${t.bg}"><i style="background:${Look.vars(t)['--panel-2']}"></i><b style="background:${t.music}"></b><b style="background:${t.video}"></b></span><span class="ap-name">${t.name}</span></button>`;
  const row = ([k, l]) => `<div class="ap-row"><b>${l}</b><input type="color" data-look="${k}" value="${n[k]}" aria-label="${l}"><input type="text" data-lookhex="${k}" value="${n[k]}" maxlength="7" spellcheck="false" autocomplete="off" aria-label="${l}, as a color code"></div>`;
  const tab = ([id, l]) => `<button role="tab" class="${lookTab === id ? 'on' : ''}" data-action="lookTab" data-id="${id}" aria-selected="${lookTab === id}">${l}</button>`;
  showOverlay(`<div class="scrim ap-scrim" data-action="scrimClose"><div class="dialog ap-dialog" id="apBox" data-tab="${lookTab}"><h2>Appearance</h2>
    <div class="ap-tabs" role="tablist" aria-label="Appearance">${LOOK_TABS.map(tab).join('')}</div>
    <div class="ap-pane" data-pane="styles" role="tabpanel" aria-label="Styles">
      <p>A complete look in one click, modeled on other players or made for Homestage. You can still change the colors, layout and size afterwards.</p>
      <div class="ap-styles" role="group" aria-label="Styles">${Look.STYLES.map(stcard).join('')}</div>
    </div>
    <div class="ap-pane" data-pane="colors" role="tabpanel" aria-label="Colors">
      <p>Pick a theme, or choose your own colors. The Homestage app on your phone uses the same colors.</p>
      <div class="ap-themes" role="group" aria-label="Themes">${Look.THEMES.map(card).join('')}</div>
      <div class="ap-rows">${LOOK_ROWS.map(row).join('')}</div>
      <p class="ap-note">The background stays dark so text and artwork stay easy to see: a lighter pick is used as a dark shade of that color.</p>
    </div>
    <div class="ap-pane" data-pane="layout" role="tabpanel" aria-label="Layout and size">
      <p>Pick a ready-made layout and how large everything is drawn. These are for this window; the phone keeps its own.</p>
      <h3 class="ap-h">Layout</h3>
      <div class="ap-lays" role="group" aria-label="Layout">${Look.LAYOUTS.map(lcard).join('')}</div>
      <h3 class="ap-h">Size</h3>
      <div class="ap-sizes" role="group" aria-label="Size">${Look.SIZES.map(sbtn).join('')}</div>
      <p class="ap-note">Layouts arrange Music. Video has no sidebar or player bar, so only the size changes there.</p>
    </div>
    <div class="row" style="justify-content:space-between"><button class="pill" data-action="lookReset">Reset to default</button><button class="btn accent" data-action="lookDone">Done</button></div></div></div>`);
}
// Show the look in use in the Appearance window. `skip` is the box being used right now: it is left as it is, so the
// color picker and the typing aren't disturbed.
function lookPaint(skip) {
  const box = $('#apBox'); if (!box) return;
  const n = lookNow(), cur = Look.themeOf(n), pick = { lookStyle: (Look.styleOf(n) || {}).id, lookTheme: cur ? cur.id : null, lookLayout: Look.layoutOf(n).id, lookSize: Look.sizeOf(n).id };
  for (const b of $$('.ap-theme, .ap-size', box)) { const on = pick[b.dataset.action] === b.dataset.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
  for (const el of $$('[data-look],[data-lookhex]', box)) { if (el === skip) continue; el.value = n[el.dataset.look || el.dataset.lookhex]; el.classList.remove('bad'); }
}
document.addEventListener('input', (e) => {
  const t = e.target; if (!t || !t.dataset) return;
  // The color picker is open: the app follows every move
  if (t.dataset.look) { lookSet({ ...lookNow(), [t.dataset.look]: t.value }); lookPaint(t); return; }
  // Typing a code: used as soon as it is a whole one
  const k = t.dataset.lookhex;
  if (k && /^#?[0-9a-f]{6}$/i.test(t.value.trim())) { t.classList.remove('bad'); lookSet({ ...lookNow(), [k]: Look.hex(Look.parse(t.value)) }); lookPaint(t); }
});
document.addEventListener('change', (e) => {
  const t = e.target; if (!t || !t.dataset) return;
  // The picker has closed: its box shows the color that is used (a light background becomes its dark shade)
  if (t.dataset.look) { lookSet({ ...lookNow(), [t.dataset.look]: t.value }); lookPaint(); return; }
  const k = t.dataset.lookhex; if (!k) return;
  const c = Look.parse(t.value);
  if (!c) { t.classList.toggle('bad', t.value.trim() !== ''); if (!t.value.trim()) lookPaint(); return; }
  lookSet({ ...lookNow(), [k]: Look.hex(c) }); lookPaint();
});
document.addEventListener('keydown', (e) => { const t = e.target; if (e.key === 'Enter' && t && t.dataset && t.dataset.lookhex) t.blur(); });
Object.assign(A, {
  appearance: () => { lookFromSet = !!$('#setBody'); appearanceDialog(); },
  lookDone: () => { if (lookFromSet) { lookFromSet = false; libraryDialog('appearance'); } else closeOverlay(); },
  lookTheme: (el) => { const t = Look.THEMES.find((x) => x.id === el.dataset.id); if (t) { lookSet({ ...lookNow(), bg: t.bg, music: t.music, video: t.video }); lookPaint(); } }, // a theme is colors: layout and size stay
  lookStyle: (el) => { const t = Look.STYLES.find((x) => x.id === el.dataset.id); if (t) { lookSet({ bg: t.bg, music: t.music, video: t.video, layout: t.layout, size: t.size, skin: t.skin }); lookPaint(); } },
  lookLayout: (el) => { lookSet({ ...lookNow(), layout: el.dataset.id }); lookPaint(); },
  lookSize: (el) => { lookSet({ ...lookNow(), size: el.dataset.id }); lookPaint(); },
  lookTab: (el) => {
    const box = $('#apBox'); if (!box || !LOOK_TABS.some((t) => t[0] === el.dataset.id)) return;
    lookTab = box.dataset.tab = el.dataset.id;
    for (const b of $$('.ap-tabs button', box)) { const on = b.dataset.id === lookTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
    box.scrollTop = 0;
  },
  // "Reset to default" is about the tab that is open: the usual colors, or the Standard layout and size
  lookReset: () => { const n = lookNow(); lookSet(lookTab === 'styles' ? Look.DEFAULT : lookTab === 'layout' ? { bg: n.bg, music: n.music, video: n.video, skin: n.skin } : { ...n, ...Look.DEFAULT }); lookPaint(); },
});
