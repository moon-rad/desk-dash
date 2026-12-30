// Monta duas pastas a partir de src/:
//   www/  -> vai dentro do APK: index.html (porta de entrada) + app.html (app embutido) + fontes
//   site/ -> vai para o GitHub Pages: index.html (o app) + fontes (o APK baixa as atualizações daqui)
// A fonte Montserrat é embutida para funcionar offline.
import fs from 'node:fs';
import path from 'node:path';
import { webIcon } from './web-icons.mjs';

const root = path.resolve(import.meta.dirname, '..');
const www = path.join(root, 'www');
const site = path.join(root, 'site');
for (const dir of [www, site]) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'fonts'), { recursive: true });
}

const fontFile = 'montserrat-latin-wght-normal.woff2';
for (const dir of [www, site]) {
  fs.copyFileSync(path.join(root, 'node_modules', '@fontsource-variable/montserrat', 'files', fontFile), path.join(dir, 'fonts', fontFile));
}

let html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');

const stampFrom = 'name="deskdash-build" content="dev"';
if (!html.includes(stampFrom)) throw new Error('Marca de versão (deskdash-build) não encontrada em src/index.html');
const build = process.env.BUILD_ID || new Date().toISOString();
html = html.replace(stampFrom, `name="deskdash-build" content="${build}"`);

fs.writeFileSync(path.join(www, 'app.html'), html);
fs.copyFileSync(path.join(root, 'src', 'loader.html'), path.join(www, 'index.html'));
fs.writeFileSync(path.join(site, 'index.html'), html);

/* imagens de fundo dos temas: src/mn-*.webp (minimalista) e src/os-*.webp (painel) -> img/ */
for (const f of fs.readdirSync(path.join(root, 'src')).filter(f => /^(mn|os)-.*\.webp$/.test(f))) {
  for (const dir of [www, site]) { fs.mkdirSync(path.join(dir, 'img'), { recursive: true }); fs.copyFileSync(path.join(root, 'src', f), path.join(dir, 'img', f)); }
}

/* PWA (só no site): manifesto, ícones e service worker. O APK não usa nada disto. */
fs.mkdirSync(path.join(site, 'icons'), { recursive: true });
for (const size of [180, 192, 512]) fs.writeFileSync(path.join(site, 'icons', `icon-${size}.png`), webIcon(size, false));
fs.writeFileSync(path.join(site, 'icons', 'maskable-512.png'), webIcon(512, true));
fs.writeFileSync(path.join(site, 'manifest.webmanifest'), JSON.stringify({
  name: 'Desk Dash', short_name: 'Desk Dash', description: 'Painel ambiente de mesa: relógio, clima, música, agenda e foco.',
  lang: 'pt-BR', start_url: './', scope: './', display: 'standalone', display_override: ['window-controls-overlay', 'fullscreen', 'standalone'],
  orientation: 'any', background_color: '#000000', theme_color: '#000000',
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}, null, 2));
/* rede primeiro (sempre a versão nova quando há internet), cache como reserva para abrir offline */
fs.writeFileSync(path.join(site, 'sw.js'), `const CACHE = 'deskdash-v1';
const SHELL = ['./', 'fonts/${fontFile}', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const key = r.mode === 'navigate' ? './' : r;
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
    return res;
  }).catch(() => caches.match(key).then(m => m || Response.error())));
});
`);
console.log('www/ e site/ prontos (versão ' + build + ')');
