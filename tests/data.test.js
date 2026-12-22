// Tests de la récupération des données RappelConso (champs, codes-barres, statut, synchronisation).
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8');
// Un contexte neuf par test : le stockage (repli en mémoire) ne fuit pas d'un test à l'autre.
function load(fetchImpl) {
  const ctx = { self: {}, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: fetchImpl || (() => Promise.reject(new TypeError('hors ligne'))) };
  vm.createContext(ctx);
  vm.runInContext(SRC + '\nself.AP = AP;', ctx);
  return ctx.self.AP;
}
const plain = (x) => JSON.parse(JSON.stringify(x));

// Fiche réelle n° 2021-05-0242 (jeu rappelconso-v2-gtin-trie, publiée par Open Food Facts dans openfoodfacts/food-recall).
const REAL = {
  gtin: 3760289220694, numero_fiche: '2021-05-0242', numero_version: '1',
  nature_juridique_rappel: 'volontaire (sans arrêté préfectoral)', categorie_produit: 'alimentation',
  sous_categorie_produit: 'aliments diététiques et nutrition', marque_produit: 'keto slim nuit',
  modeles_ou_references: 'keto slim nuit¤¤pack keto',
  identification_produits: '3760289220694$ken134f$non concerné$$|3760289220748$ken134f$non concerné$$',
  conditionnements: 'keto slim nuit : boite en carton de 3 blisters de 20 gélules soit 60 gélules (poids net de 41g).¤pack keto : valisette en carton avec 3 produits et le keto slim nuit avec le lot ken134f',
  date_debut_commercialisation: '2020-06-30T00:00:00+00:00', date_date_fin_commercialisation: '2021-04-20T00:00:00+00:00',
  temperature_conservation: 'produit à conserver à température ambiante', marque_salubrite: '', informations_complementaires: '',
  zone_geographique_de_vente: 'france entière',
  distributeurs: 'pharmacies, parapharmacies indépendantes et gms (galec, carrefour, auchan, système u).',
  motif_rappel: "présence d'oxyde d'éthylène à une teneur supérieure à la législation européenne.",
  risques_encourus: 'dépassement des limites autorisées de pesticides', preconisations_sanitaires: '', description_complementaire_risque: '',
  conduites_a_tenir_par_le_consommateur: 'ne plus consommer|rapporter le produit au point de vente|contacter le service consommateur',
  numero_contact: '0800808909', modalites_de_compensation: 'remboursement|echange',
  date_de_fin_de_la_procedure_de_rappel: '2021-06-30T00:00:00+00:00', informations_complementaires_publiques: '',
  liens_vers_les_images: 'https://rappel.conso.gouv.fr/image/df223eec-c212-416c-9612-e0f39263f022.jpg|https://rappel.conso.gouv.fr/image/7af06118-0f66-4156-8e65-dada671bce9f.jpg',
  lien_vers_la_liste_des_produits: '',
  lien_vers_la_liste_des_distributeurs: 'https://rappel.conso.gouv.fr/document/58fe3fd8-fb33-43cb-a872-750afbd17e53/interne/listedesdistributeurs',
  lien_vers_affichette_pdf: 'https://rappel.conso.gouv.fr/affichettepdf/556/interne',
  lien_vers_la_fiche_rappel: 'https://rappel.conso.gouv.fr/fiche-rappel/556/interne',
  rappel_guid: 'd424350b-b498-4c97-8fa3-682463dc64a8', date_publication: '2021-06-01T15:04:00+00:00',
  libelle: 'keto slim nuit', id: '556'
};
const TYPES = { gtin: 'int', date_publication: 'datetime', date_de_fin_de_la_procedure_de_rappel: 'datetime' };
const FIELDS_CODES = Object.keys(REAL).map((name) => ({ name, label: name, type: TYPES[name] || 'text' }));
// Jeu « liste » (gtin-espaces) : mêmes colonnes, sans gtin (codes dans identification_produits).
const FIELDS_LIST = FIELDS_CODES.filter((f) => f.name !== 'gtin');

