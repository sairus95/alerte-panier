#!/usr/bin/env node
/* Contrôle quotidien de RappelConso (1.25.0), avec les fonctions mêmes de l'application (core.js) : si l'État change le nom
   d'un champ, l'export ou le format d'une date, on le sait le jour même au lieu de manquer des rappels en silence.
   Ne publie rien et ne garde aucune donnée. Échec = GitHub prévient le propriétaire du dépôt par e-mail.
   Usage : node scripts/controle-rappelconso.js */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UA = 'AlertePanier (+https://github.com/sairus95/alerte-panier)';
const NEED = { id: 'identifiant', title: 'titre', date: 'date de publication', cat: 'catégorie', brand: 'marque', ident: 'identification des produits (codes et lots)',
  distrib: 'distributeurs', zone: 'zone de vente', motif: 'motif', risques: 'risques', conduite: 'conduite à tenir', fin: 'fin de procédure', fiche: 'lien vers la fiche' };
const MAX_SILENCE = 5; // jours sans aucune fiche : le jeu de données ne se met sans doute plus à jour

function loadAP(fetchFn) {
  const ctx = { self: {}, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, fetch: fetchFn };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8') + '\nself.AP = AP;', ctx);
  return ctx.self.AP;
}
/* Pourquoi une fiche n'a pas de code-barres lisible (30/12/2026 : 29 % seulement des 100 dernières fiches en avaient un) :
   « vide » : rien n'est indiqué ; « texte » : des mots à la place ; « clé fausse » ou « longueur » : numéro impossible ;
   « ailleurs » : un code valable existe, mais pas à la place prévue, donc l'application le manque. */
