/* Rappels de médicaments et de dispositifs médicaux : ANSM (Agence nationale de sécurité du médicament).
   Ces produits ne figurent pas sur RappelConso. Source : flux RSS officiels de l'ANSM (https://ansm.sante.fr/page/flux-rss).

   ⚠️ Les flux ne contiennent que les publications DU JOUR : l'historique est constitué en les relevant deux fois par
   jour (workflow donnees.yml) et en ajoutant les nouveaux rappels au fichier déjà publié (branche « donnees »).
   Réutilisation : informations publiques de l'ANSM (articles L. 321-1 et suivants du CRPA) : source et date citées,
   contenu non altéré ; les liens vers ansm.sante.fr sont autorisés sans accord préalable. On ne garde que le titre,
   un court extrait et le lien vers la page officielle. */
'use strict';

const BASE = 'https://ansm.sante.fr/rss/';
const FEEDS = [
  { url: BASE + 'informations_securite?produitsSante=medicaments', k: 'Médicaments' },
  { url: BASE + 'informations_securite?produitsSante=dispositifs_medicaux', k: 'Dispositifs médicaux' },
  { url: BASE + 'informations_securite?produitsSante=dispositifs_medicaux_de_diagnostic_in_vitro', k: 'Diagnostic in vitro' },
  { url: BASE + 'informations_securite', k: '' },
  { url: BASE + 'actualites', k: '' }
];
const KEEP_MONTHS = 24;

/* ---------- Liste du site de l'ANSM (historique) ----------
   Les flux RSS ne donnent que le jour même, et leurs titres ne disent pas toujours « rappel » : la liste en ligne
   (https://ansm.sante.fr/informations-de-securite/?page=N, 20 fiches par page, plus récentes d'abord) donne pour chaque
   fiche son type (« Rappel de produit », « Défaut qualité », « Information aux utilisateurs », « Risques
   médicamenteux »), la catégorie, la date de publication (et de mise à jour), le titre. Chaque fiche est un lien
   vers /informations-de-securite/<nom>. Lecture tolérante : on ne dépend que de ce lien et de son texte. */
const LIST_URL = 'https://ansm.sante.fr/informations-de-securite/';
const BACKFILL_MONTHS = 12;     // premier relevé : 12 mois d'historique
const BACKFILL_PAGES = 80;      // au plus 1 600 fiches (environ 18 mois de publications)
const DAILY_PAGES = 3;          // relevés suivants : 60 fiches les plus récentes (rattrape aussi les mises à jour)
const TYPES = [['RAPPEL DE PRODUIT', 'Rappel de produit'], ['DEFAUT QUALITE', 'Défaut qualité'],
  ['INFORMATION AUX UTILISATEURS', 'Information aux utilisateurs'], ['RISQUES MEDICAMENTEUX', 'Risques médicamenteux']];
const CATS = [['DISPOSITIFS MEDICAUX DE DIAGNOSTIC IN VITRO', 'Diagnostic in vitro'], ['DISPOSITIFS MEDICAUX', 'Dispositifs médicaux'],
  ['MEDICAMENTS', 'Médicaments'], ['PRODUITS BIOLOGIQUES', 'Produits biologiques'], ['VACCINS', 'Vaccins'],
  ['STUPEFIANTS & PSYCHOTROPES', 'Stupéfiants et psychotropes'], ['STUPEFIANTS ET PSYCHOTROPES', 'Stupéfiants et psychotropes'],
  ['COSMETIQUES', 'Cosmétiques'], ['AUTRES', 'Autres']];
