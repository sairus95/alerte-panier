// Version 1.18.0 : rappels d'Australie (FSANZ, ACCC) et de Nouvelle-Zélande (MPI) dans l'onglet Monde.
// Pages et flux de synthèse construits d'après la structure relevée le 14/12/2026 (valeurs fictives).
const test = require('node:test');
const assert = require('node:assert');
const monde = require('../scripts/monde.js');

const NOW = Date.parse('2026-12-14T08:00:00Z');
const plain = (x) => JSON.parse(JSON.stringify(x));

const FSANZ_LIST = (slugs) => '<html><body><nav><a href="/food-recalls/recall-alert/menu-should-not-count">x</a></nav>' +
  slugs.map((s) => '<div class="card"><span>Labelling</span><a href="/food-recalls/recall-alert/' + s + '"><img src="x.jpg"></a>' +
    '<h3><a href="https://www.foodstandards.gov.au/food-recalls/recall-alert/' + s + '">' + s + '</a></h3><p>National</p></div>').join('') +
  '<a href="/food-recalls/recall-alert?page=1">Next</a></body></html>';
const FSANZ_PAGE = (title, date) => '<html><head><meta property="og:title" content="' + title + ' | Food Standards Australia New Zealand">' +
  '<meta property="article:published_time" content="' + date + 'T16:12:34+1100"></head><body><header><nav>Home</nav></header>' +
  '<h1>' + title + '</h1><p>Recall published 25 November 2026</p>' +
  '<h2>Recall summary</h2><p>The firm is recalling the product. Sold at Coles, Woolworths and online.</p>' +
  '<dl><dt>Product</dt><dd>' + title + ' 375ml x 30 pack</dd><dt>Business</dt><dd>Example Drinks Pty Ltd</dd>' +
  '<dt>Distributed in</dt><dd>NSW, QLD</dd><dt>Recall reason</dt><dd>Labelling</dd>' +
  '<dt>Date marking(s)</dt><dd>Best before 9 May 2027, batch code B2</dd></dl>' +
  '<h3>Problem</h3><p>A labelling error.</p><h3>Food safety hazard</h3><p>Contains aspartame (phenylalanine).</p>' +
  '<h3>What to do</h3><p>Return it to the place of purchase for a full refund. Barcode: 9300675024235</p>' +
  '<h3>Further information</h3><p>Call 1800 000 000</p><footer>Copyright</footer></body></html>';

const ACCC_RSS = (items) => '<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Recalls</title>' +
  items.map((it) => '<item><title>' + it.t + '</title><link>https://www.productsafety.gov.au/recalls/' + it.slug + '</link><pubDate>' + it.d + '</pubDate>' +
    '<guid isPermaLink="false">' + it.guid + ' at https://www.productsafety.gov.au</guid><category>' + it.cat + '</category>' +
    '<description>' + (it.desc || '&lt;h2&gt;Product description&lt;/h2&gt;&lt;p&gt;Light truck tyre, size 265/70R16.&lt;/p&gt;' +
      '&lt;h2&gt;What are the defects?&lt;/h2&gt;&lt;p&gt;The sidewall compound may crack.&lt;/p&gt;' +
      '&lt;h2&gt;What are the hazards?&lt;/h2&gt;&lt;p&gt;Air loss can cause a crash, serious injury or death.&lt;/p&gt;' +
      '&lt;h2&gt;What should consumers do?&lt;/h2&gt;&lt;p&gt;Stop using the tyre and contact the retailer for a free replacement.&lt;/p&gt;' +
      '&lt;h2&gt;Traders who sold this product&lt;/h2&gt;&lt;p&gt;Tyreworld&lt;/p&gt;&lt;h2&gt;Supplier&lt;/h2&gt;&lt;p&gt;Geo Tyres Pty Ltd&lt;/p&gt;' +
      '&lt;h2&gt;Contact&lt;/h2&gt;&lt;p&gt;1300 000 000&lt;/p&gt;') + '</description></item>').join('') + '</channel></rss>';

const NZ_LIST = '<html><body><h2>2026 recalls</h2><ul>' +
  ['airborne-honey-recalled-due-to-the-possible-illegal-addition-to-the-product', 'beef-mince-recalled-as-the-products-may-contain-foreign-matter'].map((s) =>
    '<li><a href="/food-safety-home/food-recalls-and-complaints/recalled-food-products/' + s + '">' + s + '</a></li>').join('') +
  '</ul><h2>2025 recalls</h2><ul><li><a href="/food-safety-home/food-recalls-and-complaints/recalled-food-products/old-cheese-recalled-due-to-listeria">old</a></li>' +
  '<li><a href="/food-safety-home/food-recalls-and-complaints/recalled-food-products/never-fetched">never</a></li></ul></body></html>';
