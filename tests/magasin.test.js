// Reconnaissance du magasin où l'on se trouve (application ouverte), magasins habituels, veille application fermée.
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
const plain = (x) => JSON.parse(JSON.stringify(x));

// Un mètre vers le nord ≈ 0,000009° de latitude.
const M = 1 / 111195;
const HOME = { lat: 48.85, lon: 2.35 };
const at = (north) => ({ lat: HOME.lat + north * M, lon: HOME.lon });
const OVERPASS = { elements: [
  { type: 'way', id: 11, center: at(0), tags: { shop: 'supermarket', brand: 'Carrefour Market', name: 'Carrefour Market République', 'addr:street': 'rue du Temple' } },
  { type: 'node', id: 22, lat: at(400).lat, lon: HOME.lon, tags: { shop: 'supermarket', brand: 'Lidl', name: 'Lidl' } },
  { type: 'node', id: 33, lat: at(60).lat, lon: HOME.lon, tags: { shop: 'toys', name: 'King Jouet' } }, // pas un supermarché
  { type: 'node', id: 44, lat: at(700).lat, lon: HOME.lon, tags: { shop: 'convenience', name: 'Franprix' } }
] };
const STORES = AP.parseStores(OVERPASS, HOME.lat, HOME.lon, 80);
const fix = (north, sec, acc) => Object.assign(at(north), { acc: acc == null ? 20 : acc, at: 1e12 + sec * 1000 });

test('magasins proches : supermarchés seulement, position envoyée arrondie à ~100 m', () => {
  assert.deepStrictEqual(plain(STORES.map((s) => s.id)), ['way/11', 'node/22', 'node/44']);
  const q = AP.nearQuery(48.856613, 2.352222);
  assert.match(q, /around:800,48\.857,2\.352\)/);
  assert.ok(!/48\.8566/.test(q));
});

test('magasins recherchés à nouveau seulement après 300 m ou 7 jours', () => {
  const cache = { lat: HOME.lat, lon: HOME.lon, at: 1e12, stores: [] };
  assert.strictEqual(AP.storesNeedRefresh(null, HOME.lat, HOME.lon, 1e12), true);
  assert.strictEqual(AP.storesNeedRefresh(cache, at(250).lat, HOME.lon, 1e12 + 3600000), false);
  assert.strictEqual(AP.storesNeedRefresh(cache, at(350).lat, HOME.lon, 1e12 + 3600000), true);
  assert.strictEqual(AP.storesNeedRefresh(cache, HOME.lat, HOME.lon, 1e12 + 8 * 86400000), true);
});

test('entrée confirmée après 45 s sur place, pas en passant devant', () => {
  let r = AP.trackStore({}, fix(5, 0), STORES);
  assert.strictEqual(r.event, null);
  r = AP.trackStore(r.state, fix(8, 20), STORES);
  assert.strictEqual(r.event, null); // 20 s seulement
  r = AP.trackStore(r.state, fix(3, 50), STORES);
  assert.strictEqual(r.event, 'enter');
  assert.strictEqual(r.store.id, 'way/11');
  r = AP.trackStore(r.state, fix(90, 80), STORES); // fond du magasin : on reste
  assert.strictEqual(r.event, 'stay');
  let car = AP.trackStore({}, fix(400, 0), STORES); // en voiture devant le Lidl, puis loin
  car = AP.trackStore(car.state, fix(900, 15), STORES);
  assert.strictEqual(car.event, null);
});

test('position trop imprécise : aucune conclusion', () => {
  let r = AP.trackStore({}, fix(0, 0, 500), STORES);
  r = AP.trackStore(r.state, fix(0, 60, 500), STORES);
  assert.strictEqual(r.event, null);
});

test('sortie au-delà de 300 m, puis autre magasin', () => {
  let r = AP.trackStore({}, fix(0, 0), STORES);
  r = AP.trackStore(r.state, fix(0, 60), STORES);
  assert.strictEqual(r.event, 'enter');
  r = AP.trackStore(r.state, fix(250, 120), STORES); // parking : encore chez Carrefour
  assert.strictEqual(r.event, 'stay');
  r = AP.trackStore(r.state, fix(400, 180), STORES); // devant le Lidl
  assert.strictEqual(r.event, 'leave');
  assert.strictEqual(r.store.id, 'way/11');
  r = AP.trackStore(r.state, fix(402, 240), STORES);
  assert.strictEqual(r.event, 'enter');
  assert.strictEqual(r.store.id, 'node/22');
});

test('rappels en cours qui citent l’enseigne, jamais ceux terminés', () => {
  const recs = [
    { id: '1', title: 'Fromage frais', distrib: 'Carrefour, Leclerc', ended: false, date: '2026-12-05', gtins: [] },
    { id: '2', title: 'Ancien rappel', distrib: 'Carrefour', ended: true, date: '2026-01-01', gtins: [] },
    { id: '3', title: 'Jouet', distrib: 'Lidl', ended: false, date: '2026-12-06', gtins: [] },
    { id: '4', title: 'Steak haché', distrib: 'carrefour market', ended: false, date: '2026-12-06', gtins: [] }
  ];
  assert.deepStrictEqual(plain(AP.storeSummary(recs, STORES[0]).items.map((r) => r.id)), ['4', '1']);
  assert.strictEqual(AP.storeSummary(recs, null).count, 0);
});

