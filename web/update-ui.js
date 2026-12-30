/* Automatic updates (friend edition): status in Settings > About, and a prompt when a new version is ready. */
'use strict';
const UPD = { st: null, told: null };
function updateHTML() {
  const s = UPD.st;
  if (hs.local) return '<div class="toggle-row"><div style="flex:1"><b>Web version</b><span>Your files, playlists and history stay in this browser on this computer. Nothing is uploaded. This page updates itself.</span></div></div>';
  if (hs.web) return '<div class="toggle-row"><div style="flex:1"><b>Updates</b><span>Chrome always shows the version installed on your computer.</span></div></div>';
  if (!s || !s.on) return hs.edition === 'friend' ? '<div class="toggle-row"><div style="flex:1"><b>Updates</b><span>This copy can\u2019t update itself. Install Homestage with the setup file (on a Mac: move it to Applications) to get updates automatically.</span></div></div>' : '';
  const msg = { checking: 'Checking for updates\u2026', downloading: `Downloading version ${esc(s.version || '')}\u2026 ${s.percent || 0}%`, ready: hs.edition === 'friend' && !/Mac/.test(navigator.platform) ? `Version ${esc(s.version || '')} is ready. It installs when you restart Homestage.` : `Version ${esc(s.version || '')} is in your Downloads. Press Restart now to install it.`, current: 'Homestage is up to date.', error: 'Couldn\u2019t check for updates right now. Homestage tries again later.' }[s.status] || 'Homestage checks for updates by itself and installs them when you restart it.';
  const btn = s.status === 'ready' ? '<button class="btn accent" data-action="updInstall">Restart now</button>' : `<button class="pill" data-action="updCheck" ${s.status === 'checking' || s.status === 'downloading' ? 'disabled' : ''}>Check now</button>`;
  return `<div class="toggle-row" id="updRow"><div style="flex:1"><b>Updates</b><span>${msg}</span></div>${btn}</div>`;
}
function updRedraw() {
  const r = document.getElementById('updRow');
  if (r) r.outerHTML = updateHTML();
  const s = UPD.st;
  if (s && s.status === 'ready' && UPD.told !== s.version) { UPD.told = s.version; toast(hs.edition === 'friend' && !/Mac/.test(navigator.platform) ? `Homestage ${s.version} is ready. Restart from Settings, About, or it installs next time you close Homestage.` : `Homestage ${s.version} is ready to install. Open Settings, About and press Restart now.`, 8000); }
}
if (hs.onUpdate) hs.onUpdate((s) => { UPD.st = s; updRedraw(); });
(async () => { try { const ai = await hs.appInfo(); UPD.st = ai && ai.update; } catch {} })();
Object.assign(A, {
  updCheck: async () => { UPD.st = await hs.updateCheck(); updRedraw(); },
  updInstall: () => hs.updateInstall(),
});
