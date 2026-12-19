// Rappels du magasin à jour selon le lieu (1.19.0) : liste complète des rappels en cours, demandée à RappelConso
// en entrant dans un magasin (application ouverte) et à l'arrivée près d'un magasin (alerte d'approche, Android).
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const DAY = 86400000;

function load(fetchImpl) {
  const ctx = { self: {}, console, URL, URLSearchParams, setTimeout, clearTimeout, AbortController, fetch: fetchImpl };
  vm.createContext(ctx);
  vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
  return ctx;
}
const AP = load(() => Promise.reject(new Error('pas de réseau'))).self.AP;

// Schéma du jeu « liste » tel que le donne l'API (types réels : dates en datetime).
const S = {
  ds: 'rappelconso-v2-gtin-espaces',
  map: { id: 'numero_fiche', title: 'libelle', date: 'date_publication', fin: 'date_de_fin_de_la_procedure_de_rappel', distrib: 'distributeurs', brand: 'marque_produit', models: 'modeles_ou_references' },
  types: { date_publication: 'datetime', date_de_fin_de_la_procedure_de_rappel: 'datetime' }
};
const iso = (t) => new Date(t).toISOString();
const rec = (id, title, distrib, pubAgo, finIn) => ({
  numero_fiche: id, libelle: title, distributeurs: distrib, marque_produit: '', modeles_ou_references: '',
  date_publication: iso(Date.now() - pubAgo * DAY), date_de_fin_de_la_procedure_de_rappel: finIn == null ? '' : iso(Date.now() + finIn * DAY)
});

test('requête des rappels en cours : fin de procédure à venir ou publiés depuis moins de 90 jours', () => {
  const now = new Date(2026, 11, 19, 22, 30).getTime();
  assert.strictEqual(AP.liveWhere(S, now), "date_de_fin_de_la_procedure_de_rappel >= date'2026-12-19' or date_publication >= date'2026-09-20'");
  assert.strictEqual(AP.liveWhere(Object.assign({}, S, { types: {} }), now), ''); // dates en texte : pas de filtre possible
  const u = new URL(AP.exportURL(S, { where: 'x', select: 'a,b' }));
  assert.strictEqual(u.pathname, '/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/exports/json');
  assert.deepStrictEqual([u.searchParams.get('where'), u.searchParams.get('select'), u.searchParams.get('order_by'), u.searchParams.get('limit')], ['x', 'a,b', 'date_publication desc', '2000']);
});

test('une seule requête « export » ramène toutes les fiches en cours ; les fiches terminées sont écartées', async () => {
  const calls = [];
  const rows = [rec('1', 'Comté AOP', 'Carrefour Market', 2), rec('2', 'Steak haché', 'Lidl', 120, 20), rec('3', 'Vieux rappel', 'Carrefour', 200, -100)];
  for (let i = 0; i < 230; i++) rows.push(rec('c' + i, 'Produit ' + i, i % 3 ? 'Leclerc' : 'Tous distributeurs', 1 + (i % 80)));
  const ctx = load((url) => { calls.push(url); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(rows) }); });
  const l = await ctx.self.AP.fetchLive(S);
  assert.strictEqual(calls.length, 1);
  assert.match(calls[0], /\/exports\/json\?/);
  assert.match(decodeURIComponent(calls[0]), /select=numero_fiche,libelle,date_publication,date_de_fin_de_la_procedure_de_rappel,distributeurs,marque_produit,modeles_ou_references/);
  assert.strictEqual(l.via, 'export');
  assert.ok(l.complete);
  assert.strictEqual(l.items.length, 232); // 233 fiches, dont une terminée
  assert.ok(l.items.some((r) => r.id === '2'), 'fiche de 120 jours dont la procédure court encore : gardée');
  assert.ok(!l.items.some((r) => r.id === '3'));
});

