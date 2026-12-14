/* Rappels officiels hors Union européenne, au format compact de l'application (onglet « Monde »).
   Seulement des données ouvertes publiées par les autorités, réutilisables avec mention de la source :
   - Canada : Rappels et avis de sécurité (Santé Canada, ACIA, Transports Canada), jeu de données ouvert en
     français, Licence du gouvernement ouvert – Canada ;
   - États-Unis : FDA (openFDA, rapports de rappel des aliments et des médicaments, domaine public) et CPSC
     (produits de consommation, API Recalls, domaine public) ;
   - Royaume-Uni : Food Standards Agency (alertes alimentaires et allergènes, Open Government Licence v3).
   Suisse (Recallswiss), Belgique (AFSCA) et OCDE (GlobalRecalls) n'offrent pas d'accès ouvert aux données :
   l'application renvoie vers leurs sites (LIENS).
   Chaque alerte : { id, src, pays, d (date AAAA-MM-JJ), t (titre), p (produit), b (marque ou entreprise),
   r (motif), cat, cl (classe), g ([codes-barres]), lot, act (que faire), u (lien officiel), lang }. */
'use strict';

const MONTHS = 12;
const SOURCES = {
  ca: { pays: 'CA', nom: 'Canada', autorite: 'Rappels et avis de sécurité — gouvernement du Canada', licence: 'Licence du gouvernement ouvert – Canada',
    portail: 'https://recalls-rappels.canada.ca/fr' },
  'us-fda': { pays: 'US', nom: 'États-Unis', autorite: 'FDA (Food and Drug Administration)', licence: 'Domaine public (openFDA)',
    portail: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts' },
  'us-cpsc': { pays: 'US', nom: 'États-Unis', autorite: 'CPSC (Consumer Product Safety Commission)', licence: 'Domaine public',
    portail: 'https://www.cpsc.gov/Recalls' },
  uk: { pays: 'GB', nom: 'Royaume-Uni', autorite: 'Food Standards Agency', licence: 'Open Government Licence v3.0',
    portail: 'https://www.food.gov.uk/news-alerts/search/alerts' }
};
// Sources sans données ouvertes : lien vers le site officiel seulement.
const LIENS = [
  { pays: 'CH', nom: 'Suisse', autorite: 'Recallswiss (OSAV, BFC, SECO…)', u: 'https://www.recallswiss.admin.ch/' },
  { pays: 'BE', nom: 'Belgique', autorite: 'AFSCA — rappels de produits', u: 'https://favv-afsca.be/fr/produits' },
  { pays: 'MONDE', nom: 'Monde', autorite: 'OCDE — portail GlobalRecalls', u: 'https://globalrecalls.oecd.org/' }
];
const URLS = {
  caFr: 'https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/SCRSAMDonneesOuvertes.json',
  caEn: 'https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/HCRSAMOpenData.json',
  fda: (kind, from, to, skip) => 'https://api.fda.gov/' + kind + '/enforcement.json?search=report_date:[' + from + '+TO+' + to + ']&sort=report_date:desc&limit=1000&skip=' + skip,
  cpsc: (from) => 'https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=' + from,
  fsa: (from) => 'https://data.food.gov.uk/food-alerts/id?since=' + from + 'T00:00:00Z&_limit=1000'
};

/* ---------- Outils ---------- */
const clip = (s, n) => { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
const iso = (d) => d.toISOString().slice(0, 10);
const since = (now, months) => { const d = new Date(now); d.setUTCMonth(d.getUTCMonth() - months); return d; };
const ymd = (d) => iso(d).replace(/-/g, '');
function day(s) { // « 20261210 », « 2026-12-10T00:00:00 », « 2026-12-10 », secondes Unix
  if (s == null || s === '') return '';
  if (typeof s === 'number' || /^\d{9,10}$/.test(String(s))) return iso(new Date(Number(s) * 1000));
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(s));
  return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
}
function validGTIN(c) {
  c = String(c);
  if (!/^\d{8,14}$/.test(c)) return false;
  const d = c.padStart(14, '0').split('').map(Number), check = d.pop();
  let sum = 0;
  d.reverse().forEach((x, i) => { sum += x * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check;
}
// Codes-barres cités dans un texte (« UPC 0 41220 87654 3 », « UPC No. 632687615989 », « GTIN … ») : seulement
// après UPC / GTIN / EAN / barcode, et avec une clé de contrôle juste. Jamais un numéro de lot.
function codesIn(text) {
  const out = [];
  String(text || '').replace(/\b(?:UPC|GTIN|EAN|bar ?code|code(?:-| )barres?)s?\b[^0-9]{0,20}((?:\d[\d -]{6,20}\d)(?:\s*(?:,|;|and|et|&)\s*\d[\d -]{6,20}\d)*)/gi, (m, list) => {
    list.split(/\s*(?:,|;|and|et|&)\s*/).forEach((c) => {
      const k = c.replace(/[ -]/g, '').replace(/^0+(?=\d{8})/, '');
      if (validGTIN(k) && !/^0+$/.test(k) && out.indexOf(k) < 0) out.push(k);
    });
    return m;
  });
  return out;
}
const nk = (k) => String(k).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// Valeur d'un champ dont le nom peut varier (anglais ou français, accents, espaces).
function pick(o, names) {
  const keys = Object.keys(o || {}), want = names.map(nk);
  for (const w of want) { const k = keys.find((x) => nk(x) === w); if (k != null && o[k] != null && String(o[k]).trim() !== '') return o[k]; }
  return '';
}

/* ---------- Canada ---------- */
function compactCanada(o, lang) {
  const id = String(pick(o, ['NID', 'id']));
  const u = String(pick(o, ['URL', 'lien']));
  return {
    id: 'CA-' + id, src: 'ca', pays: 'CA', lang,
    d: day(pick(o, ['Last updated', 'Dernière mise à jour', 'Date de mise à jour', 'Mise à jour'])),
    t: clip(pick(o, ['Title', 'Titre']), 200), p: clip(pick(o, ['Product', 'Produit', 'Produits']), 200),
    b: '', r: clip(pick(o, ['Issue', 'Problème', 'Enjeu']), 160),
    cat: clip(pick(o, ['Category', 'Catégorie']), 80), org: clip(pick(o, ['Organization', 'Organisation']), 60),
    cl: clip(pick(o, ['Recall class', 'Classe de rappel', 'Catégorie de rappel', 'Type de rappel']), 30),
    act: clip(pick(o, ['What you should do', 'Ce que vous devez faire', 'Ce que vous devriez faire']), 300),
    g: [], lot: '',
    u: /^https:\/\//.test(u) ? u : u ? 'https://recalls-rappels.canada.ca' + (u[0] === '/' ? '' : '/') + u : SOURCES.ca.portail,
    archived: String(pick(o, ['Archived', 'Archivé', 'Archive'])) === '1'
  };
}
async function fetchCanada(getJSON, opts) {
  const from = iso(since(opts.now, opts.months));
  let rows, lang = 'fr';
  try { rows = await getJSON(URLS.caFr); if (!Array.isArray(rows) || !rows.length) throw new Error('jeu français vide'); }
  catch (e) { opts.log('Canada : jeu français indisponible (' + e.message + '), repli sur l’anglais.'); rows = await getJSON(URLS.caEn); lang = 'en'; }
  if (!Array.isArray(rows)) throw new Error('Canada : réponse inattendue');
  return rows.map((o) => compactCanada(o, lang))
    .filter((a) => a.id !== 'CA-' && a.t && !a.archived && a.d >= from)
    .map((a) => { delete a.archived; return a; });
}

/* ---------- États-Unis : FDA (aliments, médicaments) ---------- */
function compactFda(o, kind) {
  const n = o.recall_number || o.event_id || '';
  const prod = o.product_description || '';
  return {
    id: 'US-FDA-' + n, src: 'us-fda', pays: 'US', lang: 'en',
    d: day(o.report_date || o.recall_initiation_date), t: clip(prod, 140), p: prod.length > 140 ? clip(prod, 400) : '',
    b: clip(o.recalling_firm, 80), r: clip(o.reason_for_recall, 300),
    cat: kind === 'drug' ? 'Médicaments' : 'Alimentation', cl: clip(o.classification, 20),
    g: codesIn(prod + ' ' + (o.code_info || '') + ' ' + (o.more_code_info || '')),
    lot: clip(o.code_info, 240), act: '', st: o.status || '', n: String(n),
    u: 'https://www.accessdata.fda.gov/scripts/ires/index.cfm' // Enforcement Report de la FDA : chercher le numéro de rappel (n)
  };
}
async function fetchFda(getJSON, opts) {
  const from = ymd(since(opts.now, opts.months)), to = ymd(new Date(opts.now)), out = [];
  for (const kind of ['food', 'drug']) {
    for (let skip = 0; skip < (opts.fdaMax || 3000); skip += 1000) {
      let j;
      try { j = await getJSON(URLS.fda(kind, from, to, skip)); }
      catch (e) { if (/HTTP 404/.test(e.message)) break; throw e; } // 404 = plus de résultats
      const rows = (j && j.results) || [];
      rows.forEach((o) => out.push(compactFda(o, kind)));
      if (rows.length < 1000) break;
    }
  }
  return out.filter((a) => a.id !== 'US-FDA-' && a.d);
}

/* ---------- États-Unis : CPSC (produits de consommation) ---------- */
function compactCpsc(o) {
  const names = (o.Products || []).map((p) => p.Name).filter(Boolean);
  const upc = [];
  (o.ProductUPCs || []).forEach((x) => { const k = String(x.UPC || '').replace(/\D/g, '').replace(/^0+(?=\d{8})/, ''); if (validGTIN(k) && upc.indexOf(k) < 0) upc.push(k); });
  codesIn(o.Description).forEach((k) => { if (upc.indexOf(k) < 0) upc.push(k); });
  return {
    id: 'US-CPSC-' + (o.RecallNumber || o.RecallID), src: 'us-cpsc', pays: 'US', lang: 'en',
    d: day(o.RecallDate || o.LastPublishDate), t: clip(o.Title, 200), p: clip(names.join(', '), 200),
    b: clip([].concat(o.Manufacturers || [], o.Importers || []).map((x) => x.Name).filter(Boolean)[0], 80),
    r: clip((o.Hazards || []).map((h) => h.Name).join(' '), 300),
    cat: clip((o.Products || []).map((p) => p.Type).filter(Boolean)[0], 80), cl: '',
    g: upc, lot: clip((o.Products || []).map((p) => p.Model).filter(Boolean).join(', '), 160),
    act: clip((o.Remedies || []).map((h) => h.Name).join(' '), 300),
    co: (o.ManufacturerCountries || []).map((c) => c.Country).filter(Boolean).slice(0, 3),
    sold: clip((o.Retailers || []).map((x) => x.Name).join(', '), 160),
    u: /^https?:\/\//.test(o.URL || '') ? String(o.URL).replace(/^http:/, 'https:') : SOURCES['us-cpsc'].portail
  };
}
async function fetchCpsc(getJSON, opts) {
  const rows = await getJSON(URLS.cpsc(iso(since(opts.now, opts.months))));
  if (!Array.isArray(rows)) throw new Error('CPSC : réponse inattendue');
  return rows.map(compactCpsc).filter((a) => a.id !== 'US-CPSC-undefined' && a.t && a.d);
}

/* ---------- Royaume-Uni : Food Standards Agency ---------- */
const FSA_TYPES = { AA: 'Alerte allergène', PRIN: 'Rappel de produit', FAFA: 'Alerte pour action' };
function compactFsa(o) {
  const types = [].concat(o.type || []).map(String);
  const kind = ['AA', 'PRIN', 'FAFA'].find((k) => types.some((t) => t === k || t.endsWith('/' + k) || t.endsWith('#' + k)));
  const prods = (o.productDetails || []).map((p) => p.productName).filter(Boolean);
  const allerg = [];
  (o.problem || []).forEach((p) => [].concat(p.allergen || []).forEach((a) => { const l = a && (a.label || a.notation); if (l && allerg.indexOf(l) < 0) allerg.push(l); }));
  const lots = [];
  (o.productDetails || []).forEach((p) => {
    const bd = [].concat(p.batchDescription || [])[0] || {};
    const s = [bd.batchCode || bd.lotNumber, bd.bestBeforeDescription || bd.useByDescription || bd.bestBeforeDate || bd.useByDate].filter(Boolean).join(' ');
    if (s) lots.push(s);
  });
  const u = o.alertURL || '';
  return {
    id: 'UK-' + (o.notation || ''), src: 'uk', pays: 'GB', lang: 'en',
    d: day(o.created || o.modified), t: clip(o.title || o.shortTitle, 200), p: clip(prods.join(', '), 200),
    b: clip(o.reportingBusiness && o.reportingBusiness.commonName, 80),
    r: clip((o.problem || []).map((p) => p.riskStatement).filter(Boolean).join(' '), 300),
    cat: kind ? FSA_TYPES[kind] : 'Alerte alimentaire', cl: kind || '', al: allerg.slice(0, 6),
    g: [], lot: clip(lots.join(' ; '), 200), act: '',
    u: /^https:\/\//.test(u) ? u : SOURCES.uk.portail
  };
}
async function fetchFsa(getJSON, opts) {
  const j = await getJSON(URLS.fsa(iso(since(opts.now, opts.months))));
  if (!j || !Array.isArray(j.items)) throw new Error('FSA : réponse inattendue');
  return j.items.map(compactFsa).filter((a) => a.id !== 'UK-' && a.t && a.d);
}

const FETCHERS = { ca: fetchCanada, 'us-fda': fetchFda, 'us-cpsc': fetchCpsc, uk: fetchFsa };

/* Construit le fichier à partir du précédent : une source injoignable garde ses données de la veille.
   Échoue seulement si aucune source n'a de données. */
async function build(getJSON, prev, opts) {
  opts = Object.assign({ now: Date.now(), months: MONTHS, log: () => {} }, opts || {});
  const prevOf = (src) => ((prev && prev.alerts) || []).filter((a) => a.src === src);
  const all = [], sources = {};
  for (const src of Object.keys(FETCHERS)) {
    try {
      const list = await FETCHERS[src](getJSON, opts);
      const seen = new Set();
      const uniq = list.filter((a) => !seen.has(a.id) && seen.add(a.id));
      uniq.forEach((a) => all.push(a));
      sources[src] = Object.assign({ count: uniq.length, fresh: true }, SOURCES[src]);
    } catch (e) {
      const old = prevOf(src);
      opts.log('::warning::' + SOURCES[src].autorite + ' indisponible (' + e.message + ') : ' + (old.length ? 'données de la veille conservées.' : 'aucune donnée.'));
      old.forEach((a) => all.push(a));
      sources[src] = Object.assign({ count: old.length, fresh: false }, SOURCES[src]);
    }
  }
  if (!all.length) throw new Error('aucune donnée (ni aujourd’hui ni la veille)');
  const min = iso(since(opts.now, opts.months));
  const alerts = all.filter((a) => a.d >= min).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  return { v: 1, generated: new Date(opts.now).toISOString(), months: opts.months, sources, liens: LIENS, count: alerts.length, alerts };
}

module.exports = { MONTHS, SOURCES, LIENS, URLS, build, validGTIN, codesIn, pick, day, clip, compactCanada, compactFda, compactCpsc, compactFsa };
