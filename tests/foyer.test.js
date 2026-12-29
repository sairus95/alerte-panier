// Profils du foyer, fiches risques, guide du remboursement, partage, veille du foyer.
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
const R = (o) => Object.assign({ id: 'x', title: '', cat: '', subcat: '', motif: '', risques: '', descRisque: '', precos: '', distrib: '', gtins: [] }, o);

const LEA = AP.newProfile('Léa', 'enceinte', []);
const TOM = AP.newProfile('Tom', 'bebe', ['fruits-coque']);
const PAUL = AP.newProfile('Paul', 'adulte', ['lait', 'gluten']);
const MAMIE = AP.newProfile('Mamie', 'agee', []);
const REX = AP.newProfile('Rex', 'animal', []);
const NINA = AP.newProfile('Nina', 'adulte', ['oeufs'], false, false, ['lactose', 'histamine', 'gluten'], 'kiwis, tomate');
const FOYER = [LEA, TOM, PAUL, MAMIE, REX, NINA];
const who = (r) => plain(AP.foyerHits(R(r), FOYER).map((h) => h.name + ':' + h.level));

// Cas lus aussi par VeilleRulesTest (JUnit) : mêmes règles, mêmes résultats en Java.
const CASES = [
  { r: { title: 'fromage au lait cru', motif: 'présence de Listeria monocytogenes', risques: 'Listeria monocytogenes (agent responsable de la listériose)' }, want: ['Léa:haute', 'Mamie:haute', 'Tom:normale'] },
  { r: { title: 'biscuits sablés', motif: 'Présence de lait non mentionné sur l’étiquetage', risques: 'Allergènes' }, want: ['Paul:haute', 'Nina:haute'] },
  { r: { title: 'yaourt coco', motif: 'Allergène non déclaré : noix de coco', risques: 'Allergènes' }, want: [] },
  { r: { title: 'barre céréales', motif: 'Présence de noisettes non déclarées', risques: 'Allergène' }, want: ['Tom:haute'] },
  { r: { title: 'pain de mie', motif: 'Présence de blé (gluten) non déclaré', risques: 'Allergènes' }, want: ['Paul:haute', 'Nina:haute'] },
  { r: { title: 'Lait infantile 1er âge', cat: 'Alimentation', motif: 'Présence de Cronobacter sakazakii' }, want: ['Tom:haute'] },
  { r: { title: 'Steak haché', motif: 'Présence d’Escherichia coli producteurs de shigatoxines (STEC)', risques: 'E. coli' }, want: ['Tom:haute'] },
  { r: { title: 'Hochet', cat: 'Bébés-Enfants', motif: 'Petites pièces détachables', risques: 'Étouffement' }, want: ['Tom:haute'] },
  { r: { title: 'Croquettes pour chiens', cat: 'Aliments pour animaux', motif: 'Présence de salmonelles' }, want: ['Rex:haute', 'Léa:normale'] },
  { r: { title: 'Pâté', motif: 'Présence de corps étranger (verre)', risques: 'Blessures' }, want: [] },
  // 1.24.0 : intolérances, mots libres, « œ ».
  { r: { title: 'Mayonnaise', motif: 'Présence d’œufs non déclarée', risques: 'Allergènes' }, want: ['Nina:haute'] },
  { r: { title: 'Thon', motif: 'Teneur en histamine trop élevée', risques: 'Histamine' }, want: ['Nina:haute'] },
  { r: { title: 'Dessert sans lactose', motif: 'Présence de lactose' }, want: ['Nina:haute'] },
  { r: { title: 'Compote', motif: 'Présence de kiwi' }, want: ['Nina:haute'] },
  { r: { title: 'Sauce', motif: 'Tomates non mentionnées sur l’étiquette' }, want: ['Nina:haute'] },
  { r: { title: 'Kiwis bio', motif: 'Dépassement de la limite en pesticides' }, want: [] },
  { r: { title: 'Brie', motif: 'Présence de salmonelles dans le lait de fabrication' }, want: ['Léa:normale'] },
  { r: { title: 'Lait demi-écrémé', motif: 'Défaut de stérilisation', risques: 'Altération' }, want: [] } // « lait » dans le titre seulement : pas une allergie
];