const up = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const dmy = (d, m, y) => y + '-' + m + '-' + d;
function parseListing(html) {
  const out = [], seen = {};
  const re = /<a\b[^>]*\bhref="(?:https:\/\/ansm\.sante\.fr)?\/informations-de-securite\/([a-z0-9][a-z0-9-]*[a-z0-9])\/?"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const slug = m[1], inner = m[2];
    if (seen[slug]) continue;
    const t = text(inner), T = up(t);
    const pub = /PUBLIE LE\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(T);
    if (!pub) continue; // lien de menu, pas une fiche
    const maj = /MIS A JOUR LE\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(T);
    const type = TYPES.find((x) => T.indexOf(x[0]) >= 0);
    const cat = CATS.find((x) => T.indexOf(x[0]) >= 0);
    // Titre : intertitre de la carte s'il y en a un, sinon le texte qui suit les dates.
    const h = /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(inner);
    let title = h ? text(h[1]) : '';
    if (!title) {
      const after = t.replace(/^[\s\S]*?Publi[ée] le\s*\d{2}\/\d{2}\/\d{4}(?:\s*-\s*Mis [àa] jour le\s*\d{2}\/\d{2}\/\d{4})?/i, '');
      title = after.split(/\s(?:Rappel|Information|Mesure)\s+n°|\sDestinataires?\s*:|\sPublic\s*:/i)[0].trim();
    }
    if (!title) continue;
    const rest = t.slice(t.indexOf(title) + title.length).trim();
    seen[slug] = 1;
    out.push({ slug, u: LIST_URL + slug, type: type ? type[1] : '', cat: cat ? cat[1] : '', d: dmy(pub[1], pub[2], pub[3]),
      maj: maj ? dmy(maj[1], maj[2], maj[3]) : '', t: title, s: rest });
  }
  return out;
}
// Fiche gardée : tout « Rappel de produit » ; un « Défaut qualité » seulement s'il annonce un rappel ou un retrait.
function listingRecall(it) {
  if (it.type === 'Rappel de produit') return true;
  return it.type === 'Défaut qualité' && isRecall({ title: it.t, description: it.s });
}
function fromListing(it) {
  return { id: it.slug.slice(0, 90), u: it.u, d: it.d, t: it.t, s: clip(it.s, 240), k: it.cat || kindOf('', { title: it.t, description: it.s }),
    ty: it.type, ...(it.maj ? { maj: it.maj } : {}) };
}

// Entités nommées courantes des pages de l'ANSM (le texte français en contient beaucoup).
const ENT = { nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»', hellip: '…',
  eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', ugrave: 'ù', icirc: 'î', iuml: 'ï',
  Eacute: 'É', Egrave: 'È', Agrave: 'À', Ccedil: 'Ç', oelig: 'œ', OElig: 'Œ', deg: '°', euro: '€', middot: '·', times: '×' };
