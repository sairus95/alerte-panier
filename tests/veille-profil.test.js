// Version 1.19.0 : alertes complètes application fermée (veille Android) : tickets (codes probables du catalogue
// Open Food Facts), alertes européennes et hors UE (index des codes-barres publié chaque matin).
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
const today = new Date().toISOString().slice(0, 10);
const TICKETS = [
  { id: 'a', date: today, lines: ['BACAROT CARTA BLANCA 70CL', 'NUTELLA'], codes: [
    { line: 'BACAROT CARTA BLANCA 70CL', name: 'Bacardi Carta Blanca 70 cl – Bacardi', codes: ['05010677850100'] },
    { line: 'NUTELLA', name: 'Nutella 400 g – Ferrero', codes: ['3017620422003', '3017620425035'] }] },
  { id: 'old', date: '2025-01-01', lines: ['VIEUX'], codes: [{ line: 'VIEUX', name: 'Vieux produit', codes: ['1234567890128'] }] },
  { id: 'b', date: today, lines: ['NUTELLA 400G'], codes: [{ line: 'NUTELLA 400G', name: 'Nutella 400 g – Ferrero', codes: ['3017620422003'] }] }
];

test('codes des tickets encore surveillés confiés à la veille, sans doublon, réglage respecté', () => {
  const AP = load();
  assert.deepStrictEqual(plain(AP.ticketCodeList(TICKETS, {})), [
    ['5010677850100', 'Bacardi Carta Blanca 70 cl – Bacardi'], ['3017620422003', 'Nutella 400 g – Ferrero'], ['3017620425035', 'Nutella 400 g – Ferrero']]);
  assert.deepStrictEqual(plain(AP.ticketCodeList(TICKETS, { alertTickets: false })), [], 'alertes de tickets désactivées');
  const cfg = AP.veilleConfig({ notif: true }, [{ code: '3017620422003' }], [], null, [], [], TICKETS, ['eu-SR-1', 'monde-US-FDA-1']);
  assert.strictEqual(cfg.tickets.length, 3);
  assert.deepStrictEqual(plain(cfg.shared), ['eu-SR-1', 'monde-US-FDA-1']);
  const off = AP.veilleConfig({ notif: true, alertProducts: false }, [], [], null, [], [], TICKETS, []);
  assert.deepStrictEqual(plain(off.tickets), [], 'alertes « mes produits » désactivées : rien');
});

test('index des codes-barres Europe + hors UE : codes valides, adresses des fiches, petit fichier', () => {
  const b = require('../scripts/build-codes.js');
  const eu = { generated: '2026-12-15T05:30:00Z', alerts: [
    { id: 'SR/03572/26', p: 'Station de recharge', b: 'JATRHG', nc: 'France', g: ['7079317191322', '123'] },
    { id: 'R2', p: 'Sans code', nc: 'Italie' }] };
  const monde = { generated: '2026-12-15T05:40:00Z', alerts: [
    { id: 'US-FDA-H-0239-2027', pays: 'US', t: 'Cookie Dough Bites', b: 'Hackney', g: ['850036694694'] },
    { id: 'AU-FSANZ-x', pays: 'AU', t: 'Mussels', g: [] }] };
  const r = b.build(eu, monde, Date.parse('2026-12-15T06:00:00Z'));
  assert.strictEqual(r.count, 2);
  assert.deepStrictEqual(plain(r.items), [
    ['eu-SR-03572-26', 'eu', 'France', 'Station de recharge — JATRHG', ['7079317191322']],
    ['monde-US-FDA-H-0239-2027', 'monde', 'États-Unis', 'Cookie Dough Bites — Hackney', ['850036694694']]]);
  const AP = load();
  assert.strictEqual(r.items[0][0], AP.euRoute('SR/03572/26'), 'même adresse que l’application');
  assert.strictEqual(r.items[1][0], AP.mondeRoute('US-FDA-H-0239-2027'));
});

test('application, plugin et workflow branchés', () => {
  const app = read('app.js'), plug = read('android/app/src/main/java/io/github/sairus95/lotcheck/veille/VeillePlugin.java');
  const eng = read('android/app/src/main/java/io/github/sairus95/lotcheck/veille/VeilleEngine.java');
  assert.ok(/AP\.veilleConfig\(S\.prefs, S\.products, S\.history, sync, S\.latest && S\.latest\.items, S\.stock, S\.tickets, shared\)/.test(app));
  assert.strictEqual((app.match(/concat\(ticketCodeProducts\(\)\);/g) || []).length, 2, 'tickets comparés aux listes Europe / Monde, application ouverte');
  assert.ok(/put\(e, "tickets", call\.getArray\("tickets"\)\);/.test(plug) && /put\(e, "appShared", call\.getArray\("shared"\)\);/.test(plug));
  assert.ok(/codes\/alertes\.json/.test(eng) && /If-None-Match/.test(eng) && /SHARED_EVERY/.test(eng));
  assert.ok(/try \{ runShared\(c, p, cfg, now\); \} catch/.test(eng), 'une panne de l’index n’arrête pas la veille');
  assert.ok(/node scripts\/build-codes\.js out/.test(read('.github/workflows/donnees.yml')));
});