test('foyer : raisons lues dans la fiche officielle, sans faux positif', () => {
  CASES.forEach((c) => assert.deepStrictEqual(who(c.r), c.want, c.r.title));
});

test('membre : intolérances connues, mots libres nettoyés, ancien profil toujours lu', () => {
  assert.deepStrictEqual(plain(NINA.intolerances), ['lactose', 'histamine', 'gluten']);
  assert.deepStrictEqual(plain(AP.newProfile('x', 'adulte', [], false, false, ['inconnue']).intolerances), []);
  assert.deepStrictEqual(plain(AP.cleanAutres(' kiwi ; Kiwi, ab, noix (de) pécan ')), ['kiwi', 'noix (de) pécan']);
  assert.strictEqual(AP.cleanAutres(Array.from({ length: 20 }, (_, i) => 'fruit' + i)).length, AP.MAX_AUTRES);
  assert.strictEqual(AP.profileFood(NINA), 'allergies : œufs · intolérances : lactose, histamine, gluten · à éviter : kiwis, tomate');
  assert.deepStrictEqual(plain(AP.profileReasons(R({ motif: 'Présence de lactose' }), NINA)).map((x) => x.why), ['Intolérance : lactose']);
  assert.doesNotThrow(() => AP.foyerHits(R({ motif: 'x' }), [{ id: 'p', name: 'Ancien', kind: 'adulte', allergies: ['lait'] }]));
  assert.strictEqual(AP.norm('Œufs de bœuf'), 'oeufs de boeuf');
});

test('foyer : priorité haute en tête de liste et alerte, rien n’est masqué', () => {
  const lis = R(CASES[0].r);
  assert.strictEqual(AP.foyerRank(lis, FOYER), 2);
  assert.strictEqual(AP.foyerRank(R(CASES[9].r), FOYER), 0);
  assert.strictEqual(AP.foyerRank(lis, []), 0);
  assert.deepStrictEqual(plain(AP.reasons(lis, { profiles: FOYER }, new Set(), [])), ['foyer']);
  assert.deepStrictEqual(plain(AP.reasons(lis, { profiles: FOYER, alertFoyer: false }, new Set(), [])), []);
  assert.deepStrictEqual(plain(AP.reasons(R({ motif: 'salmonella' }), { profiles: [LEA] }, new Set(), [])), []); // « à noter » : pas d'alerte
  const paused = Object.assign({}, LEA, { paused: true });
  assert.strictEqual(AP.foyerRank(lis, [paused]), 0);
});

test('profil : nom limité, allergènes connus seulement', () => {
  const p = AP.newProfile('  Une très très longue description de prénom  ', 'inconnu', ['lait', 'chocolat'], 1);
  assert.strictEqual(p.name.length, 30);
  assert.strictEqual(p.kind, 'adulte');
  assert.deepStrictEqual(plain(p.allergies), ['lait']);
  assert.strictEqual(p.fragile, true);
  assert.strictEqual(AP.ALLERGENES.length, 14);
});

