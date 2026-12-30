// Détection renforcée (1.14.0) : codes à prix variable, scans récents surveillés, correspondance par le nom.
// Lancer : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ctx = { self: {}, console, URLSearchParams, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
const AP = ctx.self.AP;
const plain = (x) => JSON.parse(JSON.stringify(x));
const DAY = 86400000;
const ck = (b) => { let s = 0; b.split('').reverse().forEach((d, i) => { s += +d * (i % 2 === 0 ? 3 : 1); }); return b + ((10 - (s % 10)) % 10); };
const R = (id, o) => Object.assign({ id, gtins: [], distrib: '', date: new Date(Date.now() - DAY).toISOString(), brand: '', models: '', title: '' }, o);

test('code article des étiquettes à prix ou poids variable', () => {
  const a = ck('212345600000'), b = ck('212345601890');
  assert.strictEqual(AP.variableKey(a), '2123456');
  assert.strictEqual(AP.variableKey(b), '2123456');
  assert.strictEqual(AP.variableKey('3017620422003'), '');      // code ordinaire
  assert.strictEqual(AP.variableKey(ck('20000000123')), '');     // 12 chiffres
  assert.strictEqual(AP.variableKey(ck('200000001234')), '');    // code article tout à zéro
  assert.strictEqual(AP.variableKey('2123456000001'), '');       // clé de contrôle fausse
  const recs = [R('a', { gtins: [a] }), R('b', { gtins: [ck('212345700000')] })];
  assert.deepStrictEqual(plain(AP.variableMatches(recs, b).map((r) => r.id)), ['a']);
});

test('étiquette commençant par 02, fiche au prix à zéro (saint-nectaire 2026-12-0273)', () => {
  const scan = ck('020751100433');
  const r = R('sn', { ident: '0207511000000$43.3$date limite de consommation$2026-12-03$2027-01-16' });
  assert.strictEqual(AP.variableKey(scan), '0207511');
  assert.strictEqual(AP.variableKey('0207511000000'), '', 'un modèle n’est pas un code scanné');
  assert.deepStrictEqual(plain(AP.recallArticles(r)), ['0207511']);
  assert.deepStrictEqual(plain(AP.variableMatches([r, R('x', { ident: '0207512000000$1$$$' })], scan)).map((x) => x.id), ['sn']);
  assert.strictEqual(AP.productHit(r, AP.watchSets([{ code: scan, name: 'Saint-nectaire' }], [], {}), []).why, 'variable');
  assert.deepStrictEqual(plain(AP.recallArticles(R('l', { ident: '3017620400000$0207511000000$$$' }))), [], 'jamais un numéro de lot');
  assert.deepStrictEqual(plain(AP.recallArticles(R('a', { ident: '01.12.2009 - 16.05.2019$$$$' }))), [], 'dates d’un véhicule');
});

test('scan sans résultat : la recherche par le nom est proposée', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /n’indiquent aucun code-barres/); assert.match(app, /data-find-name/);
  assert.match(app, /await refreshLive\(\);[^\n]*\n\s*vrecs = AP\.variableMatches\(liveItems\(\), code\)/);
});

test('scans récents : 30 jours par défaut, réglable, 200 au plus, 30 toujours affichés', () => {
  const now = Date.now();
  assert.strictEqual(AP.scanDays({}), 30);
  assert.strictEqual(AP.scanDays({ scanDays: 90 }), 90);
  assert.strictEqual(AP.scanDays({ scanDays: 0 }), 0);
  assert.strictEqual(AP.scanDays({ scanDays: 45 }), 30);
  const old = Array.from({ length: 250 }, (_, i) => ({ code: String(3000000000000 + i), at: now - (i < 220 ? i * 3600000 : 100 * DAY) }));
  let h = AP.addScan(old, '3017620422003', {}, now);
  assert.strictEqual(h.length, 200);
  assert.strictEqual(h[0].code, '3017620422003');
  assert.strictEqual(AP.recentScans(h, {}, now).length, 200);
  // Surveillance coupée : on garde les 30 derniers pour l'affichage.
  h = AP.keepHistory(old.map((x) => Object.assign({}, x, { at: now - 100 * DAY })), { scanDays: 0 }, now);
  assert.strictEqual(h.length, 30);
  assert.strictEqual(AP.recentScans(h, { scanDays: 0 }, now).length, 0);
  // Le nom déjà trouvé est gardé quand on rescanne.
  h = AP.addScan([{ code: '3017620422003', at: now - DAY, name: 'Pâte à tartiner – Nutella' }], '03017620422003', {}, now);
  assert.deepStrictEqual(plain(h), [{ code: '03017620422003', at: now, name: 'Pâte à tartiner – Nutella' }]);
  assert.strictEqual(AP.afterScan({ date: new Date(now).toISOString() }, now - 1000), true);
  assert.strictEqual(AP.afterScan({ date: new Date(now - DAY).toISOString() }, now - 1000), false);
});

