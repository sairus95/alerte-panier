/* Alertes alimentaires européennes : RASFF (Rapid Alert System for Food and Feed), Commission européenne.
   Données publiques du portail RASFF Window (consultation sans compte). L'API utilisée par le portail n'est pas
   documentée ; sa forme a été relevée sur des réponses réelles publiées par d'autres projets (voir tests/rasff.test.js).

   - Liste : POST https://webgate.ec.europa.eu/rasff-window/backend/public/notification/search/consolidated/
     corps { parameters: { pageNumber, itemsPerPage }, … }, réponse { notifications: [...], totalPages }, plus récentes d'abord.
   - Une notification : { notifId, reference, ecValidationDate "JJ-MM-AAAA hh:mm:ss", subject,
     notifyingCountry {organizationName, isoCode}, originCountries [{organizationName, isoCode}],
     productCategory {description}, productType {description}, notificationClassification {description},
     riskDecision {description} }.
   - Les notifications publiques ne donnent NI marque NI lot : elles signalent un risque sur un type de produit.

   Gardées pour LotCheck : les « alertes » (produit présent sur le marché d'un pays de l'UE) et toute notification
   qui concerne la France (signalée par la France ou produit d'origine française), sauf les refus à la frontière
   (le produit n'est jamais entré sur le marché). 12 derniers mois. */
'use strict';

const SEARCH_URL = 'https://webgate.ec.europa.eu/rasff-window/backend/public/notification/search/consolidated/';
const PAGE_URL = 'https://webgate.ec.europa.eu/rasff-window/screen/notification/';

const desc = (o) => (o && typeof o === 'object' ? String(o.description || o.organizationName || o.name || '') : String(o || '')).trim();
function dmy(s) {
  const m = /^(\d{2})-(\d{2})-(\d{4})/.exec(String(s || '').trim());
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
}
function body(page, size) {
  return {
    parameters: { pageNumber: page, itemsPerPage: size },
    notificationReference: null, subjectSearch: null, notifyingCountry: null, originCountry: null, distributionCountry: null,
    notificationType: null, notificationStatus: null, notificationClassification: null, notificationBasis: null,
    actionTaken: null, hazardCategory: null, productCategory: null, riskDecision: null
  };
}

/* ---------- Traductions ---------- */
const ISO = {
  FR: 'France', DE: 'Allemagne', IT: 'Italie', ES: 'Espagne', PT: 'Portugal', BE: 'Belgique', NL: 'Pays-Bas', LU: 'Luxembourg',
  IE: 'Irlande', DK: 'Danemark', SE: 'Suède', FI: 'Finlande', EE: 'Estonie', LV: 'Lettonie', LT: 'Lituanie', PL: 'Pologne',
  CZ: 'Tchéquie', SK: 'Slovaquie', HU: 'Hongrie', AT: 'Autriche', SI: 'Slovénie', HR: 'Croatie', RO: 'Roumanie', BG: 'Bulgarie',
  GR: 'Grèce', EL: 'Grèce', CY: 'Chypre', MT: 'Malte', IS: 'Islande', NO: 'Norvège', LI: 'Liechtenstein', CH: 'Suisse',
  GB: 'Royaume-Uni', UK: 'Royaume-Uni', XI: 'Irlande du Nord', CN: 'Chine', HK: 'Hong Kong', TW: 'Taïwan', JP: 'Japon', KR: 'Corée du Sud',
  IN: 'Inde', PK: 'Pakistan', BD: 'Bangladesh', VN: 'Viêt Nam', TH: 'Thaïlande', ID: 'Indonésie', MY: 'Malaisie', PH: 'Philippines',
  LK: 'Sri Lanka', TR: 'Turquie', UA: 'Ukraine', RU: 'Russie', RS: 'Serbie', BA: 'Bosnie-Herzégovine', MK: 'Macédoine du Nord',
  AL: 'Albanie', MD: 'Moldavie', GE: 'Géorgie', IR: 'Iran', IL: 'Israël', EG: 'Égypte', MA: 'Maroc', TN: 'Tunisie', DZ: 'Algérie',
  NG: 'Nigeria', GH: 'Ghana', KE: 'Kenya', ET: 'Éthiopie', UG: 'Ouganda', ZA: 'Afrique du Sud', SN: 'Sénégal', CI: 'Côte d’Ivoire',
  US: 'États-Unis', CA: 'Canada', MX: 'Mexique', BR: 'Brésil', AR: 'Argentine', CL: 'Chili', PE: 'Pérou', EC: 'Équateur',
  CO: 'Colombie', BO: 'Bolivie', UY: 'Uruguay', PY: 'Paraguay', AU: 'Australie', NZ: 'Nouvelle-Zélande', AE: 'Émirats arabes unis',
  SA: 'Arabie saoudite', SY: 'Syrie', LB: 'Liban', JO: 'Jordanie', UZ: 'Ouzbékistan', KZ: 'Kazakhstan', AF: 'Afghanistan'
};
const country = (o) => { const iso = o && o.isoCode ? String(o.isoCode).toUpperCase() : ''; return ISO[iso] || desc(o); };
const CATEGORIES = {
  'fruits and vegetables': 'Fruits et légumes', 'herbs and spices': 'Herbes et épices', 'nuts, nut products and seeds': 'Fruits à coque et graines',
  'cereals and bakery products': 'Céréales et boulangerie', 'meat and meat products (other than poultry)': 'Viandes',
  'poultry meat and poultry meat products': 'Volailles', 'fish and fish products': 'Poissons', 'crustaceans and products thereof': 'Crustacés',
  'bivalve molluscs and products thereof': 'Coquillages', 'cephalopods and products thereof': 'Céphalopodes', 'milk and milk products': 'Lait et produits laitiers',
  'eggs and egg products': 'Œufs', 'dietetic foods, food supplements and fortified foods': 'Compléments alimentaires et aliments diététiques',
  'confectionery': 'Confiserie', 'cocoa and cocoa preparations, coffee and tea': 'Cacao, café et thé', 'non-alcoholic beverages': 'Boissons sans alcool',
  'alcoholic beverages': 'Boissons alcoolisées', 'soups, broths, sauces and condiments': 'Soupes, sauces et condiments', 'prepared dishes and snacks': 'Plats préparés et snacks',
  'ices and desserts': 'Glaces et desserts', 'fats and oils': 'Matières grasses et huiles', 'food additives and flavourings': 'Additifs et arômes',
  'honey and royal jelly': 'Miel et gelée royale', 'natural mineral water': 'Eaux minérales', 'water for human consumption (other)': 'Eaux',
  'gastropods': 'Escargots', 'other food product / mixed': 'Autres aliments', 'food contact materials': 'Matériaux au contact des aliments',
  'feed materials': 'Matières premières pour animaux', 'compound feeds': 'Aliments composés pour animaux', 'pet food': 'Aliments pour animaux de compagnie',
  'feed additives': 'Additifs pour animaux', 'feed premixtures': 'Prémélanges pour animaux', 'plant protection products': 'Produits phytosanitaires'
};
const RISKS = { 'serious': 'Risque grave', 'potentially serious': 'Risque potentiellement grave', 'potential risk': 'Risque potentiel',
  'not serious': 'Risque non grave', 'no risk': 'Pas de risque', 'undecided': 'Risque non déterminé' };