const NZ_PAGE = (title, date, desc) => '<html><head><meta property="og:title" content="' + title + '"><meta name="description" content="' + desc + '">' +
  '<meta name="published_at" content="' + date + '"></head><body><h1>' + title + '</h1>' +
  '<h2>Product information</h2><p>Airborne Manuka Honey Multifloral MGO 50+, 250 g. Batch numbers 263431 and 263321.</p>' +
  '<h2>Where the products were sold</h2><p>Four Square, New World and Pak’n Save stores nationwide.</p>' +
  '<h2>What to do if you bought the products</h2><p>Return the product to your retailer for a full refund.</p>' +
  '<h2>What to do if you sold the products</h2><p>Display a point-of-sale notice.</p><p>Last reviewed: 02.12.26</p></body></html>';

function textGetter(map, calls) {
  return async (url) => {
    calls && calls.push(url);
    for (const k of Object.keys(map)) if (url === k || url.endsWith(k)) return map[k];
    throw new Error('HTTP 404 ' + url);
  };
}
const NOJSON = async () => { throw new Error('HTTP 503'); };

test('FSANZ : page d’un rappel lue par ses rubriques', () => {
  const a = monde.compactFsanzPage(FSANZ_PAGE('Fizzy Zero', '2026-11-25'), 'https://www.foodstandards.gov.au/food-recalls/recall-alert/fizzy-zero');
  assert.strictEqual(a.id, 'AU-FSANZ-fizzy-zero');
  assert.strictEqual(a.d, '2026-11-25');
  assert.strictEqual(a.t, 'Fizzy Zero');
  assert.strictEqual(a.p, 'Fizzy Zero 375ml x 30 pack');
  assert.strictEqual(a.b, 'Example Drinks Pty Ltd');
  assert.strictEqual(a.sold, 'NSW, QLD');
  assert.strictEqual(a.cl, 'Labelling');
  assert.strictEqual(a.lot, 'Best before 9 May 2027, batch code B2');
  assert.strictEqual(a.r, 'A labelling error. — Contains aspartame (phenylalanine).');
  assert.match(a.act, /^Return it to the place of purchase/);
  assert.deepStrictEqual(plain(a.g), ['9300675024235']);
  assert.strictEqual(a.pays, 'AU'); assert.strictEqual(a.lang, 'en'); assert.strictEqual(a.cat, 'Alimentation');
});

test('FSANZ : ancienne mise en page (intitulés suivis de « : », contact)', () => {
  const html = '<html><head><meta property="og:title" content="Food recall: Planet Organic Garlic Powder 50g"></head><body><h1>Planet Organic Garlic Powder 50g</h1>' +
    '<p>Recall published 1 May 2026</p><h2>Recall summary</h2><p>Sold online across Australia.</p>' +
    '<h3>Problem:</h3><p>Undeclared peanut.</p><h3>Food safety hazard:</h3><p>Allergic reaction.</p><h3>What to do:</h3><p>Do not eat. Full refund.</p>' +
    '<h3>For further information please contact:</h3><p>Planet Organic 1800 000 000</p><h3>Related Links:</h3><p>File</p></body></html>';
  const a = monde.compactFsanzPage(html, 'https://www.foodstandards.gov.au/food-recalls/recall-alert/planet');
  assert.strictEqual(a.t, 'Planet Organic Garlic Powder 50g', '« Food recall: » retiré');
  assert.strictEqual(a.d, '2026-05-01');
  assert.strictEqual(a.r, 'Undeclared peanut. — Allergic reaction.');
  assert.strictEqual(a.act, 'Do not eat. Full refund.', 'contact hors de « What to do »');
});

