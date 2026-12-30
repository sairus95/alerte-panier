/* Alerte Panier — logique partagée entre l'application et le service worker.
   Source des données : RappelConso V2 (DGCCRF / DGAL / DGEC / DGPR), data.economie.gouv.fr */
var AP = (function () {
  'use strict';
  var API_BASE = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/';
  /* Deux jeux de données, chacun pour ce qu'il fait le mieux (mesures publiques du 08/11/2026 sur les exports complets) :
     - « liste » : rappelconso-v2-gtin-espaces, une ligne par fiche, y compris les ~6 600 fiches SANS code-barres
       (vrac, automobiles…). Pas de colonne gtin : les codes sont dans « identification_produits ».
     - « codes » : rappelconso-v2-gtin-trie, une ligne par fiche ET par code-barres, colonne `gtin` de type entier
       (les zéros de tête sont perdus : on compare toujours sans eux). Sert au scan, à la base hors ligne et à la
       surveillance des produits suivis.
     Chacun se replie sur l'autre si besoin. */
  var DATASETS = ['rappelconso-v2-gtin-espaces', 'rappelconso-v2-gtin-trie'];
  var CODE_DATASETS = ['rappelconso-v2-gtin-trie', 'rappelconso-v2-gtin-espaces'];
  var ACTIVE_DAYS = 90;     // fiche sans date de fin valable : « en cours » pendant 90 jours (90e centile mesuré)
  var WATCH_EVERY = 6 * 3600000; // surveillance ciblée des produits suivis : au plus toutes les 6 h
  var SCHEMA_V = 2;          // à augmenter quand RULES change
  var CATCHUP_PAGES = 5;    // rattrapage après une absence : jusqu'à 500 lignes publiées depuis la dernière synchro

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD') // œufs, bœuf (1.24.0)
      .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  /* Catégories : RappelConso publie « alimentation », les fiches affichées portent « Alimentation ». Toujours comparer
     sans majuscules ni accents (1.21.1 : sinon magasin + catégorie ne trouvait rien, ni les alertes par catégorie). */
  function sameCat(a, b) { return !!norm(a) && norm(a) === norm(b); }
  // Filtres additionnés (recherche + catégorie) : tous les mots doivent figurer dans la fiche, dans n'importe quel ordre.
  function matchRecall(r, text, cat) {
    if (cat && !sameCat(cat, r.cat)) return false;
    var words = norm(text).split(' ').filter(Boolean);
    if (!words.length) return true;
    var hay = norm([r.title, r.brand, r.models, r.ident, r.motif, r.risques, r.cat, r.subcat, r.distrib, (r.gtins || []).join(' ')].join(' '));
    return words.every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function snake(s) { return norm(s).replace(/ /g, '_'); }
  function stripZ(code) { return String(code || '').replace(/\D/g, '').replace(/^0+/, ''); }

  /* Les noms techniques des champs ont changé entre V1 et V2 : on les reconnaît
     d'après leur nom ou leur libellé, au lieu de les coder en dur. */
  var RULES = {
    id: [/^id$/, /^rappel_?guid$/, /^(reference|numero)_?(de_la_)?fiche$/],
    ref: [/(reference|numero)_?(de_la_)?fiche/],
    title: [/^libelle$/, /titre/, /^nom_?(du_)?produit/],
    date: [/date_?(de_?)?publication/],
    cat: [/^categorie(_de)?(_du)?_produit$/, /^categorie$/],
    subcat: [/sous_?categorie/],
    brand: [/^(nom_de_la_)?marque(_du)?_produit$/, /^nom_de_la_marque/, /^marque$/],
    models: [/modeles?_ou_references?/, /noms_des_modeles/],
    ident: [/identification_(des_)?produits?/],
    // Seulement une vraie colonne de codes : le libellé d'« identification des produits » peut citer le GTIN,
    // et ses numéros de lot ne doivent jamais être pris pour des codes-barres.
    gtin: [/^gtins?$/, /^code_?(gtin|ean|barres?)$/],
    ver: [/^numero_?(de_)?version$/, /^version$/],
    pack: [/conditionnements?/],
    temp: [/temperature/],
    salub: [/salubrite/],
    zone: [/zone_geographique/],
    distrib: [/^distributeurs?$/],
    motif: [/motif/],
    risques: [/risques_encourus/, /^risques?$/],
    precos: [/preconisations/],
    descRisque: [/description_complementaire_(du_)?risque/],
    conduite: [/conduites?_a_tenir/],
    contact: [/numero_(de_)?contact/, /^contact/],
    compensation: [/compensation/],
    fin: [/fin_(de_la_)?procedure/],
    infos: [/informations_complementaires_publiques/, /^informations_complementaires$/],
    images: [/liens?_vers_les_images/, /^images?$/],
    fiche: [/lien_vers_la_fiche/],
    pdf: [/affichette/],
    distribLink: [/lien_vers_la_liste_des_distributeurs/],
    prodLink: [/lien_vers_la_liste_des_produits/],
    nature: [/nature_juridique/]
  };

  function mapFields(fields) {
    var map = {}, types = {};
    fields.forEach(function (f) { types[f.name] = f.type || 'text'; });
    Object.keys(RULES).forEach(function (key) {
      var regs = RULES[key];
      for (var i = 0; i < regs.length && !map[key]; i++) {
        for (var j = 0; j < fields.length; j++) {
          var f = fields[j];
          if (regs[i].test(snake(f.name)) || regs[i].test(snake(f.label || ''))) { map[key] = f.name; break; }
        }
      }
    });
    map.comAll = fields.filter(function (f) { return /commercialisation/.test(snake(f.name)); })
      .map(function (f) { return f.name; });
    return { map: map, types: types };
  }

  function getOnce(url, timeout, init) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, timeout || 15000) : null;
    var opts = Object.assign({}, init || {}, ctl ? { signal: ctl.signal } : {});
    return fetch(url, opts).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.json();
    }).finally(function () { if (t) clearTimeout(t); });
  }
  // Un nouvel essai après une seconde et demie si le serveur est saturé (429) ou en panne (5xx).
  // Pas de nouvel essai hors réseau ni après un délai dépassé : l'app passe alors en mode hors ligne.
  function getJSON(url, timeout, init) {
    return getOnce(url, timeout, init).catch(function (e) {
      if (!(e.status === 429 || e.status >= 500)) throw e;
      return new Promise(function (res) { setTimeout(res, 1500); }).then(function () { return getOnce(url, timeout, init); });
    });
  }

  /* ---------- Stockage clé/valeur (IndexedDB, repli en mémoire) ---------- */
  var kv = (function () {
    var dbp = null, mem = new Map();
    function open() {
      if (!dbp) dbp = new Promise(function (res, rej) {
        var done = false;
        setTimeout(function () { if (!done) rej(new Error('idb timeout')); }, 2000);
        try {
          // Nom de base gardé depuis la V1 (ancien nom de l'app) pour ne pas perdre les données déjà enregistrées.
          var q = indexedDB.open('alerte-panier', 1);
          q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
          q.onsuccess = function () { done = true; res(q.result); };
          q.onerror = function () { done = true; rej(q.error); };
        } catch (e) { done = true; rej(e); }
      });
      return dbp;
    }
    function get(k) {
      return open().then(function (db) {
        return new Promise(function (res, rej) {
          var g = db.transaction('kv').objectStore('kv').get(k);
          g.onsuccess = function () { res(g.result === undefined ? mem.get(k) : g.result); };
          g.onerror = function () { rej(g.error); };
        });
      }).catch(function () { return mem.get(k); });
    }
    function set(k, v) {
      mem.set(k, v);
      return open().then(function (db) {
        return new Promise(function (res, rej) {
          var tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(v, k);
          tx.oncomplete = function () { res(); };
          tx.onerror = function () { rej(tx.error); };
        });
      }).catch(function () {});
    }
    function clear() {
      mem.clear();
      return open().then(function (db) {
        return new Promise(function (res) {
          var tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').clear();
          tx.oncomplete = function () { res(); }; tx.onerror = function () { res(); };
        });
      }).catch(function () {});
    }
    return { get: get, set: set, clear: clear };
  })();

  /* ---------- Schéma du jeu de données ---------- */
  /* kind : 'list' (par défaut) ou 'codes'. Pour 'codes', un jeu sans vraie colonne gtin est sauté :
     on se rabat alors sur le jeu « liste » (codes lus dans « identification des produits »). */
  function loadSchema(force, kind) {
    var codes = kind === 'codes', list = codes ? CODE_DATASETS : DATASETS, key = codes ? 'schema-codes' : 'schema';
    return kv.get(key).then(function (cached) {
      // SCHEMA_V : un schéma enregistré par une version antérieure (autres règles de champs) est relu.
      if (cached && cached.v !== SCHEMA_V) cached = null;
      if (!force && cached && Date.now() - cached.at < 3 * 86400000) return cached;
      var lastErr = null, i = 0;
      function tryNext() {
        if (i >= list.length) {
          if (cached) return cached;
          if (codes) return loadSchema(force);
          throw lastErr || new Error('schema');
        }
        var ds = list[i++];
        return getJSON(API_BASE + ds).then(function (j) {
          var fields = (j.fields || (j.dataset && j.dataset.fields) || [])
            .map(function (f) { return { name: f.name, label: f.label, type: f.type }; });
          if (!fields.length) throw new Error('no fields');
          return fields;
        }).catch(function (e) {
          lastErr = e;
          // Repli : déduire les champs d'un enregistrement.
          return getJSON(API_BASE + ds + '/records?limit=1').then(function (j) {
            var rec = j.results && j.results[0];
            if (!rec) throw new Error('empty');
            return Object.keys(rec).map(function (n) {
              return { name: n, label: n, type: typeof rec[n] === 'number' ? 'double' : 'text' };
            });
          });
        }).then(function (fields) {
          var s = mapFields(fields); s.ds = ds; s.at = Date.now(); s.v = SCHEMA_V;
          if (codes && !s.map.gtin) throw new Error('pas de colonne gtin dans ' + ds);
          return kv.set(key, s).then(function () { return s; });
        }).catch(function (e) { lastErr = e; return tryNext(); });
      }
      return tryNext();
    });
  }

  function recordsURL(s, o) {
    var p = new URLSearchParams();
    p.set('limit', String(o.limit || 100));
    if (o.offset) p.set('offset', String(o.offset));
    if (o.where) p.set('where', o.where);
    if (o.order !== false && s.map.date) p.set('order_by', s.map.date + ' desc');
    if (o.select) p.set('select', o.select);
    if (o.groupBy) p.set('group_by', o.groupBy);
    return API_BASE + s.ds + '/records?' + p.toString();
  }
  function query(s, o) {
    return getJSON(recordsURL(s, o)).catch(function (e) {
      if (e.status === 400 && o.order !== false) return getJSON(recordsURL(s, Object.assign({}, o, { order: false })));
      throw e;
    });
  }
  function q(v) { return '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }

  /* ---------- Normalisation d'une fiche ---------- */
  function validGTIN(code) {
    var c = String(code);
    if (!/^(\d{8}|\d{12,14})$/.test(c)) return false;
    var sum = 0, digits = c.split('').map(Number), check = digits.pop();
    digits.reverse().forEach(function (d, i) { sum += d * (i % 2 === 0 ? 3 : 1); });
    return (10 - (sum % 10)) % 10 === check;
  }
  function parseDate(v) {
    if (!v) return null;
    var s = String(v), m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    var d = m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date(s);
    return isNaN(d) ? null : d;
  }
  function frDate(v) {
    var d = parseDate(v);
    return d ? String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear() : '';
  }

  /* ---------- Qualité des codes-barres ----------
     Mesuré sur l'export complet : des GTIN à 0, trop courts, des suites factices (1111111111649) et ~870 codes
     « de diffusion restreinte » (préfixes 02x, 04x, 2xx) : codes internes aux magasins, réattribués d'une enseigne
     à l'autre. Un tel code peut désigner un autre produit ailleurs. Règle de sécurité : on n'en masque aucun
     (sauf les codes impossibles), on avertit.
     'ok' | 'interne' (diffusion restreinte) | 'suspect' (suite factice probable) | 'invalide' (impossible) */
  function gtinKind(code) {
    var k = stripZ(code);
    if (!k || k.length < 7 || k.length > 14 || !validGTIN(k.padStart(14, '0'))) return 'invalide';
    if (k.length === 7 || (k.length === 8 && k.charAt(0) === '2')) return 'interne'; // EAN-8 commençant par 0 ou 2
    if (k.length <= 13) {
      var p = +k.padStart(13, '0').slice(0, 3);
      if ((p >= 20 && p <= 29) || (p >= 40 && p <= 49) || (p >= 200 && p <= 299)) return 'interne';
    }
    if (/(\d)\1{7}/.test(k) || /(\d\d)\1{3}/.test(k)) return 'suspect';
    return 'ok';
  }
  // Affichage : 13 chiffres (8 pour un EAN-8), les zéros perdus par la colonne entière sont remis.
  function gtinShow(code) {
    var k = stripZ(code);
    if (!k) return '';
    if (k.length <= 8 && validGTIN(k.padStart(8, '0'))) return k.padStart(8, '0');
    return k.length <= 13 ? k.padStart(13, '0') : k;
  }
  /* « identification des produits » : produits séparés par « | », sous-champs par « $ » dans l'ordre
     GTIN $ lot $ type de date $ date 1 $ date 2 (vérifié sur une fiche réelle : « 3760289220694$ken134f$non concerné$$ »).
     Le code-barres est le PREMIER sous-champ : on ne prend que lui, jamais un numéro de lot. */
  /* Découpe en produits. L'API rend ce champ sous forme de liste ; jusqu'à la 1.20.0 elle était recollée avec « , »
     et le code du 2e produit passait pour la 2e date du 1er (« 02/12/2026 au , 1111651111113 »). Les fiches déjà
     enregistrées ainsi sont redécoupées : un produit compte 5 sous-champs, la virgule est donc cherchée seulement
     là où la 2e date touche le code suivant (jamais dans une liste de lots). */
  function identSegs(ident) {
    var out = [];
    String(ident || '').split('|').forEach(function (seg) {
      var p = seg.split('$'), m;
      while (p.length >= 5 && (m = p[4].match(/^([^,]*),\s*(\d{0,14})\s*$/)) && (m[2] || p.length > 5)) {
        out.push(p.slice(0, 4).concat(m[1]).join('$'));
        p = [m[2]].concat(p.slice(5));
      }
      out.push(p.join('$'));
    });
    return out.map(function (x) { return x.trim(); }).filter(function (x) { return x.replace(/[$\s]/g, ''); });
  }
  function identGtins(ident) {
    var out = [], src = String(ident || '');
    if (src.indexOf('$') >= 0) {
      identSegs(src).forEach(function (seg) {
        var p = seg.split('$')[0].replace(/\s/g, '');
        if (/^\d{8,14}$/.test(p) && validGTIN(p.padStart(14, '0'))) out.push(p);
      });
    } else {
      // Format inconnu (ancien jeu V1) : tout nombre de 8 à 14 chiffres à clé de contrôle juste.
      out = (src.match(/\b\d{8,14}\b/g) || []).filter(validGTIN);
    }
    return out;
  }
  // Les champs à valeurs multiples utilisent « | » (conduite à tenir, compensation, risques) ou « ¤ » (modèles,
  // conditionnements). Le texte de l'export est en minuscules : on remet une majuscule à chaque élément.
  function cap(s) { s = String(s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function multi(s) {
    return String(s || '').split(/\s*(?:\|+|¤+)\s*/).map(cap).filter(Boolean)
      .filter(function (v, i, a) { return a.indexOf(v) === i; }).join(' · ');
  }
  function lifecycle(pubTxt, finTxt) {
    var pub = parseDate(pubTxt), fin = parseDate(finTxt);
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var pubDay = pub ? new Date(pub.getFullYear(), pub.getMonth(), pub.getDate()) : null;
    // 194 fiches mesurées ont une fin ANTÉRIEURE à la publication : elle n'est pas fiable.
    if (fin && (!pubDay || fin >= pubDay)) return { ended: fin < today, finUnknown: false };
    return { ended: !!(pub && today - pub > ACTIVE_DAYS * 86400000), finUnknown: true };
  }
  var LISTS = { ident: 1, models: 1, pack: 1, motif: 1, risques: 1, conduite: 1, compensation: 1 };
  function toRecall(r, s) {
    var m = s.map;
    function txt(k) {
      var v = m[k] != null ? r[m[k]] : undefined;
      if (v == null) return '';
      // Une valeur par élément : « | » pour les champs découpés ensuite, « , » pour les textes simples.
      if (Array.isArray(v)) return v.join(LISTS[k] ? '|' : ', ');
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v).trim();
    }
    var ident = txt('ident');
    var raw = (txt('gtin').match(/\d{6,14}/g) || []).concat(identGtins(ident)), seen = {}, gtins = [];
    raw.forEach(function (g) {
      var k = stripZ(g);
      if (seen[k] || gtinKind(k) === 'invalide') return;
      seen[k] = 1; gtins.push(gtinShow(k));
    });
    var life = lifecycle(txt('date'), txt('fin'));
    var title = cap(txt('title')) || [multi(txt('models')), cap(txt('brand'))].filter(Boolean).join(' — ') || cap(txt('cat')) || 'Rappel de produit';
    var com = (m.comAll || []).map(function (f) { return frDate(r[f]); }).filter(Boolean);
    return {
      id: String(txt('id') || txt('ref') || txt('fiche') || (title + txt('date'))),
      ref: txt('ref'), ver: txt('ver'), title: title, date: txt('date'), cat: cap(txt('cat')), subcat: cap(txt('subcat')),
      brand: cap(txt('brand')), models: multi(txt('models')), ident: ident,
      gtins: gtins,
      pack: multi(txt('pack')), temp: cap(txt('temp')), salub: txt('salub'), zone: cap(txt('zone')),
      com: com.length === 2 ? 'Du ' + com[0] + ' au ' + com[1] : com.join(' – '),
      distrib: cap(txt('distrib')), motif: multi(txt('motif')), risques: multi(txt('risques')), precos: cap(txt('precos')),
      descRisque: cap(txt('descRisque')), conduite: multi(txt('conduite')), contact: txt('contact'),
      compensation: multi(txt('compensation')), fin: txt('fin'), infos: cap(txt('infos')), nature: cap(txt('nature')),
      images: txt('images').match(/https?:\/\/[^\s|,;"'<>]+/g) || [],
      fiche: txt('fiche'), pdf: txt('pdf'), distribLink: txt('distribLink'), prodLink: txt('prodLink'),
      ended: life.ended, finUnknown: life.finUnknown
    };
  }
  function dedupe(list) {
    var by = new Map();
    list.forEach(function (r) {
      var o = by.get(r.id);
      if (!o) by.set(r.id, r);
      else o.gtins = Array.from(new Set(o.gtins.concat(r.gtins)));
    });
    return Array.from(by.values());
  }
  var NO_LOT = /^((pas|aucun|sans|absence)( de| d)?( numeros?( de)?| n)? ?(lots?|series?)?( (indique|precise|communique|mentionne|renseigne)s?)?|non (concerne|communique|precise|renseigne|applicable|indique|connu|disponible)e?s?|neant|n a|na|nc|x+|0+|inconnu)$/;
  /* Produits rappelés, prêts à afficher : [{ codes: [{ c, ok }], lot, dateLabel, date }].
     lot vide : la fiche n'en donne pas (« pas de lot », « non concerné »…). ok faux : le numéro publié n'est pas un
     vrai code-barres. Les produits de même lot et de même date sont regroupés. Rien n'est retiré. */
  function identItems(ident) {
    var out = [], by = {};
    identSegs(ident).forEach(function (seg) {
      var p = seg.split('$').map(function (x) { return x.trim(); }), code = '', lot = '', label = '', date = '';
      if (/^\d{6,14}$/.test(p[0].replace(/\s/g, ''))) code = p.shift().replace(/\s/g, '');
      else if (p.length >= 4) { lot = p.shift(); }
      if (p.length >= 3) {
        var typ = norm(p[1]), ds = [p[2], p[3]].map(function (d) { return frDate(d) || d || ''; })
          .filter(function (d, i, a) { return /[a-z0-9]/i.test(d) && a.indexOf(d) === i; });
        lot = [lot, NO_LOT.test(norm(p[0])) ? '' : p[0]].concat(p.slice(4)).filter(Boolean).join(' · ');
        if (ds.length) {
          label = /\b(limite de consommation|dlc)\b/.test(typ) ? 'Date limite de consommation (DLC)'
            : /\b(durabilite|ddm|dluo|preference)\b/.test(typ) ? 'À consommer de préférence avant (DDM)'
            : typ && !NO_LOT.test(typ) ? cap(p[1]) : 'Date';
          date = ds.length === 2 ? 'du ' + ds[0] + ' au ' + ds[1] : ds[0];
        }
      } else lot = p.filter(function (x) { return x && !NO_LOT.test(norm(x)); }).join(' · ');
      lot = lot.replace(/^(numéros? de )?lots?\s*(n°|:)?\s*(?=\S*\d)/i, '');
      var k = [lot, label, date].join('$'), it = by[k];
      if (!it) { it = by[k] = { codes: [], lot: lot, dateLabel: label, date: date }; out.push(it); }
      if (code && !it.codes.some(function (c) { return stripZ(c.c) === stripZ(code); })) {
        var ok = gtinKind(code) !== 'invalide';
        it.codes.push({ c: ok ? gtinShow(code) : code, ok: ok });
      }
    });
    return out;
  }
  // Phrase d'introduction : dit ce qu'il faut regarder sur l'emballage, selon ce que la fiche précise.
  function identIntro(items) {
    var lot = items.filter(function (x) { return x.lot; }).length, date = items.filter(function (x) { return x.date; }).length;
    var none = items.some(function (x) { return !x.lot && !x.date; });
    if (!lot && !date) return 'La fiche officielle ne donne ni numéro de lot ni date. Considérez que tous les exemplaires de ce produit sont concernés.';
    return (!lot ? 'La fiche officielle ne donne pas de numéro de lot. Regardez la date sur votre emballage.'
      : !date ? 'Regardez le numéro de lot sur votre emballage et comparez-le à la fiche officielle.'
      : 'Regardez le numéro de lot et la date sur votre emballage et comparez-les à la fiche officielle.') +
      (none ? ' Un produit listé sans lot ni date est à considérer comme concerné.' : '');
  }
  // Une ligne par groupe de produits, pour le partage (« Lot L2412A · Date limite de consommation (DLC) 15/01/2027 »).
  function identLines(ident) {
    return identItems(ident).map(function (x) {
      var codes = x.codes.filter(function (c) { return c.ok; }).map(function (c) { return c.c; });
      return [x.lot ? 'Lot ' + x.lot : 'Sans numéro de lot', x.date ? x.dateLabel + ' ' + x.date : '',
        codes.length ? 'Code' + (codes.length > 1 ? 's' : '') + '-barres ' + codes.slice(0, 3).join(', ') + (codes.length > 3 ? '…' : '') : ''].filter(Boolean).join(' · ');
    });
  }

  /* ---------- Enseignes ---------- */
  var ENSEIGNES = [
    ['leclerc', 'E.Leclerc', /\bleclerc\b/], ['carrefour', 'Carrefour', /\bcarrefour\b/],
    ['intermarche', 'Intermarché', /\bintermarche\b|\bmousquetaires\b/], ['auchan', 'Auchan', /\bauchan\b/],
    ['systeme-u', 'Système U', /\b(systeme|super|hyper|magasins?|cooperative|cooperatives) u\b|\bu express\b|\butile\b/],
    ['lidl', 'Lidl', /\blidl\b/], ['aldi', 'Aldi', /\baldi\b/], ['casino', 'Casino', /\bcasino\b/],
    ['monoprix', 'Monoprix', /\bmonop(rix)?\b/], ['franprix', 'Franprix', /\bfranprix\b/],
    ['netto', 'Netto', /\bnetto\b/], ['cora', 'Cora', /\bcora\b/], ['match', 'Match', /\bmatch\b/],
    ['grand-frais', 'Grand Frais', /\bgrand frais\b/], ['picard', 'Picard', /\bpicard\b/],
    ['biocoop', 'Biocoop', /\bbiocoop\b/], ['naturalia', 'Naturalia', /\bnaturalia\b/],
    ['la-vie-claire', 'La Vie Claire', /\bla vie claire\b/], ['leader-price', 'Leader Price', /\bleader price\b/],
    ['spar', 'Spar', /\bspar\b/], ['vival', 'Vival', /\bvival\b/], ['coccinelle', 'Coccinelle', /\bcoccinelle\b/],
    ['colruyt', 'Colruyt', /\bcolruyt\b/], ['thiriet', 'Thiriet', /\bthiriet\b/], ['metro', 'Metro', /\bmetro\b/],
    ['action', 'Action', /\baction\b/], ['gifi', 'Gifi', /\bgifi\b/], ['la-foir-fouille', "La Foir'Fouille", /\bfoir ?fouille\b/],
    ['ikea', 'IKEA', /\bikea\b/], ['decathlon', 'Decathlon', /\bdecathlon\b/],
    ['leroy-merlin', 'Leroy Merlin', /\bleroy merlin\b/], ['castorama', 'Castorama', /\bcastorama\b/],
    ['brico-depot', 'Brico Dépôt', /\bbrico depot\b/], ['boulanger', 'Boulanger', /\bboulanger\b/],
    ['darty', 'Darty', /\bdarty\b/], ['fnac', 'Fnac', /\bfnac\b/], ['king-jouet', 'King Jouet', /\bking jouet\b/],
    ['jouet-club', 'JouéClub', /\bjoue ?club\b/], ['maxi-zoo', 'Maxi Zoo', /\bmaxi ?zoo\b/],
    ['norauto', 'Norauto', /\bnorauto\b/], ['amazon', 'Amazon', /\bamazon\b/], ['cdiscount', 'Cdiscount', /\bcdiscount\b/]
  ];
  function enseigneKey(text) {
    var n = ' ' + norm(text) + ' ';
    for (var i = 0; i < ENSEIGNES.length; i++) if (ENSEIGNES[i][2].test(n)) return ENSEIGNES[i][0];
    var k = norm(text);
    return k ? 'x:' + k : '';
  }
  function enseigneLabel(key) {
    for (var i = 0; i < ENSEIGNES.length; i++) if (ENSEIGNES[i][0] === key) return ENSEIGNES[i][1];
    return key && key.indexOf('x:') === 0 ? key.slice(2).replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : key;
  }
  function soldAt(r, key) { return soldIn(' ' + norm(r.distrib) + ' ', key); }
  // n : distributeurs déjà normalisés, entourés d'espaces (évite de les relire pour chaque enseigne).
  function soldIn(n, key) {
    if (key.indexOf('x:') === 0) return n.indexOf(' ' + key.slice(2) + ' ') >= 0;
    for (var i = 0; i < ENSEIGNES.length; i++) if (ENSEIGNES[i][0] === key) return ENSEIGNES[i][2].test(n);
    return false;
  }
  // Distribution large ou non précisée : le rappel peut concerner n'importe quel magasin.
  function isBroad(r) {
    var n = norm(r.distrib);
    if (!n) return true;
    return /\b(tous|toutes|ensemble|france entiere|grandes? surfaces?|gms|nombreux|divers|multiples|reseaux?)\b/.test(n);
  }
  // 2 = vendu dans l'enseigne, 1 = distribution large, 0 = autre. Sert à trier, jamais à masquer.
  function storeRank(r, keys) {
    if (!keys || !keys.length) return 0;
    for (var i = 0; i < keys.length; i++) if (soldAt(r, keys[i])) return 2;
    return isBroad(r) ? 1 : 0;
  }
  function matchesProducts(r, set) {
    for (var i = 0; i < r.gtins.length; i++) if (set.has(stripZ(r.gtins[i]))) return true;
    return false;
  }

  /* ---------- Recherche par code-barres ---------- */
  function variants(code) {
    var k = stripZ(code), out = [String(code)];
    [k, k.padStart(8, '0'), k.padStart(12, '0'), k.padStart(13, '0'), k.padStart(14, '0')].forEach(function (v) {
      if (v.length >= 8 && out.indexOf(v) < 0) out.push(v);
    });
    return out;
  }
  // Condition « ce champ vaut ce code » adaptée au type de la colonne (entier : zéros de tête perdus).
  function gtinWhere(s, codes) {
    var f = s.map.gtin, t = s.types[f];
    if (t === 'int' || t === 'double') return codes.map(function (c) { return f + '=' + stripZ(c); }).join(' or ');
    return codes.map(function (c) { return variants(c).map(function (v) { return f + '=' + q(v); }).join(' or '); }).join(' or ');
  }
  // Scan : on cherche dans le jeu « codes » (colonne gtin exacte), repli sur le schéma fourni.
  function lookupOnline(s, code) {
    return loadSchema(false, 'codes').catch(function () { return s; }).then(function (cs) {
      return lookupWith(cs && cs.map.gtin ? cs : s, code);
    });
  }
  function lookupWith(s, code) {
    var key = stripZ(code), f = s.map.gtin, vs = variants(code), wheres = [];
    if (f) {
      var t = s.types[f];
      if (t === 'int' || t === 'double') wheres.push(f + '=' + key);
      else wheres.push(vs.map(function (v) { return 'search(' + f + ',' + q(v) + ')'; }).join(' or '));
    }
    wheres.push(vs.map(q).join(' or '));
    wheres.push(q(code));
    var found = [], i = 0, ok = false, lastErr = null;
    function next() {
      if (i >= wheres.length) {
        if (!ok && lastErr) throw lastErr;
        return dedupe(found).filter(function (r) {
          return r.gtins.some(function (g) { return stripZ(g) === key; });
        });
      }
      return query(s, { where: wheres[i++], limit: 50 }).then(function (j) {
        ok = true;
        found = found.concat((j.results || []).map(function (r) { return toRecall(r, s); }));
        if (found.some(function (r) { return r.gtins.some(function (g) { return stripZ(g) === key; }); })) i = wheres.length;
        return next();
      }).catch(function (e) {
        lastErr = e;
        if (e.name === 'TypeError' || e.name === 'AbortError') throw e; // réseau : inutile d'insister
        return next();
      });
    }
    return next();
  }

  /* ---------- Base hors ligne (codes-barres de tous les rappels) ---------- */
  // Ajoute les codes d'une fiche à la base hors ligne. Retourne le nombre de codes ajoutés.
  function indexAdd(idx, r) {
    var added = 0;
    r.gtins.forEach(function (g) {
      var k = stripZ(g), rows = idx[k] = idx[k] || [], row = [r.id, r.title, r.date, r.ended ? 1 : 0, r.brand];
      for (var i = 0; i < rows.length; i++) if (rows[i][0] === r.id) { rows[i] = row; return; }
      rows.push(row); added++;
    });
    return added;
  }
  function downloadIndex() {
    return loadSchema(false, 'codes').then(function (s) {
      var gf = s.map.gtin || s.map.ident;
      if (!gf) throw new Error('Ce jeu de données ne fournit pas de codes-barres.');
      // Colonnes utiles seulement (l'export complet pèse ~50 Mo en JSON).
      var sel = [s.map.id || s.map.ref, gf, s.map.title, s.map.date, s.map.fin, s.map.brand]
        .filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; });
      var base = API_BASE + s.ds + '/exports/json?select=' + encodeURIComponent(sel.join(','));
      return getJSON(base + '&where=' + encodeURIComponent(gf + ' is not null'), 180000)
        .catch(function () { return getJSON(base, 180000); })
        .then(function (arr) {
          var idx = {}, n = 0, ids = {};
          arr.forEach(function (row) {
            var r = toRecall(row, s);
            ids[r.id] = 1;
            n += indexAdd(idx, r);
          });
          var out = { at: Date.now(), ds: s.ds, fiches: Object.keys(ids).length, codes: n, map: idx };
          return kv.set('index', out).then(function () { return out; });
        });
    });
  }
  function lookupIndex(index, code) {
    var rows = (index && index.map[stripZ(code)]) || [];
    return rows.map(function (x) {
      return { id: x[0], title: x[1], date: x[2], ended: !!x[3], brand: x[4] || '', gtins: [gtinShow(code)], partial: true };
    });
  }

  // Étiquette à prix ou poids variable : fiches dont un code a le même code article (7 premiers chiffres).
  function lookupVariable(s, code) {
    var v = variableKey(code);
    if (!v) return Promise.resolve([]);
    return loadSchema(false, 'codes').catch(function () { return s; }).then(function (cs) {
      var f = cs && cs.map.gtin;
      if (!f) return [];
      var t = cs.types[f];
      var where = t === 'int' || t === 'double' ? f + '>=' + stripZ(v) + '000000 and ' + f + '<=' + stripZ(v) + '999999' : 'startswith(' + f + ',' + q(v) + ')';
      return query(cs, { where: where, limit: 50 }).then(function (j) {
        return variableMatches(dedupe((j.results || []).map(function (r) { return toRecall(r, cs); })), code);
      });
    });
  }
  function lookupIndexVariable(index, code) {
    var v = variableKey(code), out = [], seen = {};
    if (!v || !index || !index.map) return out;
    Object.keys(index.map).forEach(function (k) {
      if (articleKey(k) !== v) return;
      index.map[k].forEach(function (x) {
        if (seen[x[0]]) return;
        seen[x[0]] = 1;
        out.push({ id: x[0], title: x[1], date: x[2], ended: !!x[3], brand: x[4] || '', gtins: [gtinShow(k)], partial: true });
      });
    });
    return out;
  }
  /* Rappels sans code-barres de la même marque qu'un produit scanné (nom Open Food Facts « Nom – Marque »).
     Une seule requête, sur le jeu « liste » (il contient les fiches sans code-barres). */
  function lookupByName(s, label, code) {
    var brand = splitName(label).brand;
    if (!s || !brand || !nameEntry(label, code)) return Promise.resolve([]);
    var where = s.map.brand ? 'search(' + s.map.brand + ',' + q(brand) + ')' : q(brand);
    return query(s, { where: where, limit: 50 }).catch(function () { return query(s, { where: q(brand), limit: 50 }); }).then(function (j) {
      return nameCandidates((j.results || []).map(function (r) { return toRecall(r, s); }), label, code);
    });
  }

  /* ---------- Tickets de caisse ----------
     Les libellés d'un ticket sont abrégés et sans code-barres (« FROM FRAIS HERB 150G »).
     On compare donc des mots : un mot abrégé correspond à un mot du rappel s'il en est le début.
     Le résultat reste une piste à vérifier (lot, date), jamais une certitude. */
  var TICKET_DAYS = 90;      // durée de surveillance d'un ticket
  var TICKET_BEFORE = 60;    // rappels publiés jusqu'à 60 jours avant l'achat
  // Abréviations courantes que la règle du « début de mot » ne retrouve pas.
  var ABBR = { jb: 'jambon', lt: 'lait', stk: 'steak', pdt: 'pomme', vde: 'viande', bf: 'boeuf', yt: 'yaourt',
    fge: 'fromage', frge: 'fromage', ptt: 'petit', pt: 'petit', ecr: 'ecreme', chocol: 'chocolat',
    crf: 'carrefour' }; // « SAUCIS » : début de saucisse comme de saucisson, laissé tel quel (1.15.0)
  var STOP = {};
  ('de du des la le les et au aux a en pour avec sans sur par un une x g gr kg mg ml cl l cm pc pcs pce u lot lots bte boite ' +
   'sachet sach pack pqt paquet barq barquette fl flacon btl bouteille tranche tranches tr env promo remise prix net poids ' +
   'eur ttc ht mg mat matiere grasse grasses tva qte unite unites').split(' ').forEach(function (w) { STOP[w] = 1; });
  var WEAK = {};
  ('bio nature nat classique original origine saveur saveurs gout extra maxi mini format familial pur france francais ' +
   'marque nouveau nouvelle recette tradition traditionnel maison qualite selection premium')
    .split(' ').forEach(function (w) { WEAK[w] = 1; });
  var JUNK = new RegExp('\\b(total|sous total|s total|tva|cb|carte|bancaire|visa|mastercard|especes|rendu|monnaie|a payer|' +
    'montant|paiement|ticket|caisse|caissier|caissiere|hotesse|merci|bienvenue|siret|siren|rcs|naf|ape|tel|telephone|fax|www|' +
    'fidelite|cagnotte|points?|remises?|reduction|avantages?|economisez|economie|bon d achat|articles?|nombre|transaction|' +
    'autorisation|contrat|debit|credit|sans contact|magasin|horaires|ouvert|duplicata|client|solde|avoir|garantie|echange|' +
    'conservez|market|supermarche|hypermarche|avenue|av|rue|bd|boulevard|place|route|chemin|zac|za|zi|cedex|centre commercial|sa au capital|capital)\\b');

  function words(s) {
    return norm(s).replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2').split(' ');
  }
  // Mots utiles d'une ligne de ticket (abréviations développées, unités et nombres retirés).
  function ticketTokens(line) {
    var out = [];
    words(line).forEach(function (w) {
      if (!w || /^\d+$/.test(w)) return;
      if (/^[oitlzsb]{1,2}(cl|ml|kg)$/.test(w)) return; // 1.17.1 : « TOCL » = 70CL mal lu
      var t = ABBR[w] || w;
      if (STOP[t] || (t.length < 3 && !ABBR[w])) return;
      if (out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }
  var tokCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function recallTokens(r) {
    var c = tokCache && tokCache.get(r);
    if (c) return c;
    var all = [], brand = [];
    words([r.title, r.brand, r.models].join(' ')).forEach(function (w) {
      if (w.length >= 3 && !/^\d+$/.test(w) && !STOP[w] && all.indexOf(w) < 0) all.push(w);
    });
    words(r.brand).forEach(function (w) { if (w.length >= 3 && !STOP[w]) brand.push(w); });
    c = { all: all, brand: brand };
    if (tokCache) tokCache.set(r, c);
    return c;
  }
  function tokMatch(a, b) {
    if (a === b) return true;
    if (a.length < 3 || b.length < 3) return false;
    return a.length < b.length ? b.indexOf(a) === 0 : a.indexOf(b) === 0;
  }
  /* Mot de ticket face à un mot de fiche (1.15.0) : début de mot, ou
     - abréviation sans voyelles (« FRMG » → fromage, « BLC » → blanc, « PRC » → porc) : mêmes premières lettres,
       lettres dans l'ordre, au moins la moitié du mot, une voyelle au plus ;
     - une lettre mal lue (« STRASBOURQ », « CHEVRF ») pour un mot de 6 lettres ou plus. */
  function abbrevOf(a, b) {
    if (a.length < 3 || a.length >= b.length || a.charAt(0) !== b.charAt(0) || a.length * 2 < b.length) return false;
    if ((a.match(/[aeiouy]/g) || []).length > 1) return false;
    for (var i = 0, j = 0; i < a.length; i++) { j = b.indexOf(a.charAt(i), j); if (j < 0) return false; j++; }
    return true;
  }
  function oneTypo(a, b) {
    if (a.length < 6 || b.length < 6 || Math.abs(a.length - b.length) > 1 || a.charAt(0) !== b.charAt(0)) return false;
    var i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) {
      if (a.charAt(i) === b.charAt(j)) { i++; j++; continue; }
      if (++d > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return d + (a.length - i) + (b.length - j) <= 1;
  }
  /* 1.17.1 : deux lettres de même forme mal lues dans un mot de 6 lettres ou plus (« BACAROT » → bacardi :
     d lu o, i lu t), police étroite des caisses. Seules ces paires comptent, la première lettre doit être juste. */
  var LOOKALIKE = { do: 1, oq: 1, co: 1, cg: 1, ef: 1, il: 1, it: 1, ft: 1, uv: 1, hn: 1, mn: 1, bh: 1, pr: 1 }; // paires en ordre alphabétique
  function lookAlike(a, b) {
    if (a.length < 6 || a.length !== b.length || a.charAt(0) !== b.charAt(0)) return false;
    var d = 0;
    for (var i = 1; i < a.length; i++) {
      var p = a.charAt(i), q = b.charAt(i);
      if (p === q) continue;
      if (!LOOKALIKE[p < q ? p + q : q + p] || ++d > 2) return false;
    }
    return d > 0;
  }
  function tokTicket(t, x) { return tokMatch(t, x) || abbrevOf(t, x) || oneTypo(t, x) || lookAlike(t, x); }
  function lineScore(toks, rt) {
    if (!toks.length) return null;
    var tot = 0, got = 0, brandHit = false;
    toks.forEach(function (t) {
      var w = WEAK[t] ? 0.5 : 1;
      tot += w;
      if (rt.all.some(function (x) { return tokTicket(t, x); })) {
        got += w;
        if (rt.brand.some(function (x) { return tokTicket(t, x); })) brandHit = true;
      }
    });
    var ratio = got / tot;
    // Au moins deux mots en commun, ou une marque distinctive seule sur la ligne (« NUTELLA 400G »).
    var ok = (got >= 2 && ratio >= 0.6) || (toks.length === 1 && toks[0].length >= 6 && brandHit);
    return ok ? { v: got + ratio, full: got >= 2 && ratio >= 0.85, brand: brandHit } : null;
  }
  function isoDay(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function ticketUntil(t) {
    var d = isoDay(t.date) || new Date(t.at || Date.now());
    return new Date(d.getTime() + TICKET_DAYS * 86400000);
  }
  function activeTickets(list) {
    var now = Date.now();
    return (list || []).filter(function (t) { return t && t.lines && ticketUntil(t).getTime() >= now; });
  }
  // Meilleure ligne du ticket pour un rappel, ou null. store : 2 vendu dans l'enseigne, 1 large ou inconnu, 0 autre.
  function ticketMatch(t, r) {
    if (!t || !r || (t.dismissed && t.dismissed.indexOf(r.id) >= 0)) return null;
    var buy = isoDay(t.date), pub = parseDate(r.date);
    if (buy && pub && pub.getTime() < buy.getTime() - TICKET_BEFORE * 86400000) return null;
    var rt = recallTokens(r), best = null;
    function test(line, text) {
      var sc = lineScore(ticketTokens(text), rt);
      if (sc && (!best || sc.v > best.v)) best = { line: line, v: sc.v, full: sc.full, brand: sc.brand };
    }
    t.lines.forEach(function (line) { test(line, line); });
    (t.alt || []).forEach(function (a) { if (t.lines.indexOf(a[0]) >= 0) test(a[0], a[1]); }); // texte lu avant une correction apprise
    // Code-barres probable de la ligne (catalogue Open Food Facts, t.codes) présent dans la fiche.
    var byCode = ticketCodeHit(t, r);
    if (!best && !byCode) return null;
    var store = t.store ? (soldAt(r, t.store) ? 2 : isBroad(r) ? 1 : 0) : 1;
    if (byCode && (!best || best.line !== byCode.line || !best.full)) {
      // Produit reconnu avec certitude dans le catalogue (ligne entière, marque) et code présent dans la fiche.
      var sure = byCode.full && store > 0;
      return { r: r, line: byCode.line, store: store, level: sure ? 'forte' : 'possible', v: 3 + store, via: 'code', code: byCode.code, cname: byCode.name };
    }
    // « Forte » : presque tous les mots de la ligne retrouvés, et la marque ou l'enseigne confirme.
    var forte = best.full && store > 0 && (best.brand || store === 2 || !!byCode);
    var out = { r: r, line: best.line, store: store, level: forte ? 'forte' : 'possible', v: best.v + store + (byCode ? 1 : 0) };
    if (byCode) { out.via = 'code'; out.code = byCode.code; out.cname = byCode.name; }
    return out;
  }
  function ticketCodeHit(t, r) {
    if (!t.codes || !t.codes.length || !r.gtins || !r.gtins.length) return null;
    var set = {};
    r.gtins.forEach(function (g) { set[stripZ(g)] = 1; });
    for (var i = 0; i < t.codes.length; i++) {
      var c = t.codes[i];
      for (var j = 0; j < (c.codes || []).length; j++) {
        if (set[stripZ(c.codes[j])]) return { line: c.line, code: c.codes[j], name: c.name, full: !!c.full };
      }
    }
    return null;
  }

  /* ---------- Catalogue Open Food Facts (1.19.0) ----------
     Fichier off/catalogue-fr.tsv.gz de la branche « donnees », reconstruit chaque semaine : produits vendus en France
     les plus scannés (code, nom, marque, quantité ; ODbL, contributeurs d'Open Food Facts). Sert à donner le nom
     d'un produit scanné sans connexion, et à retrouver le code-barres probable d'une ligne de ticket. */
  function skel(w) { return w.charAt(0) + w.slice(1).replace(/[aeiouy]/g, ''); }
  function parseCatalogue(text) {
    var rows = [], byCode = new Map(), keys = new Map();
    String(text || '').split('\n').forEach(function (l) {
      var p = l.split('\t');
      if (p.length < 2 || !/^\d{8,14}$/.test(p[0]) || !p[1]) return;
      var i = rows.length, toks = [];
      rows.push({ code: p[0], name: p[1], brand: p[2] || '', qty: p[3] || '' });
      byCode.set(stripZ(p[0]), i);
      words(p[1] + ' ' + (p[2] || '')).forEach(function (w) {
        if (w.length < 3 || /^\d+$/.test(w) || STOP[w]) return;
        [w.slice(0, 3), '~' + skel(w).slice(0, 2)].forEach(function (k) {
          if (toks.indexOf(k) >= 0) return;
          toks.push(k);
          var a = keys.get(k); if (!a) keys.set(k, a = []); a.push(i);
        });
      });
    });
    return { rows: rows, byCode: byCode, keys: keys, count: rows.length };
  }
  function catalogueProduct(cat, code) {
    if (!cat || !code) return null;
    var i = cat.byCode.get(stripZ(code));
    return i == null ? null : cat.rows[i];
  }
  function catalogueName(cat, code) {
    var p = catalogueProduct(cat, code);
    return p ? [p.name + (p.qty && p.name.indexOf(p.qty) < 0 ? ' ' + p.qty : ''), p.brand.split(',')[0]].filter(Boolean).join(' – ') : '';
  }
  var rowTokCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function rowTokens(p) {
    var c = rowTokCache && rowTokCache.get(p);
    if (c) return c;
    c = recallTokens({ title: p.name, brand: p.brand.split(',')[0], models: '' });
    if (rowTokCache) rowTokCache.set(p, c);
    return c;
  }
  // Produit du catalogue le plus probable pour une ligne de ticket : ligne presque entièrement retrouvée, et nettement
  // devant les autres noms. Plusieurs codes quand le même nom existe en plusieurs formats (5 au plus).
  function ticketProduct(line, cat) {
    var toks = ticketTokens(line);
    if (!cat || !toks.length) return null;
    var hits = new Map();
    toks.forEach(function (t) {
      var seen = {};
      [t.slice(0, 3), '~' + skel(t).slice(0, 2)].forEach(function (k) {
        (cat.keys.get(k) || []).forEach(function (i) { if (!seen[i]) { seen[i] = 1; hits.set(i, (hits.get(i) || 0) + 1); } });
      });
    });
    var need = toks.length === 1 ? 1 : 2, cand = [];
    hits.forEach(function (n, i) { if (n >= need) cand.push(i); });
    if (cand.length > 4000) { cand.sort(function (a, b) { return hits.get(b) - hits.get(a); }); cand = cand.slice(0, 4000); }
    var scored = [];
    cand.forEach(function (i) {
      var p = cat.rows[i], rt = rowTokens(p), sc = lineScore(toks, rt);
      // Un seul mot distinctif sur la ligne (« NUTELLA 400G ») et un nom d'un seul mot : même produit.
      if (!sc && toks.length === 1 && toks[0].length >= 5) {
        var own = rt.all.filter(function (x) { return rt.brand.indexOf(x) < 0; });
        if (own.length === 1 && tokTicket(toks[0], own[0])) sc = { v: 1.5, full: true, brand: false };
      }
      if (sc && (sc.full || sc.brand)) scored.push({ p: p, v: sc.v + (sc.brand ? 0.5 : 0), full: sc.full });
    });
    if (!scored.length) return null;
    scored.sort(function (a, b) { return b.v - a.v; });
    var best = scored[0], key = norm(best.p.name), same = scored.filter(function (x) { return x.v >= best.v - 1e-9 && norm(x.p.name) === key; });
    // Quantité imprimée sur le ticket (« 400G », « 70CL ») : garde le format correspondant s'il existe.
    var q = qtyKey(line), sized = q ? same.filter(function (x) { return qtyKey(x.p.qty + ' ' + x.p.name) === q; }) : [];
    if (sized.length) { same = sized; best = sized[0]; }
    var rival = scored.find(function (x) { return norm(x.p.name) !== key; });
    if (rival && rival.v > best.v - 0.3) return null; // deux produits différents aussi probables : pas de code
    return { line: line, name: catalogueName(cat, best.p.code), codes: same.slice(0, 5).map(function (x) { return x.p.code; }), full: best.full, v: best.v };
  }
  function qtyKey(s) {
    var m = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|cl|ml|l|lt)\b/i.exec(String(s || '').replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0'));
    if (!m) return '';
    var n = parseFloat(m[1].replace(',', '.')), u = m[2].toLowerCase();
    if (u === 'kg') { n *= 1000; u = 'g'; } else if (u === 'gr') u = 'g';
    else if (u === 'l' || u === 'lt') { n *= 1000; u = 'ml'; } else if (u === 'cl') { n *= 10; u = 'ml'; }
    return Math.round(n) + u;
  }
  function ticketCodes(lines, cat) {
    var out = [];
    (lines || []).forEach(function (l) { var m = ticketProduct(l, cat); if (m) out.push(m); });
    return out;
  }
  function ticketMatches(t, recs) {
    var out = [];
    dedupe(recs || []).forEach(function (r) { var m = ticketMatch(t, r); if (m) out.push(m); });
    return out.sort(function (a, b) { return (a.level === b.level ? 0 : a.level === 'forte' ? -1 : 1) || b.v - a.v; });
  }
  /* ---------- Nettoyage de la lecture OCR (1.15.0) ----------
     Les libellés d'un ticket sont imprimés en MAJUSCULES ; l'OCR ajoute autour des bouts de mots en minuscules
     (reflets, plis, bord du papier). Quand le texte ressemble à un ticket en majuscules, on garde dans chaque ligne
     la plus longue suite de mots en majuscules, puis on retire prix, « EUR », code TVA et lettres isolées. */
  // Mot en majuscules (ou chiffres, ou ponctuation seule) : peut faire partie d'un libellé.
  // Les lettres mal lues passent parfois en minuscule (« VaQuAt ») : il suffit d'autant de majuscules que de minuscules.
  // Un mot de une ou deux lettres doit être tout en majuscules (« Le », « Ps » sont du bruit).
  function capsWord(w) {
    var lo = (w.match(/[a-zß-öø-ÿ]/g) || []).length, up = capsLetters(w);
    return up + lo <= 2 ? !lo : lo <= up;
  }
  function capsLetters(w) { return (w.match(/[A-ZÀ-ÖØ-Þ]/g) || []).length; }
  // Ticket imprimé en majuscules : au moins 3 lignes, et 40 % des lignes, avec un mot de 4 majuscules ou plus.
  // 1.15.1 : décidé sur les lignes de produits (celles qui portaient un prix) quand il y en a au moins 3 : un ticket
  // en minuscules (Lidl : « Steak haché 15% MG ») avec un en-tête et un pied en majuscules n'est pas en majuscules.
  // Une ligne compte si elle a un mot de 4 majuscules ou plus et au moins autant de majuscules que de minuscules.
  // 1.17.1 : liste des produits repérée (bornée par l'en-tête des colonnes) : 2 lignes suffisent (petit ticket).
  function capsTicket(raw, priced, bounded) {
    var cand = priced ? raw.filter(function (s) { return priced[s]; }) : [];
    if (cand.length < 3) cand = raw;
    var n = cand.filter(function (s) {
      return /(^|[^A-Za-zÀ-ÿ])[A-ZÀ-ÖØ-Þ]{4,}/.test(s) && capsLetters(s) >= (s.match(/[a-zß-öø-ÿ]/g) || []).length;
    }).length;
    return n >= (bounded ? Math.min(3, Math.max(2, cand.length)) : 3) && n >= cand.length * 0.6;
  }
  /* 1.17.1 : liste des produits = entre l'en-tête des colonnes (« TVA DESCRIPTION QTE x P.U. MONTANT TTC »)
     et la première ligne de total ou de paiement (« TOTAL ALIMENTAIRE », « 2 ARTICLE(S) TOTAL A PAYER ») qui suit
     un produit. Tout ce qui est en dessous (paiement, TVA, garantie, facture, QR code) est ignoré.
     Rend [début, fin, bornée par l'en-tête]. Sans ligne de total, le ticket entier (ancienne règle). */
  var TICKET_HEAD = /\b(descri\w*|designation|libelle|qte|quantite|montant ttc)\b/;
  var TICKET_END = /^(\S{1,3} )?(total|sous total ttc|a payer|net a payer)\b|\b(a payer|pay[ae]r|total ttc|total alimentaire|nombre d articles|\d+ articles?|articles? \d+)\b/;
  function ticketZone(raw, priced) {
    var start = 0, head = false, end = raw.length, i, seen = false;
    for (i = 0; i < raw.length; i++) {
      var n = norm(raw[i]);
      if (!head && !seen && TICKET_HEAD.test(n) && !priced[raw[i]]) { start = i + 1; head = true; continue; }
      if (seen && TICKET_END.test(n)) { end = i; break; }
      if (priced[raw[i]] || (head && /[A-Za-zÀ-ÿ]{3}/.test(raw[i]))) seen = true;
    }
    if (end === raw.length && !head) return [0, raw.length, false];
    return [start, end, head];
  }
  function capsRun(s) {
    var best = [], bestN = 0, cur = [], curN = 0;
    function close() { if (curN > bestN) { best = cur; bestN = curN; } cur = []; curN = 0; }
    s.split(' ').forEach(function (w) {
      if (capsWord(w)) { cur.push(w); curN += capsLetters(w); } else close();
    });
    close();
    return best.join(' ');
  }
  // Prix et quantités : « 1,89 EUR A », « 2X 2,30 EUR », « 1285 EUR » (virgule perdue), « 4,60 € ».
  function stripPrices(s) {
    return s.replace(/(^|\s)-?\d+\s?[.,]\s?\d{2}(?=\s|€|$).*$/i, '')
      .replace(/(^|\s)\d{2,5}\s*(€|eur\b).*$/i, '')
      .replace(/(^|\s)(€|eur)(\s.*)?$/i, '');
  }
  // Retire la ponctuation et les lettres isolées en début et en fin de libellé.
  function trimEdges(s) {
    var w = s.split(' ').filter(Boolean);
    var junk = function (x) { return !/[A-Za-zÀ-ÿ0-9]/.test(x) || /^[A-Za-zÀ-ÿ]$/.test(x.replace(/[^A-Za-zÀ-ÿ0-9]/g, '')); };
    while (w.length && junk(w[0])) w.shift();
    while (w.length && junk(w[w.length - 1])) w.pop();
    return w.join(' ');
  }
  // Libellé plausible : un mot d'au moins 4 lettres, ou 8 lettres en tout.
  function plausible(s) {
    var ws = norm(s).split(' '), all = ws.join('').replace(/\d/g, '').length;
    return all >= 8 || ws.some(function (w) { return w.replace(/\d/g, '').length >= 4; });
  }
  // Enseigne mal lue (« terRmarché ») : distance d'édition faible avec un nom d'enseigne d'un seul mot.
  function editDist(a, b) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  function fuzzyStore(line) {
    var ns = norm(line).split(' '), ws = [];
    // Mots seuls et paires de mots collées : l'OCR coupe parfois le nom en deux.
    ns.forEach(function (w, i) { ws.push(w); if (i + 1 < ns.length) ws.push(w + ns[i + 1]); });
    ws = ws.filter(function (w) { return w.length >= 5 && !/\d/.test(w); });
    // 1.15.1 : noms courts lus avec des lettres de même forme (« IIDI » pour LIDL, « C0RA » pour CORA).
    var shape = function (w) { return w.replace(/[l1!|]/g, 'i').replace(/0/g, 'o').replace(/rn/g, 'm'); };
    for (var i = 0; i < ENSEIGNES.length; i++) {
      var k = ENSEIGNES[i][0];
      if (/-/.test(k)) continue;
      if (k.length >= 4 && ns.some(function (w) { return w.length === k.length && shape(w) === shape(k); })) return k;
      if (k.length < 7) continue;
      var tol = Math.floor(k.length / 4) + 1;
      for (var j = 0; j < ws.length; j++) if (Math.abs(ws[j].length - k.length) <= tol && editDist(ws[j], k) <= tol) return k;
    }
    return '';
  }

  /* Lettres prises pour des chiffres au milieu d'un mot (« CH0COLAT », « B1O », « 0EUFS ») : remises en lettres.
     Les quantités (« 250G », « 6X1,5L », « 5%MG ») ne sont pas touchées : le chiffre doit être entouré de lettres. */
  var OCR_DIGIT = { '0': 'O', '1': 'I', '5': 'S', '8': 'B' };
  /* 1.17.1 : quantité dont les chiffres sont lus comme des lettres (« T0CL » pour 70CL, « 5OOG » pour 500G) :
     un mot fait de chiffres et de lettres de même forme, terminé par une unité, avec au moins un vrai chiffre. */
  var OCR_LETTER = { O: '0', o: '0', T: '7', I: '1', l: '1', S: '5', B: '8', Z: '2' };
  function ocrFix(s) {
    return String(s || '')
      .replace(/(^|\s)(?=[0-9OoTIlSBZ]*\d)([0-9OoTIlSBZ]{1,4})(CL|ML|KG|G|L|cl|ml|kg|g)(?=\s|$)/g,
        function (m, sp, q, u) { return sp + q.replace(/[OoTIlSBZ]/g, function (c) { return OCR_LETTER[c]; }) + u; })
      .replace(/([A-Za-zÀ-ÿ])([0158])(?=[A-Za-zÀ-ÿ])/g, function (m, a, d) { return a + OCR_DIGIT[d]; })
      .replace(/(^|\s)0(?=[A-Za-zÀ-ÿ]{3})/g, '$1O');
  }
  /* Ligne lue par l'OCR : signes isolés de part et d'autre des colonnes (« A    Salade iceberg   4,98 A   j »)
     retirés, puis tout ce qui suit le prix. */
  function ocrLine(s) {
    var t = String(s || '').replace(/^\s*(\S{1,2}\s{2,})+(?=\S{2})/, '').replace(/(\s{2,}\S{1,2})+\s*$/, '');
    // 1.17.1 : colonne du prix mal lue (« BACARDI 97088    :    « Ma.65e ») : après un libellé d'au moins 4 lettres,
    // un écart de 4 espaces ou plus suivi de centimes (« .65 », « 3.196 » pour 3.19€) marque le début de la colonne des prix.
    var re = /\s{4,}/g, g;
    while ((g = re.exec(t))) {
      var head = t.slice(0, g.index), rest = t.slice(g.index + g[0].length);
      if ((head.match(/[A-Za-zÀ-ÿ]/g) || []).length < 4) continue;
      if (/[.,:]\s?\d{2}/.test(rest) && !/[A-Za-zÀ-ÿ]{4}/.test(rest)) { t = head; break; }
    }
    t = ocrFix(t.replace(/\s+/g, ' ').trim());
    // Premier prix après au moins 4 lettres : la suite (taux de TVA, code, débris) est retirée.
    // « 3.196 » en fin de ligne : 3.19 suivi du symbole € lu comme un 6.
    var m = t.match(/^(.*?[A-Za-zÀ-ÿ].*?[A-Za-zÀ-ÿ].*?[A-Za-zÀ-ÿ].*?[A-Za-zÀ-ÿ].*?)\s+-?\d{1,4}\s?[.,]\s?\d{2}(?:6$)?(?![\dA-Za-zÀ-ÿ%])(\s*(€|eur|e)\b)?.*$/i);
    if (m && !/\d\s?[.,]\s?\d{2}\s*$/.test(m[1])) t = m[1];
    return t.trim();
  }
  // Texte brut (OCR ou collé) -> { store, date, lines }.
  function ticketParse(text) {
    var src = String(text || '').split(/\r?\n/), priced = {};
    var raw = src.map(function (l) {
      var t = ocrLine(l);
      if (t && /\d\s?[.,]\s?\d{2}/.test(l)) priced[t] = 1; // la ligne d'origine portait un prix
      return t;
    }).filter(Boolean);
    var store = '', date = '', lines = [], storeLine = -1;
    var edge = raw.slice(0, 8).concat(raw.slice(-6));
    // Enseigne : celle qui apparaît le plus haut (« INTERMARCHE » avant « AV DU GENERAL LECLERC »).
    // Les 8 premières lignes acceptent aussi un nom mal lu (« VIT ERMANCHE »).
    for (var l = 0; l < edge.length && !store; l++) {
      for (var i = 0; i < ENSEIGNES.length && !store; i++) {
        if (ENSEIGNES[i][2].test(' ' + norm(edge[l]) + ' ')) store = ENSEIGNES[i][0];
      }
      if (!store && l < 8 && l < raw.length && (store = fuzzyStore(edge[l]))) storeLine = l;
    }
    var now = new Date();
    raw.some(function (s) {
      var m = s.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})\b/);
      if (!m) return false;
      var y = +m[3] < 100 ? 2000 + +m[3] : +m[3], d = new Date(y, +m[2] - 1, +m[1]);
      if (d.getMonth() !== +m[2] - 1 || d > now || now - d > 730 * 86400000) return false;
      date = y + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
      return true;
    });
    var zone = ticketZone(raw, priced);
    var caps = capsTicket(raw.slice(zone[0], zone[1]), priced, zone[2]);
    raw.forEach(function (s, idx) {
      if (idx < zone[0] || idx >= zone[1]) return; // 1.17.1 : en-tête et pied du ticket
      var n = ' ' + norm(s) + ' ';
      if (idx === storeLine && ticketTokens(s).length <= 3 && !priced[s] && !/\d[.,]\d{2}/.test(s)) return; // en-tête mal lu
      if (JUNK.test(n)) return;
      if (/\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\b([01]?\d|2[0-3])[:hH][0-5]\d\b/.test(s)) return; // date, heure (« 37:88 » n'en est pas une)
      // Code postal : seulement hors de la liste des produits (« 37.5% » lu « 97088 » dans un libellé).
      if (!zone[2] && /\b\d{5}\b/.test(s)) return;
      // Ligne d'en-tête qui ne contient que le nom de l'enseigne (« CARREFOUR MARKET »).
      if (store && soldAt({ distrib: s }, store) && ticketTokens(s).length <= 3 && !priced[s] && !/\d[.,]\d{2}/.test(s)) return;
      var clean = caps ? capsRun(s) : s;
      if (caps) clean = clean.replace(/(^|\s)[.,](?=\s|$)/g, ' ');
      clean = stripPrices(clean.replace(/[|_~=*+#©®°“”"«»;]+/g, ' ').replace(/\s+/g, ' ').trim())
        .replace(/^\s*\d+\s*[x*]\s+/i, '')                                            // « 2 x » en début de ligne
        .replace(/([A-ZÀ-Þa-zß-ÿ])\.(?=[A-ZÀ-Þa-zß-ÿ])/g, '$1 ')                     // LAIT.FEUIL.MOUS -> LAIT FEUIL MOUS
        .replace(/\s+/g, ' ').trim();
      if (caps) clean = trimEdges(clean.replace(/(^|\s)[.,'’`:\-–—]+(?=\S)/g, '$1').replace(/[.,'’`:\-–—]+$/g, ''))
        .replace(/^\d\s+(?=[A-ZÀ-Þ])/, '').toUpperCase();                         // quantité isolée devant le libellé
      var letters = (clean.match(/[A-Za-zÀ-ÿ]/g) || []).length;
      if (letters < 4 || !ticketTokens(clean).length || (caps && !plausible(clean))) return;
      if (lines.indexOf(clean) < 0) lines.push(clean);
    });
    return { store: store, date: date, lines: lines.slice(0, 80) };
  }

  /* ---------- Préparation de la photo du ticket (1.15.0) ----------
     Fonctions pures sur des niveaux de gris (un octet par pixel), testées sous Node ; app.js fait le dessin.
     1. ocrCrop : repère le papier (zone claire la plus grande) sur une petite image, pour ne lire que le ticket ;
     2. ocrScale : agrandit ou réduit le ticket à 1400 px de large (texte assez grand), 5 Mpx au plus ;
     3. ocrClean : retire ombres et jaunissement (fond estimé localement), puis noir franc et blanc pur. */
  var OCR_WIDTH = 1400, OCR_PIXELS = 5e6;
  function otsu(g) {
    var h = new Array(256).fill(0), n = g.length, i, sum = 0, sumB = 0, wB = 0, best = 0, t = 128;
    for (i = 0; i < n; i++) h[g[i]]++;
    for (i = 0; i < 256; i++) sum += i * h[i];
    for (i = 0; i < 256; i++) {
      wB += h[i];
      if (!wB || wB === n) continue;
      sumB += i * h[i];
      var mB = sumB / wB, mF = (sum - sumB) / (n - wB), v = wB * (n - wB) * (mB - mF) * (mB - mF);
      if (v > best) { best = v; t = i; }
    }
    return t;
  }
  // Rectangle du ticket {x, y, w, h} en fractions de l'image, ou null (papier introuvable : on garde tout).
  function ocrCrop(g, w, h) {
    var t = otsu(g), lab = new Int32Array(w * h), stack = [], best = 0, box = null, id = 0, i;
    for (i = 0; i < w * h; i++) {
      if (lab[i] || g[i] <= t) continue;
      id++; var n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
      lab[i] = id; stack.push(i);
      while (stack.length) {
        var p = stack.pop(), x = p % w, y = (p - x) / w;
        n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && !lab[p - 1] && g[p - 1] > t) { lab[p - 1] = id; stack.push(p - 1); }
        if (x < w - 1 && !lab[p + 1] && g[p + 1] > t) { lab[p + 1] = id; stack.push(p + 1); }
        if (y > 0 && !lab[p - w] && g[p - w] > t) { lab[p - w] = id; stack.push(p - w); }
        if (y < h - 1 && !lab[p + w] && g[p + w] > t) { lab[p + w] = id; stack.push(p + w); }
      }
      if (n > best) { best = n; box = [x0, y0, x1, y1]; }
    }
    if (!box) return null;
    var bw = box[2] - box[0] + 1, bh = box[3] - box[1] + 1;
    // Papier trop petit (reflet) ou image presque entière (fond clair) : pas de recadrage.
    if (best < 0.06 * w * h || bw * bh > 0.9 * w * h) return null;
    // Marge assez large pour que le redressement (jusqu’à 10°) ne coupe pas les coins du ticket.
    var mx = bw * 0.06 + 2, my = bh * 0.05 + 2;
    var x = Math.max(0, box[0] - mx), y = Math.max(0, box[1] - my);
    return { x: x / w, y: y / h, w: (Math.min(w, box[2] + 1 + mx) - x) / w, h: (Math.min(h, box[3] + 1 + my) - y) / h };
  }
  // Facteur d'échelle pour une zone de cw × ch pixels.
  function ocrScale(cw, ch) {
    var k = Math.min(OCR_WIDTH / cw, Math.sqrt(OCR_PIXELS / (cw * ch)), 2.5);
    return k > 0 && isFinite(k) ? k : 1;
  }
  // Fond local (maximum par cellule, élargi et lissé), division, puis étirement du contraste. Modifie g.
  function ocrClean(g, w, h) {
    var c = Math.max(8, Math.round(Math.min(w, h) / 40)), cw = Math.ceil(w / c), ch = Math.ceil(h / c);
    var mx = new Float32Array(cw * ch), bg = new Float32Array(cw * ch), i, x, y, cx, cy;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = ((y / c) | 0) * cw + ((x / c) | 0);
      if (g[y * w + x] > mx[i]) mx[i] = g[y * w + x];
    }
    // Élargi sur 3 × 3 cellules (une cellule couverte de texte prend le papier voisin), puis lissé.
    var tmp = new Float32Array(cw * ch);
    for (cy = 0; cy < ch; cy++) for (cx = 0; cx < cw; cx++) {
      var m = 0;
      for (y = Math.max(0, cy - 1); y <= Math.min(ch - 1, cy + 1); y++) for (x = Math.max(0, cx - 1); x <= Math.min(cw - 1, cx + 1); x++) if (mx[y * cw + x] > m) m = mx[y * cw + x];
      tmp[cy * cw + cx] = m;
    }
    for (cy = 0; cy < ch; cy++) for (cx = 0; cx < cw; cx++) {
      var s = 0, n = 0;
      for (y = Math.max(0, cy - 1); y <= Math.min(ch - 1, cy + 1); y++) for (x = Math.max(0, cx - 1); x <= Math.min(cw - 1, cx + 1); x++) { s += tmp[y * cw + x]; n++; }
      bg[cy * cw + cx] = Math.max(24, s / n);
    }
    var hist = new Array(256).fill(0);
    for (y = 0; y < h; y++) {
      var fy = Math.min(ch - 1.001, Math.max(0, (y + 0.5) / c - 0.5)), y0 = fy | 0, ay = fy - y0, y1 = Math.min(ch - 1, y0 + 1);
      for (x = 0; x < w; x++) {
        var fx = Math.min(cw - 1.001, Math.max(0, (x + 0.5) / c - 0.5)), x0 = fx | 0, ax = fx - x0, x1 = Math.min(cw - 1, x0 + 1);
        var b = (bg[y0 * cw + x0] * (1 - ax) + bg[y0 * cw + x1] * ax) * (1 - ay) + (bg[y1 * cw + x0] * (1 - ax) + bg[y1 * cw + x1] * ax) * ay;
        var v = Math.min(255, Math.round(255 * g[y * w + x] / b));
        g[y * w + x] = v; hist[v]++;
      }
    }
    // Encre : 0,5 % des pixels les plus sombres → noir ; papier (92 % du fond) → blanc.
    var lo = 0, acc = 0, n0 = w * h * 0.005;
    while (lo < 200 && acc + hist[lo] < n0) acc += hist[lo++];
    var hi = 235;
    if (hi - lo < 40) lo = hi - 40;
    var lut = new Uint8Array(256);
    for (i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, Math.round((i - lo) * 255 / (hi - lo))));
    for (i = 0; i < w * h; i++) g[i] = lut[g[i]];
    return g;
  }

  /* Inclinaison du texte en degrés (−10 à +10) : l'angle qui aligne le mieux l'encre en lignes horizontales.
     Calcul sur 1 pixel sur `step` pour rester rapide sur le téléphone. */
  function ocrSkew(g, w, h) {
    var step = Math.max(1, Math.round(w / 500)), pts = [], x, y;
    for (y = 0; y < h; y += step) for (x = 0; x < w; x += step) if (g[y * w + x] < 110) pts.push(x, y);
    if (pts.length < 200) return 0;
    var best = 0, bestV = -1, a, rows = Math.ceil((w + h) / step) + 2;
    function variance(deg) {
      var r = deg * Math.PI / 180, s = Math.sin(r), c = Math.cos(r), bins = new Float64Array(rows), i, sum = 0, sq = 0;
      for (i = 0; i < pts.length; i += 2) {
        var b = Math.round((pts[i + 1] * c - pts[i] * s) / step + w / step);
        if (b >= 0 && b < rows) bins[b]++;
      }
      for (i = 0; i < rows; i++) { sum += bins[i]; sq += bins[i] * bins[i]; }
      return sq / rows - (sum / rows) * (sum / rows);
    }
    for (a = -10; a <= 10; a += 0.5) { var v = variance(a); if (v > bestV) { bestV = v; best = a; } }
    for (a = best - 0.4; a <= best + 0.4; a += 0.1) { var v2 = variance(a); if (v2 > bestV) { bestV = v2; best = a; } }
    return Math.round(best * 10) / 10;
  }
  // Tourne l'image de `deg` degrés autour de son centre (bilinéaire, coins remplis de blanc). Nouveau tableau.
  function ocrRotate(g, w, h, deg) {
    var r = -deg * Math.PI / 180, s = Math.sin(r), c = Math.cos(r), out = new Uint8ClampedArray(w * h), cx = w / 2, cy = h / 2, x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var sx = c * (x - cx) - s * (y - cy) + cx, sy = s * (x - cx) + c * (y - cy) + cy;
      var x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { out[y * w + x] = 255; continue; }
      var ax = sx - x0, ay = sy - y0, p = y0 * w + x0;
      out[y * w + x] = (g[p] * (1 - ax) + g[p + 1] * ax) * (1 - ay) + (g[p + w] * (1 - ax) + g[p + w + 1] * ax) * ay;
    }
    return out;
  }

  /* ---------- Détection renforcée (1.14.0) ----------
     Trois filets en plus du code-barres exact, tous présentés comme des pistes à vérifier :
     1. le NOM : un rappel sans code-barres (vrac, coupe, fruits et légumes) dont le nom et la marque
        ressemblent à un produit suivi, scanné ou écrit à la main ;
     2. les codes à PRIX OU POIDS VARIABLE (étiquettes de balance, EAN-13 commençant par 2) : seul le code
        article (7 premiers chiffres) est comparé, le reste change à chaque étiquette ;
     3. les SCANS RÉCENTS : surveillés 30 jours (réglable) même s'ils ne sont pas suivis. */
  var DAY = 86400000;
  var SCAN_DAYS = [30, 60, 90, 0], SCAN_DEFAULT = 30, SHOW_HISTORY = 30, MAX_HISTORY = 200;
  var MAX_NAMES = 30, MAX_NAME_ENTRIES = 120;
  var PRODUCT_WHY = ['produit', 'scan', 'variable', 'nom'];

  // Code article d'une étiquette à prix ou poids variable, '' sinon. Code article tout à zéro : ignoré (code factice).
  function variableKey(code) {
    var k = balance(code);
    return k && validGTIN(k) ? k.slice(0, 7) : '';
  }
  // Étiquette de balance remise à 13 chiffres (préfixe 2x, ou 02 depuis la 1.25.1), '' sinon.
  function balance(code) {
    var k = stripZ(code);
    if (k.length !== 12 && k.length !== 13) return '';
    k = k.padStart(13, '0');
    if (!/^(2|02)/.test(k) || /^0+$/.test(k.charAt(0) === '0' ? k.slice(2, 7) : k.slice(1, 7))) return '';
    return k;
  }
  /* Code article cité par une fiche (1.25.1). Les fiches donnent souvent un modèle au prix à zéro, sans clé juste :
     « 0207511000000 » (saint-nectaire, fiche 2026-12-0273). Ce n'est pas un code-barres, mais l'article est lisible. */
  function articleKey(code) {
    var k = balance(code);
    return k && (validGTIN(k) || /^.{7}0{5}/.test(k)) ? k.slice(0, 7) : '';
  }
  function recallArticles(r) {
    var out = [];
    (r.gtins || []).concat(identSegs(r.ident).map(function (s) { return s.split('$')[0].replace(/\s/g, ''); })).forEach(function (c) {
      var v = /^\d{12,13}$/.test(c) ? articleKey(c) : '';
      if (v && out.indexOf(v) < 0) out.push(v);
    });
    return out;
  }
  function variableMatches(recs, code) {
    var v = variableKey(code);
    return v ? (recs || []).filter(function (r) { return recallArticles(r).indexOf(v) >= 0; }) : [];
  }

  function scanDays(prefs) { var d = prefs && prefs.scanDays; return SCAN_DAYS.indexOf(d) >= 0 ? d : SCAN_DEFAULT; }
  // Scans encore surveillés (moins de N jours).
  function recentScans(history, prefs, now) {
    var days = scanDays(prefs), lim = (now || Date.now()) - days * DAY;
    if (!days) return [];
    return (history || []).filter(function (h) { return h && stripZ(h.code) && (h.at || 0) >= lim; });
  }
  // Historique : les 30 derniers scans affichés, plus ceux encore surveillés (200 au plus).
  function keepHistory(history, prefs, now) {
    var lim = (now || Date.now()) - scanDays(prefs) * DAY;
    return (history || []).filter(function (h, i) { return i < SHOW_HISTORY || (h.at || 0) >= lim; }).slice(0, MAX_HISTORY);
  }
  function addScan(history, code, prefs, now) {
    now = now || Date.now();
    var k = stripZ(code), prev = null;
    var rest = (history || []).filter(function (h) { if (stripZ(h.code) === k) { prev = h; return false; } return true; });
    return keepHistory([{ code: String(code), at: now, name: prev ? prev.name || '' : '' }].concat(rest), prefs, now);
  }
  // Un scan ne déclenche une alerte que pour un rappel publié APRÈS lui (avant, le résultat du scan l'a montré).
  function afterScan(r, at) { var d = parseDate(r && r.date); return !d || !at || d.getTime() > at; }

  // Nom d'Open Food Facts enregistré au scan : « Nom – Marque ».
  function splitName(label) {
    var s = String(label || '').trim(), i = s.lastIndexOf(' – ');
    return i > 0 ? { name: s.slice(0, i).trim(), brand: s.slice(i + 3).trim() } : { name: s, brand: '' };
  }
  /* Entrée comparable (partagée avec la veille Android) : n libellé, t mots, w poids (0,5 pour un mot faible),
     b mots de la marque connue, c 1 si le produit a un code-barres. */
  function nameEntry(label, code) {
    var sp = code ? splitName(label) : { name: String(label || '').trim(), brand: '' };
    var t = ticketTokens(sp.name + ' ' + sp.brand);
    if (!t.length) return null;
    return { n: String(label || '').trim().slice(0, 80), t: t, w: t.map(function (x) { return WEAK[x] ? 0.5 : 1; }),
      b: sp.brand ? ticketTokens(sp.brand) : [], c: code ? 1 : 0 };
  }
  /* Ressemblance entre une entrée et une fiche, ou null.
     - Produit avec code-barres et fiche avec codes-barres : le code a déjà tranché, pas de comparaison de nom.
     - Deux marques connues et différentes : aucune correspondance.
     - Au moins deux mots en commun et 60 % des mots de l'un ou de l'autre ; un seul mot suffit pour un nom
       écrit à la main d'un seul mot (« comté »).
     « forte » si la marque fait partie des mots retrouvés. Jamais une certitude. */
  function nameScore(e, r) {
    if (!e || !r || !e.t || !e.t.length) return null;
    if (e.c && r.gtins && r.gtins.length) return null;
    var rt = recallTokens(r);
    if (!rt.all.length) return null;
    if (e.b.length && rt.brand.length && !e.b.some(function (w) { return rt.brand.some(function (x) { return tokMatch(w, x); }); })) return null;
    var tot = 0, got = 0, brandHit = false, rtot = 0, rgot = 0;
    e.t.forEach(function (t, i) {
      tot += e.w[i];
      if (rt.all.some(function (x) { return tokMatch(t, x); })) {
        got += e.w[i];
        if (rt.brand.some(function (x) { return tokMatch(t, x); })) brandHit = true;
      }
    });
    rt.all.forEach(function (x) {
      var w = WEAK[x] ? 0.5 : 1;
      rtot += w;
      if (e.t.some(function (t) { return tokMatch(t, x); })) rgot += w;
    });
    var ratio = Math.max(got / tot, rtot ? rgot / rtot : 0);
    var ok = (got >= 2 && ratio >= 0.6) || (!e.c && e.t.length === 1 && e.t[0].length >= 4 && got >= 1);
    return ok ? { level: brandHit && got >= 2 ? 'forte' : 'possible', v: got + ratio } : null;
  }
  // Fiches en cours au nom proche d'un libellé, les plus ressemblantes d'abord.
  function nameCandidates(recs, label, code) {
    var e = nameEntry(label, code), out = [];
    if (!e) return out;
    dedupe(recs || []).forEach(function (r) {
      if (r.ended) return;
      var s = nameScore(e, r);
      if (s) out.push({ r: r, level: s.level, v: s.v });
    });
    return out.sort(function (a, b) { return b.v - a.v; });
  }
  function cleanNames(list) {
    var out = [];
    (list || []).forEach(function (n) {
      var s = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (s && nameEntry(s, '') && !out.some(function (x) { return norm(x) === norm(s); })) out.push(s);
    });
    return out.slice(0, MAX_NAMES);
  }

  // Ce qui est comparé à chaque fiche : produits suivis, scans récents, codes article, noms.
  function watchSets(products, history, prefs, now) {
    prefs = prefs || {};
    var prod = new Set(), scans = new Map(), vkeys = new Map(), names = [], recent = recentScans(history, prefs, now);
    function addVar(k, label) { var v = variableKey(k); if (v && !vkeys.has(v)) vkeys.set(v, label || gtinShow(k)); }
    function addName(label, code) {
      if (names.length >= MAX_NAME_ENTRIES) return;
      var e = nameEntry(label, code);
      if (e && !names.some(function (x) { return x.n === e.n; })) names.push(e);
    }
    (products || []).forEach(function (p) { var k = stripZ(p && p.code); if (k) { prod.add(k); addVar(k, p.name); } });
    recent.forEach(function (h) {
      var k = stripZ(h.code);
      if (prod.has(k)) return;
      if (!scans.has(k)) scans.set(k, h.at || 0);
      addVar(k, h.name);
    });
    cleanNames(prefs.watchNames).forEach(function (n) { addName(n, ''); });
    (products || []).forEach(function (p) { if (p && p.name) addName(p.name, p.code); });
    recent.forEach(function (h) { if (h.name) addName(h.name, h.code); });
    return { prod: prod, scans: scans, vkeys: vkeys, names: names };
  }
  /* Raison « produit » d'une fiche : produit suivi > scan récent > code article > nom. null si aucune.
     Code article : codes internes à chaque enseigne, donc ignoré pour une fiche vendue seulement ailleurs. */
  function productHit(r, w, keys) {
    if (!r || !w) return null;
    var gs = r.gtins || [], i, k, v, best = null;
    for (i = 0; i < gs.length; i++) if (w.prod.has(stripZ(gs[i]))) return { why: 'produit' };
    for (i = 0; i < gs.length; i++) { k = stripZ(gs[i]); if (w.scans.has(k)) return { why: 'scan', at: w.scans.get(k) }; }
    if (!keys || !keys.length || storeRank(r, keys) > 0) {
      if (w.vkeys.size) { gs = recallArticles(r); for (i = 0; i < gs.length; i++) { v = gs[i]; if (w.vkeys.has(v)) return { why: 'variable', via: w.vkeys.get(v) }; } }
    }
    w.names.forEach(function (e) {
      var s = nameScore(e, r);
      if (s && (!best || s.v > best.v)) best = { why: 'nom', via: e.n, level: s.level, v: s.v };
    });
    return best;
  }

  // Titre d'une alerte (application, service worker, notifications) : mêmes formules que VeilleRules.title().
  // who : proche concerné (1.22.0), seulement si aucun de mes propres produits ne l'est.
  function whyText(w, who, mine) {
    w = w || [];
    var has = function (x) { return w.indexOf(x) >= 0; };
    if (who && !mine) {
      var de = deNom(who), t = has('monde') ? 'Un produit ' + de + ' est rappelé hors de l’Union européenne'
        : has('europe') ? 'Un produit ' + de + ' est signalé dangereux en Europe'
        : has('lot') ? 'Fiche mise à jour : le lot ' + de + ' est concerné'
        : has('produit') ? 'Un produit ' + de + ' est rappelé'
        : has('foyer') ? 'Rappel important pour ' + who
        : has('variable') || has('nom') ? 'Rappel possible : un produit ' + de
        : has('ticket') ? 'Un rappel pourrait concerner un achat ' + de : '';
      if (t) return t;
    }
    return has('monde') ? 'Un de vos produits est rappelé hors de l’Union européenne'
      : has('europe') ? 'Un de vos produits est signalé dangereux en Europe'
      : has('lot') ? 'Fiche mise à jour : votre lot est concerné'
      : has('produit') ? 'Un de vos produits est rappelé'
      : has('scan') ? 'Un produit que vous avez scanné est rappelé'
      : has('foyer') ? 'Rappel important pour votre foyer'
      : has('variable') ? 'Rappel possible : un de vos produits pesés ou à la coupe'
      : has('nom') ? 'Rappel possible : même nom qu’un de vos produits'
      : has('ticket') ? 'Un rappel pourrait concerner un de vos achats'
      : has('enseigne') ? 'Nouveau rappel dans votre enseigne' : 'Nouveau rappel dans une catégorie suivie';
  }
  function hitBody(h) {
    return h.title + (h.lot ? ' · lot ' + h.lot : '') + (h.via ? (h.who && !h.mine ? ' · produit : ' : ' · votre produit : ') + h.via : '') + (h.who && h.mine ? ' · aussi pour ' + h.who : '');
  }


  /* ---------- Vérification du lot (« mon produit est-il vraiment concerné ? ») ----------
     Le champ « identification des produits » de RappelConso décrit, pour chaque produit
     rappelé, le triplet GTIN + lot + date (séparateur « $ », produits séparés par « | »).
     On le découpe sans supposer d'ordre fixe, puis on compare le lot et la date lus
     sur l'emballage. Le verdict reste prudent : « concerné », « peut-être concerné »,
     « lot absent de la fiche », jamais « produit sûr ». */
  var MONTHS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
  // Dates lues dans un texte : { y, m, d } (d = 0 si seul le mois est donné), dans l'ordre d'apparition.
  function findDates(text) {
    var s = ' ' + norm(text) + ' ', raw = String(text || ''), out = [];
    var re = /(^|[^\d])(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)|(^|[^\d])(\d{4})-(\d{2})-(\d{2})(?!\d)|(^|[^\d\/])(\d{1,2})[\/.\-](\d{4})(?!\d)/g, m;
    while ((m = re.exec(raw))) {
      var y, mo, d;
      if (m[2]) { d = +m[2]; mo = +m[3]; y = +m[4]; }
      else if (m[6]) { y = +m[6]; mo = +m[7]; d = +m[8]; }
      else { d = 0; mo = +m[10]; y = +m[11]; }
      if (y < 100) y += 2000;
      if (mo >= 1 && mo <= 12 && d >= 0 && d <= 31 && y >= 2000 && y <= 2100) out.push({ y: y, m: mo, d: d, i: m.index });
    }
    var re2 = /\b(?:(\d{1,2}) )?(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) (\d{4})\b/g;
    while ((m = re2.exec(s))) out.push({ y: +m[3], m: MONTHS[m[2]], d: m[1] ? +m[1] : 0, i: 1e6 + m.index });
    return out.sort(function (a, b) { return a.i - b.i; }).map(function (x) { return { y: x.y, m: x.m, d: x.d }; });
  }
  function dateKey(x) { return x.y * 10000 + x.m * 100 + (x.d || 0); }
  function sameDate(a, b) { return a.y === b.y && a.m === b.m && (!a.d || !b.d || a.d === b.d); }
  function fmtLotDate(x) { return (x.d ? String(x.d).padStart(2, '0') + '/' : '') + String(x.m).padStart(2, '0') + '/' + x.y; }
  function inDates(x, lo, hi) {
    var a = dateKey({ y: lo.y, m: lo.m, d: lo.d || 1 }), b = dateKey({ y: hi.y, m: hi.m, d: hi.d || 31 });
    return dateKey({ y: x.y, m: x.m, d: x.d || 15 }) >= a && dateKey({ y: x.y, m: x.m, d: x.d || 15 }) <= b;
  }
  // Lot normalisé : majuscules, sans accent, sans espace ni ponctuation, sans « LOT » devant.
  function lotNorm(s) {
    return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/^\s*(N(UMERO|O|°)?S?\s*(DE\s*)?)?(LOTS?|SERIES?)\s*(N(O|°)\s*)?[:.]?\s*/, '')
      .replace(/[^A-Z0-9]/g, '');
  }
  // Confusions fréquentes de lecture (photo ou œil) : O/0, I/L/1, S/5, B/8, Z/2.
  function lotLoose(s) { return lotNorm(s).replace(/O|Q|D/g, '0').replace(/I|L/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6'); }
  // « 2025-14 » -> { p: '2025', n: 14, w: 2 } : préfixe + numéro final, pour les plages « de … à … ».
  function lotSplit(s) {
    var m = String(s || '').toUpperCase().replace(/\s+/g, '').match(/^(.*?)(\d+)$/);
    return m ? { p: lotNorm(m[1]), n: parseInt(m[2], 10), w: m[2].length } : null;
  }
  function inLotRange(u, lo, hi) {
    var a = lotSplit(lo), b = lotSplit(hi), x = lotSplit(u);
    if (a && b && x && a.p === b.p && x.p === a.p && x.n >= Math.min(a.n, b.n) && x.n <= Math.max(a.n, b.n)) return true;
    var U = lotNorm(u), L = lotNorm(lo), H = lotNorm(hi);
    return U.length === L.length && L.length === H.length && /^\d+$/.test(U + L + H) && U >= (L < H ? L : H) && U <= (L < H ? H : L);
  }
  var LOT_ALL = /\b(tous|toutes) (les )?(lots|numeros|references|dates|produits)\b|\bensemble des (lots|produits)\b|\bquel que soit (le|son) (lot|numero)\b|\btout lot\b/;
  var LOT_WORD = /^(lots?|n|no|numeros?|de|du|des|serie|series|reference|references|ref|et|ou|le|la|les|a|au|aux|sur|produits?|fabrication|code|codes|date|dates|limite|consommation|durabilite|minimale|ddm|dlc|dluo|a consommer|jusqu|avant|fin)$/;
  function addLotText(text, e) {
    var raw = String(text || '').trim(), n = norm(raw);
    if (!n) return;
    if (LOT_ALL.test(n)) { e.all = true; return; }
    // « numéros de série commençant par 2506 », « 2506… »
    var pre = raw.match(/commen[cç]ant (?:par|avec)\s*:?\s*([A-Za-z0-9][A-Za-z0-9\-\/.]*)/i);
    if (pre) { e.prefixes.push(lotNorm(pre[1])); raw = raw.replace(pre[0], ' '); }
    raw.replace(/([A-Za-z0-9][A-Za-z0-9\-\/.]{1,})\s*(?:…|\.\.\.)/g, function (all, p) { e.prefixes.push(lotNorm(p)); return ' '; });
    raw = raw.replace(/([A-Za-z0-9][A-Za-z0-9\-\/.]{1,})\s*(?:…|\.\.\.)/g, ' ');
    // Plages : « de X à Y », « du X au Y », « X à Y »
    raw = raw.replace(/\b(du|de|des|au|aux|à|a)\s+(n°\s*)?(lots?|numéros?|numeros?|séries?|series?)\s+/gi, '$1 ');
    var rr = /(?:\b(?:de|du|des lots?)\s+)?([A-Za-z0-9][A-Za-z0-9\-\/.]*\d)\s+(?:à|a|au|jusqu'?au?)\s+([A-Za-z0-9][A-Za-z0-9\-\/.]*\d)/gi, m;
    while ((m = rr.exec(raw))) e.ranges.push([m[1], m[2]]);
    raw = raw.replace(rr, ' ');
    raw.split(/[,;+]|\bet\b|\bou\b|\s\/\s|\s-\s/i).forEach(function (chunk) {
      var c = chunk.replace(/^\s*(n(?:uméro|umero|°|o)?s?\.?\s*(de\s*)?)?(lots?|séries?|series?)\b\s*(n°|no)?\s*:?\s*/i, '').trim();
      if (!c) return;
      var toks = c.split(/\s+/).filter(function (t) { return !LOT_WORD.test(norm(t)); });
      // Plusieurs lots séparés par des espaces, chacun avec un chiffre (« 4521 4522 ») : on les sépare.
      var parts = toks.length > 1 && toks.every(function (t) { return /\d/.test(t) && lotNorm(t).length >= 3; }) ? toks : [toks.join(' ')];
      parts.forEach(function (p) {
        var k = lotNorm(p);
        if (k.length >= 2 && /\d/.test(k) && e.lots.indexOf(k) < 0) e.lots.push(k);
      });
    });
  }
  function lotEntries(r) {
    var src = String((r && r.ident) || '').trim();
    if (!src) return [];
    return identSegs(src).map(function (seg) {
      var e = { raw: seg, gtin: '', lots: [], ranges: [], prefixes: [], all: false, dates: [], dateRanges: [], dateType: '' };
      var parts = seg.split('$').map(function (p) { return p.trim(); });
      if (parts.length >= 4) {
        /* Format officiel : GTIN $ lot $ type de date $ date 1 $ date 2. Lecture par position : une date
           (même au format 2027-01-15T00:00:00+00:00) ne peut plus être prise pour un numéro de lot. */
        var g = parts[0].replace(/\s/g, '');
        if (/^\d{8,14}$/.test(g) && validGTIN(g.padStart(14, '0'))) e.gtin = g;
        // Un numéro à cette place est un code-barres, même mal recopié sur la fiche : jamais un lot.
        else if (parts[0] && !/^\d+$/.test(g)) addLotText(parts[0], e);
        // Une heure de fabrication (« L2412A 14:32 ») n'est pas un numéro de lot.
        if (parts[1]) addLotText(parts[1].replace(/\b\d{1,2}[:h]\d{2}\b/g, ' '), e);
        var tn = norm(parts[2]);
        if (tn && !/non concern/.test(tn)) e.dateType = tn;
        var ds = [parts[3], parts[4]].map(function (d) { return d ? findDates(d)[0] : null; }).filter(Boolean);
        if (ds.length === 2 && dateKey(ds[0]) !== dateKey(ds[1])) e.dateRanges.push(dateKey(ds[0]) < dateKey(ds[1]) ? ds : [ds[1], ds[0]]);
        else if (ds.length) e.dates.push(ds[0]);
        // Texte libre éventuel au-delà du 5e sous-champ.
        parts.slice(5).filter(Boolean).forEach(function (p) { addLotText(p, e); });
        return e;
      }
      parts.filter(Boolean).forEach(function (p) {
        var digits = p.replace(/\s/g, '');
        if (!e.gtin && /^\d{8,14}$/.test(digits) && validGTIN(digits)) { e.gtin = digits; return; }
        var n = norm(p), ds = findDates(p);
        var typ = n.match(/\b(date limite de consommation|dlc|date de durabilite minimale|ddm|dluo|a consommer de preference avant|date de fabrication|date de production|date d emballage|date de conditionnement)\b/);
        if (typ) e.dateType = e.dateType || typ[1];
        if (ds.length) {
          if (ds.length === 2 && /\b(et|au|a|jusqu)\b/.test(n)) e.dateRanges.push(ds);
          else ds.forEach(function (d) { e.dates.push(d); });
          // Le reste du texte peut contenir un lot (« Lot 4521 DDM 30/06/2027 »).
          p = p.replace(/\d{1,4}[\/.\-]\d{1,2}([\/.\-]\d{2,4})?/g, ' ')
            .replace(/(date limite de consommation|date de durabilit[ée] minimale|dlc|ddm|dluo|à consommer de préférence avant|entre le|et le|du|au|le)\b/gi, ' ');
          if (!/\d/.test(p)) return;
        } else if (typ && !/\d/.test(p)) return;
        addLotText(p, e);
      });
      return e;
    });
  }
  function lotInfo(e) { return e.all || e.lots.length || e.ranges.length || e.prefixes.length; }
  // Rapproche un lot saisi d'une entrée de la fiche. Retourne le meilleur type de correspondance.
  var LOT_RANK = { all: 5, exact: 5, range: 4, prefix: 4, loose: 2, partial: 1 };
  function lotHit(u, e) {
    var U = lotNorm(u), best = '', what = '';
    if (!U) return { how: '', what: '' };
    function take(how, w) { if (!best || LOT_RANK[how] > LOT_RANK[best]) { best = how; what = w; } }
    if (e.all) take('all', 'tous les lots');
    e.lots.forEach(function (L) {
      if (U === L) take('exact', L);
      else if (lotLoose(U) === lotLoose(L)) take('loose', L);
      else if (L.length >= 4 && U.length >= 4 && (U.indexOf(L) >= 0 || L.indexOf(U) >= 0)) take('partial', L);
    });
    e.ranges.forEach(function (rg) { if (inLotRange(u, rg[0], rg[1])) take('range', rg[0] + ' à ' + rg[1]); });
    e.prefixes.forEach(function (P) { if (P && U.indexOf(P) === 0) take('prefix', P + '…'); });
    return { how: best, what: what };
  }
  function dateHit(x, e) {
    if (!x) return '';
    if (!e.dates.length && !e.dateRanges.length) return '';
    if (e.dates.some(function (d) { return sameDate(x, d); })) return 'ok';
    if (e.dateRanges.some(function (rg) { return inDates(x, rg[0], rg[1]); })) return 'ok';
    return 'diff';
  }
  /* Verdict pour un rappel r et ce que l'utilisateur lit sur l'emballage.
     input : { lot, date (texte), gtin }
     verdict : 'concerne' | 'probable' | 'absent' | 'sanslot' | 'incomplet' */
  function lotCheck(r, input) {
    input = input || {};
    var lot = String(input.lot || '').trim(), dTxt = String(input.date || '').trim();
    var dl = dTxt ? findDates(dTxt) : [], date = dl[0] || null;
    var all = lotEntries(r), g = stripZ(input.gtin), entries = all;
    if (g && all.some(function (e) { return e.gtin; })) {
      var mine = all.filter(function (e) { return !e.gtin || stripZ(e.gtin) === g; });
      if (mine.length) entries = mine;
    }
    var withLot = entries.filter(lotInfo), withDate = entries.filter(function (e) { return e.dates.length || e.dateRanges.length; });
    var res = { verdict: '', how: '', what: '', entries: entries, lot: lotNorm(lot), date: date, dateBad: !!(dTxt && !date) };
    if (!withLot.length && !withDate.length) { res.verdict = 'sanslot'; return res; }
    if (!lot && !date) { res.verdict = 'incomplet'; return res; }
    if (lot && withLot.length) {
      var strong = null, weak = null;
      withLot.forEach(function (e) {
        var h = lotHit(lot, e); if (!h.how) return;
        var dh = dateHit(date, e), item = { e: e, how: h.how, what: h.what, date: dh };
        if (LOT_RANK[h.how] >= 4) { if (!strong || (strong.date === 'diff' && dh !== 'diff')) strong = item; }
        else if (!weak || LOT_RANK[h.how] > LOT_RANK[weak.how]) weak = item;
      });
      var pick = strong || weak;
      if (pick) {
        res.how = pick.how; res.what = pick.what; res.dateCheck = pick.date;
        res.verdict = strong && pick.date !== 'diff' ? 'concerne' : 'probable';
        return res;
      }
      // Un autre produit de la fiche n'a pas de lot : c'est sa date qui décide, jamais « lot absent » d'office.
      var bare = entries.filter(function (e) { return !lotInfo(e); });
      var bareDate = bare.filter(function (e) { return e.dates.length || e.dateRanges.length; });
      if (date && bareDate.some(function (e) { return dateHit(date, e) === 'ok'; })) { res.verdict = 'concerne'; res.how = 'date'; res.dateCheck = 'ok'; return res; }
      if (bare.length > bareDate.length) { res.verdict = 'sanslot'; return res; }
      if (!date && bareDate.length) { res.verdict = 'incomplet'; res.need = 'date'; return res; }
      // Lot absent de la liste : la date peut quand même concorder (lot mal recopié ?).
      res.dateCheck = date && withLot.some(function (e) { return dateHit(date, e) === 'ok'; }) ? 'ok' : '';
      res.verdict = res.dateCheck === 'ok' ? 'probable' : 'absent';
      res.how = res.dateCheck === 'ok' ? 'date' : '';
      return res;
    }
    // Pas de lot saisi, ou fiche sans lot mais avec des dates : on décide sur la date.
    if (date && withDate.length) {
      var ok = withDate.some(function (e) { return dateHit(date, e) === 'ok'; });
      res.dateCheck = ok ? 'ok' : 'diff'; res.how = 'date';
      var sure = withDate.some(function (e) { return !lotInfo(e) && dateHit(date, e) === 'ok'; });
      res.verdict = ok ? (sure ? 'concerne' : 'probable') : (withLot.length && !lot ? 'incomplet' : 'absent');
      if (res.verdict === 'incomplet') res.need = 'lot';
      return res;
    }
    if (!withLot.length) { res.verdict = lot && !date ? 'incomplet' : 'sanslot'; res.need = 'date'; return res; }
    res.verdict = 'incomplet'; res.need = 'lot';
    return res;
  }
  // Texte lu sur une photo de l'emballage -> lots et dates candidats, du plus probable au moins probable.
  function lotRead(text) {
    var raw = String(text || '').replace(/[|«»“”]/g, ' '), lots = [], cands = [];
    function add(arr, v) { var k = lotNorm(v); if (k.length >= 3 && /\d/.test(k) && arr.indexOf(k) < 0 && lots.indexOf(k) < 0) arr.push(k); }
    var re = /\b(?:LOT|L0T|LOTE|LOTTO|BATCH|N°\s*LOT)\b\s*(?:N°|NO)?\s*[:.]?\s*([A-Z0-9][A-Z0-9\-\/.]{2,15})/gi, m;
    while ((m = re.exec(raw))) add(lots, m[1]);
    raw.replace(/\b(L\s?\d[A-Z0-9]{2,12})\b/g, function (a, v) { add(lots, v); return a; });
    var dates = findDates(raw);
    var noDates = raw.replace(/\d{1,4}[\/.\-]\d{1,2}([\/.\-]\d{2,4})?/g, ' ').replace(/\b\d{1,2}[:h]\d{2}\b/g, ' ');
    noDates.split(/\s+/).forEach(function (t) {
      var k = lotNorm(t);
      if (k.length >= 4 && k.length <= 16 && /\d/.test(k) && !/^\d{8}$|^\d{12,14}$/.test(k) && !/^(\d+)(G|KG|ML|CL|L|MG|KCAL|KJ)$/.test(k)) add(cands, t);
    });
    return { lots: lots, cands: cands.slice(0, 8), dates: dates.map(fmtLotDate).filter(function (v, i, a) { return a.indexOf(v) === i; }) };
  }

  /* ---------- Au quotidien (1.22.0) ----------
     Frigo et placard (dates limites), proches, tickets qui apprennent, région. Tout reste sur le téléphone. */
  var MAX_STOCK = 200;
  var STOCK_AFTER = 90;   // un produit consommé ou jeté reste comparé aux rappels 90 jours (comme un ticket)
  var STOCK_SOON = 3;     // « à consommer bientôt » : 3 jours
  var PLACES = [['frigo', 'Frigo'], ['congel', 'Congélateur'], ['placard', 'Placard']];
  function realIso(v) {
    var d = isoDay(v);
    return d && liveDay(d.getTime()) === String(v).slice(0, 10) ? String(v).slice(0, 10) : '';
  }
  // Rangement proposé d'après le libellé ; l'utilisateur peut toujours le changer.
  function guessPlace(label) {
    var n = ' ' + norm(label) + ' ';
    if (/ (surgel\w*|congel\w*|glaces?|sorbets?|creme glacee) /.test(n)) return 'congel';
    if (/ (yaourts?|yt|yog\w*|jambon|jb|lardons?|saucis\w*|steaks?|stk|viande|vde|boeuf|bf|porc|veau|poulet|plt|dinde|from\w*|fge|frge|frmg|beurre|creme|cr|mozza\w*|comte|emmental|camembert|saumon|poisson|crevettes?|salade|houmous|quiche|tarama|charcut\w*|pate brisee|pate feuilletee) /.test(n) &&
      !/ (chocolat|chips|conserve|boite) /.test(n)) return 'frigo';
    return 'placard';
  }
  function makeStock(o, now) {
    o = o || {}; now = now || Date.now();
    var name = String(o.name || '').replace(/\s+/g, ' ').trim().slice(0, 80), code = String(o.code || '').replace(/\D/g, '');
    if (!name && !code) return null;
    var place = PLACES.some(function (p) { return p[0] === o.place; }) ? o.place : guessPlace(name);
    return { id: o.id || 's' + now.toString(36) + Math.floor(Math.random() * 1e6).toString(36), name: name || 'Produit ' + code, code: code,
      place: place, kind: o.kind === 'dlc' || o.kind === 'ddm' ? o.kind : (place === 'frigo' ? 'dlc' : 'ddm'),
      until: realIso(o.until), who: String(o.who || ''), added: o.added || now, status: o.status || '', checked: o.checked || 0 };
  }
  function daysLeft(iso, now) {
    var d = isoDay(iso), t = new Date(now || Date.now());
    return d ? Math.round((d - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / DAY) : null;
  }
  /* État d'un produit rangé. DLC (« à consommer jusqu'au ») : ne plus consommer après. DDM (« de préférence avant ») :
     la date n'est pas une limite sanitaire. Congélateur : la DLC ne compte que si la congélation l'a précédée. */
  function stockState(it, now) {
    var n = daysLeft(it && it.until, now), dlc = it && it.kind === 'dlc';
    if (n === null) return { days: null, level: 'sans', text: 'Date non indiquée' };
    var on = isoDay(it.until).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    var lab = dlc ? 'À consommer jusqu’au ' : 'À consommer de préférence avant le ';
    if (it.place === 'congel') return n < 0 && dlc
      ? { days: n, level: 'ok', text: 'DLC passée le ' + on + ' : à consommer seulement s’il a été congelé avant' }
      : { days: n, level: 'ok', text: lab + on + ' (congelé)' };
    if (n < 0) return dlc ? { days: n, level: 'passe', text: 'DLC dépassée depuis le ' + on + ' : ne plus consommer' }
      : { days: n, level: 'ddm', text: 'Date conseillée passée le ' + on + ' : vérifiez l’emballage et l’aspect' };
    var when = n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : 'dans ' + n + ' jours';
    return { days: n, level: n <= STOCK_SOON ? 'bientot' : 'ok', text: lab + on + ' (' + when + ')' };
  }
  function keepStock(list, now) {
    var lim = (now || Date.now()) - STOCK_AFTER * DAY;
    return (list || []).filter(function (x) { return x && x.id && (!x.doneAt || x.doneAt >= lim); });
  }
  function stockActive(list) {
    return (list || []).filter(function (x) { return x && !x.doneAt; }).sort(function (a, b) {
      return (a.until ? 0 : 1) - (b.until ? 0 : 1) || String(a.until).localeCompare(String(b.until)) || a.name.localeCompare(b.name, 'fr');
    });
  }
  function stockSoon(list, now) {
    return stockActive(list).filter(function (x) { var s = stockState(x, now).level; return s === 'bientot' || s === 'passe'; });
  }
  // Produits suivis, puis produits rangés (y compris consommés depuis moins de 90 jours), un code une seule fois.
  function watchedList(products, stock, now) {
    var out = (products || []).slice(), codes = new Set(out.map(function (p) { return stripZ(p && p.code); }));
    keepStock(stock, now).forEach(function (x) {
      var k = stripZ(x.code);
      if (k && codes.has(k)) return;
      if (k) codes.add(k);
      out.push(x);
    });
    return out;
  }
  /* Rappels de dates à programmer sur le téléphone (30 jours) : un par jour au plus, le jour J et « lead » jours avant,
     à 9 h ; et le point du dimanche à 18 h s'il reste des produits à consommer dans la semaine. */
  var STOCK_NOTIF = 2100000000;
  function stockPlan(list, prefs, now) {
    prefs = prefs || {}; now = now || Date.now();
    if (prefs.stockNotif === false) return [];
    var lead = [0, 1, 2, 3].indexOf(prefs.stockLead) >= 0 ? prefs.stockLead : 1, out = [], t = new Date(now);
    var items = stockActive(list).filter(function (x) { return x.until && x.place !== 'congel'; });
    function names(arr, day) {
      return arr.slice(0, 5).map(function (x) {
        var n = daysLeft(x.until, day);
        return x.name + ' (' + (x.kind === 'dlc' ? '' : 'date conseillée ') + (n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : isoDay(x.until).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) + ')';
      }).join(', ') + (arr.length > 5 ? ' et ' + (arr.length - 5) + ' autre' + (arr.length > 6 ? 's' : '') : '');
    }
    function within(day, n) { return items.filter(function (x) { var d = daysLeft(x.until, day); return d >= 0 && d <= n; }); }
    for (var i = 0; i < 30; i++) {
      var day = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i, 9).getTime();
      if (day > now && items.some(function (x) { var d = daysLeft(x.until, day); return d === 0 || d === lead; })) {
        var l = within(day, lead);
        out.push({ id: STOCK_NOTIF + i, at: day, title: 'À consommer bientôt : ' + l.length + ' produit' + (l.length > 1 ? 's' : ''), body: names(l, day) });
      }
      var sun = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i, 18);
      if (sun.getDay() === 0 && sun.getTime() > now && prefs.stockWeekly !== false) {
        var w = within(sun.getTime(), 7).filter(function (x) { return daysLeft(x.until, sun.getTime()) > 0; });
        if (w.length) out.push({ id: STOCK_NOTIF + 100 + i, at: sun.getTime(), title: 'Le point de la semaine : ' + w.length + ' produit' + (w.length > 1 ? 's' : '') + ' à consommer', body: names(w, sun.getTime()) });
      }
    }
    return out;
  }

  /* Proches : un membre du foyer marqué « proche » (il vit ailleurs). Produits, tickets et produits rangés portent son
     identifiant (« who ») ; l'alerte arrive sur ce téléphone et dit pour qui. Un proche retiré : ses produits sont à moi. */
  function proches(prefs) { return ((prefs && prefs.profiles) || []).filter(function (p) { return p && p.proche; }); }
  function whoName(prefs, id) {
    var p = id && proches(prefs).filter(function (x) { return x.id === id; })[0];
    return p ? p.name : '';
  }
  function deNom(name) { return (/^[aeiouyh]/.test(norm(name)) ? 'd’' : 'de ') + name; }
  // { names: proches concernés, mine: aussi un de mes produits }. codes : pour une alerte européenne ou hors UE.
  function ownersOf(r, prefs, items, tickets, codes) {
    var names = [], mine = false;
    function add(id) { var n = whoName(prefs, id); if (!n) mine = true; else if (names.indexOf(n) < 0) names.push(n); }
    if (!r && !codes) return { names: names, mine: mine };
    var set = new Set((codes || r.gtins || []).map(stripZ));
    (items || []).forEach(function (p) {
      var k = stripZ(p.code);
      if (k && set.has(k)) add(p.who);
      else if (!codes && p.name) { var e = nameEntry(p.name, p.code); if (e && nameScore(e, r)) add(p.who); }
    });
    if (!codes) {
      cleanNames(prefs && prefs.watchNames).forEach(function (n) { if (nameScore(nameEntry(n, ''), r)) mine = true; });
      (tickets || []).forEach(function (t) { if (ticketMatch(t, r)) add(t.who); });
      foyerHits(r, proches(prefs)).forEach(function (h) { if (h.level === 'haute' && names.indexOf(h.name) < 0) names.push(h.name); });
    }
    return { names: names, mine: mine };
  }
  function tagOwners(hits, prefs, items, tickets) {
    if (!proches(prefs).length) return hits;
    hits.forEach(function (h) {
      var src = h.eu || h.monde, o = ownersOf(h.recall, prefs, items, tickets, src ? src.g || [] : null);
      if (o.names.length) { h.who = o.names.join(', '); if (o.mine || (h.why || []).indexOf('scan') >= 0) h.mine = true; }
    });
    return hits;
  }
  function warnText(r, url, name) {
    return 'Bonjour ' + name + ',\nun produit que tu as peut-être chez toi fait l’objet d’un rappel. Ne l’utilise pas avant d’avoir comparé le lot et la date avec ceux ci-dessous.\n\n' + shareText(r, url);
  }

  /* Tickets qui apprennent : corrections de l'utilisateur gardées par enseigne.
     - ligne entière : reprise dès la première correction ;
     - mot corrigé à l'intérieur d'une ligne, ou ligne retirée : repris après deux fois (une fois peut être un hasard).
     Le texte lu avant une correction automatique reste comparé aux rappels (ticket.alt) : apprendre ne masque rien. */
  var MAX_LEARN = 300;
  function lineKey(s) { return norm(s); }
  function digitsOf(s) { return String(s).replace(/\D/g, ''); }
  function findRule(l, key) {
    if (Object.prototype.hasOwnProperty.call(l, key)) return key;
    if (key.length < 8) return '';
    return Object.keys(l).filter(function (k) { return Math.abs(k.length - key.length) <= 1 && digitsOf(k) === digitsOf(key) && editDist(k, key) <= 1; })[0] || '';
  }
  function learnApply(lines, learn, store) {
    var bag = (store && learn && learn[store]) || {}, l = bag.l || {}, w = bag.w || {}, out = { lines: [], read: [], changes: [], ignored: [] };
    (lines || []).forEach(function (raw) {
      var k = findRule(l, lineKey(raw)), ru = k ? l[k] : null, shown = raw;
      if (ru && ru.to === '' && ru.n >= 2) { out.ignored.push(raw); return; }
      if (ru && ru.to) shown = ru.to;
      else shown = raw.split(' ').map(function (t) {
        var n = norm(t), x = Object.prototype.hasOwnProperty.call(w, n) ? w[n] : null;
        return x && x.n >= 2 ? x.to : t;
      }).join(' ');
      if (shown !== raw) out.changes.push({ from: raw, to: shown });
      out.read.push({ raw: raw, shown: shown });
      if (out.lines.indexOf(shown) < 0) out.lines.push(shown);
    });
    return out;
  }
  // Lignes modifiées ou retirées entre la lecture et la liste validée : [{ raw, to }] (to vide : retirée).
  function learnDiff(read, final) {
    var a = (read || []).map(function (x) { return lineKey(x.shown); }), b = (final || []).map(lineKey), n = a.length, m = b.length, L = [], i, j;
    for (i = n; i >= 0; i--) { L[i] = []; for (j = m; j >= 0; j--) L[i][j] = i === n || j === m ? 0 : a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]); }
    var out = [], ga = [], gb = [];
    function near(x, y) { return 1 - editDist(a[x], b[y]) / Math.max(a[x].length, b[y].length, 1); }
    function flush() {
      var left = gb.slice();
      ga.forEach(function (x, idx) {
        var pick = -1;
        if (ga.length === gb.length) pick = gb[idx];
        else { var best = 0.5; left.forEach(function (y) { var s = near(x, y); if (s >= best) { best = s; pick = y; } }); }
        if (pick >= 0) left = left.filter(function (y) { return y !== pick; });
        // Une ligne sans aucun rapport n'est pas une correction : ni remplacée, ni ignorée la prochaine fois.
        if (pick >= 0 && ga.length > 1 && near(x, pick) < 0.3) return;
        out.push({ raw: read[x].raw, to: pick >= 0 ? final[pick] : '' });
      });
      ga = []; gb = [];
    }
    i = 0; j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) { flush(); i++; j++; }
      else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) ga.push(i++);
      else gb.push(j++);
    }
    flush();
    return out;
  }
  function trimRules(o) {
    var ks = Object.keys(o);
    if (ks.length > MAX_LEARN) ks.sort(function (x, y) { return o[x].at - o[y].at; }).slice(0, ks.length - MAX_LEARN).forEach(function (k) { delete o[k]; });
  }
  function learnFrom(learn, store, read, final, now) {
    if (!store || !read || !read.length || !(final || []).length) return { learn: learn || {}, added: 0 };
    now = now || Date.now();
    var out = JSON.parse(JSON.stringify(learn || {})), bag = out[store] || (out[store] = {}), added = 0;
    bag.l = bag.l || {}; bag.w = bag.w || {};
    learnDiff(read, final).forEach(function (d) {
      var key = lineKey(d.raw), to = String(d.to).trim();
      if (!key || lineKey(to) === key) return;
      var old = bag.l[findRule(bag.l, key) || key];
      bag.l[key] = { to: to, n: old && old.to === to ? old.n + 1 : 1, at: now }; added++;
      var x = d.raw.split(' '), y = to.split(' '), diff = [];
      if (to && x.length === y.length) {
        x.forEach(function (t, i) { if (norm(t) !== norm(y[i])) diff.push(i); });
        if (diff.length === 1) {
          var f = norm(x[diff[0]]), g = norm(y[diff[0]]);
          if (/^[a-z]{5,}$/.test(f) && /^[a-z]{3,}$/.test(g) && editDist(f, g) <= Math.ceil(f.length / 3)) {
            var ow = bag.w[f];
            bag.w[f] = { to: y[diff[0]], n: ow && norm(ow.to) === g ? ow.n + 1 : 1, at: now };
          }
        }
      }
    });
    trimRules(bag.l); trimRules(bag.w);
    if (!Object.keys(bag.l).length && !Object.keys(bag.w).length) delete out[store];
    return { learn: out, added: added };
  }
  function learnForget(learn, store, raw) {
    var out = JSON.parse(JSON.stringify(learn || {})), l = out[store] && out[store].l, k = l && findRule(l, lineKey(raw));
    if (k) delete l[k];
    return out;
  }
  function learnCount(learn) {
    return Object.keys(learn || {}).reduce(function (n, s) { return n + Object.keys(learn[s].l || {}).length; }, 0);
  }

  /* Région : « zone géographique de vente » des fiches (texte libre). Met en avant, ne masque jamais : au moindre mot
     non compris, la fiche est classée « zone non précisée », pas « autre région ». */
  var REGIONS = [
    ['Auvergne-Rhône-Alpes', '01 03 07 15 26 38 42 43 63 69 73 74'], ['Bourgogne-Franche-Comté', '21 25 39 58 70 71 89 90'],
    ['Bretagne', '22 29 35 56'], ['Centre-Val de Loire', '18 28 36 37 41 45'], ['Corse', '2A 2B'],
    ['Grand Est', '08 10 51 52 54 55 57 67 68 88'], ['Hauts-de-France', '02 59 60 62 80'],
    ['Île-de-France', '75 77 78 91 92 93 94 95'], ['Normandie', '14 27 50 61 76'],
    ['Nouvelle-Aquitaine', '16 17 19 23 24 33 40 47 64 79 86 87'], ['Occitanie', '09 11 12 30 31 32 34 46 48 65 66 81 82'],
    ['Pays de la Loire', '44 49 53 72 85'], ['Provence-Alpes-Côte d’Azur', '04 05 06 13 83 84'],
    ['Guadeloupe', '971'], ['Martinique', '972'], ['Guyane', '973'], ['La Réunion', '974'], ['Mayotte', '976']
  ];
  var DEPS = ('01 Ain|02 Aisne|03 Allier|04 Alpes-de-Haute-Provence|05 Hautes-Alpes|06 Alpes-Maritimes|07 Ardèche|08 Ardennes|09 Ariège|10 Aube|11 Aude|12 Aveyron|' +
    '13 Bouches-du-Rhône|14 Calvados|15 Cantal|16 Charente|17 Charente-Maritime|18 Cher|19 Corrèze|2A Corse-du-Sud|2B Haute-Corse|21 Côte-d’Or|22 Côtes-d’Armor|' +
    '23 Creuse|24 Dordogne|25 Doubs|26 Drôme|27 Eure|28 Eure-et-Loir|29 Finistère|30 Gard|31 Haute-Garonne|32 Gers|33 Gironde|34 Hérault|35 Ille-et-Vilaine|36 Indre|' +
    '37 Indre-et-Loire|38 Isère|39 Jura|40 Landes|41 Loir-et-Cher|42 Loire|43 Haute-Loire|44 Loire-Atlantique|45 Loiret|46 Lot|47 Lot-et-Garonne|48 Lozère|' +
    '49 Maine-et-Loire|50 Manche|51 Marne|52 Haute-Marne|53 Mayenne|54 Meurthe-et-Moselle|55 Meuse|56 Morbihan|57 Moselle|58 Nièvre|59 Nord|60 Oise|61 Orne|' +
    '62 Pas-de-Calais|63 Puy-de-Dôme|64 Pyrénées-Atlantiques|65 Hautes-Pyrénées|66 Pyrénées-Orientales|67 Bas-Rhin|68 Haut-Rhin|69 Rhône|70 Haute-Saône|' +
    '71 Saône-et-Loire|72 Sarthe|73 Savoie|74 Haute-Savoie|75 Paris|76 Seine-Maritime|77 Seine-et-Marne|78 Yvelines|79 Deux-Sèvres|80 Somme|81 Tarn|' +
    '82 Tarn-et-Garonne|83 Var|84 Vaucluse|85 Vendée|86 Vienne|87 Haute-Vienne|88 Vosges|89 Yonne|90 Territoire de Belfort|91 Essonne|92 Hauts-de-Seine|' +
    '93 Seine-Saint-Denis|94 Val-de-Marne|95 Val-d’Oise|971 Guadeloupe|972 Martinique|973 Guyane|974 La Réunion|976 Mayotte')
    .split('|').map(function (s) { var i = s.indexOf(' '); return [s.slice(0, i), s.slice(i + 1)]; });
  // Anciennes régions et noms courants encore écrits dans les fiches.
  var OLD_REGIONS = [['rhone alpes', '01 07 26 38 42 69 73 74'], ['auvergne', '03 15 43 63'], ['bourgogne', '21 58 71 89'], ['franche comte', '25 39 70 90'],
    ['alsace', '67 68'], ['lorraine', '54 55 57 88'], ['champagne ardennes', '08 10 51 52'], ['champagne ardenne', '08 10 51 52'], ['nord pas de calais', '59 62'],
    ['picardie', '02 60 80'], ['haute normandie', '27 76'], ['basse normandie', '14 50 61'], ['aquitaine', '24 33 40 47 64'], ['limousin', '19 23 87'],
    ['poitou charentes', '16 17 79 86'], ['midi pyrenees', '09 12 31 32 46 65 81 82'], ['languedoc roussillon', '11 30 34 48 66'],
    ['paca', '04 05 06 13 83 84'], ['region sud', '04 05 06 13 83 84'], ['aura', '01 03 07 15 26 38 42 43 63 69 73 74'], ['idf', '75 77 78 91 92 93 94 95'],
    ['region parisienne', '75 77 78 91 92 93 94 95'], ['region centre', '18 28 36 37 41 45'], ['reunion', '974'], ['belfort', '90']];
  var PLACES_FR = DEPS.map(function (d) { return [norm(d[1]), [d[0]]]; })
    .concat(REGIONS.concat(OLD_REGIONS).map(function (r) { return [norm(r[0]), r[1].split(' ')]; }))
    .sort(function (a, b) { return b[0].length - a[0].length; });
  var DEP_SET = {}; DEPS.forEach(function (d) { DEP_SET[d[0].toLowerCase()] = d[0]; });
  function depName(code) { var d = DEPS.filter(function (x) { return x[0] === code; })[0]; return d ? d[1] : ''; }
  function depRegion(code) { var r = REGIONS.filter(function (x) { return x[1].split(' ').indexOf(code) >= 0; })[0]; return r ? r[0] : ''; }
  var zoneCache = {}, zoneN = 0;
  // { deps: départements cités, sure: tout le texte est compris }
  function zoneParse(text) {
    var n = norm(text);
    if (zoneCache[n]) return zoneCache[n];
    var deps = [], sure = !!n;
    function add(c) { if (deps.indexOf(c) < 0) deps.push(c); }
    var s = ' ' + n + ' ';
    if (/ (france|national\w*|metropol\w*|hexagone|territoire (?!de belfort)|europe|monde|internet|en ligne|quart|moitie|grand ouest|grand sud|nord est|nord ouest|sud est|sud ouest) /.test(s.replace(/ (ile|hauts) de france /g, ' '))) sure = false;
    s = s.replace(/ \d+ (magasins?|points? de vente|departements?|regions?|enseignes?) /g, ' ');
    PLACES_FR.forEach(function (p) {
      var k = ' ' + p[0] + ' ';
      while (s.indexOf(k) >= 0) { p[1].forEach(add); s = s.replace(k, ' '); }
    });
    s.split(' ').forEach(function (w) {
      if (!w) return;
      if (DEP_SET[w]) add(DEP_SET[w]);
      else if (/^\d{5}$/.test(w)) { if (/^20/.test(w)) { add('2A'); add('2B'); } else { var c = DEP_SET[w.slice(0, 2)] || DEP_SET[w.slice(0, 3)]; if (c) add(c); else sure = false; } }
      else if (!/^(regions?|departements?|depts?|dpts?|dep|et|de|du|des|la|le|les|l|d|en|dans|magasins?|uniquement|seulement|zone|vente|points?|commercialisation|rayons?)$/.test(w)) sure = false;
    });
    if (++zoneN > 3000) { zoneCache = {}; zoneN = 0; }
    return (zoneCache[n] = { deps: deps, sure: sure && deps.length > 0 });
  }
  // 2 : la fiche cite votre département ou votre région ; 1 : France entière ou zone non précisée ; 0 : ailleurs seulement.
  function zoneRank(r, dep) {
    if (!dep || !DEP_SET[String(dep).toLowerCase()]) return 1;
    var z = zoneParse(r && r.zone);
    return z.deps.indexOf(dep) >= 0 ? 2 : z.sure ? 0 : 1;
  }

  /* ---------- Vérification des nouveaux rappels (app + arrière-plan) ---------- */
  // w (watchSets) : détection renforcée ; info reçoit le produit concerné (« via ») pour un code article ou un nom.
  function reasons(r, prefs, prodSet, tickets, w, info) {
    var why = [];
    if (prefs.alertProducts !== false) {
      if (w) {
        var ph = productHit(r, w, storeKeys(prefs));
        if (ph && !(ph.why === 'scan' && !afterScan(r, ph.at))) {
          why.push(ph.why);
          if (info && ph.via) info.via = ph.via;
        }
      } else if (matchesProducts(r, prodSet)) why.push('produit');
    }
    if (prefs.alertTickets !== false && (tickets || []).some(function (t) { return ticketMatch(t, r); })) why.push('ticket');
    var keys = storeKeys(prefs);
    if (prefs.alertStores !== false && keys.some(function (k) { return soldAt(r, k); })) why.push('enseigne');
    if (prefs.alertCats !== false && (prefs.cats || []).some(function (c) { return sameCat(c, r.cat); })) why.push('categorie');
    if (prefs.alertFoyer !== false && foyerRank(r, prefs.profiles) === 2) why.push('foyer');
    return why;
  }

  /* ---------- Profils du foyer ----------
     Données de santé (allergies, grossesse…) : gardées sur le téléphone, jamais envoyées. Les raisons sont lues
     UNIQUEMENT dans la fiche officielle (motif, risques, description du risque, préconisations, catégorie) ; elles
     mettent un rappel en avant, ne masquent jamais rien et n'ajoutent aucun conseil médical.
     Les règles sont des données (motifs) : l'application Android les applique telles quelles en arrière-plan. */
  var MAX_PROFILES = 8;
  var KINDS = [['adulte', 'Adulte'], ['bebe', 'Bébé (moins de 3 ans)'], ['enfant', 'Enfant'], ['enceinte', 'Femme enceinte'],
    ['agee', 'Personne âgée'], ['animal', 'Animal de compagnie']];
  // Les 14 allergènes à déclaration obligatoire (règlement UE 1169/2011). La noix de coco et la muscade ne sont pas des fruits à coque.
  var ALLERGENES = [
    ['gluten', 'Gluten (blé, seigle, orge, avoine…)', '\\b(gluten|ble|seigle|orge|avoine|epeautre|kamut)\\b'],
    ['crustaces', 'Crustacés', '\\b(crustaces?|crevettes?|crabes?|homards?|langoustines?|ecrevisses?)\\b'],
    ['oeufs', 'Œufs', '\\b(oeufs?|ovoproduits?)\\b'],
    ['poissons', 'Poissons', '\\bpoissons?\\b'],
    ['arachides', 'Arachides', '\\b(arachides?|cacahuetes?)\\b'],
    ['soja', 'Soja', '\\bsoja\\b'],
    ['lait', 'Lait', '\\b(lait|lactose|lactoserum|caseines?)\\b'],
    ['fruits-coque', 'Fruits à coque', '\\b(fruits? a coques?|amandes?|noisettes?|noix(?! de coco| de muscade)|cajou|pecans?|pistaches?|macadamia)\\b'],
    ['celeri', 'Céleri', '\\bceleri\\b'],
    ['moutarde', 'Moutarde', '\\bmoutarde\\b'],
    ['sesame', 'Sésame', '\\bsesame\\b'],
    ['sulfites', 'Sulfites', '\\b(sulfites?|anhydride sulfureux|dioxyde de soufre)\\b'],
    ['lupin', 'Lupin', '\\blupin\\b'],
    ['mollusques', 'Mollusques', '\\b(mollusques?|moules?|huitres?|calamars?|escargots?|seiches?|poulpes?)\\b']
  ];
  var ALLERG_CTX = '\\b(allergenes?|allergies?|allergiques?|non declaree?s?|non mentionnee?s?|non indiquee?s?|non signalee?s?|non etiquetee?s?|absence de mention|omission)\\b';
  /* Intolérances (1.24.0) : [clé, nom, mots qui suffisent, mots qui demandent le contexte « non déclaré » ou « présence de »].
     Repères de tri, pas un avis médical. « Autre » : mots écrits par l'utilisateur (autres[]). */
  var INTOLERANCES = [
    ['lactose', 'Lactose', '\\blactose\\b', '\\b(lait|lactoserum|produits? laitiers?)\\b'],
    ['gluten', 'Gluten (maladie cœliaque, sensibilité)', '\\b(gluten|coeliaques?)\\b', '\\b(ble|seigle|orge|avoine|epeautre|kamut)\\b'],
    ['fructose', 'Fructose', '\\bfructose\\b', ''],
    ['polyols', 'Sorbitol et autres polyols', '\\b(polyols?|sorbitol|maltitol|xylitol|mannitol|isomalt)\\b', ''],
    ['histamine', 'Histamine', '\\bhistamin', ''],
    ['sulfites', 'Sulfites', '\\b(sulfites?|anhydride sulfureux|dioxyde de soufre)\\b', ''],
    ['phenylalanine', 'Phénylalanine, aspartame (phénylcétonurie)', '\\b(phenylalanine|aspartame|phenylcetonuri)', ''],
    ['glutamate', 'Glutamate', '\\bglutamates?\\b', ''],
    ['cafeine', 'Caféine', '\\bcafeine\\b', '']
  ];
  var MAX_AUTRES = 10;
  // « présence de lait », « traces éventuelles de soja » : l'ingrédient suit directement, pas « présence de Listeria dans le lait ».
  function presenceOf(src) {
    return '\\b(presence|traces?|teneur|taux)( (possibles?|potentielles?|eventuelles?|fortuites?|anormales?|elevee?s?|trop|en|de|du|des|d|l|la|proteines?|allergenes?))* (' + src.replace(/\\b/g, '') + ')\\b';
  }
  function shortName(s) { return String(s).replace(/ \(.*\)$/, '').toLowerCase(); }
  // Mots libres : « kiwi, tomate » → au plus 10, comparables (3 lettres au moins), sans doublon.
  function cleanAutres(v) {
    var out = [];
    (Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/)).forEach(function (x) {
      var s = String(x || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (norm(s).replace(/ /g, '').length >= 3 && !out.some(function (y) { return norm(y) === norm(s); })) out.push(s);
    });
    return out.slice(0, MAX_AUTRES);
  }
  var RX = {
    listeria: '\\blisteri', toxo: '\\btoxoplasm', enceinte: '\\bfemmes? enceintes?\\b', salmo: '\\bsalmonell',
    stec: '\\b(e coli|escherichia|stec|shiga)', bebe: '\\b(bebes?|nourrissons?|infantiles?|petits? pots?|1er age|2e age|moins de (3|trois) ans|jeunes enfants)\\b',
    cronobacter: '\\bcronobacter', choke: '\\b(etouffement|asphyxie|ingestion|petites? (pieces|elements|parties))\\b',
    enfants: '\\benfants?\\b', agee: '\\bpersonnes? agees?\\b',
    immuno: '\\b(immunodeprim|immunite (affaiblie|diminuee)|systeme immunitaire)',
    animal: '\\b(aliments? pour animaux|animaux de compagnie|chiens?|chats?|croquettes?|friandises? pour)\\b'
  };
  // Règles d'un profil : { need: [motifs qui doivent TOUS figurer], scope: 'risk' (fiche sans le titre) | 'all', level, why }.
  function foyerRules(p) {
    var out = [], k = p && p.kind;
    var rule = function (need, level, why, scope) { out.push({ need: need, level: level, why: why, scope: scope || 'all' }); };
    ((p && p.allergies) || []).forEach(function (id) {
      ALLERGENES.forEach(function (a) { if (a[0] === id) rule([a[2], ALLERG_CTX], 'haute', 'Allergie : ' + shortName(a[1]), 'risk'); });
    });
    ((p && p.intolerances) || []).forEach(function (id) {
      INTOLERANCES.forEach(function (a) {
        if (a[0] !== id) return;
        var why = 'Intolérance : ' + shortName(a[1]);
        rule([a[2]], 'haute', why, 'risk');
        if (a[3]) { rule([a[3], ALLERG_CTX], 'haute', why, 'risk'); rule([presenceOf(a[3])], 'haute', why, 'risk'); }
      });
    });
    cleanAutres(p && p.autres).forEach(function (x) {
      var w = norm(x).split(' ').map(function (y) { return y.length > 3 ? y.replace(/[sx]$/, '') + '[sx]?' : y; }).join(' '), src = '\\b(' + w + ')\\b';
      rule([src, ALLERG_CTX], 'haute', 'À éviter : ' + x, 'risk'); rule([presenceOf(src)], 'haute', 'À éviter : ' + x, 'risk');
    });
    if (k === 'enceinte') {
      rule([RX.listeria], 'haute', 'Listeria : risque pendant la grossesse');
      rule([RX.toxo], 'haute', 'Toxoplasmose : risque pendant la grossesse');
      rule([RX.enceinte], 'haute', 'La fiche cite les femmes enceintes');
      rule([RX.salmo], 'normale', 'Salmonelle');
    }
    if (k === 'bebe') {
      rule([RX.bebe], 'haute', 'Produit ou public bébé');
      rule([RX.cronobacter], 'haute', 'Cronobacter : risque pour les nourrissons');
      rule([RX.stec], 'haute', 'E. coli STEC : risque pour les jeunes enfants');
      rule([RX.choke], 'haute', 'Risque d’étouffement ou d’ingestion');
      rule([RX.listeria], 'normale', 'Listeria');
    }
    if (k === 'enfant') {
      rule([RX.stec], 'haute', 'E. coli STEC : risque pour les enfants');
      rule([RX.choke], 'haute', 'Risque d’étouffement ou d’ingestion');
      rule([RX.enfants], 'normale', 'La fiche cite les enfants');
    }
    if (k === 'agee') {
      rule([RX.listeria], 'haute', 'Listeria : risque pour les personnes âgées');
      rule([RX.agee], 'haute', 'La fiche cite les personnes âgées');
    }
    if (p && p.fragile) {
      rule([RX.listeria], 'haute', 'Listeria : risque en cas d’immunité affaiblie');
      rule([RX.immuno], 'haute', 'La fiche cite les personnes à l’immunité affaiblie');
    }
    if (k === 'animal') rule([RX.animal], 'haute', 'Produit pour animaux');
    return out;
  }
  // Textes de la fiche lus par les règles (même normalisation qu'en Java).
  function foyerTexts(r) {
    var risk = norm([r.motif, r.risques, r.descRisque, r.precos].join(' '));
    return { risk: risk, all: norm([r.title, r.cat, r.subcat].join(' ')) + ' ' + risk };
  }
  var rxCache = {};
  function rx(src) { return rxCache[src] || (rxCache[src] = new RegExp(src)); }
  // Raisons pour un profil : [{ level, why }], la priorité haute d'abord, sans doublon.
  function profileReasons(r, p, texts) {
    var t = texts || foyerTexts(r), out = [], seen = {};
    foyerRules(p).forEach(function (ru) {
      var s = ' ' + (ru.scope === 'risk' ? t.risk : t.all) + ' ';
      if (seen[ru.why] || !ru.need.every(function (n) { return rx(n).test(s); })) return;
      seen[ru.why] = 1; out.push({ level: ru.level, why: ru.why });
    });
    return out.sort(function (a, b) { return (a.level === 'haute' ? 0 : 1) - (b.level === 'haute' ? 0 : 1); });
  }
  // Membres concernés : [{ id, name, level, whys }], priorité haute d'abord. Profils en pause ignorés.
  function foyerHits(r, profiles) {
    var t = foyerTexts(r), out = [];
    (profiles || []).forEach(function (p) {
      if (!p || p.paused) return;
      var rs = profileReasons(r, p, t);
      if (rs.length) out.push({ id: p.id, name: p.name, level: rs[0].level, whys: rs.map(function (x) { return x.why; }) });
    });
    return out.sort(function (a, b) { return (a.level === 'haute' ? 0 : 1) - (b.level === 'haute' ? 0 : 1); });
  }
  // 2 = priorité haute pour un membre, 1 = à noter, 0 = rien. Sert à trier, jamais à masquer.
  function foyerRank(r, profiles) {
    if (!profiles || !profiles.length) return 0;
    var h = foyerHits(r, profiles);
    return !h.length ? 0 : h[0].level === 'haute' ? 2 : 1;
  }
  function newProfile(name, kind, allergies, fragile, proche, intolerances, autres) {
    var p = { id: 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: String(name || '').trim().slice(0, 30) || 'Membre',
      kind: KINDS.some(function (x) { return x[0] === kind; }) ? kind : 'adulte',
      allergies: (allergies || []).filter(function (a) { return ALLERGENES.some(function (x) { return x[0] === a; }); }), fragile: !!fragile };
    p.intolerances = (intolerances || []).filter(function (a) { return INTOLERANCES.some(function (x) { return x[0] === a; }); });
    p.autres = cleanAutres(autres);
    if (proche) p.proche = true;
    return p;
  }
  // Ce que le membre doit éviter, en clair : « allergies : lait · intolérances : gluten · à éviter : kiwi ».
  function profileFood(p) {
    var names = function (ids, table) { return (ids || []).map(function (id) { var f = table.filter(function (x) { return x[0] === id; })[0]; return shortName(f ? f[1] : id); }).join(', '); };
    var a = names(p.allergies, ALLERGENES), i = names(p.intolerances, INTOLERANCES), o = cleanAutres(p.autres).join(', ');
    return [a ? 'allergies : ' + a : '', i ? 'intolérances : ' + i : '', o ? 'à éviter : ' + o : ''].filter(Boolean).join(' · ');
  }

  /* ---------- Fiches risques en langage simple ----------
     Textes rédigés d'après les pages des autorités sanitaires citées dans chaque fiche (Santé publique France,
     Institut Pasteur, Assurance maladie, DGCCRF). Ils complètent les préconisations de la fiche officielle,
     ne les remplacent pas, et ne remplacent pas un avis médical. */
  var RISQUES = [
    { id: 'listeria', titre: 'Listeria (listériose)', re: '\\blisteri',
      resume: 'Bactérie rare mais grave pour certaines personnes. Les symptômes peuvent apparaître longtemps après avoir mangé le produit.',
      symptomes: 'Fièvre, parfois avec maux de tête et courbatures. Des troubles digestifs sont possibles mais souvent absents. Chez la femme enceinte, une simple fièvre peut être le seul signe.',
      delai: 'Surveillez l’apparition de fièvre ou de maux de tête pendant 2 mois après avoir mangé le produit.',
      publics: 'Femmes enceintes et nouveau-nés, personnes âgées, personnes à l’immunité affaiblie (cancer, maladie du foie, greffe, dialyse…).',
      faire: 'Sans symptôme, aucun examen ni antibiotique n’est nécessaire. Si une fièvre apparaît, seule ou avec des maux de tête, consultez un médecin sans attendre en lui signalant ce que vous avez mangé.',
      sources: [['Santé publique France — Listériose', 'https://www.santepubliquefrance.fr/listeriose/la-maladie']] },
    { id: 'salmonelle', titre: 'Salmonelle (salmonellose)', re: '\\bsalmonell',
      resume: 'Bactérie qui provoque une gastro-entérite, en général quelques heures à quelques jours après le repas.',
      symptomes: 'Diarrhée, fièvre, vomissements, douleurs au ventre.',
      delai: 'Le plus souvent 12 à 72 heures après avoir mangé le produit.',
      publics: '',
      faire: 'En cas de symptômes, buvez régulièrement et consultez un médecin en lui signalant le produit consommé, surtout pour un nourrisson, une personne âgée ou fragile.',
      sources: [['Santé publique France — Salmonellose', 'https://www.santepubliquefrance.fr/salmonellose/la-maladie'],
        ['Institut Pasteur — Salmonelloses', 'https://www.pasteur.fr/fr/votre-sante/comprendre-les-maladies/les-maladies-de-z/salmonelloses']] },
    { id: 'ecoli', titre: 'E. coli producteurs de shigatoxines (STEC)', re: '\\b(e coli|escherichia|stec|shiga)',
      resume: 'Certaines bactéries E. coli provoquent une diarrhée, parfois sanglante. Chez le jeune enfant, elles peuvent entraîner une complication rare mais grave des reins (syndrome hémolytique et urémique, SHU).',
      symptomes: 'Douleurs au ventre et diarrhée, parfois avec du sang ; vomissements et fièvre possibles.',
      delai: 'En général 3 à 4 jours après avoir mangé le produit.',
      publics: 'Jeunes enfants surtout (vigilance particulière avant 5 ans).',
      faire: 'Si un enfant a de la diarrhée, surtout avec du sang, après avoir mangé ce produit : consultez rapidement un médecin en signalant le produit.',
      sources: [['Institut Pasteur — E. coli entérohémorragiques', 'https://www.pasteur.fr/fr/votre-sante/comprendre-les-maladies/les-maladies-de-z/escherichia-coli-enterohemorragiques-eceh'],
        ['Santé publique France — SHU pédiatrique', 'https://www.santepubliquefrance.fr/maladies-et-traumatismes/maladies-infectieuses-d-origine-alimentaire/syndrome-hemolytique-et-uremique-pediatrique']] },
    { id: 'botulisme', titre: 'Botulisme', re: '\\b(botuli|clostridium botulinum)',
      resume: 'Maladie rare mais grave due à une toxine qui atteint les nerfs. C’est une urgence.',
      symptomes: 'Vision floue ou double, bouche sèche, difficulté à avaler ou à parler, faiblesse des muscles ; parfois des troubles digestifs au début. En général sans fièvre.',
      delai: 'Le plus souvent 12 à 72 heures après le repas (de 2 heures à 8 jours).',
      publics: '',
      faire: 'Au moindre de ces signes après avoir mangé le produit : appelez le 15 ou le 112 sans attendre.',
      urgence: true,
      sources: [['Santé publique France — Botulisme', 'https://www.santepubliquefrance.fr/botulisme/la-maladie']] },
    { id: 'allergene', titre: 'Allergène non déclaré', re: '\\b(allergenes?|non declares?|non mentionnes?)\\b',
      resume: 'Le produit contient un allergène absent de l’étiquette. Il ne présente un risque que pour les personnes allergiques ou intolérantes à cet allergène.',
      symptomes: 'Démangeaisons, plaques sur la peau, gonflement, troubles digestifs, gêne pour respirer.',
      delai: 'Souvent rapide : de quelques minutes à 2 heures après avoir mangé le produit.',
      publics: 'Personnes allergiques à l’allergène cité dans la fiche.',
      faire: 'Difficulté à respirer, gonflement de la gorge, malaise : appelez immédiatement le 15 ou le 112. Pour des signes légers, contactez un médecin.',
      urgence: true,
      sources: [['Assurance maladie — Symptômes de l’allergie alimentaire', 'https://www.ameli.fr/assure/sante/themes/allergie/symptomes-diagnostic'],
        ['Assurance maladie — Allergie alimentaire', 'https://www.ameli.fr/assure/sante/themes/allergies-alimentaires/bons-reflexes-consultation-medicale']] },
    { id: 'oxyde-ethylene', titre: 'Oxyde d’éthylène (résidu de pesticide)', re: '\\boxyde d ethylene\\b',
      resume: 'Substance interdite dans l’Union européenne, classée cancérogène. Le rappel est préventif : le risque vient d’une exposition répétée sur une longue durée, pas d’une consommation ponctuelle.',
      symptomes: 'Aucun symptôme attendu après avoir mangé le produit.',
      delai: '',
      publics: '',
      faire: 'Ne consommez plus le produit et rapportez-le. Aucune consultation n’est nécessaire en l’absence de symptôme.',
      sources: [['DGCCRF — Retrait et rappel de produits dangereux', 'https://www.economie.gouv.fr/cedef/fiches-pratiques/retrait-rappel-produits-dangereux']] },
    { id: 'corps-etranger', titre: 'Corps étranger (verre, métal, plastique…)', re: '\\b(corps etrangers?|morceaux? de (verre|metal|plastique)|fragments? de (verre|metal|plastique)|particules? (de |)(verre|metal|metallique|plastique)s?)\\b',
      resume: 'Un morceau de matière dure a pu se glisser dans le produit. Le risque est une blessure de la bouche, des dents ou du tube digestif.',
      symptomes: 'Douleur dans la bouche, la gorge ou le ventre après avoir mangé le produit.',
      delai: '',
      publics: '',
      faire: 'Ne consommez pas le produit. En cas de douleur ou de gêne après l’avoir mangé, demandez conseil à un médecin.',
      sources: [['DGCCRF — Retrait et rappel de produits dangereux', 'https://www.economie.gouv.fr/cedef/fiches-pratiques/retrait-rappel-produits-dangereux']] }
  ];
  // Fiches qui s'appliquent à un rappel (lues dans le motif et les risques), 2 au plus.
  function risquesFor(r) {
    var s = ' ' + norm([r.motif, r.risques, r.descRisque].join(' ')) + ' ';
    return RISQUES.filter(function (f) { return rx(f.re).test(s); }).slice(0, 2);
  }

  /* ---------- Guide du remboursement et suivi ----------
     Tout vient de la fiche officielle (conduite à tenir, modalités de compensation, contact, fin de procédure).
     Le suivi et la photo du justificatif restent sur le téléphone. */
  var DEMARCHES = [['a-faire', 'À faire'], ['en-attente', 'Rapporté, en attente'], ['rembourse', 'Remboursé'], ['clos', 'Terminé sans remboursement']];
  function setDemarche(list, r, status, now) {
    var prev = null;
    (list || []).forEach(function (d) { if (d.id === r.id) prev = d; });
    list = (list || []).filter(function (d) { return d.id !== r.id; });
    if (!status) return list;
    var d = Object.assign({ id: r.id, title: r.title, brand: r.brand || '', fin: r.ended ? '' : (r.fin || ''), since: now || Date.now(), photo: false }, prev || {});
    d.status = status; d.at = now || Date.now();
    if (status === 'rembourse' || status === 'clos') d.done = d.at; else delete d.done;
    list.unshift(d);
    return list.slice(0, 100);
  }
  // Ticket de caisse surveillé où ce rappel a été trouvé (le plus récent), ou null.
  function ticketFor(tickets, id) {
    var t = (tickets || []).filter(function (k) { return (k.hits || []).indexOf(id) >= 0; });
    t.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    return t[0] || null;
  }
  // Étapes du guide, d'après la fiche : [{ t: titre, d: texte }].
  function guideSteps(r) {
    var steps = [];
    var cond = String(r.conduite || '').split(/\s*\|\s*/).filter(Boolean);
    steps.push({ t: 'Ne pas consommer ni utiliser le produit', d: cond.length ? cond.join(' · ') : 'Gardez-le à part en attendant de le rapporter.' });
    var comp = String(r.compensation || '').split(/\s*\|\s*/).filter(Boolean);
    steps.push({ t: 'Rapporter ou se faire rembourser', d: comp.length ? comp.join(' · ') : 'La fiche ne précise pas les modalités : renseignez-vous au point de vente ou auprès du contact indiqué.' });
    steps.push({ t: 'Justificatif', d: /sans ticket|sans preuve|sans justificatif/.test(norm(r.compensation)) ? 'La fiche indique que le remboursement est possible sans ticket de caisse.'
      : 'Prenez le produit ou son emballage, et le ticket de caisse si vous l’avez.' });
    if (r.contact) steps.push({ t: 'Contact', d: r.contact });
    return steps;
  }
  // Texte à partager à un proche : produit, lots, motif, consigne, fiche officielle.
  function shareText(r, url) {
    var lots = r.ident ? identLines(r.ident).slice(0, 3) : [];
    var cond = String(r.conduite || '').split(/\s*\|\s*/).filter(Boolean)[0];
    return ['⚠️ Rappel de produit : ' + r.title + (r.brand ? ' (' + r.brand + ')' : ''),
      lots.length ? 'Concerne : ' + lots.join(' ; ') + (r.ident && identLines(r.ident).length > 3 ? '…' : '') : '',
      r.motif ? 'Motif : ' + String(r.motif).split(/\s*\|\s*/).join(', ') : '',
      cond ? 'À faire : ' + cond : 'À faire : ne pas consommer ni utiliser ce produit.',
      'Fiche officielle RappelConso : ' + (url || r.fiche || 'https://rappel.conso.gouv.fr/'),
      '(Envoyé avec Alerte Panier)'].filter(Boolean).join('\n');
  }
  // Enseignes mises en avant et suivies : magasin choisi, magasins habituels, enseignes cochées, et le magasin où
  // l'on se trouve (détection application ouverte) en premier tant que la détection est récente.
  function storeKeys(prefs) {
    var k = (prefs.enseignes || []).slice();
    (prefs.habituels || []).forEach(function (s) { if (s && s.key && k.indexOf(s.key) < 0) k.unshift(s.key); });
    // Enseignes de mes cartes de fidélité (réglage activé par défaut) : après les choix explicites, tri seulement.
    if (prefs.cardsInStores !== false) (prefs.cardKeys || []).forEach(function (x) { if (x && k.indexOf(x) < 0) k.push(x); });
    if (prefs.store && prefs.store.key) { k = k.filter(function (x) { return x !== prefs.store.key; }); k.unshift(prefs.store.key); }
    var h = hereStore(prefs);
    if (h && h.key) { k = k.filter(function (x) { return x !== h.key; }); k.unshift(h.key); }
    return k;
  }

  /* ---------- Mes magasins habituels ----------
     Jusqu'à 5 magasins précis (trouvés autour de soi). Leur enseigne est suivie comme une enseigne cochée :
     rappels en tête de liste (rien n'est masqué) et alerte à chaque nouveau rappel qui la cite, y compris
     application fermée sur Android (veille en arrière-plan). */
  var MAX_HABITUELS = 5;
  function habituelKey(s) { return s ? String(s.id || (s.name + '@' + s.key)) : ''; }
  function isHabituel(list, s) {
    var id = habituelKey(s);
    return (list || []).some(function (x) { return habituelKey(x) === id; });
  }
  // Ajoute ou retire un magasin. Renvoie { list, added, full }.
  function toggleHabituel(list, s) {
    list = (list || []).slice();
    var id = habituelKey(s), i = -1;
    list.forEach(function (x, j) { if (habituelKey(x) === id) i = j; });
    if (i >= 0) { list.splice(i, 1); return { list: list, added: false, full: false }; }
    if (list.length >= MAX_HABITUELS) return { list: list, added: false, full: true };
    list.push({ id: s.id || '', name: s.name || 'Magasin', key: s.key || '', addr: s.addr || '', shop: s.shop || '',
      lat: s.lat != null ? +(+s.lat).toFixed(4) : null, lon: s.lon != null ? +(+s.lon).toFixed(4) : null });
    return { list: list, added: true, full: false };
  }
  // Rappels en cours qui citent l'enseigne d'un magasin, du plus récent au plus ancien (résumé, jamais un filtre).
  function storeSummary(recs, store) {
    if (!store || !store.key) return { count: 0, items: [] };
    var items = dedupe(recs || []).filter(function (r) { return !r.ended && soldAt(r, store.key); })
      .sort(function (a, b) { return (parseDate(b.date) || 0) - (parseDate(a.date) || 0); });
    return { count: items.length, items: items };
  }

  /* Rangée « Magasin » de l'onglet France (1.21.0) : [clé, nom, nombre de rappels en cours qui citent l'enseigne].
     Mes enseignes d'abord, puis de la plus citée à la moins citée ; celles sans rappel restent proposées, en dernier.
     Le nombre suit la catégorie choisie. Sert à mettre en avant, jamais à masquer. */
  function storeChoices(recs, mine, cat) {
    var live = dedupe(recs || []).filter(function (r) { return !r.ended && (!cat || sameCat(cat, r.cat)); })
      .map(function (r) { return ' ' + norm(r.distrib) + ' '; });
    var first = (mine || []).filter(function (k, i, a) { return k && a.indexOf(k) === i; });
    var rows = first.concat(ENSEIGNES.map(function (e) { return e[0]; }).filter(function (k) { return first.indexOf(k) < 0; }))
      .map(function (k) { return [k, enseigneLabel(k), live.filter(function (n) { return soldIn(n, k); }).length]; });
    return rows.slice(0, first.length).concat(rows.slice(first.length).sort(function (a, b) { return b[2] - a[2] || a[1].localeCompare(b[1], 'fr'); }));
  }

  /* ---------- Magasin où l'on se trouve, application ouverte ----------
     Positions suivies sur le téléphone. Présence confirmée 45 s près d'un magasin : passer devant en voiture ne
     déclenche rien. On reste « dans » le magasin jusqu'à 150 m (rayons du fond), 300 m sans autre magasin
     (parking). Les magasins proches viennent d'OpenStreetMap, interrogé avec une position arrondie à ~100 m. */
  var STORE_IN = 150, STORE_OUT = 300, STORE_ACC = 200, STORE_DWELL = 45000;
  var HERE_TTL = 2 * 3600000;   // un magasin détecté reste « actuel » 2 h sans nouvelle position
  var VISIT_GAP = 6 * 3600000;  // une alerte par magasin toutes les 6 h au plus
  var NEAR_RADIUS = 800, NEAR_MOVE = 300, NEAR_TTL = 7 * 86400000;
  function nearQuery(lat, lon) {
    return '[out:json][timeout:25];(nwr["shop"~"^(' + SHOP_TYPES + ')$"](around:' + NEAR_RADIUS + ',' +
      Number(lat).toFixed(3) + ',' + Number(lon).toFixed(3) + '););out center tags;';
  }
  function storesNeedRefresh(cache, lat, lon, now) {
    if (!cache || !cache.stores || (now || Date.now()) - cache.at > NEAR_TTL) return true;
    var d = distance(cache.lat, cache.lon, lat, lon);
    return d == null || d > NEAR_MOVE;
  }
  function hereStore(prefs, now) {
    var h = prefs && prefs.here;
    return h && h.at && (now || Date.now()) - h.at < HERE_TTL ? h : null;
  }
  /* state : { hereId, here, pendingId, pendingAt } ; fix : { lat, lon, acc, at }.
     Renvoie { state, event: 'enter' | 'leave' | 'stay' | null, store }. */
  function trackStore(state, fix, stores) {
    var st = Object.assign({}, state || {}), now = fix.at || Date.now();
    if (fix.acc != null && fix.acc > STORE_ACC) return { state: st, event: null, store: null }; // trop imprécis : on attend
    var lim = Math.min(STORE_IN, Math.max(70, fix.acc || 0)), best = null, bd = Infinity;
    (stores || []).forEach(function (s) {
      var d = distance(fix.lat, fix.lon, s.lat, s.lon);
      if (d != null && d <= lim && d < bd) { bd = d; best = s; }
    });
    if (st.here) {
      if (best && best.id === st.hereId) { st.pendingId = null; return { state: st, event: 'stay', store: st.here }; }
      var dh = distance(fix.lat, fix.lon, st.here.lat, st.here.lon);
      if (dh != null && (dh <= STORE_IN || (!best && dh <= STORE_OUT))) return { state: st, event: 'stay', store: st.here };
      // Sorti, ou entré dans un autre magasin (galerie marchande) : le second devra être confirmé à son tour.
      var left = st.here;
      st.here = null; st.hereId = null;
      st.pendingId = best ? best.id : null; st.pendingAt = now;
      return { state: st, event: 'leave', store: left };
    }
    if (!best) { st.pendingId = null; return { state: st, event: null, store: null }; }
    if (st.pendingId === best.id && now - st.pendingAt >= STORE_DWELL) {
      st.here = best; st.hereId = best.id; st.pendingId = null;
      return { state: st, event: 'enter', store: best };
    }
    if (st.pendingId !== best.id) { st.pendingId = best.id; st.pendingAt = now; }
    return { state: st, event: null, store: null };
  }
  function visitDue(visits, id, now) { return !(visits && visits[id] && (now || Date.now()) - visits[id] < VISIT_GAP); }

  /* ---------- Veille application fermée (APK Android) ----------
     Le téléphone vérifie lui-même, toutes les 30 min environ, les rappels publiés depuis la dernière
     synchronisation. L'application lui confie seulement ce qu'il faut pour comparer : codes-barres suivis,
     enseignes et catégories suivies. Rien ne quitte le téléphone (une requête anonyme à RappelConso). */
  // 1.19.0 : codes-barres probables des tickets encore surveillés (catalogue Open Food Facts) : [[code, produit]].
  function ticketCodeList(tickets, prefs) {
    if (prefs && prefs.alertTickets === false) return [];
    var out = [], seen = {};
    activeTickets(tickets).forEach(function (t) {
      (t.codes || []).forEach(function (c) {
        (c.codes || []).forEach(function (k) { var z = stripZ(k); if (z && !seen[z]) { seen[z] = 1; out.push([z, c.name || c.line || '']); } });
      });
    });
    return out.slice(0, 400);
  }
  function veilleConfig(prefs, products, history, sync, latest, stock, tickets, shared) {
    prefs = prefs || {};
    products = watchedList(products, stock);
    // 1.22.0 : à qui est un produit (code-barres ou nom) quand il n'est pas à moi, pour le titre de la notification.
    var owners = {}, mine = {};
    products.forEach(function (p) {
      var n = whoName(prefs, p && p.who);
      [stripZ(p && p.code), String((p && p.name) || '').trim().slice(0, 80)].forEach(function (k) { if (k) { if (n) owners[k] = n; else mine[k] = 1; } });
    });
    Object.keys(mine).forEach(function (k) { delete owners[k]; });
    if (prefs.alertProducts === false) owners = {};
    var codes = [], w = watchSets(products, history, prefs);
    (products || []).forEach(function (p) {
      var k = stripZ(p && p.code);
      if (k && codes.indexOf(k) < 0) codes.push(k);
    });
    var shops = storeKeys(Object.assign({}, prefs, { here: null }));
    var keys = prefs.alertStores === false ? [] : shops;
    var off = prefs.alertProducts === false;
    var labels = {};
    keys.forEach(function (k) { labels[k] = enseigneLabel(k); });
    var foyer = prefs.alertFoyer === false ? [] : (prefs.profiles || []).filter(function (p) { return p && !p.paused; }).map(function (p) {
      return { name: p.name, rules: foyerRules(p).filter(function (ru) { return ru.level === 'haute'; })
        .map(function (ru) { return { need: ru.need, scope: ru.scope }; }) };
    }).filter(function (f) { return f.rules.length; });
    return {
      enabled: !!prefs.notif && prefs.bgCheck !== false,
      foyer: foyer,
      products: off ? [] : codes.slice(0, 600),
      // 1.14.0 : scans récents (non suivis), noms comparables et mots ignorés, enseignes pour les codes article.
      scans: off ? [] : Array.from(w.scans.keys()).slice(0, 200),
      names: off ? [] : w.names, owners: owners,
      stop: Object.keys(STOP), weak: Object.keys(WEAK), shops: shops,
      keys: keys, labels: labels,
      cats: prefs.alertCats === false ? [] : (prefs.cats || []).slice(),
      brands: ENSEIGNES.map(function (e) { return [e[0], e[1], e[2].source]; }),
      since: (sync && sync.last) || '',
      // Fiches déjà vues par l'application : jamais annoncées une seconde fois par la veille.
      seen: (latest || []).map(function (r) { return String(r.id); }).slice(0, 200),
      // 1.19.0 : tickets (codes probables) et alertes Europe / hors UE déjà vues par l'application.
      tickets: off ? [] : ticketCodeList(tickets, prefs),
      shared: (shared || []).map(String).slice(-1600)
    };
  }

  /* Rattrapage : les 100 dernières lignes, puis les pages suivantes tant qu'elles restent plus récentes que la
     dernière synchronisation (téléphone resté éteint, application pas ouverte depuis des semaines…). */
  function fetchRecent(s, since) {
    return query(s, { limit: 100 }).then(function (j) {
      var first = (j.results || []).map(function (r) { return toRecall(r, s); });
      var res = { total: j.total_count, page: dedupe(first), extra: [], truncated: false };
      var sinceD = parseDate(since);
      if (!sinceD) return res;
      var newer = function (r) { var d = parseDate(r.date); return d && d > sinceD; };
      var reached = function (list) { return list.length < 100 || list.some(function (r) { return !newer(r); }); };
      if (reached(first)) return res;
      var page = 1;
      function next() {
        if (page >= CATCHUP_PAGES) { res.truncated = true; return res; }
        return query(s, { limit: 100, offset: 100 * page++ }).then(function (k) {
          var rs = (k.results || []).map(function (r) { return toRecall(r, s); });
          res.extra = res.extra.concat(rs.filter(newer));
          return reached(rs) ? res : next();
        }).catch(function () { res.truncated = true; return res; });
      }
      return next();
    });
  }
  /* « Publiés ces 7 derniers jours » : TOUTES les fiches de la semaine, pas seulement les 100 dernières lignes.
     Pages de 100 lignes, de la plus récente à la plus ancienne, jusqu'à la première ligne plus vieille que 7 jours
     (WEEK_PAGES pages au plus). Même fenêtre glissante que la pastille : maintenant moins 7 × 24 h. */
  var WEEK_MS = 7 * 86400000, WEEK_PAGES = 10;
  function weekStart(now) { return (now || Date.now()) - WEEK_MS; }
  function inWeek(r, now) { var d = parseDate(r && r.date); return !!d && d.getTime() >= weekStart(now); }
  function weekOf(items, now) {
    return (items || []).filter(function (r) { return inWeek(r, now); });
  }
  function fetchWeek(s, now) {
    now = now || Date.now();
    var rows = [], page = 0;
    function next() {
      return query(s, { limit: 100, offset: 100 * page++ }).then(function (j) {
        var rs = (j.results || []).map(function (r) { return toRecall(r, s); });
        rows = rows.concat(rs);
        var done = rs.length < 100 || rs.some(function (r) { return !inWeek(r, now); });
        if (done) return { at: now, items: dedupe(weekOf(rows, now)), complete: true };
        if (page >= WEEK_PAGES) return { at: now, items: dedupe(weekOf(rows, now)), complete: false };
        return next();
      });
    }
    return next();
  }
  /* ---------- Rappels en cours, liste complète (1.19.0) ----------
     Les comptes « rappels en cours qui citent l'enseigne » (magasin reconnu, bandeau, carte de fidélité, magasins
     habituels, alerte à l'approche) ne portaient que sur les 100 dernières fiches. On demande maintenant à RappelConso
     toutes les fiches encore en cours : fin de procédure à venir, ou publiées depuis moins de 90 jours (même règle que
     lifecycle). Une seule requête « export » ; repli par pages de 100 si l'export est refusé. */
  var LIVE_TTL = 30 * 60000, LIVE_MAX_AGE = 24 * 3600000, LIVE_PAGES = 15;
  function liveDay(t) {
    var d = new Date(t);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function liveWhere(s, now) {
    var m = s.map, isDate = function (f) { return f && /date/.test(s.types[f] || ''); }, parts = [];
    if (isDate(m.fin)) parts.push(m.fin + " >= date'" + liveDay(now) + "'");
    if (isDate(m.date)) parts.push(m.date + " >= date'" + liveDay(now - ACTIVE_DAYS * 86400000) + "'");
    return parts.join(' or ');
  }
  function liveFields(s) {
    var out = [];
    Object.keys(s.map).forEach(function (k) { var f = s.map[k]; if (f && out.indexOf(f) < 0) out.push(f); });
    return out.join(',');
  }
  function exportURL(s, o) {
    var p = new URLSearchParams();
    if (o.where) p.set('where', o.where);
    if (o.select) p.set('select', o.select);
    if (s.map.date) p.set('order_by', s.map.date + ' desc');
    p.set('limit', String(o.limit || 2000));
    return API_BASE + s.ds + '/exports/json?' + p.toString();
  }
  // { at, items (en cours seulement), complete, via: 'export' | 'pages' }
  function fetchLive(s, now) {
    now = now || Date.now();
    var where = liveWhere(s, now);
    function done(rows, complete, via) {
      return { at: now, items: dedupe(rows.map(function (r) { return toRecall(r, s); })).filter(function (r) { return !r.ended; }), complete: complete, via: via };
    }
    function pages() {
      var rows = [], page = 0;
      function next() {
        return query(s, { where: where, limit: 100, offset: 100 * page++ }).then(function (j) {
          var rs = j.results || [];
          rows = rows.concat(rs);
          if (rs.length < 100) return done(rows, true, 'pages');
          if (page >= LIVE_PAGES) return done(rows, false, 'pages');
          return next();
        });
      }
      return next();
    }
    if (!where) return pages(); // dates non filtrables : les fiches les plus récentes, page par page
    return getJSON(exportURL(s, { where: where, select: liveFields(s) }), 30000).then(function (rows) {
      if (!Array.isArray(rows)) throw new Error('export illisible');
      return done(rows, rows.length < 2000, 'export');
    }).catch(function () { return pages(); });
  }
  // Fiches à compter : la liste complète si elle a moins de 24 h, plus les dernières fiches chargées (les plus fraîches).
  function liveMerge(live, latest, now) {
    var base = (latest && latest.items) || [];
    if (!live || !live.items || (now || Date.now()) - live.at > LIVE_MAX_AGE) return { at: latest && latest.at, items: base, complete: false };
    return { at: Math.max(live.at, (latest && latest.at) || 0), items: dedupe(base.concat(live.items)), complete: !!live.complete, liveAt: live.at };
  }
  function liveStale(live, now, ttl) { return !live || !live.at || (now || Date.now()) - live.at > (ttl || LIVE_TTL); }

  /* Surveillance ciblée : on demande directement au jeu « codes » les fiches qui portent un code-barres suivi,
     quelle que soit leur date. Rattrape un rappel publié hors de la fenêtre des dernières lignes, et
     détecte les fiches MODIFIÉES (nouveaux lots) grâce à leur empreinte. */
  function watchProducts(products, force, lastAt) {
    var codes = [];
    (products || []).forEach(function (p) { var k = stripZ(p.code); if (k && codes.indexOf(k) < 0) codes.push(k); });
    codes = codes.slice(0, 120);
    if (!codes.length || (!force && lastAt && Date.now() - lastAt < WATCH_EVERY)) return Promise.resolve(null);
    return loadSchema(false, 'codes').then(function (cs) {
      if (!cs.map.gtin) return null; // pas de colonne de codes : vérification manuelle (« Vérifier tous mes produits »)
      var out = [], chunks = [];
      for (var i = 0; i < codes.length; i += 20) chunks.push(codes.slice(i, i + 20));
      return chunks.reduce(function (p, ch) {
        return p.then(function () {
          return query(cs, { where: gtinWhere(cs, ch), limit: 100 }).then(function (j) {
            out = out.concat((j.results || []).map(function (r) { return toRecall(r, cs); }));
          });
        });
      }, Promise.resolve()).then(function () { return dedupe(out); });
    });
  }
  // Empreinte d'une fiche : change quand la DGCCRF publie une nouvelle version (lots, distributeurs…).
  function fingerprint(r) {
    var s = String(r.ident || '') + '#' + r.gtins.join(','), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (r.ver || '') + ':' + (h >>> 0).toString(36);
  }
  /* Compare les produits suivis aux fiches trouvées par la surveillance ciblée.
     - rappel publié après la dernière vérification du produit → alerte « produit » ;
     - fiche modifiée et lot de l'utilisateur jusque-là absent → nouvelle vérification du lot, alerte « lot »
       si le lot figure désormais sur la fiche.
     Ne fait jamais repasser un produit rappelé en « aucun rappel » (une fiche peut manquer au jeu « codes »). */
  function compareWatched(products, watched, versions, prefs, alerted) {
    var hits = [], updates = [], now = Date.now(), nv = {};
    products.forEach(function (p) {
      if (!stripZ(p.code)) return; // produit rangé sans code-barres : comparé par le nom
      var k = stripZ(p.code), up = { code: p.code, checked: now }, since = p.checked || p.added || 0;
      var mine = watched.filter(function (r) { return r.gtins.some(function (g) { return stripZ(g) === k; }); });
      if (mine.length) up.status = 'rappel';
      else if (p.status !== 'rappel') up.status = 'ok';
      mine.forEach(function (r) {
        var fp = fingerprint(r), old = versions[r.id];
        nv[r.id] = fp;
        var pub = parseDate(r.date);
        if (prefs.alertProducts !== false && !alerted.has(r.id) && (p.status !== 'rappel' || (pub && pub.getTime() > since))) {
          alerted.add(r.id);
          hits.push({ id: r.id, title: r.title, why: ['produit'], at: now, read: false, recall: r });
        }
        var lc = p.lotCheck;
        if (old && old !== fp && lc && lc.rid === r.id && (lc.verdict === 'absent' || lc.verdict === 'probable')) {
          var x = lotCheck(r, { lot: lc.lot, date: lc.date, gtin: p.code });
          if (x.verdict === 'concerne' || x.verdict === 'sanslot' || (x.verdict === 'probable' && lc.verdict === 'absent')) {
            up.lotCheck = Object.assign({}, lc, { verdict: x.verdict, at: now, auto: true, before: lc.verdict });
            if (prefs.alertProducts !== false) {
              hits.push({ id: r.id, title: r.title, why: ['lot'], at: now, read: false, recall: r, lot: lc.lot || lc.date });
            }
          }
        }
      });
      updates.push(up);
    });
    return { hits: hits, updates: updates, versions: nv };
  }
  // Scans récents trouvés par la surveillance ciblée : alerte pour une fiche publiée après le scan.
  function compareScans(scans, watched, prefs, alerted, prodSet) {
    var hits = [], now = Date.now();
    if (prefs.alertProducts === false) return hits;
    (scans || []).forEach(function (h) {
      var k = stripZ(h.code);
      if (prodSet && prodSet.has(k)) return;
      (watched || []).forEach(function (r) {
        if (alerted.has(r.id) || !afterScan(r, h.at) || !r.gtins.some(function (g) { return stripZ(g) === k; })) return;
        alerted.add(r.id);
        hits.push({ id: r.id, title: r.title, why: ['scan'], at: now, read: false, recall: r });
      });
    });
    return hits;
  }
  function applyUpdates(products, updates) {
    var by = {};
    updates.forEach(function (u) { by[stripZ(u.code)] = u; });
    (products || []).forEach(function (p) {
      var u = by[stripZ(p.code)];
      if (!u) return;
      p.checked = u.checked;
      if (u.status) p.status = u.status;
      if (u.lotCheck) p.lotCheck = u.lotCheck;
    });
    return products;
  }
  function newestDate(list, prev) {
    var best = prev, bd = parseDate(prev);
    list.forEach(function (r) { var d = parseDate(r.date); if (d && (!bd || d > bd)) { bd = d; best = r.date; } });
    return best || '';
  }
  // opts.force : surveillance ciblée même si la dernière a moins de 6 h (bouton « Vérifier tous mes produits »).
  function checkNew(opts) {
    opts = opts || {};
    return Promise.all([loadSchema(), kv.get('seen'), kv.get('prefs'), kv.get('products'), kv.get('history'), kv.get('alerts'),
      kv.get('tickets'), kv.get('sync'), kv.get('versions'), kv.get('stock')])
      .then(function (v) {
        var s = v[0], seen = new Set(v[1] || []), prefs = v[2] || {}, products = v[3] || [], alerts = v[5] || [];
        var tickets = activeTickets(v[6]), sync = Object.assign({}, v[7] || {}), versions = v[8] || {};
        var items = watchedList(products, v[9]); // produits suivis, puis frigo et placard (1.22.0)
        var ws = watchSets(items, v[4], prefs), prodSet = ws.prod, scans = recentScans(v[4], prefs);
        // Surveillance ciblée : produits suivis d'abord, puis scans récents (120 codes au plus).
        return fetchRecent(s, sync.last).then(function (got) {
          return watchProducts(items.concat(scans), opts.force, sync.watchAt).catch(function () { return null; }).then(function (watched) {
            var recs = got.page, pool = dedupe(recs.concat(got.extra));
            var first = seen.size === 0, alerted = new Set(alerts.map(function (a) { return a.id; })), hits = [];
            var mineOnly = function (w) { return PRODUCT_WHY.indexOf(w) >= 0; };
            pool.forEach(function (r) {
              if (alerted.has(r.id)) return;
              var info = {}, why = reasons(r, prefs, prodSet, tickets, ws, info);
              // Premier lancement : on n'alerte que sur les produits et les achats de l'utilisateur.
              if (first) why = why.filter(function (w) { return mineOnly(w) || w === 'ticket'; });
              else if (seen.has(r.id)) why = why.filter(mineOnly);
              if (why.length) {
                alerted.add(r.id);
                hits.push(Object.assign({ id: r.id, title: r.title, why: why, at: Date.now(), read: false, recall: r }, info.via ? { via: info.via } : {}));
              }
            });
            var updates = [], writes = [];
            if (watched) {
              var w = compareWatched(items, watched, versions, prefs, alerted);
              hits = hits.concat(w.hits, compareScans(scans, watched, prefs, alerted, prodSet)); updates = w.updates;
              sync.watchAt = Date.now();
              writes.push(kv.set('versions', Object.assign({}, versions, w.versions)));
              writes.push(kv.set('products', applyUpdates(products, updates)));
            }
            sync.last = newestDate(pool, sync.last);
            sync.at = Date.now();
            var newSeen = pool.map(function (r) { return r.id; }).concat(Array.from(seen))
              .filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 1500);
            tagOwners(hits, prefs, items, tickets);
            var all = hits.concat(alerts).slice(0, 60);
            // La base hors ligne reçoit les codes des nouvelles fiches : elle ne vieillit plus entre deux téléchargements.
            writes.push(kv.get('index').then(function (idx) {
              if (!idx || !idx.map) return;
              var n = 0;
              pool.concat(watched || []).forEach(function (r) { n += indexAdd(idx.map, r); });
              if (n) { idx.codes += n; idx.upd = Date.now(); return kv.set('index', idx); }
            }));
            writes.push(kv.set('seen', newSeen), kv.set('sync', sync),
              kv.set('latest', { at: Date.now(), total: got.total, items: recs }), hits.length ? kv.set('alerts', all) : null);
            return Promise.all(writes).then(function () {
              return {
                schema: s, recs: recs, total: got.total, hits: hits, alerts: all, prefs: prefs, updates: updates,
                catchup: got.extra.length, truncated: got.truncated, watched: !!watched
              };
            });
          });
        });
      });
  }

  /* ---------- Union européenne : alertes Safety Gate ----------
     Produits non alimentaires dangereux signalés par les autorités des pays de l'UE (Commission européenne,
     licence CC0). GitHub Actions convertit chaque jour les rapports hebdomadaires en un fichier compact
     (scripts/build-eu.js, workflow donnees.yml) publié sur la branche « donnees » du dépôt : le téléphone ne
     télécharge que ce fichier, sans dépendre de GitHub Pages. L'APK en embarque une copie (eu/alertes.json). */
  var EU_DATA_URL = 'https://raw.githubusercontent.com/sairus95/alerte-panier/donnees/eu/alertes.json';
  var EU_FILE = 'eu/alertes.json';
  var EU_EVERY = 6 * 3600000;
  /* Fichiers publiés chaque jour sur la branche « donnees » (liste européenne), sinon copie
     embarquée dans l'APK. Gardés sur le téléphone (hors ligne), jamais remplacés par des données plus anciennes. */
  /* Retéléchargé après 6 h, à la demande (bouton « Actualiser »), et après chaque mise à jour de l'application
     (champ « app » : une nouvelle version peut lire de nouvelles sources, cas de la 1.18.0 Australie / Nouvelle-Zélande
     restée sur l'ancien fichier jusqu'à 6 h). */
  function appVersion() { return (self.LOTCHECK_VERSION && self.LOTCHECK_VERSION.version) || ''; }
  function sharedFresh(c, now) { return !!(c && c.data && now - c.at < EU_EVERY && c.app === appVersion()); }
  function loadShared(key, urls, field, force, label) {
    return kv.get(key).then(function (c) {
      if (!force && sharedFresh(c, Date.now())) return c;
      var i = 0;
      function next() {
        if (i >= urls.length) { if (c && c.data) return c; throw new Error(label + ' indisponible'); }
        return getJSON(urls[i++], 30000).then(function (d) {
          if (!d || !Array.isArray(d[field])) throw new Error('format');
          // Jamais de retour en arrière (copie embarquée plus ancienne que les données déjà reçues).
          if (c && c.data && String(c.data.generated) > String(d.generated)) return next();
          var n = { at: Date.now(), data: d, app: appVersion() };
          return kv.set(key, n).then(function () { return n; });
        }).catch(next);
      }
      return next();
    });
  }
  // Sources dont le dernier relevé réussi a plus de 48 h (le fichier, lui, est reconstruit deux fois par jour) : [{ nom, at }].
  function lateSources(data, now) {
    var src = (data && data.sources) || {}, lim = (now || Date.now()) - 48 * 3600000;
    return Object.keys(src).filter(function (k) { var d = Date.parse(src[k].at || ''); return d && d < lim; })
      .map(function (k) { return { nom: src[k].autorite || src[k].nom || k, at: src[k].at }; });
  }
  function loadEurope(force) { return loadShared('europe', [EU_DATA_URL, EU_FILE], 'alerts', force, 'Liste européenne'); }

  function euRoute(id) { return 'eu-' + String(id).replace(/[^A-Za-z0-9]/g, '-'); }
  function euByCode(data, code) {
    var k = stripZ(code);
    if (!k || !data) return [];
    return (data.alerts || []).filter(function (a) { return (a.g || []).some(function (g) { return stripZ(g) === k; }); });
  }
  function euText(a) { return norm([a.p, a.b, a.n, a.m, a.cat, a.sc, a.lot, (a.g || []).join(' '), (a.r || []).join(' '), a.nc, a.co, a.cl, a.src === 'rasff' ? 'rasff alimentaire' : '', (a.web || []).join(' ')].join(' ')); }
  // Recherche (marque, produit, modèle, code-barres, lot, pays…) et catégorie ; plus récentes d'abord.
  /* Pays d'une alerte européenne : « nc » = pays qui l'a signalée (toujours rempli), « co » = pays d'origine
     du produit (fabrication, souvent la Chine). Valeurs en français, telles que publiées. */
  function euCountry(a, mode) { return String((mode === 'co' ? a.co : a.nc) || '').trim(); }
  function euFilter(data, q, cat, pays, mode) {
    var n = norm(q), words = n ? n.split(' ') : [];
    return ((data && data.alerts) || []).filter(function (a) {
      if (cat && a.cat !== cat) return false;
      if (pays && euCountry(a, mode) !== pays) return false;
      if (!words.length) return true;
      var t = euText(a);
      return words.every(function (w) { return t.indexOf(w) >= 0; });
    }).sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
  }
  function euCats(data) {
    var c = {};
    ((data && data.alerts) || []).forEach(function (a) { if (a.cat) c[a.cat] = (c[a.cat] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; });
  }
  // Sous-menu « pays » de l'onglet Europe : [valeur, libellé, nombre]. France d'abord, puis du plus fréquent
  // au moins fréquent ; « Inconnu » en dernier. Le nombre tient compte de la catégorie choisie.
  var EU_PAYS_LABEL = { 'European Commission': 'Commission européenne' };
  function euPays(data, mode, cat) {
    var c = {};
    ((data && data.alerts) || []).forEach(function (a) {
      if (cat && a.cat !== cat) return;
      var k = euCountry(a, mode); if (k) c[k] = (c[k] || 0) + 1;
    });
    var rank = function (k) { return k === 'France' ? 0 : /^inconnu$/i.test(k) ? 2 : 1; };
    return Object.keys(c).sort(function (a, b) {
      return rank(a) - rank(b) || c[b] - c[a] || a.localeCompare(b, 'fr');
    }).map(function (k) { return [k, EU_PAYS_LABEL[k] || k, c[k]]; });
  }
  // Alertes européennes portant le code-barres d'un produit suivi, pas encore signalées à l'utilisateur.
  function euProductHits(data, products, alerted) {
    var set = new Set((products || []).map(function (p) { return stripZ(p.code); })), hits = [];
    ((data && data.alerts) || []).forEach(function (a) {
      var id = euRoute(a.id);
      if (alerted.has(id)) return;
      if ((a.g || []).some(function (g) { return set.has(stripZ(g)); })) {
        alerted.add(id);
        hits.push({ id: id, title: [a.p, a.b].filter(Boolean).join(' — '), why: ['europe'], at: Date.now(), read: false, eu: a });
      }
    });
    return hits;
  }

  /* ---------- Codes-barres dessinés à partir des numéros ----------
     EAN-13, EAN-8 et UPC-A (12 chiffres, dessiné en EAN-13 avec un 0 devant : mêmes barres) en SVG, pour montrer
     le code d'un produit rappelé ou suivi à la caisse ou au service client sans ticket. GTIN-14 commençant par 0
     ramené à 13 chiffres. Renvoie null si le numéro ne peut pas être dessiné (clé de contrôle fausse, longueur). */
  var EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  var EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
  var EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
  var EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  function barcodeDigits(code) {
    var c = String(code == null ? '' : code).replace(/\D/g, '');
    if (c.length === 14 && c[0] === '0') c = c.slice(1);
    if (c.length === 12) c = '0' + c;
    if (c.length < 8) return null;
    if (c.length > 8 && c.length < 13) c = c.padStart(13, '0');
    if ((c.length !== 13 && c.length !== 8) || !validGTIN(c)) return null;
    return c;
  }
  // Modules (1 = barre, 0 = espace), sans les marges.
  function barcodeModules(code) {
    var c = barcodeDigits(code);
    if (!c) return null;
    var d = c.split('').map(Number), m = '101';
    if (c.length === 8) {
      for (var i = 0; i < 4; i++) m += EAN_L[d[i]];
      m += '01010';
      for (i = 4; i < 8; i++) m += EAN_R[d[i]];
    } else {
      var par = EAN_PARITY[d[0]];
      for (i = 1; i < 7; i++) m += (par[i - 1] === 'L' ? EAN_L : EAN_G)[d[i]];
      m += '01010';
      for (i = 7; i < 13; i++) m += EAN_R[d[i]];
    }
    return { digits: c, modules: m + '101' };
  }
  function barcodeSvg(code, title) {
    var b = barcodeModules(code);
    if (!b) return null;
    var m = b.modules, q = 9, w = m.length + 2 * q, h = 60, bars = '', x = 0;
    // Barres de garde (début, milieu, fin) plus longues, comme sur les emballages.
    var guard = b.digits.length === 8 ? [[0, 3], [31, 36], [64, 67]] : [[0, 3], [45, 50], [92, 95]];
    while (x < m.length) {
      if (m[x] === '1') {
        var s = x; while (x < m.length && m[x] === '1') x++;
        var long = guard.some(function (g) { return s >= g[0] && s < g[1]; });
        bars += '<rect x="' + (s + q) + '" y="2" width="' + (x - s) + '" height="' + (long ? h + 6 : h) + '"/>';
      } else x++;
    }
    var t = (title || 'Code-barres') + ' ' + b.digits;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + (h + 10) + '" role="img" aria-label="' + t.replace(/[<>&"]/g, '') + '" shape-rendering="crispEdges">' +
      '<rect width="' + w + '" height="' + (h + 10) + '" fill="#fff"/><g fill="#000">' + bars + '</g></svg>';
  }
  // Chiffres groupés comme sous les barres : 3 017620 422003 (EAN-13), 1234 5670 (EAN-8).
  function barcodeText(code) {
    var c = barcodeDigits(code);
    if (!c) return '';
    return c.length === 8 ? c.slice(0, 4) + ' ' + c.slice(4) : c[0] + ' ' + c.slice(1, 7) + ' ' + c.slice(7);
  }

  /* ---------- Rappels officiels hors UE : Canada, États-Unis, Royaume-Uni, Australie, Nouvelle-Zélande ----------
     Données ouvertes des autorités (scripts/monde.js), converties chaque jour par donnees.yml. Présentées comme
     « rappelé au Canada / aux États-Unis / au Royaume-Uni », jamais comme un rappel français : un produit rappelé
     ailleurs n'est pas forcément vendu en France. Suisse, Belgique et OCDE : liens vers leurs sites (data.liens). */
  var MONDE_DATA_URL = 'https://raw.githubusercontent.com/sairus95/alerte-panier/donnees/monde/alertes.json';
  var MONDE_FILE = 'monde/alertes.json';
  // Catalogue Open Food Facts (1.19.0) : même branche « donnees », fichier compressé (gzip), rafraîchi chaque semaine.
  var OFF_DATA_URL = 'https://raw.githubusercontent.com/sairus95/alerte-panier/donnees/off/catalogue-fr.tsv.gz';
  var OFF_FILE = 'off/catalogue-fr.tsv.gz';
  var PAYS = { CA: 'Canada', US: 'États-Unis', GB: 'Royaume-Uni', AU: 'Australie', NZ: 'Nouvelle-Zélande', CH: 'Suisse', BE: 'Belgique' };
  function loadMonde(force) { return loadShared('monde', [MONDE_DATA_URL, MONDE_FILE], 'alerts', force, 'Liste des rappels hors UE'); }
  function mondeRoute(id) { return 'monde-' + String(id).replace(/[^A-Za-z0-9]/g, '-'); }
  function mondeText(a) { return norm([a.t, a.p, a.b, a.r, a.cat, a.cl, a.lot, a.act, a.n, (a.g || []).join(' '), (a.al || []).join(' '), (a.co || []).join(' '), a.sold, PAYS[a.pays]].join(' ')); }
  // Recherche (produit, marque, motif, lot, code-barres…) et pays ; plus récentes d'abord. Un code-barres
  // cherché est comparé sans les zéros de tête.
  function mondeFilter(data, q, pays) {
    var n = norm(q), words = n ? n.split(' ') : [], code = /^\d{8,14}$/.test(String(q || '').trim()) ? stripZ(q) : '';
    return ((data && data.alerts) || []).filter(function (a) {
      if (pays && a.pays !== pays) return false;
      if (code) return (a.g || []).some(function (g) { return stripZ(g) === code; });
      if (!words.length) return true;
      var t = mondeText(a);
      return words.every(function (w) { return t.indexOf(w) >= 0; });
    }).sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
  }
  function mondeByCode(data, code) {
    var k = stripZ(code);
    if (!k || !data) return [];
    return (data.alerts || []).filter(function (a) { return (a.g || []).some(function (g) { return stripZ(g) === k; }); });
  }
  // [code pays, nom, nombre], du plus fourni au moins fourni.
  function mondePays(data) {
    var c = {};
    ((data && data.alerts) || []).forEach(function (a) { if (a.pays) c[a.pays] = (c[a.pays] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || String(PAYS[a] || a).localeCompare(String(PAYS[b] || b), 'fr'); }).map(function (k) { return [k, PAYS[k] || k, c[k]]; });
  }
  // Rappels hors UE portant le code-barres d'un produit suivi, pas encore signalés.
  function mondeProductHits(data, products, alerted) {
    alerted = alerted || new Set();
    var set = new Set((products || []).map(function (p) { return stripZ(p.code); })), hits = [];
    ((data && data.alerts) || []).forEach(function (a) {
      var id = mondeRoute(a.id);
      if (alerted.has(id)) return;
      if ((a.g || []).some(function (g) { return set.has(stripZ(g)); })) {
        alerted.add(id);
        hits.push({ id: id, title: [a.p || a.t, a.b].filter(Boolean).join(' — '), why: ['monde'], at: Date.now(), read: false, monde: a });
      }
    });
    return hits;
  }

  /* ---------- Magasins proches (OpenStreetMap / Overpass) ---------- */
  // Grandes surfaces alimentaires seulement (1.6.1) : supermarchés et hypermarchés, quelle que soit l'enseigne ;
  // supérettes (Carrefour City, Franprix, U Express…) et magasins bio seulement d'une enseigne connue
  // (pas les épiceries indépendantes). Plus de jouets, bricolage, animalerie, parfumerie…
  var SHOP_TYPES = 'supermarket|hypermarket|convenience|organic';
  var SHOP_ANY_BRAND = { supermarket: 1, hypermarket: 1 };
  // Toute la zone (pas de limite de nombre : « out … 80 » rendait 80 éléments au hasard, souvent sans enseigne connue).
  function overpassQuery(lat, lon, radius) {
    return '[out:json][timeout:25];(nwr["shop"~"^(' + SHOP_TYPES + ')$"](around:' + (radius || 3000) + ',' +
      Number(lat).toFixed(4) + ',' + Number(lon).toFixed(4) + '););out center tags;';
  }
  function distance(a, b, c, d) {
    if (a == null || b == null || c == null || d == null) return null;
    var R = 6371000, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
    var h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // Supermarchés et hypermarchés (toute enseigne), supérettes et magasins bio d'une enseigne connue ;
  // les plus proches d'abord, sans doublon (même nom à moins de 60 m).
  function parseStores(json, lat, lon, max) {
    var out = [];
    ((json && json.elements) || []).forEach(function (el) {
      var t = el.tags || {}, la = el.lat != null ? el.lat : el.center && el.center.lat, lo = el.lon != null ? el.lon : el.center && el.center.lon;
      var key = enseigneKey(t.brand || t.name || '');
      var d = distance(lat, lon, la, lo);
      if (!key || d == null || !t.shop || SHOP_TYPES.split('|').indexOf(t.shop) < 0) return;
      if (!SHOP_ANY_BRAND[t.shop] && key.indexOf('x:') === 0) return; // supérette ou bio indépendante
      out.push({ id: el.type + '/' + el.id, name: t.name || t.brand || 'Magasin', key: key, shop: t.shop, lat: la, lon: lo, dist: d,
        addr: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' ') });
    });
    out.sort(function (a, b) { return a.dist - b.dist; });
    var kept = [];
    out.forEach(function (s) {
      if (!kept.some(function (k) { return k.name === s.name && distance(k.lat, k.lon, s.lat, s.lon) < 60; })) kept.push(s);
    });
    return kept.slice(0, max || 25);
  }

  // Serveurs et lecture des réponses : mêmes règles que OverpassRules.java (APK).
  // overpass.kumi.systems = autre nom d'overpass.private.coffee (même machine) ; openstreetmap.fr = France seulement.
  var OVERPASS_SERVERS = [
    'https://overpass.openstreetmap.fr/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
  ];
  function overpassRegional(url) { return /openstreetmap\.fr/.test(url); }
  function overpassRetryable(code) { return code === 429 || code === 502 || code === 503 || code === 504; }
  function textSnippet(b) {
    var t = String(b || '').replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return 'vide';
    return t.length > 60 ? t.slice(0, 59).trim() + '…' : t;
  }
  function overpassAnswer(body) {
    var b = String(body == null ? '' : body).replace(/﻿/g, '').trim();
    if (b.charAt(0) !== '{') return { error: 'réponse illisible (' + textSnippet(b) + ')' };
    var j;
    try { j = JSON.parse(b); } catch (e) { return { error: 'réponse illisible (JSON incomplet)' }; }
    if (j.remark && /runtime error|timed out|out of memory/i.test(j.remark)) return { error: 'serveur saturé (délai dépassé)' };
    return { json: j, empty: !(j.elements && j.elements.length) };
  }


  /* ---------- Portefeuille de cartes de fidélité ----------
     Seul le code de la carte est rangé et réaffiché en caisse (aucun accès au compte, à la cagnotte ni à
     l'historique). Les numéros restent sur le téléphone : seules les enseignes (sans numéro) peuvent servir au tri
     des rappels et à la veille. Enseignes affichées par leur nom, sans logo. Sous la carte : rappels en cours de
     l'enseigne (jamais devant le code), rappels vendus partout signalés. */
  var MAX_CARDS = 20, CARD_STALE = 30 * 86400000;
  var CARD_FORMATS = ['EAN13', 'EAN8', 'UPC', 'CODE128', 'CODE39', 'QR', 'PDF417'];
  var CARD_COLORS = ['#c8231b', '#1f6feb', '#1a7f37', '#8250df', '#bf8700', '#57606a'];
  // Nom renvoyé par le lecteur (html5-qrcode) → format de la carte.
  function cardFormatOf(name) {
    var n = String(name || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (n === 'EAN13') return 'EAN13';
    if (n === 'EAN8') return 'EAN8';
    if (n === 'UPCA' || n === 'UPCE') return 'UPC';
    if (n === 'CODE128') return 'CODE128';
    if (n === 'CODE39' || n === 'CODE93') return n === 'CODE39' ? 'CODE39' : 'CODE128';
    if (n === 'QRCODE' || n === 'QR') return 'QR';
    if (n === 'PDF417') return 'PDF417';
    return '';
  }
  // Format d'après le numéro seul (saisie à la main) : EAN/UPC si la clé est juste, sinon Code 128.
  function cardFormatGuess(number) {
    var s = String(number || '').replace(/\s+/g, '');
    if (/^\d{13}$/.test(s) && validGTIN(s.padStart(14, '0'))) return 'EAN13';
    if (/^\d{8}$/.test(s) && validGTIN(s.padStart(14, '0'))) return 'EAN8';
    if (/^\d{12}$/.test(s) && validGTIN(s.padStart(14, '0'))) return 'UPC';
    return 'CODE128';
  }
  // Le numéro peut-il être dessiné dans ce format ? Sinon : Code 128 (numéros) ou affichage du numéro seul.
  function cardFormatFits(format, number) {
    var s = String(number || '');
    switch (format) {
      case 'EAN13': return /^\d{13}$/.test(s) && validGTIN(s.padStart(14, '0'));
      case 'EAN8': return /^\d{8}$/.test(s) && validGTIN(s.padStart(14, '0'));
      case 'UPC': return /^\d{12}$/.test(s) && validGTIN(s.padStart(14, '0'));
      case 'CODE39': return /^[0-9A-Z \-.$/+%]+$/.test(s);
      case 'CODE128': return /^[\x20-\x7e]+$/.test(s);
      case 'QR': case 'PDF417': return s.length > 0;
      default: return false;
    }
  }
  function cleanCardNumber(v, format) {
    var s = String(v == null ? '' : v).trim();
    // Les codes 1D (EAN, Code 128 saisi) : espaces retirés ; QR et PDF417 : contenu gardé tel quel.
    if (format !== 'QR' && format !== 'PDF417') s = s.replace(/\s+/g, '');
    return s.slice(0, 300);
  }
  // Carte prête à ranger, ou { error }.
  function makeCard(o, now) {
    o = o || {};
    var name = String(o.name || '').trim().slice(0, 40);
    var key = o.key && o.key !== 'autre' ? String(o.key) : '';
    if (!key && name) { var k = enseigneKey(name); if (k && k.indexOf('x:') !== 0) key = k; }
    if (!name) name = key ? enseigneLabel(key) : '';
    if (!name) return { error: 'Indiquez l’enseigne de la carte.' };
    var format = CARD_FORMATS.indexOf(o.format) >= 0 ? o.format : '';
    var number = cleanCardNumber(o.number, format);
    if (!number) return { error: 'Indiquez le numéro de la carte (ou scannez-la).' };
    if (!format) format = cardFormatGuess(number);
    if (!cardFormatFits(format, number)) format = /^[\x20-\x7e]+$/.test(number) ? 'CODE128' : 'QR';
    return { id: o.id || ('c' + (now || Date.now()).toString(36) + Math.random().toString(36).slice(2, 6)), name: name, key: key,
      number: number, format: format, color: CARD_COLORS.indexOf(o.color) >= 0 ? o.color : CARD_COLORS[5], added: o.added || (now || Date.now()) };
  }
  // Ajoute ou remplace (même id, ou même numéro chez la même enseigne). 20 cartes au plus.
  function putCard(cards, card) {
    var list = (cards || []).filter(function (c) { return c && c.id !== card.id && !(c.number === card.number && (c.key || c.name) === (card.key || card.name)); });
    if (list.length >= MAX_CARDS) return { cards: cards || [], error: 'Vous avez déjà ' + MAX_CARDS + ' cartes : supprimez-en une pour en ajouter une autre.' };
    list.push(card);
    list.sort(function (a, b) { return a.name.localeCompare(b.name, 'fr'); });
    return { cards: list };
  }
  // Enseignes des cartes (sans numéro), pour le tri des rappels et la veille.
  function cardKeys(cards) {
    var k = [];
    (cards || []).forEach(function (c) { if (c && c.key && k.indexOf(c.key) < 0) k.push(c.key); });
    return k;
  }
  // Bandeau sous la carte : rappels en cours qui citent l'enseigne (mêmes comptes que storeSummary) et rappels
  // vendus partout (jamais masqués). Liste de plus de 30 jours : à mettre à jour.
  function cardBanner(card, latest, now) {
    var items = latest && latest.items, at = latest && latest.at;
    if (!items) return { state: 'nodata' };
    if (at && (now || Date.now()) - at > CARD_STALE) return { state: 'stale', at: at };
    var live = dedupe(items).filter(function (r) { return !r.ended; });
    var key = card && card.key;
    var mine = key ? storeSummary(items, { key: key }) : { count: 0, items: [] };
    var broad = live.filter(function (r) { return isBroad(r) && !(key && soldAt(r, key)); }).length;
    return { state: mine.count ? 'count' : 'none', count: mine.count, items: mine.items.slice(0, 3), broad: broad, label: key ? enseigneLabel(key) : (card && card.name) || '', at: at || 0, known: !!key };
  }
  function cardsExport(cards, now) {
    return JSON.stringify({ app: 'Alerte Panier', type: 'cartes', v: 1, exported: new Date(now || Date.now()).toISOString(),
      cards: (cards || []).map(function (c) { return { name: c.name, key: c.key, number: c.number, format: c.format, color: c.color }; }) }, null, 1);
  }
  // Fichier d'export → cartes valides (les autres ignorées), ou { error }.
  function cardsImport(text, existing, now) {
    var j;
    try { j = JSON.parse(text); } catch (e) { return { error: 'Fichier illisible.' }; }
    if (!j || j.type !== 'cartes' || !Array.isArray(j.cards)) return { error: 'Ce fichier n’est pas un export de cartes Alerte Panier.' };
    var list = (existing || []).slice(), added = 0, skipped = 0;
    j.cards.forEach(function (o, i) {
      var c = makeCard(Object.assign({}, o, { id: null }), (now || Date.now()) + i);
      if (c.error) { skipped++; return; }
      var r = putCard(list, c);
      if (r.error) { skipped++; return; }
      list = r.cards; added++;
    });
    return { cards: list, added: added, skipped: skipped };
  }

  /* ---------- Cadre de visée du code-barres ---------- */
  // Zone analysée ET fenêtre affichée (mêmes dimensions) : bande horizontale centrée, à la forme d'un code EAN
  // (environ 1,8 fois plus large que haute), assez grande pour viser sans s'approcher trop (mise au point).
  function scanBox(w, h) {
    w = Math.max(1, w || 0); h = Math.max(1, h || 0);
    var width = Math.round(Math.min(w * 0.86, 400));
    var height = Math.round(Math.min(width / 1.8, h * 0.62));
    height = Math.max(Math.min(80, Math.round(h * 0.9)), height);
    return { width: Math.max(50, width), height: Math.max(50, height) };
  }
  // Le lecteur (html5-qrcode) mesure sa zone sur une image « étirée » (lw × lh), alors que l'écran montre la vidéo
  // recadrée pour remplir le cadre (object-fit: cover). Zone à lui donner pour analyser exactement la fenêtre
  // affichée (box, dans un cadre fw × fh), avec 8 % de marge, sans dépasser son image.
  function scanRegionFor(box, fw, fh, vw, vh, lw, lh) {
    if (!(fw > 0 && fh > 0 && vw > 0 && vh > 0 && lw > 0 && lh > 0)) { var d = scanBox(lw, lh); return evenBox(d.width, d.height); }
    var s = Math.max(fw / vw, fh / vh);
    var bw = box.width / s * (lw / vw) * 1.08, bh = box.height / s * (lh / vh) * 1.08;
    return evenBox(Math.max(50, Math.min(Math.floor(lw), Math.round(bw))), Math.max(50, Math.min(Math.floor(lh), Math.round(bh))));
  }
  // Dimensions paires : avec une largeur impaire, le lecteur ne décode plus aucun code-barres (constaté le 12/12/2026).
  function evenBox(w, h) { return { width: w - (w % 2), height: h - (h % 2) }; }

  /* ---------- Mise à jour de l'application (APK) ---------- */
  var UPDATE_API = 'https://api.github.com/repos/sairus95/alerte-panier/releases/latest';
  var UPDATE_EVERY = 12 * 3600000; // deux recherches par jour au plus (limite anonyme de GitHub : 60 appels par heure)
  var UPDATE_LATER = 3 * 86400000; // « Plus tard » : 3 jours
  function cmpVersion(a, b) {
    var x = String(a || '0').split('.'), y = String(b || '0').split('.');
    for (var i = 0; i < 3; i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  // Ligne cachée des notes de release : <!-- lotcheck-build: {"version":"1.4.0","build":42} -->
  function releaseBuild(rel) {
    var m = /<!--\s*lotcheck-build:\s*(\{[^}]*\})\s*-->/.exec((rel && rel.body) || '');
    if (m) {
      try {
        var o = JSON.parse(m[1]);
        if (o && o.version) return { version: String(o.version), build: parseInt(o.build, 10) || 0 };
      } catch (e) { /* ligne abîmée */ }
    }
    var v = /^v?(\d+\.\d+\.\d+)/.exec((rel && rel.tag_name) || '');
    return v ? { version: v[1], build: 0 } : null;
  }
  function isNewer(remote, local) {
    if (!remote || !local) return false;
    var c = cmpVersion(remote.version, local.version);
    return c > 0 || (c === 0 && (remote.build || 0) > (local.build || 0));
  }
  // Seul un APK hébergé par GitHub est proposé.
  function releaseApk(rel) {
    var a = ((rel && rel.assets) || []).filter(function (x) {
      return /\.apk$/i.test(x.name || '') && /^https:\/\/github\.com\/sairus95\/alerte-panier\/releases\/download\//.test(x.browser_download_url || '');
    })[0];
    return a ? { url: a.browser_download_url, size: a.size || 0, name: a.name } : null;
  }
  function updateFrom(rel, local) {
    var b = releaseBuild(rel), apk = releaseApk(rel);
    if (!b || !apk) return { available: false };
    return { available: isNewer(b, local), version: b.version, build: b.build, url: apk.url, size: apk.size, page: rel.html_url || '' };
  }
  function checkUpdate(local) {
    return getJSON(UPDATE_API, 15000, { headers: { Accept: 'application/vnd.github+json' } }).then(function (rel) { return updateFrom(rel, local); });
  }

  return {
    EU_DATA_URL: EU_DATA_URL, EU_FILE: EU_FILE, loadEurope: loadEurope, lateSources: lateSources, sharedFresh: sharedFresh,
    barcodeDigits: barcodeDigits, barcodeModules: barcodeModules, barcodeSvg: barcodeSvg, barcodeText: barcodeText,
    MONDE_DATA_URL: MONDE_DATA_URL, MONDE_FILE: MONDE_FILE, PAYS: PAYS, loadMonde: loadMonde, mondeRoute: mondeRoute, mondeFilter: mondeFilter,
    mondeByCode: mondeByCode, mondePays: mondePays, mondeProductHits: mondeProductHits,
    euRoute: euRoute, euByCode: euByCode, euFilter: euFilter,
    euCats: euCats, euPays: euPays, euCountry: euCountry, euProductHits: euProductHits,
    API_BASE: API_BASE, DATASETS: DATASETS, CODE_DATASETS: CODE_DATASETS, ACTIVE_DAYS: ACTIVE_DAYS,
    norm: norm, stripZ: stripZ, kv: kv, loadSchema: loadSchema, mapFields: mapFields,
    query: query, q: q, toRecall: toRecall, dedupe: dedupe, validGTIN: validGTIN, parseDate: parseDate, frDate: frDate,
    gtinKind: gtinKind, gtinShow: gtinShow, identGtins: identGtins, identSegs: identSegs, identItems: identItems, identIntro: identIntro, identLines: identLines, lifecycle: lifecycle,
    fetchRecent: fetchRecent, fetchWeek: fetchWeek, weekOf: weekOf, inWeek: inWeek, weekStart: weekStart, watchProducts: watchProducts, compareWatched: compareWatched, fingerprint: fingerprint,
    applyUpdates: applyUpdates,
    ENSEIGNES: ENSEIGNES, enseigneKey: enseigneKey, enseigneLabel: enseigneLabel, soldAt: soldAt,
    isBroad: isBroad, storeRank: storeRank, storeKeys: storeKeys, matchesProducts: matchesProducts,
    lookupOnline: lookupOnline, downloadIndex: downloadIndex, lookupIndex: lookupIndex,
    checkNew: checkNew, reasons: reasons, getJSON: getJSON,
    TICKET_DAYS: TICKET_DAYS, TICKET_BEFORE: TICKET_BEFORE, ticketParse: ticketParse, ticketTokens: ticketTokens,
    ticketMatch: ticketMatch, ticketMatches: ticketMatches, ticketCodeList: ticketCodeList, parseCatalogue: parseCatalogue, catalogueName: catalogueName,
    catalogueProduct: catalogueProduct, ticketProduct: ticketProduct, ticketCodes: ticketCodes, OFF_DATA_URL: OFF_DATA_URL, OFF_FILE: OFF_FILE, activeTickets: activeTickets, ticketUntil: ticketUntil, isoDay: isoDay,
    findDates: findDates, lotNorm: lotNorm, lotEntries: lotEntries, lotCheck: lotCheck, lotRead: lotRead, fmtLotDate: fmtLotDate,
    overpassQuery: overpassQuery, parseStores: parseStores, distance: distance, scanBox: scanBox, scanRegionFor: scanRegionFor,
    MAX_CARDS: MAX_CARDS, CARD_FORMATS: CARD_FORMATS, CARD_COLORS: CARD_COLORS, cardFormatOf: cardFormatOf, cardFormatGuess: cardFormatGuess,
    cardFormatFits: cardFormatFits, makeCard: makeCard, putCard: putCard, cardKeys: cardKeys, cardBanner: cardBanner, cardsExport: cardsExport, cardsImport: cardsImport,
    MAX_HABITUELS: MAX_HABITUELS, habituelKey: habituelKey, isHabituel: isHabituel, toggleHabituel: toggleHabituel, storeSummary: storeSummary, storeChoices: storeChoices, sameCat: sameCat, matchRecall: matchRecall, cap: cap,
    STORE_DWELL: STORE_DWELL, nearQuery: nearQuery, storesNeedRefresh: storesNeedRefresh, hereStore: hereStore, trackStore: trackStore,
    visitDue: visitDue, veilleConfig: veilleConfig,
    MAX_PROFILES: MAX_PROFILES, KINDS: KINDS, ALLERGENES: ALLERGENES, INTOLERANCES: INTOLERANCES, MAX_AUTRES: MAX_AUTRES, cleanAutres: cleanAutres, profileFood: profileFood, foyerRules: foyerRules, foyerTexts: foyerTexts,
    profileReasons: profileReasons, foyerHits: foyerHits, foyerRank: foyerRank, newProfile: newProfile,
    RISQUES: RISQUES, risquesFor: risquesFor, DEMARCHES: DEMARCHES, setDemarche: setDemarche, ticketFor: ticketFor,
    guideSteps: guideSteps, shareText: shareText,
    OVERPASS_SERVERS: OVERPASS_SERVERS, overpassRegional: overpassRegional, overpassRetryable: overpassRetryable, overpassAnswer: overpassAnswer, textSnippet: textSnippet,
    UPDATE_EVERY: UPDATE_EVERY, UPDATE_LATER: UPDATE_LATER, cmpVersion: cmpVersion, releaseBuild: releaseBuild, isNewer: isNewer,
    releaseApk: releaseApk, updateFrom: updateFrom, checkUpdate: checkUpdate,
    SCAN_DAYS: SCAN_DAYS, SHOW_HISTORY: SHOW_HISTORY, MAX_HISTORY: MAX_HISTORY, MAX_NAMES: MAX_NAMES,
    variableKey: variableKey, recallArticles: recallArticles, variableMatches: variableMatches, lookupVariable: lookupVariable, lookupIndexVariable: lookupIndexVariable,
    scanDays: scanDays, recentScans: recentScans, keepHistory: keepHistory, addScan: addScan, afterScan: afterScan,
    splitName: splitName, nameEntry: nameEntry, nameScore: nameScore, nameCandidates: nameCandidates, cleanNames: cleanNames,
    lookupByName: lookupByName, watchSets: watchSets, productHit: productHit, compareScans: compareScans,
    whyText: whyText, hitBody: hitBody, recallTokens: recallTokens,
    PLACES: PLACES, MAX_STOCK: MAX_STOCK, guessPlace: guessPlace, makeStock: makeStock, daysLeft: daysLeft, stockState: stockState, keepStock: keepStock,
    stockActive: stockActive, stockSoon: stockSoon, stockPlan: stockPlan, STOCK_NOTIF: STOCK_NOTIF, watchedList: watchedList,
    proches: proches, whoName: whoName, deNom: deNom, ownersOf: ownersOf, tagOwners: tagOwners, warnText: warnText,
    learnApply: learnApply, learnDiff: learnDiff, learnFrom: learnFrom, learnForget: learnForget, learnCount: learnCount,
    REGIONS: REGIONS, DEPS: DEPS, depName: depName, depRegion: depRegion, zoneParse: zoneParse, zoneRank: zoneRank,
    LIVE_TTL: LIVE_TTL, LIVE_MAX_AGE: LIVE_MAX_AGE, liveWhere: liveWhere, exportURL: exportURL, fetchLive: fetchLive, liveMerge: liveMerge, liveStale: liveStale,
    OCR_WIDTH: OCR_WIDTH, otsu: otsu, ocrCrop: ocrCrop, ocrScale: ocrScale, ocrClean: ocrClean, ocrSkew: ocrSkew, ocrRotate: ocrRotate,
    ocrFix: ocrFix, ocrLine: ocrLine, tokTicket: tokTicket
  };
})();
if (typeof self !== 'undefined') self.AP = AP;