test('export refusé : repli par pages de 100', async () => {
  const calls = [];
  const all = Array.from({ length: 150 }, (_, i) => rec('p' + i, 'Produit ' + i, 'Auchan', 1));
  const ctx = load((url) => {
    calls.push(url);
    if (/exports/.test(url)) return Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({}) });
    const off = +(new URL(url).searchParams.get('offset') || 0);
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ total_count: 150, results: all.slice(off, off + 100) }) });
  });
  const l = await ctx.self.AP.fetchLive(S);
  assert.strictEqual(l.via, 'pages');
  assert.strictEqual(l.items.length, 150);
  assert.strictEqual(calls.filter((u) => /\/records\?/.test(u)).length, 2);
});

test('comptes par enseigne : liste complète si elle a moins de 24 h, plus les dernières fiches', () => {
  const r = (id, distrib, ended) => ({ id, title: id, distrib, gtins: [], date: iso(Date.now() - DAY), ended: !!ended });
  const latest = { at: Date.now(), items: [r('a', 'Carrefour'), r('b', 'Lidl'), r('z', 'Carrefour', true)] };
  const live = { at: Date.now() - 3600000, complete: true, items: [r('a', 'Carrefour'), r('c', 'Carrefour Market'), r('d', 'Carrefour City'), r('e', 'Intermarché')] };
  const m = AP.liveMerge(live, latest);
  assert.deepStrictEqual(plain(m.items.map((x) => x.id)).sort(), ['a', 'b', 'c', 'd', 'e', 'z']);
  assert.strictEqual(AP.storeSummary(m.items, { key: 'carrefour' }).count, 3); // au lieu de 1 avec les seules dernières fiches
  assert.strictEqual(AP.storeSummary(latest.items, { key: 'carrefour' }).count, 1);
  assert.strictEqual(m.liveAt, live.at);
  const old = AP.liveMerge(Object.assign({}, live, { at: Date.now() - 25 * 3600000 }), latest);
  assert.strictEqual(old.items.length, 3); // liste trop ancienne : seulement les dernières fiches
  assert.ok(AP.liveStale(null) && AP.liveStale({ at: Date.now() - 31 * 60000 }) && !AP.liveStale({ at: Date.now() - 60000 }));
  assert.ok(!AP.liveStale({ at: Date.now() - 2 * 3600000 }, Date.now(), 6 * 3600000));
});

test('alerte d’approche : résumé envoyé au téléphone, titres les plus récents d’abord', () => {
  const ctx = load(() => Promise.reject(new Error('x')));
  vm.runInContext(read('approche.js') + '\nself.Approche = Approche;', ctx);
  const r = (id, distrib, ago) => ({ id, title: 'T' + id, distrib, gtins: [], date: iso(Date.now() - ago * DAY), ended: false });
  const sum = plain(ctx.self.Approche.summary([r('1', 'Carrefour', 9), r('2', 'Carrefour Market', 1), r('3', 'Tous distributeurs', 2), r('4', 'Carrefour', 5), r('5', 'Carrefour', 3)]));
  assert.deepStrictEqual(sum.carrefour, { label: 'Carrefour', n: 4, other: 1, titles: ['T2', 'T5', 'T4'] });
});

