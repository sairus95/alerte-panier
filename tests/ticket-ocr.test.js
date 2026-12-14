// Lecture des tickets de grandes surfaces (1.15.0) : préparation de la photo, nettoyage des lignes lues,
// mots abrégés ou mal lus. Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
const AP = ctx.self.AP;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('lignes lues : débris des colonnes, prix, TVA et chiffres pris pour des lettres retirés', () => {
  const cases = [
    ['A        Salade iceberg                         4,98 À', 'Salade iceberg'],
    ['Steak haché 15% MG              5, 33 A       3', 'Steak haché 15% MG'],
    ['|     Thon au naturel 3x               8,43 A       ;', 'Thon au naturel 3x'],
    ['CH0COLAT N0IR 70%  1,89 B', 'CHOCOLAT NOIR 70%'],
    ['0EUFS PLEIN AIR X12  3,10', 'OEUFS PLEIN AIR X12'],
    ['YAOURT NAT B1O X8   2,39 B', 'YAOURT NAT BIO X8'],
    ['EAU MINERALE 6X1,5L 3,49 B', 'EAU MINERALE 6X1,5L'],   // « 6X1,5L » n'est pas un prix
    ['CRF COMTE AOP 250G 3,49 B 1', 'CRF COMTE AOP 250G'],
    ['STEAK HACHE 5%MG X2 4,79 € B', 'STEAK HACHE 5%MG X2'],
    ['2 x 4,07', '2 x 4,07']                                   // ligne de quantité : écartée plus tard
  ];
  cases.forEach(([a, b]) => assert.strictEqual(AP.ocrLine(a), b, a));
  assert.strictEqual(AP.ocrFix('250G 5%MG 4X125G'), '250G 5%MG 4X125G');
});

test('mots abrégés ou mal lus retrouvés, sans confusions grossières', () => {
  const yes = [['frmg', 'fromage'], ['blc', 'blanc'], ['prc', 'porc'], ['chvr', 'chevre'], ['strasbourq', 'strasbourg'], ['emment', 'emmental'], ['saucis', 'saucisson']];
  const no = [['pdt', 'produit'], ['pate', 'patate'], ['creme', 'crepe'], ['bache', 'buche'], ['lait', 'laitue'.slice(0, 3) + 'x'], ['salade', 'malade']];
  yes.forEach(([a, b]) => assert.ok(AP.tokTicket(a, b), a + ' → ' + b));
  no.forEach(([a, b]) => assert.ok(!AP.tokTicket(a, b), a + ' ≠ ' + b));
  assert.deepStrictEqual(plain(AP.ticketTokens('CRF COMTE AOP 250G')), ['carrefour', 'comte', 'aop']);
});

test('ticket lu de travers : magasin, date et produits retrouvés (textes OCR réels du banc d’essai)', () => {
  const want = JSON.parse(read('tests/fixtures/ocr/attendu.json'));
  Object.keys(want).forEach((f) => {
    const p = AP.ticketParse(read('tests/fixtures/ocr/' + f));
    const found = want[f].produits.filter((it) => {
      const t = AP.ticketTokens(it);
      return p.lines.some((l) => { const lt = AP.ticketTokens(l); return t.filter((x) => lt.some((y) => AP.tokTicket(x, y))).length / t.length >= 0.75; });
    });
    assert.ok(found.length >= Math.ceil(want[f].produits.length * 0.8), f + ' : ' + found.length + '/' + want[f].produits.length);
    assert.ok(p.store, f + ' : enseigne');
    assert.strictEqual(p.date, '2026-12-13', f + ' : date');
    assert.ok(!p.lines.some((l) => /total|payer|tva|caisse|merci/i.test(l)), f + ' : pas de ligne de total ou de paiement');
  });
});

test('ligne abrégée de grande surface face à une fiche de rappel', () => {
  const R = (title, brand) => ({ id: title, title, brand, models: '', gtins: [], distrib: 'Carrefour', date: '2026-12-10' });
  const t = { store: 'carrefour', date: '2026-12-12', lines: ['FRMG BLC 0% 500G', 'SAUCIS SEC PUR PRC', 'CRF COMTE AOP 250G', 'TOMATES GRAPPE'] };
  const recs = [R('Fromage blanc 0 % MG', 'Les Prés'), R('Saucisson sec pur porc', 'Cochonou'), R('Comté AOP 6 mois', 'Carrefour'), R('Chargeur USB', 'X')];
  const got = plain(AP.ticketMatches(t, recs).map((m) => [m.r.id, m.line]));
  assert.deepStrictEqual(got.map((x) => x[0]).sort(), ['Comté AOP 6 mois', 'Fromage blanc 0 % MG', 'Saucisson sec pur porc']);
  const comte = AP.ticketMatches(t, recs).find((m) => m.r.id === 'Comté AOP 6 mois');
  // « CRF » = Carrefour : la marque de la fiche est retrouvée, correspondance forte.
  assert.deepStrictEqual([comte.line, comte.level], ['CRF COMTE AOP 250G', 'forte']);
});