test('noms de champs réels reconnus (jeu « codes »)', () => {
  const AP = load();
  const m = AP.mapFields(FIELDS_CODES).map;
  assert.strictEqual(m.id, 'id');
  assert.strictEqual(m.ref, 'numero_fiche');
  assert.strictEqual(m.ver, 'numero_version');
  assert.strictEqual(m.title, 'libelle');
  assert.strictEqual(m.gtin, 'gtin');
  assert.strictEqual(m.ident, 'identification_produits');
  assert.strictEqual(m.date, 'date_publication');
  assert.strictEqual(m.fin, 'date_de_fin_de_la_procedure_de_rappel');
  assert.strictEqual(m.brand, 'marque_produit');
  assert.strictEqual(m.conduite, 'conduites_a_tenir_par_le_consommateur');
  assert.strictEqual(m.compensation, 'modalites_de_compensation');
  assert.strictEqual(m.distribLink, 'lien_vers_la_liste_des_distributeurs');
  assert.strictEqual(m.fiche, 'lien_vers_la_fiche_rappel');
  assert.deepStrictEqual(plain(m.comAll), ['date_debut_commercialisation', 'date_date_fin_commercialisation']);
});

test("jeu « liste » : pas de colonne gtin, le libellé d'identification n'en tient pas lieu", () => {
  const AP = load();
  const fields = FIELDS_LIST.map((f) => (f.name === 'identification_produits' ? Object.assign({}, f, { label: 'Identification des produits (GTIN, lot, date)' }) : f));
  assert.strictEqual(AP.mapFields(fields).map.gtin, undefined);
});

test('fiche réelle : codes-barres, textes nettoyés, statut', () => {
  const AP = load();
  const s = AP.mapFields(FIELDS_CODES);
  const r = AP.toRecall(REAL, s);
  assert.strictEqual(r.id, '556');
  assert.strictEqual(r.ver, '1');
  assert.strictEqual(r.title, 'Keto slim nuit');
  assert.deepStrictEqual(plain(r.gtins), ['3760289220694', '3760289220748']);
  assert.strictEqual(r.conduite, 'Ne plus consommer · Rapporter le produit au point de vente · Contacter le service consommateur');
  assert.strictEqual(r.compensation, 'Remboursement · Echange');
  assert.strictEqual(r.models, 'Keto slim nuit · Pack keto');
  assert.strictEqual(r.com, 'Du 30/06/2020 au 20/04/2021');
  assert.strictEqual(r.images.length, 2);
  assert.strictEqual(r.ended, true);
  assert.strictEqual(r.finUnknown, false);
  // Même fiche lue dans le jeu « liste » : les codes viennent de l'identification des produits.
  const l = AP.toRecall(Object.assign({}, REAL, { gtin: undefined }), AP.mapFields(FIELDS_LIST));
  assert.deepStrictEqual(plain(l.gtins), ['3760289220694', '3760289220748']);
});

test('colonne gtin entière : le zéro de tête perdu est remis', () => {
  const AP = load();
  const s = AP.mapFields(FIELDS_CODES);
  const r = AP.toRecall(Object.assign({}, REAL, { gtin: 36000291452, identification_produits: '' }), s);
  assert.deepStrictEqual(plain(r.gtins), ['0036000291452']);
  assert.ok(AP.matchesProducts(r, new Set([AP.stripZ('036000291452')])));
});

test("un numéro de lot n'est jamais pris pour un code-barres", () => {
  const AP = load();
  // 96385074 est un EAN-8 à clé juste, mais c'est ici le lot.
  assert.deepStrictEqual(plain(AP.identGtins('3017620422003$96385074$non concerné$$')), ['3017620422003']);
});

