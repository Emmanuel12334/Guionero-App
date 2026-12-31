#!/usr/bin/env node
'use strict';
// Crea sw.js con la lista exacta de archivos de la app y su huella. «--comprobar» solo dice si está al día.
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f));
const sha = data => createHash('sha256').update(data).digest('hex');
const html = read('index.html').toString('utf8');
const urls = new Set(['./index.html', './otra-pestana.html', './manifest.webmanifest', './iconos/icono-192.png', './ortografia/es.bin', './ortografia/otros.txt', './ortografia/en.bin', './ortografia/vos.bin', './ortografia/frecuentes.txt']);
for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="(\.\/guionero-[^"]+\.(?:js|css)[^"]*)"/g)) urls.add(m[1]);
const files = {};
for (const url of [...urls].sort()) files[url] = sha(read(url.replace(/^\.\//, '').replace(/\?.*$/, '')));
const sdk = read('guionero-account.js').toString('utf8').match(/firebaseSdkVersion \|\| '([\d.]+)'/)[1];
const firebase = ['app', 'auth', 'database'].map(n => 'https://www.gstatic.com/firebasejs/' + sdk + '/firebase-' + n + '.js');
const template = read('scripts/sw-plantilla.js').toString('utf8');
const date = read('CHANGELOG.md').toString('utf8').match(/— (\d{4}-\d{2}-\d{2})/)[1];
const version = date + '-' + sha(template + JSON.stringify(files) + JSON.stringify(firebase)).slice(0, 8);
const out = template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files, null, 2)).replace('__FIREBASE__', JSON.stringify(firebase, null, 2));
const target = path.join(root, 'sw.js');
if (process.argv.includes('--comprobar')) {
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== out) { console.error('ERROR: sw.js no está al día. Ejecuta: node scripts/crear-sw.js'); process.exit(1); }
  console.log('sw.js está al día · ' + version);
} else { fs.writeFileSync(target, out); console.log('sw.js · ' + version + ' · ' + Object.keys(files).length + ' archivos'); }
