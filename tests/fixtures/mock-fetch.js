// Préchargé par tests/build-eu.test.js (node -r) : remplace fetch, sans réseau.
// MOCK_SG=ok|ko (Safety Gate), MOCK_RASFF=ok|ko, MOCK_ANSM=<fichier XML>|ko.
'use strict';
const fs = require('fs');
const path = require('path');
const FX = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const day = (n) => { const d = new Date(Date.now() - n * 86400000); return String(d.getDate()).padStart(2, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear() + ' 10:00:00'; };
const resp = (status, text) => ({ ok: status === 200, status, text: async () => text, json: async () => JSON.parse(text) });
globalThis.fetch = async (url, init) => {
  if (/rasff-window/.test(url)) {
    if (process.env.MOCK_RASFF === 'ko') return resp(503, '');
    const page = JSON.parse(init.body).parameters.pageNumber;
    const list = page > 1 ? [] : [{ notifId: 900001, reference: '2026.9001', ecValidationDate: day(2), subject: 'Listeria monocytogenes in raw milk cheese from France',
      notifyingCountry: { isoCode: 'FR' }, originCountries: [{ isoCode: 'FR' }], productType: { description: 'food' },
      productCategory: { description: 'milk and milk products' }, notificationClassification: { description: 'alert notification' }, riskDecision: { description: 'serious' } }];
    return resp(200, JSON.stringify({ notifications: list, totalPages: 1 }));
  }
  if (/ansm\.sante\.fr\/rss/.test(url)) {
    if (process.env.MOCK_ANSM === 'ko') return resp(503, '');
    const kind = /dispositifs_medicaux_de_diagnostic/.test(url) ? 'dmdiv' : /dispositifs_medicaux/.test(url) ? 'dm' : /medicaments/.test(url) ? 'med' : 'actu';
    const f = path.join(__dirname, 'ansm-' + kind + '.xml');
    return resp(200, fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '<?xml version="1.0"?><rss version="2.0"><channel><title>ANSM</title></channel></rss>');
  }
  if (/safety-gate-alerts/.test(url)) {
    if (process.env.MOCK_SG === 'ko') return resp(503, '');
    if (/language=fr/.test(url)) return resp(404, '');
    return resp(200, /list\/xml/.test(url) ? FX('safety-gate-list-en.xml') : FX('safety-gate-2026-43-en.xml'));
  }
  return resp(404, '');
};