// Cas partagés avec ApprocheRulesTest.java : même résumé par enseigne en Java qu'en JavaScript.
test('cas du résumé par enseigne écrits pour Android (approche-live-cas.tsv)', () => {
  const ctx = load(() => Promise.reject(new Error('x')));
  vm.runInContext(read('approche.js') + '\nself.Approche = Approche;', ctx);
  const A = ctx.self.AP, now = Date.now();
  const raw = [
    ['Comté AOP', 'Carrefour Market, Carrefour City', 2, 30], ['Steak haché', 'Lidl', 120, 20], ['Vieux rappel', 'Carrefour', 200, -100],
    ['Saucisson', 'Tous distributeurs', 5, null], ['Yaourt', 'Intermarché', 40, null], ['Pain de mie', 'E.Leclerc, Intermarché', 10, 5],
    ['Ancien sans fin', 'Auchan', 95, null], ['Fin incohérente', 'Auchan', 10, -30], ['Chips', '', 3, null], ['Jambon', 'Super U, Hyper U', 1, 60],
    ['Lait', 'Carrefour', 60, 2], ['Glace', 'Monoprix', 0, null]
  ];
  // Fin antérieure à la publication (« fin incohérente ») : non fiable, la règle des 90 jours s'applique.
  const items = raw.map(([t, d, ago, fin], i) => {
    const pub = iso(now - ago * DAY), f = fin == null ? '' : iso(now + fin * DAY), life = A.lifecycle ? A.lifecycle(pub, f) : null;
    return { id: 'r' + i, title: t, distrib: d, date: pub, fin: f, gtins: [], ended: life ? life.ended : false };
  });
  assert.ok(A.lifecycle, 'lifecycle exportée');
  const sum = plain(ctx.self.Approche.summary(items));
  assert.strictEqual(sum.carrefour.n, 2);        // Comté, Lait ; pas le vieux rappel terminé
  assert.strictEqual(sum.lidl.n, 1);             // procédure encore en cours après 120 jours
  // Auchan : « sans fin » publié il y a 95 jours = terminé ; « fin incohérente » publié il y a 10 jours = en cours.
  assert.deepStrictEqual([sum.auchan.n, sum.auchan.titles], [1, ['Fin incohérente']]);
  assert.strictEqual(sum.systeme_u ? 1 : (sum['systeme-u'] || {}).n, 1);
  const lines = ['#now\t' + now];
  ctx.self.Approche.brands().forEach((b) => lines.push(['#brand', b[0], b[1], b[2]].join('\t')));
  items.forEach((r) => lines.push([r.title, r.distrib, r.date, r.fin].join('\t')));
  Object.keys(sum).sort().forEach((k) => lines.push(['#attendu', k, sum[k].label, sum[k].n, sum[k].other, sum[k].titles.join('|')].join('\t')));
  const file = path.join(ROOT, 'android', 'app', 'src', 'test', 'resources', 'approche-live-cas.tsv');
  const out = lines.join('\n') + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) fs.writeFileSync(file, out);
});

test('branchements : magasin reconnu, bandeau, carte, alerte d’approche, Android', () => {
  const app = read('app.js'), ap = read('approche.js');
  const J = (f) => read('android/app/src/main/java/io/github/sairus95/lotcheck/' + f);
  assert.match(app, /AP\.fetchLive\(S\.schema\)/);
  assert.match(app, /kv\.set\('liveRecalls', l\)/);
  assert.match(app, /const sum = AP\.storeSummary\(liveItems\(\), st\);\n\s+\/\/ Liste complète redemandée/);
  assert.match(app, /showStore\(h\.key\)/, '« Voir les rappels » liste tous les rappels en cours, enseigne en tête');
  assert.match(app, /AP\.cardBanner\(c, liveLatest\(\)\)/);
  assert.match(app, /latest: liveLatest,/);
  assert.ok(!/AP\.cardBanner\(c, S\.latest\)/.test(app));
  assert.match(ap, /AP\.parseDate\(b\.date\)/);
  assert.match(J('approche/GeofenceReceiver.java'), /goAsync\(\)/);
  assert.match(J('approche/GeofenceReceiver.java'), /pr\.finish\(\)/);
  assert.match(J('approche/ApprocheEngine.java'), /exports\/json/);
  assert.match(J('approche/ApprocheEngine.java'), /if \(!force && now - p\.getLong\("liveAt", 0\) > ApprocheRules\.LIVE_FRESH\)/);
  assert.match(J('approche/ApprochePlugin.java'), /sent >= ApprocheEngine\.prefs\(c\)\.getLong\("liveAt", 0\)/);
  assert.match(J('veille/VeilleEngine.java'), /ApprocheEngine\.liveTick\(c\)/);
  // Rien n'est masqué : la vue « magasin » liste toutes les fiches, l'enseigne en tête.
  assert.match(app, /function storeFilter\(\) \{\n\s+filterFrom\(liveItems\(\)/);
});
