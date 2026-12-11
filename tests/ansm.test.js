// Tests des rappels de médicaments et dispositifs médicaux (ANSM).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ansm = require('../scripts/ansm.js');

const FX = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));

test('lecture d’un flux RSS de l’ANSM', () => {
  const items = ansm.parseRss(FX('ansm-med.xml'));
  assert.strictEqual(items.length, 2);
  assert.strictEqual(items[0].title, 'Rappel d’un lot de Rivaroxaban Viatris 20mg en raison d’une contamination croisée');
  assert.match(items[0].description, /^Publié le 10\/12\/2026 - L’ANSM a été informée/); // balises HTML retirées
  assert.match(ansm.parseRss(FX('ansm-dm.xml'))[0].description, /retrait de lots/); // CDATA
});

test('seuls les rappels et retraits de lots sont gardés', () => {
  const t = (title, description) => ansm.isRecall({ title, description: description || '' });
  assert.ok(t('Rappel de lots de Lisinopril 5 mg Viatris'));
  assert.ok(t('Rappel d’un lot de Rivaroxaban Viatris 20mg'));
  assert.ok(t('Rappel de tous les lots de Pomalidomide Viatris'));
  assert.ok(t('Stent carotidien', 'L’ANSM a été informée de la mise en œuvre d’un retrait de lots'));
  assert.ok(t('Pneumorel', 'Les Laboratoires Servier procèdent en accord avec l’ANSM, au rappel de tous les lots'));
  assert.ok(!t('Vaccins : rappel vaccinal recommandé chez les personnes âgées'));
  assert.ok(!t('Point de situation sur les approvisionnements des produits de contraste'));
});

test('type de produit : flux dédié, sinon d’après le texte', () => {
  assert.strictEqual(ansm.kindOf('', { title: 'Rappel de lots de seringues', description: 'matériovigilance' }), 'Dispositifs médicaux');
  assert.strictEqual(ansm.kindOf('', { title: 'Rappel de lots de Lisinopril', description: '' }), 'Médicaments');
  assert.strictEqual(ansm.kindOf('Diagnostic in vitro', { title: 'x', description: '' }), 'Diagnostic in vitro');
});