test('qualité des codes-barres', () => {
  const AP = load();
  const withCheck = (b) => { let s = 0; b.split('').reverse().forEach((d, i) => { s += +d * (i % 2 === 0 ? 3 : 1); }); return b + ((10 - (s % 10)) % 10); };
  assert.strictEqual(AP.gtinKind('3760289220694'), 'ok');
  assert.strictEqual(AP.gtinKind('036000291452'), 'ok');
  assert.strictEqual(AP.gtinKind('0'), 'invalide');
  assert.strictEqual(AP.gtinKind('3760289220695'), 'invalide'); // mauvaise clé
  assert.strictEqual(AP.gtinKind(withCheck('200123456789')), 'interne'); // préfixe 2xx (produit pesé, marque d'enseigne)
  assert.strictEqual(AP.gtinKind(withCheck('21234567890')), 'interne'); // UPC-A système 2 → 021…
  // Suites factices : à clé juste → « suspect » (averti, jamais masqué) ; à clé fausse (cas relevés dans l'export) → écartées.
  assert.strictEqual(AP.gtinKind('1111111111642'), 'suspect');
  assert.strictEqual(AP.gtinKind('1313131313161'), 'suspect');
  assert.strictEqual(AP.gtinKind('1111111111649'), 'invalide');
  // Une fiche avec un code impossible ne l'ajoute pas ; un code interne reste (jamais masqué).
  const s = AP.mapFields(FIELDS_CODES);
  assert.deepStrictEqual(plain(AP.toRecall(Object.assign({}, REAL, { gtin: 0, identification_produits: '' }), s).gtins), []);
  const internal = withCheck('200123456789');
  assert.deepStrictEqual(plain(AP.toRecall(Object.assign({}, REAL, { gtin: +internal, identification_produits: '' }), s).gtins), [internal]);
});

test('statut : fin incohérente ou absente → 90 jours après publication', () => {
  const AP = load();
  const iso = (days) => new Date(Date.now() - days * 86400000).toISOString();
  assert.deepStrictEqual(plain(AP.lifecycle(iso(10), iso(-20))), { ended: false, finUnknown: false });
  assert.deepStrictEqual(plain(AP.lifecycle(iso(60), iso(5))), { ended: true, finUnknown: false });
  assert.deepStrictEqual(plain(AP.lifecycle(iso(10), '')), { ended: false, finUnknown: true });
  assert.deepStrictEqual(plain(AP.lifecycle(iso(200), '')), { ended: true, finUnknown: true });
  // Fin antérieure à la publication : non fiable, on applique la règle des 90 jours.
  assert.deepStrictEqual(plain(AP.lifecycle(iso(10), iso(400))), { ended: false, finUnknown: true });
});

test('identification des produits lisible', () => {
  const AP = load();
  assert.deepStrictEqual(plain(AP.identLines(REAL.identification_produits)),
    ['Lot ken134f · Codes-barres 3760289220694, 3760289220748']);
  assert.deepStrictEqual(plain(AP.identLines('3017620422003$L2412A$date limite de consommation$2027-01-15T00:00:00+00:00$')),
    ['Lot L2412A · Date limite de consommation (DLC) 15/01/2027 · Code-barres 3017620422003']);
});

test('lots lus par position : une date ISO ou une heure ne devient pas un lot', () => {
  const AP = load();
  const e = AP.lotEntries({ ident: '3017620422003$L2412A 14:32$date de durabilité minimale$2027-01-15T00:00:00+00:00$' })[0];
  assert.deepStrictEqual(plain(e.lots), ['L2412A']);
  assert.deepStrictEqual(plain(e.dates), [{ y: 2027, m: 1, d: 15 }]);
  const two = AP.lotEntries({ ident: '3017620422003$$date limite de consommation$20/01/2027$10/01/2027' })[0];
  assert.deepStrictEqual(plain(two.dateRanges), [[{ y: 2027, m: 1, d: 10 }, { y: 2027, m: 1, d: 20 }]]);
  assert.strictEqual(AP.lotCheck({ ident: REAL.identification_produits }, { lot: 'KEN134F', gtin: '3760289220694' }).verdict, 'concerne');
  assert.strictEqual(AP.lotCheck({ id: 'x', ident: '3017620422003$$date limite de consommation$20/01/2027$10/01/2027' }, { date: '15/01/2027' }).verdict, 'concerne');
});

