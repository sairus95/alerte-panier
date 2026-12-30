// Version 1.25.0 : contrôle quotidien de RappelConso, sources en retard, liens officiels, filtre par catégorie préservé.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const C = require('../scripts/controle-rappelconso.js');
const NOW = Date.parse('2026-12-29T12:00:00Z');

const FIELDS = ['id', 'numero_fiche', 'numero_version', 'libelle', 'marque_produit', 'modeles_ou_references', 'identification_produits', 'categorie_produit', 'distributeurs',
  'zone_geographique_de_vente', 'motif_rappel', 'risques_encourus', 'conduites_a_tenir_par_le_consommateur', 'lien_vers_la_fiche_rappel'].map((name) => ({ name, type: 'text' }))
  .concat([{ name: 'date_publication', type: 'datetime' }, { name: 'date_de_fin_de_la_procedure_de_rappel', type: 'date' }]);
const row = (i, day) => ({ id: 'f' + i, libelle: 'produit ' + i, identification_produits: ['3017620422003$l' + i + '$$$'], categorie_produit: 'alimentation', distributeurs: 'lidl',
  zone_geographique_de_vente: 'france entière', motif_rappel: 'listeria', date_publication: day + 'T08:00:00+00:00', date_de_fin_de_la_procedure_de_rappel: '2027-01-31' });
function api({ fields = FIELDS, day = '2026-12-29', exportOk = true, n = 100 } = {}) {
  const rows = Array.from({ length: n }, (_, i) => row(i, day));
  return async (u) => {
    u = String(u);
    const send = (b, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => b });
    if (/exports\/json/.test(u)) return send(rows, exportOk);
    if (/\/records/.test(u)) { const off = +(/offset=(\d+)/.exec(u) || [0, 0])[1]; return send({ total_count: n, results: rows.slice(off, off + 100) }); }
    return send({ fields: /gtin-trie/.test(u) ? fields.concat([{ name: 'gtin', type: 'int' }]) : fields });
  };
}
const run = (o) => C.check(C.loadAP(api(o)), NOW);

test('RappelConso normal : aucun problème signalé', async () => {
  const r = await run();
  assert.deepStrictEqual([r.errors, r.warnings], [[], []]);
  assert.match(r.notes.join(' '), /100 % avec code-barres, 100 % de zones/);
});

test('champ renommé, silence, export refusé, service en panne : dit clairement', async () => {
  assert.match((await run({ fields: FIELDS.filter((f) => !/distributeurs|motif/.test(f.name)) })).errors.join(), /distributeurs, motif/);
  assert.match((await run({ day: '2026-12-10' })).errors.join(), /Aucune fiche depuis 19 jours/);
  assert.match((await run({ exportOk: false })).warnings.join(), /Export refusé/);
  const down = await C.check(C.loadAP(async () => { throw new TypeError('réseau'); }), NOW);
  assert.match(down.errors.join(), /injoignable/);
});

test('fiche sans code-barres : la cause est nommée', () => {
  const AP = C.loadAP(async () => { throw new Error('x'); }), w = (ident, gtins = []) => C.whyNoCode(AP, { ident, gtins });
  assert.strictEqual(w('3017620422003$L1$$$', ['3017620422003']), '');
  assert.strictEqual(w('$L1$dlc$2026-12-30$'), 'vide'); assert.strictEqual(w(''), 'vide');
  assert.strictEqual(w('vrac$L1$$$'), 'texte');
  assert.strictEqual(w('3017620422004$L1$$$'), 'clé fausse');
  assert.strictEqual(w('12345$L1$$$'), 'longueur');
  assert.strictEqual(w('0207511000000$43.3$$$'), 'article pesé');
  assert.strictEqual(w('01.12.2009 - 16.05.2019$$$$'), 'dates');
  assert.strictEqual(w('$3017620422003$$$'), 'ailleurs'); assert.strictEqual(w('ean 3017620422003$L1$$$'), 'ailleurs');
});

test('contrôle lancé depuis main seulement, sans bloquer la publication ; deux passages par jour', () => {
  const y = read('.github/workflows/donnees.yml');
  assert.match(y, /controle:\n\s+if: github\.ref == 'refs\/heads\/main'/);
  assert.ok(!/needs: controle/.test(y));
  assert.strictEqual((y.match(/- cron:/g) || []).length, 2);
});

test('source en retard de plus de 48 h signalée, ancien fichier sans date accepté', () => {
  const AP = C.loadAP(async () => { throw new Error('x'); });
  const l = JSON.parse(JSON.stringify(AP.lateSources({ sources: { nz: { autorite: 'MPI', at: '2026-12-26T05:00:00Z' }, uk: { autorite: 'FSA', at: '2026-12-29T05:00:00Z' }, ca: { autorite: 'Canada' } } }, NOW)));
  assert.deepStrictEqual(l, [{ nom: 'MPI', at: '2026-12-26T05:00:00Z' }]);
  assert.strictEqual(AP.lateSources(null).length, 0);
});

test('catalogue Open Food Facts : ne touche pas au filtre par catégorie', () => {
  const app = read('app.js');
  assert.ok(!/S\.cat = (cat|AP)/.test(app) && !/[ ,]cat: null/.test(app));
  assert.match(app, /S\.offcat = AP\.parseCatalogue/);
});
