// Rappels officiels hors UE (Canada, États-Unis, Royaume-Uni) : collecte, format compact, sources injoignables.
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');
const monde = require('../scripts/monde.js');

const NOW = Date.parse('2026-12-14T08:00:00Z');
// Échantillons aux formats relevés le 14/12/2026 sur les sources officielles (valeurs raccourcies ou fictives).
const CA = [
  { NID: '83095', Titre: 'Bœuf haché maigre de marque Top Grass Cattle Company rappelé en raison d’altération', URL: '/fr/avis-rappel/boeuf-hache-83095',
    Organisation: 'ACIA', Produit: 'Bœuf haché maigre (congelé)', 'Problème': 'Non nocif (qualité ou altération)', 'Ce que vous devez faire': '',
    'Catégorie': 'Viande et volaille', 'Classe de rappel': 'Classe 3', 'Dernière mise à jour': '2026-12-11', 'Archivé': '0' },
  { NID: '70001', Titre: 'Ancien rappel', URL: 'https://recalls-rappels.canada.ca/fr/avis-rappel/ancien', Organisation: 'ACIA', 'Dernière mise à jour': '2024-01-02', 'Archivé': '0' },
  { NID: '70002', Titre: 'Rappel archivé', URL: '/fr/x', 'Dernière mise à jour': '2026-11-02', 'Archivé': '1' }
];
const FDA_FOOD = { results: [
  { status: 'Ongoing', classification: 'Class I', product_type: 'Food', event_id: '99001', recalling_firm: 'Sunny Farms LLC', recall_number: 'F-0101-2027',
    product_description: 'Sunny Farms Organic Baby Spinach, 10 oz bag, UPC 0 33383 65432 4', reason_for_recall: 'Potential contamination with Listeria monocytogenes.',
    report_date: '20261209', recall_initiation_date: '20261201', code_info: 'UPC No. 033383654324; Lot 2611A, Best by 12/20/2026', more_code_info: '' },
  { status: 'Ongoing', classification: 'Class II', product_type: 'Food', event_id: '99002', recalling_firm: 'Acme', recall_number: 'F-0102-2027',
    product_description: 'Cookies 12 oz', reason_for_recall: 'Undeclared milk.', report_date: '20261208', code_info: 'Lot 123456789012 exp 2027' }
] };
const FDA_DRUG = { results: [
  { status: 'Ongoing', classification: 'Class II', product_type: 'Drugs', recall_number: 'D-0050-2027', recalling_firm: 'PharmaCo',
    product_description: 'Ibuprofen Tablets 200 mg, 100 count bottle', reason_for_recall: 'Failed dissolution specifications', report_date: '20261205', code_info: 'Lot AB123' }
] };
const CPSC = [
  { RecallID: 11092, RecallNumber: '27131', RecallDate: '2026-12-10T00:00:00', Title: 'Alliance Sports Group Recalls HALO Power Banks Due to Fire Hazard',
    URL: 'https://www.cpsc.gov/Recalls/2027/halo-power-banks', Description: 'This recall involves HALO Lipstick power banks.',
    Products: [{ Name: 'HALO Lipstick Power Banks', Model: 'HPB-01', Type: 'Adapter/Power Supply/Charger/Battery' }],
    Hazards: [{ Name: 'The power banks’ lithium-ion battery can overheat and ignite, posing fire and burn hazards.' }],
    Remedies: [{ Name: 'Stop using the power banks immediately and contact Alliance Sports Group for a free replacement.' }],
    Retailers: [{ Name: 'Amazon.com' }], Importers: [{ Name: 'Alliance Sports Group, LP' }], ManufacturerCountries: [{ Country: 'China' }],
    ProductUPCs: [{ UPC: '810081390019' }, { UPC: '123' }] }
];
const FSA = { meta: { publisher: 'Food Standards Agency' }, items: [
  { notation: 'FSA-AA-58-2026', title: 'Brand X recalls Chocolate Cake because it contains milk not mentioned on the label', type: ['http://data.food.gov.uk/food-alerts/def/Alert', 'http://data.food.gov.uk/food-alerts/def/AA'],
    created: '2026-12-12', alertURL: 'https://www.food.gov.uk/news-alerts/alert/fsa-aa-58-2026', reportingBusiness: { commonName: 'Brand X' },
    problem: [{ riskStatement: 'Brand X is recalling Chocolate Cake because it contains milk, which is not mentioned on the label.', allergen: [{ label: 'Milk' }] }],
    productDetails: [{ productName: 'Chocolate Cake', batchDescription: [{ batchCode: 'L2345', bestBeforeDescription: 'Best before 20 December 2026' }] }] }
] };

