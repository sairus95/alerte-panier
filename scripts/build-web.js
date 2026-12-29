// Copie les fichiers de l'application web dans www/, le dossier embarqué dans l'APK.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
const files = ['index.html', 'styles.css', 'version.js', 'core.js', 'approche.js', 'quotidien.js', 'tuto.js', 'app.js', 'sw.js', 'manifest.webmanifest', 'lib', 'icons', 'ocr'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const f of files) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
console.log('www/ prêt :', files.join(', '));