test('le magasin où l’on est passe en tête, 2 h au plus ; une alerte par magasin toutes les 6 h', () => {
  const now = Date.now();
  const prefs = { enseignes: ['leclerc', 'carrefour'], here: { id: 'way/11', key: 'carrefour', name: 'Carrefour', at: now - 60000 } };
  assert.deepStrictEqual(plain(AP.storeKeys(prefs)), ['carrefour', 'leclerc']);
  prefs.here.at = now - 3 * 3600000;
  assert.deepStrictEqual(plain(AP.storeKeys(prefs)), ['leclerc', 'carrefour']);
  assert.strictEqual(AP.visitDue({}, 'way/11', 1e12), true);
  assert.strictEqual(AP.visitDue({ 'way/11': 1e12 - 3600000 }, 'way/11', 1e12), false);
  assert.strictEqual(AP.visitDue({ 'way/11': 1e12 - 7 * 3600000 }, 'way/11', 1e12), true);
});

test('magasins habituels : 5 au plus, ajout et retrait, enseignes suivies', () => {
  let list = [];
  const s = (i, key) => ({ id: 'node/' + i, name: 'Magasin ' + i, key, addr: '', shop: 'supermarket', lat: 48.851234567, lon: 2.35, dist: 120 });
  for (let i = 0; i < 5; i++) { const r = AP.toggleHabituel(list, s(i, i % 2 ? 'lidl' : 'auchan')); assert.strictEqual(r.added, true); list = r.list; }
  const full = AP.toggleHabituel(list, s(9, 'carrefour'));
  assert.strictEqual(full.full, true);
  assert.strictEqual(full.list.length, 5);
  assert.strictEqual(list[0].lat, 48.8512); // position du magasin arrondie, pas de distance gardée
  assert.ok(!('dist' in list[0]));
  assert.strictEqual(AP.isHabituel(list, s(3, 'lidl')), true);
  const off = AP.toggleHabituel(list, s(3, 'lidl'));
  assert.strictEqual(off.added, false);
  assert.strictEqual(off.list.length, 4);
  // Enseignes des habituels suivies, le magasin choisi d'abord ; rien n'est masqué (storeRank trie seulement).
  const keys = AP.storeKeys({ enseignes: ['casino'], habituels: off.list, store: { key: 'monoprix', name: 'Monoprix' } });
  assert.deepStrictEqual(plain(keys), ['monoprix', 'lidl', 'auchan', 'casino']);
  const r = { distrib: 'Auchan, Lidl', gtins: [] };
  assert.deepStrictEqual(plain(AP.reasons(r, { habituels: off.list }, new Set(), [])), ['enseigne']);
  assert.deepStrictEqual(plain(AP.reasons(r, { habituels: off.list, alertStores: false }, new Set(), [])), []);
});

test('veille application fermée : seulement ce qu’il faut pour comparer, rien de personnel en trop', () => {
  const prefs = {
    notif: true, enseignes: ['leclerc'], cats: ['Alimentation'],
    habituels: [{ id: 'node/1', name: 'Épicerie du Coin', key: 'x:epicerie du coin' }],
    here: { id: 'way/11', key: 'carrefour', name: 'Carrefour', at: Date.now() }, // magasin du moment : pas suivi en arrière-plan
    store: { key: 'lidl', name: 'Lidl Bastille' }
  };
  const products = [{ code: '03017620422003', name: 'Pâte à tartiner', lotCheck: { lot: 'L2412' } }];
  // Scans : surveillés 30 jours (1.14.0), un scan sans date n'est plus surveillé.
  const history = [{ code: '3017620422003', at: Date.now() }, { code: '5000112637922', at: Date.now() - 86400000 }, { code: '3274080005003' }];
  const c = plain(AP.veilleConfig(prefs, products, history, { last: '2026-12-10T08:00:00+00:00' }, [{ id: '556' }, { id: 557 }]));
  assert.strictEqual(c.enabled, true);
  assert.deepStrictEqual(c.products, ['3017620422003']);
  assert.deepStrictEqual(c.scans, ['5000112637922']);
  assert.deepStrictEqual(c.names.map((n) => n.n), ['Pâte à tartiner']);
  assert.deepStrictEqual(c.keys, ['lidl', 'x:epicerie du coin', 'leclerc']);
  assert.strictEqual(c.labels['x:epicerie du coin'], 'Epicerie Du Coin');
  assert.deepStrictEqual(c.cats, ['Alimentation']);
  assert.strictEqual(c.since, '2026-12-10T08:00:00+00:00');
  assert.deepStrictEqual(c.seen, ['556', '557']);
  assert.ok(c.brands.some((b) => b[0] === 'carrefour' && new RegExp(b[2]).test(' carrefour market ')));
  // Les noms des produits servent à la comparaison par le nom (gardés sur le téléphone) : rien d'autre.
  const s = JSON.stringify(Object.assign({}, c, { brands: [], names: [] }));
  assert.ok(!/L2412|Pâte|Bastille|"lat"|"lon"|48\.85/.test(s), 'ni lot, ni nom de produit hors comparaison, ni position');
  // Réglages : notifications coupées ou option désactivée → veille arrêtée ; alertes par type respectées.
  assert.strictEqual(AP.veilleConfig({}, [], [], null).enabled, false);
  assert.strictEqual(AP.veilleConfig({ notif: true, bgCheck: false }, [], [], null).enabled, false);
  const off = plain(AP.veilleConfig(Object.assign({}, prefs, { alertProducts: false, alertStores: false, alertCats: false }), products, history, null));
  assert.deepStrictEqual([off.products, off.scans, off.names, off.keys, off.cats], [[], [], [], [], []]);
});

test('les enseignes envoyées au téléphone sont celles de core.js (motifs lus en Java)', () => {
  const tsv = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'test', 'resources', 'enseignes.tsv'), 'utf8').trim().split('\n');
  const c = AP.veilleConfig({ notif: true }, [], [], null);
  assert.deepStrictEqual(plain(c.brands.map((b) => b.join('\t'))), tsv);
});
