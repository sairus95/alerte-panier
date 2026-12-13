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

// 1.15.0 : lecture d'un ticket Intermarché photographié de travers (texte brut de Tesseract, tel quel).
const BRUIT = [
  "se 'terRmarché ' Ps", '— pe 77 ER Pa EEE', 'aa ee TN ä 1 mare ce SES - 2', '20 A AN RES;', 'cas en TRS : U4 06 22 PI',
  've ; EVIAN EAU MINERALE 6', 'sa es a PERRIER FIN AU Le 6 100 ERA 0e', 'me', 'ë Ft Cas MELON GROS CALIBRE P ——',
  'Pie mire 2X 2,30 EUR 4,60 EUR À ae', 'ss CHAMPIGNON PARIS BL 0,99 EUR À a', 'Ne -SS e LAIT.FEUIL.MOUS.CHOC ; - ,',
  'd Eee DANET.CHOCO MAGIX 4X 2,50 EUR À ;', '; a 3 QOHHERTA ALLUM.FUMEES C 1,89 EUR À Z', 'Ù ee —@es. — HERTA ALLUM.FUMEES © 1,89 EUR 4 ES',
  'à ee LOU PERAC BRIQUE BRE 2,52 EUR À ss', 'Lav VaQuAt FRAISE 4X 1,05 EUR À'
].join('\n');

test('nettoie un ticket mal lu : garde les libellés en majuscules, retire prix, « EUR », code TVA et bruit', () => {
  const p = AP.ticketParse(BRUIT);
  assert.strictEqual(p.store, 'intermarche'); // « terRmarché » reconnu malgré la faute
  assert.deepStrictEqual(Array.from(p.lines), ['EVIAN EAU MINERALE 6', 'PERRIER FIN AU', 'MELON GROS CALIBRE', 'CHAMPIGNON PARIS BL',
    'LAIT FEUIL MOUS CHOC', 'DANET CHOCO MAGIX 4X', 'QOHHERTA ALLUM FUMEES', 'HERTA ALLUM FUMEES', 'LOU PERAC BRIQUE BRE', 'VAQUAT FRAISE 4X']);
});

test('les libellés nettoyés se rapprochent encore des rappels', () => {
  const p = AP.ticketParse(BRUIT);
  const t = { id: 't', date: iso(ago(1)), store: p.store, lines: p.lines, dismissed: [] };
  const recs = [recall('herta', { title: 'Allumettes fumées', brand: 'Herta', distrib: 'Intermarché, Carrefour' })];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(AP.ticketMatches(t, recs).map((m) => [m.r.id, m.line, m.level]))),
    [['herta', 'HERTA ALLUM FUMEES', 'forte']]);
});

test('un volume dans le libellé n’est pas pris pour un prix, et une liste tapée à la main reste telle quelle', () => {
  assert.deepStrictEqual(Array.from(AP.ticketParse('VIN ROUGE BORDEAUX 0,75L 4,99 EUR A\nCOCA COLA 1,5L 2,10\nBEURRE DOUX 250G 2,40').lines),
    ['VIN ROUGE BORDEAUX 0,75L', 'COCA COLA 1,5L', 'BEURRE DOUX 250G']);
  assert.deepStrictEqual(Array.from(AP.ticketParse('lait demi écrémé\nfromage râpé\ncomté').lines), ['lait demi écrémé', 'fromage râpé', 'comté']);
});

test('l’enseigne retenue est celle du haut du ticket, pas une rue qui porte un nom d’enseigne', () => {
  assert.strictEqual(AP.ticketParse('INTERMARCHE SUPER\nAV DU GENERAL LECLERC\nPAIN 1,10\nLAIT 1,05\nBEURRE 2,00').store, 'intermarche');
  assert.strictEqual(AP.ticketParse('VIT ERMANCHE SUPER\nAV DU GENERAL LECLERC\nPAIN 1,10').store, 'intermarche');
});

// Photo synthétique : fond sombre, ticket clair au milieu, ombre sur la moitié droite.
function photo(w, h, box, shade) {
  const g = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const in_ = x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
    let v = in_ ? ((y - box.y) % 20 < 4 && (x - box.x) % 9 < 6 && x > box.x + 10 && x < box.x + box.w - 10 ? 40 : 235) : 70;
    if (shade && x > w / 2) v = Math.round(v * 0.45);
    g[y * w + x] = v;
  }
  return g;
}

// 1.15.1 : la préparation de la photo de la branche v1.15.0-lecture-tickets (paperBox, binarize, ticketScale) est
// remplacée par celle de main (ocrCrop, ocrClean, ocrScale), meilleure au banc d'essai ; ses cas d'essai sont gardés.
test('trouve le papier du ticket sur la photo, et ne recadre pas une photo déjà cadrée', () => {
  const W = 600, H = 1000, c = AP.ocrCrop(photo(W, H, { x: 200, y: 150, w: 220, h: 600 }), W, H);
  assert.ok(c, 'cadre trouvé');
  const b = { x: c.x * W, y: c.y * H, w: c.w * W, h: c.h * H };
  assert.ok(b.x <= 200 && b.x + b.w >= 420 && b.y <= 150 && b.y + b.h >= 750, 'le ticket est entier : ' + JSON.stringify(b));
  assert.ok(b.w < 400 && b.h < 900, 'le fond est retiré : ' + JSON.stringify(b));
  assert.strictEqual(AP.ocrCrop(photo(300, 500, { x: 0, y: 0, w: 300, h: 500 }), 300, 500), null);
});

test('le nettoyage garde le texte lisible dans l’ombre', () => {
  const w = 400, h = 200, g = AP.ocrClean(new Uint8ClampedArray(photo(w, h, { x: 0, y: 0, w, h }, true)), w, h);
  const at = (x, y) => g[y * w + x];
  assert.ok(at(20, 2) < 80 && at(20, 10) > 200, 'pleine lumière : ' + at(20, 2) + ' / ' + at(20, 10));
  assert.ok(at(320, 2) < 80 && at(320, 10) > 200, 'ombre : ' + at(320, 2) + ' / ' + at(320, 10));
  assert.ok(AP.ocrScale(700, 2000) > 1.8 && AP.ocrScale(3000, 8000) < 1); // petit ticket agrandi, grande photo réduite
});