function getter(fail) {
  return async (url) => {
    const k = /SCRSAM/.test(url) ? 'caFr' : /HCRSAM/.test(url) ? 'caEn' : /api\.fda\.gov\/food/.test(url) ? 'food' : /api\.fda\.gov\/drug/.test(url) ? 'drug'
      : /saferproducts/.test(url) ? 'cpsc' : /food\.gov\.uk/.test(url) ? 'fsa' : '?';
    if ((fail || []).indexOf(k) >= 0) throw new Error('HTTP 503');
    if ((k === 'food' || k === 'drug') && /skip=[1-9]/.test(url)) throw new Error('HTTP 404');
    return JSON.parse(JSON.stringify({ caFr: CA, caEn: CA, food: FDA_FOOD, drug: FDA_DRUG, cpsc: CPSC, fsa: FSA }[k]));
  };
}

test('codes-barres : seulement après UPC/GTIN/EAN et à clé juste, jamais un lot', () => {
  assert.deepStrictEqual(monde.codesIn('Baby Spinach, UPC 0 33383 65432 4; Lot 2611A'), ['33383654324']);
  assert.deepStrictEqual(monde.codesIn('Lot 123456789012 exp 2027'), []);
  assert.deepStrictEqual(monde.codesIn('UPC 033383654324 and 810081390019'), ['33383654324', '810081390019']);
  assert.deepStrictEqual(monde.codesIn('UPC 033383654320'), []); // clé fausse
});

test('format compact par source, liens officiels, 12 derniers mois', async () => {
  const r = await monde.build(getter(), null, { now: NOW });
  const by = (id) => r.alerts.find((a) => a.id === id);
  assert.deepStrictEqual(r.alerts.map((a) => a.id), ['UK-FSA-AA-58-2026', 'CA-83095', 'US-CPSC-27131', 'US-FDA-F-0101-2027', 'US-FDA-F-0102-2027', 'US-FDA-D-0050-2027']);
  const ca = by('CA-83095');
  assert.strictEqual(ca.lang, 'fr');
  assert.strictEqual(ca.u, 'https://recalls-rappels.canada.ca/fr/avis-rappel/boeuf-hache-83095');
  assert.strictEqual(ca.cl, 'Classe 3');
  assert.strictEqual(ca.cat, 'Viande et volaille');
  const fda = by('US-FDA-F-0101-2027');
  assert.deepStrictEqual(fda.g, ['33383654324']);
  assert.strictEqual(fda.cat, 'Alimentation');
  assert.strictEqual(fda.n, 'F-0101-2027');
  assert.match(fda.r, /Listeria/);
  assert.deepStrictEqual(by('US-FDA-F-0102-2027').g, []);
  assert.strictEqual(by('US-FDA-D-0050-2027').cat, 'Médicaments');
  const cpsc = by('US-CPSC-27131');
  assert.deepStrictEqual(cpsc.g, ['810081390019']);
  assert.strictEqual(cpsc.u, 'https://www.cpsc.gov/Recalls/2027/halo-power-banks');
  assert.match(cpsc.act, /Stop using/);
  assert.deepStrictEqual(cpsc.co, ['China']);
  const uk = by('UK-FSA-AA-58-2026');
  assert.strictEqual(uk.cat, 'Alerte allergène');
  assert.deepStrictEqual(uk.al, ['Milk']);
  assert.strictEqual(uk.lot, 'L2345 Best before 20 December 2026');
  assert.deepStrictEqual(Object.keys(r.sources), ['ca', 'us-fda', 'us-cpsc', 'uk', 'au-fsanz', 'nz']);
  assert.ok(['ca', 'us-fda', 'us-cpsc', 'uk'].every((k) => r.sources[k].fresh) && Object.values(r.sources).every((s) => s.autorite && s.licence));
  assert.deepStrictEqual(r.liens.map((l) => l.pays), ['CH', 'BE', 'IT', 'LU', 'DE', 'IE', 'US', 'AU', 'MONDE']);
  assert.strictEqual(r.count, 6);
});

