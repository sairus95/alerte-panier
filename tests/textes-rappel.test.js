// Textes de rappel en clair (1.20.1) : produits visés, lots, dates et codes d'une fiche à plusieurs produits.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
const AP = ctx.self.AP;
const plain = (x) => JSON.parse(JSON.stringify(x));
const A = '0201336000000$pas de lot$date limite de consommation$2026-12-02$';
const B = '1111651111113$pas de lot$date limite de consommation$2026-12-02$';

test('fiche signalée le 21/12/2026 : le code du 2e produit n’est plus pris pour une date', () => {
  for (const ident of [A + ', ' + B, A + '|' + B, A + ' | ' + B]) {
    const it = plain(AP.identItems(ident));
    assert.deepStrictEqual(it, [{ codes: [{ c: '0201336000000', ok: false }, { c: '1111651111113', ok: false }], lot: '',
      dateLabel: 'Date limite de consommation (DLC)', date: '02/12/2026' }]);
    assert.match(AP.identIntro(it), /ne donne pas de numéro de lot/);
    assert.deepStrictEqual(plain(AP.identLines(ident)), ['Sans numéro de lot · Date limite de consommation (DLC) 02/12/2026']);
    // La date suffit : aucun lot à réclamer, un faux code-barres n'est pas un lot.
    assert.strictEqual(AP.lotCheck({ ident }, { date: '02/12/2026' }).verdict, 'concerne');
    assert.strictEqual(AP.lotCheck({ ident }, { date: '09/12/2026' }).verdict, 'absent');
  }
});

test('liste de l’API : tous les codes-barres sont retrouvés', () => {
  const fields = ['id', 'libelle', 'identification_produits', 'date_publication'].map((name) => ({ name, label: name, type: 'text' }));
  const s = AP.mapFields(fields);
  const r = AP.toRecall({ id: '1', libelle: 'x', date_publication: '2026-12-01', identification_produits: ['3760289220694$A12$non concerné$$', '3760289220748$B34$non concerné$$'] }, s);
  assert.deepStrictEqual(plain(r.gtins), ['3760289220694', '3760289220748']);
  assert.deepStrictEqual(plain(AP.identGtins('3760289220694$A12$$$, 3760289220748$B34$$$')), ['3760289220694', '3760289220748']);
});

test('une liste de lots à virgules n’est pas coupée, une plage de dates reste une plage', () => {
  const x = plain(AP.identItems('3760289220694$12345678, 22345678$DLC$2026-12-02$2026-12-05'));
  assert.strictEqual(x.length, 1);
  assert.strictEqual(x[0].lot, '12345678, 22345678');
  assert.strictEqual(x[0].date, 'du 02/12/2026 au 05/12/2026');
});

test('mentions « sans lot » reconnues, vrais lots gardés', () => {
  for (const t of ['pas de lot', 'aucun lot', 'sans lot', 'sans numéro de lot', 'non concerné', 'non communiqué', 'Néant', 'N/A', '']) {
    assert.strictEqual(AP.identItems('3760289220694$' + t + '$DLC$2026-12-02$')[0].lot, '', t);
  }
  for (const t of ['L2412A', 'tous les lots', 'ken134f', 'X12', '0457']) assert.strictEqual(AP.identItems('3760289220694$' + t + '$DLC$2026-12-02$')[0].lot, t);
  assert.strictEqual(AP.identItems('3760289220694$Lots 2025-14 à 2025-22')[0].lot, '2025-14 à 2025-22');
});

test('fiche mixte : un produit sans lot n’est jamais écarté par « lot absent »', () => {
  const r = { ident: '3760289220694$L100$DLC$2026-12-10$|3760289220748$pas de lot$DLC$2026-12-02$' };
  assert.strictEqual(AP.lotCheck(r, { lot: 'ZZ99', date: '02/12/2026' }).verdict, 'concerne');
  assert.deepStrictEqual(plain((({ verdict, need }) => ({ verdict, need }))(AP.lotCheck(r, { lot: 'ZZ99' }))), { verdict: 'incomplet', need: 'date' });
  assert.strictEqual(AP.lotCheck(r, { lot: 'ZZ99', date: '20/12/2026' }).verdict, 'absent');
  assert.strictEqual(AP.lotCheck(r, { lot: 'L100', date: '10/12/2026' }).verdict, 'concerne');
  assert.strictEqual(AP.lotCheck(r, { lot: 'ZZ99', gtin: '3760289220694' }).verdict, 'absent');
});

test('fiche sans lot ni date : tout est à considérer comme concerné', () => {
  assert.match(AP.identIntro(AP.identItems('')), /tous les exemplaires/);
  assert.match(AP.identIntro(AP.identItems('3760289220694$pas de lot$non concerné$$')), /tous les exemplaires/);
});