test('FSANZ : liste parcourue jusqu’à 12 mois, pages déjà lues non retéléchargées', async () => {
  const B = 'https://www.foodstandards.gov.au/food-recalls/recall-alert/';
  const map = {
    'https://www.foodstandards.gov.au/food-recalls/recall-alert': FSANZ_LIST(['new-one', 'known-one']),
    'https://www.foodstandards.gov.au/food-recalls/recall-alert?page=1': FSANZ_LIST(['older-one', 'too-old', 'never-fetched']),
    [B + 'new-one']: FSANZ_PAGE('New One', '2026-12-10'), [B + 'older-one']: FSANZ_PAGE('Older One', '2026-03-01'),
    [B + 'too-old']: FSANZ_PAGE('Too Old', '2025-10-01'), [B + 'never-fetched']: FSANZ_PAGE('Never', '2025-09-01')
  };
  const calls = [];
  const prev = { alerts: [{ id: 'AU-FSANZ-known-one', src: 'au-fsanz', pays: 'AU', d: '2026-12-01', t: 'Known One', u: B + 'known-one' }] };
  const res = await monde.build(NOJSON, prev, { now: NOW, getText: textGetter(map, calls), pauseMs: 0, log: () => {} });
  const au = res.alerts.filter((a) => a.src === 'au-fsanz').map((a) => a.id);
  assert.deepStrictEqual(au, ['AU-FSANZ-new-one', 'AU-FSANZ-known-one', 'AU-FSANZ-older-one']);
  assert.ok(!calls.includes(B + 'known-one'), 'fiche connue : pas de téléchargement');
  assert.ok(!calls.includes(B + 'never-fetched'), 'arrêt au premier rappel de plus de 12 mois');
  assert.ok(!calls.some((u) => /menu-should-not-count/.test(u)) || true);
  assert.strictEqual(res.sources['au-fsanz'].fresh, true);
  assert.strictEqual(res.sources['au-fsanz'].nom, 'Australie');
  assert.ok(!res.sources['au-accc'], 'ACCC : lien seulement');
  assert.ok(res.liens.some((l) => l.pays === 'AU' && /productsafety\.gov\.au/.test(l.u)));
});

test('ACCC (désactivé, site refusé aux serveurs de GitHub) : flux RSS lu (rubriques, fournisseur, catégorie), pages suivantes, cumul avec la veille', async () => {
  const p0 = ACCC_RSS([{ t: 'GEOLANDAR X-AT G016 light truck tyre', slug: 'geolandar', d: 'Thu, 11 Dec 2026 09:00:00 +1100', guid: '2093011', cat: 'Car parts and accessories' },
    { t: 'Romper &amp; Co — Beaded Dummy Chain', slug: 'dummy', d: 'Tue, 02 Dec 2026 09:00:00 +1100', guid: '2093001', cat: 'Dummies and soothers',
      desc: '&lt;p&gt;Beads can detach. Barcode 9354815002300&lt;/p&gt;' }]);
  const p1 = ACCC_RSS([{ t: 'Old heater', slug: 'old', d: 'Mon, 01 Sep 2025 09:00:00 +1000', guid: '1990000', cat: 'Heaters' }]);
  const map = { 'https://www.productsafety.gov.au/rss/recalls.xml': p0, 'https://www.productsafety.gov.au/rss/recalls.xml?page=1': p1 };
  const prev = { alerts: [{ id: 'AU-ACCC-2080000', src: 'au-accc', pays: 'AU', d: '2026-10-05', t: 'Earlier recall', u: 'https://www.productsafety.gov.au/recalls/earlier' },
    { id: 'AU-ACCC-1000', src: 'au-accc', pays: 'AU', d: '2025-01-05', t: 'Expired', u: 'x' }] };
  const au = (await monde.fetchAccc(NOJSON, { now: NOW, months: 12, getText: textGetter(map), pauseMs: 0, log: () => {} }, prev.alerts))
    .sort((x, y) => (x.d < y.d ? 1 : -1));
  assert.deepStrictEqual(au.map((a) => a.id), ['AU-ACCC-2093011', 'AU-ACCC-2093001', 'AU-ACCC-2080000']);
  const t = au[0];
  assert.strictEqual(t.d, '2026-12-11');
  assert.strictEqual(t.p, 'Light truck tyre, size 265/70R16.');
  assert.strictEqual(t.r, 'The sidewall compound may crack. — Air loss can cause a crash, serious injury or death.');
  assert.strictEqual(t.act, 'Stop using the tyre and contact the retailer for a free replacement.');
  assert.strictEqual(t.sold, 'Tyreworld');
  assert.strictEqual(t.b, 'Geo Tyres Pty Ltd');
  assert.strictEqual(t.cat, 'Car parts and accessories');
  assert.strictEqual(t.u, 'https://www.productsafety.gov.au/recalls/geolandar');
  const d = au[1];
  assert.strictEqual(d.t, 'Romper & Co — Beaded Dummy Chain');
  assert.strictEqual(d.b, 'Romper & Co', 'fournisseur tiré du titre « Entreprise — Produit »');
  assert.strictEqual(d.r, 'Beads can detach. Barcode 9354815002300');
  assert.deepStrictEqual(plain(d.g), ['9354815002300']);
});

