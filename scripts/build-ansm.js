#!/usr/bin/env node
/* Met à jour <dossier>/ansm/rappels.json : rappels de médicaments et de dispositifs médicaux (ANSM).
   Usage : node scripts/build-ansm.js <dossier>
   Le fichier existant (publication précédente) est complété : les flux de l'ANSM ne donnent que le jour même. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ansm = require('./ansm.js');

const out = path.resolve(process.argv[2] || '_site');
const file = path.join(out, 'ansm', 'rappels.json');
const UA = 'LotCheck (+https://github.com/sairus95/alerte-panier)';

async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { accept: /\/rss\//.test(url) ? 'application/rss+xml, application/xml' : 'text/html,application/xhtml+xml', 'user-agent': UA, 'accept-language': 'fr-FR,fr' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.text();
      if ((r.status === 429 || r.status >= 500) && i < 2) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
      throw new Error('HTTP ' + r.status);
    } catch (e) {
      if (i < 2 && !/^HTTP/.test(e.message)) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
      throw e;
    }
  }
}

let prev = null;
try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* premier relevé */ }
ansm.build(get, prev, { log: (m) => console.warn('::warning::' + m), info: (m) => console.log(m), pause: () => new Promise((s) => setTimeout(s, 1200)) }).then((data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
  console.log('ANSM : ' + data.added + ' rappel(s) relevé(s) (flux du jour et ' + data.listPages + ' page(s) de la liste), ' + data.count + ' dans l’historique (depuis le ' + data.since + ')' + (data.fresh ? '' : ' — flux injoignables, historique conservé'));
}).catch((e) => { console.error('ANSM indisponible : ' + e.message); process.exit(1); });