function decode(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => (n in ENT ? ENT[n] : m)).replace(/&amp;/g, '&');
}
const text = (s) => decode(decode(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
function tag(xml, t) {
  const m = new RegExp('<' + t + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + t + '>').exec(xml);
  return m ? m[1] : '';
}
function parseRss(xml) {
  return (String(xml || '').match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/g) || []).map((it) => ({
    title: text(tag(it, 'title')), link: text(tag(it, 'link')) || text(tag(it, 'guid')),
    description: text(tag(it, 'description')), pubDate: text(tag(it, 'pubDate'))
  })).filter((x) => x.title && x.link);
}
// Rappel ou retrait de lots / de produit. « Rappel » seul ne suffit pas (rappel vaccinal, rappel des règles…).
const RECALL = /\b(rappels?|retraits?)\s+(?:(?:de|d['’]|du|des)\s*)?(?:(?:tous\s+les|un|une|plusieurs|certains|deux|trois|quatre|\d+)\s+)?(lots?|produits?|bo[iî]tes?|dispositifs?)\b|rappel de produit|retraits? de lots|au rappel (?:de|des|du)|procède[a-z]* [^.]{0,80}\bau rappel\b/i;
function isRecall(it) { return RECALL.test(it.title) || RECALL.test(it.description.slice(0, 400)); }
function kindOf(feedKind, it) {
  if (feedKind) return feedKind;
  const t = (it.title + ' ' + it.description).toLowerCase();
  if (/diagnostic in vitro|réactovigilance|autotest/.test(t)) return 'Diagnostic in vitro';
  if (/dispositif|matériovigilance|implant|prothèse|seringue|pompe|capteur|stent|cathéter/.test(t)) return 'Dispositifs médicaux';
  return 'Médicaments';
}
function isoDate(s) { const d = new Date(s); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);
function compact(it, feedKind) {
  if (!/^https:\/\/ansm\.sante\.fr\//.test(it.link)) return null;
  const slug = it.link.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop().replace(/[^A-Za-z0-9-]/g, '-').slice(0, 90);
  const d = isoDate(it.pubDate);
  if (!slug || !d) return null;
  return { id: slug, u: it.link, d: d, t: it.title, s: clip(it.description, 240), k: kindOf(feedKind, it) };
}
// Ajoute les rappels du jour à l'historique, garde 24 mois, plus récents d'abord. Une fiche mise à jour remplace l'ancienne.
function merge(prevItems, fresh, now) {
  const limit = new Date((now || Date.now()) - KEEP_MONTHS * 30.44 * 86400000).toISOString().slice(0, 10);
  const by = {};
  (prevItems || []).forEach((a) => { by[a.id] = a; });
  fresh.forEach((a) => {
    const o = by[a.id];
    // Un flux générique ne doit pas écraser le type précis donné par un flux par produit.
    by[a.id] = o ? Object.assign({}, o, a, { k: a.k && a.k !== 'Médicaments' ? a.k : o.k || a.k, first: o.first || o.d }) : a;
  });
  return Object.keys(by).map((k) => by[k]).filter((a) => a.d >= limit).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
}
/* get(url) → Promise<texte>. prev : fichier publié la veille (ou null). Retourne le nouveau fichier. */
async function build(get, prev, opts) {
  opts = opts || {};
  const log = opts.log || (() => {});
  const fresh = [];
  let ok = 0;
  for (const f of FEEDS) {
    try {
      parseRss(await get(f.url)).filter(isRecall).forEach((it) => { const a = compact(it, f.k); if (a) fresh.push(a); });
      ok++;
    } catch (e) { log('flux ANSM indisponible : ' + f.url + ' (' + e.message + ')'); }
  }
  // Liste du site : historique (premier relevé) puis fiches récentes, pages lues une à une avec une pause.
  const now = opts.now || Date.now();
  const limitBack = new Date(now - BACKFILL_MONTHS * 30.44 * 86400000).toISOString().slice(0, 10);
  const backfill = !(prev && prev.historyFrom && prev.historyFrom <= limitBack);
  const maxPages = opts.maxPages || (backfill ? BACKFILL_PAGES : DAILY_PAGES);
  let pages = 0, listed = 0, oldest = '';
  for (let p = 1; p <= maxPages; p++) {
    let page;
    try { page = parseListing(await get(LIST_URL + '?page=' + p)); }
    catch (e) { log('liste ANSM indisponible (page ' + p + ') : ' + e.message); break; }
    if (!page.length) break; // fin de la liste, ou page devenue illisible
    pages++;
    page.forEach((it) => {
      if (!oldest || it.d < oldest) oldest = it.d;
      if (listingRecall(it)) { fresh.push(fromListing(it)); listed++; }
    });
    if (page.every((it) => (it.maj || it.d) < limitBack)) break; // toute la page est plus ancienne que la période voulue
    if (opts.pause && p < maxPages) await opts.pause();
  }
  if (pages && opts.info) opts.info('liste ANSM : ' + pages + ' page(s), ' + listed + ' rappel(s)');
  if (!ok && !pages && !prev) throw new Error('aucun flux ANSM lisible');
  // Les flux par produit passent avant les flux génériques pour le type ; on les fusionne dans cet ordre.
  const items = merge(prev && prev.items, fresh, opts.now);
  const today = new Date(opts.now || Date.now()).toISOString().slice(0, 10);
  // historyFrom : date à partir de laquelle l'historique est complet (relevé de la liste allé assez loin).
  const historyFrom = backfill ? (pages && oldest && oldest <= limitBack ? limitBack : (prev && prev.historyFrom) || '') : prev.historyFrom;
  return {
    v: 1, generated: new Date(opts.now || Date.now()).toISOString(), since: (prev && prev.since) || today, historyFrom: historyFrom || undefined,
    source: 'ANSM, Agence nationale de sécurité du médicament et des produits de santé — informations de sécurité (rappels et retraits de lots)',
    portal: 'https://ansm.sante.fr/informations-de-securite', fresh: ok > 0 || pages > 0, added: fresh.length, listPages: pages, count: items.length, items: items
  };
}

module.exports = { FEEDS, parseRss, isRecall, compact, merge, build, kindOf, parseListing, listingRecall, fromListing, LIST_URL };
