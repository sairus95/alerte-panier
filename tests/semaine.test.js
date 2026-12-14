// Version 1.17.0 : la pastille « publiés ces 7 derniers jours » compte et liste TOUTES les fiches de la semaine.
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const SRC = read('core.js');
function load(fetchImpl) {
  const ctx = { self: {}, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: fetchImpl || (() => Promise.reject(new TypeError('hors ligne'))) };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\nself.AP = AP;', ctx);
  return ctx.self.AP;
}
const FIELDS = ['id', 'numero_fiche', 'libelle', 'marque_produit', 'categorie_produit', 'identification_produits', 'date_publication', 'date_de_fin_de_la_procedure_de_rappel']
  .map((name) => ({ name, label: name, type: /date/.test(name) ? 'datetime' : 'text' }));
// Faux serveur Opendatasoft : lignes triées de la plus récente à la plus ancienne, pages limit/offset.
function server(rows) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const u = new URL(url), reply = (o) => ({ ok: true, status: 200, json: async () => o });
    if (!/\/records$/.test(u.pathname)) return reply({ fields: FIELDS });
    const sorted = rows.slice().sort((a, b) => (a.date_publication < b.date_publication ? 1 : -1));
    const off = +(u.searchParams.get('offset') || 0), lim = +(u.searchParams.get('limit') || 10);
    return reply({ total_count: sorted.length, results: sorted.slice(off, off + lim) });
  };
  return { fetchImpl, calls };
}
const row = (i, msAgo) => ({ id: String(5000 + i), numero_fiche: 'S' + i, libelle: 'produit ' + i, marque_produit: 'marque',
  categorie_produit: 'alimentation', identification_produits: '', date_publication: new Date(Date.now() - msAgo).toISOString(),
  date_de_fin_de_la_procedure_de_rappel: '' });
const H = 3600000;

test('toutes les fiches de la semaine, au-delà des 100 dernières lignes', async () => {
  const rows = Array.from({ length: 300 }, (_, i) => row(i, i * H + H / 2)); // une fiche par heure
  const srv = server(rows);
  const AP = load(srv.fetchImpl);
  const s = await AP.loadSchema();
  srv.calls.length = 0;
  const w = await AP.fetchWeek(s);
  assert.strictEqual(w.items.length, 168, '7 × 24 fiches, pas 100');
  assert.strictEqual(w.complete, true);
  assert.ok(w.items.every((r) => AP.inWeek(r)), 'aucune fiche plus ancienne que 7 jours');
  assert.strictEqual(srv.calls.length, 2, 'arrêt à la première page qui dépasse la semaine');
  // Même règle pour le compte de secours (lignes déjà chargées).
  assert.strictEqual(AP.weekOf(w.items.concat([{ id: 'x', date: new Date(Date.now() - 8 * 24 * H).toISOString() }])).length, 168);
});

test('semaine plus longue que 1 000 lignes : liste marquée incomplète', async () => {
  const rows = Array.from({ length: 1100 }, (_, i) => row(i, i * 60000 + 30000)); // une fiche par minute
  const AP = load(server(rows).fetchImpl);
  const w = await AP.fetchWeek(await AP.loadSchema());
  assert.strictEqual(w.items.length, 1000);
  assert.strictEqual(w.complete, false);
});

test('semaine courte : une seule page', async () => {
  const rows = [row(1, H), row(2, 3 * 24 * H), row(3, 9 * 24 * H)];
  const srv = server(rows);
  const AP = load(srv.fetchImpl);
  const s = await AP.loadSchema(); srv.calls.length = 0;
  const w = await AP.fetchWeek(s);
  assert.strictEqual(w.items.map((r) => r.id).join(','), '5001,5002');
  assert.strictEqual(srv.calls.length, 1);
});

test('la pastille est un bouton qui ouvre la liste de la semaine', () => {
  const html = read('index.html'), app = read('app.js');
  assert.ok(/<button class="hero-num" id="heroWeek" type="button" aria-pressed="false"/.test(html));
  assert.ok(html.includes('id="heroNum"'));
  assert.ok(/t\.id === 'heroWeek'\) showWeek\(!S\.weekOn\)/.test(app), 'toucher la pastille ouvre ou ferme la liste');
  assert.ok(/data-week-off/.test(app), 'bouton « Voir tous les rappels »');
  assert.ok(/if \(S\.weekOn\) \{ weekFilter\(\); return; \}/.test(app), 'recherche et catégories filtrent la liste de la semaine');
  assert.ok(/AP\.fetchWeek\(S\.schema\)/.test(app));
  assert.ok(/S\.weekOn \|\| S\.mode !== 'live'/.test(app), 'pas de « plus de rappels » dans la liste de la semaine');
});
