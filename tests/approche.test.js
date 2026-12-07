// Tests de l'alerte à l'approche d'un magasin (partie JavaScript).
// Les règles du téléphone (Java) sont testées par android/app/src/test/.../ApprocheRulesTest.java,
// avec les mêmes enseignes (fichier enseignes.tsv, vérifié ici).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'approche.js'), 'utf8'), ctx);
const AP = ctx.self.AP, Approche = ctx.self.Approche;
const TSV = path.join(__dirname, '..', 'android', 'app', 'src', 'test', 'resources', 'enseignes.tsv');

const R = (id, title, distrib, ended = false) => ({ id, title, distrib, ended });

test('résumé : rappels en cours par enseigne, titres, rappels vendus partout', () => {
  const s = Approche.summary([
    R('1', 'Fromage A', 'Carrefour, Leclerc'),
    R('2', 'Steak B', 'Carrefour Market'),
    R('3', 'Jouet C', 'Lidl'),
    R('4', 'Biscuits D', ''), // distribution non précisée
    R('5', 'Pâté E', 'toutes enseignes'),
    R('6', 'Ancien F', 'Carrefour', true) // procédure terminée
  ]);
  assert.deepStrictEqual(Object.keys(s).sort(), ['carrefour', 'leclerc', 'lidl']);
  assert.strictEqual(s.carrefour.n, 2);
  assert.deepStrictEqual(Array.from(s.carrefour.titles), ['Fromage A', 'Steak B']);
  assert.strictEqual(s.carrefour.label, 'Carrefour');
  assert.strictEqual(s.carrefour.other, 2); // D et E restent signalés
  assert.strictEqual(s.lidl.n, 1);
  assert.strictEqual(s.lidl.other, 2);
});

test('résumé : trois titres au plus, aucune enseigne sans rappel', () => {
  const items = [1, 2, 3, 4, 5].map((i) => R(String(i), 'Produit ' + i, 'Auchan'));
  const s = Approche.summary(items);
  assert.strictEqual(s.auchan.n, 5);
  assert.strictEqual(s.auchan.titles.length, 3);
  assert.strictEqual(s.monoprix, undefined);
  assert.deepStrictEqual(Object.keys(Approche.summary([])), []);
  assert.deepStrictEqual(Object.keys(Approche.summary(null)), []);
});

test('enseignes envoyées au téléphone : motifs sans drapeau, relisibles en Java', () => {
  const b = Approche.brands();
  assert.strictEqual(b.length, AP.ENSEIGNES.length);
  AP.ENSEIGNES.forEach((e) => assert.strictEqual(e[2].flags, '', e[0] + ' : le drapeau serait perdu côté Java'));
  b.forEach(([k, label, src]) => {
    assert.ok(k && label && src);
    // Syntaxes propres à JavaScript, absentes ou différentes en Java.
    assert.ok(!/\(\?<[=!]|\\[ku]\{|\(\?<\w+>/.test(src), k + ' : syntaxe non portable');
  });
});

test('fichier enseignes.tsv des tests Java à jour', () => {
  const want = Approche.brands().map((b) => b.join('\t')).join('\n') + '\n';
  if (process.env.UPDATE_FIXTURES) fs.writeFileSync(TSV, want);
  assert.strictEqual(fs.readFileSync(TSV, 'utf8'), want, 'Relancer avec UPDATE_FIXTURES=1 node --test tests/approche.test.js');
});

test('nom de magasin OpenStreetMap → enseigne (mêmes cas que le test Java)', () => {
  const cas = { 'Carrefour Market': 'carrefour', 'E.Leclerc Drive': 'leclerc', 'Super U': 'systeme-u', 'U Express': 'systeme-u',
    'Intermarché Super': 'intermarche', "Monop'": 'monoprix', 'Lidl': 'lidl', 'Biocoop Les Halles': 'biocoop' };
  for (const [nom, cle] of Object.entries(cas)) assert.strictEqual(AP.enseigneKey(nom), cle, nom);
});
