// Version 1.23.0 : tutoriel de toutes les fonctions, une fois au démarrage puis dans Réglages.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = read('tuto.js');
const ctx = { self: {} };
vm.createContext(ctx); vm.runInContext(src, ctx);

test('chaque grande fonction a son chapitre, et chaque lien mène à un écran existant', () => {
  const ch = JSON.parse(JSON.stringify(ctx.self.Tuto.CHAPTERS)), app = read('app.js');
  assert.deepStrictEqual(ch.map((c) => c.id), ['bienvenue', 'rappels', 'scanner', 'ticket', 'frigo', 'foyer', 'intolerances', 'magasin', 'alertes', 'rappele']);
  const views = app.match(/const VIEWS = \[([^\]]*)\]/)[1];
  ch.filter((c) => c.go && c.go !== 'foyer' && c.go !== 'frigo').forEach((c) => assert.ok(views.includes("'" + c.go + "'"), c.go));
  [/Europe/, /région/, /hors ligne/, /lot/, /90 jours/, /allergies/, /intolérances/, /pas la composition/, /proche/i, /Cartes de fidélité/, /approche/, /Widgets/, /rembourser/, /7 derniers jours/].forEach((r) => assert.match(src, r));
});

test('formulations prudentes, urgence rappelée, icônes présentes', () => {
  assert.ok(!/produit sûr|sans danger/i.test(src));
  assert.match(src, /15 ou 112/); assert.match(src, /pas une certitude/); assert.match(src, /sans rien masquer/);
  const html = read('index.html');
  Array.from(src.matchAll(/ i: '([a-z]+)'/g), (m) => m[1]).forEach((i) => assert.ok(html.includes('id="i-' + i + '"'), i));
});

test('une seule fois au démarrage, puis la configuration ; toujours possible à passer et à revoir', () => {
  const html = read('index.html');
  assert.match(src, /if \(seen && !news\.length\) \{ X\.next\(\); return; \}/);
  // Chapitre ajouté après coup : la version suit, sinon personne ne le verrait après une mise à jour.
  const T = ctx.self.Tuto;
  assert.strictEqual(T.VERSION, Math.max(...T.CHAPTERS.map((c) => c.v)));
  assert.match(read('app.js'), /next: Quotidien\.maybeGuide/);
  for (const id of ['tuto', 'tutoSkip', 'tutoNext', 'tutoBack', 'tutoList', 'sectTuto']) assert.ok(html.includes('id="' + id + '"'), id);
  ['sw.js', 'scripts/build-web.js', '.github/workflows/pages.yml'].forEach((f) => assert.match(read(f), /tuto\.js/, f));
});
