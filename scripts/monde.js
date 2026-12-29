/* Rappels officiels hors Union européenne, au format compact de l'application (onglet « Monde »).
   Seulement des données ouvertes publiées par les autorités, réutilisables avec mention de la source :
   - Canada : Rappels et avis de sécurité (Santé Canada, ACIA, Transports Canada), jeu de données ouvert en
     français, Licence du gouvernement ouvert – Canada ;
   - États-Unis : FDA (openFDA, rapports de rappel des aliments et des médicaments, domaine public) et CPSC
     (produits de consommation, API Recalls, domaine public) ;
   - Royaume-Uni : Food Standards Agency (alertes alimentaires et allergènes, Open Government Licence v3) ;
   - Australie : FSANZ (rappels alimentaires, pages des rappels), Creative Commons Attribution 4.0 ;
   - Nouvelle-Zélande : MPI / New Zealand Food Safety (rappels alimentaires, pages des rappels), CC BY 4.0.
   Ces deux dernières sources n'ont pas d'API : on lit leurs pages publiques (sans contourner aucune protection),
   on garde d'un jour à l'autre les rappels déjà lus et on ne télécharge que les nouveaux.
   Suisse (Recallswiss), Belgique (AFSCA) et OCDE (GlobalRecalls) n'offrent pas d'accès ouvert aux données :
   l'application renvoie vers leurs sites (LIENS). Même chose pour l'ACCC (Product Safety Australia, rappels de produits
   non alimentaires, CC BY 4.0) : son site refuse les serveurs de GitHub (HTTP 403 au premier essai du 14/12/2026) ; ne
   pas contourner ce refus. Le lecteur de son flux RSS (fetchAccc) est gardé et testé, hors de FETCHERS.
   1.25.0, liens aussi : Italie (CC BY 4.0, mais d'après d'autres projets le site refuse les programmes qui se présentent
   comme tels) et FSIS (États-Unis, même refus signalé) : ne pas se faire passer pour un navigateur ; Allemagne (reprise partielle ou mêlée à d'autres sources
   interdite) ; Luxembourg et Irlande (pas de jeu de données ni de licence de réutilisation trouvés pour les rappels).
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
    portail: 'https://www.food.gov.uk/news-alerts/search/alerts' },
  'au-fsanz': { pays: 'AU', nom: 'Australie', autorite: 'FSANZ (Food Standards Australia New Zealand)', licence: 'CC BY 4.0 — Food Standards Australia New Zealand',
    portail: 'https://www.foodstandards.gov.au/food-recalls/alerts' },
  nz: { pays: 'NZ', nom: 'Nouvelle-Zélande', autorite: 'New Zealand Food Safety (MPI)', licence: 'CC BY 4.0 — Source : Ministry for Primary Industries',
    portail: 'https://www.mpi.govt.nz/food-safety-home/food-recalls-and-complaints/recalled-food-products' }
};
// Sources sans données ouvertes : lien vers le site officiel seulement.
const LIENS = [
  { pays: 'CH', nom: 'Suisse', autorite: 'Recallswiss (OSAV, BFC, SECO…)', u: 'https://www.recallswiss.admin.ch/' },
  { pays: 'BE', nom: 'Belgique', autorite: 'AFSCA — rappels de produits', u: 'https://favv-afsca.be/fr/produits' },
  { pays: 'IT', nom: 'Italie', autorite: 'Ministero della Salute — rappels d’aliments', u: 'https://www.salute.gov.it/new/it/avvisi/avvisi-e-richiami-di-prodotti-alimentari/' },
  { pays: 'LU', nom: 'Luxembourg', autorite: 'ALVA — sécurité alimentaire', u: 'https://securite-alimentaire.public.lu/' },
  { pays: 'DE', nom: 'Allemagne', autorite: 'lebensmittelwarnung.de (BVL et Länder)', u: 'https://www.lebensmittelwarnung.de/' },
  { pays: 'IE', nom: 'Irlande', autorite: 'Food Safety Authority of Ireland', u: 'https://www.fsai.ie/news-and-alerts/food-alerts' },
  { pays: 'US', nom: 'États-Unis (viandes, volailles, œufs)', autorite: 'USDA — FSIS', u: 'https://www.fsis.usda.gov/recalls' },
  { pays: 'AU', nom: 'Australie (produits non alimentaires)', autorite: 'ACCC — Product Safety Australia', u: 'https://www.productsafety.gov.au/recalls' },
  { pays: 'MONDE', nom: 'Monde', autorite: 'OCDE — portail GlobalRecalls', u: 'https://globalrecalls.oecd.org/' }
];
const URLS = {
  caFr: 'https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/SCRSAMDonneesOuvertes.json',
  caEn: 'https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/HCRSAMOpenData.json',
  fda: (kind, from, to, skip) => 'https://api.fda.gov/' + kind + '/enforcement.json?search=report_date:[' + from + '+TO+' + to + ']&sort=report_date:desc&limit=1000&skip=' + skip,
  cpsc: (from) => 'https://www.saferproducts.gov/RestWebServices/Recall?format=json&RecallDateStart=' + from,
  fsa: (from) => 'https://data.food.gov.uk/food-alerts/id?since=' + from + 'T00:00:00Z&_limit=1000',
  fsaItem: (notation) => 'https://data.food.gov.uk/food-alerts/id/' + encodeURIComponent(notation),
  fsanzList: (page) => 'https://www.foodstandards.gov.au/food-recalls/recall-alert' + (page ? '?page=' + page : ''),
  fsanzBase: 'https://www.foodstandards.gov.au',
  accc: (page) => 'https://www.productsafety.gov.au/rss/recalls.xml' + (page ? '?page=' + page : ''),
  nzList: 'https://www.mpi.govt.nz/food-safety-home/food-recalls-and-complaints/recalled-food-products',
  nzBase: 'https://www.mpi.govt.nz'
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
/* 1.19.0 : le jeu ouvert du Canada n'a pas de champ « marque » ; elle figure presque toujours dans le titre
   (« Rappel de fromage … de marque La Leyenda en raison de … », « … brand … recalled due to … »). */
