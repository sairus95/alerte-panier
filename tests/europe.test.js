// Tests de la liste européenne (Safety Gate) : lecture des rapports et usage dans l'application.
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sg = require('../scripts/safetygate.js');

const FX = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
// Rapport réel n° 2026-43 (30/10/2026, 67 alertes) et liste des rapports, en anglais. Commission européenne, CC0.
const LIST = FX('safety-gate-list-en.xml');
const WEEK = FX('safety-gate-2026-43-en.xml');
const RAW = sg.parseReport(WEEK);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('liste des rapports', () => {
  const l = sg.parseList(LIST);
  assert.strictEqual(l.length, 3);
  assert.deepStrictEqual([l[0].reference, l[0].date, l[0].week], ['Report-2026-43', '2026-10-30', 43]);
  assert.match(l[0].url, /^https:\/\/ec\.europa\.eu\/safety-gate-alerts\/api\/download\/weeklyReport\/detail\/xml\/10000329\?language=en&search=/);
  assert.match(sg.inLanguage(l[0].url, 'fr'), /\?language=fr&search=/);
});

test('rapport réel : 67 alertes lues', () => {
  assert.strictEqual(RAW.length, 67);
  const a = RAW[1];
  assert.deepStrictEqual([a.caseNumber, a.date, a.brand, a.barcode, a.notifyingCountry, a.level],
    ['SR/03024/26', '2026-10-30', 'Hema', '8720354642689', 'Luxembourg', 'Serious risk']);
  assert.strictEqual(a.pictures.length, 2);
  assert.ok(RAW.every((x) => /^https:\/\/ec\.europa\.eu\/safety-gate-alerts\/screen\/webReport\/alertDetail\/\d+$/.test(x.url)));
});

test('codes-barres : codes collés, chaînes GS1, valeurs inconnues', () => {
  assert.deepStrictEqual(plain(sg.splitBarcodes('80541178377928054117837808 8058956727092')), ['8054117837792', '8054117837808', '8058956727092']);
  assert.deepStrictEqual(plain(sg.splitBarcodes('(01)03608449903141(21)ABC')), ['3608449903141']);
  assert.deepStrictEqual(plain(sg.splitBarcodes('010360844990314121')), ['3608449903141']);
  assert.deepStrictEqual(plain(sg.splitBarcodes('Unknown')), []);
  assert.deepStrictEqual(plain(sg.splitBarcodes('250667382315')), []); // clé fausse
  assert.deepStrictEqual(plain(sg.splitBarcodes('0719565509629')), ['719565509629']);
  // Rapport réel : neuf codes collés dans un seul champ.
  const multi = RAW.find((x) => x.barcode.length > 60);
  assert.strictEqual(sg.splitBarcodes(multi.barcode).length, 9);
});

test('mesures : volontaires ou imposées, traduites', () => {
  const m = sg.parseMeasures('Type of economic operator taking notified measure(s): OtherCategory of measure(s): Recall of the product from end usersDate of entry into force: 22/05/2026Type of economic operator to whom the measure(s) were ordered: RetailerCategory of measure(s): Withdrawal of the product from the marketDate of entry into force: Unknown');
  assert.deepStrictEqual(plain(m), [
    { m: 'Rappel auprès des consommateurs', imposee: false, date: '2026-05-22' },
    { m: 'Retrait du marché', imposee: true, date: '' }
  ]);
});

test('vente en ligne : plateformes seulement, jamais l’identifiant du vendeur', () => {
  assert.deepStrictEqual(plain(sg.platforms('Other(Shein Identification number sr25060640711201313) / Amazon(Amazon ASINs: B0B2DC5M1L) /')), ['Shein', 'Amazon']);
  assert.deepStrictEqual(plain(sg.platforms('Other(Bamboom) /')), []);
});

test('alerte compacte en français', () => {
  const all = RAW.map((x) => sg.compact(x));
  const hema = all.find((x) => x.id === 'SR/03024/26');
  assert.deepStrictEqual(plain(hema.g), ['8720354642689']);
  assert.strictEqual(hema.cat, 'Appareils électriques');
  assert.deepStrictEqual(plain(hema.r), ['Chimique', 'Environnement']);
  assert.strictEqual(hema.lv, 'Risque grave');
  assert.strictEqual(hema.nc, 'Luxembourg');
  assert.strictEqual(hema.co, 'Chine');
  // Toutes les catégories, risques et mesures du rapport réel sont traduits.
  const cats = new Set(all.map((x) => x.cat)), risks = new Set(all.flatMap((x) => x.r || [])), ms = new Set(all.flatMap((x) => x.ms || []));
  const enCats = new Set(RAW.map((x) => x.category)), enRisks = new Set(RAW.flatMap((x) => x.riskType.split(/\s*,\s*/)));
  const enMs = new Set(RAW.flatMap((x) => (x.measures.match(/Category of measure\(s\):\s*(.*?)(?=Date of entry|$)/g) || []).map((m) => m.replace(/^Category of measure\(s\):\s*/, ''))));
  assert.ok([...cats].every((c) => !enCats.has(c)), [...cats].join(', '));
  assert.ok([...risks].every((r) => !enRisks.has(r) || r === 'Strangulation'), [...risks].join(', ')); // même mot en français
  assert.ok(enMs.size >= 9 && [...ms].every((m) => !enMs.has(m)), [...ms].join(', '));
  assert.strictEqual(all.filter((x) => x.front).length, 1); // seule mesure : refus à la frontière
  assert.ok(JSON.stringify(all).length < 80000); // ~1 Ko par alerte
});

