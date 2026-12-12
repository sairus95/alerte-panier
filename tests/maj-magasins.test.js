// Tests de la recherche des magasins (OpenStreetMap) et de la mise à jour automatique de l'APK.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'version.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
const AP = ctx.self.AP;
const plain = (o) => JSON.parse(JSON.stringify(o));

test('requête Overpass : toute la zone, sans limite de nombre', () => {
  const q = AP.overpassQuery(48.85661, 2.35222, 3000);
  assert.match(q, /^\[out:json\]\[timeout:25\];/);
  assert.match(q, /around:3000,48\.8566,2\.3522\)/);
  assert.match(q, /out center tags;$/);
  assert.doesNotMatch(q, /out center tags \d+/);
  assert.match(q, /"\^\(supermarket\|hypermarket\|convenience\|organic\)\$"/);
  for (const t of ['toys', 'pet', 'chemist', 'doityourself', 'cosmetics', 'sports', 'electronics']) assert.ok(!q.includes(t), t);
  const java = fs.readFileSync(path.join(root, 'android/app/src/main/java/io/github/sairus95/lotcheck/approche/ApprocheEngine.java'), 'utf8');
  assert.ok(java.includes('"^(supermarket|hypermarket|convenience|organic)$"'), 'même liste dans l’alerte à l’approche');
});

test('magasins : seulement supermarchés, hypermarchés, supérettes et bio d’enseigne', () => {
  const lat = 48.8566, lon = 2.3522;
  const N = (id, dLat, tags) => ({ type: 'node', id, lat: lat + dLat, lon, tags });
  const json = { elements: [
    N(1, 0.001, { shop: 'supermarket', name: 'Intermarché Super' }),
    N(2, 0.002, { shop: 'supermarket', name: 'Supermarché Chez Paul' }), // supermarché indépendant : gardé
    N(3, 0.003, { shop: 'hypermarket', name: 'E.Leclerc' }),
    N(4, 0.004, { shop: 'convenience', name: 'Carrefour City' }), // supérette d'enseigne : gardée
    N(5, 0.005, { shop: 'convenience', name: 'Alimentation générale' }), // indépendante : écartée
    N(6, 0.006, { shop: 'organic', name: 'Biocoop' }),
    N(7, 0.007, { shop: 'toys', name: 'King Jouet' }),
    N(8, 0.008, { shop: 'doityourself', name: 'Leroy Merlin' }),
    N(9, 0.009, { shop: 'pet', name: 'Maxi Zoo' }),
    N(10, 0.010, { name: 'Carrefour' }) // sans type de magasin
  ] };
  const s = plain(AP.parseStores(json, lat, lon, 25));
  assert.deepStrictEqual(s.map((x) => x.name), ['Intermarché Super', 'Supermarché Chez Paul', 'E.Leclerc', 'Carrefour City', 'Biocoop']);
  assert.deepStrictEqual(s.map((x) => x.shop), ['supermarket', 'supermarket', 'hypermarket', 'convenience', 'organic']);
  assert.strictEqual(s[0].key, 'intermarche');
});

