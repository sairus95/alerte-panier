// Version 1.19.0 : catalogue Open Food Facts (produits vendus en France les plus scannés) : nom sans connexion,
// code-barres probable d'une ligne de ticket, comparé aux codes des fiches de rappel.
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
const CAT = [
  '3017620422003\tNutella\tFerrero\t400 g', '3017620425035\tNutella\tFerrero\t1 kg',
  '3228857000166\tFromage blanc nature\tCarrefour\t1 kg', '3560070048643\tFromage de chèvre bûche\tCarrefour\t180 g',
  '3270190207924\tFilet mignon de porc\tCarrefour\t500 g', '5010677850100\tBacardi Carta Blanca\tBacardi\t70 cl',
  '3245678901234\tSteak haché 5% MG\tCharal\t2 x 125 g', '3245678901241\tSteak haché 15% MG\tCharal\t2 x 125 g',
  'pas un code\tligne ignorée\t\t', ''
].join('\n');

test('lecture du catalogue et nom d’un produit sans connexion', () => {
  const AP = load(), cat = AP.parseCatalogue(CAT);
  assert.strictEqual(cat.count, 8);
  assert.strictEqual(AP.catalogueName(cat, '03017620422003'), 'Nutella 400 g – Ferrero', 'zéros de tête ignorés');
  assert.strictEqual(AP.catalogueName(cat, '3245678901234'), 'Steak haché 5% MG 2 x 125 g – Charal');
  assert.strictEqual(AP.catalogueName(cat, '1234567890128'), '');
  assert.strictEqual(AP.catalogueName(null, '3017620422003'), '');
});

test('ligne de ticket → code-barres probable (abréviations, lettres mal lues, quantité)', () => {
  const AP = load(), cat = AP.parseCatalogue(CAT);
  const p = (l) => { const m = AP.ticketProduct(l, cat); return m && plain(m.codes); };
  assert.deepStrictEqual(p('NUTELLA 400G'), ['3017620422003'], 'quantité du ticket : bon format');
  assert.deepStrictEqual(p('NUTELLA').sort(), ['3017620422003', '3017620425035'], 'sans quantité : tous les formats du même nom');
  assert.deepStrictEqual(p('FRMG BLC NATURE'), ['3228857000166']);
  assert.deepStrictEqual(p('BACAROT CARTA BLANCA 70CL'), ['5010677850100'], 'lettres de même forme (1.17.1)');
  assert.deepStrictEqual(p('FILET MIGNON PRC'), ['3270190207924']);
  assert.strictEqual(p('STEAK HACHE CHARAL'), null, 'deux produits aussi probables (5 % et 15 %) : pas de code');
  assert.strictEqual(p('PAIN DE MIE'), null, 'absent du catalogue');
  assert.strictEqual(p('TOTAL'), null);
});

test('ticket : rappel trouvé par le code-barres probable, même quand le libellé de la fiche est différent', () => {
  const AP = load(), cat = AP.parseCatalogue(CAT);
  const lines = ['BACAROT CARTA BLANCA 70CL', 'PAIN DE MIE'];
  const t = { id: 't', date: '2026-12-10', store: 'carrefour', lines, dismissed: [], codes: AP.ticketCodes(lines, cat) };
  assert.strictEqual(t.codes.length, 1);
  const r = { id: 'R1', title: 'Rhum blanc 37,5 % vol.', brand: 'Bacardi-Martini France', gtins: ['5010677850100'], date: '2026-12-12', distributors: 'France entière', zone: 'France entière', models: '' };
  const m = AP.ticketMatch(t, r);
  assert.ok(m, 'trouvé grâce au code');
  assert.strictEqual(m.via, 'code');
  assert.strictEqual(m.code, '5010677850100');
  assert.strictEqual(m.line, 'BACAROT CARTA BLANCA 70CL');
  assert.strictEqual(m.cname, 'Bacardi Carta Blanca 70 cl – Bacardi');
  // Sans catalogue (ancien ticket enregistré) : comparaison par le nom seulement, comme avant.
  const byName = AP.ticketMatch(Object.assign({}, t, { codes: undefined }), r);
  assert.ok(!byName || !byName.via);
  // Fiche au nom différent, trouvée seulement par le code.
  const r2 = { id: 'R2', title: 'Rhum blanc 37,5 % vol. 70 cl', brand: 'BM France', gtins: ['5010677850100'], date: '2026-12-12', distributors: 'France entière', zone: 'France entière', models: '' };
  assert.strictEqual(AP.ticketMatch(Object.assign({}, t, { codes: undefined }), r2), null, 'sans catalogue : rien');
  const m2 = AP.ticketMatch(t, r2);
  assert.ok(m2 && m2.via === 'code', 'avec catalogue : trouvé par le code');
  // Fiche sans ce code : rien de plus.
  assert.strictEqual(AP.ticketMatch(t, Object.assign({}, r2, { gtins: ['3017620422003'] })), null);
});

test('application et collecte : chargement, nom hors ligne, ticket, licence, publication hebdomadaire', () => {
  const app = read('app.js'), yml = read('.github/workflows/donnees.yml'), py = read('scripts/build-off.py');
  assert.ok(/async function loadCatalogue\(force\)/.test(app) && /DecompressionStream\('gzip'\)/.test(app));
  assert.ok(/const local = AP\.catalogueName\(S\.offcat, code\);/.test(app), 'nom du catalogue avant l’API');
  assert.ok(/t\.codes = cat \? AP\.ticketCodes\(lines, cat\) : \[\];/.test(app));
  assert.ok(/Open Food Facts<\/a> \(licence ODbL/.test(read('index.html')));
  assert.ok(/date -u \+%u\)" != 1/.test(yml) && /build-off\.py \/tmp\/food\.parquet out/.test(yml), 'chaque lundi ou s’il manque');
  assert.ok(/'en:france' not in ct/.test(py) && /gtin_ok\(code\)/.test(py) && /Open Database License/.test(py));
  assert.ok(/\(eu\|monde\|off\)/.test(read('sw.js')));
});
