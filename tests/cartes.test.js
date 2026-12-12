// Portefeuille de cartes de fidélité : formats, rangement, bandeau des rappels, vie privée, export.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
const AP = ctx.self.AP;
const plain = (o) => JSON.parse(JSON.stringify(o));
const NOW = Date.parse('2026-12-12T10:00:00Z');

test('formats : lecteur → carte, et devinés d’après le numéro', () => {
  assert.strictEqual(AP.cardFormatOf('EAN_13'), 'EAN13');
  assert.strictEqual(AP.cardFormatOf('CODE_128'), 'CODE128');
  assert.strictEqual(AP.cardFormatOf('QR_CODE'), 'QR');
  assert.strictEqual(AP.cardFormatOf('PDF_417'), 'PDF417');
  assert.strictEqual(AP.cardFormatOf('UPC_A'), 'UPC');
  assert.strictEqual(AP.cardFormatOf('AZTEC'), '');
  assert.strictEqual(AP.cardFormatGuess('3017620422003'), 'EAN13'); // clé juste
  assert.strictEqual(AP.cardFormatGuess('3017620422004'), 'CODE128'); // clé fausse : Code 128
  assert.strictEqual(AP.cardFormatGuess('96385074'), 'EAN8');
  assert.strictEqual(AP.cardFormatGuess('9135720001234567'), 'CODE128');
  assert.ok(AP.cardFormatFits('CODE39', 'ABC-123'));
  assert.ok(!AP.cardFormatFits('CODE39', 'abc'));
  assert.ok(!AP.cardFormatFits('EAN13', '123'));
});

test('carte : enseigne reconnue, numéro nettoyé, format corrigé si impossible', () => {
  const c = plain(AP.makeCard({ name: 'Carte E.Leclerc', number: ' 2 940 123 456 785 ' }, NOW));
  assert.strictEqual(c.key, 'leclerc');
  assert.strictEqual(c.number, '2940123456785');
  assert.ok(['EAN13', 'CODE128'].includes(c.format));
  const d = plain(AP.makeCard({ key: 'carrefour', number: '913572', format: 'EAN13' }, NOW)); // EAN impossible
  assert.strictEqual(d.name, 'Carrefour');
  assert.strictEqual(d.format, 'CODE128');
  const q = plain(AP.makeCard({ name: 'Club Truc', number: 'https://exemple.fr/c/1 2', format: 'QR' }, NOW));
  assert.strictEqual(q.key, ''); // enseigne inconnue : nom libre
  assert.strictEqual(q.number, 'https://exemple.fr/c/1 2'); // QR gardé tel quel
  assert.match(AP.makeCard({ name: '', number: '123' }).error, /enseigne/);
  assert.match(AP.makeCard({ key: 'lidl', number: '   ' }).error, /numéro/);
});

test('rangement : remplacement, 20 cartes au plus, tri par nom', () => {
  let list = [];
  for (let i = 0; i < 20; i++) list = AP.putCard(list, AP.makeCard({ name: 'Enseigne ' + String(i).padStart(2, '0'), number: String(1000 + i) }, NOW + i)).cards;
  assert.strictEqual(list.length, 20);
  const full = AP.putCard(list, AP.makeCard({ name: 'Une de trop', number: '9' }, NOW));
  assert.match(full.error, /20 cartes/);
  assert.strictEqual(full.cards.length, 20);
  const again = AP.putCard(list, AP.makeCard({ name: 'Enseigne 03', number: '1003', color: '#1f6feb' }, NOW)); // même carte : remplacée
  assert.strictEqual(again.cards.length, 20);
  assert.strictEqual(again.cards.find((c) => c.number === '1003').color, '#1f6feb');
  assert.deepStrictEqual(AP.putCard([], AP.makeCard({ name: 'Zèbre', number: '1' }, 1)).cards.concat(AP.putCard([], AP.makeCard({ name: 'Auchan', number: '2' }, 2)).cards).length, 2);
});

const R = (id, title, distrib, ended = false) => ({ id, title, distrib, ended, date: '2026-12-0' + (id % 9 + 1) });
const latest = { at: NOW - 3600000, items: [R(1, 'Fromage A', 'Carrefour'), R(2, 'Steak B', 'Carrefour Market'), R(3, 'Biscuits C', ''), R(4, 'Pâté D', 'toutes enseignes'), R(5, 'Vieux E', 'Carrefour', true), R(6, 'Jouet F', 'Lidl')] };