/* ---------- Faux serveur Opendatasoft ---------- */
function server(db) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const u = new URL(url);
    const m = u.pathname.match(/datasets\/([^/]+)(\/records)?$/);
    const ds = m[1], codes = ds === 'rappelconso-v2-gtin-trie';
    const reply = (obj) => ({ ok: true, status: 200, json: async () => obj });
    if (!m[2]) return reply({ fields: codes ? FIELDS_CODES : FIELDS_LIST });
    let rows = (codes ? db.codes : db.list).slice().sort((a, b) => (a.date_publication < b.date_publication ? 1 : -1));
    const where = u.searchParams.get('where');
    if (where) {
      const range = where.match(/gtin>=(\d+) and gtin<=(\d+)/), brand = where.match(/search\(marque_produit,"([^"]+)"\)/);
      const wanted = Array.from(where.matchAll(/gtin=(\d+)/g)).map((x) => x[1]);
      if (range) rows = rows.filter((r) => r.gtin >= +range[1] && r.gtin <= +range[2]);
      else if (brand) rows = rows.filter((r) => String(r.marque_produit).toLowerCase().indexOf(brand[1].toLowerCase()) >= 0);
      else rows = rows.filter((r) => wanted.includes(String(r.gtin)));
    }
    const off = +(u.searchParams.get('offset') || 0), lim = +(u.searchParams.get('limit') || 10);
    return reply({ total_count: rows.length, results: rows.slice(off, off + lim) });
  };
  return { fetchImpl, calls };
}
function fiche(i, daysAgo, extra) {
  return Object.assign({}, REAL, {
    id: String(1000 + i), numero_fiche: 'F' + i, libelle: 'produit ' + i, gtin: undefined,
    identification_produits: '', date_publication: new Date(Date.now() - daysAgo * 3600000).toISOString(),
    date_de_fin_de_la_procedure_de_rappel: ''
  }, extra || {});
}

test('rattrapage : les fiches publiées pendant une absence sont toutes récupérées', async () => {
  const list = Array.from({ length: 260 }, (_, i) => fiche(i, i)); // une fiche par heure
  const srv = server({ list, codes: [] });
  const AP = load(srv.fetchImpl);
  const s = await AP.loadSchema();
  const got = await AP.fetchRecent(s, list[180].date_publication);
  assert.strictEqual(got.page.length, 100);
  assert.strictEqual(got.page.length + got.extra.length, 180); // fiches 0 à 179
  assert.strictEqual(got.truncated, false);
});

test('surveillance ciblée : rappel ancien sur un produit suivi, puis lot ajouté à la fiche', async () => {
  const code = '3760289220694';
  const old = Object.assign({}, REAL, { date_publication: new Date(Date.now() - 400 * 86400000).toISOString() });
  const db = { list: [fiche(1, 1)], codes: [old] };
  const srv = server(db);
  const AP = load(srv.fetchImpl);
  await AP.kv.set('seen', ['x']); // pas un premier lancement
  await AP.kv.set('products', [{ code, name: 'Keto', added: Date.now() - 86400000, status: 'ok', checked: Date.now() - 86400000 }]);

  // 1) Le rappel, publié il y a 400 jours, n'est pas dans les dernières lignes : la surveillance le trouve.
  let r = await AP.checkNew();
  assert.ok(r.watched);
  assert.deepStrictEqual(plain(r.hits.map((h) => [h.id, h.why])), [['556', ['produit']]]);
  let p = (await AP.kv.get('products'))[0];
  assert.strictEqual(p.status, 'rappel');

  // 2) L'utilisateur vérifie son lot : absent de la fiche.
  p.lotCheck = { code, rid: '556', lot: 'ZZ9001', date: '', verdict: 'absent', at: Date.now() };
  await AP.kv.set('products', [p]);
  r = await AP.checkNew({ force: true });
  assert.strictEqual(r.hits.length, 0); // pas de nouvelle alerte : rien n'a changé

  // 3) La DGCCRF publie la version 2 de la fiche avec ce lot : nouvelle vérification et alerte « lot ».
  db.codes = [Object.assign({}, old, { numero_version: '2', identification_produits: old.identification_produits + '|3760289220694$zz9001$non concerné$$' })];
  r = await AP.checkNew({ force: true });
  assert.deepStrictEqual(plain(r.hits.map((h) => [h.id, h.why, h.lot])), [['556', ['lot'], 'ZZ9001']]);
  p = (await AP.kv.get('products'))[0];
  assert.strictEqual(p.lotCheck.verdict, 'concerne');
  assert.strictEqual(p.lotCheck.before, 'absent');
  assert.strictEqual(p.lotCheck.auto, true);

  // 4) Sans « force », pas de nouvelle surveillance avant 6 h.
  const before = srv.calls.length;
  r = await AP.checkNew();
  assert.strictEqual(r.watched, false);
  assert.ok(srv.calls.slice(before).every((u) => !/where=/.test(u)));
});