function whyNoCode(AP, r) {
  if (r.gtins.length) return '';
  const segs = AP.identSegs(r.ident);
  if (!segs.length) return 'vide';
  const rest = segs.map((s) => s.split('$').slice(1).join(' ')).join(' ');
  if ((rest.match(/\b\d{12,14}\b/g) || []).some((c) => AP.gtinKind(c) !== 'invalide')) return 'ailleurs';
  const first = segs.map((s) => s.split('$')[0].trim()).filter(Boolean);
  if (!first.length) return 'vide';
  if (first.some((x) => AP.recallArticles({ ident: x }).length)) return 'article pesé';
  if (first.every((x) => /\d{2}\.(\d{2}\.)?\d{4}/.test(x))) return 'dates'; // véhicules : période de fabrication
  const nums = first.filter((x) => /^[\d\s.-]+$/.test(x)).map((x) => x.replace(/\D/g, ''));
  if (!nums.length) return /\d{8,14}/.test(first.join(' ')) ? 'ailleurs' : 'texte';
  return nums.some((x) => x.length === 8 || (x.length >= 12 && x.length <= 14)) ? 'clé fausse' : 'longueur';
}
// Détail, en notes seulement : causes, exemples (fiches publiques), second jeu officiel, évolution par mois.
async function diagnose(AP, s, recs, live) {
  const notes = [], none = recs.filter((r) => !r.gtins.length), by = {};
  none.forEach((r) => { const w = whyNoCode(AP, r); (by[w] = by[w] || []).push(r); });
  notes.push('Sans code lisible : ' + Object.keys(by).sort((a, b) => by[b].length - by[a].length).map((k) => by[k].length + ' ' + k).join(', ') + '.');
  Object.keys(by).forEach((k) => by[k].slice(0, 4).forEach((r) => notes.push('Exemple (' + k + ') ' + [r.ref || r.id, r.cat, r.title].join(' · ').slice(0, 110) + ' → ' + JSON.stringify(r.ident.slice(0, 200)))));
  try { // l'autre jeu connaît-il un code pour ces mêmes fiches ?
    const c = await AP.loadSchema(false, 'codes'), ids = none.map((r) => r.id).filter((x) => /^\d+$/.test(x)), found = {};
    for (let i = 0; i < ids.length; i += 40) {
      const part = ids.slice(i, i + 40);
      ((await AP.query(c, { limit: 100, order: false, where: c.map.id + ' in (' + part.join(',') + ')' })).results || []).forEach((r) => { const g = AP.toRecall(r, c).gtins; if (g.length) found[String(r[c.map.id])] = g[0]; });
    }
    const n = Object.keys(found);
    notes.push('Second jeu : un code pour ' + n.length + ' de ces ' + ids.length + ' fiches' + (n.length ? ' (ex. ' + n.slice(0, 4).map((k) => k + ' → ' + found[k]).join(', ') + ')' : '') + '.');
  } catch (e) { notes.push('Second jeu non comparé : ' + e.message); }
  const share = (l, key) => { const m = {}; l.forEach((r) => { const k = key(r); const x = m[k] = m[k] || [0, 0]; x[1]++; if (r.gtins.length) x[0]++; }); return m; };
  const show = (m, keys) => keys.map((k) => k + ' ' + Math.round(100 * m[k][0] / m[k][1]) + ' % (' + m[k][1] + ')').join(', ');
  const mo = share(live, (r) => String(r.date).slice(0, 7)), ca = share(live, (r) => r.cat || '?');
  if (live.length) {
    notes.push('Avec code, par mois : ' + show(mo, Object.keys(mo).sort().slice(-6)) + '.');
    notes.push('Avec code, par catégorie : ' + show(ca, Object.keys(ca).sort((a, b) => ca[b][1] - ca[a][1]).slice(0, 6)) + '.');
  }
  const odd = Array.from(new Set(live.filter((r) => { const z = AP.zoneParse(r.zone); return r.zone && !z.deps.length && !/france|national/.test(AP.norm(r.zone)); }).map((r) => r.zone.slice(0, 70))));
  if (odd.length) notes.push('Zones non comprises : ' + odd.slice(0, 15).join(' | '));
  return notes;
}
// Renvoie { errors, warnings, notes } : erreurs = des rappels peuvent être manqués.
async function check(AP, now) {
  const errors = [], warnings = [], notes = [];
  now = now || Date.now();
  let s;
  try { s = await AP.loadSchema(true); } catch (e) { return { errors: ['RappelConso injoignable : ' + e.message], warnings, notes }; }
  const miss = Object.keys(NEED).filter((k) => !s.map[k]);
  if (miss.length) errors.push('Champs introuvables : ' + miss.map((k) => NEED[k]).join(', ') + '.');
  let recs = [], live = [];
  try { recs = ((await AP.query(s, { limit: 100 })).results || []).map((r) => AP.toRecall(r, s)); } catch (e) { errors.push('Liste refusée : ' + e.message); }
  if (recs.length) {
    const last = Math.max(...recs.map((r) => { const d = AP.parseDate(r.date); return d ? d.getTime() : 0; }));
    const days = (now - last) / 86400000;
    if (!last) errors.push('Dates de publication illisibles.');
    else if (days > MAX_SILENCE) errors.push('Aucune fiche depuis ' + Math.floor(days) + ' jours.');
    else notes.push('Dernière fiche il y a ' + Math.max(0, Math.round(days * 24)) + ' h.');
    const pct = (f) => Math.round(100 * recs.filter(f).length / recs.length);
    const codes = pct((r) => r.gtins.length), zones = pct((r) => AP.zoneParse(r.zone).deps.length || /france|national/.test(AP.norm(r.zone)));
    notes.push('Sur 100 fiches : ' + codes + ' % avec code-barres, ' + zones + ' % de zones de vente comprises.');
    // 30/12/2026 : 29 %, faute de codes sur les fiches (vérifié avec le second jeu). Alerte seulement si la lecture casse.
    if (codes < 10) warnings.push('Seulement ' + codes + ' % des fiches ont un code-barres lisible (29 % le 30/12/2026) : format à vérifier.');
  } else if (!errors.length) errors.push('Liste vide.');
  try {
    const l = await AP.fetchLive(s, now);
    live = l.items;
    notes.push(l.items.length + ' rappels en cours (' + (l.via === 'export' ? 'export' : 'pages') + ').');
    if (l.via !== 'export') warnings.push('Export refusé : l’application lit les pages (1 500 fiches au plus).');
    if (l.items.length < 50) errors.push('Seulement ' + l.items.length + ' rappels en cours : filtre de dates à vérifier.');
  } catch (e) { errors.push('Rappels en cours illisibles : ' + e.message); }
  try {
    const c = await AP.loadSchema(true, 'codes');
    if (!c.map.gtin) errors.push('Colonne des codes-barres introuvable : le scan passerait par un repli.');
  } catch (e) { errors.push('Jeu des codes-barres injoignable : ' + e.message); }
  if (recs.length) notes.push(...await diagnose(AP, s, recs, live));
  return { errors, warnings, notes };
}
async function main() {
  const f = (u, o) => fetch(u, Object.assign({}, o, { headers: Object.assign({ 'user-agent': UA }, o && o.headers) }));
  const r = await check(loadAP(f));
  const line = (m) => String(m).replace(/[\r\n]+/g, ' ');
  r.notes.forEach((m) => console.log('::notice::RappelConso — ' + line(m)));
  r.warnings.forEach((m) => console.log('::warning::RappelConso — ' + m));
  r.errors.forEach((m) => console.log('::error::RappelConso — ' + m));
  if (r.errors.length) process.exit(1);
}
if (require.main === module) main();
module.exports = { check, whyNoCode, loadAP, NEED };
