/* LotCheck — logique partagée entre l'application et le service worker.
   Source des données : RappelConso V2 (DGCCRF / DGAL / DGEC / DGPR), data.economie.gouv.fr */
var AP = (function () {
  'use strict';
  var API_BASE = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/';
  // Jeu principal (une ligne par fiche, GTIN séparés par des espaces), puis la variante triée par GTIN.
  var DATASETS = ['rappelconso-v2-gtin-espaces', 'rappelconso-v2-gtin-trie'];

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD')
      .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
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
    gtin: [/^gtin$/, /gtin/],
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

  function getJSON(url, timeout, init) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, timeout || 15000) : null;
    var opts = Object.assign({}, init || {}, ctl ? { signal: ctl.signal } : {});
    return fetch(url, opts).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.json();
    }).finally(function () { if (t) clearTimeout(t); });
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
  function loadSchema(force) {
    return kv.get('schema').then(function (cached) {
      if (!force && cached && Date.now() - cached.at < 3 * 86400000) return cached;
      var lastErr = null, i = 0;
      function tryNext() {
        if (i >= DATASETS.length) { if (cached) return cached; throw lastErr || new Error('schema'); }
        var ds = DATASETS[i++];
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
          var s = mapFields(fields); s.ds = ds; s.at = Date.now();
          return kv.set('schema', s).then(function () { return s; });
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
  function toRecall(r, s) {
    var m = s.map;
    function txt(k) {
      var v = m[k] != null ? r[m[k]] : undefined;
      if (v == null) return '';
      if (Array.isArray(v)) return v.join(', ');
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v).trim();
    }
    var gtins = txt('gtin').match(/\d{8,14}/g) || [];
    if (!gtins.length) gtins = (txt('ident').match(/\b\d{8,14}\b/g) || []).filter(validGTIN);
    var finDate = parseDate(txt('fin'));
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var title = txt('title') || [txt('models'), txt('brand')].filter(Boolean).join(' — ') || txt('cat') || 'Rappel de produit';
    return {
      id: String(txt('id') || txt('ref') || txt('fiche') || (title + txt('date'))),
      ref: txt('ref'), title: title, date: txt('date'), cat: txt('cat'), subcat: txt('subcat'),
      brand: txt('brand'), models: txt('models'), ident: txt('ident'),
      gtins: Array.from(new Set(gtins)),
      pack: txt('pack'), temp: txt('temp'), salub: txt('salub'), zone: txt('zone'),
      com: (m.comAll || []).map(function (f) { return r[f]; }).filter(Boolean).join(' – '),
      distrib: txt('distrib'), motif: txt('motif'), risques: txt('risques'), precos: txt('precos'),
      descRisque: txt('descRisque'), conduite: txt('conduite'), contact: txt('contact'),
      compensation: txt('compensation'), fin: txt('fin'), infos: txt('infos'), nature: txt('nature'),
      images: txt('images').match(/https?:\/\/[^\s|,;"'<>]+/g) || [],
      fiche: txt('fiche'), pdf: txt('pdf'), distribLink: txt('distribLink'), prodLink: txt('prodLink'),
      ended: !!(finDate && finDate < today)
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
  function soldAt(r, key) {
    var n = ' ' + norm(r.distrib) + ' ';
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
  function lookupOnline(s, code) {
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
  function downloadIndex() {
    return loadSchema().then(function (s) {
      if (!s.map.gtin) throw new Error('Ce jeu de données ne fournit pas de codes-barres.');
      var sel = [s.map.id || s.map.ref, s.map.gtin, s.map.title, s.map.date, s.map.fin, s.map.brand]
        .filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; });
      var base = API_BASE + s.ds + '/exports/json?select=' + encodeURIComponent(sel.join(','));
      return getJSON(base + '&where=' + encodeURIComponent(s.map.gtin + ' is not null'), 180000)
        .catch(function () { return getJSON(base, 180000); })
        .then(function (arr) {
          var idx = {}, n = 0;
          arr.forEach(function (row) {
            var r = toRecall(row, s);
            r.gtins.forEach(function (g) {
              var k = stripZ(g);
              (idx[k] = idx[k] || []).push([r.id, r.title, r.date, r.ended ? 1 : 0, r.brand]);
              n++;
            });
          });
          var out = { at: Date.now(), fiches: arr.length, codes: n, map: idx };
          return kv.set('index', out).then(function () { return out; });
        });
    });
  }
  function lookupIndex(index, code) {
    var rows = (index && index.map[stripZ(code)]) || [];
    return rows.map(function (x) {
      return { id: x[0], title: x[1], date: x[2], ended: !!x[3], brand: x[4] || '', gtins: [String(code)], partial: true };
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
    fge: 'fromage', frge: 'fromage', ptt: 'petit', pt: 'petit', ecr: 'ecreme', chocol: 'chocolat', saucis: 'saucisse' };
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
    'conservez|avenue|av|rue|bd|boulevard|place|route|chemin|zac|za|zi|cedex|centre commercial|sa au capital|capital)\\b');

  function words(s) {
    return norm(s).replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2').split(' ');
  }
  // Mots utiles d'une ligne de ticket (abréviations développées, unités et nombres retirés).
  function ticketTokens(line) {
    var out = [];
    words(line).forEach(function (w) {
      if (!w || /^\d+$/.test(w)) return;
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
  function lineScore(toks, rt) {
    if (!toks.length) return null;
    var tot = 0, got = 0, brandHit = false;
    toks.forEach(function (t) {
      var w = WEAK[t] ? 0.5 : 1;
      tot += w;
      if (rt.all.some(function (x) { return tokMatch(t, x); })) {
        got += w;
        if (rt.brand.some(function (x) { return tokMatch(t, x); })) brandHit = true;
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
    t.lines.forEach(function (line) {
      var sc = lineScore(ticketTokens(line), rt);
      if (sc && (!best || sc.v > best.v)) best = { line: line, v: sc.v, full: sc.full, brand: sc.brand };
    });
    if (!best) return null;
    var store = t.store ? (soldAt(r, t.store) ? 2 : isBroad(r) ? 1 : 0) : 1;
    // « Forte » : presque tous les mots de la ligne retrouvés, et la marque ou l'enseigne confirme.
    var forte = best.full && store > 0 && (best.brand || store === 2);
    return { r: r, line: best.line, store: store, level: forte ? 'forte' : 'possible', v: best.v + store };
  }
  function ticketMatches(t, recs) {
    var out = [];
    dedupe(recs || []).forEach(function (r) { var m = ticketMatch(t, r); if (m) out.push(m); });
    return out.sort(function (a, b) { return (a.level === b.level ? 0 : a.level === 'forte' ? -1 : 1) || b.v - a.v; });
  }
  // Texte brut (OCR ou collé) -> { store, date, lines }.
  function ticketParse(text) {
    var raw = String(text || '').split(/\r?\n/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var store = '', date = '', lines = [];
    var edge = raw.slice(0, 8).concat(raw.slice(-6));
    for (var i = 0; i < ENSEIGNES.length && !store; i++) {
      if (ENSEIGNES[i][2].test(' ' + norm(edge.join(' ')) + ' ')) store = ENSEIGNES[i][0];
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
    raw.forEach(function (s) {
      var n = ' ' + norm(s) + ' ';
      if (JUNK.test(n)) return;
      if (/\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\b\d{1,2}[:h]\d{2}\b|\b\d{5}\b/.test(s)) return; // date, heure, code postal
      // Ligne d'en-tête qui ne contient que le nom de l'enseigne (« CARREFOUR MARKET »).
      if (store && soldAt({ distrib: s }, store) && ticketTokens(s).length <= 3 && !/\d[.,]\d{2}/.test(s)) return;
      var clean = s.replace(/\s*-?\d+\s?[.,]\s?\d{2}\s*(€|eur|e)?\s*[a-z*]?\s*$/i, '')   // prix en fin de ligne
        .replace(/^\s*\d+\s*[x*]\s*/i, '')                                           // « 2 x » en début de ligne
        .replace(/[|_~=*#]+/g, ' ').replace(/\s+/g, ' ').trim();
      var letters = (clean.match(/[A-Za-zÀ-ÿ]/g) || []).length;
      if (letters < 4 || !ticketTokens(clean).length) return;
      if (lines.indexOf(clean) < 0) lines.push(clean);
    });
    return { store: store, date: date, lines: lines.slice(0, 80) };
  }

  /* ---------- Vérification des nouveaux rappels (app + arrière-plan) ---------- */
  function reasons(r, prefs, prodSet, tickets) {
    var why = [];
    if (prefs.alertProducts !== false && matchesProducts(r, prodSet)) why.push('produit');
    if (prefs.alertTickets !== false && (tickets || []).some(function (t) { return ticketMatch(t, r); })) why.push('ticket');
    var keys = storeKeys(prefs);
    if (prefs.alertStores !== false && keys.some(function (k) { return soldAt(r, k); })) why.push('enseigne');
    if (prefs.alertCats !== false && (prefs.cats || []).indexOf(r.cat) >= 0) why.push('categorie');
    return why;
  }
  function storeKeys(prefs) {
    var k = (prefs.enseignes || []).slice();
    if (prefs.store && prefs.store.key && k.indexOf(prefs.store.key) < 0) k.unshift(prefs.store.key);
    return k;
  }
  function checkNew() {
    return Promise.all([loadSchema(), kv.get('seen'), kv.get('prefs'), kv.get('products'), kv.get('history'), kv.get('alerts'), kv.get('tickets')])
      .then(function (v) {
        var s = v[0], seen = new Set(v[1] || []), prefs = v[2] || {}, alerts = v[5] || [], tickets = activeTickets(v[6]);
        var prodSet = new Set((v[3] || []).map(function (p) { return stripZ(p.code); }));
        (v[4] || []).forEach(function (h) { prodSet.add(stripZ(h.code)); });
        return query(s, { limit: 100 }).then(function (j) {
          var recs = dedupe((j.results || []).map(function (r) { return toRecall(r, s); }));
          var first = seen.size === 0, alerted = new Set(alerts.map(function (a) { return a.id; })), hits = [];
          recs.forEach(function (r) {
            if (alerted.has(r.id)) return;
            var why = reasons(r, prefs, prodSet, tickets);
            // Premier lancement : on n'alerte que sur les produits et les achats de l'utilisateur.
            if (first) why = why.filter(function (w) { return w === 'produit' || w === 'ticket'; });
            else if (seen.has(r.id)) why = why.filter(function (w) { return w === 'produit'; });
            if (why.length) hits.push({ id: r.id, title: r.title, why: why, at: Date.now(), read: false, recall: r });
          });
          var newSeen = recs.map(function (r) { return r.id; }).concat(Array.from(seen)).slice(0, 1500);
          var all = hits.concat(alerts).slice(0, 60);
          return Promise.all([
            kv.set('seen', newSeen), kv.set('latest', { at: Date.now(), total: j.total_count, items: recs }),
            hits.length ? kv.set('alerts', all) : null
          ]).then(function () { return { schema: s, recs: recs, total: j.total_count, hits: hits, alerts: all, prefs: prefs }; });
        });
      });
  }

  return {
    API_BASE: API_BASE, DATASETS: DATASETS, norm: norm, stripZ: stripZ, kv: kv, loadSchema: loadSchema,
    query: query, q: q, toRecall: toRecall, dedupe: dedupe, validGTIN: validGTIN, parseDate: parseDate,
    ENSEIGNES: ENSEIGNES, enseigneKey: enseigneKey, enseigneLabel: enseigneLabel, soldAt: soldAt,
    isBroad: isBroad, storeRank: storeRank, storeKeys: storeKeys, matchesProducts: matchesProducts,
    lookupOnline: lookupOnline, downloadIndex: downloadIndex, lookupIndex: lookupIndex,
    checkNew: checkNew, reasons: reasons, getJSON: getJSON,
    TICKET_DAYS: TICKET_DAYS, TICKET_BEFORE: TICKET_BEFORE, ticketParse: ticketParse, ticketTokens: ticketTokens,
    ticketMatch: ticketMatch, ticketMatches: ticketMatches, activeTickets: activeTickets, ticketUntil: ticketUntil, isoDay: isoDay
  };
})();
if (typeof self !== 'undefined') self.AP = AP;