test('nom : marque et mots du produit, jamais une certitude', () => {
  const off = AP.nameEntry('Comté AOP au lait cru 18 mois – Juraflore', '3270190000000');
  assert.deepStrictEqual(plain(off.b), ['juraflore']);
  assert.strictEqual(off.c, 1);
  const lvl = (e, r) => { const s = AP.nameScore(e, r); return s ? s.level : null; };
  assert.strictEqual(lvl(off, R('1', { title: 'Comté AOP à la coupe', brand: 'Juraflore' })), 'forte');
  assert.strictEqual(lvl(off, R('2', { title: 'Comté AOP à la coupe', brand: 'Entremont' })), null);   // autre marque
  assert.strictEqual(lvl(off, R('3', { title: 'Comté AOP 18 mois' })), 'possible');                   // marque non précisée
  assert.strictEqual(lvl(off, R('4', { title: 'Comté AOP', brand: 'Juraflore', gtins: ['3270190000017'] })), null); // le code tranche
  assert.strictEqual(lvl(off, R('5', { title: 'Lait demi-écrémé' })), null);
  // Nom écrit à la main : un seul mot suffit (« comté »), deux mots doivent se retrouver tous les deux.
  const one = AP.nameEntry('comté', '');
  assert.strictEqual(lvl(one, R('6', { title: 'Comté AOP au lait cru', brand: 'Fromagerie X' })), 'possible');
  assert.strictEqual(lvl(one, R('6b', { title: 'Comté AOP', brand: 'Juraflore', gtins: ['3270190000017'] })), 'possible');
  assert.strictEqual(lvl(AP.nameEntry('bio', ''), R('7', { title: 'Yaourt bio' })), null);             // mot faible seul
  const two = AP.nameEntry('saucisson Cochonou', '');
  assert.strictEqual(lvl(two, R('8', { title: 'Saucisson sec', brand: 'Cochonou' })), 'forte');
  assert.strictEqual(lvl(two, R('9', { title: 'Saucisson sec pur porc', brand: 'Justin Bridou' })), null);
  assert.strictEqual(AP.nameEntry('500 g', ''), null);
  assert.deepStrictEqual(plain(AP.cleanNames(['  Comté  Juraflore ', 'comté juraflore', '', '1 kg'])), ['Comté Juraflore']);
  assert.strictEqual(AP.cleanNames(Array.from({ length: 40 }, (_, i) => 'produit ' + String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26)) + 'x')).length, AP.MAX_NAMES);
  const c = AP.nameCandidates([R('a', { title: 'Comté AOP', brand: 'X', ended: true }), R('b', { title: 'Comté râpé' })], 'comté', '');
  assert.deepStrictEqual(plain(c.map((x) => x.r.id)), ['b']); // rappels terminés ignorés
});

test('raison « produit » : suivi > scan > code article > nom ; code article ignoré dans une autre enseigne', () => {
  const now = Date.now(), pese = ck('212345601890'), fiche = ck('212345600000');
  const products = [{ code: '3017620422003', name: 'Pâte à tartiner – Nutella' }, { code: pese, name: 'Rôti de porc' }];
  const history = [{ code: '5000112637922', at: now - 2 * DAY, name: 'Sauce – Heinz' }, { code: '3274080005003', at: now - 60 * DAY }];
  const w = AP.watchSets(products, history, { watchNames: ['comté'] }, now);
  assert.deepStrictEqual(plain(Array.from(w.scans.keys())), ['5000112637922']);
  assert.deepStrictEqual(plain(w.names.map((e) => e.n)), ['comté', 'Pâte à tartiner – Nutella', 'Rôti de porc', 'Sauce – Heinz']);
  const hit = (r, keys) => plain(AP.productHit(r, w, keys));
  assert.deepStrictEqual(hit(R('p', { gtins: ['3017620422003'] })), { why: 'produit' });
  assert.strictEqual(hit(R('s', { gtins: ['5000112637922'] })).why, 'scan');
  assert.deepStrictEqual(hit(R('v', { gtins: [fiche], distrib: 'Carrefour' })), { why: 'variable', via: 'Rôti de porc' });
  assert.strictEqual(hit(R('v2', { gtins: [fiche], distrib: 'Lidl' }), ['carrefour']), null);         // vendu ailleurs
  assert.strictEqual(hit(R('v3', { gtins: [fiche], distrib: 'Tous distributeurs' }), ['carrefour']).why, 'variable');
  assert.strictEqual(hit(R('n', { title: 'Comté AOP à la coupe' })).via, 'comté');
  assert.strictEqual(hit(R('x', { title: 'Chargeur USB-C' })), null);
  // reasons : un scan ne compte que pour une fiche publiée après lui ; « via » transmis.
  const info = {};
  assert.deepStrictEqual(plain(AP.reasons(R('v', { gtins: [fiche] }), {}, w.prod, [], w, info)), ['variable']);
  assert.strictEqual(info.via, 'Rôti de porc');
  assert.deepStrictEqual(plain(AP.reasons(R('s', { gtins: ['5000112637922'], date: new Date(now - 3 * DAY).toISOString() }), {}, w.prod, [], w)), []);
  assert.deepStrictEqual(plain(AP.reasons(R('s', { gtins: ['5000112637922'] }), { alertProducts: false }, w.prod, [], w)), []);
  // Sans « w » (ancien appel) : comportement d'avant.
  assert.deepStrictEqual(plain(AP.reasons(R('p', { gtins: ['3017620422003'] }), {}, new Set(['3017620422003']), [])), ['produit']);
});

