// Tests de la vérification du lot (« Mon produit est-il concerné ? »).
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

// Champ « identification des produits » : GTIN $ lot $ date, produits séparés par « | ».
const RAPPEL = { id: 'r1', ident: '3017620422003$L2412A$15/12/2026|3017620422003$L2413B$16/12/2026' };
const verdict = (lot, date, r = RAPPEL) => AP.lotCheck(r, { lot, date }).verdict;

test('lot et date identiques : concerné', () => {
  assert.strictEqual(verdict('L2412A', '15/12/2026'), 'concerne');
  assert.strictEqual(verdict('lot l2412a', '15/12/2026'), 'concerne');
});

test('lot à un caractère près (I lu au lieu de 1) : peut-être concerné', () => {
  assert.strictEqual(verdict('L24I2A', '15/12/2026'), 'probable');
});

test('lot absent de la fiche : jamais présenté comme concerné', () => {
  assert.strictEqual(verdict('L9999Z', '01/01/2027'), 'absent');
});

test('saisie vide : demande les informations', () => {
  assert.strictEqual(verdict('', ''), 'incomplet');
});

test('fiche sans lot précis : tous les produits sont à considérer', () => {
  assert.strictEqual(verdict('A1', '', { id: 'r2', ident: '' }), 'sanslot');
});