// Images de synthèse en niveaux de gris.
function canvas(w, h, v) { return new Uint8ClampedArray(w * h).fill(v); }
function rect(g, w, x0, y0, x1, y1, v) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[y * w + x] = v; }

test('papier repéré sur la table, pas de recadrage sur fond clair', () => {
  const w = 300, h = 400, g = canvas(w, h, 60);
  rect(g, w, 100, 60, 200, 360, 235);
  for (let y = 80; y < 340; y += 12) rect(g, w, 110, y, 190, y + 5, 40); // lignes de texte
  const c = plain(AP.ocrCrop(g, w, h));
  assert.ok(c.x < 100 / w && c.x > 80 / w && c.y < 60 / h && c.w > 100 / w && c.w < 120 / w && c.h > 300 / h && c.h < 335 / h, JSON.stringify(c));
  assert.strictEqual(AP.ocrCrop(canvas(w, h, 240), w, h), null);
  const small = canvas(w, h, 60); rect(small, w, 10, 10, 30, 30, 240);
  assert.strictEqual(AP.ocrCrop(small, w, h), null); // reflet, pas un ticket
});

test('taille de lecture : 1400 px de large, 5 Mpx au plus, agrandissement limité', () => {
  const sz = (w, h) => { const k = AP.ocrScale(w, h); return [Math.round(w * k), Math.round(h * k)]; };
  assert.deepStrictEqual(sz(700, 1200), [1400, 2400]);      // petit ticket agrandi
  assert.deepStrictEqual(sz(3000, 4000), [1400, 1867]);     // photo rapprochée réduite
  const [w, h] = sz(1000, 6000);                            // très long ticket
  assert.ok(w * h <= 5.01e6 && w < 1400, w + '×' + h);
  assert.deepStrictEqual(sz(200, 300), [500, 750]);         // 2,5 fois au plus
});

test('ombre retirée : papier blanc partout, encre noire', () => {
  const w = 400, h = 300, g = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = 230 - 140 * (x / w); // ombre de gauche à droite
  for (let y = 20; y < h - 20; y += 16) for (let x = 20; x < w - 20; x++) if (x % 7 < 4) for (let d = 0; d < 5; d++) g[(y + d) * w + x] = Math.round((230 - 140 * (x / w)) * 0.35);
  AP.ocrClean(g, w, h);
  assert.ok(g[10 * w + 15] >= 240 && g[10 * w + 385] >= 240, 'papier : ' + g[10 * w + 15] + ' / ' + g[10 * w + 385]);
  assert.ok(g[22 * w + 21] <= 60 && g[22 * w + 378] <= 60, 'encre : ' + g[22 * w + 21] + ' / ' + g[22 * w + 378]);
});

test('texte incliné : angle mesuré puis redressé', () => {
  const w = 800, h = 600, g = canvas(w, h, 255), t = 4 * Math.PI / 180;
  for (let k = 0; k < 12; k++) for (let x = 100; x < 700; x++) {
    if ((x >> 3) % 3 === 0) continue;
    const y = Math.round(80 + k * 40 + x * Math.tan(t));
    for (let d = 0; d < 6; d++) g[(y + d) * w + x] = 0;
  }
  const s = AP.ocrSkew(g, w, h);
  assert.ok(Math.abs(s - 4) <= 0.3, 'angle ' + s);
  assert.ok(Math.abs(AP.ocrSkew(AP.ocrRotate(g, w, h, -s), w, h)) <= 0.3);
  assert.strictEqual(AP.ocrSkew(canvas(100, 100, 255), 100, 100), 0);
});