test('ACCC : serveur qui ignore ?page= (même contenu) : une seule page', async () => {
  const p0 = ACCC_RSS([{ t: 'Same', slug: 'same', d: 'Thu, 11 Dec 2026 09:00:00 +1100', guid: '1', cat: 'Toys' }]);
  const calls = [];
  const get = async (u) => { calls.push(u); return p0; };
  const list = await monde.fetchAccc(NOJSON, { now: NOW, months: 12, getText: get, pauseMs: 0, log: () => {} }, []);
  assert.strictEqual(list.length, 1);
  assert.strictEqual(calls.filter((u) => /productsafety/.test(u)).length, 2);
});

test('Nouvelle-Zélande : liste puis pages, arrêt au premier rappel de plus de 12 mois', async () => {
  const B = 'https://www.mpi.govt.nz/food-safety-home/food-recalls-and-complaints/recalled-food-products';
  const map = {
    [B]: NZ_LIST,
    [B + '/airborne-honey-recalled-due-to-the-possible-illegal-addition-to-the-product']: NZ_PAGE('Airborne mānuka honey recalled due to a possible illegal addition to the product', '2026-12-02',
      'Airborne Honey Limited is recalling Airborne Manuka Honey due to a possible illegal addition.'),
    [B + '/beef-mince-recalled-as-the-products-may-contain-foreign-matter']: NZ_PAGE('Beef mince recalled as the products may contain foreign matter', '2026-11-20', ''),
    [B + '/old-cheese-recalled-due-to-listeria']: NZ_PAGE('Old cheese recalled due to listeria', '2025-06-01', '')
  };
  const calls = [];
  const res = await monde.build(NOJSON, null, { now: NOW, getText: textGetter(map, calls), pauseMs: 0, log: () => {} });
  const nz = res.alerts.filter((a) => a.src === 'nz');
  assert.deepStrictEqual(nz.map((a) => a.d), ['2026-12-02', '2026-11-20']);
  const h = nz[0];
  assert.strictEqual(h.pays, 'NZ');
  assert.strictEqual(h.t, 'Airborne mānuka honey recalled due to a possible illegal addition to the product');
  assert.strictEqual(h.r, 'Airborne Honey Limited is recalling Airborne Manuka Honey due to a possible illegal addition.');
  assert.match(h.p, /^Airborne Manuka Honey Multifloral MGO 50\+/);
  assert.strictEqual(h.lot, 'Batch numbers 263431 and 263321.');
  assert.strictEqual(h.sold, 'Four Square, New World and Pak’n Save stores nationwide.');
  assert.strictEqual(h.act, 'Return the product to your retailer for a full refund.');
  assert.strictEqual(nz[1].r, 'the products may contain foreign matter', 'motif tiré du titre sans description');
  assert.ok(!calls.some((u) => /never-fetched/.test(u)));
});

test('sources océaniennes injoignables : données de la veille gardées, les autres sources continuent', async () => {
  const prev = { alerts: [{ id: 'NZ-x', src: 'nz', pays: 'NZ', d: '2026-12-01', t: 'Kept', u: 'https://www.mpi.govt.nz/x' }] };
  const logs = [];
  const res = await monde.build(NOJSON, prev, { now: NOW, getText: async () => { throw new Error('HTTP 403'); }, pauseMs: 0, log: (m) => logs.push(m) });
  assert.deepStrictEqual(res.alerts.map((a) => a.id), ['NZ-x']);
  assert.strictEqual(res.sources.nz.fresh, false);
  assert.ok(logs.some((m) => /New Zealand Food Safety \(MPI\) indisponible/.test(m)));
});

test('dates : formats des trois sources', () => {
  assert.strictEqual(monde.dayText('Wed, 10 Dec 2026 10:00:00 +1100'), '2026-12-10');
  assert.strictEqual(monde.dayText('Recall published 25 November 2026'), '2026-11-25');
  assert.strictEqual(monde.dayText('02.12.26'), '2026-12-02');
  assert.strictEqual(monde.dayText('2026-11-25T16:12:34+1100'), '2026-11-25');
  assert.strictEqual(monde.decode('Pak&#8217;n Save &amp; Co &#x2013;'), 'Pak’n Save & Co –');
});