test('fiches risques : reconnues dans le motif, sources officielles citées', () => {
  const ids = (o) => plain(AP.risquesFor(R(o)).map((f) => f.id));
  assert.deepStrictEqual(ids(CASES[0].r), ['listeria']);
  assert.deepStrictEqual(ids({ motif: 'Présence de salmonelles' }), ['salmonelle']);
  assert.deepStrictEqual(ids(CASES[6].r), ['ecoli']);
  assert.deepStrictEqual(ids({ motif: 'Suspicion de toxine botulique', risques: 'Botulisme' }), ['botulisme']);
  assert.deepStrictEqual(ids(CASES[1].r), ['allergene']);
  assert.deepStrictEqual(ids({ motif: 'Teneur en oxyde d’éthylène supérieure à la limite' }), ['oxyde-ethylene']);
  assert.deepStrictEqual(ids(CASES[9].r), ['corps-etranger']);
  assert.deepStrictEqual(ids({ motif: 'Défaut d’étiquetage' }), []);
  AP.RISQUES.forEach((f) => {
    assert.ok(f.sources.length && f.sources.every((s) => /^https:\/\/www\.(santepubliquefrance|pasteur|ameli|economie\.gouv)\.fr\//.test(s[1])), f.id);
    assert.ok(f.faire && f.resume, f.id);
  });
  assert.ok(AP.RISQUES.filter((f) => f.urgence).every((f) => /15 ou le 112/.test(f.faire)));
});

test('guide du remboursement : étapes tirées de la fiche, suivi', () => {
  const r = R({ id: '42', title: 'Steak haché', conduite: 'Ne plus consommer | Rapporter le produit au point de vente', compensation: 'Remboursement | Même sans ticket de caisse', contact: '0 800 00 00 00', fin: '2027-01-31' });
  const s = plain(AP.guideSteps(r));
  assert.deepStrictEqual(s.map((x) => x.t), ['Ne pas consommer ni utiliser le produit', 'Rapporter ou se faire rembourser', 'Justificatif', 'Contact']);
  assert.match(s[2].d, /sans ticket/);
  assert.match(plain(AP.guideSteps(R({})))[1].d, /ne précise pas/);
  let list = AP.setDemarche([], r, 'a-faire', 1000);
  list = AP.setDemarche(list, r, 'en-attente', 2000);
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].since, 1000);
  assert.strictEqual(list[0].status, 'en-attente');
  assert.ok(!list[0].done);
  list = AP.setDemarche(list, r, 'rembourse', 3000);
  assert.strictEqual(list[0].done, 3000);
  assert.strictEqual(AP.setDemarche(list, r, '', 4000).length, 0);
  const tk = AP.ticketFor([{ date: '2026-12-01', hits: ['42'] }, { date: '2026-12-05', store: 'lidl', hits: ['42', '7'] }, { date: '2026-12-09', hits: [] }], '42');
  assert.strictEqual(tk.date, '2026-12-05');
  assert.strictEqual(AP.ticketFor([], '42'), null);
});

test('partage à un proche : produit, lots, motif, consigne et fiche officielle', () => {
  const t = AP.shareText(R({ title: 'Steak haché', brand: 'Charal', ident: '3760289220694$L123$DLC$2026-12-01$', motif: 'présence d’E. coli STEC', conduite: 'Ne plus consommer | Rapporter' }), 'https://rappel.conso.gouv.fr/fiche-rappel/1/Interne');
  assert.match(t, /^⚠️ Rappel de produit : Steak haché \(Charal\)/);
  assert.match(t, /Lot L123/);
  assert.match(t, /À faire : Ne plus consommer/);
  assert.match(t, /Fiche officielle RappelConso : https:\/\/rappel\.conso\.gouv\.fr\//);
  assert.match(AP.shareText(R({ title: 'Jouet' })), /ne pas consommer ni utiliser/);
});

test('veille : règles du foyer (priorité haute seulement) confiées au téléphone', () => {
  const c = plain(AP.veilleConfig({ notif: true, profiles: [LEA, PAUL, Object.assign({}, MAMIE, { paused: true })] }, [], [], null));
  assert.deepStrictEqual(c.foyer.map((f) => f.name), ['Léa', 'Paul']);
  assert.ok(c.foyer[0].rules.every((r) => r.need.length && r.scope));
  assert.ok(!JSON.stringify(c.foyer).includes('Salmonelle')); // ni raisons en clair, ni priorité normale
  assert.deepStrictEqual(plain(AP.veilleConfig({ notif: true, profiles: [LEA], alertFoyer: false }, [], [], null).foyer), []);
});

// Fichier lu par VeilleRulesTest : règles de priorité haute, texte normalisé de la fiche, résultat attendu en JavaScript.
test('cas partagés avec le test Java', () => {
  const lines = [];
  CASES.forEach((c) => {
    const t = AP.foyerTexts(R(c.r));
    FOYER.forEach((p) => {
      AP.foyerRules(p).filter((r) => r.level === 'haute').forEach((ru) => {
        const s = ' ' + (ru.scope === 'risk' ? t.risk : t.all) + ' ';
        const ok = ru.need.every((n) => new RegExp(n).test(s));
        lines.push([ru.need.join('\u001f'), ru.scope, t.risk, t.all, ok ? 1 : 0].join('\t'));
      });
    });
  });
  const file = path.join(__dirname, '..', 'android', 'app', 'src', 'test', 'resources', 'foyer-cas.tsv');
  const out = lines.join('\n') + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) fs.writeFileSync(file, out);
  assert.ok(lines.some((l) => l.endsWith('\t1')) && lines.some((l) => l.endsWith('\t0')));
});