function brandOfTitle(t) {
  t = String(t || '');
  let m = /\bde (?:la |les )?marques?\s+(.+?)(?:\s+(?:en raison|à cause|pour cause|parce|car|vendus?|vendues?|rappel(?:é|e|és|ées)?|pourrai(?:en)?t)\b|[,;:(]|$)/i.exec(t);
  if (!m) m = /^(.{2,40}?)\s+brand(?:ed)?\b/i.exec(t.replace(/^(?:recall of\s+)?(?:certain|some)?\s*/i, ''));
  if (!m) m = /\bbrand(?:ed)?\s+(.+?)(?:\s+(?:recalled|due to|because|sold|may)\b|[,;:(]|$)/i.exec(t);
  const b = m ? m[1].replace(/\s+(?:et|and)\s+/gi, ', ').trim() : '';
  return b.length >= 2 && b.length <= 60 ? b : '';
}
function compactCanada(o, lang) {
  const id = String(pick(o, ['NID', 'id']));
  const u = String(pick(o, ['URL', 'lien']));
  return {
    id: 'CA-' + id, src: 'ca', pays: 'CA', lang,
    d: day(pick(o, ['Last updated', 'Dernière mise à jour', 'Date de mise à jour', 'Mise à jour'])),
    t: clip(pick(o, ['Title', 'Titre']), 200), p: clip(pick(o, ['Product', 'Produit', 'Produits']), 200),
    b: clip(brandOfTitle(pick(o, ['Title', 'Titre'])), 80), r: clip(pick(o, ['Issue', 'Problème', 'Enjeu']), 160),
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
    lot: clip(o.code_info, 240), act: '', st: o.status || '', n: String(n), sold: clip(o.distribution_pattern, 160),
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
    b: clip([].concat(o.Manufacturers || [], o.Importers || [], o.Distributors || []).map((x) => x.Name).filter(Boolean)[0] ||
      (/^(.{2,60}?)\s+recalls?\b/i.exec(o.Title || '') || [])[1], 80),
    r: clip((o.Hazards || []).map((h) => h.Name).join(' '), 300),
    cat: clip((o.Products || []).map((p) => p.Type || p.CategoryID).filter(Boolean)[0] || 'Produit de consommation', 80), cl: '',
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
function fsaLots(o) {
  const lots = [];
  (o.productDetails || []).forEach((p) => {
    [].concat(p.batchDescription || []).forEach((bd) => {
      bd = bd || {};
      const s = [bd.batchCode || bd.lotNumber, bd.bestBeforeDescription ? (/^\s*(?:best|use)\b/i.test(bd.bestBeforeDescription) ? '' : 'best before ') + bd.bestBeforeDescription :
        bd.useByDescription ? (/^\s*(?:best|use)\b/i.test(bd.useByDescription) ? '' : 'use by ') + bd.useByDescription : bd.bestBeforeDate || bd.useByDate].filter(Boolean).join(' ');
      if (s && lots.indexOf(s) < 0) lots.push(s);
    });
  });
  return lots;
}
function compactFsa(o) {
  // La liste donne des adresses (« …/def/PRIN »), la fiche détaillée des objets ({ "@id": … }) : les deux sont lus.
  const types = [].concat(o.type || []).map((x) => (x && typeof x === 'object' ? x['@id'] || x.notation || x.label || '' : String(x)));
  const kind = ['AA', 'PRIN', 'FAFA'].find((k) => types.some((t) => t === k || t.endsWith('/' + k) || t.endsWith('#' + k)));
  const prods = (o.productDetails || []).map((p) => [p.productName, p.packSizeDescription].filter(Boolean).join(' ')).filter(Boolean);
  const allerg = [];
  (o.problem || []).forEach((p) => [].concat(p.allergen || []).forEach((a) => { const l = a && (a.label || a.notation); if (l && allerg.indexOf(l) < 0) allerg.push(l); }));
  const lots = fsaLots(o);
  const u = o.alertURL || '';
  return {
    id: 'UK-' + (o.notation || ''), src: 'uk', pays: 'GB', lang: 'en',
    d: day(o.created || o.modified), t: clip(o.title || o.shortTitle, 200), p: clip(prods.join(', '), 200),
    b: clip(o.reportingBusiness && o.reportingBusiness.commonName, 80),
    r: clip((o.problem || []).map((p) => p.riskStatement).filter(Boolean).join(' '), 300),
    cat: kind ? FSA_TYPES[kind] : 'Alerte alimentaire', cl: kind || '', al: allerg.slice(0, 6),
    g: codesIn([o.description, o.consumerAdvice].join(' ')), lot: clip(lots.join(' ; '), 200),
    act: clip(o.consumerAdvice, 300), sold: clip(o.actionTaken, 160), mod: o.modified || o.created || '',
    u: /^https:\/\//.test(u) ? u : SOURCES.uk.portail
  };
}
/* 1.19.0 : la liste de la FSA ne donne ni lot, ni date limite, ni consigne. La fiche de chaque alerte
   (/food-alerts/id/<numéro>) les donne : lue une fois, puis reprise du fichier de la veille tant qu'elle ne change pas. */
async function fetchFsa(getJSON, opts, prev) {
  const j = await getJSON(URLS.fsa(iso(since(opts.now, opts.months))));
  if (!j || !Array.isArray(j.items)) throw new Error('FSA : réponse inattendue');
  const known = new Map((prev || []).filter((a) => a.x).map((a) => [a.id, a]));
  const out = []; let fetched = 0, failed = 0;
  for (const o of j.items) {
    let a = compactFsa(o);
    if (a.id === 'UK-' || !a.t || !a.d) continue;
    const old = known.get(a.id);
    if (old && old.mod === a.mod) a = old;
    else if (fetched < (opts.fsaMax || 200)) {
      try {
        const d = await getJSON(URLS.fsaItem(o.notation));
        const item = d && (Array.isArray(d.items) ? d.items[0] : d.items);
        if (item) { a = Object.assign(compactFsa(Object.assign({}, o, item)), { x: 1 }); fetched++; }
        await pause(opts.pauseMs != null ? opts.pauseMs : 200);
      } catch (e) { failed++; }
    }
    out.push(a);
  }
  if (failed) opts.log('FSA : ' + failed + ' fiche(s) détaillée(s) illisible(s), essai au prochain passage.');
  return out;
}

/* ---------- Pages HTML et flux RSS (Australie, Nouvelle-Zélande) ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', eacute: 'é', egrave: 'è', deg: '°', reg: '®', trade: '™', copy: '©', bull: '•', middot: '·' };
function decode(s) {
  return String(s == null ? '' : s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n ? String.fromCodePoint(n) : ''; }
    return ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m;
  });
}
// HTML → lignes de texte (une par bloc : titre, paragraphe, élément de liste, cellule).
function htmlLines(html) {
  const t = String(html || '')
    .replace(/<(script|style|noscript|svg|nav|header|footer)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|dt|dd|dl|tr|td|th|table|section|article|summary|details|figcaption|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decode(t).split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).filter(Boolean);
}
const htmlText = (html) => htmlLines(html).join(' ');
// Rubriques d'une page : une ligne qui EST un intitulé connu (éventuellement suivi de « : » et d'une valeur)
// ouvre la rubrique ; les lignes suivantes s'y ajoutent jusqu'à l'intitulé suivant.
function sections(lines, labels) {
  const out = {}; let cur = null;
  lines.forEach((l) => {
    for (const k of Object.keys(labels)) {
      const m = labels[k].exec(l);
      const after = m ? l.slice(m[0].length) : '';
      // Intitulé : la ligne entière, « Intitulé : valeur », ou une ligne courte sans point final (« What to do if you bought the products »).
      if (m && (!after || /^\s*:/.test(after) || (l.length <= 70 && !/[.!:;,]$/.test(l) && !/:/.test(after)))) {
        cur = k; const rest = /^\s*:/.test(after) ? after.replace(/^\s*:\s*/, '') : '';
        if (k[0] !== '_' && out[k] == null) out[k] = rest ? [rest] : [];
        else if (k[0] === '_') cur = null;
        return;
      }
    }
    if (cur && out[cur]) out[cur].push(l);
  });
  const res = {};
  Object.keys(out).forEach((k) => { res[k] = out[k].join(' ').trim(); });
  return res;
}
function meta(html, names) {
  for (const n of names) {
    const re1 = new RegExp('<meta[^>]+(?:property|name|itemprop)=["\']' + n + '["\'][^>]*content=["\']([^"\']*)["\']', 'i');
    const re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name|itemprop)=["\']' + n + '["\']', 'i');
    const m = re1.exec(html) || re2.exec(html);
    if (m && m[1].trim()) return decode(m[1]).trim();
  }
  return '';
}
const MOIS_EN = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
function dayText(s) { // « 25 November 2026 », « 02.12.26 », « Wed, 10 Dec 2026 10:00:00 +1100 », ISO
  s = String(s || '');
  let m = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = /\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?\s+(20\d\d)\b/i.exec(s);
  if (m) {
    const k = Object.keys(MOIS_EN).find((x) => x.startsWith(m[2].toLowerCase().slice(0, 3)));
    return m[3] + '-' + String(MOIS_EN[k]).padStart(2, '0') + '-' + m[1].padStart(2, '0');
  }
  m = /\b(\d{2})\.(\d{2})\.(\d{2})\b/.exec(s);
  if (m) return '20' + m[3] + '-' + m[2] + '-' + m[1];
  return '';
}
function tag(x, name) {
  const m = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i').exec(x);
  if (!m) return '';
  return m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim();
}
function rssItems(xml) {
  return String(xml || '').split(/<item[\s>]/i).slice(1).map((x) => {
    const cats = []; x.replace(/<category[^>]*>([\s\S]*?)<\/category>/gi, (m, c) => { c = decode(c.replace(/<!\[CDATA\[|\]\]>/g, '')).trim(); if (c) cats.push(c); return m; });
    return { title: decode(tag(x, 'title')), link: decode(tag(x, 'link')).trim(), guid: decode(tag(x, 'guid')).trim(), pubDate: tag(x, 'pubDate'),
      creator: decode(tag(x, 'dc:creator')), description: decode(tag(x, 'description')), cats };
  });
}
// Page de protection anti-robots : ne jamais la contourner (règle du projet).
function blockedPage(html) {
  return /captcha|access denied|request blocked|are you a robot|cf-chl|challenge-platform|incapsula|akamai.*reference|unusual traffic/i.test(String(html || '').slice(0, 20000));
}
const slugOf = (u) => String(u || '').replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Liens d'une page de liste, dans l'ordre (les plus récents d'abord), sans doublon.
function linksIn(html, re, base) {
  const out = [];
  String(html || '').replace(re, (m, href) => {
    const u = href.startsWith('http') ? href : base + href;
    const clean = u.replace(/[?#].*$/, '').replace(/\/+$/, '');
    if (out.indexOf(clean) < 0) out.push(clean);
    return m;
  });
  return out;
}

/* ---------- Australie : FSANZ (aliments) ---------- */
const FSANZ_LABELS = {
  sum: /^recall summary/i, p: /^product(?:\(s\))?(?: name)?/i, b: /^(?:business|recalling (?:firm|business)|supplier)/i,
  sold: /^distributed in/i, cl: /^recall reason/i, lot: /^date marking(?:\(s\)|s)?/i, pb: /^problem/i,
  hz: /^food safety hazard/i, act: /^what to do/i, _fin: /^(?:(?:for )?further information(?: please contact)?|recall notice|related(?: links)?|share this|subscribe|file$)/i
};
function compactFsanzPage(html, url) {
  const lines = htmlLines(html), f = sections(lines, FSANZ_LABELS), text = lines.join(' ');
  const pub = meta(html, ['article:published_time', 'dcterms.date', 'dcterms.created']) || (/recall published\s+([^.\n]{6,30})/i.exec(text) || [])[1];
  const title = meta(html, ['og:title']) || (/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html) || [])[1] || '';
  return {
    id: 'AU-FSANZ-' + slugOf(url), src: 'au-fsanz', pays: 'AU', lang: 'en',
    d: dayText(pub), t: clip(htmlText(title).replace(/\s*\|\s*Food Standards.*$/i, '').replace(/^food recall:\s*/i, ''), 200), p: clip(f.p, 200), b: clip(f.b, 80),
    r: clip([f.pb, f.hz].filter(Boolean).join(' — ') || f.sum, 300), cat: 'Alimentation', cl: clip(f.cl, 40),
    g: codesIn(text), lot: clip(f.lot, 200), act: clip(f.act, 300), sold: clip(f.sold, 160), u: url
  };
}
async function fetchFsanz(getJSON, opts, prev) {
  if (!opts.getText) throw new Error('lecture des pages indisponible');
  const min = iso(since(opts.now, opts.months)), known = new Map(prev.map((a) => [a.u, a])), out = [];
  let fetched = 0, stop = false, seen = 0;
  for (let page = 0; page < (opts.fsanzPages || 12) && !stop; page++) {
    const html = await opts.getText(URLS.fsanzList(page));
    const links = linksIn(html, /href=["']((?:https:\/\/www\.foodstandards\.gov\.au)?\/food-recalls\/recall-alert\/[a-z0-9][a-z0-9-]*)["']/gi, URLS.fsanzBase);
    if (!links.length) {
      if (blockedPage(html)) throw new Error('FSANZ : page de protection (non contournée)');
      if (page === 0) throw new Error('FSANZ : aucune fiche dans la liste'); break;
    }
    for (const u of links) {
      seen++;
      let a = known.get(u);
      if (!a) {
        if (fetched >= (opts.pageMax || 80)) { stop = true; break; }
        await pause(opts.pauseMs != null ? opts.pauseMs : 300);
        try { a = compactFsanzPage(await opts.getText(u), u); fetched++; }
        catch (e) { opts.log('FSANZ : page illisible ' + u + ' (' + e.message + ')'); continue; }
      }
      if (a.d && a.d < min) { stop = true; break; } // liste du plus récent au plus ancien
      if (a.d && a.t) out.push(a);
    }
  }
  if (!seen) throw new Error('FSANZ : liste vide');
  return out;
}

/* ---------- Australie : ACCC / Product Safety Australia (produits de consommation) ---------- */
const ACCC_LABELS = {
  p: /^(?:product description|description)/i, id: /^(?:product identifiers?|identifying features|identification|batch(?: number)?s?|model(?: number)?s?)/i,
  pb: /^(?:what are the defects\??|defect|reason(?: for (?:the )?recall)?|what is the (?:defect|problem)\??)/i,
  hz: /^(?:what are the hazards\??|hazards?)/i, act: /^(?:what should consumers do\??|what consumers should do|consumers should)/i,
  sold: /^(?:traders who sold this product|where (?:the )?products? (?:was|were) sold|where sold|retailers?)/i,
  dates: /^dates? available for sale/i, b: /^(?:supplier|recalling (?:firm|company))/i,
  _fin: /^(?:contact|for more information|supplier contact|images?|product (?:image|photo)s?|published)/i
};
function compactAccc(it) {
  const lines = htmlLines(it.description), f = sections(lines, ACCC_LABELS), text = lines.join(' ');
  const parts = it.title.split(/\s+[—–-]\s+/);
  const firm = f.b || (parts.length > 1 ? parts[0] : '') || it.creator;
  const key = (/(\d{4,})/.exec(it.guid) || [])[1] || slugOf(it.link || it.guid);
  const u = /^https:\/\//.test(it.link) ? it.link : ACCC_SOURCE.portail;
  return {
    id: 'AU-ACCC-' + key, src: 'au-accc', pays: 'AU', lang: 'en',
    d: dayText(it.pubDate) || dayText((/published[:\s]+([^|]{6,30})/i.exec(text) || [])[1]),
    t: clip(it.title, 200), p: clip(f.p, 200), b: clip(firm, 80),
    r: clip([f.pb, f.hz].filter(Boolean).join(' — ') || (f.p ? '' : text), 300),
    cat: clip(it.cats[0] || 'Produit de consommation', 80), cl: '',
    g: codesIn(text), lot: clip(f.id, 200), act: clip(f.act, 300), sold: clip(f.sold, 160), u
  };
}
async function fetchAccc(getJSON, opts, prev) {
  if (!opts.getText) throw new Error('lecture des pages indisponible');
  const min = iso(since(opts.now, opts.months)), got = new Map();
  for (let page = 0; page < (opts.acccPages || 40); page++) {
    const items = rssItems(await opts.getText(URLS.accc(page)));
    if (!items.length) { if (page === 0) throw new Error('ACCC : flux vide'); break; }
    let fresh = 0, old = 0;
    items.forEach((it) => {
      const a = compactAccc(it);
      if (!a.d || !a.t) return;
      if (a.d < min) { old++; return; }
      if (!got.has(a.id)) { got.set(a.id, a); fresh++; }
    });
    if (!fresh || old) break; // page ignorée par le serveur (même contenu) ou 12 mois atteints
    await pause(opts.pauseMs != null ? opts.pauseMs : 300);
  }
  // Le flux ne garde que les derniers rappels : on ajoute ceux déjà lus les jours précédents.
  prev.forEach((a) => { if (!got.has(a.id) && a.d >= min) got.set(a.id, a); });
  return Array.from(got.values());
}

/* ---------- Nouvelle-Zélande : MPI / New Zealand Food Safety (aliments) ---------- */
const NZ_LABELS = {
  p: /^(?:product information|products? details?|product identification|the products?)/i,
  sold: /^where the products? (?:was|were|is|are) sold/i, act: /^what to do if you (?:bought|purchased|have)/i,
  look: /^what the products? looks? like/i,
  _fin: /^(?:what to do if you sold|who to contact|subscribe to food recalls|information on |related|last reviewed|was this page helpful)/i
};
function compactNzPage(html, url) {
  const lines = htmlLines(html), f = sections(lines, NZ_LABELS), text = lines.join(' ');
  const desc = meta(html, ['description', 'og:description']);
  const pub = meta(html, ['published_at', 'meta-published_at', 'article:published_time', 'dcterms.date']) || dayText(desc) ||
    (/last reviewed:?\s*([0-9.]{8})/i.exec(text) || [])[1] || '';
  const title = meta(html, ['og:title']) || (/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html) || [])[1] || '';
  const lot = (f.p || '').split(/(?<=[.;])\s+/).filter((x) => /batch|best before|use by|date mark|lot\b|BB\b/i.test(x)).join(' ');
  const t = htmlText(title).replace(/\s*\|\s*(?:NZ Government|MPI).*$/i, '');
  return {
    id: 'NZ-' + slugOf(url), src: 'nz', pays: 'NZ', lang: 'en',
    d: dayText(pub), t: clip(t, 200), p: clip(f.p, 200), b: '',
    r: clip(desc || (/recalled (?:due to|as|because)\s+(.+)$/i.exec(t) || [])[1], 300), cat: 'Alimentation', cl: '',
    g: codesIn(text), lot: clip(lot, 200), act: clip(f.act, 300), sold: clip(f.sold, 160), u: url
  };
}
async function fetchNz(getJSON, opts, prev) {
  if (!opts.getText) throw new Error('lecture des pages indisponible');
  const min = iso(since(opts.now, opts.months)), known = new Map(prev.map((a) => [a.u, a])), out = [];
  // 1.19.0 : la liste a été vide une fois (14/12/2026 au soir) après deux lectures réussies : nouvel essai
  // après une pause, et diagnostic dans le journal. Une page de protection (CAPTCHA, « access denied ») n'est
  // jamais contournée : on garde alors les données de la veille.
  const NZ_RE = /href=["']((?:https?:\/\/(?:www\.)?mpi\.govt\.nz)?\/food-safety(?:-home)?\/food-recalls(?:-and-complaints)?\/recalled-food-products\/[a-z0-9][a-z0-9-]*\/?)["']/gi;
  let html = '', links = [];
  for (let i = 0; i < 3 && !links.length; i++) {
    if (i) await pause(opts.retryMs != null ? opts.retryMs : 20000);
    html = await opts.getText(URLS.nzList);
    links = linksIn(html, NZ_RE, URLS.nzBase).map((u) => u.replace(/^https?:\/\/mpi\.govt\.nz/, URLS.nzBase));
    if (!links.length && blockedPage(html)) throw new Error('MPI : page de protection (non contournée)');
  }
  if (!links.length) throw new Error('MPI : aucune fiche dans la liste (' + html.length + ' caractères, titre « ' + clip(htmlText((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || ''), 80) + ' »)');
  let fetched = 0;
  for (const u of links) {
    let a = known.get(u);
    if (!a) {
      if (fetched >= (opts.pageMax || 80)) break;
      await pause(opts.pauseMs != null ? opts.pauseMs : 300);
      try { a = compactNzPage(await opts.getText(u), u); fetched++; }
      catch (e) { opts.log('MPI : page illisible ' + u + ' (' + e.message + ')'); continue; }
    }
    if (a.d && a.d < min) break; // liste du plus récent au plus ancien
    if (a.d && a.t) out.push(a);
  }
  return out;
}

const FETCHERS = { ca: fetchCanada, 'us-fda': fetchFda, 'us-cpsc': fetchCpsc, uk: fetchFsa, 'au-fsanz': fetchFsanz, nz: fetchNz };
// ACCC : prêt mais désactivé (voir en tête). Ses rappels portent src « au-accc » si on le réactive un jour avec son accord.
const ACCC_SOURCE = { pays: 'AU', nom: 'Australie', autorite: 'ACCC — Product Safety Australia', licence: 'CC BY 4.0 — Source : ACCC © Commonwealth of Australia',
  portail: 'https://www.productsafety.gov.au/recalls' };

/* Construit le fichier à partir du précédent : une source injoignable garde ses données de la veille.
   Échoue seulement si aucune source n'a de données. */
async function build(getJSON, prev, opts) {
  opts = Object.assign({ now: Date.now(), months: MONTHS, log: () => {} }, opts || {});
  const prevOf = (src) => ((prev && prev.alerts) || []).filter((a) => a.src === src);
  const all = [], sources = {};
  for (const src of Object.keys(FETCHERS)) {
    try {
      const list = await FETCHERS[src](getJSON, opts, prevOf(src));
      const seen = new Set();
      const uniq = list.filter((a) => !seen.has(a.id) && seen.add(a.id));
      uniq.forEach((a) => all.push(a));
      sources[src] = Object.assign({ count: uniq.length, fresh: true, at: new Date(opts.now).toISOString() }, SOURCES[src]);
    } catch (e) {
      const old = prevOf(src);
      opts.log('::warning::' + SOURCES[src].autorite + ' indisponible (' + e.message + ') : ' + (old.length ? 'données de la veille conservées.' : 'aucune donnée.'));
      old.forEach((a) => all.push(a));
      const was = prev && prev.sources && prev.sources[src]; // date du dernier relevé réussi
      sources[src] = Object.assign({ count: old.length, fresh: false, at: (was && (was.at || (was.fresh && prev.generated))) || '' }, SOURCES[src]);
    }
  }
  if (!all.length) throw new Error('aucune donnée (ni aujourd’hui ni la veille)');
  const min = iso(since(opts.now, opts.months));
  const alerts = all.filter((a) => a.d >= min).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  return { v: 1, generated: new Date(opts.now).toISOString(), months: opts.months, sources, liens: LIENS, count: alerts.length, alerts };
}

module.exports = { MONTHS, SOURCES, LIENS, URLS, build, validGTIN, codesIn, pick, day, clip, compactCanada, compactFda, compactCpsc, compactFsa, brandOfTitle, blockedPage, fetchFsa,
  decode, htmlLines, sections, meta, dayText, rssItems, compactFsanzPage, compactAccc, compactNzPage, fetchAccc, ACCC_SOURCE };
