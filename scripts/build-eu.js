#!/usr/bin/env node
/* Génère <dossier>/eu/alertes.json : alertes européennes des 12 derniers mois, au format compact de l'application.
   - Safety Gate : produits non alimentaires dangereux (rapports hebdomadaires, scripts/safetygate.js) ;
   - RASFF : alertes alimentaires (scripts/rasff.js).
   Usage : node scripts/build-eu.js <dossier> [semaines]     (par défaut : _site, 52 semaines)
   Si <dossier>/eu/alertes.json existe déjà (publication de la veille), une source qui ne répond pas garde ses
   données de la veille au lieu de disparaître. Échec seulement si aucune des deux sources n'a de données. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sg = require('./safetygate.js');
const rasff = require('./rasff.js');

const out = path.resolve(process.argv[2] || '_site');
const weeks = parseInt(process.argv[3], 10) || 52;
const UA = 'LotCheck (+https://github.com/sairus95/alerte-panier)';
const file = path.join(out, 'eu', 'alertes.json');

async function call(url, init, read) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(60000) }, init));
      if (r.ok) return await read(r);
      if ((r.status === 429 || r.status >= 500) && i < 2) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (i < 2 && !/^HTTP/.test(e.message)) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
      throw e;
    }
  }
}
const get = (url) => call(url, { headers: { accept: 'application/xml', 'user-agent': UA } }, (r) => r.text());
const post = (url, body) => call(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': UA },
  body: JSON.stringify(body) }, (r) => r.json());

async function main() {
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* première publication */ }
  const prevOf = (src) => ((prev && prev.alerts) || []).filter((a) => (a.src || 'safetygate') === src);

  let data, sgOk = true, rfOk = true;
  try { data = await sg.build(get, { weeks, log: (m) => console.warn(m) }); }
  catch (e) {
    sgOk = false;
    console.warn('::warning::Safety Gate indisponible (' + e.message + ') : données de la veille conservées.');
    data = Object.assign({}, prev || { v: 1, reports: [], missed: [] }, { alerts: prevOf('safetygate') });
  }
  let food;
  try { food = await rasff.fetchRasff(post); }
  catch (e) {
    rfOk = false;
    console.warn('::warning::RASFF indisponible (' + e.message + ') : données de la veille conservées.');
    food = prevOf('rasff');
  }
  const products = (data.alerts || []).filter((a) => (a.src || 'safetygate') === 'safetygate');
  if (!products.length && !food.length) throw new Error('aucune donnée européenne (ni aujourd’hui ni la veille)');
  // Date du dernier relevé réussi de chaque source : l'application signale un retard (1.25.0).
  const lastOk = (k, ok) => { const w = prev && prev.sources && prev.sources[k]; return ok ? new Date().toISOString() : (w && (w.at || (w.fresh && prev.generated))) || ''; };
  const all = products.concat(food).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  const res = Object.assign({}, data, {
    generated: new Date().toISOString(),
    source: 'Safety Gate (produits non alimentaires dangereux) et RASFF (alertes alimentaires) — Commission européenne',
    sources: { safetygate: { nom: 'Safety Gate', count: products.length, fresh: sgOk, at: lastOk('safetygate', sgOk) }, rasff: { nom: 'RASFF', count: food.length, fresh: rfOk, at: lastOk('rasff', rfOk) } },
    count: all.length, alerts: all
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(res));
  console.log('Liste européenne : ' + products.length + ' alertes Safety Gate' + (sgOk ? '' : ' (veille)') + ', ' +
    food.length + ' alertes RASFF' + (rfOk ? '' : ' (veille)') + ', ' + Math.round(fs.statSync(file).size / 1024) + ' Ko → ' + file);
}
main().catch((e) => { console.error('Liste européenne indisponible : ' + e.message); process.exit(1); });
