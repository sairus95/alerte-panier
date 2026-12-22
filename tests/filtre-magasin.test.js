// Version 1.21.0 : rangée « Magasin » dans la liste des rappels (France). Met en avant, ne masque jamais.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function load() {
  const ctx = { self: {}, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: () => Promise.reject(new TypeError('hors ligne')) };
  vm.createContext(ctx);
  vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
  return ctx.self.AP;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const R = (id, distrib, cat, ended) => ({ id, distrib, cat: cat || 'Alimentation', ended: !!ended, date: '2026-12-10', gtins: [], title: id });
const RECS = [R('a', 'Lidl'), R('b', 'LIDL, Carrefour Market'), R('c', 'Lidl', 'Jouets'), R('d', 'Carrefour', 'Alimentation', true),
  R('e', 'Tous distributeurs'), R('f', 'Auchan'), R('f', 'Auchan')];

test('enseignes : les miennes d’abord, puis les plus citées ; terminés et doublons non comptés', () => {
  const AP = load(), l = plain(AP.storeChoices(RECS, ['auchan', 'picard']));
  assert.deepStrictEqual(l.slice(0, 4), [['auchan', 'Auchan', 1], ['picard', 'Picard', 0], ['lidl', 'Lidl', 3], ['carrefour', 'Carrefour', 1]]);
  assert.strictEqual(l.length, AP.ENSEIGNES.length, 'chaque enseigne une fois, même sans rappel');
  assert.strictEqual(new Set(l.map((x) => x[0])).size, l.length);
});

test('le nombre suit la catégorie ; une enseigne hors liste reste proposée', () => {
  const AP = load();
  assert.deepStrictEqual(plain(AP.storeChoices(RECS, [], 'Jouets'))[0], ['lidl', 'Lidl', 1]);
  assert.deepStrictEqual(plain(AP.storeChoices([R('z', 'Epi Bio Nantes')], ['x:epi bio']))[0], ['x:epi bio', 'Epi Bio', 1]);
  assert.ok(plain(AP.storeChoices([], [])).every((x) => x[2] === 0));
});

test('interface : rangée dans la barre de recherche, choix temporaire, rien de masqué', () => {
  const html = read('index.html'), app = read('app.js');
  assert.ok(html.indexOf('id="magBar"') > 0 && html.indexOf('id="magBar"') < html.indexOf('id="cats"'));
  assert.match(app, /d\.mag !== undefined\) toggleMag\(d\.mag\)/);
  const body = app.slice(app.indexOf('function showStore('), app.indexOf('function storeBar('));
  assert.ok(!/S\.prefs|saveP/.test(body), 'les magasins enregistrés ne changent pas');
  assert.match(app, /function storeFilter\(\) \{\n\s+filterFrom\(liveItems\(\)/);
  assert.match(app, /grp\('Distribution large ou non précisée', g\[1\]/);
  assert.match(app, /grp\('Autres rappels', g\[0\]\)/);
});

// 1.21.1 : RappelConso publie « alimentation », la fiche affiche « Alimentation » : le filtre ne trouvait rien.
test('filtres additionnés : catégorie telle que publiée, mots dans n’importe quel ordre', () => {
  const AP = load(), r = Object.assign(R('fromage de chèvre', 'Lidl, Carrefour', 'Alimentation'), { brand: 'Exemple' });
  assert.ok(AP.matchRecall(r, '', 'alimentation'));
  assert.ok(AP.matchRecall(r, 'carrefour chevre', 'alimentation'));
  assert.ok(!AP.matchRecall(r, 'chevre auchan', 'alimentation'));
  assert.ok(!AP.matchRecall(r, 'chevre', 'hygiène-beauté'));
  assert.ok(!AP.sameCat('', ''));
  assert.deepStrictEqual(plain(AP.storeChoices(RECS, [], 'alimentation'))[0], ['lidl', 'Lidl', 2]);
});

test('aucune comparaison de catégorie sensible aux majuscules', () => {
  assert.ok(!/r\.cat === |cats[^\n]*indexOf\(r\.cat\)/.test(read('app.js') + read('core.js')));
  const app = read('app.js'), body = app.slice(app.indexOf('function showStore('), app.indexOf('function storeBar('));
  assert.ok(!/weekOn = false/.test(body), 'magasin et 7 derniers jours se combinent');
});
