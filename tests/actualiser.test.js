// Version 1.18.1 : listes Europe et Monde retéléchargées après une mise à jour de l'application, et bouton « Actualiser ».
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function load(version) {
  const ctx = { self: { LOTCHECK_VERSION: { version, build: 0 } }, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: () => Promise.reject(new TypeError('hors ligne')) };
  vm.createContext(ctx);
  vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
  return ctx.self.AP;
}

test('cache des listes partagées : 6 h ET même version de l’application', () => {
  const AP = load('1.18.1'), now = Date.now(), data = { alerts: [] };
  assert.strictEqual(AP.sharedFresh({ at: now - 3600000, data, app: '1.18.1' }, now), true);
  assert.strictEqual(AP.sharedFresh({ at: now - 7 * 3600000, data, app: '1.18.1' }, now), false, 'plus de 6 h');
  assert.strictEqual(AP.sharedFresh({ at: now - 60000, data, app: '1.18.0' }, now), false, 'application mise à jour depuis');
  assert.strictEqual(AP.sharedFresh({ at: now - 60000, data }, now), false, 'fichier enregistré par une version sans ce champ');
  assert.strictEqual(AP.sharedFresh(null, now), false);
});

test('bouton « Actualiser » et date des données sous Europe et Monde', () => {
  const app = read('app.js');
  assert.ok(/function dataBar\(zone, generated, at\)/.test(app));
  assert.ok(/dataBar\('eu', S\.eu\.generated, S\.euAt\)/.test(app));
  assert.ok(/dataBar\('monde', S\.monde\.generated, S\.mondeAt\)/.test(app));
  assert.ok(/else if \(d\.reload\) reloadZone\(d\.reload\)/.test(app));
  assert.ok(/await loadMonde\(true\)/.test(app) && /await loadEU\(true\)/.test(app), 'téléchargement forcé');
  assert.ok(/var n = \{ at: Date\.now\(\), data: d, app: appVersion\(\) \}/.test(read('core.js')), 'version enregistrée avec le fichier');
});