test('magasins : enseignes reconnues, triés par distance, doublons retirés', () => {
  const lat = 48.8566, lon = 2.3522;
  const json = { elements: [
    { type: 'node', id: 1, lat: 48.8600, lon: 2.3522, tags: { shop: 'supermarket', name: 'Carrefour Market', brand: 'Carrefour Market' } },
    { type: 'way', id: 2, center: { lat: 48.8570, lon: 2.3522 }, tags: { shop: 'supermarket', name: 'Lidl' } },
    { type: 'node', id: 3, lat: 48.8571, lon: 2.3522, tags: { shop: 'supermarket', name: 'Lidl' } }, // même magasin (nœud + bâtiment)
    { type: 'node', id: 4, lat: 48.8580, lon: 2.3522, tags: { shop: 'convenience', name: 'Épicerie du coin' } },
    { type: 'node', id: 5, lat: 48.8590, lon: 2.3522, tags: { shop: 'supermarket' } }, // sans nom : écarté
    { type: 'node', id: 6, tags: { shop: 'supermarket', name: 'Auchan' } } // sans position : écarté
  ] };
  const s = plain(AP.parseStores(json, lat, lon, 25));
  // L'épicerie indépendante (supérette sans enseigne connue) n'est plus proposée.
  assert.deepStrictEqual(s.map((x) => x.name), ['Lidl', 'Carrefour Market']);
  assert.strictEqual(s[0].key, 'lidl');
  assert.strictEqual(s[1].key, 'carrefour');
  assert.ok(Math.abs(s[1].dist - 378) < 5);
  assert.strictEqual(AP.parseStores({ elements: [] }, lat, lon).length, 0);
  assert.strictEqual(AP.parseStores(null, lat, lon).length, 0);
});

test('version.js et package.json ont la même version', () => {
  const pkg = require(path.join(root, 'package.json'));
  assert.strictEqual(ctx.self.LOTCHECK_VERSION.version, pkg.version);
  assert.strictEqual(ctx.self.LOTCHECK_VERSION.build, 0); // réécrit à la compilation
  assert.match(fs.readFileSync(path.join(root, 'version.js'), 'utf8'), /build: 0 }/); // motif remplacé par les workflows
});

test('comparaison des versions', () => {
  assert.strictEqual(AP.cmpVersion('1.4.0', '1.3.9'), 1);
  assert.strictEqual(AP.cmpVersion('1.10.0', '1.9.0'), 1);
  assert.strictEqual(AP.cmpVersion('1.4', '1.4.0'), 0);
  assert.strictEqual(AP.cmpVersion('1.3.0', '1.4.0'), -1);
  assert.ok(AP.isNewer({ version: '1.4.0', build: 3 }, { version: '1.3.0', build: 50 }));
  assert.ok(AP.isNewer({ version: '1.4.0', build: 51 }, { version: '1.4.0', build: 50 })); // même version republiée
  assert.ok(!AP.isNewer({ version: '1.4.0', build: 50 }, { version: '1.4.0', build: 50 }));
  assert.ok(!AP.isNewer({ version: '1.3.0', build: 99 }, { version: '1.4.0', build: 1 }));
  assert.ok(!AP.isNewer(null, { version: '1.4.0', build: 1 }));
});

// Notes telles que les écrit le workflow APK (bloc heredoc), avec des valeurs d'exemple.
function notesFromWorkflow(version, build) {
  const y = fs.readFileSync(path.join(root, '.github', 'workflows', 'android.yml'), 'utf8');
  const block = y.split('cat > notes.md <<NOTES')[1].split(/\n\s*NOTES\n/)[0];
  return block.split('\n').map((l) => l.replace(/^ {10}/, '')).join('\n')
    .replace(/\$VERSION_NAME/g, version).replace(/\$VERSION_CODE/g, build)
    .replace(/\$\{GITHUB_SHA::7\}/g, 'abc1234').replace(/\$SIGNING/g, 'cle de test');
}

test('release : ligne lotcheck-build lue dans les vraies notes du workflow', () => {
  const rel = { tag_name: 'v1.4.0', body: notesFromWorkflow('1.4.0', 57), html_url: 'https://github.com/sairus95/alerte-panier/releases/tag/v1.4.0',
    assets: [{ name: 'LotCheck-1.4.0.apk', size: 4600000, browser_download_url: 'https://github.com/sairus95/alerte-panier/releases/download/v1.4.0/LotCheck-1.4.0.apk' }] };
  assert.deepStrictEqual(plain(AP.releaseBuild(rel)), { version: '1.4.0', build: 57 });
  const u = plain(AP.updateFrom(rel, { version: '1.4.0', build: 40 }));
  assert.strictEqual(u.available, true);
  assert.strictEqual(u.url, rel.assets[0].browser_download_url);
  assert.strictEqual(u.size, 4600000);
  assert.strictEqual(AP.updateFrom(rel, { version: '1.4.0', build: 57 }).available, false);
});

