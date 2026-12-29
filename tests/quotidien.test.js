// Version 1.22.0 : premier lancement guidé, frigo et placard, proches, tickets qui apprennent, région.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = { self: {}, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: () => Promise.reject(new TypeError('hors ligne')) };
vm.createContext(ctx);
vm.runInContext(read('core.js') + '\nself.AP = AP;', ctx);
const AP = ctx.self.AP;
const plain = (x) => JSON.parse(JSON.stringify(x));
const NOW = new Date(2026, 11, 29, 8, 0).getTime(); // mardi 29 décembre 2026, 8 h
const R = (o) => Object.assign({ id: 'r1', title: 'Fromage frais aux herbes', brand: 'Marque', models: '', gtins: ['3017620422003'], date: '2026-12-28', distrib: 'Lidl', motif: '', zone: '' }, o);

/* ---------- Frigo et placard ---------- */
test('dates limites : DLC et DDM ne disent pas la même chose, congélateur à part', () => {
  const st = (o) => AP.stockState(Object.assign({ kind: 'dlc', place: 'frigo' }, o), NOW);
  assert.deepStrictEqual([st({ until: '2026-12-29' }).days, st({ until: '2026-12-29' }).level], [0, 'bientot']);
  assert.match(st({ until: '2026-12-30' }).text, /demain/);
  assert.match(st({ until: '2026-12-28' }).text, /ne plus consommer/);
  assert.ok(!/ne plus consommer/.test(st({ until: '2026-12-01', kind: 'ddm' }).text), 'une DDM passée n’est pas une interdiction');
  assert.match(st({ until: '2026-12-01', place: 'congel' }).text, /congelé avant/);
  assert.strictEqual(st({ until: '' }).level, 'sans');
});

test('produit rangé : date impossible refusée, rangement proposé, limite de nom', () => {
  assert.strictEqual(AP.makeStock({ name: 'Lait', until: '2026-02-31' }, NOW).until, '');
  assert.strictEqual(AP.makeStock({ name: ' ' }, NOW), null);
  assert.deepStrictEqual(['YAOURT NAT X4', 'JB BLANC 4TR', 'GLACE VANILLE', 'PATES 500G', 'CHIPS FROMAGE'].map(AP.guessPlace), ['frigo', 'frigo', 'congel', 'placard', 'placard']);
  assert.strictEqual(AP.makeStock({ name: 'Yaourt' }, NOW).kind, 'dlc');
});

test('un produit terminé reste comparé aux rappels 90 jours, puis disparaît', () => {
  const l = [{ id: 'a', name: 'Fromage', code: '3017620422003', doneAt: NOW - 30 * 864e5 }, { id: 'b', name: 'Vieux', code: '1', doneAt: NOW - 91 * 864e5 }];
  assert.deepStrictEqual(plain(AP.keepStock(l, NOW)).map((x) => x.id), ['a']);
  assert.strictEqual(AP.stockActive(l).length, 0);
  assert.deepStrictEqual(plain(AP.watchedList([], l, NOW)).map((x) => x.id), ['a']);
  assert.strictEqual(AP.watchedList([{ code: '03017620422003', name: 'Suivi' }], l, NOW).length, 1, 'même code : compté une fois');
});

test('notifications de dates : la veille et le jour même à 9 h, dimanche 18 h, jamais dans le passé', () => {
  const items = [AP.makeStock({ name: 'Yaourts', until: '2026-12-31', place: 'frigo' }, NOW), AP.makeStock({ name: 'Jambon', until: '2027-01-05', place: 'frigo' }, NOW), AP.makeStock({ name: 'Steak', until: '2026-12-30', place: 'congel' }, NOW)];
  const p = plain(AP.stockPlan(items, {}, NOW));
  const at = p.map((x) => new Date(x.at)).map((d) => d.getDate() + '/' + (d.getMonth() + 1) + ' ' + d.getHours() + 'h').sort();
  assert.deepStrictEqual(at, ['3/1 18h', '30/12 9h', '31/12 9h', '4/1 9h', '5/1 9h']);
  assert.ok(p.every((x) => x.at > NOW && x.id >= AP.STOCK_NOTIF && x.id < 2147483647));
  assert.strictEqual(new Set(p.map((x) => x.id)).size, p.length);
  assert.match(p.find((x) => new Date(x.at).getDate() === 30).body, /Yaourts \(demain\)/);
  assert.ok(!p.some((x) => /Steak/.test(x.body)), 'congelé : pas de rappel de date');
  assert.strictEqual(AP.stockPlan(items, { stockNotif: false }, NOW).length, 0);
  assert.ok(!plain(AP.stockPlan(items, { stockWeekly: false }, NOW)).some((x) => /semaine/.test(x.title)));
});