test('historique : les rappels du jour s’ajoutent, 24 mois gardés, type précis conservé', async () => {
  const get = async (url) => (/dispositifs_medicaux_de_diagnostic/.test(url) ? '<rss/>' : /dispositifs_medicaux/.test(url) ? FX('ansm-dm.xml')
    : /medicaments/.test(url) ? FX('ansm-med.xml') : /actualites/.test(url) ? FX('ansm-actu.xml') : '<rss/>');
  const now = Date.parse('2026-12-10T22:00:00Z');
  const prev = { since: '2026-12-01', items: [
    { id: 'ancien', u: 'https://ansm.sante.fr/x/ancien', d: '2024-01-05', t: 'Rappel ancien', k: 'Médicaments' },
    { id: 'hier', u: 'https://ansm.sante.fr/x/hier', d: '2026-12-09', t: 'Rappel de lots d’hier', k: 'Médicaments' }] };
  const d = await ansm.build(get, prev, { now });
  assert.strictEqual(d.since, '2026-12-01');
  assert.deepStrictEqual(plain(d.items.map((a) => [a.id.slice(0, 22), a.k, a.d])), [
    ['rappel-dun-lot-de-riva', 'Médicaments', '2026-12-10'],
    ['stent-carotidien-cordi', 'Dispositifs médicaux', '2026-12-10'],
    ['rappel-de-lots-de-lisi', 'Médicaments', '2026-12-10'],
    ['hier', 'Médicaments', '2026-12-09']
  ]); // « ancien » (plus de 24 mois) retiré, le doublon Rivaroxaban (2 flux) fusionné
  assert.ok(d.items.every((a) => /^https:\/\/ansm\.sante\.fr\//.test(a.u) && /^[A-Za-z0-9-]+$/.test(a.id)));
});

test('flux injoignables : l’historique reste publié ; sans historique : échec', () => {
  const run = (dir, env) => spawnSync(process.execPath, ['-r', path.join(__dirname, 'fixtures', 'mock-fetch.js'), path.join(__dirname, '..', 'scripts', 'build-ansm.js'), dir],
    { env: Object.assign({}, process.env, env), encoding: 'utf8' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ansm-'));
  assert.strictEqual(run(dir, { MOCK_ANSM: 'ko' }).status, 1);
  let r = run(dir, {});
  assert.strictEqual(r.status, 0, r.stderr);
  const first = JSON.parse(fs.readFileSync(path.join(dir, 'ansm', 'rappels.json'), 'utf8'));
  assert.strictEqual(first.count, 3);
  r = run(dir, { MOCK_ANSM: 'ko' });
  assert.strictEqual(r.status, 0, r.stderr);
  const again = JSON.parse(fs.readFileSync(path.join(dir, 'ansm', 'rappels.json'), 'utf8'));
  assert.strictEqual(again.count, 3);
  assert.strictEqual(again.fresh, false);
});

test('liste du site de l’ANSM : fiches, type, catégorie, dates, titre', () => {
  const l = plain(ansm.parseListing(FX('ansm-liste.html')));
  assert.strictEqual(l.length, 6); // liens de navigation ignorés
  assert.deepStrictEqual(l.map((x) => [x.type, x.cat, x.d, x.maj]), [
    ['Rappel de produit', 'Dispositifs médicaux', '2026-12-10', ''],
    ['Information aux utilisateurs', 'Dispositifs médicaux', '2026-12-09', ''],
    ['Défaut qualité', 'Médicaments', '2026-12-05', '2026-12-08'],
    ['Défaut qualité', 'Médicaments', '2026-12-04', ''],
    ['Rappel de produit', 'Diagnostic in vitro', '2026-12-01', ''],
    ['Rappel de produit', 'Vaccins', '2026-07-22', '2026-11-30']]);
  assert.strictEqual(l[0].t, 'Anses électrochirurgicales réutilisables – Olympus');
  assert.strictEqual(l[0].u, 'https://ansm.sante.fr/informations-de-securite/anses-electrochirurgicales-reutilisables-olympus');
  assert.strictEqual(l[4].t, 'Autotest Covid X – Fabricant Y'); // sans intertitre : texte après la date
  assert.match(l[4].s, /^Rappel n° R2612002/);
  // Gardées : rappels de produit, et défaut qualité annonçant un rappel de lots.
  assert.deepStrictEqual(l.filter(ansm.listingRecall).map((x) => x.slug.split('-')[0]), ['anses', 'doliprane', 'test', 'vaccin']);
});

test('historique de 12 mois relevé dans la liste au premier passage, puis 3 pages', async () => {
  const now = Date.parse('2026-12-11T20:00:00Z');
  const pageOf = (p) => (p <= 2 ? FX('ansm-liste.html').replace(/informations-de-securite\/([a-z])/g, 'informations-de-securite/p' + p + '-$1') : p === 3
    ? '<a href="/informations-de-securite/vieux-rappel"><span>Rappel de produit</span><span>Médicaments</span><span>Publié le 02/11/2025</span><h3>Vieux rappel</h3></a>'
    : '<a href="/informations-de-securite/p' + p + '-x"><span>Rappel de produit</span><span>Médicaments</span><span>Publié le 01/10/2025</span><h3>Plus vieux</h3></a>');
  const asked = [];
  const get = async (url) => {
    const m = /\?page=(\d+)/.exec(url);
    if (m) { asked.push(+m[1]); return pageOf(+m[1]); }
    return '<rss/>';
  };
  const first = await ansm.build(get, null, { now });
  assert.deepStrictEqual(asked, [1, 2, 3]); // la page 3 est entièrement plus ancienne que 12 mois : arrêt
  assert.strictEqual(first.historyFrom, '2025-12-11');
  assert.ok(first.count >= 9, String(first.count));
  assert.ok(first.items.some((a) => a.ty === 'Rappel de produit' && a.k === 'Diagnostic in vitro'));
  assert.ok(first.items.every((a) => /^https:\/\/ansm\.sante\.fr\/informations-de-securite\//.test(a.u) || /^https:\/\/ansm\.sante\.fr\//.test(a.u)));
  asked.length = 0;
  const next = await ansm.build(get, first, { now: now + 86400000 });
  assert.deepStrictEqual(asked, [1, 2, 3]); // relevé courant : 3 pages au plus
  assert.strictEqual(next.historyFrom, '2025-12-11');
  assert.strictEqual(next.count, first.count); // rien en double
});

test('liste illisible ou injoignable : historique conservé, pas d’erreur', async () => {
  const prev = { since: '2026-12-01', historyFrom: '2025-12-11', items: [{ id: 'a', u: 'https://ansm.sante.fr/x/a', d: '2026-12-09', t: 'Rappel de lots A', k: 'Médicaments' }] };
  const d = await ansm.build(async (url) => { if (/\?page=/.test(url)) throw new Error('HTTP 503'); return '<rss/>'; }, prev, { now: Date.parse('2026-12-11T20:00:00Z') });
  assert.strictEqual(d.count, 1);
  assert.strictEqual(d.historyFrom, '2025-12-11');
});
