// Version 1.17.0 : sous-menu « pays » sous les onglets Europe et Monde.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
function load() {
  const ctx = { self: {}, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: () => Promise.reject(new TypeError('hors ligne')) };
  vm.createContext(ctx);
  vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
  return ctx.self.AP;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const A = (id, nc, co, cat, d) => ({ id, nc, co, cat, d: d || '2026-12-0' + (id % 9 + 1), p: 'produit ' + id });
const DATA = { alerts: [
  A(1, 'Allemagne', 'Chine', 'Jouets'), A(2, 'Allemagne', 'Chine', 'Jouets'), A(3, 'Allemagne', 'Allemagne', 'Cosmétiques'),
  A(4, 'France', 'Chine', 'Jouets'), A(5, 'Italie', 'Inconnu', 'Alimentation'), A(6, 'Italie', 'Italie', 'Alimentation'),
  A(7, 'European Commission', 'Chine', 'Jouets'), A(8, 'Suède', '', 'Jouets')
] };

test('pays qui a signalé : France d’abord, puis du plus fréquent au moins fréquent', () => {
  const AP = load();
  assert.deepStrictEqual(plain(AP.euPays(DATA, 'nc')), [
    ['France', 'France', 1], ['Allemagne', 'Allemagne', 3], ['Italie', 'Italie', 2],
    ['European Commission', 'Commission européenne', 1], ['Suède', 'Suède', 1]]);
  // Le nombre suit la catégorie choisie.
  assert.deepStrictEqual(plain(AP.euPays(DATA, 'nc', 'Jouets')).map((p) => p[0] + ':' + p[2]),
    ['France:1', 'Allemagne:2', 'European Commission:1', 'Suède:1']);
});

test('pays de fabrication : « Inconnu » en dernier, valeur vide ignorée', () => {
  const AP = load();
  assert.deepStrictEqual(plain(AP.euPays(DATA, 'co')).map((p) => p[0] + ':' + p[2]),
    ['Chine:4', 'Allemagne:1', 'Italie:1', 'Inconnu:1']);
});

test('filtre par pays, combiné à la catégorie et à la recherche', () => {
  const AP = load();
  assert.deepStrictEqual(plain(AP.euFilter(DATA, '', '', 'Allemagne', 'nc').map((a) => a.id)).sort(), [1, 2, 3]);
  assert.deepStrictEqual(plain(AP.euFilter(DATA, '', 'Jouets', 'Allemagne', 'nc').map((a) => a.id)).sort(), [1, 2]);
  assert.deepStrictEqual(plain(AP.euFilter(DATA, '', '', 'Chine', 'co').map((a) => a.id)).sort(), [1, 2, 4, 7]);
  assert.strictEqual(AP.euFilter(DATA, 'produit 4', '', 'Chine', 'co').length, 1);
  assert.strictEqual(AP.euFilter(DATA, '', '', '', 'nc').length, 8, 'sans pays : rien n’est masqué');
});

test('rangée des pays dans l’interface : Europe et Monde, pas France', () => {
  const html = read('index.html'), app = read('app.js');
  assert.ok(/id="paysBar" role="group" aria-label="Filtrer par pays" hidden/.test(html));
  assert.ok(html.indexOf('id="paysBar"') < html.indexOf('id="cats"'), 'pays au-dessus des catégories');
  assert.ok(/data-eupays-mode/.test(app) && /S\.euPaysMode === 'co' \? 'nc' : 'co'/.test(app), 'bascule signalé par / fabriqué en');
  assert.ok(/AP\.euFilter\(S\.eu, S\.q, S\.euCat, S\.euPays, S\.euPaysMode\)/.test(app));
  assert.ok(/S\.zone === 'monde' && S\.monde\) \{\s*bar\.innerHTML = '<span class="chip-lbl">Pays<\/span>' \+ paysChip\('data-pays'/.test(app), 'Monde : pays dans la même rangée');
  assert.ok(/else \{ bar\.hidden = true; bar\.innerHTML = ''; \}/.test(app), 'France : pas de rangée pays');
});