test('veille application fermée : codes et noms du frigo transmis, proche indiqué, rien d’autre', () => {
  const p = AP.newProfile('Maman', 'agee', [], false, true), prefs = { notif: true, profiles: [p] };
  const stock = [AP.makeStock({ name: 'Comté Juraflore', code: '', who: p.id, until: '2027-01-02' }, NOW), AP.makeStock({ name: 'Pâte', code: '3017620422003' }, NOW)];
  const c = plain(AP.veilleConfig(prefs, [{ code: '3760289220694', name: 'Riz', who: p.id }], [], {}, [], stock));
  assert.deepStrictEqual(c.products, ['3760289220694', '3017620422003']);
  assert.ok(c.names.some((n) => n.n === 'Comté Juraflore'));
  assert.deepStrictEqual(c.owners, { 3760289220694: 'Maman', Riz: 'Maman', 'Comté Juraflore': 'Maman' });
  assert.ok(!JSON.stringify(c).includes('2027-01-02'), 'pas de date limite');
  assert.deepStrictEqual(plain(AP.veilleConfig({ notif: true, profiles: [p], alertProducts: false }, [], [], {}, [], stock)).owners, {});
});

/* ---------- Proches ---------- */
test('alerte pour un proche : titre à son nom, sauf si un de mes produits est aussi concerné', () => {
  const p = AP.newProfile('Hélène', 'adulte', [], false, true), prefs = { profiles: [p] };
  const hit = () => ({ id: 'r1', why: ['produit'], title: 'x', recall: R() });
  const [h] = AP.tagOwners([hit()], prefs, [{ code: '3017620422003', name: '', who: p.id }], []);
  assert.strictEqual(AP.whyText(h.why, h.who, h.mine), 'Un produit d’Hélène est rappelé');
  const [m] = AP.tagOwners([hit()], prefs, [{ code: '3017620422003', who: p.id }, { code: '3017620422003', who: '' }], []);
  assert.strictEqual(AP.whyText(m.why, m.who, m.mine), 'Un de vos produits est rappelé');
  assert.match(AP.hitBody(m), /aussi pour Hélène/);
  assert.strictEqual(AP.whyText(['produit']), 'Un de vos produits est rappelé');
  // Proche retiré : ses produits redeviennent les miens, sans être perdus.
  assert.deepStrictEqual(plain(AP.ownersOf(R(), { profiles: [] }, [{ code: '3017620422003', who: p.id }], [])), { names: [], mine: true });
});

test('ticket et profil d’un proche, message à envoyer', () => {
  const p = AP.newProfile('Maman', 'agee', [], false, true), prefs = { profiles: [p] };
  const t = { id: 't', date: '2026-12-27', store: 'lidl', lines: ['FROMAGE FRAIS HERBES'], who: p.id };
  assert.deepStrictEqual(plain(AP.ownersOf(R({ gtins: [] }), prefs, [], [t])), { names: ['Maman'], mine: false });
  assert.deepStrictEqual(plain(AP.ownersOf(R({ motif: 'Présence de Listeria', risques: 'Listeria monocytogenes' }), prefs, [], [])).names, ['Maman'], 'profil âgé et listeria');
  const w = AP.warnText(R({ conduite: 'Ne plus consommer' }), 'https://rappel.conso.gouv.fr/x', 'Maman');
  assert.match(w, /^Bonjour Maman/); assert.match(w, /https:\/\/rappel\.conso\.gouv\.fr\/x/);
  assert.ok(!AP.newProfile('Léa', 'bebe').proche);
});

/* ---------- Tickets qui apprennent ---------- */
const readOf = (l) => l.map((x) => ({ raw: x, shown: x }));
test('ligne corrigée reprise au ticket suivant, chez la même enseigne seulement', () => {
  const r = AP.learnFrom({}, 'carrefour', readOf(['BE URAPPY 200G', 'LAIT DEMI ECR 1L']), ['BE L RAPPY 200G', 'LAIT DEMI ECR 1L'], 1);
  assert.strictEqual(r.added, 1);
  const a = plain(AP.learnApply(['BE URAPPY 200G', 'PAIN MIE'], r.learn, 'carrefour'));
  assert.deepStrictEqual(a.lines, ['BE L RAPPY 200G', 'PAIN MIE']);
  assert.deepStrictEqual(a.changes, [{ from: 'BE URAPPY 200G', to: 'BE L RAPPY 200G' }]);
  assert.deepStrictEqual(plain(AP.learnApply(['BE URAPPY 200G'], r.learn, 'lidl')).changes, []);
  assert.deepStrictEqual(plain(AP.learnFrom({}, '', readOf(['A BCDE']), ['A BCDF'])), { learn: {}, added: 0 }, 'enseigne inconnue : rien appris');
});