test('release sans ligne (anciennes versions) : version de l’étiquette, build 0', () => {
  const rel = { tag_name: 'v1.3.0', body: 'LotCheck 1.3.0', assets: [{ name: 'LotCheck-1.3.0.apk', browser_download_url: 'https://github.com/sairus95/alerte-panier/releases/download/v1.3.0/LotCheck-1.3.0.apk' }] };
  assert.deepStrictEqual(plain(AP.releaseBuild(rel)), { version: '1.3.0', build: 0 });
  assert.strictEqual(AP.updateFrom(rel, { version: '1.4.0', build: 3 }).available, false);
});

test('sécurité : seul un APK hébergé dans les releases du dépôt est proposé', () => {
  const bad = { tag_name: 'v9.0.0', body: '<!-- lotcheck-build: {"version":"9.0.0","build":1} -->', assets: [
    { name: 'LotCheck.apk', browser_download_url: 'https://exemple.com/LotCheck.apk' },
    { name: 'notes.txt', browser_download_url: 'https://github.com/sairus95/alerte-panier/releases/download/v9/notes.txt' },
    { name: 'x.apk', browser_download_url: 'https://github.com/autre/depot/releases/download/v9/x.apk' }] };
  assert.strictEqual(AP.releaseApk(bad), null);
  assert.strictEqual(AP.updateFrom(bad, { version: '1.0.0', build: 0 }).available, false);
  assert.strictEqual(AP.releaseBuild({ body: '<!-- lotcheck-build: {abîmé} -->', tag_name: 'v2.0.0' }).version, '2.0.0');
});

test('chaque fichier du service worker est copié par la compilation web et par GitHub Pages', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const shell = sw.match(/SHELL = \[([^\]]*)\]/)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1)).filter((x) => x !== './' && !x.includes('/'));
  const web = fs.readFileSync(path.join(root, 'scripts', 'build-web.js'), 'utf8');
  const pages = fs.readFileSync(path.join(root, '.github', 'workflows', 'pages.yml'), 'utf8');
  for (const f of shell) {
    assert.ok(fs.existsSync(path.join(root, f)), f + ' existe');
    assert.ok(web.includes("'" + f + "'"), f + ' dans build-web.js');
    assert.ok(new RegExp('cp -r [^\\n]*\\b' + f.replace('.', '\\.') + '\\b').test(pages), f + ' dans pages.yml');
  }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('version.js') < html.indexOf('app.js'), 'version.js chargé avant app.js');
});

test('serveurs Overpass : distincts, identiques côté APK (Java) et web', () => {
  const s = Array.from(AP.OVERPASS_SERVERS);
  const hosts = s.map((u) => new URL(u).host);
  assert.strictEqual(new Set(hosts).size, hosts.length);
  assert.ok(!hosts.includes('overpass.kumi.systems'), 'kumi.systems = private.coffee');
  assert.ok(AP.overpassRegional(s[0]) && !AP.overpassRegional(s[1]));
  const java = fs.readFileSync(path.join(root, 'android/app/src/main/java/io/github/sairus95/lotcheck/systeme/OverpassRules.java'), 'utf8');
  const jl = java.match(/SERVERS = \{([\s\S]*?)\};/)[1].match(/"(https:[^"]+)"/g).map((x) => x.slice(1, -1));
  assert.deepStrictEqual(jl, s);
  for (const c of [429, 502, 503, 504]) assert.ok(AP.overpassRetryable(c));
  for (const c of [200, 400, 406, 500]) assert.ok(!AP.overpassRetryable(c));
});

