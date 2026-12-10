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

function decode(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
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
  if (!ok && !prev) throw new Error('aucun flux ANSM lisible');
  // Les flux par produit passent avant les flux génériques pour le type ; on les fusionne dans cet ordre.
  const items = merge(prev && prev.items, fresh, opts.now);
  const today = new Date(opts.now || Date.now()).toISOString().slice(0, 10);
  return {
    v: 1, generated: new Date(opts.now || Date.now()).toISOString(), since: (prev && prev.since) || today,
    source: 'ANSM, Agence nationale de sécurité du médicament et des produits de santé — informations de sécurité (rappels et retraits de lots)',
    portal: 'https://ansm.sante.fr/informations-de-securite', fresh: ok > 0, added: fresh.length, count: items.length, items: items
  };
}

module.exports = { FEEDS, parseRss, isRecall, compact, merge, build, kindOf };
