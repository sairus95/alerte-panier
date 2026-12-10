#!/usr/bin/env node
/* Génère <dossier>/eu/alertes.json : les alertes Safety Gate (Union européenne) des N dernières semaines,
   en français, au format compact lu par l'application.
   Usage : node scripts/build-eu.js <dossier> [semaines]     (par défaut : _site, 52 semaines)
   Lancé par GitHub Actions (site web chaque jour, APK à chaque compilation) : le téléphone ne télécharge
   qu'un seul fichier, depuis le même site que l'application, au lieu d'interroger la Commission européenne. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sg = require('./safetygate.js');

const out = path.resolve(process.argv[2] || '_site');
const weeks = parseInt(process.argv[3], 10) || 52;
const UA = 'LotCheck (+https://github.com/sairus95/alerte-panier)';

async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/xml', 'user-agent': UA }, signal: AbortSignal.timeout(60000) });
      if (r.ok) return await r.text();
      if ((r.status === 429 || r.status >= 500) && i < 2) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (i < 2 && !/^HTTP/.test(e.message)) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
      throw e;
    }
  }
}

sg.build(get, { weeks, log: (m) => console.warn(m) }).then((data) => {
  fs.mkdirSync(path.join(out, 'eu'), { recursive: true });
  const file = path.join(out, 'eu', 'alertes.json');
  fs.writeFileSync(file, JSON.stringify(data));
  console.log('Safety Gate : ' + data.count + ' alertes, ' + data.reports.length + ' rapports (' +
    data.reports[data.reports.length - 1].ref + ' à ' + data.reports[0].ref + '), ' +
    Math.round(fs.statSync(file).size / 1024) + ' Ko → ' + file + (data.missed.length ? ' ; manquants : ' + data.missed.join(', ') : ''));
}).catch((e) => {
  console.error('Safety Gate indisponible : ' + e.message);
  process.exit(1);
});