test('mot corrigé et ligne retirée : repris après deux tickets, annulables', () => {
  let l = AP.learnFrom({}, 'lidl', readOf(['CHEVRF BUCHE 180G', 'BRUIT XQZ']), ['CHEVRE BUCHE 180G'], 1).learn;
  assert.deepStrictEqual(plain(AP.learnApply(['BRUIT XQZ', 'CHEVRF FRAIS 100G'], l, 'lidl')).lines, ['BRUIT XQZ', 'CHEVRF FRAIS 100G']);
  l = AP.learnFrom(l, 'lidl', readOf(['CHEVRF AFFINE 200G', 'BRUIT XQZ']), ['CHEVRE AFFINE 200G'], 2).learn;
  const a = plain(AP.learnApply(['BRUIT XQZ', 'CHEVRF FRAIS 100G'], l, 'lidl'));
  assert.deepStrictEqual([a.lines, a.ignored], [['CHEVRE FRAIS 100G'], ['BRUIT XQZ']]);
  assert.deepStrictEqual(plain(AP.learnApply(['BRUIT XQZ'], AP.learnForget(l, 'lidl', 'BRUIT XQZ'), 'lidl')).ignored, []);
});

test('ligne ajoutée à la main ou sans rapport : ni règle, ni remplacement', () => {
  assert.strictEqual(AP.learnFrom({}, 'lidl', readOf(['LAIT 1L']), ['LAIT 1L', 'POMMES GOLDEN']).added, 0);
  assert.deepStrictEqual(plain(AP.learnDiff(readOf(['AAAA BBBB', 'CCCC DDDD']), ['XYXY ZWZW', 'QTQT KVKV'])), []);
});

test('apprendre ne masque rien : le texte lu reste comparé aux rappels', () => {
  const r = R({ gtins: [], date: '2026-12-28' });
  const t = { date: '2026-12-27', store: 'lidl', lines: ['BISCUIT COCO'] };
  assert.strictEqual(AP.ticketMatch(t, r), null);
  const m = AP.ticketMatch(Object.assign({ alt: [['BISCUIT COCO', 'FROMAGE FRAIS HERBES']] }, t), r);
  assert.ok(m); assert.strictEqual(m.line, 'BISCUIT COCO');
});

/* ---------- Région ---------- */
test('zone de vente : mon département ou ma région, France entière, ailleurs', () => {
  const k = (zone, dep) => AP.zoneRank({ zone }, dep == null ? '69' : dep);
  assert.strictEqual(k('Régions : Auvergne-Rhône-Alpes, Occitanie'), 2);
  assert.strictEqual(k('départements : RHONE (69), Loire (42)'), 2);
  assert.strictEqual(k('Magasin de Villeurbanne (69100)'), 2);
  assert.strictEqual(k('France entière'), 1); assert.strictEqual(k(''), 1);
  assert.strictEqual(k('Bretagne'), 0); assert.strictEqual(k('12 magasins en Bretagne'), 0);
  assert.strictEqual(k('Haute-Savoie', '73'), 0, 'Haute-Savoie n’est pas la Savoie');
  assert.strictEqual(k('Pays de la Loire', '42'), 0); assert.strictEqual(k('Loire-Atlantique', '42'), 0);
  assert.strictEqual(k('Île-de-France', '75'), 2); assert.strictEqual(k('Hauts-de-France', '59'), 2);
  assert.strictEqual(k('Corse', '2A'), 2);
  assert.strictEqual(k('Bretagne', ''), 1, 'sans département choisi : rien n’est écarté');
});

test('zone mal comprise : jamais classée « autre région »', () => {
  ['Lyon', 'Paris et Lyon', 'quart nord est de la France', 'Bretagne et vente en ligne', 'clients livrés en drive'].forEach((z) => assert.strictEqual(AP.zoneRank({ zone: z }, '69'), 1, z));
});

test('chaque département appartient à une seule région', () => {
  const all = AP.REGIONS.flatMap((r) => r[1].split(' '));
  assert.strictEqual(AP.DEPS.length, 101);
  assert.deepStrictEqual(all.slice().sort(), AP.DEPS.map((d) => d[0]).sort());
});

/* ---------- Interface ---------- */
test('guide en 3 étapes : seulement pour une application vide, toujours refusable', () => {
  const q = read('quotidien.js'), html = read('index.html'), app = read('app.js');
  assert.match(q, /'Étape ' \+ step \+ ' sur 3'/);
  assert.match(q, /if \(!empty\(\)\) \{ X\.kv\.set\('guide'/);
  assert.ok(html.includes('id="guideLater"') && html.includes('data-q="guide"'), 'passer, et le revoir');
  for (const id of ['stock', 'stockBar', 'stockSet', 'dep', 'proches', 'tkWho', 'tkLearn', 'pProche', 'guideBody']) assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(app, /'Autres régions', g\[0\]/, 'les autres régions restent affichées');
  assert.ok(html.indexOf('quotidien.js') < html.indexOf('src="app.js"'));
  ['sw.js', 'scripts/build-web.js', '.github/workflows/pages.yml'].forEach((f) => assert.match(read(f), /quotidien\.js/, f));
  assert.ok(!/fetch\(|getJSON/.test(q), 'aucun envoi');
});