test('un produit déjà connu comme rappelé ne redéclenche pas d’alerte', async () => {
  const code = '3760289220694';
  const srv = server({ list: [fiche(1, 1)], codes: [REAL] });
  const AP = load(srv.fetchImpl);
  await AP.kv.set('seen', ['x']);
  await AP.kv.set('products', [{ code, added: Date.now(), status: 'rappel', checked: Date.now() }]);
  const r = await AP.checkNew();
  assert.strictEqual(r.hits.length, 0);
});

test('la base hors ligne reçoit les codes des nouvelles fiches', async () => {
  const srv = server({ list: [fiche(1, 1, { identification_produits: '3017620422003$l1$non concerné$$' })], codes: [] });
  const AP = load(srv.fetchImpl);
  await AP.kv.set('index', { at: 1, fiches: 0, codes: 0, map: {} });
  await AP.checkNew();
  const idx = await AP.kv.get('index');
  assert.strictEqual(idx.codes, 1);
  assert.strictEqual(AP.lookupIndex(idx, '3017620422003')[0].id, '1001');
});

test('scan : la recherche passe par la colonne gtin du jeu « codes »', async () => {
  const srv = server({ list: [], codes: [REAL] });
  const AP = load(srv.fetchImpl);
  const s = await AP.loadSchema();
  assert.strictEqual(s.ds, 'rappelconso-v2-gtin-espaces');
  const recs = await AP.lookupOnline(s, '3760289220694');
  assert.deepStrictEqual(plain(recs.map((r) => r.id)), ['556']);
  assert.ok(srv.calls.some((u) => u.includes('rappelconso-v2-gtin-trie/records') && u.includes('gtin%3D3760289220694')));
});

test("nouvel essai unique si le serveur est saturé", async () => {
  let n = 0;
  const AP = load(async () => { n++; return n === 1 ? { ok: false, status: 503 } : { ok: true, status: 200, json: async () => ({ ok: 1 }) }; });
  assert.deepStrictEqual(plain(await AP.getJSON('https://exemple.test/')), { ok: 1 });
  assert.strictEqual(n, 2);
});

test('un schéma enregistré par une ancienne version est relu', async () => {
  const srv = server({ list: [], codes: [] });
  const AP = load(srv.fetchImpl);
  // Ancien cache (V1.2) : sans numéro de version, colonne de codes = identification des produits.
  await AP.kv.set('schema', { at: Date.now(), ds: 'rappelconso-v2-gtin-espaces', map: { gtin: 'identification_produits' }, types: {} });
  const s = await AP.loadSchema();
  assert.strictEqual(s.map.gtin, undefined);
  assert.strictEqual(s.map.ident, 'identification_produits');
});

/* ---------- Détection renforcée (1.14.0) ---------- */
test('scan récent non suivi : alerte pour un rappel publié après le scan, pas avant', async () => {
  const code = '3760289220694';
  const db = { list: [fiche(1, 1)], codes: [Object.assign({}, REAL, { date_publication: new Date(Date.now() - 86400000).toISOString() })] };
  const srv = server(db);
  let AP = load(srv.fetchImpl);
  await AP.kv.set('seen', ['x']);
  await AP.kv.set('history', [{ code, at: Date.now() - 3 * 86400000 }]);
  let r = await AP.checkNew();
  assert.ok(r.watched);
  assert.deepStrictEqual(plain(r.hits.map((h) => [h.id, h.why])), [['556', ['scan']]]);
  // Scanné APRÈS la publication : le résultat du scan l'a déjà montré, pas d'alerte.
  AP = load(server(db).fetchImpl);
  await AP.kv.set('seen', ['x']);
  await AP.kv.set('history', [{ code, at: Date.now() - 3600000 }]);
  r = await AP.checkNew();
  assert.strictEqual(r.hits.length, 0);
  // Surveillance désactivée dans Réglages.
  AP = load(server(db).fetchImpl);
  await AP.kv.set('seen', ['x']);
  await AP.kv.set('prefs', { scanDays: 0 });
  await AP.kv.set('history', [{ code, at: Date.now() - 3 * 86400000 }]);
  r = await AP.checkNew();
  assert.strictEqual(r.hits.length, 0);
});

