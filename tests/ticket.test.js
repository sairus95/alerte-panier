// Tests de la lecture des tickets et du rapprochement avec les rappels (core.js).
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
const AP = ctx.self.AP;

const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const fr = (d) => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
const recall = (id, o) => Object.assign({ id, gtins: [], distrib: '', date: iso(ago(3)), brand: '', models: '', title: '' }, o);

const TICKET = [
  'CARREFOUR MARKET', '12 AV DE LA REPUBLIQUE', '75011 PARIS', 'TEL 01 23 45 67 89', 'SIRET 123 456 789 00012',
  'FROM FRAIS HERBES 150G      1,89 A', 'BAGUETTE TRADITION         1,10', 'STEAK HACHE 5%MG 2X125G    4,35',
  'LAIT DEMI ECR 1L           1,05', 'CHIPS PAPRIKA 125G         1,90', '2 X 0,95', 'NUTELLA 400G               3,99',
  'JB CUIT SUP FLEURY MIC X4  2,79', 'FRAIS DES BOIS             1,00', 'REMISE FIDELITE           -0,50',
  'TOTAL                     17,57', 'CB SANS CONTACT           17,57', fr(ago(2)) + ' 18:42  CAISSE 004', 'MERCI DE VOTRE VISITE'
].join('\n');

const RECALLS = [
  recall('fromage', { title: 'Fromage frais aux herbes 150 g', brand: 'Marque Exemple', distrib: 'Carrefour, E.Leclerc' }),
  recall('chips', { title: 'Chips saveur paprika 125 g', brand: 'Exemple Snacks', distrib: 'Lidl' }),
  recall('jambon', { title: 'Jambon cuit supérieur 4 tranches', brand: 'Fleury Michon', distrib: 'Carrefour, Auchan' }),
  recall('nutella', { title: 'Pâte à tartiner noisettes cacao', brand: 'Nutella' }),
  recall('fraises', { title: 'Fraises gariguette 250 g', distrib: 'Carrefour' }),
  recall('lait-ancien', { title: 'Lait demi-écrémé UHT 1 L', brand: 'Lactel', date: iso(ago(200)) })
];

test('lit les produits, l’enseigne et la date du ticket', () => {
  const p = AP.ticketParse(TICKET);
  assert.strictEqual(p.store, 'carrefour');
  assert.strictEqual(p.date, iso(ago(2)));
  assert.deepStrictEqual(Array.from(p.lines), ['FROM FRAIS HERBES 150G', 'BAGUETTE TRADITION', 'STEAK HACHE 5%MG 2X125G',
    'LAIT DEMI ECR 1L', 'CHIPS PAPRIKA 125G', 'NUTELLA 400G', 'JB CUIT SUP FLEURY MIC X4', 'FRAIS DES BOIS']);
});

test('rapproche les libellés abrégés des rappels, avec le bon niveau', () => {
  const p = AP.ticketParse(TICKET);
  const t = { id: 't', date: p.date, store: p.store, lines: p.lines, dismissed: [] };
  const got = Object.fromEntries(AP.ticketMatches(t, RECALLS).map((m) => [m.r.id, m.level]));
  assert.deepStrictEqual(got, { fromage: 'forte', jambon: 'forte', chips: 'possible', nutella: 'possible' });
});

test('ignore un rappel écarté par l’utilisateur ou publié trop longtemps avant l’achat', () => {
  const t = { id: 't', date: iso(ago(2)), store: '', lines: ['FROM FRAIS HERBES 150G', 'LAIT DEMI ECR 1L'], dismissed: ['fromage'] };
  assert.strictEqual(AP.ticketMatches(t, RECALLS).length, 0);
});

test('un ticket de plus de 90 jours n’est plus surveillé', () => {
  const list = [{ lines: ['A'], date: iso(ago(10)) }, { lines: ['B'], date: iso(ago(120)) }];
  assert.strictEqual(AP.activeTickets(list).length, 1);
});

test('les alertes de fond signalent un rappel lié à un ticket', () => {
  const t = { id: 't', date: iso(ago(2)), store: 'carrefour', lines: ['FROM FRAIS HERBES 150G'], dismissed: [] };
  assert.deepStrictEqual(Array.from(AP.reasons(RECALLS[0], {}, new Set(), [t])), ['ticket']);
  assert.deepStrictEqual(Array.from(AP.reasons(RECALLS[0], { alertTickets: false }, new Set(), [t])), []);
});

test('vérifie la clé de contrôle des codes-barres', () => {
  assert.strictEqual(AP.validGTIN('3017620422003'), true);
  assert.strictEqual(AP.validGTIN('3017620422004'), false);
});