test('Canada : repli sur le jeu anglais', async () => {
  const r = await monde.build(getter(['caFr']), null, { now: NOW });
  assert.strictEqual(r.alerts.find((a) => a.src === 'ca').lang, 'en');
});

test('source injoignable : données de la veille gardées ; aucune donnée : échec', async () => {
  const prev = await monde.build(getter(), null, { now: NOW });
  const logs = [];
  const r = await monde.build(getter(['cpsc', 'fsa']), prev, { now: NOW, log: (m) => logs.push(m) });
  assert.strictEqual(r.sources['us-cpsc'].fresh, false);
  assert.ok('at' in r.sources['us-cpsc'], 'date du dernier relevé réussi');
  assert.strictEqual(r.sources['us-cpsc'].count, 1);
  assert.ok(r.alerts.some((a) => a.id === 'UK-FSA-AA-58-2026'));
  assert.ok(logs.some((m) => /CPSC/.test(m) && /veille/.test(m)));
  await assert.rejects(monde.build(getter(['caFr', 'caEn', 'food', 'drug', 'cpsc', 'fsa']), null, { now: NOW }), /aucune donnée/);
});

test('l’application lit et cherche le fichier (core.js)', async () => {
  const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
  const AP = ctx.self.AP;
  const data = await monde.build(getter(), null, { now: NOW });
  const ids = (q, pays) => JSON.parse(JSON.stringify(AP.mondeFilter(data, q, pays).map((a) => a.id)));
  assert.deepStrictEqual(ids('spinach'), ['US-FDA-F-0101-2027']);
  assert.deepStrictEqual(ids('bœuf haché'), ['CA-83095']);
  assert.deepStrictEqual(ids('', 'GB'), ['UK-FSA-AA-58-2026']);
  assert.deepStrictEqual(ids('033383654324'), ['US-FDA-F-0101-2027']); // code-barres avec ou sans zéro
  assert.deepStrictEqual(JSON.parse(JSON.stringify(AP.mondeByCode(data, '0810081390019').map((a) => a.id))), ['US-CPSC-27131']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(AP.mondePays(data))), [['US', 'États-Unis', 4], ['CA', 'Canada', 1], ['GB', 'Royaume-Uni', 1]]);
  const hits = AP.mondeProductHits(data, [{ code: '0033383654324', name: 'Épinards' }, { code: '3017620422003' }]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(hits.map((h) => h.monde.id))), ['US-FDA-F-0101-2027']);
});

test('build-monde.js : fichier écrit, sans réseau', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monde-'));
  const pre = path.join(dir, 'mock.js');
  fs.writeFileSync(pre, 'globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });');
  fs.mkdirSync(path.join(dir, 'monde'));
  fs.writeFileSync(path.join(dir, 'monde', 'alertes.json'), JSON.stringify({ alerts: [{ id: 'CA-1', src: 'ca', d: '2099-01-01', t: 'x' }] }));
  const out = execFileSync(process.execPath, ['-r', pre, path.join(__dirname, '..', 'scripts', 'build-monde.js'), dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, { MONDE_RETRY_MS: '0' }) });
  assert.match(out, /Canada : 1 \(veille\)/);
  const j = JSON.parse(fs.readFileSync(path.join(dir, 'monde', 'alertes.json'), 'utf8'));
  assert.strictEqual(j.count, 1);
});