test('le rapport français fournit les textes, l’anglais les identifiants', () => {
  const en = RAW[1];
  const fr = Object.assign({}, en, { product: 'Lampe de projection', danger: 'Les soudures contiennent trop de plomb et de cadmium.', barcode: 'autre' });
  const a = sg.compact(en, fr);
  assert.strictEqual(a.p, 'Lampe de projection');
  assert.strictEqual(a.dg, 'Les soudures contiennent trop de plomb et de cadmium.');
  assert.strictEqual(a.fr, 1);
  assert.deepStrictEqual(plain(a.g), ['8720354642689']);
});

test('construction du fichier : rapports manquants tolérés, alertes uniques', async () => {
  const calls = [];
  const get = async (url) => {
    calls.push(url);
    if (url === sg.LIST_URL) return LIST;
    if (/10000327/.test(url)) throw new Error('HTTP 503');
    if (/language=fr/.test(url)) throw new Error('HTTP 404');
    return WEEK;
  };
  const d = await sg.build(get, { weeks: 3, pause: 0 });
  assert.strictEqual(d.reports.length, 2);
  assert.deepStrictEqual(plain(d.missed), ['Report-2026-41']);
  assert.strictEqual(d.count, 67); // le même rapport servi deux fois : pas de doublon
  assert.strictEqual(d.licence, 'CC0 1.0');
  assert.ok(calls.some((u) => /language=fr/.test(u)));
});

/* ---------- Côté application (core.js) ---------- */
function load(fetchImpl) {
  const ctx = { self: {}, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: fetchImpl || (() => Promise.reject(new TypeError('hors ligne'))) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
  return ctx.self.AP;
}
const DATA = { v: 1, generated: '2026-12-07T06:00:00Z', alerts: RAW.map((x) => sg.compact(x)), reports: [{ ref: 'Report-2026-43', d: '2026-10-30' }] };

test('recherche par code-barres, avec ou sans zéros de tête', () => {
  const AP = load();
  assert.strictEqual(AP.euByCode(DATA, '8720354642689')[0].id, 'SR/03024/26');
  assert.strictEqual(AP.euByCode(DATA, '00719565509629').length, 1);
  assert.strictEqual(AP.euByCode(DATA, '3017620422003').length, 0);
});

test('recherche texte, catégories, identifiant de route', () => {
  const AP = load();
  assert.ok(AP.euFilter(DATA, 'hema').some((a) => a.id === 'SR/03024/26'));
  assert.ok(AP.euFilter(DATA, 'luxembourg chimique').length >= 1);
  assert.ok(AP.euFilter(DATA, '', 'Jouets').every((a) => a.cat === 'Jouets'));
  assert.strictEqual(AP.euFilter(DATA, '', 'Jouets').length, 10);
  assert.strictEqual(AP.euCats(DATA)[0], 'Cosmétiques'); // 11 alertes
  assert.strictEqual(AP.euRoute('SR/03024/26'), 'eu-SR-03024-26');
});

test('produit suivi signalé en Europe : une seule alerte', () => {
  const AP = load();
  const done = new Set();
  const hits = AP.euProductHits(DATA, [{ code: '8720354642689' }, { code: '3017620422003' }], done);
  assert.deepStrictEqual(plain(hits.map((h) => [h.id, h.why])), [['eu-SR-03024-26', ['europe']]]);
  assert.strictEqual(AP.euProductHits(DATA, [{ code: '8720354642689' }], done).length, 0);
});

test('chargement : données du jour d’abord, jamais de données plus anciennes', async () => {
  const urls = [];
  let served = { v: 1, generated: '2026-12-07T06:00:00Z', alerts: [] };
  const AP = load(async (url) => { urls.push(url); return { ok: true, status: 200, json: async () => served }; });
  let c = await AP.loadEurope(false);
  assert.deepStrictEqual(urls, ['https://raw.githubusercontent.com/sairus95/alerte-panier/donnees/eu/alertes.json']);
  assert.strictEqual(c.data.generated, '2026-12-07T06:00:00Z');
  c = await AP.loadEurope(false); // moins de 6 h : pas de nouvel appel
  assert.strictEqual(urls.length, 1);
  served = { v: 1, generated: '2026-11-01T06:00:00Z', alerts: [] }; // copie embarquée plus ancienne
  c = await AP.loadEurope(true);
  assert.strictEqual(c.data.generated, '2026-12-07T06:00:00Z');
});

test('hors connexion avec GitHub : copie embarquée dans l’APK', async () => {
  const urls = [];
  const AP = load(async (url) => {
    urls.push(url);
    if (/raw\.githubusercontent/.test(url)) throw new TypeError('réseau');
    return { ok: true, status: 200, json: async () => DATA };
  });
  const c = await AP.loadEurope(false);
  assert.deepStrictEqual(urls, [AP.EU_DATA_URL, 'eu/alertes.json']);
  assert.strictEqual(c.data.alerts.length, 67);
});
