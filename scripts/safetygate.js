/* Lecture des rapports hebdomadaires Safety Gate (ex-RAPEX), le système d'alerte rapide de l'Union européenne
   pour les produits non alimentaires dangereux. Données de la Commission européenne, licence CC0 1.0.

   - Liste des rapports : https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/en
   - Un rapport par semaine (publié le vendredi), même structure XML depuis 2005 ; ?language=fr donne les textes
     traduits (catégorie, produit, danger, mesures).
   Format vérifié sur le rapport réel 2026-43 (tests/fixtures). Aucune dépendance : les rapports sont plats,
   une lecture par expressions régulières suffit. */
'use strict';

const LIST_URL = 'https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/en';

function decode(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
}
// Contenu d'un élément : texte (entités décodées) ou CDATA ; '' si vide, absent ou xsi:nil.
function field(xml, tag) {
  const m = new RegExp('<' + tag + '(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</' + tag + '>)').exec(xml);
  if (!m || m[1] == null) return '';
  const v = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (a, c) => '\u0000' + c + '\u0001');
  return v.split(/(\u0000[\s\S]*?\u0001)/).map((p) => (p.charAt(0) === '\u0000' ? p.slice(1, -1) : decode(p)))
    .join('').replace(/\s+/g, ' ').trim();
}
function all(xml, tag) {
  const re = new RegExp('<' + tag + '(?:\\s[^>]*)?>[\\s\\S]*?</' + tag + '>', 'g');
  return xml.match(re) || [];
}
function dmy(s) {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(String(s || '').trim());
  return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : '';
}