test('titres d’alerte partagés : application, service worker et Android disent la même chose', () => {
  const java = read('android/app/src/main/java/io/github/sairus95/lotcheck/veille/VeilleRules.java');
  [['produit', 'PRODUIT'], ['scan', 'SCAN'], ['variable', 'VARIABLE'], ['nom', 'NOM']].forEach(([w, k]) => {
    const t = AP.whyText([w]);
    assert.ok(java.includes('if (' + k + '.equals(h.why)) return "' + t + '"'), 'titre Java pour ' + w + ' : ' + t);
  });
  assert.strictEqual(AP.hitBody({ title: 'Comté', via: 'comté' }), 'Comté · votre produit : comté');
  assert.strictEqual(AP.hitBody({ title: 'Lait', lot: 'L1' }), 'Lait · lot L1');
  assert.match(read('sw.js'), /const whyText = AP\.whyText;/);
  assert.match(read('app.js'), /const whyText = AP\.whyText;/);
  assert.match(read('android/app/src/main/java/io/github/sairus95/lotcheck/veille/VeilleEngine.java'), /marque_produit,modeles_ou_references/);
  ['scans', 'names', 'stop', 'weak', 'shops'].forEach((k) => assert.match(read('android/app/src/main/java/io/github/sairus95/lotcheck/veille/VeillePlugin.java'), new RegExp('put\\(e, "' + k + '"')));
});

test('interface : produits sans code-barres, réglage des scans, indices au scan', () => {
  const html = read('index.html'), app = read('app.js');
  assert.match(html, /id="nameForm"/);
  assert.match(html, /id="scanDays"/);
  assert.match(html, /id="scanInfo"/);
  assert.match(app, /AP\.addScan\(S\.history, code, S\.prefs\)/);
  assert.match(app, /AP\.lookupVariable\(S\.schema, code\)/);
  assert.match(app, /AP\.lookupByName\(S\.schema, label, code\)/);
  assert.ok(!/produit sûr/i.test(app + html), 'jamais « produit sûr »');
});

// Cas partagés avec VeilleRulesTest.java : même résultat en Java qu'en JavaScript.
test('cas de correspondance par le nom écrits pour Android (noms-cas.tsv)', () => {
  const entries = [
    ['Comté AOP au lait cru 18 mois – Juraflore', '3270190000000'], ['comté', ''], ['saucisson Cochonou', ''],
    ['Steak haché pur bœuf 5% – Charal', '3181238941106'], ['Yaourt nature bio – Danone', '3033490004743'], ['bio', ''],
    ['jambon blanc', ''], ['Rôti de porc', ck('212345601890')]
  ].map((x) => AP.nameEntry(x[0], x[1])).filter(Boolean);
  const recs = [
    R('1', { title: 'Comté AOP à la coupe', brand: 'Juraflore' }), R('2', { title: 'Comté AOP', brand: 'Entremont' }),
    R('3', { title: 'Comté AOP 18 mois' }), R('4', { title: 'Saucisson sec', brand: 'Cochonou', models: 'Saucisson sec 250 g¤¤Lot de 2' }),
    R('5', { title: 'Steak haché 5 % MG', brand: 'Charal', gtins: ['3181238941106'] }), R('6', { title: 'Steak haché frais', brand: 'Charal' }),
    R('7', { title: 'Yaourt nature', brand: 'Danone' }), R('8', { title: 'Jambon blanc supérieur', brand: 'Fleury Michon' }),
    R('9', { title: 'Jambon cuit', brand: '' }), R('10', { title: 'Rôti de porc cuit tranché', brand: 'Exemple Traiteur' }),
    R('11', { title: '', brand: '' }), R('12', { title: 'Yaourts bio x4', brand: 'Les 2 Vaches' })
  ];
  const lines = ['#stop\t' + plain(AP.veilleConfig({}, [], [], null).stop).join(' '), '#weak\t' + plain(AP.veilleConfig({}, [], [], null).weak).join(' ')];
  let hits = 0;
  entries.forEach((e) => recs.forEach((r) => {
    const s = AP.nameScore(e, r);
    if (s) hits++;
    lines.push([e.n, e.t.join(' '), e.w.join(' '), e.b.join(' '), e.c, r.title, r.brand, r.models, r.gtins.length,
      s ? (s.level === 'forte' ? 2 : 1) : 0, s ? s.v.toFixed(4) : '0'].join('\t'));
  }));
  assert.ok(hits > 5 && hits < lines.length - 2);
  const file = path.join(ROOT, 'android', 'app', 'src', 'test', 'resources', 'noms-cas.tsv');
  const out = lines.join('\n') + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) fs.writeFileSync(file, out);
});
