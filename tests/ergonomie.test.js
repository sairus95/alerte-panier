// Version 1.12.0 : onglet Santé (ANSM) retiré, interface réorganisée.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('onglet Santé (ANSM) retiré de l’application, des données et de l’APK', () => {
  const html = read('index.html'), app = read('app.js'), core = read('core.js');
  assert.deepStrictEqual(Array.from(html.matchAll(/data-zone="([a-z]+)"/g), (m) => m[1]), ['fr', 'eu', 'monde']); // onglet Monde ajouté en 1.16.0
  assert.ok(!/ansm/i.test(html), 'plus de lien ni de mention de l’ANSM dans l’interface');
  assert.ok(!/loadSante|renderSante|santeFilter|ansm-/.test(app + core), 'plus de code pour l’onglet Santé');
  assert.ok(!fs.existsSync(path.join(root, 'scripts', 'ansm.js')) && !fs.existsSync(path.join(root, 'scripts', 'build-ansm.js')));
  const donnees = read('.github/workflows/donnees.yml'), apk = read('.github/workflows/android.yml');
  assert.ok(!/build-ansm|scripts\/ansm/.test(donnees), 'plus de relevé ANSM');
  assert.ok(/rm -rf ansm/.test(donnees), 'l’ancien fichier ansm/ est retiré de la branche donnees');
  assert.ok(!/ansm/.test(apk), 'plus de copie ANSM dans l’APK');
  assert.ok(/kv\.set\('sante', null\)/.test(app), 'ancienne liste ANSM libérée sur le téléphone');
});

test('réglages en rubriques repliables, avec une ligne d’état', () => {
  const html = read('index.html');
  const sects = Array.from(html.matchAll(/<details class="sect"[^>]*>/g)).length;
  assert.ok(sects >= 6, 'rubriques repliables : ' + sects);
  assert.ok(/<details class="sect" id="sectAlerts" open>/.test(html), 'Alertes ouverte par défaut');
  for (const id of ['sumAlerts', 'sumFoyer', 'sumIdx', 'sumUpd']) assert.ok(html.includes('id="' + id + '"'), id);
  // Tous les éléments utilisés par le code existent toujours.
  for (const id of ['notif', 'bgCheck', 'aProd', 'aTicket', 'aStore', 'aCat', 'aFoyer', 'followCats', 'foyer', 'profAdd', 'pName', 'pKind', 'pAllerg', 'pFragile',
    'riskList', 'idxInfo', 'idxBtn', 'updSet', 'updTxt', 'updBtn', 'updProg', 'autoUpd', 'bugBtn', 'installSet', 'installTxt', 'installBtn', 'wipe',
    'autoStore', 'autoStoreInfo', 'apCard', 'apOn', 'apTxt', 'apActs', 'habs', 'habInfo', 'ens', 'stores', 'locBtn', 'current', 'storeErr',
    'checkAll', 'products', 'dems', 'history', 'finderIdle', 'camBtn', 'q', 'cats', 'list', 'more', 'zone', 'storeBar', 'alerts'])
    assert.ok(html.includes('id="' + id + '"'), 'élément manquant : #' + id);
});

test('navigation : onglet Réglages, recherche accessible en faisant défiler, formulaire du foyer replié', () => {
  const html = read('index.html'), app = read('app.js'), css = read('styles.css');
  assert.ok(/data-v="reglages"><svg><use href="#i-gear"\/><\/svg><span>Réglages<\/span>/.test(html));
  assert.ok(/<div class="toolbar" id="toolbar">[\s\S]*id="searchForm"[\s\S]*id="cats"/.test(html), 'recherche et catégories dans la barre collante');
  assert.ok(/\.toolbar\{position:sticky;top:var\(--toph/.test(css));
  assert.ok(/<form id="profAdd" class="prof-add" hidden>/.test(html) && html.includes('id="profOpen"'));
  assert.ok(/function initErgo\(\)/.test(app) && /initErgo\(\);/.test(app));
  assert.ok(html.includes('id="qClear"'), 'bouton pour effacer la recherche');
});

test('enseignes : les plus courantes et celles suivies d’abord, le reste sur demande', () => {
  const app = read('app.js');
  assert.ok(/const ENS_FIRST = 12/.test(app));
  assert.ok(/S\.ensAll \|\| i < ENS_FIRST \|\| on\(e\)/.test(app), 'une enseigne suivie reste toujours visible');
  assert.ok(/\[data-ens-all\]/.test(app));
});
