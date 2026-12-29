// Nom de l'application (1.20.0) : « Alerte Panier », comme au début du projet, à la demande de l'utilisateur.
// Les noms techniques « LotCheck » restent : changer l'identifiant Android empêcherait la mise à jour par-dessus
// l'application installée et ferait perdre les données. Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NAME = 'Alerte Panier';

test('nom affiché : écran d’accueil, onglet, icône Android, widgets, installation web', () => {
  const html = read('index.html');
  assert.match(html, /<title>Alerte Panier<\/title>/);
  assert.match(html, /<span>Alerte Panier<\/span>/);
  const man = JSON.parse(read('manifest.webmanifest'));
  assert.strictEqual(man.short_name, NAME);
  assert.match(man.name, /^Alerte Panier/);
  assert.strictEqual(JSON.parse(read('capacitor.config.json')).appName, NAME);
  const strings = read('android/app/src/main/res/values/strings.xml');
  assert.match(strings, /<string name="app_name">Alerte Panier<\/string>/);
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:label="Alerte Panier"/);
  assert.match(read('android/app/src/main/res/layout/widget_lotcheck.xml'), /android:text="Alerte Panier · rappels"/);
});

test('plus aucun « LotCheck » visible dans l’application', () => {
  const visible = ['index.html', 'app.js', 'core.js', 'approche.js', 'quotidien.js', 'tuto.js', 'manifest.webmanifest',
    'android/app/src/main/res/values/strings.xml', 'android/app/src/main/res/layout/widget_lotcheck.xml', 'android/app/src/main/res/layout/widget_ticket.xml'];
  visible.forEach((f) => assert.ok(!/\bLotCheck\b/.test(read(f)), f));
  // Élision française : « d’Alerte Panier », jamais « de Alerte Panier ».
  ['index.html', 'app.js', 'approche.js', 'quotidien.js', 'tuto.js'].forEach((f) => assert.ok(!/\b(de|que) Alerte Panier/.test(read(f)), f));
});

test('noms techniques inchangés : mise à jour par-dessus et données gardées', () => {
  const gradle = read('android/app/build.gradle');
  assert.match(gradle, /applicationId "io\.github\.sairus95\.lotcheck"/);
  assert.strictEqual(JSON.parse(read('capacitor.config.json')).appId, 'io.github.sairus95.lotcheck');
  assert.match(read('core.js'), /'alerte-panier'/, 'base IndexedDB');
  assert.match(read('android/app/src/main/java/io/github/sairus95/lotcheck/MainActivity.java'), /LotCheckSysteme|SystemePlugin/);
});

test('fichier APK « AlertePanier-<version>.apk », toujours accepté par la mise à jour automatique', () => {
  const yml = read('.github/workflows/android.yml');
  assert.match(yml, /"AlertePanier-\$VERSION_NAME\.apk"/);
  assert.match(yml, /--title "Alerte Panier \$VERSION_NAME \(Android\)"/);
  const vm = require('node:vm'), ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
  vm.createContext(ctx);
  vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
  const apk = ctx.self.AP.releaseApk({ assets: [{ name: 'AlertePanier-1.20.0.apk', size: 6e6, browser_download_url: 'https://github.com/sairus95/alerte-panier/releases/download/v1.20.0/AlertePanier-1.20.0.apk' }] });
  assert.ok(apk && apk.name === 'AlertePanier-1.20.0.apk');
});