function parseList(xml) {
  return all(xml, 'weeklyReport').map((w) => ({
    reference: field(w, 'reference'), date: dmy(field(w, 'publicationDate')),
    year: +field(w, 'year') || 0, week: +field(w, 'week') || 0, url: field(w, 'URL')
  })).filter((w) => /^https:\/\/ec\.europa\.eu\//.test(w.url)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
// Même rapport dans une autre langue.
function inLanguage(url, lang) { return /language=\w+/.test(url) ? url.replace(/language=\w+/, 'language=' + lang) : url + (url.indexOf('?') >= 0 ? '&' : '?') + 'language=' + lang; }

/* ---------- Codes-barres ----------
   Le champ concatène parfois plusieurs codes sans séparateur ; il contient aussi « Unknown », des chaînes GS1
   « (01)… » et des codes préfixés d'une référence. On ne garde que des GTIN à clé de contrôle juste. */
function validGTIN(c) {
  c = String(c);
  if (!/^\d{8,14}$/.test(c)) return false;
  const d = c.padStart(14, '0').split('').map(Number), check = d.pop();
  let sum = 0;
  d.reverse().forEach((x, i) => { sum += x * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check;
}
function splitBarcodes(raw) {
  const out = [];
  const add = (c) => { const k = c.replace(/^0+(?=\d{8})/, ''); if (validGTIN(k) && !/^0+$/.test(k) && out.indexOf(k) < 0) out.push(k); };
  const s = String(raw || '');
  // Chaîne GS1 : (01) suivi du GTIN-14.
  s.replace(/\(01\)\s*(\d{14})/g, (m, g) => { add(g); return m; });
  (s.match(/\d{8,}/g) || []).forEach((run) => {
    if (run.length <= 14) { add(run); return; }
    if (/^01\d{14}/.test(run) && validGTIN(run.slice(2, 16))) { add(run.slice(2, 16)); return; }
    // Codes collés : découpe en morceaux de 13, 12, 14 ou 8 chiffres dont TOUS ont une clé juste.
    for (const n of [13, 12, 14, 8]) {
      if (run.length % n) continue;
      const parts = [];
      for (let i = 0; i < run.length; i += n) parts.push(run.slice(i, i + n));
      if (parts.every(validGTIN)) { parts.forEach(add); return; }
    }
  });
  return out;
}

/* ---------- Traductions (valeurs relevées dans les rapports) ----------
   Le rapport français traduit déjà catégorie, produit et danger ; ces tables garantissent des libellés français
   stables pour les filtres même si le rapport français manque. Valeur inconnue : texte d'origine. */
const CATEGORIES = {
  'toys': 'Jouets', 'cosmetics': 'Cosmétiques', 'electrical appliances and equipment': 'Appareils électriques',
  "childcare articles and children's equipment": 'Puériculture', 'motor vehicles': 'Véhicules à moteur',
  'clothing, textiles and fashion items': 'Vêtements et textiles', 'hobby/sports equipment': 'Loisirs et sport',
  'jewellery': 'Bijoux', 'lighting chains': 'Guirlandes lumineuses', 'lighting equipment': 'Éclairage',
  'pyrotechnic articles': 'Articles pyrotechniques', 'lighters': 'Briquets', 'protective equipment': 'Équipements de protection',
  'machinery': 'Machines', 'kitchen/cooking accessories': 'Cuisine', 'hand tools': 'Outillage', 'decorative articles': 'Décoration',
  'furniture': 'Mobilier', 'chemical products': 'Produits chimiques', 'communication and media equipment': 'Électronique et communication',
  'gadgets': 'Gadgets', 'recreational crafts': 'Bateaux de plaisance', 'food-imitating products': 'Produits imitant des aliments',
  'construction products': 'Produits de construction', 'laser pointers': 'Pointeurs laser', 'gas appliances and components': 'Appareils à gaz',
  'stationery': 'Papeterie', 'measuring instruments': 'Instruments de mesure', 'pressure equipment/vessels': 'Équipements sous pression',
  'hand tools ': 'Outillage', 'other': 'Autres'
};
const RISKS = {
  'chemical': 'Chimique', 'environment': 'Environnement', 'electric shock': 'Choc électrique', 'fire': 'Incendie',
  'injuries': 'Blessures', 'choking': 'Étouffement', 'asphyxiation': 'Asphyxie', 'burns': 'Brûlures', 'cuts': 'Coupures',
  'drowning': 'Noyade', 'strangulation': 'Strangulation', 'entrapment': 'Piégeage', 'damage to hearing': 'Lésions auditives',
  'damage to sight': 'Lésions oculaires', 'suffocation': 'Suffocation', 'microbiological': 'Microbiologique',
  'health risk / other': 'Autre risque pour la santé', 'health risk/other': 'Autre risque pour la santé', 'security': 'Sécurité',
  'energy consumption': 'Consommation d’énergie', 'other': 'Autre'
};
const LEVELS = { 'serious risk': 'Risque grave', 'high risk': 'Risque élevé', 'medium risk': 'Risque moyen', 'low risk': 'Risque faible', 'other risk levels': 'Autre niveau de risque' };
const MEASURES = {
  'recall of the product from end users': 'Rappel auprès des consommateurs',
  'withdrawal of the product from the market': 'Retrait du marché',
  'removal of this product listing by the online marketplace': 'Annonce retirée par la place de marché',
  'import rejected at border': 'Importation refusée à la frontière',
  'stop of sales': 'Arrêt des ventes',
  'ban on the marketing of the product and any accompanying measures': 'Interdiction de mise sur le marché',
  'destruction of the product': 'Destruction du produit', 'destruction of products': 'Destruction du produit',
  'warning consumers of the risks': 'Avertissement des consommateurs',
  'warn the seller that the product is dangerous.': 'Avertissement du vendeur',
  'marking the product with appropriate warnings on the risks': 'Mise en garde ajoutée sur le produit',
  'making the marketing of the product subject to prior conditions': 'Vente soumise à conditions',
  'temporary ban on the supply, the offer to supply or the display of the product': 'Interdiction temporaire de vente',
  'other': 'Autre mesure'
};
const COUNTRIES = {
  'france': 'France', 'germany': 'Allemagne', 'italy': 'Italie', 'spain': 'Espagne', 'portugal': 'Portugal', 'belgium': 'Belgique',
  'netherlands': 'Pays-Bas', 'the netherlands': 'Pays-Bas', 'luxembourg': 'Luxembourg', 'ireland': 'Irlande', 'denmark': 'Danemark',
  'sweden': 'Suède', 'finland': 'Finlande', 'estonia': 'Estonie', 'latvia': 'Lettonie', 'lithuania': 'Lituanie', 'poland': 'Pologne',
  'czechia': 'Tchéquie', 'czech republic': 'Tchéquie', 'slovakia': 'Slovaquie', 'hungary': 'Hongrie', 'austria': 'Autriche',
  'slovenia': 'Slovénie', 'croatia': 'Croatie', 'romania': 'Roumanie', 'bulgaria': 'Bulgarie', 'greece': 'Grèce', 'cyprus': 'Chypre',
  'malta': 'Malte', 'iceland': 'Islande', 'norway': 'Norvège', 'liechtenstein': 'Liechtenstein', 'switzerland': 'Suisse',
  'united kingdom': 'Royaume-Uni', 'united kingdom in respect of northern ireland': 'Royaume-Uni (Irlande du Nord)',
  "people's republic of china": 'Chine', 'china': 'Chine', 'hong kong': 'Hong Kong', 'taiwan': 'Taïwan', 'japan': 'Japon',
  'south korea': 'Corée du Sud', 'india': 'Inde', 'vietnam': 'Viêt Nam', 'viet nam': 'Viêt Nam', 'turkey': 'Turquie', 'türkiye': 'Turquie',
  'ukraine': 'Ukraine', 'united states': 'États-Unis', 'united states of america': 'États-Unis', 'canada': 'Canada',
  'thailand': 'Thaïlande', 'indonesia': 'Indonésie', 'pakistan': 'Pakistan', 'bangladesh': 'Bangladesh', 'unknown': 'Inconnu'
};
const tr = (table, v) => { const k = String(v || '').trim().toLowerCase(); return table[k] || String(v || '').trim(); };
function category(v) {
  const s = String(v || '').trim();
  if (/^other\s*-\s*/i.test(s)) return 'Autres';
  return tr(CATEGORIES, s);
}
/* Mesures : « Type of economic operator taking notified measure(s): …Category of measure(s): …Date of entry into force: … »
   (mesure volontaire) ou « …to whom the measure(s) were ordered: … » (mesure imposée). */
function parseMeasures(raw) {
  const out = [], s = String(raw || '');
  const re = /Type of economic operator (taking notified measure\(s\)|to whom the measure\(s\) were ordered):\s*([\s\S]*?)Category of measure\(s\):\s*([\s\S]*?)(?:Date of entry into force:\s*([^T]*?))?(?=Type of economic operator|$)/g;
  let m;
  while ((m = re.exec(s))) {
    const fr = tr(MEASURES, m[3]);
    if (out.some((x) => x.m === fr)) continue;
    out.push({ m: fr, imposee: /ordered/.test(m[1]), date: dmy(m[4]) });
  }
  if (!out.length && s.trim()) out.push({ m: s.trim().slice(0, 200), imposee: false, date: '' });
  return out;
}
// Vendu en ligne : nom des plateformes seulement (jamais d'identifiant de vendeur).
function platforms(raw) {
  const out = [];
  String(raw || '').replace(/(?:^|\/)\s*([A-Za-z][\w .&-]{1,40}?)\s*\(([^)]*)\)/g, (a, name, inner) => {
    let p = name.trim();
    if (/^other$/i.test(p)) {
      const w = /(shein|temu|aliexpress|wish|kaufland|manomano|cdiscount|amazon|ebay|allegro|joom|zalando|bol\.com|etsy|fruugo|wildberries)/i.exec(inner);
      p = w ? w[1] : '';
    }
    if (p) { p = p.charAt(0).toUpperCase() + p.slice(1).toLowerCase(); if (p === 'Ebay') p = 'eBay'; if (out.indexOf(p) < 0) out.push(p); }
    return a;
  });
  return out;
}
const unknown = (v) => (/^(unknown|n\/a|none|-)$/i.test(String(v || '').trim()) ? '' : String(v || '').trim());
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

function parseReport(xml) {
  const head = xml.slice(0, xml.indexOf('<notifications') > 0 ? xml.indexOf('<notifications') : 2000);
  const date = dmy(field(head, 'report_date'));
  return all(xml, 'notifications').map((n) => ({
    caseNumber: field(n, 'caseNumber'), url: field(n, 'reference'), date: date,
    category: field(n, 'category'), product: field(n, 'product'), brand: field(n, 'brand'), name: field(n, 'name'),
    model: field(n, 'type_numberOfModel'), batch: field(n, 'batchNumber'), barcode: field(n, 'barcode'),
    riskType: field(n, 'riskType'), danger: field(n, 'danger'), measures: field(n, 'measures'),
    recallUrl: field(n, 'URLrecall'), description: field(n, 'description'), notifyingCountry: field(n, 'notifyingCountry'),
    countryOfOrigin: field(n, 'countryOfOrigin'), type: field(n, 'type'), level: field(n, 'level'),
    pictures: all(n, 'picture').map((p) => field(p, 'picture')).filter((u) => /^https:\/\//.test(u)),
    onlineTrader: field(n, 'onlineTrader')
  })).filter((a) => a.caseNumber);
}

/* Alerte compacte pour l'application. en : alerte du rapport anglais (identifiants, valeurs à traduire) ;
   fr : la même alerte dans le rapport français, si disponible (textes traduits). */
function compact(en, fr) {
  fr = fr || {};
  const barcodes = splitBarcodes(en.barcode);
  // Avant 2020, le code-barres était souvent rangé dans le lot ou le modèle ; après, seulement s'il est annoncé.
  if (!barcodes.length) {
    [en.batch, en.model].forEach((v) => {
      if (en.date < '2020-01-01' || /\b(ean|gtin|upc|bar ?code)\b/i.test(v)) (v.match(/\d{12,14}/g) || []).filter(validGTIN).forEach((c) => { if (barcodes.indexOf(c) < 0) barcodes.push(c); });
    });
  }
  const measures = parseMeasures(en.measures);
  const a = {
    id: en.caseNumber, u: /^https:\/\/ec\.europa\.eu\//.test(en.url) ? en.url : '', d: en.date,
    cat: category(en.category), p: fr.product || en.product, b: unknown(en.brand), n: unknown(fr.name || en.name),
    m: unknown(en.model), lot: unknown(en.batch), g: barcodes,
    r: en.riskType ? en.riskType.split(/\s*,\s*/).map((x) => tr(RISKS, x)).filter(Boolean) : [],
    lv: tr(LEVELS, en.level), dg: clip(fr.danger || en.danger, 450), ms: measures.map((x) => x.m),
    imp: measures.some((x) => x.imposee), nc: tr(COUNTRIES, en.notifyingCountry), co: unknown(tr(COUNTRIES, en.countryOfOrigin)),
    img: en.pictures.slice(0, 3), web: platforms(en.onlineTrader), pro: /professional/i.test(en.type) ? 1 : 0
  };
  // Importation refusée à la frontière et rien d'autre : le produit n'a pas atteint le marché.
  if (a.ms.length && a.ms.every((x) => x === 'Importation refusée à la frontière')) a.front = 1;
  if (fr.description || en.description) a.desc = clip(fr.description || en.description, 200);
  if (fr.danger) a.fr = 1;
  Object.keys(a).forEach((k) => { if (a[k] === '' || (Array.isArray(a[k]) && !a[k].length) || a[k] === 0 || a[k] === false) delete a[k]; });
  return a;
}

/* Construit le fichier de l'application à partir des N derniers rapports.
   get(url) → Promise<texte XML>. Un rapport français manquant n'empêche rien ; un rapport anglais manquant est sauté. */
async function build(get, opts) {
  opts = opts || {};
  const weeks = opts.weeks || 52, pause = opts.pause == null ? 400 : opts.pause, log = opts.log || (() => {});
  const list = parseList(await get(LIST_URL)).slice(0, weeks);
  if (!list.length) throw new Error('liste des rapports vide');
  const alerts = [], done = [], missed = [];
  for (const w of list) {
    let en;
    try { en = parseReport(await get(w.url)); } catch (e) { missed.push(w.reference); log('rapport ' + w.reference + ' indisponible : ' + e.message); continue; }
    let frBy = {};
    try { parseReport(await get(inLanguage(w.url, 'fr'))).forEach((x) => { frBy[x.caseNumber] = x; }); } catch (e) { log('rapport ' + w.reference + ' en français indisponible'); }
    en.forEach((x) => { if (!x.date) x.date = w.date; alerts.push(compact(x, frBy[x.caseNumber])); });
    done.push({ ref: w.reference, d: w.date, n: en.length });
    if (pause) await new Promise((r) => setTimeout(r, pause));
  }
  if (!done.length) throw new Error('aucun rapport lu');
  const seen = {};
  const uniq = alerts.filter((a) => (seen[a.id] ? false : (seen[a.id] = 1)));
  return {
    v: 1, generated: new Date().toISOString(),
    source: 'Safety Gate, système d’alerte rapide de l’Union européenne pour les produits non alimentaires dangereux — Commission européenne',
    licence: 'CC0 1.0', portal: 'https://ec.europa.eu/safety-gate-alerts/',
    reports: done, missed: missed, count: uniq.length, alerts: uniq
  };
}

module.exports = { LIST_URL, field, parseList, parseReport, inLanguage, splitBarcodes, validGTIN, parseMeasures, platforms, category, compact, build, tr, COUNTRIES, RISKS };