const CLASSES = { 'alert notification': 'Alerte', 'information notification for attention': 'Information', 'information notification for follow-up': 'Information (suivi)',
  'border rejection notification': 'Refus à la frontière', 'non-compliance notification': 'Non-conformité', 'news notification': 'Actualité' };
const tr = (t, v) => t[String(v || '').trim().toLowerCase()] || String(v || '').trim();
function kind(n) {
  const t = desc(n.productType).toLowerCase();
  return t === 'feed' ? 'Alimentation animale' : t === 'fcm' || /contact/.test(t) ? 'Contact alimentaire' : 'Alimentation';
}

function keep(n) {
  const cls = desc(n.notificationClassification).toLowerCase();
  if (/border rejection/.test(cls)) return false;
  if (/alert/.test(cls)) return true;
  const fr = (o) => o && String(o.isoCode || '').toUpperCase() === 'FR';
  return fr(n.notifyingCountry) || (n.originCountries || []).some(fr);
}
function compact(n) {
  const id = parseInt(n.notifId, 10), d = dmy(n.ecValidationDate), subject = desc(n.subject);
  if (!id || !d || !subject) return null;
  const a = {
    id: 'RASFF ' + (desc(n.reference) || id), src: 'rasff', u: PAGE_URL + id, d: d, cat: kind(n), p: subject,
    sc: tr(CATEGORIES, desc(n.productCategory)), lv: tr(RISKS, desc(n.riskDecision)), cl: tr(CLASSES, desc(n.notificationClassification)),
    nc: country(n.notifyingCountry), co: (n.originCountries || []).map(country).filter(Boolean).filter((v, i, x) => x.indexOf(v) === i).join(', ')
  };
  Object.keys(a).forEach((k) => { if (a[k] === '') delete a[k]; });
  return a;
}

/* post(url, jsonBody) → Promise<objet JSON>. Lit les pages (100 notifications) jusqu'à dépasser `months` mois. */
async function fetchRasff(post, opts) {
  opts = opts || {};
  const months = opts.months || 12, size = opts.size || 100, maxPages = opts.maxPages || 60, pause = opts.pause == null ? 300 : opts.pause;
  const limit = new Date(Date.now() - months * 30.44 * 86400000).toISOString().slice(0, 10);
  const out = [], seen = {};
  for (let page = 1; page <= maxPages; page++) {
    const r = await post(SEARCH_URL, body(page, size));
    const list = (r && r.notifications) || [];
    if (!Array.isArray(list)) throw new Error('réponse RASFF illisible');
    let older = 0;
    list.forEach((n) => {
      const a = compact(n);
      if (!a) return;
      if (a.d < limit) { older++; return; }
      if (keep(n) && !seen[a.id]) { seen[a.id] = 1; out.push(a); }
    });
    if (!list.length || older === list.length || page >= (parseInt(r.totalPages, 10) || 0)) break;
    if (pause) await new Promise((s) => setTimeout(s, pause));
  }
  return out;
}

module.exports = { SEARCH_URL, PAGE_URL, body, compact, keep, fetchRasff, dmy, country };