test('nom écrit à la main : alerte « rappel possible » pour une fiche sans code-barres', async () => {
  const coupe = fiche(2, 2, { gtin: undefined, identification_produits: '$l1$date limite de consommation$$', marque_produit: 'fromagerie exemple', modeles_ou_references: 'comté aop à la coupe' });
  const srv = server({ list: [fiche(1, 1), coupe], codes: [] });
  const AP = load(srv.fetchImpl);
  await AP.kv.set('seen', ['x']);
  await AP.kv.set('prefs', { watchNames: ['comté'] });
  const r = await AP.checkNew();
  assert.deepStrictEqual(plain(r.hits.map((h) => [h.id, h.why, h.via])), [['1002', ['nom'], 'comté']]);
  assert.strictEqual(AP.whyText(r.hits[0].why), 'Rappel possible : même nom qu’un de vos produits');
  assert.match(AP.hitBody(r.hits[0]), /votre produit : comté$/);
});

test('étiquette de balance : recherche par code article (en ligne et hors ligne)', async () => {
  const withCk = (b) => { let x = 0; b.split('').reverse().forEach((d, i) => { x += +d * (i % 2 === 0 ? 3 : 1); }); return b + ((10 - (x % 10)) % 10); };
  const recalled = withCk('212345600000'), mine = withCk('212345601890'), other = withCk('212345700000');
  const srv = server({ list: [], codes: [Object.assign({}, REAL, { gtin: +recalled, identification_produits: recalled + '$r1$non concerné$$' }),
    Object.assign({}, REAL, { numero_fiche: 'autre', gtin: +other, identification_produits: other + '$r2$non concerné$$' })] });
  const AP = load(srv.fetchImpl);
  const s = await AP.loadSchema();
  const got = await AP.lookupVariable(s, mine);
  assert.deepStrictEqual(plain(got.map((r) => r.gtins)), [[recalled]]);
  assert.ok(srv.calls.some((u) => /gtin%3E%3D2123456000000/.test(u)));
  assert.deepStrictEqual(plain(await AP.lookupVariable(s, '3760289220694')), []); // code ordinaire : pas de recherche
  const idx = { map: {} };
  idx.map[recalled] = [['556', 'Rôti', '2026-12-01', 0, 'Traiteur']];
  idx.map[other] = [['557', 'Autre', '2026-12-01', 0, '']];
  assert.deepStrictEqual(plain(AP.lookupIndexVariable(idx, mine).map((r) => r.id)), ['556']);
});

test('produit scanné avec marque : recherche des rappels sans code-barres de la même marque', async () => {
  const coupe = fiche(3, 2, { gtin: undefined, identification_produits: '', marque_produit: 'juraflore', modeles_ou_references: 'comté aop 18 mois à la coupe' });
  const avecCode = fiche(4, 2, { identification_produits: REAL.identification_produits, marque_produit: 'juraflore', modeles_ou_references: 'comté aop 18 mois râpé' });
  const srv = server({ list: [coupe, avecCode], codes: [] });
  const AP = load(srv.fetchImpl);
  const s = await AP.loadSchema();
  const got = await AP.lookupByName(s, 'Comté AOP 18 mois – Juraflore', '3270190000000');
  assert.deepStrictEqual(plain(got.map((x) => [x.r.id, x.level])), [['1003', 'forte']]);
  assert.deepStrictEqual(plain(await AP.lookupByName(s, 'Comté AOP 18 mois', '3270190000000')), []); // marque inconnue : pas de requête
});