test('bandeau sous la carte : mêmes comptes que storeSummary, rappels vendus partout signalés', () => {
  const c = AP.makeCard({ key: 'carrefour', number: '913572000123' }, NOW);
  const b = plain(AP.cardBanner(c, latest, NOW));
  assert.strictEqual(b.state, 'count');
  assert.strictEqual(b.count, AP.storeSummary(latest.items, { key: 'carrefour' }).count);
  assert.strictEqual(b.count, 2);
  assert.strictEqual(b.broad, 2); // C (sans magasin) et D (toutes enseignes) : jamais masqués
  assert.strictEqual(b.label, 'Carrefour');
  const none = plain(AP.cardBanner(AP.makeCard({ key: 'auchan', number: '1' }, NOW), latest, NOW));
  assert.strictEqual(none.state, 'none'); assert.strictEqual(none.broad, 2);
  const other = plain(AP.cardBanner(AP.makeCard({ name: 'Club Truc', number: '1' }, NOW), latest, NOW));
  assert.strictEqual(other.known, false);
  assert.strictEqual(AP.cardBanner(c, { at: NOW - 31 * 86400000, items: latest.items }, NOW).state, 'stale');
  assert.strictEqual(AP.cardBanner(c, null, NOW).state, 'nodata');
});

test('enseignes des cartes : tri des rappels (désactivable), jamais de numéro envoyé à la veille', () => {
  const cards = [AP.makeCard({ key: 'lidl', number: '424242424242' }, NOW), AP.makeCard({ name: 'Club Truc', number: 'SECRET-77' }, NOW)];
  const prefs = { enseignes: ['auchan'], cardKeys: AP.cardKeys(cards), notif: true };
  assert.deepStrictEqual(plain(AP.cardKeys(cards)), ['lidl']);
  assert.deepStrictEqual(plain(AP.storeKeys(prefs)), ['auchan', 'lidl']); // après les choix explicites
  assert.deepStrictEqual(plain(AP.storeKeys(Object.assign({}, prefs, { cardsInStores: false }))), ['auchan']);
  const conf = JSON.stringify(AP.veilleConfig(Object.assign({}, prefs, { cards }), [], [], null, []));
  assert.ok(conf.includes('lidl'));
  assert.ok(!conf.includes('424242424242') && !conf.includes('SECRET-77'), 'aucun numéro de carte dans la veille');
});

test('export / import : fichier local, cartes invalides ignorées', () => {
  const cards = [AP.makeCard({ key: 'lidl', number: '424242424242', color: '#1a7f37' }, NOW), AP.makeCard({ key: 'auchan', number: '3017620422003' }, NOW)];
  const text = AP.cardsExport(cards, NOW);
  const back = AP.cardsImport(text, [], NOW);
  assert.strictEqual(back.added, 2); assert.strictEqual(back.skipped, 0);
  assert.deepStrictEqual(back.cards.map((c) => c.number).sort(), ['3017620422003', '424242424242']);
  const j = JSON.parse(text); j.cards.push({ name: '', number: '' });
  assert.strictEqual(AP.cardsImport(JSON.stringify(j), [], NOW).skipped, 1);
  assert.match(AP.cardsImport('pas du json').error, /illisible/);
  assert.match(AP.cardsImport('{"type":"autre"}').error, /export de cartes/);
  assert.strictEqual(AP.cardsImport(text, back.cards, NOW).cards.length, 2); // pas de doublon
});

test('bibliothèques de codes embarquées (sans réseau) et déclarées', () => {
  for (const f of ['lib/jsbarcode.min.js', 'lib/qrcode.js']) {
    assert.ok(fs.existsSync(path.join(root, f)), f);
    assert.match(fs.readFileSync(path.join(root, f), 'utf8').slice(0, 800), /MIT/i, f + ' : licence MIT');
  }
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(sw.includes("'lib/jsbarcode.min.js'") && sw.includes("'lib/qrcode.js'"));
  assert.ok(html.includes('lib/jsbarcode.min.js') && html.includes('lib/qrcode.js'));
});

test('cartes de fidélité dans l’écran Magasin (et lien depuis Mes produits)', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const view = (id) => { const i = html.indexOf('<section id="view-' + id + '"'); return html.slice(i, html.indexOf('</section>', i)); };
  assert.ok(view('magasins').includes('id="sectCards"'), 'portefeuille dans Magasin');
  assert.ok(!view('produits').includes('id="sectCards"'));
  assert.ok(view('produits').includes('href="#cartes"'), 'lien depuis Mes produits');
  assert.match(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), /h === 'cartes'/);
});
