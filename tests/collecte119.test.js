// Version 1.19.0 : récupération des données renforcée (FSA détaillée, marques Canada / CPSC, zone de vente FDA,
// Nouvelle-Zélande : nouvel essai et page de protection jamais contournée).
const test = require('node:test');
const assert = require('node:assert');
const monde = require('../scripts/monde.js');
const NOW = Date.parse('2026-12-15T08:00:00Z');
const plain = (x) => JSON.parse(JSON.stringify(x));

const FSA_LIST = { items: [
  { notation: 'FSA-PRIN-57-2026', title: 'Asda recalls Asda Curly Parsley because it may contain small pieces of metal', created: '2026-12-14T10:00:00Z', modified: '2026-12-14T10:00:00Z',
    type: ['http://data.food.gov.uk/food-alerts/def/PRIN'], reportingBusiness: { commonName: 'Asda' }, productDetails: [{ productName: 'Curly Parsley' }],
    problem: [{ riskStatement: 'This product may contain small pieces of metal.' }], alertURL: 'https://www.food.gov.uk/news-alerts/alert/fsa-prin-57-2026' },
  { notation: 'FSA-AA-10-2026', title: 'Old known alert', created: '2026-11-01T10:00:00Z', modified: '2026-11-02T10:00:00Z', type: ['AA'], productDetails: [] }
] };
const FSA_ITEM = { items: { notation: 'FSA-PRIN-57-2026', title: 'Asda recalls Asda Curly Parsley because it may contain small pieces of metal', created: '2026-12-14T10:00:00Z', modified: '2026-12-14T10:00:00Z',
  type: [{ '@id': 'http://data.food.gov.uk/food-alerts/def/PRIN' }], reportingBusiness: { commonName: 'Asda' },
  productDetails: [{ productName: 'Curly Parsley', packSizeDescription: '30g', batchDescription: [{ bestBeforeDescription: '22 December 2026' }] }],
  problem: [{ riskStatement: 'This product may contain small pieces of metal.' }],
  actionTaken: 'Asda is recalling the product. Point of sale notices will be displayed in stores.',
  consumerAdvice: 'If you have bought the product do not eat it. Return it to any Asda store for a full refund.',
  alertURL: 'https://www.food.gov.uk/news-alerts/alert/fsa-prin-57-2026' } };

test('FSA : fiche détaillée lue (format, date limite, consigne, mesures), reprise de la veille tant qu’elle ne change pas', async () => {
  const calls = [];
  const getJSON = async (u) => { calls.push(u); if (/food-alerts\/id\?/.test(u)) return FSA_LIST; if (/FSA-PRIN-57-2026$/.test(u)) return FSA_ITEM; throw new Error('HTTP 404'); };
  const prev = [{ id: 'UK-FSA-AA-10-2026', src: 'uk', pays: 'GB', d: '2026-11-01', t: 'Old known alert', x: 1, mod: '2026-11-02T10:00:00Z', lot: 'L1', act: 'Do not eat.' }];
  const list = await monde.fetchFsa(getJSON, { now: NOW, months: 12, pauseMs: 0, log: () => {} }, prev);
  const a = list.find((x) => x.id === 'UK-FSA-PRIN-57-2026');
  assert.strictEqual(a.p, 'Curly Parsley 30g');
  assert.strictEqual(a.lot, 'best before 22 December 2026');
  assert.strictEqual(a.act, 'If you have bought the product do not eat it. Return it to any Asda store for a full refund.');
  assert.match(a.sold, /^Asda is recalling the product/);
  assert.strictEqual(a.x, 1);
  assert.strictEqual(a.cl, 'PRIN', 'type lu aussi sous forme d’objet (fiche détaillée)');
  assert.strictEqual(a.cat, 'Rappel de produit');
  const old = list.find((x) => x.id === 'UK-FSA-AA-10-2026');
  assert.strictEqual(old.act, 'Do not eat.', 'fiche inchangée : reprise de la veille');
  assert.ok(!calls.some((u) => /FSA-AA-10-2026$/.test(u)), 'pas de nouveau téléchargement');
});

test('FSA : fiche détaillée injoignable : l’alerte reste, sans les détails', async () => {
  const getJSON = async (u) => { if (/food-alerts\/id\?/.test(u)) return FSA_LIST; throw new Error('HTTP 503'); };
  const logs = [];
  const list = await monde.fetchFsa(getJSON, { now: NOW, months: 12, pauseMs: 0, log: (m) => logs.push(m) }, []);
  assert.strictEqual(list.length, 2);
  assert.ok(!list[0].x);
  assert.ok(logs.some((m) => /2 fiche\(s\) détaillée\(s\) illisible/.test(m)));
});