test('application : préparation du ticket et mode « bloc de texte » branchés', () => {
  const app = read('app.js');
  assert.match(app, /prepImage\(file, true, true\)/);
  assert.match(app, /recognize\(canvas, true\)/);
  assert.match(app, /tessedit_pageseg_mode: '6'/);
  assert.match(app, /AP\.ocrCrop\(/);
  assert.match(app, /AP\.ocrRotate\(g, w, h, -skew\)/);
  // La lecture du lot (emballage) garde la préparation simple.
  assert.match(app, /recognize\(await prepImage\(file, false\)\)/);
});

// 1.15.1 : fusion avec la branche v1.15.0-lecture-tickets (nettoyage des tickets en majuscules, enseigne mal lue).
test('ticket en minuscules (Lidl) avec en-tête en majuscules : libellés gardés entiers ; enseigne courte mal lue', () => {
  const p = AP.ticketParse('LIDL\nBIENVENUE\n12 AVENUE DE LA REPUBLIQUE\nSteak haché 15% MG   5,33 A\nPâte à tartiner noisettes  7,38 A\nSalade iceberg   4,98 A\nTOTAL 17,69\nCB EMV SANS CONTACT\nMERCI DE VOTRE VISITE');
  assert.deepStrictEqual(plain(p.lines), ['Steak haché 15% MG', 'Pâte à tartiner noisettes', 'Salade iceberg']);
  assert.strictEqual(AP.ticketParse('IIDI   |\nBIENVENUE\nSteak haché 15% MG  5,33 A').store, 'lidl');
  assert.strictEqual(AP.ticketParse('C0RA\nPAIN DE MIE 1,10').store, 'cora');
});

// 1.17.1 : vrai ticket Carrefour Market (photo de l'utilisateur du 14/12/2026, 2 articles, papier froissé,
// filigrane « Papier garanti sans phénol » au dos). Textes bruts de Tesseract.js 5.1.1, photo entière et recadrée.
test('vrai ticket Carrefour Market : seuls les produits, entre l’en-tête des colonnes et le total', () => {
  ['vrai-carrefour-market.txt', 'vrai-carrefour-market-recadre.txt'].forEach((f) => {
    const p = AP.ticketParse(read('tests/fixtures/ocr/' + f));
    assert.strictEqual(p.store, 'carrefour', f);
    assert.strictEqual(p.date, '2026-12-14', f);
    assert.strictEqual(p.lines.length, 2, f + ' : ' + JSON.stringify(p.lines));
    assert.ok(/URAPPY CHI/.test(p.lines[0]), f + ' : ' + p.lines[0]);
    assert.ok(/BACAR/.test(p.lines[1]), f + ' : ' + p.lines[1]);   // « 37.5% » lu « 97088 » ou « 37:88 » : ligne gardée
  });
});

test('colonne des prix mal lue, heure en majuscules, quantité lue en lettres', () => {
  assert.strictEqual(AP.ocrLine('7 T0CL BACARDI 97088    :       « Ma.65e'), '7 70CL BACARDI 97088');
  assert.strictEqual(AP.ocrLine('| *1800 BE URAPPY CHI                      3.196'), '| *1800 BE URAPPY CHI');
  assert.strictEqual(AP.ocrLine('*190G BE URAPPY CHI 3.196'), '*190G BE URAPPY CHI');   // € lu « 6 »
  assert.strictEqual(AP.ocrLine('CAFE MOULU    ARABICA     0,72 B'), 'CAFE MOULU ARABICA');  // écart dans le libellé gardé
  assert.strictEqual(AP.ocrFix('T0CL 5OOG SOL BIO 1L'), '70CL 500G SOL BIO 1L');
  assert.deepStrictEqual(plain(AP.ticketTokens('7 TOCL BaCAROI 37:687 R- WL65')), ['bacaroi']);
  assert.deepStrictEqual(plain(AP.ticketParse('Dimanche de 8H30 à 12H30\nBACARDI 37:88 17,65').lines), ['BACARDI 37:88']);
});

test('lettres de même forme mal lues (« BACAROT » → bacardi), sans confondre des produits différents', () => {
  assert.ok(AP.tokTicket('bacarot', 'bacardi'));
  assert.ok(AP.tokTicket('bacaroi', 'bacardi'));
  const W = ('fromage poulet jambon saucisson saucisse chocolat biscuit yaourt camembert emmental beurre farine cereales tomate ' +
    'carotte salade lardons fumees allumettes bacardi saumon sardine crevette moules huitres steak hache canard lapin vanille ' +
    'fraise framboise cerise abricot banane orange citron noisette amande pistache spaghetti lasagne raviolis quiche brioche ' +
    'croissant baguette confiture compote moutarde ketchup vinaigre lentilles haricots legumes sorbet cookies galettes crepes ' +
    'limonade chevre brebis roquefort reblochon raclette mozzarella parmesan cheddar rillettes terrine chorizo merguez boudin').split(' ');
  W.forEach((a) => W.forEach((b) => { if (a !== b) assert.ok(!AP.tokTicket(a, b), a + ' ≠ ' + b); }));
});

test('ligne Bacardi du vrai ticket face à une fiche de rappel : « possible », jamais certain', () => {
  const R = (id, title, brand) => ({ id, title, brand, models: '', gtins: [], distrib: 'Carrefour Market', date: '2026-12-10' });
  const recs = [R('bac', 'Rhum Bacardi Carta Blanca 37,5 % 70 cl', 'Bacardi'), R('bacon', 'Bacon fumé', 'Herta')];
  ['70CL BACARDI 97088', '7001 BACAROT 37:88', '7 TOCL BaCAROI 37:687 R- WL65'].forEach((line) => {
    const t = { id: 't', date: '2026-12-14', store: 'carrefour', lines: ['1800 BE URAPPY CHI', line], dismissed: [] };
    assert.deepStrictEqual(plain(AP.ticketMatches(t, recs).map((m) => [m.r.id, m.level])), [['bac', 'possible']], line);
  });
});
