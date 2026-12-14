#!/usr/bin/env node
/* Génère <dossier>/monde/alertes.json : rappels officiels du Canada, des États-Unis (FDA, CPSC), du
   Royaume-Uni (FSA), d'Australie (FSANZ, ACCC) et de Nouvelle-Zélande (MPI) des 12 derniers mois (scripts/monde.js).
   Usage : node scripts/build-monde.js <dossier>          (par défaut : _site)
   Part du fichier déjà publié : une source qui ne répond pas garde ses données de la veille. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const monde = require('./monde.js');

const out = path.resolve(process.argv[2] || '_site');
const file = path.join(out, 'monde', 'alertes.json');
const UA = 'LotCheck (+https://github.com/sairus95/alerte-panier)';
const WAIT = process.env.MONDE_RETRY_MS != null ? Number(process.env.MONDE_RETRY_MS) : 3000; // pause avant un nouvel essai

async function getJSON(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(120000) });
      if (r.ok) return await r.json();
      if ((r.status === 429 || r.status >= 500) && i < 2) { await new Promise((s) => setTimeout(s, WAIT * (i + 1))); continue; }
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (i < 2 && !/^HTTP/.test(e.message)) { await new Promise((s) => setTimeout(s, WAIT * (i + 1))); continue; }
      throw e;
    }
  }
}

// Pages HTML et flux RSS (Australie, Nouvelle-Zélande) : mêmes nouveaux essais que getJSON.
async function getText(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.8', 'accept-language': 'en', 'user-agent': UA }, signal: AbortSignal.timeout(60000) });
      if (r.ok) return await r.text();
      if ((r.status === 429 || r.status >= 500) && i < 2) { await new Promise((s) => setTimeout(s, WAIT * (i + 1))); continue; }
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (i < 2 && !/^HTTP/.test(e.message)) { await new Promise((s) => setTimeout(s, WAIT * (i + 1))); continue; }
      throw e;
    }
  }
}

async function main() {
  let prev = null;
  try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* première publication */ }
  const res = await monde.build(getJSON, prev, { getText, log: (m) => console.warn(m), pauseMs: process.env.MONDE_PAUSE_MS != null ? Number(process.env.MONDE_PAUSE_MS) : 300 });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(res));
  const parts = Object.keys(res.sources).map((k) => res.sources[k].autorite + ' : ' + res.sources[k].count + (res.sources[k].fresh ? '' : ' (veille)'));
  const codes = res.alerts.filter((a) => a.g && a.g.length).length;
  // Taux de remplissage des champs par source : repère un changement de format chez une autorité.
  for (const src of Object.keys(res.sources)) {
    const list = res.alerts.filter((a) => a.src === src);
    if (!list.length) continue;
    const pct = (k) => Math.round(100 * list.filter((a) => (Array.isArray(a[k]) ? a[k].length : a[k])).length / list.length);
    console.log('::notice::' + src + ' (' + list.length + ') — champs remplis : ' + ['d', 't', 'p', 'b', 'r', 'cat', 'cl', 'act', 'lot', 'sold', 'g', 'u'].map((k) => k + ' ' + pct(k) + ' %').join(', ') +
      ' — exemple : ' + JSON.stringify(list[0]).slice(0, 300));
  }
  console.log('::notice::Rappels hors UE — ' + parts.join(' ; ') + ' ; ' + codes + ' avec code-barres ; ' + Math.round(fs.statSync(file).size / 1024) + ' Ko');
}
main().catch((e) => { console.error('Rappels hors UE indisponibles : ' + e.message); process.exit(1); });