test('Canada : marque tirée du titre', () => {
  assert.strictEqual(monde.brandOfTitle('Rappel de Fromage de Brebis affiné à la purée de Piment d’Espelette de marque La Leyenda en raison de la bactérie Listeria monocytogenes'), 'La Leyenda');
  assert.strictEqual(monde.brandOfTitle('Rappel de certaines saucisses de marques Maple Leaf et Schneiders en raison de Listeria'), 'Maple Leaf, Schneiders');
  assert.strictEqual(monde.brandOfTitle('Certain Kirkland Signature brand frozen berries recalled due to Hepatitis A'), 'Kirkland Signature');
  assert.strictEqual(monde.brandOfTitle('Rappel de chargeurs portatifs'), '');
  const a = monde.compactCanada({ NID: '1', Titre: 'Rappel de biscuits de marque Ritz en raison d’allergènes', 'Dernière mise à jour': '2026-12-10' }, 'fr');
  assert.strictEqual(a.b, 'Ritz');
});

test('FDA : zone de vente ; CPSC : marque du distributeur ou du titre, catégorie par défaut', () => {
  const f = monde.compactFda({ recall_number: 'F-1-2027', report_date: '20261209', product_description: 'Cookie dough bites', recalling_firm: 'Hackney', distribution_pattern: 'Nationwide in the USA' }, 'food');
  assert.strictEqual(f.sold, 'Nationwide in the USA');
  const c = monde.compactCpsc({ RecallNumber: '27131', RecallDate: '2026-12-10', Title: 'Alliance Sports Group Recalls HALO Power Banks Due to Risk of Fire', Products: [{ Name: 'HALO Power Banks' }], Distributors: [] });
  assert.strictEqual(c.b, 'Alliance Sports Group');
  assert.strictEqual(c.cat, 'Produit de consommation');
  const d = monde.compactCpsc({ RecallNumber: '2', RecallDate: '2026-12-10', Title: 'X Recalls Y', Distributors: [{ Name: 'Distrib Inc.' }] });
  assert.strictEqual(d.b, 'Distrib Inc.');
});

test('Nouvelle-Zélande : nouvel essai si la liste est vide, page de protection jamais contournée', async () => {
  const B = 'https://www.mpi.govt.nz/food-safety-home/food-recalls-and-complaints/recalled-food-products';
  const page = '<html><head><meta property="og:title" content="Honey recalled due to X"><meta name="published_at" content="2026-12-02"></head><body><h1>Honey recalled due to X</h1></body></html>';
  let n = 0;
  const getText = async (u) => {
    if (u === B) { n++; return n === 1 ? '<html><title>Recalled food products</title><body>Loading…</body></html>' : '<a href="https://mpi.govt.nz/food-safety-home/food-recalls-and-complaints/recalled-food-products/honey">x</a>'; }
    if (u === B + '/honey') return page;
    throw new Error('HTTP 404');
  };
  const res = await monde.build(async () => { throw new Error('HTTP 503'); }, null, { now: NOW, getText, pauseMs: 0, retryMs: 0, log: () => {} });
  assert.strictEqual(n, 2, 'deuxième essai');
  assert.deepStrictEqual(plain(res.alerts.filter((a) => a.src === 'nz').map((a) => a.u)), [B + '/honey'], 'lien sans « www » ramené à l’adresse officielle');

  const logs = [];
  const prev = { alerts: [{ id: 'NZ-old', src: 'nz', pays: 'NZ', d: '2026-12-01', t: 'Kept', u: B + '/old' }] };
  let calls = 0;
  const blocked = async (u) => { calls++; return '<html><title>Access denied</title><body>Please complete the CAPTCHA</body></html>'; };
  const r2 = await monde.build(async () => { throw new Error('HTTP 503'); }, prev, { now: NOW, getText: blocked, pauseMs: 0, retryMs: 0, log: (m) => logs.push(m) });
  assert.ok(logs.some((m) => /page de protection \(non contournée\)/.test(m)));
  assert.deepStrictEqual(plain(r2.alerts.filter((a) => a.src === 'nz').map((a) => a.id)), ['NZ-old'], 'données de la veille');
  assert.ok(monde.blockedPage('<div id="challenge-platform">') && !monde.blockedPage('<h1>Recalled food products</h1>'));
});
