// Monta duas pastas a partir de src/:
//   www/  -> vai dentro do APK: index.html (porta de entrada) + app.html (app embutido) + fontes
//   site/ -> vai para o GitHub Pages: index.html (o app) + fontes (o APK baixa as atualizações daqui)
// A fonte Montserrat é embutida para funcionar offline.
import fs from 'node:fs';
import path from 'node:path';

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
console.log('www/ e site/ prontos (versão ' + build + ')');
