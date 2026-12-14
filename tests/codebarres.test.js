// Codes-barres dessinés à partir des numéros (EAN-13, EAN-8, UPC-A) : relus par un décodeur indépendant.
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

// Décodeur de référence (norme GS1) : motifs → chiffres, chiffre de tête déduit des parités.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map((p) => p.split('').map((b) => (b === '1' ? '0' : '1')).join(''));
const G = R.map((p) => p.split('').reverse().join(''));
const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function decode(m) {
  assert.ok(m.startsWith('101') && m.endsWith('101'));
  if (m.length === 67) {
    assert.strictEqual(m.slice(31, 36), '01010');
    const left = [0, 1, 2, 3].map((i) => L.indexOf(m.substr(3 + 7 * i, 7)));
    const right = [0, 1, 2, 3].map((i) => R.indexOf(m.substr(36 + 7 * i, 7)));
    return left.concat(right).join('');
  }
  assert.strictEqual(m.length, 95);
  assert.strictEqual(m.slice(45, 50), '01010');
  let par = '';
  const left = [0, 1, 2, 3, 4, 5].map((i) => {
    const p = m.substr(3 + 7 * i, 7);
    if (L.indexOf(p) >= 0) { par += 'L'; return L.indexOf(p); }
    par += 'G'; return G.indexOf(p);
  });
  const right = [0, 1, 2, 3, 4, 5].map((i) => R.indexOf(m.substr(50 + 7 * i, 7)));
  return PAR.indexOf(par) + left.concat(right).join('');
}

test('EAN-13, EAN-8 et UPC-A relus à l’identique', () => {
  for (const c of ['3017620422003', '4006381333931', '5000112637922', '0033383654324', '2001234567893']) {
    if (!AP.validGTIN(c)) continue;
    assert.strictEqual(decode(AP.barcodeModules(c).modules), c.padStart(13, '0'), c);
  }
  assert.strictEqual(decode(AP.barcodeModules('96385074').modules), '96385074');
  assert.strictEqual(AP.barcodeModules('033383654324').digits, '0033383654324'); // UPC-A
  assert.strictEqual(AP.barcodeModules('00033383654324').digits, '0033383654324'); // GTIN-14
  assert.strictEqual(AP.barcodeModules('33383654324').digits, '0033383654324'); // zéros de tête perdus (RappelConso)
});

test('numéro impossible : rien n’est dessiné', () => {
  assert.strictEqual(AP.barcodeSvg('3017620422004'), null); // clé fausse
  assert.strictEqual(AP.barcodeSvg('123'), null);
  assert.strictEqual(AP.barcodeSvg('12345678901234'), null); // GTIN-14 hors magasin
  assert.strictEqual(AP.barcodeSvg(''), null);
});

test('SVG : fond blanc, barres noires, texte lisible', () => {
  const svg = AP.barcodeSvg('3017620422003', 'Nutella');
  assert.match(svg, /^<svg [^>]*viewBox="0 0 113 70"/);
  assert.match(svg, /aria-label="Nutella 3017620422003"/);
  assert.strictEqual((svg.match(/<rect /g) || []).length - 1, 30); // 30 barres pour un EAN-13
  assert.strictEqual(AP.barcodeText('3017620422003'), '3 017620 422003');
  assert.strictEqual(AP.barcodeText('96385074'), '9638 5074');
  assert.ok(!/<script/i.test(AP.barcodeSvg('3017620422003', '<script>')));
});
