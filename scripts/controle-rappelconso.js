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
// Renvoie { errors, warnings, notes } : erreurs = des rappels peuvent être manqués.
async function check(AP, now) {
  const errors = [], warnings = [], notes = [];
  now = now || Date.now();
  let s;
  try { s = await AP.loadSchema(true); } catch (e) { return { errors: ['RappelConso injoignable : ' + e.message], warnings, notes }; }
  const miss = Object.keys(NEED).filter((k) => !s.map[k]);
  if (miss.length) errors.push('Champs introuvables : ' + miss.map((k) => NEED[k]).join(', ') + '.');
  let recs = [];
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
    if (codes < 30) warnings.push('Seulement ' + codes + ' % des fiches ont un code-barres lisible (environ 65 % d’habitude) : format à vérifier.');
  } else if (!errors.length) errors.push('Liste vide.');
  try {
    const l = await AP.fetchLive(s, now);
    notes.push(l.items.length + ' rappels en cours (' + (l.via === 'export' ? 'export' : 'pages') + ').');
    if (l.via !== 'export') warnings.push('Export refusé : l’application lit les pages (1 500 fiches au plus).');
    if (l.items.length < 50) errors.push('Seulement ' + l.items.length + ' rappels en cours : filtre de dates à vérifier.');
  } catch (e) { errors.push('Rappels en cours illisibles : ' + e.message); }
  try {
    const c = await AP.loadSchema(true, 'codes');
    if (!c.map.gtin) errors.push('Colonne des codes-barres introuvable : le scan passerait par un repli.');
  } catch (e) { errors.push('Jeu des codes-barres injoignable : ' + e.message); }
  return { errors, warnings, notes };
}
async function main() {
  const f = (u, o) => fetch(u, Object.assign({}, o, { headers: Object.assign({ 'user-agent': UA }, o && o.headers) }));
  const r = await check(loadAP(f));
  r.notes.forEach((m) => console.log('::notice::RappelConso — ' + m));
  r.warnings.forEach((m) => console.log('::warning::RappelConso — ' + m));
  r.errors.forEach((m) => console.log('::error::RappelConso — ' + m));
  if (r.errors.length) process.exit(1);
}
if (require.main === module) main();
module.exports = { check, loadAP, NEED };