test('réponses Overpass : JSON, vide, page HTML d’erreur, délai du serveur', () => {
  const ok = AP.overpassAnswer('﻿ {"version":0.6,"elements":[{"type":"node","id":1}]}');
  assert.strictEqual(ok.error, undefined);
  assert.strictEqual(ok.empty, false);
  assert.strictEqual(AP.overpassAnswer('{"elements":[]}').empty, true);
  assert.match(AP.overpassAnswer('<!DOCTYPE HTML><html><head><title>500 Internal Server Error</title></head><body><h1>Internal Server Error</h1></body></html>').error,
    /^réponse illisible \(500 Internal Server Error/);
  assert.strictEqual(AP.overpassAnswer('{"elements":[],"remark":"runtime error: Query timed out in \\"query\\" at line 1 after 26 seconds."}').error, 'serveur saturé (délai dépassé)');
  assert.strictEqual(AP.overpassAnswer('').error, 'réponse illisible (vide)');
  assert.strictEqual(AP.overpassAnswer('{"elements":[').error, 'réponse illisible (JSON incomplet)');
  assert.ok(AP.textSnippet('x'.repeat(200)).length <= 60);
});

test('Android 14+ : tâches réseau déclarées avec ACCESS_NETWORK_STATE, planification protégée', () => {
  const javaDir = path.join(root, 'android/app/src/main/java');
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.java')) files.push(p); } })(javaDir);
  const src = files.map((f) => [f, fs.readFileSync(f, 'utf8')]);
  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  if (src.some(([, s]) => /setRequiredNetwork(Type)?\(/.test(s))) {
    assert.ok(manifest.includes('android.permission.ACCESS_NETWORK_STATE'), 'sans cette permission, JobScheduler lève une SecurityException (arrêt de LotCheck)');
  }
  // Chaque js.schedule(...) est dans un try : une tâche refusée ne doit jamais arrêter l'application.
  for (const [f, s] of src) {
    for (const m of s.matchAll(/js\.schedule\(/g)) {
      const before = s.slice(Math.max(0, m.index - 40), m.index);
      assert.match(before, /try \{\s*$/, path.basename(f) + ' : js.schedule hors try');
    }
  }
});

test('widget « Scanner un ticket » et raccourcis de l’icône déclarés', () => {
  const a = (f) => fs.readFileSync(path.join(root, 'android/app/src/main', f), 'utf8');
  const manifest = a('AndroidManifest.xml');
  assert.match(manifest, /android:name="\.systeme\.TicketWidgetProvider"/);
  assert.match(manifest, /android:resource="@xml\/widget_ticket_info"/);
  assert.match(manifest, /android:name="android\.app\.shortcuts"[\s\S]*?@xml\/shortcuts/);
  const sc = a('res/xml/shortcuts.xml');
  for (const x of ['lotcheck://ticket', 'lotcheck://scanner']) assert.ok(sc.includes(x), x);
  assert.match(sc, /targetClass="io\.github\.sairus95\.lotcheck\.MainActivity"/);
  // Les identifiants utilisés par le code existent dans les dispositions.
  const java = a('java/io/github/sairus95/lotcheck/systeme/WidgetProvider.java') + a('java/io/github/sairus95/lotcheck/systeme/TicketWidgetProvider.java');
  const layouts = a('res/layout/widget_lotcheck.xml') + a('res/layout/widget_ticket.xml');
  for (const m of java.matchAll(/R\.id\.([a-z_]+)/g)) assert.ok(layouts.includes('@+id/' + m[1]), 'identifiant ' + m[1]);
  for (const m of (layouts + sc).matchAll(/@drawable\/([a-z_]+)/g)) assert.ok(fs.existsSync(path.join(root, 'android/app/src/main/res/drawable', m[1] + '.xml')), 'image ' + m[1]);
  for (const m of (sc + a('res/xml/widget_ticket_info.xml')).matchAll(/@string\/([a-z_]+)/g)) assert.ok(a('res/values/strings.xml').includes('name="' + m[1] + '"'), 'texte ' + m[1]);
  // Côté application : actions des raccourcis et appareil photo natif.
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /SYS\.takeAction\(\)/);
  assert.match(app, /SYS\.captureTicket\(\)/);
});

test('textes Android : apostrophes échappées (sinon la compilation de l’APK échoue)', () => {
  const s = fs.readFileSync(path.join(root, 'android/app/src/main/res/values/strings.xml'), 'utf8');
  for (const m of s.matchAll(/<string name="([^"]+)">([\s\S]*?)<\/string>/g)) {
    assert.ok(!/(^|[^\\])['"]/.test(m[2]), m[1] + ' : apostrophe ou guillemet non échappé');
    assert.ok(!/(^|[^\\])@/.test(m[2].slice(0, 1)) , m[1]);
  }
});

test('cadre du code-barres : bande centrée à la forme d’un code EAN, toujours dans l’image', () => {
  const b = plain(AP.scanBox(400, 300)); // écran de téléphone, cadre 4:3
  assert.deepStrictEqual(b, { width: 344, height: 186 });
  assert.ok(b.width / b.height > 1.7 && b.width / b.height < 1.9);
  const big = plain(AP.scanBox(1000, 750)); assert.strictEqual(big.width, 400); // plafonné
  const flat = plain(AP.scanBox(400, 120)); assert.ok(flat.height <= 120 * 0.9 && flat.height >= 74, JSON.stringify(flat)); // image très basse
  for (const [w, h] of [[320, 240], [360, 270], [412, 309], [300, 400]]) {
    const x = AP.scanBox(w, h); assert.ok(x.width <= w && x.height <= h, w + 'x' + h);
  }
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.match(css, /#qr-shaded-region\{display:none!important\}/); // un seul cadre affiché (plus celui du lecteur)
});

test('zone analysée = fenêtre affichée, malgré le recadrage de la vidéo', () => {
  // Cadre 380 × 285 (4:3), vidéo 1920 × 1080 (16:9) affichée recadrée ; le lecteur mesure 380 × 214.
  const box = AP.scanBox(380, 285);
  const r = plain(AP.scanRegionFor(box, 380, 285, 1920, 1080, 380, 214));
  // Fenêtre affichée en pixels vidéo : échelle 285/1080 → 1239 × 690 px ; zone du lecteur en pixels vidéo :
  const vx = r.width * 1920 / 380, vy = r.height * 1080 / 214, s = 285 / 1080;
  assert.ok(vx >= box.width / s && vx <= box.width / s * 1.1, 'largeur ' + vx);
  assert.ok(vy >= box.height / s && vy <= box.height / s * 1.1, 'hauteur ' + vy);
  // Jamais plus grande que l'image du lecteur ; valeurs inconnues → cadre simple.
  const big = AP.scanRegionFor({ width: 999, height: 999 }, 380, 285, 1920, 1080, 380, 214);
  assert.ok(big.width <= 380 && big.height <= 214);
  const fb = AP.scanBox(380, 214), f2 = plain(AP.scanRegionFor(box, 380, 285, 0, 0, 380, 214));
  assert.deepStrictEqual(f2, { width: fb.width - fb.width % 2, height: fb.height - fb.height % 2 });
});

test('zone analysée toujours de dimensions paires (largeur impaire = aucun code décodé)', () => {
  for (let fw = 300; fw <= 430; fw += 7) for (const [vw, vh] of [[1920, 1080], [1280, 720], [640, 480], [1080, 1920]]) {
    const fh = Math.round(fw * 3 / 4), lw = fw, lh = Math.round(fw * vh / vw);
    const r = AP.scanRegionFor(AP.scanBox(fw, fh), fw, fh, vw, vh, lw, lh);
    assert.strictEqual(r.width % 2, 0, 'largeur ' + r.width); assert.strictEqual(r.height % 2, 0, 'hauteur ' + r.height);
  }
  const d = AP.scanRegionFor(AP.scanBox(381, 285), 381, 285, 0, 0, 381, 215);
  assert.strictEqual(d.width % 2 + d.height % 2, 0);
});
