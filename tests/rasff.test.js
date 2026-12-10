// Tests des alertes alimentaires européennes (RASFF).
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const rasff = require('../scripts/rasff.js');
const plain = (x) => JSON.parse(JSON.stringify(x));

// Entrée réelle de la liste RASFF (2026.8210, publiée dans les tests du projet ultramagnus23/FoodSafe).
const REAL = {
  notifId: 873205, ecValidationDate: '16-09-2026 15:36:22', reference: '2026.8210',
  notifyingCountry: { organizationName: 'Spain', isoCode: 'ES' },
  subject: 'Ethylene oxide in cumin seeds from India',
  productCategory: { id: 18427, description: 'herbs and spices' },
  productType: { id: 283, description: 'food' },
  notificationClassification: { id: 305, description: 'border rejection notification' },
  riskDecision: { id: 1, description: 'potentially serious' },
  originCountries: [{ organizationName: 'India', isoCode: 'IN' }]
};
const day = (n) => { const d = new Date(Date.now() - n * 86400000); return String(d.getDate()).padStart(2, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear() + ' 10:00:00'; };
const n = (id, ago, extra) => Object.assign({}, REAL, { notifId: id, reference: '2026.' + id, ecValidationDate: day(ago),
  notificationClassification: { description: 'alert notification' } }, extra || {});

test('notification réelle : format compact en français', () => {
  assert.deepStrictEqual(plain(rasff.compact(REAL)), {
    id: 'RASFF 2026.8210', src: 'rasff', u: 'https://webgate.ec.europa.eu/rasff-window/screen/notification/873205', d: '2026-09-16',
    cat: 'Alimentation', p: 'Ethylene oxide in cumin seeds from India', sc: 'Herbes et épices', lv: 'Risque potentiellement grave',
    cl: 'Refus à la frontière', nc: 'Espagne', co: 'Inde'
  });
});

test('sélection : alertes et notifications françaises, jamais les refus à la frontière', () => {
  assert.strictEqual(rasff.keep(REAL), false); // refus à la frontière
  assert.strictEqual(rasff.keep(n(1, 1)), true); // alerte : produit sur le marché
  const info = { notificationClassification: { description: 'information notification for attention' } };
  assert.strictEqual(rasff.keep(n(2, 1, info)), false);
  assert.strictEqual(rasff.keep(n(3, 1, Object.assign({ notifyingCountry: { isoCode: 'FR' } }, info))), true);
  assert.strictEqual(rasff.keep(n(4, 1, Object.assign({ originCountries: [{ isoCode: 'FR' }] }, info))), true);
  assert.strictEqual(rasff.keep(n(5, 1, { notifyingCountry: { isoCode: 'FR' }, notificationClassification: { description: 'border rejection notification' } })), false);
});

test('aliments pour animaux et matériaux au contact', () => {
  assert.strictEqual(rasff.compact(n(1, 1, { productType: { description: 'feed' }, productCategory: { description: 'pet food' } })).cat, 'Alimentation animale');
  assert.strictEqual(rasff.compact(n(2, 1, { productType: { description: 'fcm' } })).cat, 'Contact alimentaire');
});

test('pages lues jusqu’à 12 mois, plus récentes d’abord', async () => {
  const pages = [
    [n(10, 1), n(11, 2), n(12, 3)],
    [n(13, 100), n(14, 200), Object.assign(n(15, 250), { notificationClassification: { description: 'border rejection notification' } })],
    [n(16, 380), n(17, 400)], // la page dépasse 12 mois : arrêt
    [n(18, 500)]
  ];
  const calls = [];
  const post = async (url, body) => { calls.push(body.parameters.pageNumber); return { notifications: pages[body.parameters.pageNumber - 1] || [], totalPages: 4 }; };
  const res = await rasff.fetchRasff(post, { pause: 0, size: 3 });
  assert.deepStrictEqual(calls, [1, 2, 3]);
  assert.deepStrictEqual(plain(res.map((a) => a.id)), ['RASFF 2026.10', 'RASFF 2026.11', 'RASFF 2026.12', 'RASFF 2026.13', 'RASFF 2026.14']);
  assert.strictEqual(rasff.body(1, 100).distributionCountry, null);
});

test('réponse illisible : erreur (les données de la veille sont alors gardées)', async () => {
  await assert.rejects(rasff.fetchRasff(async () => ({ notifications: 'oops' }), { pause: 0 }));
});
