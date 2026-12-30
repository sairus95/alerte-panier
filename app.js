/* Alerte Panier — interface. Dépend de core.js (AP) et de lib/html5-qrcode.min.js. */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
  const kv = AP.kv;
  const VIEWS = ['rappels', 'scanner', 'ticket', 'magasins', 'produits', 'reglages'];
  // Application Android (APK Capacitor) : WebView sans service worker ni notifications web.
  // Les alertes y passent par le plugin natif LocalNotifications.
  const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const LN = NATIVE && window.Capacitor.Plugins ? window.Capacitor.Plugins.LocalNotifications : null;
  const SYS = NATIVE && window.Capacitor.Plugins ? window.Capacitor.Plugins.LotCheckSysteme || null : null;
  const VEILLE = NATIVE && window.Capacitor.Plugins ? window.Capacitor.Plugins.LotCheckVeille || null : null;
  const IN_FRAME = window.AP_PREVIEW === true || (() => { try { return window.self !== window.top; } catch (e) { return true; } })();

  const S = {
    schema: null, mode: 'live', list: [], total: 0, offset: 0, q: '', cat: '', loading: false, reqId: 0,
    cats: [], prefs: {}, products: [], history: [], alerts: [], latest: null, week: null, weekOn: false, byId: new Map(),
    stores: [], index: null, view: '', lastCheck: 0, install: null, sheetPushed: false, demo: [],
    tickets: [], tkCur: null, tkBusy: false, stock: [], learn: {}, tkRead: null, regOn: false,
    lotGtin: '', lotFocus: false, lotBusy: false, lastLot: null, ocrSink: null,
    zone: 'fr', eu: null, euAt: 0, euErr: false, euById: new Map(), euCat: '', euShown: 50,
    monde: null, mondeAt: 0, mondeErr: false, mondeById: new Map(), mondePays: '', mondeShown: 50, euPays: '', euPaysMode: 'nc', offcat: null, offcatAt: 0
  };

  /* ---------- Outils ---------- */
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3800);
  }
  function fmtDate(v) {
    const d = AP.parseDate(v);
    return d ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  }
  function fmtAgo(ts) {
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return "à l'instant";
    if (m < 60) return 'il y a ' + m + ' min';
    if (m < 1440) return 'il y a ' + Math.round(m / 60) + ' h';
    return 'le ' + new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const saveP = () => { watchC = null; kv.set('prefs', S.prefs); veilleSync(); };
  const reg = (r) => { if (r && r.id) S.byId.set(r.id, r); };
  const myCodes = () => new Set(AP.watchedList(S.products, S.stock).map((p) => AP.stripZ(p.code)).filter(Boolean));
  // Détection renforcée (1.14.0) : produits suivis, scans récents, codes article, noms. Recalculé après chaque changement.
  let watchC = null;
  const watch = () => watchC || (watchC = AP.watchSets(AP.watchedList(S.products, S.stock), S.history, S.prefs));
  const softHit = (r) => { const h = AP.productHit(r, watch(), AP.storeKeys(S.prefs)); return h && h.why !== 'produit' ? h : null; };
  function setNet(mode) {
    S.mode = mode;
    $('#net').textContent = mode === 'demo' ? 'Aperçu' : mode === 'offline' ? 'Hors ligne' : 'En direct';
  }
  function banner(html) {
    const b = $('#banner');
    if (!html) { b.hidden = true; b.innerHTML = ''; return; }
    b.innerHTML = html; b.hidden = false;
  }

  /* ---------- Démarrage ---------- */
  async function init() {
    const v = await Promise.all(['prefs', 'products', 'history', 'alerts', 'latest', 'index', 'tickets'].map((k) => kv.get(k)));
    S.prefs = Object.assign({ alertProducts: true, alertTickets: true, alertStores: true, alertCats: true, alertFoyer: true, enseignes: [], cats: [], profiles: [], notif: false }, v[0] || {});
    S.dems = (await kv.get('demarches')) || [];
    S.cards = (await kv.get('cards')) || [];
    S.live = (await kv.get('liveRecalls')) || null; // 1.19.0 : rappels en cours, liste complète
    S.prefs.cardKeys = AP.cardKeys(S.cards);
    S.tickets = AP.activeTickets(v[6] || []);
    if (v[6] && S.tickets.length !== v[6].length) kv.set('tickets', S.tickets); // tickets de plus de 90 jours effacés
    S.products = v[1] || []; S.history = v[2] || []; S.alerts = v[3] || []; S.latest = v[4] || null; S.index = v[5] || null;
    kv.get('sante').then((c) => { if (c) kv.set('sante', null); }); // onglet Santé (ANSM) retiré en 1.12.0
    await Quotidien.init({ S, $, esc, kv, saveP, toast, LN, fmtDate, veilleSync, closeSheet, renderList, knownRecalls, ficheUrl, sendText, toggleRegion,
      kindLabel, watchChanged: () => { watchC = null; }, readText: async (f) => recognize(await prepImage(f, false)),
      toggleNotif: async (on) => { await toggleNotif(on); renderVeille(); renderSums(); $('#notif').checked = !!S.prefs.notif; },
      settingsChanged: () => { storesChanged(); renderFoyer(); renderProducts(); renderSettings(); Quotidien.render(); } });
    bind();
    route();
    Tuto.init({ $, kv, toast, next: Quotidien.maybeGuide });
    Tuto.start(); // tutoriel une fois, puis configuration de départ si l'application est vide
    renderStoreBar(); renderEnseignes(); renderHabituels(); renderAutoStore(); renderSettings(); renderProducts(); renderAlerts(); renderFoyer(); renderRisks(); renderDems(); initTicket(); bindCards(); renderCards(); renderStoreCard(); initErgo();
    if (S.latest && S.latest.items) { S.latest.items.forEach(reg); renderHero(); }
    crashCheck();
    initActions(); // widget « Scanner un ticket », raccourcis de l'icône
    $('#bugBtn').addEventListener('click', async () => sendReport(await bugReport()));
    initUpdates(); // sans attendre les rappels : une mise à jour peut justement corriger leur chargement
    await startData();
    S.ready = true;
    if (S.pending) { showSheet(S.pending); S.pending = null; }
    setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 15 * 60000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && S.mode === 'live' && Date.now() - S.lastCheck > 10 * 60000) refresh();
      if (document.visibilityState === 'visible') startStoreWatch(); else stopStoreWatch();
    });
    startStoreWatch();
    window.addEventListener('online', () => { if (S.mode === 'offline') { banner(''); startData(); } });
    window.addEventListener('offline', () => { if (S.mode === 'live') { setNet('offline'); toast('Connexion perdue : données enregistrées affichées.'); } });
    registerSW();
    if (S.mode === 'live' || S.mode === 'offline') { loadEU(false); loadMonde(false); }
    loadCatalogue(false);
    if (window.Approche) Approche.init({
      prefs: () => S.prefs, save: saveP, latest: liveLatest, toast, banner,
      chooseStore: (s) => { S.prefs.store = { name: s.name, key: s.key, addr: s.addr || '' }; storesChanged(); },
      go: (v) => { location.hash = v; },
      askNotifications: async () => { if (!S.prefs.notif) { $('#notif').checked = true; await toggleNotif(true); } }
    });
  }

  async function startData() {
    $('#list').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
    try {
      const r = await AP.checkNew();
      S.schema = r.schema; S.lastCheck = Date.now();
      S.latest = { at: Date.now(), total: r.total, items: r.recs };
      S.alerts = r.alerts; r.recs.forEach(reg); adopt(r);
      if (r.catchup) toast(r.catchup + ' rappel(s) publié(s) depuis votre dernière visite ont été vérifiés.');
      setNet('live'); banner('');
      S.list = r.recs.slice(); S.total = r.total; S.offset = Math.min(100, r.total || 0);
      if (S.q || S.cat) loadList(true); else renderList();
      renderHero(); renderAlerts(); renderProducts(); renderCards(); renderHabituels(); renderMag(); notifyHits(r.hits);
      if (window.Approche) Approche.sync();
      veilleSync(); widgetSync();
      loadCats(); loadWeek();
      // Liste complète des rappels en cours : à 30 min près si l'on suit un magasin ou l'alerte d'approche, sinon 6 h.
      refreshLive(S.prefs.approche || S.prefs.store || AP.hereStore(S.prefs) || (S.prefs.habituels || []).length || S.cards.length ? AP.LIVE_TTL : 6 * 3600000);
    } catch (e) {
      console.warn('RappelConso indisponible', e);
      if (S.latest && S.latest.items && S.latest.items.length) {
        setNet('offline');
        banner('Hors ligne : derniers rappels enregistrés (' + esc(fmtAgo(S.latest.at)) + ').');
        S.list = S.latest.items.slice(); deriveCats(); renderHero(); renderList();
      } else if (IN_FRAME) {
        enterDemo(true);
      } else {
        setNet('offline');
        banner('Impossible de joindre RappelConso. Vérifiez votre connexion.<br>' +
          '<button class="btn sm primary" id="retry" type="button">Réessayer</button> ' +
          '<button class="btn sm ghost" id="demoBtn" type="button">Voir des exemples</button>');
        $('#retry').onclick = () => { banner(''); startData(); };
        $('#demoBtn').onclick = () => enterDemo(false);
        $('#list').innerHTML = '<p class="empty">Aucune donnée disponible pour le moment.</p>';
        $('#heroSub').textContent = 'Connexion à RappelConso impossible.';
      }
    }
  }

  // Résultat de la surveillance ciblée (core.js l'a déjà enregistré) : on met à jour la copie en mémoire.
  function adopt(r) {
    (r.hits || []).forEach((h) => { if (h.recall) reg(h.recall); });
    if (!r.updates || !r.updates.length) return;
    AP.applyUpdates(S.products, r.updates);
    AP.applyUpdates(S.stock.filter((x) => x.code), r.updates); kv.set('stock', S.stock);
    if (S.ready || S.products.length) renderProducts();
  }

  async function refresh() {
    if (S.mode !== 'live') return;
    try {
      const r = await AP.checkNew();
      S.lastCheck = Date.now(); S.latest = { at: Date.now(), total: r.total, items: r.recs }; S.alerts = r.alerts;
      r.recs.forEach(reg); adopt(r);
      if (S.weekOn || S.storeOn || S.regOn) localFilter();
      else if (!S.q && !S.cat) {
        const have = new Set(S.list.map((x) => x.id));
        const fresh = r.recs.filter((x) => !have.has(x.id));
        if (fresh.length) { S.list = fresh.concat(S.list); S.offset += fresh.length; renderList(); }
      }
      renderHero(); renderAlerts(); renderProducts(); renderCards(); renderHabituels(); renderMag(); notifyHits(r.hits);
      if (window.Approche) Approche.sync();
      veilleSync(); widgetSync(); loadWeek();
    } catch (e) { /* nouvel essai au prochain passage */ }
  }

  /* ---------- Mode démonstration (aperçu sans réseau) ---------- */
  function demoData() {
    const ck = (b) => { let s = 0; b.split('').reverse().forEach((d, i) => { s += +d * (i % 2 === 0 ? 3 : 1); }); return b + ((10 - (s % 10)) % 10); };
    const g = (i) => ck('3999990000' + String(i).padStart(2, '0'));
    const day = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10); };
    const base = { ref: '', subcat: '', pack: '', temp: '', salub: '', zone: 'France entière', com: '', descRisque: '', contact: '', compensation: 'Remboursement au point de vente', fin: '', infos: '', nature: 'Volontaire', images: [], fiche: '', pdf: '', distribLink: '', prodLink: '', ended: false };
    const mk = (i, o) => Object.assign({}, base, { id: 'demo-' + i, gtins: [g(i)], date: day(o.ago), ident: [].concat(o.lot).map((x) => g(i) + '$' + x).join('|') }, o);
    return [
      mk(1, { ago: 0, title: 'Fromage frais aux herbes 150 g', cat: 'Alimentation', subcat: 'Lait et produits laitiers', brand: 'Marque Exemple', models: 'Fromage frais aux herbes', lot: ['L2411A$Date limite de consommation$12/12/2026', 'L2411B$Date limite de consommation$13/12/2026'], motif: 'Présence de Listeria monocytogenes', risques: 'Listeria monocytogenes (agent responsable de la listériose)', precos: "Les personnes qui ont consommé ce produit et qui présentent de la fièvre doivent consulter leur médecin en lui signalant cette consommation.", conduite: 'Ne plus consommer. Rapporter le produit au point de vente.', distrib: 'Carrefour, E.Leclerc, Intermarché', temp: 'Entre 0 et 4 °C' }),
      mk(2, { ago: 1, title: 'Chips saveur paprika 125 g', cat: 'Alimentation', subcat: 'Produits salés', brand: 'Exemple Snacks', models: 'Chips paprika', lot: '4521 4522$Date de durabilité minimale$30/06/2027', motif: 'Présence de lait non mentionnée sur l’étiquette', risques: 'Allergène non déclaré : lait', conduite: 'Les personnes allergiques au lait ne doivent pas consommer ce produit.', distrib: 'Lidl' }),
      mk(3, { ago: 2, title: 'Jouet d’éveil en bois « petit train »', cat: 'Bébés-Enfants (hors alimentaire)', brand: 'Exemple Jouets', models: 'Réf. PT-08', lot: 'Lots 2025-14 à 2025-22', motif: 'Les roues peuvent se détacher', risques: 'Étouffement (petites pièces)', conduite: 'Retirer immédiatement le jouet des enfants et le rapporter en magasin.', distrib: 'Tous distributeurs' }),
      mk(4, { ago: 3, title: 'Crème solaire SPF 50 – 200 ml', cat: 'Hygiène-Beauté', brand: 'Exemple Soleil', models: 'Lait solaire SPF 50', lot: 'Lot 25B117', motif: 'Protection solaire inférieure à celle indiquée', risques: 'Coups de soleil', conduite: 'Cesser l’utilisation et rapporter le produit.', distrib: 'Grandes surfaces et pharmacies' }),
      mk(5, { ago: 4, title: 'Chargeur secteur USB-C 20 W', cat: 'Appareils électriques, outils', brand: 'Exemple Tech', models: 'CH-20C', lot: 'Numéros de série commençant par 2506', motif: 'Échauffement anormal en cours de charge', risques: 'Incendie, brûlures', conduite: 'Débrancher et ne plus utiliser. Rapporter au magasin pour remboursement.', distrib: 'Action, Gifi' }),
      mk(6, { ago: 5, title: 'Steak haché 5 % MG – 2 × 125 g', cat: 'Alimentation', subcat: 'Viandes', brand: 'Exemple Boucherie', models: 'Steak haché pur bœuf', lot: '2511-0457$Date limite de consommation$30/11/2026', motif: 'Présence possible d’E. coli producteurs de shigatoxines (STEC)', risques: 'Escherichia coli STEC', precos: 'En cas de diarrhée, surtout chez l’enfant, consulter rapidement un médecin.', conduite: 'Ne plus consommer. Rapporter le produit au point de vente.', distrib: 'Auchan, Super U, Hyper U', temp: 'Entre 0 et 4 °C' }),
      mk(7, { ago: 9, title: 'Croquettes pour chat adulte 2 kg', cat: 'Aliments pour animaux', brand: 'Exemple Animaux', models: 'Croquettes poulet', lot: 'C2507$Date de durabilité minimale$01/2027', motif: 'Teneur excessive en vitamine D', risques: 'Troubles de santé chez l’animal', conduite: 'Ne plus donner à votre animal. Rapporter le produit.', distrib: 'Maxi Zoo' }),
      mk(8, { ago: 40, title: 'Casque de vélo enfant taille S', cat: 'Sports-loisirs', brand: 'Exemple Sport', models: 'Réf. KID-S', lot: 'Lots 2024-30 à 2024-44', motif: 'Non conforme à la norme de sécurité', risques: 'Blessures à la tête en cas de chute', conduite: 'Ne plus utiliser. Remboursement en magasin.', distrib: 'Decathlon', fin: day(5), ended: true }),
      // 1.14.0 : rappel sans code-barres (à la coupe) et étiquette de balance (prix variable).
      mk(9, { ago: 1, gtins: [], ident: '', title: 'Comté AOP au lait cru à la coupe', cat: 'Alimentation', subcat: 'Lait et produits laitiers', brand: 'Fromagerie Exemple', models: 'Comté AOP 18 mois', lot: [], motif: 'Présence de Listeria monocytogenes', risques: 'Listeria monocytogenes (agent responsable de la listériose)', precos: 'Les personnes qui ont consommé ce produit et qui présentent de la fièvre doivent consulter leur médecin en lui signalant cette consommation.', conduite: 'Ne plus consommer. Rapporter le produit au point de vente.', distrib: 'Rayons coupe de nombreux magasins', temp: 'Entre 0 et 4 °C' }),
      mk(10, { ago: 2, gtins: [ck('212345600000')], ident: ck('212345600000') + '$R4471$Date limite de consommation$20/12/2026', title: 'Rôti de porc cuit au rayon traiteur', cat: 'Alimentation', subcat: 'Viandes', brand: 'Exemple Traiteur', models: 'Rôti de porc cuit tranché', lot: [], motif: 'Présence possible de Salmonella', risques: 'Salmonella spp', conduite: 'Ne plus consommer. Rapporter le produit au point de vente.', distrib: 'Tous distributeurs', zone: 'Départements : Rhône (69), Ain (01)', temp: 'Entre 0 et 4 °C' })
    ];
  }
  function enterDemo(auto) {
    S.demo = demoData(); S.demo.forEach(reg);
    setNet('demo');
    S.latest = { at: Date.now(), total: S.demo.length, items: S.demo };
    banner(auto
      ? '<b>Aperçu.</b> Dans cette fenêtre, Internet, la caméra et la localisation sont bloqués : les rappels affichés sont des <b>exemples fictifs</b>. Une fois l’application installée, elle affiche les vrais rappels RappelConso.'
      : '<b>Exemples fictifs</b> affichés en attendant le retour de la connexion. <button class="btn sm primary" id="retry2" type="button">Réessayer</button>');
    const r2 = $('#retry2'); if (r2) r2.onclick = () => { banner(''); S.demo = []; startData(); };
    S.list = S.demo.slice(); deriveCats(); renderHero(); localFilter(); renderProducts(); renderCards();
    const hint = $('#demoHint');
    if (!hint) {
      const p = document.createElement('p'); p.className = 'muted'; p.id = 'demoHint';
      const ck = (b) => { let x = 0; b.split('').reverse().forEach((d, i) => { x += +d * (i % 2 === 0 ? 3 : 1); }); return b + ((10 - (x % 10)) % 10); };
      const pese = ck('212345601890'); // même article que la fiche d'exemple 10, autre prix
      p.innerHTML = 'Codes d’exemple à essayer : <button class="chip" type="button" data-try="' + S.demo[0].gtins[0] + '">' + S.demo[0].gtins[0] + '</button> ' +
        '<button class="chip" type="button" data-try="' + pese + '">' + pese + ' (pesé)</button>';
      $('#manual').after(p);
    }
    $('#tkDemo').hidden = false;
  }

  /* ---------- Liste ---------- */
  async function loadList(reset) {
    if (S.weekOn) { weekFilter(); return; }
    if (S.storeOn || S.regOn) { storeFilter(); return; }
    if (S.mode !== 'live') { localFilter(); return; }
    if (S.loading && !reset) return;
    const token = ++S.reqId; S.loading = true;
    if (reset) { S.list = []; S.offset = 0; $('#list').innerHTML = '<div class="skel"></div><div class="skel"></div>'; }
    try {
      const m = S.schema.map, w = [];
      if (S.q) w.push(AP.q(S.q));
      if (S.cat && m.cat) { // valeur publiée en minuscules ; les catégories déduites des fiches ont une majuscule
        const vals = [S.cat, S.cat.toLowerCase()].filter((v, i, a) => a.indexOf(v) === i);
        w.push('(' + vals.map((v) => m.cat + '=' + AP.q(v)).join(' or ') + ')');
      }
      const j = await AP.query(S.schema, { where: w.join(' and '), limit: 100, offset: S.offset });
      if (token !== S.reqId) return;
      const recs = AP.dedupe((j.results || []).map((r) => AP.toRecall(r, S.schema)));
      recs.forEach(reg);
      const have = new Set(S.list.map((r) => r.id));
      S.list = S.list.concat(recs.filter((r) => !have.has(r.id)));
      S.offset += (j.results || []).length; S.total = j.total_count || 0;
      renderList();
    } catch (e) {
      if (token !== S.reqId) return;
      toast('Recherche impossible pour le moment.');
      if (reset) $('#list').innerHTML = '<p class="empty">La recherche n’a pas abouti. Vérifiez la connexion et réessayez.</p>';
    } finally { if (token === S.reqId) S.loading = false; }
  }
  function localFilter() {
    if (S.weekOn) { weekFilter(); return; }
    if (S.storeOn || S.regOn) { storeFilter(); return; }
    filterFrom(S.mode === 'demo' ? S.demo : ((S.latest && S.latest.items) || []));
  }
  function filterFrom(src) {
    S.list = src.filter((r) => AP.matchRecall(r, S.q, S.cat));
    S.total = S.list.length; S.offset = S.list.length;
    renderList();
  }
  function card(r, keys) {
    const at = keys.filter((k) => AP.soldAt(r, k));
    const mine = AP.matchesProducts(r, myCodes());
    const soft = mine ? null : softHit(r);
    const fo = AP.foyerHits(r, S.prefs.profiles);
    const img = S.mode === 'live' ? safeUrl(r.images && r.images[0]) : '';
    const meta = [r.brand, fmtDate(r.date)].filter(Boolean).join(' · ');
    return '<article class="card' + (mine || (soft && soft.why === 'scan') || at.length || (fo[0] && fo[0].level === 'haute') ? ' hot' : '') + '" role="button" tabindex="0" data-id="' + esc(r.id) + '">' +
      '<div><span class="tag">' + esc(r.cat || 'Rappel') + '</span><h3>' + esc(r.title) + '</h3>' +
      (meta ? '<p class="meta">' + esc(meta) + '</p>' : '') +
      (r.motif ? '<p class="motif">' + esc(r.motif) + '</p>' : '') +
      '<div class="badges">' + (mine ? '<span class="badge fill">Dans mes produits</span>' : '') +
      (soft ? '<span class="badge ' + (soft.why === 'scan' ? 'fill' : 'grey') + '">' + (soft.why === 'scan' ? 'Scanné récemment' : soft.why === 'variable' ? 'Même code article qu’un de mes produits' : 'Nom proche d’un de mes produits') + '</span>' : '') +
      fo.map((h) => '<span class="badge ' + (h.level === 'haute' ? 'fill' : 'grey') + '">' + (h.level === 'haute' ? 'Pour ' : 'À noter pour ') + esc(h.name) + '</span>').join('') +
      (S.prefs.dep && regRank(r) === 2 ? '<span class="badge grey">Vendu dans votre région</span>' : '') +
      at.map((k) => '<span class="badge red">Chez ' + esc(AP.enseigneLabel(k)) + '</span>').join('') +
      (r.ended ? '<span class="badge grey">' + (r.finUnknown ? 'Fin non communiquée' : 'Procédure terminée') + '</span>' : '<span class="badge red">Rappel en cours</span>') +
      '</div></div>' + (img ? '<img class="thumb" src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
      '</article>';
  }
  /* ---------- Publiés ces 7 derniers jours ----------
     La pastille compte et, au toucher, liste TOUTES les fiches de la semaine (AP.fetchWeek), pas seulement
     les 100 dernières lignes chargées. Recherche et catégories s'appliquent à cette liste ; l'enseigne
     est mise en avant comme ailleurs, rien n'est masqué. */
  function weekItems() {
    if (S.week) return S.week.items;
    return AP.weekOf(S.mode === 'demo' ? S.demo : ((S.latest && S.latest.items) || []));
  }
  async function loadWeek() {
    if (S.mode !== 'live' || !S.schema || S.weekLoading) return;
    S.weekLoading = true;
    try {
      const w = await AP.fetchWeek(S.schema);
      w.items.forEach(reg);
      S.week = w; renderHero();
      if (S.weekOn && S.zone === 'fr') weekFilter();
    } catch (e) {
      if (S.weekOn && S.zone === 'fr' && !S.week) weekFilter(); // repli : les fiches déjà chargées
    } finally { S.weekLoading = false; }
  }
  function weekFilter() { filterFrom(weekItems()); }

  /* ---------- Rappels en cours, liste complète (1.19.0) ----------
     Les comptes par enseigne (magasin reconnu, bandeau, carte, magasins habituels, alerte à l'approche) portent sur
     TOUTES les fiches en cours (AP.fetchLive), redemandées à RappelConso en entrant dans un magasin si elles ont plus
     de 30 min. « Voir les rappels » depuis le bandeau liste toute cette liste, l'enseigne en tête : rien n'est masqué. */
  let liveC = null;
  function liveLatest() {
    if (S.mode === 'demo') return { at: Date.now(), items: S.demo || [], complete: true };
    const k = (S.live && S.live.at) + ':' + (S.latest && S.latest.at);
    if (!liveC || liveC.k !== k) liveC = { k, v: AP.liveMerge(S.live, S.latest) };
    return liveC.v;
  }
  const liveItems = () => liveLatest().items || [];
  async function refreshLive(ttl) {
    if (S.mode !== 'live' || !S.schema || S.liveBusy || !AP.liveStale(S.live, Date.now(), ttl)) return false;
    S.liveBusy = true;
    if (S.storeOn || S.regOn) renderList();
    try {
      const l = await AP.fetchLive(S.schema);
      l.items.forEach(reg);
      S.live = l; liveC = null;
      kv.set('liveRecalls', l);
      renderStores(); renderHabituels(); renderStoreCard(); renderCards(); renderMag();
      if ((S.storeOn || S.regOn) && !S.weekOn && S.zone === 'fr') storeFilter();
      if (window.Approche) Approche.sync();
      return true;
    } catch (e) { return false; /* hors connexion : on garde la dernière liste */ }
    finally { S.liveBusy = false; if (S.storeOn || S.regOn) renderList(); }
  }
  function storeFilter() {
    filterFrom(liveItems().slice().sort((a, b) => (AP.parseDate(b.date) || 0) - (AP.parseDate(a.date) || 0)));
  }
  // S.storeOn : null, ou les enseignes choisies. S'additionne avec les 7 derniers jours, la catégorie et la recherche.
  const atChosen = (r) => (S.storeOn || []).some((k) => AP.soldAt(r, k));
  function toggleMag(k) {
    const on = (S.storeOn || []).slice(), i = on.indexOf(k);
    if (i >= 0) on.splice(i, 1); else if (k) on.push(k);
    showStore(k ? on : null);
  }
  // Retire tous les filtres d'un coup (magasins, 7 derniers jours, catégorie, recherche).
  function clearFilters() {
    S.storeOn = null; S.regOn = false; S.weekOn = false; S.cat = ''; S.q = '';
    $('#q').value = ''; $('#qClear').hidden = true; $('#heroWeek').setAttribute('aria-pressed', 'false');
    renderCats(); loadList(true);
  }
  function showStore(key) {
    S.storeOn = key && key.length ? [].concat(key) : null; renderMag();
    if (key && S.zone !== 'fr') setZone('fr'); else loadList(true);
    if (key) refreshLive();
  }
  function storeBar() {
    if (!S.storeOn) return '';
    const l = liveLatest(), n = S.list.filter(atChosen).length, label = S.storeOn.map(AP.enseigneLabel).join(' + ');
    const extra = [S.weekOn ? '7 derniers jours' : '', S.cat ? AP.cap(S.cat) : '', S.q ? '« ' + S.q + ' »' : ''].filter(Boolean);
    const when = l.liveAt ? new Date(l.liveAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
    return '<div class="weekbar"><p><b>' + (S.weekOn ? 'Rappels récents' : 'Rappels en cours') + ' · ' + esc([label].concat(extra).join(' + ')) + '</b> · ' + n + ' rappel' + (n > 1 ? 's citent' : ' cite') + (S.storeOn.length > 1 ? ' ces enseignes' : ' cette enseigne') + (S.list.length > n ? ', en tête, puis ' + (S.list.length - n) + ' autre' + (S.list.length - n > 1 ? 's' : '') : '') +
      (S.weekOn ? '' : S.liveBusy ? ' (vérification de la liste complète…)' : l.liveAt ? ' (liste complète vérifiée à ' + when + (l.complete ? '' : ', 2 000 fiches au plus') + ')' : ' (dernières fiches chargées)') + '</p>' +
      '<button class="linkbtn" type="button" data-clear>Voir tous les rappels</button></div>';
  }
  /* « Ma région » (1.22.0) : rappels dont la zone de vente cite mon département ou ma région en tête, puis France entière
     ou zone non précisée, puis ailleurs. S'additionne avec les autres filtres ; rien n'est masqué. */
  const regRank = (r) => AP.zoneRank(r, S.prefs.dep);
  function toggleRegion() {
    if (!S.prefs.dep) { location.hash = 'region'; return; }
    S.regOn = !S.regOn; renderMag(); loadList(true);
    if (S.regOn) refreshLive();
  }
  function regBar() {
    if (!S.regOn || S.storeOn) return '';
    const n = S.list.filter((r) => regRank(r) === 2).length;
    return '<div class="weekbar"><p><b>Ma région · ' + esc(AP.depName(S.prefs.dep)) + (S.weekOn ? ' + 7 derniers jours' : '') + (S.cat ? ' + ' + esc(AP.cap(S.cat)) : '') + '</b> · ' + n + ' rappel' + (n > 1 ? 's citent' : ' cite') +
      ' votre département ou votre région, en tête</p><button class="linkbtn" type="button" data-clear>Voir tous les rappels</button></div>';
  }
  const listBar = () => storeBar() || regBar() || weekBar();
  function showWeek(on) {
    S.weekOn = on;
    renderMag();
    $('#heroWeek').setAttribute('aria-pressed', String(on));
    if (on && S.zone !== 'fr') { setZone('fr'); }
    else loadList(true);
    if (on) {
      if (!S.week && S.mode === 'live') {
        $('#list').innerHTML = '<div class="skel"></div><div class="skel"></div>';
        loadWeek();
      }
      const z = $('#zone'); if (z && z.scrollIntoView) z.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }
  function weekBar() {
    if (!S.weekOn) return '';
    const all = weekItems().length, n = S.list.length, filt = S.q || S.cat;
    return '<div class="weekbar"><p><b>Publiés ces 7 derniers jours</b> · ' +
      (S.cat ? esc(AP.cap(S.cat)) + ' · ' : '') + (filt ? n + ' sur ' + all : all) + ' rappel' + (all > 1 ? 's' : '') +
      (S.week && !S.week.complete ? ' (les 1 000 plus récents)' : '') +
      (!S.week && S.mode === 'live' ? ' (chargement de la liste complète…)' : '') + '</p>' +
      '<button class="linkbtn" type="button" data-week-off>Voir tous les rappels</button></div>';
  }
  function renderList() {
    if (S.zone === 'eu') { renderEU(); return; }
    if (S.zone === 'monde') { renderMonde(); return; }
    renderMag();
    // Magasins touchés dans la rangée « Magasin » : lui seul en tête, même s'il n'est pas dans mes magasins.
    const keys = S.storeOn || AP.storeKeys(S.prefs), box = $('#list');
    let items = S.list, chosen = [];
    if (!items.length) {
      box.innerHTML = listBar() + '<p class="empty">' + (S.q || S.cat ? 'Aucun rappel ne correspond à cette recherche.' : S.weekOn ? 'Aucun rappel publié ces 7 derniers jours.' : 'Aucun rappel à afficher.') + '</p>' +
        (S.q || S.cat || S.storeOn || S.regOn || S.weekOn ? '<button class="btn ghost wide" type="button" data-clear>Retirer tous les filtres</button>' : '');
      $('#more').hidden = true; return;
    }
    let top = '';
    if (S.storeOn) { // choix explicite : le magasin passe avant le foyer (pastille « Pour … » gardée sur ses fiches)
      chosen = items.filter(atChosen);
      items = items.filter((r) => !atChosen(r));
    }
    if ((S.prefs.profiles || []).length) {
      const fo = items.filter((r) => !r.ended && AP.foyerRank(r, S.prefs.profiles) === 2);
      if (fo.length) {
        const ids = new Set(fo.map((r) => r.id));
        items = items.filter((r) => !ids.has(r.id));
        top = '<h2 class="group">Concerne votre foyer' + (AP.proches(S.prefs).length ? ' ou vos proches' : '') + ' <small>' + fo.length + '</small></h2>' + fo.map((r) => card(r, keys)).join('');
      }
    }
    if (S.regOn) {
      const g = [[], [], []];
      items.forEach((r) => g[regRank(r)].push(r));
      const part = (t, arr, empty) => (arr.length || empty) ? '<h2 class="group">' + esc(t) + ' <small>' + arr.length + '</small></h2>' + (arr.length ? arr.map((r) => card(r, keys)).join('') : '<p class="muted">' + esc(empty) + '</p>') : '';
      box.innerHTML = listBar() + (S.storeOn ? part('Vendus chez ' + S.storeOn.map(AP.enseigneLabel).join(', '), chosen.sort((a, b) => regRank(b) - regRank(a)), 'Aucun rappel de cette liste ne cite cette enseigne.') : '') + top +
        part('Vendus près de chez vous', g[2], 'Aucun rappel de cette liste ne cite ' + AP.depName(S.prefs.dep) + ' ni ' + AP.depRegion(S.prefs.dep) + '. Voyez aussi les rappels ci-dessous.') +
        part('France entière ou zone non précisée', g[1]) + part('Autres régions', g[0]);
    } else if (keys.length) {
      const g = [[], [], []];
      items.forEach((r) => g[AP.storeRank(r, keys)].push(r));
      const label = keys.map(AP.enseigneLabel).join(', ');
      const grp = (t, arr, sub, empty) => (!arr.length && !empty) ? '' :
        '<h2 class="group">' + esc(t) + ' <small>' + arr.length + (sub ? ' · ' + esc(sub) : '') + '</small></h2>' +
        (arr.length ? arr.map((r) => card(r, keys)).join('') : '<p class="muted">' + esc(empty) + '</p>');
      const sold = grp('Vendus chez ' + label, S.storeOn ? chosen : g[2], '', S.storeOn ? 'Aucun rappel de cette liste ne cite ' + label + '. Voyez aussi la distribution large ci-dessous.' : 'Aucun rappel de cette liste ne cite votre enseigne.');
      box.innerHTML = listBar() + (S.storeOn ? sold + top : top + sold) +
        grp('Distribution large ou non précisée', g[1], 'peut concerner votre magasin') +
        grp('Autres rappels', g[0]);
    } else box.innerHTML = listBar() + top + (top && items.length ? '<h2 class="group">Autres rappels <small>' + items.length + '</small></h2>' : '') + items.map((r) => card(r, keys)).join('');
    $('#more').hidden = S.storeOn || S.regOn || S.weekOn || S.mode !== 'live' || S.offset >= S.total || S.offset >= 10000;
  }
  function renderHero() {
    const items = (S.latest && S.latest.items) || [];
    let n;
    if (S.week) n = String(S.week.items.length) + (S.week.complete ? '' : '+');
    else {
      const k = AP.weekOf(items).length;
      // Les 100 dernières lignes sont toutes de la semaine : il y en a sans doute plus (compte exact en cours).
      n = String(k) + (S.mode === 'live' && k && k >= items.length && (S.latest.total || 0) > items.length ? '+' : '');
    }
    $('#heroNum').textContent = n;
    $('#heroSub').textContent = S.mode === 'demo' ? 'Exemples fictifs pour l’aperçu'
      : (S.mode === 'offline' ? 'Hors ligne · données ' : 'Source officielle RappelConso · mis à jour ') + (S.latest ? fmtAgo(S.latest.at) : '');
  }
  function renderStoreBar() {
    const keys = AP.storeKeys(S.prefs), b = $('#storeBar');
    b.innerHTML = '<svg class="ico"><use href="#i-pin"/></svg>' + (keys.length
      ? '<span>Mis en avant : <b>' + esc(featuredNames().join(', ')) + '</b></span><span class="go">Modifier</span>'
      : '<span>Choisissez votre magasin pour voir ses rappels en premier</span><span class="go">Choisir</span>');
  }

  // Noms affichés dans la barre « Mis en avant » : magasin où l'on est, magasin choisi, habituels, enseignes.
  function featuredNames() {
    const out = [], keys = new Set(), add = (name, key) => { if (key && keys.has(key)) return; if (key) keys.add(key); if (name && out.indexOf(name) < 0) out.push(name); };
    const h = AP.hereStore(S.prefs);
    if (h) add('ici : ' + h.name, h.key);
    if (S.prefs.store) add(S.prefs.store.name, S.prefs.store.key);
    (S.prefs.habituels || []).forEach((s) => add(s.name, s.key));
    S.prefs.enseignes.forEach((k) => add(AP.enseigneLabel(k), k));
    if (S.prefs.cardsInStores !== false) (S.cards || []).forEach((c) => { if (c.key) add(AP.enseigneLabel(c.key), c.key); });
    return out;
  }

  /* ---------- Catégories ---------- */
  async function loadCats() {
    const m = S.schema && S.schema.map;
    if (!m || !m.cat) { deriveCats(); return; }
    try {
      const j = await AP.query(S.schema, { select: m.cat + ',count(*) as n', groupBy: m.cat, limit: 60, order: false });
      S.cats = (j.results || []).filter((x) => x[m.cat]).sort((a, b) => b.n - a.n).map((x) => String(x[m.cat]));
      if (!S.cats.length) throw new Error('vide');
    } catch (e) { deriveCats(); return; }
    renderCats();
  }
  function deriveCats() {
    const c = new Map();
    S.list.forEach((r) => { if (r.cat) c.set(r.cat, (c.get(r.cat) || 0) + 1); });
    S.cats = Array.from(c.entries()).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    renderCats();
  }
  /* Sous-menu « pays » sous les onglets Europe et Monde (France : un seul pays, pas de sous-menu).
     Europe : pays qui a signalé l'alerte, ou pays de fabrication (bouton « Signalé par » / « Fabriqué en »). */
  function paysChip(attr, val, label, n, on) {
    return '<button class="chip" type="button" ' + attr + '="' + esc(val) + '" aria-pressed="' + on + '">' + esc(label) + (n != null ? '<small>' + n.toLocaleString('fr-FR') + '</small>' : '') + '</button>';
  }
  function renderPays() {
    const bar = $('#paysBar');
    if (S.zone === 'eu' && S.eu) {
      const list = AP.euPays(S.eu, S.euPaysMode, S.euCat);
      if (S.euPays && !list.some((p) => p[0] === S.euPays)) list.unshift([S.euPays, S.euPays, 0]);
      bar.innerHTML = '<span class="chip-lbl">Pays</span>' +
        '<button class="chip mode" type="button" data-eupays-mode aria-label="Changer : pays qui a signalé l’alerte ou pays de fabrication">' + (S.euPaysMode === 'co' ? 'Fabriqué en ⇄' : 'Signalé par ⇄') + '</button>' +
        paysChip('data-eupays', '', 'Tous les pays', null, !S.euPays) + list.map((p) => paysChip('data-eupays', p[0], p[1], p[2], S.euPays === p[0])).join('');
      bar.hidden = false;
    } else if (S.zone === 'monde' && S.monde) {
      bar.innerHTML = '<span class="chip-lbl">Pays</span>' + paysChip('data-pays', '', 'Tous les pays', null, !S.mondePays) +
        AP.mondePays(S.monde).map((p) => paysChip('data-pays', p[0], p[1], p[2], S.mondePays === p[0])).join('');
      bar.hidden = false;
    } else { bar.hidden = true; bar.innerHTML = ''; }
  }
  /* Rangée « Magasin » de l'onglet France (1.21.0) : un toucher met les rappels de l'enseigne en tête (showStore),
     sans changer les magasins enregistrés. Tous les autres rappels en cours suivent : rien n'est masqué. */
  function renderMag() {
    const bar = $('#magBar');
    const base = S.weekOn ? weekItems() : liveItems();
    if (S.zone !== 'fr' || !base.length) { bar.hidden = true; bar.innerHTML = ''; return; }
    const mine = AP.storeKeys(S.prefs), k = [S.live && S.live.at, S.latest && S.latest.at, S.week && S.week.at, base.length, S.weekOn, S.q, S.cat, S.mode, mine.join()].join('|');
    if (!magC || magC.k !== k) magC = { k, v: AP.storeChoices(base.filter((r) => AP.matchRecall(r, S.q, S.cat)), mine) };
    const list = magC.v.slice();
    (S.storeOn || []).forEach((k) => { if (!list.some((m) => m[0] === k)) list.unshift([k, AP.enseigneLabel(k), S.list.filter((r) => AP.soldAt(r, k)).length]); });
    bar.innerHTML = '<button class="chip' + (S.prefs.dep ? '' : ' more') + '" type="button" data-q="region" aria-pressed="' + S.regOn + '">' + (S.prefs.dep ? 'Ma région' : '+ Ma région') + '</button>' +
      '<span class="chip-lbl">Magasin</span>' + paysChip('data-mag', '', 'Tous', null, !S.storeOn) +
      list.map((m) => paysChip('data-mag', m[0], (mine.indexOf(m[0]) >= 0 ? '★ ' : '') + m[1], m[2], !!S.storeOn && S.storeOn.indexOf(m[0]) >= 0)).join('');
    bar.hidden = false;
  }
  let magC = null;
  function renderCats() {
    renderPays(); renderMag();
    if (S.zone === 'monde') {
      $('#cats').innerHTML = ''; $('#cats').hidden = true;
      renderFollowCats(); return;
    }
    $('#cats').hidden = false;
    if (S.zone === 'eu') {
      $('#cats').innerHTML = ['', ...AP.euCats(S.eu)].map((c) => '<button class="chip" type="button" data-eucat="' + esc(c) + '" aria-pressed="' + (S.euCat === c) + '">' + esc(c || 'Tout') + '</button>').join('');
      renderFollowCats(); return;
    }
    $('#cats').innerHTML = ['', ...S.cats].map((c) => '<button class="chip" type="button" data-cat="' + esc(c) + '" aria-pressed="' + (c ? AP.sameCat(S.cat, c) : !S.cat) + '">' + esc(AP.cap(c) || 'Tout') + '</button>').join('');
    renderFollowCats();
  }
  function renderFollowCats() {
    const cats = S.cats.length ? S.cats : S.prefs.cats;
    $('#followCats').innerHTML = cats.length
      ? cats.map((c) => '<button class="chip" type="button" data-follow-cat="' + esc(c) + '" aria-pressed="' + S.prefs.cats.some((x) => AP.sameCat(x, c)) + '">' + esc(AP.cap(c)) + '</button>').join('')
      : '<span class="muted">Disponibles après le premier chargement des rappels.</span>';
  }

  /* ---------- Alertes ---------- */
  const whyText = AP.whyText;
  function renderAlerts() {
    const unread = S.alerts.filter((a) => !a.read);
    $('#dot').hidden = !unread.length;
    $('#alerts').innerHTML = unread.slice(0, 4).map((a) =>
      '<button class="alert" type="button" data-alert="' + esc(a.id) + '"><svg class="ico"><use href="#i-alert"/></svg><div><b>' + esc(whyText(a.why, a.who, a.mine)) + '</b><span>' + esc(AP.hitBody(a)) + '</span></div></button>'
    ).join('') + (unread.length ? '<div class="alerts-foot"><button class="linkbtn" type="button" id="readAll">Tout marquer comme lu</button></div>' : '');
  }
  function markRead(id) {
    S.alerts.forEach((a) => { if (id == null || a.id === id) a.read = true; });
    kv.set('alerts', S.alerts); renderAlerts(); widgetSync();
  }
  function notifyHits(hits) {
    if (!hits || !hits.length) return;
    renderAlerts();
    toast(hits.length === 1 ? 'Nouvelle alerte : ' + hits[0].title : hits.length + ' nouvelles alertes');
    if (LN) { if (S.prefs.notif) nativeNotify(hits); return; }
    if (!S.prefs.notif || !('Notification' in window) || Notification.permission !== 'granted') return;
    hits.slice(0, 3).forEach((h) => {
      const opt = { body: AP.hitBody(h), tag: 'rappel-' + h.id, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { id: h.id } };
      const t = whyText(h.why, h.who, h.mine);
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then((r) => r.showNotification(t, opt)).catch(() => {});
      else { try { new Notification(t, opt); } catch (e) { /* non pris en charge */ } }
    });
  }

  /* ---------- Fiche détail ---------- */
  function open(id) {
    if (/^[A-Za-z0-9-]+$/.test(id)) { S.sheetPushed = true; location.hash = 'rappel-' + id; }
    else showSheet(id);
  }
  async function showSheet(id) {
    if (String(id).indexOf('monde-') === 0) {
      let a = S.mondeById.get(id);
      if (!a) { const al = S.alerts.find((x) => x.id === id); if (al && al.monde) a = al.monde; }
      if (!a && !S.monde) { await mondeFor(''); a = S.mondeById.get(id); }
      if (!a) { toast('Rappel introuvable.'); closeSheet(); return; }
      markRead(id);
      $('#sheet').innerHTML = detailMonde(a);
      $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
      const c = $('#sheet [data-close]'); if (c) c.focus();
      return;
    }
    if (String(id).indexOf('eu-') === 0) {
      let a = S.euById.get(id);
      if (!a) { const al = S.alerts.find((x) => x.id === id); if (al && al.eu) a = al.eu; }
      if (!a && !S.eu) { await euFor(''); a = S.euById.get(id); }
      if (!a) { toast('Alerte introuvable.'); closeSheet(); return; }
      markRead(id);
      $('#sheet').innerHTML = detailEU(a);
      $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
      const c = $('#sheet [data-close]'); if (c) c.focus();
      return;
    }
    let r = S.byId.get(id);
    if (!r) { const a = S.alerts.find((x) => x.id === id); if (a && a.recall) { r = a.recall; reg(r); } }
    if (!r && S.mode === 'live' && S.schema && S.schema.map.id) {
      const f = S.schema.map.id, t = S.schema.types[f];
      try {
        const j = await AP.query(S.schema, { where: f + '=' + (t === 'int' || t === 'double' ? Number(id) : AP.q(id)), limit: 5 });
        const rs = AP.dedupe((j.results || []).map((x) => AP.toRecall(x, S.schema))); rs.forEach(reg); r = rs[0];
      } catch (e) { /* introuvable */ }
    }
    if (!r) { toast('Fiche introuvable.'); closeSheet(); return; }
    markRead(r.id);
    $('#sheet').innerHTML = detail(r);
    showDemPhoto(r.id);
    $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
    const c = $('#sheet [data-close]'); if (c) c.focus();
    if (S.lotFocus) {
      S.lotFocus = false;
      const f = $('#lotForm');
      if (f) { f.scrollIntoView({ block: 'start' }); setTimeout(() => { const i = $('#lotIn'); if (i) i.focus({ preventScroll: true }); }, 260); }
    }
  }
  function hideSheet() { $('#sheetWrap').hidden = true; document.body.style.overflow = ''; }
  function closeSheet() {
    if (location.hash.indexOf('#rappel-') === 0) {
      if (S.sheetPushed) { S.sheetPushed = false; history.back(); } else location.hash = S.view || 'rappels';
    } else hideSheet();
  }
  function ficheUrl(r) { return safeUrl(r.fiche) || 'https://rappel.conso.gouv.fr/'; }
  // Membres du foyer concernés : raisons lues dans la fiche, renvoi au médecin, jamais de conseil ajouté.
  function foyerBox(r) {
    const fo = AP.foyerHits(r, S.prefs.profiles);
    if (!fo.length) return '';
    return '<div class="callout foyer"><b>Pour votre foyer</b>' + fo.map((h) => '<p><strong>' + esc(h.name) + '</strong>' +
      (h.level === 'haute' ? ' — à lire en priorité' : '') + ' : ' + esc(h.whys.join(' ; ')) + '.</p>').join('') +
      '<p class="fine">D’après le texte de la fiche officielle. En cas de doute ou de symptômes, demandez conseil à votre médecin ou pharmacien.</p></div>';
  }
  function risqueHtml(f, open) {
    return '<details class="risk"' + (open ? ' open' : '') + '><summary>' + esc(f.titre) + '</summary>' +
      '<p>' + esc(f.resume) + '</p><dl class="dl">' +
      [['Symptômes', f.symptomes], ['Quand ?', f.delai], ['Personnes les plus à risque', f.publics], ['Que faire ?', f.faire]].filter((x) => x[1])
        .map((x) => '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>').join('') + '</dl>' +
      (f.urgence ? '<p class="callout urg"><b>Urgence : 15 ou 112</b></p>' : '') +
      '<p class="fine">Sources : ' + f.sources.map((s) => '<a href="' + esc(s[1]) + '" target="_blank" rel="noopener">' + esc(s[0]) + '</a>').join(' · ') +
      '. Ces informations ne remplacent pas un avis médical.</p></details>';
  }
  function risqueBox(r) {
    const fs = AP.risquesFor(r);
    return fs.length ? '<div class="risks"><h3 class="h3">Comprendre le risque</h3>' + fs.map((f) => risqueHtml(f, false)).join('') + '</div>' : '';
  }
  // Guide du remboursement : étapes tirées de la fiche, ticket correspondant, photo du justificatif, suivi.
  function guideBox(r) {
    const d = S.dems.find((x) => x.id === r.id), tk = AP.ticketFor(S.tickets, r.id);
    const fin = !r.ended && r.fin && !r.finUnknown ? fmtDate(r.fin) : '';
    return '<div class="guide" id="guide"><h3 class="h3">Guide du remboursement</h3><ol class="steps">' +
      AP.guideSteps(r).map((s) => '<li><b>' + esc(s.t) + '</b><span>' + (s.t === 'Contact' ? telLinks(s.d) : esc(s.d)) + '</span></li>').join('') + '</ol>' +
      (tk ? '<p class="muted">Votre ticket du ' + esc(fmtDate(tk.date) || tk.date || '') + (tk.store ? ' (' + esc(AP.enseigneLabel(tk.store)) + ')' : '') + ' contient peut-être ce produit.</p>' : '') +
      (fin ? '<p class="muted">Rappel en cours jusqu’au ' + esc(fin) + '.</p>' : '') +
      '<p class="muted"><b>Mon suivi :</b> ' + (d ? esc(demLabel(d.status)) + ' depuis le ' + esc(new Date(d.at).toLocaleDateString('fr-FR')) : 'pas encore suivi') + '</p>' +
      '<div class="chips wrap">' + AP.DEMARCHES.map((x) => '<button class="chip" type="button" data-dem="' + x[0] + '" data-dem-id="' + esc(r.id) + '" aria-pressed="' + !!(d && d.status === x[0]) + '">' + esc(x[1]) + '</button>').join('') +
      (d ? '<button class="chip" type="button" data-dem="" data-dem-id="' + esc(r.id) + '">Ne plus suivre</button>' : '') + '</div>' +
      (d ? '<div class="dem-photo" data-dem-photo="' + esc(r.id) + '"></div><label class="btn ghost wide"><input type="file" accept="image/*" capture="environment" hidden data-dem-file="' + esc(r.id) + '">' +
        (d.photo ? 'Remplacer la photo du justificatif' : 'Ajouter une photo du ticket ou du produit') + '</label>' : '') +
      '<p class="fine">Le suivi et la photo restent sur ce téléphone.</p></div>';
  }
  const demLabel = (s) => (AP.DEMARCHES.find((x) => x[0] === s) || [0, s])[1];
  function telLinks(t) {
    return esc(t).replace(/(\+?\d[\d .]{8,}\d)/g, (m) => '<a href="tel:' + m.replace(/[ .]/g, '') + '">' + m + '</a>');
  }
  async function setDem(id, status) {
    const r = S.byId.get(id) || (S.dems.find((x) => x.id === id) ? { id, title: S.dems.find((x) => x.id === id).title } : null);
    if (!r) return;
    const prev = S.dems.find((x) => x.id === id);
    S.dems = AP.setDemarche(S.dems, r, status);
    if (!status && prev && prev.photo) kv.set('demPhoto:' + id, null);
    await kv.set('demarches', S.dems);
    toast(status ? 'Suivi : ' + demLabel(status) + '.' : 'Démarche retirée.');
    if (!$('#sheetWrap').hidden && S.byId.get(id)) { const g = $('#guide'); if (g) { g.outerHTML = guideBox(S.byId.get(id)); showDemPhoto(id); } }
    renderDems();
  }
  async function showDemPhoto(id) {
    const box = document.querySelector('[data-dem-photo="' + id + '"]');
    if (!box) return;
    const p = await kv.get('demPhoto:' + id);
    box.innerHTML = p ? '<img src="' + p + '" alt="Justificatif enregistré">' : '';
  }
  // Photo réduite (1200 px, JPEG) gardée sur le téléphone, à montrer au magasin.
  async function saveDemPhoto(id, file) {
    try {
      const img = await createImageBitmap(file);
      const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      await kv.set('demPhoto:' + id, c.toDataURL('image/jpeg', 0.72));
      S.dems.forEach((d) => { if (d.id === id) d.photo = true; });
      await kv.set('demarches', S.dems);
      toast('Photo enregistrée sur ce téléphone.');
      const g = $('#guide'); if (g && S.byId.get(id)) g.outerHTML = guideBox(S.byId.get(id));
      showDemPhoto(id); renderDems();
    } catch (e) { toast('Photo illisible.'); }
  }
  function renderDems() {
    const box = $('#dems');
    if (!box) return;
    const open = S.dems.filter((d) => !d.done), done = S.dems.filter((d) => d.done);
    box.innerHTML = S.dems.length ? open.concat(done).map((d) => '<div class="prod' + (d.done ? ' done' : '') + '" role="button" tabindex="0" data-dem-open="' + esc(d.id) + '"><div><b>' + esc(d.title) + '</b>' +
      '<small>' + esc(demLabel(d.status)) + ' · ' + esc(new Date(d.at).toLocaleDateString('fr-FR')) + (d.photo ? ' · justificatif en photo' : '') +
      (!d.done && d.fin ? ' · rappel jusqu’au ' + esc(fmtDate(d.fin) || d.fin) : '') + '</small></div></div>').join('')
      : '<p class="muted">Ouvrez un rappel qui vous concerne et choisissez « À faire » dans son guide du remboursement pour le suivre ici.</p>';
  }
  /* Produits visés par le rappel, en clair : une carte par lot et date. Au-delà de 4, le reste est replié, jamais retiré. */
  function identBox(r) {
    const items = AP.identItems(r.ident), shown = items.filter((x) => x.lot || x.date);
    const fake = items.reduce((a, x) => a.concat(x.codes.filter((c) => !c.ok).map((c) => c.c)), []).filter((c, i, a) => a.indexOf(c) === i);
    const line = (k, v) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>';
    const card = (x) => {
      const ok = x.codes.filter((c) => c.ok).map((c) => c.c);
      return '<dl class="ident">' + line('Numéro de lot', x.lot || 'Non indiqué sur la fiche') + (x.date ? line(x.dateLabel, x.date) : shown.some((y) => y.date) ? line('Date', 'Non indiquée sur la fiche') : '') +
        (items.length > 1 && ok.length ? line(ok.length > 1 ? 'Codes-barres' : 'Code-barres', ok.join(', ')) : '') + '</dl>';
    };
    const cards = shown.length ? items.map(card) : [];
    return '<div class="callout"><b>Votre produit est-il visé ?</b>' + esc(AP.identIntro(items)) + cards.slice(0, 4).join('') +
      (cards.length > 4 ? '<details class="ident-more"><summary>Voir les ' + (cards.length - 4) + ' autres</summary>' + cards.slice(4).join('') + '</details>' : '') +
      (r.gtins.length ? '<div>Code' + (r.gtins.length > 1 ? 's' : '') + '-barres à comparer :</div>' + eanList(r.gtins.map((g) => AP.gtinShow ? AP.gtinShow(g) : g), r.title) : '') +
      (fake.length ? '<p class="ident-note">' + (r.gtins.length ? '' : 'Pas de code-barres utilisable : comparez la marque, le nom et les photos. ') +
        'La fiche cite ' + (r.gtins.length ? 'aussi ' : '') + (fake.length > 1 ? 'des numéros qui ne sont pas des codes-barres valides' : 'un numéro qui n’est pas un code-barres valide') + ' : ' + esc(fake.join(', ')) + '.</p>' : '') + '</div>';
  }
  function detail(r) {
    const rows = [['Que faire ?', r.conduite], ['Motif du rappel', r.motif], ['Risques encourus', r.risques],
      ['Description du risque', r.descRisque], ['Préconisations sanitaires', r.precos], ['Compensation', r.compensation],
      ['Distributeurs', r.distrib], ['Zone de vente', r.zone], ['Commercialisation', r.com], ['Modèles ou références', r.models],
      ['Conditionnement', r.pack], ['Conservation', r.temp], ['Marque de salubrité', r.salub],
      ['Fin de la procédure de rappel', r.finUnknown ? 'Non communiquée' + (r.ended ? '' : ' : rappel considéré en cours 90 jours après sa publication') : (fmtDate(r.fin) || r.fin)],
      ['Contact', r.contact],
      ['Informations complémentaires', r.infos], ['Nature du rappel', r.nature]].filter((x) => x[1]);
    const imgs = S.mode === 'live' ? (r.images || []).map(safeUrl).filter(Boolean).slice(0, 6) : [];
    const pdf = safeUrl(r.pdf), dl = safeUrl(r.distribLink);
    return '<div class="sh-top"><b><svg class="ico"><use href="#i-alert"/></svg>' + (r.ended ? (r.finUnknown ? 'Rappel – fin non communiquée' : 'Rappel – procédure terminée') : 'Rappel en cours') + '</b>' +
      '<button type="button" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<div class="sh-body"><span class="tag">' + esc(r.cat || 'Rappel') + '</span>' +
      '<h2 id="sheetTitle">' + esc(r.title) + '</h2>' +
      '<p class="meta">' + esc([r.brand, r.date ? 'publié le ' + fmtDate(r.date) : ''].filter(Boolean).join(' · ')) + '</p>' +
      (imgs.length ? '<div class="gal">' + imgs.map((u) => '<img src="' + esc(u) + '" alt="Photo du produit rappelé" loading="lazy" referrerpolicy="no-referrer">').join('') + '</div>' : '') +
      (r.partial ? '<p class="callout">Résultat de la base hors ligne : reconnectez-vous ou ouvrez la fiche officielle pour le détail (lots, motif, conduite à tenir).</p>' :
        identBox(r) + lotBox(r)) +
      Quotidien.warnBox(r) + foyerBox(r) + risqueBox(r) + (r.partial ? '' : guideBox(r)) +
      (rows.length ? '<dl class="dl">' + rows.map((x) => '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(String(x[1]).replace(/\s*\|\s*/g, '\n')) + '</dd></div>').join('') + '</dl>' : '') +
      (dl ? '<p><a href="' + esc(dl) + '" target="_blank" rel="noopener">Liste complète des distributeurs</a></p>' : '') +
      '<div class="acts-row"><button class="btn primary" type="button" data-follow-r="' + esc(r.id) + '">Suivre ce produit</button>' +
      '<button class="btn ghost" type="button" data-share="' + esc(r.id) + '">Partager à un proche</button></div>' +
      '<a class="btn ghost wide" href="' + esc(ficheUrl(r)) + '" target="_blank" rel="noopener">Fiche officielle RappelConso <svg class="ico s"><use href="#i-out"/></svg></a>' +
      (pdf ? '<p><a href="' + esc(pdf) + '" target="_blank" rel="noopener">Affichette de rappel (PDF)</a></p>' : '') +
      '<p class="fine">Source : RappelConso' + (S.mode === 'demo' ? ' (exemple fictif)' : '') + '. En cas de symptômes, consultez un médecin. Urgence : 15 ou 112.</p></div>';
  }
  /* ---------- Europe : alertes Safety Gate ---------- */
  const euTitle = (a) => [a.p, a.b].filter(Boolean).join(' — ') || a.n || 'Produit signalé';
  const euMine = (a) => { const s = myCodes(); return (a.g || []).some((g) => s.has(AP.stripZ(g))); };
  async function loadEU(force) {
    try { setEU(await AP.loadEurope(force)); }
    catch (e) { S.euErr = true; if (S.zone === 'eu') renderEU(); }
  }
  // 1.19.0 : produits reconnus sur les tickets surveillés, comparés aussi aux listes Europe et hors UE.
  function ticketCodeProducts() { return AP.ticketCodeList(S.tickets, S.prefs).map((x) => {
    const t = S.tickets.find((k) => (k.codes || []).some((c) => (c.codes || []).some((z) => AP.stripZ(z) === x[0])));
    return { code: x[0], name: x[1], who: (t && t.who) || '' }; // ticket d'un proche : l'alerte dit pour qui
  }); }
  async function setEU(c) {
    S.eu = c.data; S.euAt = c.at; S.euErr = false;
    S.euById = new Map(S.eu.alerts.map((a) => [AP.euRoute(a.id), a]));
    // Un produit suivi signalé dans l'UE : alerte, une seule fois par alerte.
    const done = new Set((await kv.get('euAlerted')) || []);
    const mineAll = AP.watchedList(S.products, S.stock).concat(ticketCodeProducts());
    const hits = S.prefs.alertProducts === false ? [] : AP.tagOwners(AP.euProductHits(S.eu, mineAll.concat(AP.recentScans(S.history, S.prefs)).filter((p) => AP.stripZ(p.code)), done), S.prefs, mineAll, []);
    if (hits.length) {
      kv.set('euAlerted', Array.from(done).slice(-800));
      S.alerts = hits.concat(S.alerts).slice(0, 60); kv.set('alerts', S.alerts);
      notifyHits(hits); renderProducts();
    }
    if (S.zone === 'eu') { renderCats(); renderEU(); }
  }
  function euCard(a) {
    const mine = euMine(a), img = S.mode === 'live' ? safeUrl(a.img && a.img[0]) : '';
    const food = a.src === 'rasff';
    const meta = [food ? a.sc : (a.n && a.n !== a.p ? a.n : ''), 'signalé par ' + (a.nc || 'un pays de l’UE'), fmtDate(a.d)].filter(Boolean).join(' · ');
    return '<article class="card' + (mine ? ' hot' : '') + '" role="button" tabindex="0" data-id="' + esc(AP.euRoute(a.id)) + '">' +
      '<div><span class="tag">' + esc(a.cat || 'Produit') + '</span><h3>' + esc(euTitle(a)) + '</h3>' +
      '<p class="meta">' + esc(meta) + '</p>' +
      (a.r ? '<p class="motif">Risque : ' + esc(a.r.join(', ').toLowerCase()) + '</p>' : '') +
      '<div class="badges">' + (mine ? '<span class="badge fill">Dans mes produits</span>' : '') +
      (a.front ? '<span class="badge grey">Refusé à la frontière</span>' : '<span class="badge red">' + esc(a.lv || 'Produit dangereux') + '</span>') +
      (a.web ? '<span class="badge grey">Vendu sur ' + esc(a.web.join(', ')) + '</span>' : '') +
      (food ? '<span class="badge grey">' + esc(['Alerte alimentaire RASFF', a.co ? 'origine : ' + a.co : ''].filter(Boolean).join(' · ')) + '</span>' : '') +
      '</div></div>' + (img ? '<img class="thumb" src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') + '</article>';
  }
  function renderEU() {
    const box = $('#list');
    if (!S.eu) {
      box.innerHTML = S.euErr ? '<p class="empty">Liste européenne indisponible pour le moment. Vérifiez la connexion et réessayez.</p>'
        : '<div class="skel"></div><div class="skel"></div>';
      $('#more').hidden = true; return;
    }
    const items = AP.euFilter(S.eu, S.q, S.euCat, S.euPays, S.euPaysMode), last = S.eu.reports && S.eu.reports[0];
    const food = items.filter((a) => a.src === 'rasff').length, prod = items.length - food;
    const filt = S.q || S.euCat || S.euPays;
    const paysTxt = S.euPays ? ' · ' + (S.euPaysMode === 'co' ? 'fabriqué en : ' : 'signalé par : ') + esc(S.euPays) : '';
    box.innerHTML = (filt ? '<p class="muted eu-head">' + items.length.toLocaleString('fr-FR') + ' alerte' + (items.length > 1 ? 's' : '') + ' européenne' + (items.length > 1 ? 's' : '') +
      (S.q ? ' pour « ' + esc(S.q) + ' »' : '') + (S.euCat ? ' · ' + esc(S.euCat) : '') + paysTxt + ' (sur ' + S.eu.alerts.length.toLocaleString('fr-FR') + ')</p>' : '<p class="muted eu-head">Union européenne, 12 derniers mois : ' + prod.toLocaleString('fr-FR') + ' produit' + (prod > 1 ? 's' : '') +
      ' signalé' + (prod > 1 ? 's' : '') + ' dangereux (Safety Gate' + (last ? ', rapport du ' + esc(fmtDate(last.d)) : '') + ')' +
      (food || (S.eu.sources && S.eu.sources.rasff) ? ' et ' + food.toLocaleString('fr-FR') + ' alerte' + (food > 1 ? 's' : '') + ' alimentaire' + (food > 1 ? 's' : '') + ' (RASFF)' : '') + '</p>') +
      dataBar('eu', S.eu.generated, S.euAt) +
      (items.length ? items.slice(0, S.euShown).map(euCard).join('') : '<p class="empty">Aucune alerte européenne ne correspond à cette recherche.</p>');
    $('#more').hidden = items.length <= S.euShown;
  }
  /* Date des données affichées et bouton « Actualiser » (Europe, Monde) : la liste est gardée 6 h sur le téléphone. */
  function dataBar(zone, generated, at) {
    const busy = zone === 'eu' ? S.euBusy : S.mondeBusy;
    const g = generated ? new Date(generated) : null;
    const when = g && !isNaN(g) ? g.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    // Source en retard : données gardées, mais on le dit (1.25.0).
    const late = AP.lateSources(zone === 'eu' ? S.eu : S.monde);
    return (late.length ? '<p class="fine late">En retard : ' + late.map((x) => esc(x.nom) + ' (relevé du ' + esc(fmtDate(x.at)) + ')').join(', ') + '. Les rappels plus récents peuvent manquer.</p>' : '') + '<p class="databar fine">' + (when ? 'Données du ' + esc(when) : 'Données enregistrées') +
      ' · <button class="linkbtn" type="button" data-reload="' + zone + '"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Actualisation…' : 'Actualiser') + '</button></p>';
  }
  async function reloadZone(zone) {
    const eu = zone === 'eu', before = eu ? S.euAt : S.mondeAt;
    if (eu) { S.euBusy = true; renderEU(); await loadEU(true); S.euBusy = false; if (S.zone === 'eu') renderEU(); }
    else { S.mondeBusy = true; renderMonde(); await loadMonde(true); S.mondeBusy = false; if (S.zone === 'monde') { renderCats(); renderMonde(); } }
    const ok = (eu ? S.euAt : S.mondeAt) !== before && !(eu ? S.euErr : S.mondeErr);
    toast((eu ? 'Liste européenne' : 'Rappels hors UE') + (ok ? ' à jour.' : ' : pas de connexion, données enregistrées gardées.'));
  }
  function setZone(z) {
    if (S.zone === z) return;
    S.zone = z; S.euShown = 50; S.mondeShown = 50;
    if (z !== 'fr' && S.weekOn) { S.weekOn = false; $('#heroWeek').setAttribute('aria-pressed', 'false'); }
    $$('#zone [data-zone]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.zone === z)));
    $('#q').placeholder = z === 'eu' ? 'Marque, produit, code-barres, pays, aliment…'
      : z === 'monde' ? 'Produit, marque, code-barres (en anglais hors Canada)…' : 'Marque, produit, numéro de lot…';
    $('#storeBar').hidden = z !== 'fr';
    $('#listSrc').textContent = z === 'eu'
      ? 'Données : Commission européenne. Safety Gate (produits non alimentaires dangereux, licence CC0, chaque semaine) et RASFF (alertes alimentaires). Mise à jour chaque jour.'
      : z === 'monde' ? 'Données : gouvernement du Canada (Licence du gouvernement ouvert – Canada), FDA et CPSC (États-Unis, domaine public), Food Standards Agency (Royaume-Uni, Open Government Licence v3.0), FSANZ (Australie, aliments, CC BY 4.0), Ministry for Primary Industries (Nouvelle-Zélande, CC BY 4.0.0). Mise à jour chaque jour.'
      : 'Données : RappelConso (DGCCRF, DGAL, DGEC, DGPR). Application indépendante, non officielle.';
    renderCats();
    if (z === 'eu') { renderEU(); if (!S.eu || Date.now() - (S.euAt || 0) > 6 * 3600000) loadEU(false); }
    else if (z === 'monde') { renderMonde(); if (!S.monde || Date.now() - (S.mondeAt || 0) > 6 * 3600000) loadMonde(false); }
    else if (S.mode === 'live') loadList(true); else localFilter();
  }
  function detailEU(a) {
    if (a.src === 'rasff') return detailRasff(a);
    const rows = [['Danger', a.dg], ['Risques', [(a.r || []).join(', '), a.lv].filter(Boolean).join(' · ')],
      ['Mesures prises', (a.ms || []).join(' · ') + (a.imp ? ' (imposées par les autorités)' : '')],
      ['Marque', a.b], ['Produit', a.n], ['Modèle ou référence', a.m], ['Lot', a.lot], ['Description', a.desc],
      ['Signalé par', a.nc], ['Pays d’origine', a.co], ['Vendu en ligne sur', (a.web || []).join(', ')],
      ['Numéro d’alerte', a.id + (a.d ? ' · rapport européen du ' + fmtDate(a.d) : '')]].filter((x) => x[1]);
    const imgs = S.mode === 'live' ? (a.img || []).map(safeUrl).filter(Boolean) : [];
    const url = safeUrl(a.u);
    return '<div class="sh-top"><b><svg class="ico"><use href="#i-alert"/></svg>Alerte européenne – Safety Gate</b>' +
      '<button type="button" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<div class="sh-body"><span class="tag">' + esc(a.cat || 'Produit') + '</span>' +
      '<h2 id="sheetTitle">' + esc(euTitle(a)) + '</h2>' +
      '<p class="meta">' + esc(['signalé par ' + (a.nc || 'un pays de l’UE'), a.d ? fmtDate(a.d) : ''].filter(Boolean).join(' · ')) + '</p>' +
      (imgs.length ? '<div class="gal">' + imgs.map((u) => '<img src="' + esc(u) + '" alt="Photo du produit signalé" loading="lazy" referrerpolicy="no-referrer">').join('') + '</div>' : '') +
      '<div class="callout"><b>Comparez avec votre produit</b>Une autorité d’un pays de l’Union européenne a jugé ce produit dangereux. ' +
      'Il n’est pas forcément vendu en France : vérifiez la marque, le modèle, le lot et le code-barres.' +
      (a.g ? '<div>Codes-barres :</div>' + eanList(a.g, euTitle(a)) : '') +
      (a.front ? '<div>Ce lot a été refusé à la frontière : il n’a pas atteint le marché européen.</div>' : '') + '</div>' +
      (!a.fr && a.dg ? '<p class="fine">Description du danger disponible en anglais seulement.</p>' : '') +
      '<dl class="dl">' + rows.map((x) => '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>').join('') + '</dl>' +
      (a.g && a.g.length === 1 ? '<div class="acts-row">' + followBtn(a.g[0]) + '</div>' : '') +
      (url ? '<a class="btn ghost wide" href="' + esc(url) + '" target="_blank" rel="noopener">Alerte officielle (Commission européenne) <svg class="ico s"><use href="#i-out"/></svg></a>' : '') +
      '<p class="fine">Source : Safety Gate, Commission européenne (CC0). En cas d’accident ou de symptômes, consultez un médecin. Urgence : 15 ou 112.</p></div>';
  }
  function detailRasff(a) {
    const rows = [['Intitulé officiel (en anglais)', a.p], ['Catégorie', [a.cat, a.sc].filter(Boolean).join(' · ')], ['Type de notification', a.cl],
      ['Niveau de risque', a.lv], ['Signalé par', a.nc], ['Pays d’origine', a.co],
      ['Numéro', a.id.replace(/^RASFF /, '') + (a.d ? ' · validé le ' + fmtDate(a.d) : '')]].filter((x) => x[1]);
    const url = safeUrl(a.u);
    return '<div class="sh-top"><b><svg class="ico"><use href="#i-alert"/></svg>Alerte alimentaire européenne – RASFF</b>' +
      '<button type="button" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<div class="sh-body"><span class="tag">' + esc(a.cat || 'Alimentation') + '</span>' +
      '<h2 id="sheetTitle">' + esc(a.p) + '</h2>' +
      '<p class="meta">' + esc(['signalé par ' + (a.nc || 'un pays de l’UE'), a.d ? fmtDate(a.d) : ''].filter(Boolean).join(' · ')) + '</p>' +
      '<div class="callout"><b>Un risque signalé sur un type de produit</b>Les autorités européennes publient ces alertes sans marque ni lot. ' +
      'Elles indiquent un danger sur une catégorie d’aliments et un pays d’origine. Si un produit vendu en France est rappelé, la fiche paraît sur RappelConso (onglet France).</div>' +
      '<dl class="dl">' + rows.map((x) => '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>').join('') + '</dl>' +
      (url ? '<a class="btn ghost wide" href="' + esc(url) + '" target="_blank" rel="noopener">Notification officielle (RASFF Window) <svg class="ico s"><use href="#i-out"/></svg></a>' : '') +
      '<p class="fine">Source : RASFF, système d’alerte rapide pour les denrées alimentaires et les aliments pour animaux, Commission européenne. En cas de symptômes, consultez un médecin. Urgence : 15 ou 112.</p></div>';
  }
  // Alertes européennes pour un code-barres (données enregistrées ; chargement si besoin).
  async function euFor(code) {
    if (!S.eu) { try { const c = await AP.loadEurope(false); S.eu = c.data; S.euAt = c.at; S.euById = new Map(S.eu.alerts.map((a) => [AP.euRoute(a.id), a])); } catch (e) { return null; } }
    return AP.euByCode(S.eu, code);
  }

  /* ---------- Monde : rappels officiels hors UE (Canada, États-Unis, Royaume-Uni, Australie, Nouvelle-Zélande) ----------
     Présentés comme « rappelé au Canada… », jamais comme un rappel français. Textes des États-Unis et du
     Royaume-Uni en anglais, tels que publiés (pas de traduction automatique d'une information de sécurité). */
  const PAYS_DE = { CA: 'au Canada', US: 'aux États-Unis', GB: 'au Royaume-Uni', AU: 'en Australie', NZ: 'en Nouvelle-Zélande' };
  const mondeTitle = (a) => a.t || a.p || 'Produit rappelé';
  async function loadMonde(force) {
    try {
      const c = await AP.loadMonde(force);
      S.monde = c.data; S.mondeAt = c.at; S.mondeErr = false;
      S.mondeById = new Map(S.monde.alerts.map((a) => [AP.mondeRoute(a.id), a]));
      const done = new Set((await kv.get('mondeAlerted')) || []);
      const mineAll = AP.watchedList(S.products, S.stock).concat(ticketCodeProducts());
      const hits = S.prefs.alertProducts === false ? [] : AP.tagOwners(AP.mondeProductHits(S.monde, mineAll.concat(AP.recentScans(S.history, S.prefs)).filter((p) => AP.stripZ(p.code)), done), S.prefs, mineAll, []);
      if (hits.length) {
        kv.set('mondeAlerted', Array.from(done).slice(-800));
        S.alerts = hits.concat(S.alerts).slice(0, 60); kv.set('alerts', S.alerts);
        notifyHits(hits); renderProducts(); renderAlerts();
      }
    } catch (e) { S.mondeErr = true; }
    if (S.zone === 'monde') { renderCats(); renderMonde(); }
  }
  async function mondeFor(code) {
    if (!S.monde) { try { const c = await AP.loadMonde(false); S.monde = c.data; S.mondeAt = c.at; S.mondeById = new Map(S.monde.alerts.map((a) => [AP.mondeRoute(a.id), a])); } catch (e) { return null; } }
    return AP.mondeByCode(S.monde, code);
  }
  function mondeLic(a) { const s = (S.monde && S.monde.sources && S.monde.sources[a.src]) || {}; return s.licence || ''; }
  function mondeSrc(a) { const s = (S.monde && S.monde.sources && S.monde.sources[a.src]) || {}; return s.autorite || a.src; }
  function mondeCard(a) {
    const mine = (a.g || []).some((g) => myCodes().has(AP.stripZ(g)));
    return '<article class="card' + (mine ? ' hot' : '') + '" role="button" tabindex="0" data-id="' + esc(AP.mondeRoute(a.id)) + '">' +
      '<div><span class="tag">' + esc(a.cat || 'Produit') + '</span><h3' + (a.lang === 'en' ? ' lang="en"' : '') + '>' + esc(mondeTitle(a)) + '</h3>' +
      '<p class="meta">' + esc(['Rappelé ' + (PAYS_DE[a.pays] || 'à l’étranger'), a.b, fmtDate(a.d)].filter(Boolean).join(' · ')) + '</p>' +
      (a.r ? '<p class="motif"' + (a.lang === 'en' ? ' lang="en"' : '') + '>' + esc(a.r.length > 160 ? a.r.slice(0, 157) + '…' : a.r) + '</p>' : '') +
      '<div class="badges">' + (mine ? '<span class="badge fill">Dans mes produits</span>' : '') +
      '<span class="badge grey">' + esc(AP.PAYS[a.pays] || a.pays) + '</span>' + (a.cl ? '<span class="badge grey">' + esc(a.cl) + '</span>' : '') +
      ((a.al || []).length ? '<span class="badge red">Allergène : ' + esc(a.al.join(', ')) + '</span>' : '') + '</div></div></article>';
  }
  function renderMonde() {
    const box = $('#list');
    const links = (S.monde && S.monde.liens) || [];
    const linksHtml = '<details class="more"><summary>Autres pays : sites officiels</summary><p class="fine">Ces autorités ne permettent pas à Alerte Panier de reprendre automatiquement leurs rappels. Consultez leurs sites :</p><ul class="links">' +
      (links.length ? links : [{ nom: 'Suisse', autorite: 'Recallswiss', u: 'https://www.recallswiss.admin.ch/' }, { nom: 'Belgique', autorite: 'AFSCA', u: 'https://favv-afsca.be/fr/produits' }, { nom: 'Australie (produits non alimentaires)', autorite: 'ACCC — Product Safety Australia', u: 'https://www.productsafety.gov.au/recalls' }, { nom: 'Monde', autorite: 'OCDE GlobalRecalls', u: 'https://globalrecalls.oecd.org/' }])
        .map((l) => '<li><a href="' + esc(safeUrl(l.u) || '#') + '" target="_blank" rel="noopener">' + esc(l.nom + ' — ' + l.autorite) + '</a></li>').join('') + '</ul></details>';
    if (!S.monde) {
      box.innerHTML = (S.mondeErr ? '<p class="empty">Rappels hors UE indisponibles pour le moment. Vérifiez la connexion et réessayez.</p>' : '<div class="skel"></div><div class="skel"></div>') + linksHtml;
      $('#more').hidden = true; return;
    }
    const items = AP.mondeFilter(S.monde, S.q, S.mondePays), total = S.monde.alerts.length, filt = S.q || S.mondePays;
    const old = Object.keys(S.monde.sources || {}).filter((k) => S.monde.sources[k].fresh === false).map((k) => S.monde.sources[k].autorite);
    box.innerHTML = '<p class="muted eu-head">' + (filt ? items.length.toLocaleString('fr-FR') + ' résultat' + (items.length > 1 ? 's' : '') +
      (S.q ? ' pour « ' + esc(S.q) + ' »' : '') + (S.mondePays ? ' · ' + esc(AP.PAYS[S.mondePays] || S.mondePays) : '') + ' sur ' : 'Hors Union européenne, 12 derniers mois : ') +
      total.toLocaleString('fr-FR') + ' rappel' + (total > 1 ? 's' : '') + ' officiel' + (total > 1 ? 's' : '') + ' (' + (AP.mondePays(S.monde).map((p) => p[1]).join(', ') || 'Canada, États-Unis, Royaume-Uni') + '). ' +
      'Un produit rappelé à l’étranger n’est pas forcément vendu en France.' + (old.length && !AP.lateSources(S.monde).length ? ' Données de la veille pour : ' + esc(old.join(', ')) + '.' : '') + '</p>' +
      dataBar('monde', S.monde.generated, S.mondeAt) + linksHtml +
      (items.length ? items.slice(0, S.mondeShown).map(mondeCard).join('') : '<p class="empty">Aucun rappel ne correspond à cette recherche.</p>') +
      '';
    $('#more').hidden = items.length <= S.mondeShown;
  }
  function detailMonde(a) {
    const en = a.lang === 'en', L = en ? ' lang="en"' : '';
    const rows = [['Produit', a.p, en], ['Entreprise', a.b, en], ['Motif', a.r, en], ['Allergènes', (a.al || []).join(', '), en], ['Codes et lots', a.lot, en],
      ['Que faire (selon l’autorité)', a.act, en], ['Vendu chez', a.sold, en], ['Fabriqué en', (a.co || []).join(', '), en],
      ['Organisme', a.org, false], ['Classe', a.cl, false], ['Statut', a.st, en], ['Numéro de rappel', a.n, false]].filter((x) => x[1]);
    const url = safeUrl(a.u);
    return '<div class="sh-top"><b><svg class="ico"><use href="#i-alert"/></svg>Rappel ' + esc(PAYS_DE[a.pays] || 'hors UE') + '</b>' +
      '<button type="button" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<div class="sh-body"><span class="tag">' + esc(a.cat || 'Produit') + '</span>' +
      '<h2 id="sheetTitle"' + L + '>' + esc(mondeTitle(a)) + '</h2>' +
      '<p class="meta">' + esc([mondeSrc(a), a.d ? fmtDate(a.d) : ''].filter(Boolean).join(' · ')) + '</p>' +
      '<div class="callout"><b>Comparez avec votre produit</b>Ce rappel a été publié ' + esc(PAYS_DE[a.pays] || 'hors de l’Union européenne') +
      '. Le produit n’est pas forcément vendu en France : vérifiez la marque, le nom, le lot et le code-barres. Si un produit vendu en France est rappelé, la fiche paraît sur RappelConso (onglet France).' +
      ((a.g || []).length ? '<div>Codes-barres :</div>' + eanList(a.g, mondeTitle(a)) : '') + '</div>' +
      (en ? '<p class="fine">Informations publiées en anglais par l’autorité, reproduites telles quelles.</p>' : '') +
      '<dl class="dl">' + rows.map((x) => '<div><dt>' + esc(x[0]) + '</dt><dd' + (x[2] ? ' lang="en"' : '') + '>' + esc(x[1]) + '</dd></div>').join('') + '</dl>' +
      ((a.g || []).length === 1 ? '<div class="acts-row">' + followBtn(a.g[0]) + '</div>' : '') +
      (url ? '<a class="btn ghost wide" href="' + esc(url) + '" target="_blank" rel="noopener">' + (a.src === 'us-fda' ? 'Registre des rappels de la FDA (chercher ' + esc(a.n || 'le numéro') + ')' : 'Avis officiel') + ' <svg class="ico s"><use href="#i-out"/></svg></a>' : '') +
      '<p class="fine">Source : ' + esc(mondeSrc(a)) + (mondeLic(a) ? ' (' + esc(mondeLic(a)) + ')' : '') + (a.pays === 'AU' || a.pays === 'NZ' ? ', texte extrait de l’avis officiel' : '') + '. En cas de symptômes ou d’accident, consultez un médecin. Urgence : 15 ou 112.</p></div>';
  }

  /* ---------- Vérification du lot ---------- */
  function lotBox(r) {
    const g = S.lotGtin && r.gtins.some((x) => AP.stripZ(x) === AP.stripZ(S.lotGtin)) ? S.lotGtin : '';
    const ents = AP.lotEntries(r), first = ents.map((e) => e.lots[0]).filter(Boolean)[0];
    const hint = S.mode === 'demo' && first ? '<p class="muted">Exemple : <button class="chip" type="button" data-lotfill="' + esc(first) + '">lot ' + esc(first) + '</button></p>' : '';
    return '<form class="lotbox" id="lotForm" data-r="' + esc(r.id) + '" data-g="' + esc(g) + '" novalidate autocomplete="off">' +
      '<h3><svg class="ico"><use href="#i-check"/></svg>Mon produit est-il concerné ?</h3>' +
      '<p class="muted">Recopiez le numéro de lot et la date limite imprimés sur l’emballage, ou prenez-les en photo. L’application les compare aux lots rappelés.</p>' + hint +
      '<div class="lot-grid"><label>Numéro de lot<input id="lotIn" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ex. L2411A"></label>' +
      '<label><span>Date limite <small>DLC ou DDM</small></span><input id="lotDate" inputmode="numeric" enterkeyhint="go" placeholder="jj/mm/aaaa"></label></div>' +
      '<div class="row2"><button class="btn primary" type="submit">Comparer</button>' +
      '<label class="btn ghost" for="lotPhoto"><svg class="ico"><use href="#i-camera"/></svg><span>Photographier</span></label>' +
      '<input id="lotPhoto" type="file" accept="image/*" capture="environment" hidden></div>' +
      '<div id="lotRead" class="lot-read" aria-live="polite"></div><div id="lotRes" aria-live="polite"></div></form>';
  }
  function lotWhy(x) {
    const w = '<span class="code">' + esc(x.what) + '</span>', lot = '<span class="code">' + esc(x.lot) + '</span>';
    const d = x.date ? AP.fmtLotDate(x.date) : '';
    const date = x.dateCheck === 'ok' ? ' La date limite ' + esc(d) + ' correspond aussi.' : x.dateCheck === 'diff' ? ' Mais la date limite ' + esc(d) + ' ne correspond pas.' : '';
    switch (x.how) {
      case 'exact': return 'Le lot ' + lot + ' figure dans la fiche de rappel.' + date;
      case 'range': return 'Le lot ' + lot + ' est compris dans les lots rappelés (' + w + ').' + date;
      case 'prefix': return 'Le numéro ' + lot + ' commence par ' + w + ', comme indiqué dans la fiche.' + date;
      case 'all': return 'La fiche concerne tous les lots de ce produit.' + date;
      case 'loose': return 'Le lot saisi ressemble au lot ' + w + ' de la fiche, à un caractère près (O et 0, I et 1, S et 5…).' + date;
      case 'partial': return 'Le lot ' + w + ' de la fiche apparaît dans ce que vous avez saisi, ou l’inverse.' + date;
      case 'date': return x.lot ? 'Le lot ' + lot + ' n’est pas dans la liste, mais la date limite ' + esc(d) + ' correspond : vérifiez le lot.'
        : x.verdict === 'probable' ? 'La date limite ' + esc(d) + ' correspond. Indiquez aussi le lot pour confirmer.'
        : x.dateCheck === 'ok' ? 'La date limite ' + esc(d) + ' correspond à la fiche.' : 'La date limite ' + esc(d) + ' ne figure pas dans la fiche.';
      default: return '';
    }
  }
  function lotResult(r, x) {
    const todo = esc(r.conduite || 'Suivez la conduite à tenir indiquée dans la fiche.');
    const comp = r.compensation ? '<p>Compensation : ' + esc(r.compensation) + '</p>' : '';
    const stamp = '<p class="lot-stamp">Vérifié le ' + esc(new Date().toLocaleDateString('fr-FR')) + ' à ' + esc(fmtTime(Date.now())) + ' d’après la fiche RappelConso' + (S.mode === 'demo' ? ' (exemple fictif)' : '') + '.</p>';
    const bad = x.dateBad ? '<p class="muted">Date non reconnue : écrivez-la sous la forme 12/12/2026, ou 06/2027 si seul le mois est imprimé.</p>' : '';
    const g = $('#lotForm') ? $('#lotForm').dataset.g : '';
    const keep = g ? followBtn(g) : '';
    const sub = lotWhy(x);
    switch (x.verdict) {
      case 'concerne':
        return resBox('bad', 'i-alert', 'Votre produit est concerné', sub,
          '<p><b>Ne le consommez pas et ne l’utilisez pas.</b></p><p>Que faire : ' + todo + '</p>' + comp + bad + stamp);
      case 'probable':
        return resBox('maybe', 'i-alert', 'Votre produit est peut‑être concerné', sub,
          '<p>Relisez le lot sur l’emballage, caractère par caractère. <b>Dans le doute, ne le consommez pas</b> et rapportez-le au magasin.</p><p>Que faire : ' + todo + '</p>' + comp + bad + stamp);
      case 'absent':
        return resBox('none', 'i-check', x.lot ? 'Votre lot ne figure pas dans ce rappel' : 'Votre date limite ne figure pas dans ce rappel',
          x.lot ? 'Lot <span class="code">' + esc(x.lot) + '</span>' + (x.date ? ' · date ' + esc(AP.fmtLotDate(x.date)) : '') : sub,
          '<p>D’après la fiche, seuls les lots et dates listés plus haut sont rappelés. Vérifiez que vous avez bien recopié l’emballage.</p>' +
          '<p>Une fiche peut être complétée plus tard avec de nouveaux lots' + (g ? ' : suivez ce produit pour être alerté.' : '.') + '</p>' +
          '<p class="muted">Cela ne garantit pas que le produit est sans danger.</p>' + bad + keep + stamp);
      case 'sanslot':
        return resBox('bad', 'i-alert', x.lot && x.entries.some((e) => e.lots.length || e.ranges.length || e.prefixes.length) ? 'Un des produits de la fiche n’a pas de lot précisé' : 'La fiche ne précise pas de lot', 'Considérez que votre produit est concerné',
          '<p>Que faire : ' + todo + '</p>' + comp + stamp);
      default:
        return resBox('warn', 'i-alert', x.need === 'date' ? 'Indiquez la date limite' : x.need === 'lot' ? 'Indiquez le numéro de lot' : 'Indiquez le lot ou la date limite',
          x.need === 'date' ? 'Cette fiche identifie les produits rappelés par leur date limite.' : x.need === 'lot' ? 'La date seule ne suffit pas : cette fiche liste des numéros de lot.' : 'Ils sont imprimés près de la date limite, souvent sous le code-barres ou sur le couvercle.', bad);
    }
  }
  function runLot() {
    const f = $('#lotForm'); if (!f) return;
    const r = S.byId.get(f.dataset.r); if (!r) return;
    const input = { lot: $('#lotIn').value, date: $('#lotDate').value, gtin: f.dataset.g };
    const x = AP.lotCheck(r, input);
    $('#lotRes').innerHTML = lotResult(r, x);
    if (f.dataset.g && x.verdict !== 'incomplet') {
      S.lastLot = { code: f.dataset.g, rid: r.id, lot: x.lot, date: x.date ? AP.fmtLotDate(x.date) : '', verdict: x.verdict, at: Date.now() };
      const k = AP.stripZ(f.dataset.g);
      let changed = false;
      S.products.forEach((p) => { if (AP.stripZ(p.code) === k) { p.lotCheck = S.lastLot; changed = true; } });
      if (changed) { kv.set('products', S.products); renderProducts(); }
    }
    const box = $('#lotRes'); if (box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function readLotPhoto(file) {
    if (S.lotBusy || S.tkBusy) { toast('Lecture déjà en cours…'); return; }
    const out = $('#lotRead'); if (!out) return;
    S.lotBusy = true;
    S.ocrSink = (txt) => { if ($('#lotRead')) $('#lotRead').innerHTML = '<p class="muted">' + esc(txt.replace('du ticket', 'de l’emballage')) + '</p>'; };
    S.ocrSink('Préparation de la photo…');
    try {
      const text = await recognize(await prepImage(file, false));
      const got = AP.lotRead(text);
      const box = $('#lotRead'); if (!box) return;
      const lots = got.lots.concat(got.cands);
      if (!lots.length && !got.dates.length) {
        box.innerHTML = '<p class="muted">Rien de lisible. Les lots imprimés en petits points sont souvent difficiles à lire : recopiez-les à la main.</p>';
        return;
      }
      const fillLot = !$('#lotIn').value.trim() && got.lots[0], fillDate = !$('#lotDate').value.trim() && got.dates[0];
      if (fillLot) $('#lotIn').value = got.lots[0];
      if (fillDate) $('#lotDate').value = got.dates[0];
      box.innerHTML = '<p class="muted">Lu sur la photo' + (fillLot || fillDate ? ' (vérifiez que c’est exact)' : '') + '. Touchez pour remplir :</p><div class="chips wrap">' +
        lots.map((l) => '<button class="chip" type="button" data-lotfill="' + esc(l) + '"><small>lot</small>' + esc(l) + '</button>').join('') +
        got.dates.map((d) => '<button class="chip" type="button" data-datefill="' + esc(d) + '"><small>date</small>' + esc(d) + '</button>').join('') + '</div>';
      if (fillLot || fillDate) runLot();
    } catch (e) {
      console.warn('OCR lot', e);
      if ($('#lotRead')) $('#lotRead').innerHTML = '<p class="muted">Lecture de la photo impossible ici. Recopiez le lot et la date à la main.</p>';
    } finally { S.lotBusy = false; S.ocrSink = null; }
  }
  function lotClick(e) {
    const t = e.target.closest('[data-lot],[data-lotfill],[data-datefill]');
    if (!t) return false;
    const d = t.dataset;
    if (d.lot) { S.lotGtin = d.lotG || ''; S.lotFocus = true; open(d.lot); }
    else if (d.lotfill) { $('#lotIn').value = d.lotfill; runLot(); }
    else if (d.datefill) { $('#lotDate').value = d.datefill; runLot(); }
    return true;
  }
  function share(r) { return sendText('Rappel de produit : ' + r.title, AP.shareText(r, ficheUrl(r))); }
  async function sendText(title, text) {
    if (SYS && SYS.share) { try { await SYS.share({ title, text }); return; } catch (e) { /* ancienne APK : suite */ } }
    try { if (navigator.share) { await navigator.share({ title: 'Rappel de produit', text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Message copié : collez-le dans un SMS ou une messagerie.'); }
    catch (e) { toast('Partage impossible ici.'); }
  }

  /* ---------- Scanner ---------- */
  let cam = null, camOn = false;
  const lib = () => window.__Html5QrcodeLibrary__;
  function formats() { const F = lib().Html5QrcodeSupportedFormats; return [F.EAN_13, F.EAN_8, F.UPC_A]; }
  function camLabel(t) { $('#camBtn span').textContent = t; }
  // Fenêtre de visée affichée (AP.scanBox du cadre) et zone analysée par le lecteur ajustée pour lui correspondre.
  function scanRegion(lw, lh) {
    const f = $('#finder'), fw = f.clientWidth, fh = f.clientHeight, b = AP.scanBox(fw, fh);
    f.style.setProperty('--sw', b.width + 'px'); f.style.setProperty('--sh', b.height + 'px');
    const v = document.querySelector('#reader video');
    return AP.scanRegionFor(b, fw, fh, v && v.videoWidth, v && v.videoHeight, lw, lh);
  }
  let torchOn = false, zoomed = false;
  async function cameraTools() {
    torchOn = false; zoomed = false;
    let caps = {};
    try { caps = cam.getRunningTrackCapabilities() || {}; } catch (e) { /* navigateur sans cette fonction */ }
    const torch = $('#torchBtn'), zoom = $('#zoomBtn');
    torch.hidden = !caps.torch; torch.setAttribute('aria-pressed', 'false'); torch.textContent = 'Lampe';
    const zmax = caps.zoom && caps.zoom.max ? caps.zoom.max : 0;
    zoom.hidden = !(zmax >= 2); zoom.textContent = '×2'; zoom.setAttribute('aria-pressed', 'false');
  }
  async function toggleTorch() {
    try { await cam.applyVideoConstraints({ advanced: [{ torch: !torchOn }] }); torchOn = !torchOn; }
    catch (e) { toast('Lampe indisponible sur ce téléphone.'); return; }
    $('#torchBtn').setAttribute('aria-pressed', String(torchOn));
  }
  // ×2 : viser de plus loin, là où l'appareil photo fait bien la mise au point (codes petits ou flous de près).
  async function toggleZoom() {
    try { await cam.applyVideoConstraints({ advanced: [{ zoom: zoomed ? 1 : 2 }] }); zoomed = !zoomed; }
    catch (e) { toast('Zoom indisponible sur ce téléphone.'); return; }
    $('#zoomBtn').setAttribute('aria-pressed', String(zoomed));
  }
  async function toggleCam() {
    if (camOn) { stopCam(); return; }
    if (!lib()) { toast('Module de scan indisponible : saisissez le code.'); return; }
    try {
      cam = cam || new (lib().Html5Qrcode)('reader', { formatsToSupport: formats(), verbose: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
      camLabel('Démarrage…');
      const conf = { fps: 15, qrbox: scanRegion, disableFlip: true,
        // Image nette et mise au point continue quand le téléphone le permet (sinon ignoré).
        videoConstraints: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' }] } };
      const onCode = (txt) => { stopCam(); if (navigator.vibrate) navigator.vibrate(80); checkCode(txt); };
      try { await cam.start({ facingMode: 'environment' }, conf, onCode, () => {}); }
      catch (e) {
        if (/NotAllowed|Permission|denied/i.test(String(e && (e.name || e.message || e)))) throw e;
        delete conf.videoConstraints; // téléphone qui refuse ces réglages : réglages simples
        await cam.start({ facingMode: 'environment' }, conf, onCode, () => {});
      }
      camOn = true; $('#finderIdle').hidden = true; $('#scanWin').hidden = false; camLabel('Arrêter');
      cameraTools();
    } catch (e) {
      camOn = false; camLabel('Caméra');
      const denied = /NotAllowed|Permission|denied/i.test(String(e && (e.name || e.message || e)));
      toast(denied ? 'Accès à la caméra refusé. Autorisez-le dans les réglages, ou utilisez une photo.' : 'Caméra indisponible ici. Utilisez une photo ou saisissez le code.');
    }
  }
  async function stopCam() {
    if (cam && camOn) { try { await cam.stop(); cam.clear(); } catch (e) { /* déjà arrêtée */ } }
    camOn = false; $('#finderIdle').hidden = false; $('#scanWin').hidden = true; $('#torchBtn').hidden = true; $('#zoomBtn').hidden = true; camLabel('Caméra');
  }
  async function scanPhoto(file) {
    if (!lib()) { toast('Module de scan indisponible : saisissez le code.'); return; }
    try {
      const fs = new (lib().Html5Qrcode)('reader-file', { formatsToSupport: formats(), verbose: false });
      const txt = await fs.scanFile(file, false);
      try { fs.clear(); } catch (e) { /* rien */ }
      checkCode(txt);
    } catch (e) { toast('Aucun code-barres lisible. Rapprochez-vous et évitez les reflets.'); }
  }
  function resBox(cls, icon, title, sub, body) {
    return '<div class="res ' + cls + '"><div class="res-head"><svg class="ico"><use href="#' + icon + '"/></svg><div><h2>' + title + '</h2>' +
      (sub ? '<p>' + sub + '</p>' : '') + '</div></div>' + (body ? '<div class="res-body">' + body + '</div>' : '') + '</div>';
  }
  /* ---------- Codes-barres dessinés à partir des numéros ----------
     Le numéro d'un produit (fiche de rappel, produit suivi, code tapé) redessiné en code-barres : à montrer à la
     caisse ou au service client, sans ticket. Toucher le code l'affiche en grand. */
  function eanFig(code, title) {
    const svg = AP.barcodeSvg(code, title);
    if (!svg) return '<span class="code">' + esc(code) + '</span>';
    return '<button class="ean" type="button" data-ean="' + esc(AP.barcodeDigits(code)) + '" data-ean-t="' + esc(title || '') + '" aria-label="Afficher en grand le code-barres ' + esc(AP.barcodeText(code)) + '">' +
      svg + '<span class="code">' + esc(AP.barcodeText(code)) + '</span></button>';
  }
  function eanList(codes, title) {
    const list = (codes || []).slice(0, 4);
    return list.length ? '<div class="eans">' + list.map((c) => eanFig(c, title)).join('') + '</div>' +
      (codes.length > 4 ? '<div>Autres codes : <span class="code">' + esc(codes.slice(4).join(', ')) + '</span></div>' : '') : '';
  }
  function showEan(code, title) {
    const svg = AP.barcodeSvg(code, title);
    if (!svg) return;
    $('#sheet').innerHTML = '<div class="sh-top"><b>Code-barres</b><button type="button" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<div class="sh-body"><h2 id="sheetTitle">' + esc(title || 'Code-barres du produit') + '</h2>' +
      '<div class="ean-big">' + svg + '<p class="code">' + esc(AP.barcodeText(code)) + '</p></div>' +
      '<p class="muted">Montrez ce code à la caisse ou au service client : il reproduit le numéro du produit. Montez la luminosité de l’écran s’il est mal lu.</p>' +
      '<p class="fine">Dessiné par Alerte Panier à partir du numéro. Pour un remboursement, le magasin peut demander le produit ou son emballage.</p></div>';
    $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
    const c = $('#sheet [data-close]'); if (c) c.focus();
  }
  function followBtn(code) {
    const on = S.products.some((p) => AP.stripZ(p.code) === AP.stripZ(code));
    return (on ? '' : Quotidien.whoField('followWho', '', 'Suivre pour')) + '<button class="btn ' + (on ? 'ghost' : 'primary') + ' wide" type="button" data-follow-code="' + esc(code) + '"' + (on ? ' disabled' : '') + '>' +
      (on ? 'Produit déjà suivi' : 'Suivre ce produit et être alerté') + '</button>' +
      '<button class="btn ghost wide" type="button" data-q="ajout" data-code="' + esc(code) + '" data-name="' + esc(nameOf(code)) + '">Ranger au frigo ou au placard</button>';
  }
  async function checkCode(raw) {
    const code = String(raw || '').replace(/\D/g, ''), box = $('#result');
    if (!/^(\d{8}|\d{12,14})$/.test(code)) { box.innerHTML = resBox('warn', 'i-alert', 'Code incomplet', 'Un code-barres compte 8, 12, 13 ou 14 chiffres.'); return; }
    if (!AP.validGTIN(code)) { box.innerHTML = resBox('warn', 'i-alert', 'Code mal lu ou mal saisi', 'Le chiffre de contrôle de ' + esc(code) + ' ne correspond pas. Vérifiez la saisie.'); return; }
    $('#code').value = code;
    addHistory(code);
    box.innerHTML = '<div class="skel"></div>';
    let recs = [], how = 'live';
    // Alertes européennes (Safety Gate) : fichier déjà enregistré sur le téléphone, disponible aussi hors ligne.
    const euP = S.mode === 'demo' ? Promise.resolve([]) : euFor(code).catch(() => null);
    const mondeP = S.mode === 'demo' ? Promise.resolve([]) : mondeFor(code).catch(() => null);
    try {
      if (S.mode === 'demo') recs = S.demo.filter((r) => AP.matchesProducts(r, new Set([AP.stripZ(code)])));
      else if (S.mode === 'live' && S.schema) recs = await AP.lookupOnline(S.schema, code);
      else throw new Error('hors ligne');
    } catch (e) {
      if (S.index) { recs = AP.lookupIndex(S.index, code); how = 'index'; }
      else how = 'none';
    }
    // Étiquette à prix ou poids variable (1.14.0) : même code article, prix ou poids différent.
    let vrecs = [];
    if (!recs.length && AP.variableKey(code)) {
      try {
        if (S.mode === 'demo') vrecs = AP.variableMatches(S.demo, code);
        else if (how === 'live' && S.schema) {
          await refreshLive(); // les fiches au prix à zéro ne sont pas dans le jeu des codes-barres : rappels en cours (1.25.1)
          vrecs = AP.variableMatches(liveItems(), code);
          const ids = new Set(vrecs.map((r) => r.id));
          vrecs = vrecs.concat((await AP.lookupVariable(S.schema, code)).filter((r) => !ids.has(r.id)));
        }
        else if (S.index) vrecs = AP.lookupIndexVariable(S.index, code);
      } catch (e) { if (S.index && !vrecs.length) vrecs = AP.lookupIndexVariable(S.index, code); }
      vrecs.forEach((r) => { if (!r.partial) reg(r); });
    }
    const varBlock = vrecs.length ? '<h3 class="h2">Même code article : rappel possible</h3>' +
      '<p class="callout">Étiquette de balance (prix ou poids variable) : les 7 premiers chiffres du code, qui désignent l’article, sont les mêmes que ' +
      (vrecs.length > 1 ? 'sur ces fiches' : 'sur cette fiche') + '. Ces codes sont propres à chaque enseigne : vérifiez que le magasin, le produit et le lot correspondent.</p>' +
      vrecs.map((r) => card(r, AP.storeKeys(S.prefs))).join('') : '';
    const eu = (await euP) || [], world = (await mondeP) || [];
    if (how === 'none' && !eu.length && !world.length && !vrecs.length) { box.innerHTML = resBox('warn', 'i-alert', 'Vérification impossible hors ligne', 'Reconnectez-vous, ou téléchargez la base hors ligne dans Réglages pour vérifier sans réseau.'); return; }
    recs.forEach((r) => { if (!r.partial) reg(r); });
    if (how !== 'none') setStatus(code, recs.length ? 'rappel' : 'ok');
    const euBlock = eu.length ? '<h3 class="h2">Signalé dangereux dans l’Union européenne</h3>' +
      '<p class="muted">Alerte' + (eu.length > 1 ? 's' : '') + ' Safety Gate : une autorité européenne a signalé ce code-barres. Comparez la marque et le modèle avec votre produit.</p>' +
      eu.map(euCard).join('') : '';
    const worldBlock = world.length ? '<h3 class="h2">Rappelé hors de l’Union européenne</h3>' +
      '<p class="muted">Ce code-barres figure dans ' + (world.length > 1 ? world.length + ' rappels officiels' : 'un rappel officiel') + ' à l’étranger. Le produit n’est pas forcément vendu en France : comparez la marque, le nom et le lot.</p>' +
      world.map(mondeCard).join('') : '';
    const name = '<p class="muted" id="resName">' + esc(nameOf(code) || '') + '</p>' + eanList([code], nameOf(code) || 'Produit scanné');
    // Codes de diffusion restreinte (préfixes 02x, 04x, 2xx) : internes aux magasins, réattribués d'une enseigne à l'autre.
    const kind = AP.gtinKind(code);
    const warn = kind === 'interne'
      ? '<p class="callout">Code interne de magasin (produit à la coupe, pesé ou marque d’enseigne) : '
        + (recs.length ? 'le même code peut désigner un autre produit dans une autre enseigne. Vérifiez que la marque, le nom et le magasin correspondent avant de conclure.' : 'les fiches de rappel le citent rarement. Cherchez aussi le produit par son nom dans la liste.') + '</p>'
      : kind === 'suspect' && recs.length ? '<p class="callout">Ce code ressemble à un code factice. Vérifiez que la marque et le nom correspondent à votre produit.</p>' : '';
    if (recs.length) {
      const all = recs.every((r) => r.ended);
      box.innerHTML = resBox('bad', 'i-alert', all ? 'Ce produit a fait l’objet d’un rappel' : 'Ce produit fait l’objet d’un rappel',
        'Code <span class="code">' + esc(code) + '</span>',
        name + warn + '<p>Un rappel ne concerne parfois que certains lots. Vérifiez le vôtre :</p>' +
        recs.map((r) => card(r, AP.storeKeys(S.prefs)) + (r.partial ? '' : '<button class="btn red wide" type="button" data-lot="' + esc(r.id) + '" data-lot-g="' + esc(code) + '"><svg class="ico"><use href="#i-check"/></svg>Vérifier mon lot</button>')).join('') + euBlock + worldBlock + followBtn(code));
    } else if (eu.length || world.length) {
      box.innerHTML = resBox('bad', 'i-alert', eu.length ? 'Produit signalé dangereux en Europe' : 'Produit rappelé à l’étranger', 'Code <span class="code">' + esc(code) + '</span>',
        name + warn + '<p>' + (how === 'none' ? 'Vérification RappelConso impossible hors ligne. ' : 'Aucune fiche RappelConso en France, mais ') +
        'ce code-barres figure dans ' + (eu.length ? 'une alerte européenne' : 'un rappel officiel hors de l’Union européenne') + '. Le produit n’est pas forcément vendu en France : vérifiez la marque, le modèle et le lot.</p>' +
        eu.map(euCard).join('') + (eu.length ? worldBlock : world.map(mondeCard).join('')) + varBlock + '<div id="resNames"></div>' + followBtn(code));
    } else if (vrecs.length) {
      box.innerHTML = resBox('warn', 'i-alert', 'Rappel possible pour ce produit pesé', 'Code <span class="code">' + esc(code) + '</span>',
        name + '<p>Aucune fiche ne porte exactement ce code-barres' + (how === 'none' ? ' (vérification hors ligne impossible)' : '') + ', mais une fiche cite le même article.</p>' + varBlock + '<div id="resNames"></div>' + followBtn(code));
    } else {
      const when = how === 'index' ? 'dans la base hors ligne du ' + new Date(S.index.at).toLocaleDateString('fr-FR') : 'à ' + fmtTime(Date.now());
      box.innerHTML = resBox('none', 'i-check', 'Aucun rappel officiel connu', 'Code <span class="code">' + esc(code) + '</span> · vérifié ' + esc(when),
        name + '<p>Aucune fiche RappelConso ne correspond à ce code-barres' + (S.eu ? ', ni aucune alerte européenne des 12 derniers mois' : '') + (S.monde ? ', ni aucun rappel récent hors de l’Union européenne (Canada, États-Unis, Royaume-Uni, Australie, Nouvelle-Zélande)' : '') + '. Cela ne garantit pas que le produit est sans danger.</p>' +
        '<p class="callout"><b>Vérifiez aussi par le nom</b>Beaucoup de fiches officielles n’indiquent aucun code-barres. <button class="linkbtn" type="button" data-find-name="' + esc(code) + '">Chercher dans les rappels</button></p>' + warn + '<div id="resNames"></div>' + followBtn(code));
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Rappels sans code-barres au nom proche : seulement si aucune fiche ne porte ce code.
    fetchName(code).then((nm) => { if (!recs.length) nameHints(code, nm); });
  }
  // Recherche par la marque (sinon le premier mot utile du nom), l'utilisateur affine : mieux vaut trop de fiches que pas assez.
  function findByName(code) {
    const n = nameOf(code), parts = n.split(' – '), q = (parts[1] || '').split(',')[0].trim() || parts[0].split(' ').filter((w) => w.length > 3)[0] || '';
    clearFilters(); S.q = q; $('#q').value = q; $('#qClear').hidden = !q;
    location.hash = 'rappels'; renderMag();
    if (S.zone !== 'fr') setZone('fr'); else loadList(true);
    if (!q) { setTimeout(() => $('#q').focus(), 300); toast('Écrivez la marque ou le nom du produit.'); }
  }
  async function nameHints(code, label) {
    const box = $('#resNames');
    if (!box || !label || $('#code').value !== code) return;
    let found = AP.nameCandidates(Array.from(S.byId.values()), label, code);
    if (S.mode === 'live' && S.schema) {
      try { found = found.concat(await AP.lookupByName(S.schema, label, code)); } catch (e) { /* facultatif */ }
    }
    const seen = new Set();
    found = found.filter((x) => !seen.has(x.r.id) && seen.add(x.r.id)).sort((a, b) => b.v - a.v).slice(0, 3);
    if (!found.length || !document.body.contains(box)) return;
    found.forEach((x) => reg(x.r));
    box.innerHTML = '<h3 class="h2">Rappel sans code-barres au nom proche</h3>' +
      '<p class="callout">Ces fiches ne citent aucun code-barres, mais leur nom ' + (found.some((x) => x.level === 'forte') ? 'et leur marque ressemblent' : 'ressemble') +
      ' à « ' + esc(label) + ' ». Ce n’est pas une certitude : comparez le produit, la marque, le lot et la date avec la fiche.</p>' +
      found.map((x) => card(x.r, AP.storeKeys(S.prefs))).join('');
  }
  /* ---------- Catalogue Open Food Facts (1.19.0) ----------
     Produits vendus en France les plus scannés (branche « donnees », gzip, rafraîchi chaque semaine, ODbL).
     Gardé 7 jours sur le téléphone, retéléchargé après une mise à jour de l'application ; copie dans l'APK. */
  async function gunzipText(buf) {
    if (typeof DecompressionStream === 'undefined') throw new Error('décompression indisponible');
    const st = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(st).text();
  }
  async function loadCatalogue(force) {
    if (S.offcatBusy) return S.offcat;
    S.offcatBusy = true;
    try {
      const c = await kv.get('offcat');
      const ver = (window.LOTCHECK_VERSION && window.LOTCHECK_VERSION.version) || '';
      if (c && c.text && !S.offcat) { S.offcat = AP.parseCatalogue(c.text); S.offcatAt = c.at; }
      if (!force && c && c.text && Date.now() - c.at < 7 * 86400000 && c.app === ver) return S.offcat;
      for (const u of (S.mode === 'live' ? [AP.OFF_DATA_URL, AP.OFF_FILE] : [AP.OFF_FILE])) {
        try {
          if (u === AP.OFF_FILE && c && c.text && c.app === ver) break; // copie embarquée : pas plus récente que la nôtre
          const r = await fetch(u, { cache: 'no-store' });
          if (!r.ok) continue;
          const text = await gunzipText(await r.arrayBuffer());
          const cat = AP.parseCatalogue(text);
          if (cat.count < 1000) continue;
          S.offcat = cat; S.offcatAt = Date.now();
          await kv.set('offcat', { at: S.offcatAt, app: ver, text });
          break;
        } catch (e) { /* source suivante */ }
      }
    } catch (e) { /* catalogue facultatif */ }
    finally { S.offcatBusy = false; }
    return S.offcat;
  }
  function nameOf(code) {
    const k = AP.stripZ(code);
    const p = S.products.find((x) => AP.stripZ(x.code) === k) || S.history.find((x) => AP.stripZ(x.code) === k);
    return p && p.name ? p.name : '';
  }
  async function fetchName(code) {
    if (nameOf(code)) return nameOf(code);
    // Catalogue Open Food Facts enregistré : nom immédiat, même sans connexion.
    const local = AP.catalogueName(S.offcat, code);
    if (local) { saveName(code, local); return local; }
    if (S.mode !== 'live') return '';
    try {
      const j = await AP.getJSON('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=product_name,product_name_fr,brands', 8000);
      const p = j && j.product; if (!p) return;
      const name = [p.product_name_fr || p.product_name, (p.brands || '').split(',')[0]].filter(Boolean).join(' – ');
      if (!name) return '';
      saveName(code, name);
      return name;
    } catch (e) { return ''; /* nom facultatif */ }
  }
  function saveName(code, name) {
    const k = AP.stripZ(code);
    S.history.forEach((h) => { if (AP.stripZ(h.code) === k) h.name = name; });
    S.products.forEach((h) => { if (AP.stripZ(h.code) === k && !h.name) h.name = name; });
    kv.set('history', S.history); kv.set('products', S.products);
    const n = $('#resName'); if (n && $('#code').value === code) n.textContent = name;
    $$('[data-q="ajout"][data-code="' + code + '"]').forEach((b) => { b.dataset.name = name; });
    renderProducts();
    veilleSync();
  }

  /* ---------- Ticket de caisse ---------- */
  // Lecture du ticket (OCR) sur le téléphone avec Tesseract.js : la photo n'est envoyée nulle part.
  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/';
  let tessP = null, fraP = null;
  const isoLocal = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const tkLabel = (k) => (k ? AP.enseigneLabel(k) : 'Magasin non précisé');
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = () => res(); s.onerror = () => { s.remove(); rej(new Error('Chargement impossible : ' + src)); };
      document.head.appendChild(s);
    });
  }
  function loadTess() { return tessP || (tessP = loadScript(TESS + 'tesseract.min.js').catch((e) => { tessP = null; throw e; })); }
  // Modèle français servi par l'application elle-même (ocr/fra.js), pour l'aperçu ou si le CDN est bloqué.
  function loadFra() {
    return fraP || (fraP = (window.AP_FRA_B64 ? Promise.resolve() : loadScript('ocr/fra.js'))
      .then(() => { if (!window.AP_FRA_B64) throw new Error('modèle absent'); return window.AP_FRA_B64; })
      .catch((e) => { fraP = null; throw e; }));
  }
  async function workerOptions(local) {
    const o = { logger: ocrLog, errorHandler: () => {} };
    if (!local) return o;
    const b64 = await loadFra();
    // Le moteur demande « fra.traineddata.gz » : on lui répond avec le modèle embarqué au lieu de le télécharger.
    const shim = ';(function(){var f=self.fetch;self.fetch=function(u){if(/\\/fra\\.traineddata(\\.gz)?$/.test(String(u))){' +
      'var s=atob(self.AP_FRA_B64),b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);' +
      'return Promise.resolve(new Response(b,{status:200}));}return f.apply(self,arguments);};})();';
    const blob = new Blob(['self.AP_FRA_B64="', b64, '";', shim, 'importScripts("' + TESS + 'worker.min.js");'], { type: 'text/javascript' });
    return Object.assign(o, { workerPath: URL.createObjectURL(blob), workerBlobURL: false, cacheMethod: 'none' });
  }
  function ocrLog(m) {
    if (!m || !m.status) return;
    const p = Math.round((m.progress || 0) * 100);
    if (m.status === 'recognizing text') progress('Lecture du ticket… ' + p + ' %', 0.35 + 0.65 * (m.progress || 0));
    else if (/language/.test(m.status)) progress('Chargement du français… ' + p + ' %', 0.15 + 0.15 * (m.progress || 0));
    else progress('Préparation de la lecture… (la première fois, quelques Mo à télécharger)', 0.08);
  }
  function progress(txt, frac) {
    if (S.ocrSink) { S.ocrSink(txt, frac); return; }
    $('#tkProg').hidden = false; $('#tkProgTxt').textContent = txt;
    $('#tkBar').style.width = Math.max(3, Math.min(100, Math.round(frac * 100))) + '%';
  }
  /* Préparation de la photo. Emballage (lot) : réduction, niveaux de gris et contraste.
     Ticket (1.15.0) : papier repéré et recadré, mis à 1600 px de large, ombres retirées, texte redressé
     (AP.ocrCrop, AP.ocrScale, AP.ocrClean, AP.ocrSkew, AP.ocrRotate dans core.js). */
  const grayOf = (data, n) => { const g = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) g[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2]; return g; };
  async function prepImage(file, show = true, ticket = false) {
    const url = URL.createObjectURL(file);
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
    if (show) {
      const img = $('#tkImg'); if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
      img.src = url; img.dataset.url = url; img.hidden = false;
    } else setTimeout(() => URL.revokeObjectURL(url), 0);
    const W = im.naturalWidth, H = im.naturalHeight;
    if (ticket) {
      try { return ticketCanvas(im, W, H); } catch (e) { console.warn('préparation du ticket', e); /* méthode simple ci-dessous */ }
    }
    const k = Math.min(1, 2200 / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const y = Math.max(0, Math.min(255, (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] - 128) * 1.35 + 138));
      p[i] = p[i + 1] = p[i + 2] = y;
    }
    x.putImageData(d, 0, 0);
    return c;
  }
  function ticketCanvas(im, W, H) {
    // 1. Où est le papier ? (petite image de 300 px)
    const ks = Math.min(1, 300 / Math.max(W, H)), sw = Math.max(1, Math.round(W * ks)), sh = Math.max(1, Math.round(H * ks));
    const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
    const sx = sc.getContext('2d', { willReadFrequently: true }); sx.drawImage(im, 0, 0, sw, sh);
    const crop = AP.ocrCrop(grayOf(sx.getImageData(0, 0, sw, sh).data, sw * sh), sw, sh) || { x: 0, y: 0, w: 1, h: 1 };
    // 2. Le ticket seul, à la bonne taille, depuis la photo en pleine résolution.
    const rx = crop.x * W, ry = crop.y * H, rw = crop.w * W, rh = crop.h * H, k = AP.ocrScale(rw, rh);
    const w = Math.max(1, Math.round(rw * k)), h = Math.max(1, Math.round(rh * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(im, rx, ry, rw, rh, 0, 0, w, h);
    // 3. Ombres retirées, contraste, texte redressé.
    const d = x.getImageData(0, 0, w, h);
    let g = AP.ocrClean(grayOf(d.data, w * h), w, h);
    const skew = AP.ocrSkew(g, w, h);
    if (Math.abs(skew) >= 0.5) g = AP.ocrRotate(g, w, h, -skew);
    const p = d.data;
    for (let i = 0; i < w * h; i++) { p[4 * i] = p[4 * i + 1] = p[4 * i + 2] = g[i]; p[4 * i + 3] = 255; }
    x.putImageData(d, 0, 0);
    return c;
  }
  // Ticket : texte en un seul bloc (mode 6), colonnes produit et prix gardées sur la même ligne.
  async function recognize(canvas, ticket = false) {
    await loadTess();
    const local = window.AP_PREVIEW === true;
    let w;
    try { w = await Tesseract.createWorker('fra', 1, await workerOptions(local)); }
    catch (e) {
      if (local) throw e;
      w = await Tesseract.createWorker('fra', 1, await workerOptions(true)); // CDN bloqué : modèle embarqué
    }
    try {
      if (ticket) await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1', user_defined_dpi: '300' });
      const r = await w.recognize(canvas); return (r && r.data && r.data.text) || '';
    }
    finally { try { await w.terminate(); } catch (e) { /* déjà arrêté */ } }
  }
  async function readTicketImage(file) {
    if (S.tkBusy || S.lotBusy) { toast('Lecture déjà en cours…'); return; }
    S.tkBusy = true;
    // Plusieurs photos d'un même ticket en moins de 5 minutes : les produits s'ajoutent.
    const append = S.tkShot && Date.now() - S.tkShot < 5 * 60000 && $('#tkText').value.trim();
    if (!append) newTicket(true);
    $('#tkPaper').hidden = true; $('#tkScan').hidden = false; progress('Préparation de la photo…', 0.03);
    try {
      const canvas = await prepImage(file, true, true);
      progress('Lecture du ticket…', 0.1);
      const text = await recognize(canvas, true);
      const p = Quotidien.applyLearn(AP.ticketParse(text)); // corrections apprises de l'enseigne (1.22.0)
      S.tkShot = Date.now();
      if (!p.lines.length) {
        progress('Aucun produit lisible sur cette photo.', 1);
        toast('Aucun produit lisible. Reprenez la photo bien à plat, sans reflet, ou tapez les produits.');
        return;
      }
      fillForm(p, append);
      progress(p.lines.length + ' ligne' + (p.lines.length > 1 ? 's' : '') + ' lue' + (p.lines.length > 1 ? 's' : '') + '. Comparaison avec les rappels…', 1);
      await analyzeTicket();
      $('#tkProg').hidden = true;
    } catch (e) {
      console.warn('OCR', e);
      progress('Lecture automatique indisponible ici.', 0);
      toast('Lecture du ticket impossible pour le moment. Tapez ou collez les produits dans la liste.');
      $('#tkText').focus();
    } finally {
      S.tkBusy = false; $('#tkScan').hidden = true;
    }
  }
  function fillForm(p, append) {
    const ta = $('#tkText');
    const have = append ? ta.value.split('\n').map((s) => s.trim()).filter(Boolean) : [];
    p.lines.forEach((l) => { if (have.indexOf(l) < 0) have.push(l); });
    ta.value = have.join('\n');
    if (p.store && (!append || !$('#tkStore').value)) $('#tkStore').value = p.store;
    if (p.date && !append) $('#tkDate').value = p.date;
  }
  function newTicket(keepImage) {
    S.tkCur = null; S.tkShot = 0; Quotidien.resetTicket(); $('#tkWho').value = '';
    $('#tkText').value = ''; $('#tkRes').innerHTML = '';
    $('#tkStore').value = (S.prefs.store && S.prefs.store.key && AP.ENSEIGNES.some((e) => e[0] === S.prefs.store.key)) ? S.prefs.store.key : '';
    $('#tkDate').value = isoLocal(new Date());
    if (!keepImage) { $('#tkImg').hidden = true; $('#tkProg').hidden = true; $('#tkPaper').hidden = false; }
  }
  // Rappels publiés depuis 60 jours avant l'achat (jusqu'à 500).
  async function recallsSince(iso) {
    const buy = AP.isoDay(iso) || new Date();
    const from = new Date(buy.getTime() - AP.TICKET_BEFORE * 86400000);
    const keep = (r) => { const d = AP.parseDate(r.date); return !d || d >= from; };
    if (S.mode === 'demo') return { recs: S.demo.filter(keep), partial: false };
    if (S.mode === 'live' && S.schema) {
      const f = S.schema.map.date, typ = f && S.schema.types[f];
      const where = f && /date/.test(typ || '') ? f + " >= date'" + isoLocal(from) + "'" : '';
      let all = [];
      try {
        for (let off = 0; off < 500; off += 100) {
          let j;
          try { j = await AP.query(S.schema, { where: where, limit: 100, offset: off }); }
          catch (e) { if (!where || off) throw e; j = await AP.query(S.schema, { limit: 100, offset: off }); }
          const rs = (j.results || []).map((x) => AP.toRecall(x, S.schema));
          all = all.concat(rs);
          if (rs.length < 100 || rs.some((r) => !keep(r))) break;
        }
        all = AP.dedupe(all).filter(keep); all.forEach(reg);
        return { recs: all, partial: false };
      } catch (e) { /* repli sur les rappels enregistrés */ }
    }
    return { recs: ((S.latest && S.latest.items) || []).filter(keep), partial: true };
  }
  async function analyzeTicket() {
    const lines = $('#tkText').value.split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => AP.ticketTokens(s).length).slice(0, 80);
    const box = $('#tkRes');
    if (!lines.length) {
      box.innerHTML = resBox('warn', 'i-alert', 'Aucun produit à comparer', 'Photographiez le ticket, ou tapez un produit par ligne (ex. « STEAK HACHE 5% »).');
      return;
    }
    const prev = S.tickets.find((t) => t.id === S.tkCur);
    const t = { id: S.tkCur || 'tk' + Date.now(), at: prev ? prev.at : Date.now(), date: $('#tkDate').value || isoLocal(new Date()),
      store: $('#tkStore').value, lines: lines, dismissed: prev ? prev.dismissed || [] : [], hits: [], who: $('#tkWho').value || '' };
    const alt = Quotidien.learnTicket(t.store, lines);
    const alts = (alt || []).concat((prev && prev.alt) || []); // texte lu, gardé pour la comparaison
    if (alts.length) t.alt = alts.slice(0, 80);
    if (prev && prev.stocked) t.stocked = prev.stocked;
    S.tkCur = t.id;
    box.innerHTML = '<div class="skel"></div>';
    // 1.19.0 : code-barres probable de chaque ligne (catalogue Open Food Facts), comparé aux codes des fiches.
    const cat = S.offcat || await loadCatalogue(false);
    t.codes = cat ? AP.ticketCodes(lines, cat) : [];
    const got = await recallsSince(t.date);
    const hits = AP.ticketMatches(t, got.recs);
    t.hits = hits.map((h) => h.r.id); t.checked = Date.now();
    S.tickets = [t].concat(S.tickets.filter((x) => x.id !== t.id)).slice(0, 20);
    kv.set('tickets', S.tickets);
    veilleSync(); // 1.19.0 : codes des produits reconnus confiés à la veille Android
    box.innerHTML = ticketResult(t, hits, got);
    renderTickets();
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function ticketResult(t, hits, got) {
    const keys = AP.storeKeys(S.prefs);
    const from = new Date((AP.isoDay(t.date) || new Date()).getTime() - AP.TICKET_BEFORE * 86400000);
    const summary = '<details class="tk-lines"><summary>' + t.lines.length + ' produit' + (t.lines.length > 1 ? 's' : '') + ' · ' +
      esc(tkLabel(t.store)) + ' · achat du ' + esc(fmtDate(t.date)) +
      (t.codes && t.codes.length ? ' · ' + t.codes.length + ' reconnu' + (t.codes.length > 1 ? 's' : '') : '') + '</summary><ul>' +
      t.lines.map((l) => { const c = (t.codes || []).find((x) => x.line === l); return '<li>' + esc(l) + (c ? ' <span class="muted">→ ' + esc(c.name) + '</span>' : '') + '</li>'; }).join('') + '</ul>' +
      (t.codes && t.codes.length ? '<p class="fine">Produits reconnus d’après le catalogue Open Food Facts (ODbL) : code-barres probable, comparé aux fiches de rappel.</p>' : '') + '</details>' +
      '<button class="btn ghost wide" type="button" data-q="ticket" data-qid="' + esc(t.id) + '">Ranger ces achats au frigo et au placard</button>';
    const watch = '<p class="tk-watch">Ticket surveillé jusqu’au ' + esc(fmtDate(isoLocal(AP.ticketUntil(t)))) +
      (S.prefs.alertTickets !== false ? ' : vous serez alerté si un nouveau rappel semble concerner ces achats.' : ' (alertes de tickets désactivées dans Réglages).') + '</p>';
    const part = got.partial ? '<p class="muted">Hors ligne : comparaison limitée aux ' + got.recs.length + ' derniers rappels enregistrés. Relancez une fois connecté.</p>' : '';
    const demo = S.mode === 'demo' ? '<p class="muted">Aperçu : comparaison avec les rappels d’exemple, fictifs.</p>' : '';
    if (!hits.length) {
      return resBox('none', 'i-check', 'Aucun rappel trouvé pour ce ticket', 'Comparé à ' + got.recs.length + ' rappel' + (got.recs.length > 1 ? 's' : '') + ' publiés depuis le ' + esc(fmtDate(isoLocal(from))),
        demo + part + '<p>Aucune fiche ne ressemble aux produits lus. Cela ne garantit pas qu’ils sont sans danger : un produit mal lu ou très abrégé peut échapper à la comparaison.</p>' + summary + watch);
    }
    return resBox('bad', 'i-alert', hits.length === 1 ? 'Un rappel pourrait concerner vos achats' : hits.length + ' rappels pourraient concerner vos achats',
      'Vérifiez le lot et la date limite sur l’emballage',
      demo + part + '<p>Un ticket ne donne ni lot ni date limite (et le code-barres n’est qu’une déduction) : comparez chaque fiche avec le produit que vous avez chez vous.</p>' +
      hits.map((h) => '<div class="tm" data-tm="' + esc(h.r.id) + '"><p class="tm-line">Sur votre ticket : <b>' + esc(h.line) + '</b>' +
        (h.via === 'code' ? '<br><span class="muted">Produit probable : ' + esc(h.cname || '') + ' · code-barres ' + esc(h.code) + ', présent dans la fiche</span>' : '') + '</p>' + card(h.r, keys) +
        '<div class="tm-foot"><span class="badge ' + (h.level === 'forte' ? 'fill' : 'red') + '">Correspondance ' + h.level +
        (h.store === 2 ? ' · vendu chez ' + esc(tkLabel(t.store)) : '') + '</span>' +
        '<button class="btn sm primary" type="button" data-lot="' + esc(h.r.id) + '">Vérifier mon lot</button>' +
        '<button class="btn sm ghost" type="button" data-tk-dismiss="' + esc(h.r.id) + '" data-tk="' + esc(t.id) + '">Ce n’est pas mon produit</button></div></div>').join('') +
      summary + watch);
  }
  function renderTickets() {
    const box = $('#tickets'); if (!box) return;
    box.innerHTML = S.tickets.length ? S.tickets.map((t) => {
      const n = (t.hits || []).length;
      return '<div class="prod' + (n ? ' bad' : '') + '"><div><b>' + esc(tkLabel(t.store)) + ' · ' + esc(fmtDate(t.date)) + esc(AP.whoName(S.prefs, t.who) ? ' · pour ' + AP.whoName(S.prefs, t.who) : '') + '</b>' +
        '<small>' + t.lines.length + ' produit' + (t.lines.length > 1 ? 's' : '') + ' · surveillé jusqu’au ' + esc(fmtDate(isoLocal(AP.ticketUntil(t)))) + '</small>' +
        '<small>' + (n ? n + ' rappel' + (n > 1 ? 's' : '') + ' possible' + (n > 1 ? 's' : '') + ' à vérifier' : 'Aucun rappel trouvé' + (t.checked ? ' · vérifié ' + esc(fmtAgo(t.checked)) : '')) + '</small></div>' +
        '<div class="acts"><button class="iconbtn" type="button" data-tk-open="' + esc(t.id) + '" aria-label="Revoir et revérifier ce ticket"><svg class="ico"><use href="#i-search"/></svg></button>' +
        '<button class="iconbtn" type="button" data-tk-del="' + esc(t.id) + '" aria-label="Supprimer ce ticket"><svg class="ico"><use href="#i-x"/></svg></button></div></div>';
    }).join('') : '<p class="muted">Les tickets vérifiés apparaîtront ici et seront surveillés pendant 90 jours.</p>';
  }
  function openTicket(id) {
    const t = S.tickets.find((x) => x.id === id); if (!t) return;
    newTicket(false);
    S.tkCur = t.id; $('#tkText').value = t.lines.join('\n'); $('#tkStore').value = t.store || ''; $('#tkDate').value = t.date; $('#tkWho').value = AP.whoName(S.prefs, t.who) ? t.who : '';
    if (location.hash !== '#ticket') location.hash = 'ticket';
    analyzeTicket();
  }
  function demoTicket() {
    const d = new Date(); d.setDate(d.getDate() - 2);
    const dd = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
    return ['CARREFOUR MARKET', '12 AV DE LA REPUBLIQUE', '75011 PARIS', 'TEL 01 23 45 67 89',
      'FROM FRAIS HERBES 150G      1,89', 'BAGUETTE TRADITION         1,10', 'STEAK HACHE 5%MG 2X125G    4,35',
      'LAIT DEMI ECR 1L           1,05', 'POMMES GOLDEN 1KG          2,49', 'CHIPS PAPRIKA 125G         1,90',
      '2 X 0,95', 'YAOURT NAT X4              1,90', 'REMISE FIDELITE           -0,50',
      'TOTAL                     14,18', 'CB SANS CONTACT           14,18', dd + ' 18:42  CAISSE 004', 'MERCI DE VOTRE VISITE'].join('\n');
  }
  function initTicket() {
    $('#tkStore').innerHTML = '<option value="">Je ne sais pas</option>' + AP.ENSEIGNES.map((e) => '<option value="' + esc(e[0]) + '">' + esc(e[1]) + '</option>').join('');
    newTicket(false); renderTickets();
  }
  /* ---------- Portefeuille de cartes de fidélité ----------
     Cartes rangées sur le téléphone (clé « cards »), présentées en caisse : code régénéré sans réseau (JsBarcode,
     qrcode-generator), luminosité au maximum dans l'APK, numéro en clair. Sous la carte, jamais devant le code :
     rappels en cours de l'enseigne (AP.cardBanner), rappels vendus partout signalés. Numéros jamais envoyés. */
  const JSB = { EAN13: 'EAN13', EAN8: 'EAN8', UPC: 'UPC', CODE128: 'CODE128', CODE39: 'CODE39' };
  let cardEdit = null, cardColor = AP.CARD_COLORS[0], cardOpen = null, wakeLock = null;
  const tail = (n) => (String(n).length > 4 ? '•••• ' + String(n).slice(-4) : String(n));
  async function saveCards() {
    await kv.set('cards', S.cards);
    S.prefs.cardKeys = AP.cardKeys(S.cards); // enseignes seules, sans numéro (tri des rappels, veille)
    saveP(); renderCards(); renderStoreBar(); renderStoreCard(); renderList();
  }
  function renderCards() {
    const n = S.cards.length;
    $('#sumCards').textContent = n ? n + ' carte' + (n > 1 ? 's' : '') + ' · à présenter en caisse' : 'Rangez vos cartes pour les présenter en caisse';
    $('#cardList').innerHTML = S.cards.map((c) => {
      const b = AP.cardBanner(c, liveLatest());
      return '<button class="fcard" type="button" data-card="' + esc(c.id) + '" style="background:' + esc(c.color) + '">' +
        (b.state === 'count' ? '<span class="badge" aria-label="' + b.count + ' rappels en cours">' + b.count + '</span>' : '') +
        '<b>' + esc(c.name) + '</b><small>' + esc(tail(c.number)) + '</small></button>';
    }).join('');
    $('#cardWipe').hidden = !n;
    $('#cardsInStores').checked = S.prefs.cardsInStores !== false;
  }
  function cardFor(key) { return key ? S.cards.find((c) => c.key === key) : null; }
  // Écran Magasin : magasin reconnu (ou choisi) dont j'ai la carte → bouton pour la montrer.
  function renderStoreCard() {
    const box = $('#storeCard'); if (!box) return;
    const h = AP.hereStore(S.prefs), s = S.prefs.store, c = cardFor(h && h.key) || cardFor(s && s.key);
    box.innerHTML = c ? '<button class="btn ghost wide storecard" type="button" data-card="' + esc(c.id) + '"><svg class="ico"><use href="#i-card"/></svg><span>Montrer ma carte ' + esc(c.name) + '</span></button>' : '';
  }
  function openCardForm(card) {
    cardEdit = card || null;
    $('#cfTitle').textContent = card ? 'Modifier la carte' : 'Nouvelle carte';
    $('#cfKey').innerHTML = '<option value="">Choisir l’enseigne…</option>' + AP.ENSEIGNES.map((e) => '<option value="' + esc(e[0]) + '">' + esc(e[1]) + '</option>').join('') + '<option value="autre">Autre enseigne…</option>';
    $('#cfKey').value = card ? (card.key || 'autre') : '';
    $('#cfName').hidden = !(card && !card.key); $('#cfName').value = card && !card.key ? card.name : '';
    $('#cfNumber').value = card ? card.number : ''; $('#cfFormat').value = card ? card.format : '';
    cardColor = card ? card.color : AP.CARD_COLORS[S.cards.length % AP.CARD_COLORS.length];
    renderSwatches();
    $('#cfErr').hidden = true; $('#cardForm').hidden = false; $('#cardAdd').hidden = true;
    $('#sectCards').open = true;
    $('#cardForm').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function closeCardForm() { $('#cardForm').hidden = true; $('#cardAdd').hidden = false; cardEdit = null; }
  function renderSwatches() {
    $('#cfColors').innerHTML = AP.CARD_COLORS.map((c, i) => '<button class="chip swatch" type="button" data-color="' + c + '" aria-pressed="' + (c === cardColor) + '" aria-label="Couleur ' + (i + 1) + '" style="background:' + c + '"></button>').join('');
  }
  async function submitCardForm(e) {
    e.preventDefault();
    const key = $('#cfKey').value;
    const c = AP.makeCard({ id: cardEdit && cardEdit.id, added: cardEdit && cardEdit.added, key: key === 'autre' ? '' : key,
      name: key === 'autre' ? $('#cfName').value : (key ? AP.enseigneLabel(key) : $('#cfName').value),
      number: $('#cfNumber').value, format: $('#cfFormat').value, color: cardColor });
    if (c.error) { $('#cfErr').textContent = c.error; $('#cfErr').hidden = false; return; }
    const r = AP.putCard(S.cards, c);
    if (r.error) { $('#cfErr').textContent = r.error; $('#cfErr').hidden = false; return; }
    S.cards = r.cards; await saveCards(); closeCardForm();
    toast('Carte ' + c.name + ' enregistrée.');
  }
  // Code de la carte lu sur une photo (tous les formats de cartes).
  async function scanCardImage(file) {
    if (!lib()) { toast('Module de lecture indisponible : saisissez le numéro.'); return; }
    const F = lib().Html5QrcodeSupportedFormats;
    try {
      const r = new (lib().Html5Qrcode)('reader-file', { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.CODE_93, F.QR_CODE, F.PDF_417, F.ITF], verbose: false });
      const res = await r.scanFileV2(file, false);
      try { r.clear(); } catch (e) { /* rien */ }
      $('#cfNumber').value = res.decodedText;
      const f = AP.cardFormatOf(res.result && res.result.format && res.result.format.formatName);
      $('#cfFormat').value = f && AP.cardFormatFits(f, res.decodedText) ? f : '';
      toast('Code lu : vérifiez le numéro puis enregistrez.');
    } catch (e) { toast('Aucun code lisible sur la photo. Rapprochez-vous, évitez les reflets, ou saisissez le numéro.'); }
  }
  async function photoCard() {
    if (SYS && SYS.captureTicket) {
      try { const r = await SYS.captureTicket(); const blob = await (await fetch(r.dataUrl)).blob(); scanCardImage(new File([blob], 'carte.jpg', { type: 'image/jpeg' })); }
      catch (e) { if (!e || e.code !== 'CANCEL') toast(e && e.code === 'DENIED' ? 'Appareil photo refusé : autorisez-le pour Alerte Panier dans les réglages Android.' : 'Photo impossible : ' + errMsg(e)); }
      return;
    }
    $('#cfPhoto').click();
  }
  function drawCardCode(c) {
    const box = $('#cvCode');
    box.innerHTML = '';
    try {
      if (JSB[c.format] && window.JsBarcode && AP.cardFormatFits(c.format, c.number)) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        box.appendChild(svg);
        window.JsBarcode(svg, c.number, { format: JSB[c.format], displayValue: false, width: 3, height: 120, margin: 14, background: '#ffffff', lineColor: '#000000' });
        svg.removeAttribute('height'); svg.style.width = '100%';
        return;
      }
      if (c.format === 'QR' && window.qrcode) {
        const q = window.qrcode(0, 'M'); q.addData(c.number); q.make();
        box.innerHTML = q.createSvgTag({ cellSize: 8, margin: 4, scalable: true });
        const s = box.querySelector('svg'); if (s) { s.style.width = 'min(78vw, 320px)'; s.style.height = 'auto'; }
        return;
      }
    } catch (e) { /* format non dessinable : numéro seul */ }
    box.innerHTML = '<p class="muted">Ce type de code ne peut pas être redessiné à l’écran. Donnez le numéro ci-dessous au caissier.</p>';
  }
  function bannerHtml(c) {
    const b = AP.cardBanner(c, liveLatest());
    const src = b.at ? '<br><small>Rappels au ' + esc(new Date(b.at).toLocaleDateString('fr-FR')) + ' · Source : RappelConso</small>' : '';
    const broad = b.broad ? '<br>Et ' + b.broad + ' rappel' + (b.broad > 1 ? 's' : '') + ' vendu' + (b.broad > 1 ? 's' : '') + ' partout ou sans magasin précisé, à vérifier aussi.' : '';
    const go = '<br><button class="btn sm primary" type="button" id="cvGo">Voir les rappels</button>';
    if (b.state === 'nodata') return { cls: '', html: 'Liste des rappels pas encore chargée : connectez-vous pour la mettre à jour.' };
    if (b.state === 'stale') return { cls: '', html: 'Liste des rappels à mettre à jour (plus de 30 jours) : ouvrez Alerte Panier avec une connexion.' + src };
    if (b.state === 'count') return { cls: 'cv-alert', html: '<b>' + b.count + ' rappel' + (b.count > 1 ? 's' : '') + ' en cours ' + (b.count > 1 ? 'citent ' : 'cite ') + esc(b.label) + '</b> : ' +
      esc(b.items.map((r) => r.title).join(' ; ')) + (b.count > b.items.length ? '…' : '.') + broad + go + src };
    if (!b.known) return { cls: '', html: 'Cette enseigne n’est pas reconnue dans les fiches de rappel : consultez la liste complète.' + broad + go + src };
    return { cls: '', html: 'Aucun rappel en cours ne cite ' + esc(b.label) + '.' + broad + (b.broad ? go : '') + src };
  }
  async function openCard(id) {
    const c = S.cards.find((x) => x.id === id); if (!c) return;
    cardOpen = c;
    $('#cvName').textContent = c.name; $('.cv-head').style.background = c.color;
    $('#cvNum').textContent = c.number.length <= 24 ? c.number.replace(/(.{4})(?=.)/g, '$1 ') : c.number;
    const bn = bannerHtml(c), bx = $('#cvBanner');
    bx.className = 'cv-banner ' + bn.cls; bx.innerHTML = bn.html;
    const go = $('#cvGo');
    if (go) go.onclick = () => {
      closeCard();
      if (c.key && AP.storeKeys(S.prefs).indexOf(c.key) < 0) { S.prefs.store = { name: c.name, key: c.key, addr: '' }; storesChanged(); }
      if (S.zone && S.zone !== 'fr') setZone('fr');
      location.hash = 'rappels'; window.scrollTo(0, 0);
    };
    $('#cardView').hidden = false;
    drawCardCode(c);
    history.pushState({ lotcheckCard: 1 }, '');
    // Lecture par la caisse : luminosité au maximum et écran allumé (APK), écran allumé (navigateur).
    if (SYS && SYS.screen) SYS.screen({ bright: true }).catch(() => {});
    else if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { wakeLock = w; }).catch(() => {});
  }
  function closeCard(fromBack) {
    if ($('#cardView').hidden) return;
    $('#cardView').hidden = true; cardOpen = null;
    if (SYS && SYS.screen) SYS.screen({ bright: false }).catch(() => {});
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    if (!fromBack && history.state && history.state.lotcheckCard) history.back();
  }
  let wipeArmed = 0, delArmed = 0;
  function bindCards() {
    $('#cardAdd').addEventListener('click', () => openCardForm(null));
    $('#cfCancel').addEventListener('click', closeCardForm);
    $('#cardForm').addEventListener('submit', submitCardForm);
    $('#cfKey').addEventListener('change', (e) => { $('#cfName').hidden = e.target.value !== 'autre'; if (e.target.value === 'autre') $('#cfName').focus(); });
    $('#cfColors').addEventListener('click', (e) => { const b = e.target.closest('[data-color]'); if (b) { cardColor = b.dataset.color; renderSwatches(); } });
    $('#cfScan').addEventListener('click', photoCard);
    $('#cfPhoto').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) scanCardImage(f); });
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-card]'); if (b) openCard(b.dataset.card); });
    $('#cvClose').addEventListener('click', () => closeCard());
    window.addEventListener('popstate', () => closeCard(true));
    $('#cvEdit').addEventListener('click', () => { const c = cardOpen; closeCard(); location.hash = 'cartes'; setTimeout(() => openCardForm(c), 200); });
    $('#cvDel').addEventListener('click', async () => {
      const b = $('#cvDel');
      if (Date.now() - delArmed > 4000) { delArmed = Date.now(); b.textContent = 'Confirmer la suppression'; setTimeout(() => { b.textContent = 'Supprimer'; }, 4000); return; }
      const c = cardOpen; S.cards = S.cards.filter((x) => x.id !== c.id); closeCard(); await saveCards(); toast('Carte ' + c.name + ' supprimée.');
    });
    $('#cardsInStores').addEventListener('change', (e) => { S.prefs.cardsInStores = e.target.checked; saveP(); renderStoreBar(); renderList(); });
    $('#cardExport').addEventListener('click', async () => {
      if (!S.cards.length) { toast('Aucune carte à exporter.'); return; }
      const text = AP.cardsExport(S.cards);
      try {
        if (SYS && SYS.share) { await SYS.share({ title: 'Mes cartes Alerte Panier', text }); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = 'cartes-lotcheck.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } catch (e) { toast('Export impossible : ' + errMsg(e)); }
    });
    $('#cardImport').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      const r = AP.cardsImport(await f.text(), S.cards);
      if (r.error) { toast(r.error); return; }
      S.cards = r.cards; await saveCards();
      toast(r.added + ' carte' + (r.added > 1 ? 's' : '') + ' importée' + (r.added > 1 ? 's' : '') + (r.skipped ? ', ' + r.skipped + ' ignorée' + (r.skipped > 1 ? 's' : '') : '') + '.');
    });
    $('#cardWipe').addEventListener('click', async () => {
      const b = $('#cardWipe');
      if (Date.now() - wipeArmed > 4000) { wipeArmed = Date.now(); b.textContent = 'Toucher encore pour tout supprimer'; setTimeout(() => { b.textContent = 'Supprimer toutes les cartes'; }, 4000); return; }
      S.cards = []; await saveCards(); toast('Toutes les cartes ont été supprimées.');
    });
  }

  /* ---------- Raccourcis : widgets et icône (APK) ---------- */
  // Photo du ticket avec l'appareil photo d'Android (plus fiable que le sélecteur de fichiers, possible sans toucher l'écran).
  async function captureTicket() {
    if (!SYS || !SYS.captureTicket) { toast('Touchez « Photographier » pour prendre le ticket en photo.'); return; }
    try {
      const r = await SYS.captureTicket();
      const blob = await (await fetch(r.dataUrl)).blob();
      readTicketImage(new File([blob], 'ticket.jpg', { type: 'image/jpeg' }));
    } catch (e) {
      const c = e && e.code;
      if (c === 'CANCEL') return;
      toast(c === 'DENIED' ? 'Appareil photo refusé : autorisez-le pour Alerte Panier dans les réglages Android.'
        : c === 'NOCAM' ? 'Aucune application d’appareil photo : choisissez une image du ticket.' : 'Photo impossible : ' + errMsg(e));
    }
  }
  function runAction(a) {
    if (a === 'ticket') { location.hash = 'ticket'; captureTicket(); }
    else if (a === 'scanner') { location.hash = 'scanner'; setTimeout(() => { if (!camOn) toggleCam(); }, 400); }
  }
  function initActions() {
    if (!SYS || !SYS.takeAction) return;
    const take = () => SYS.takeAction().then((r) => { if (r && r.action) runAction(r.action); }).catch(() => {});
    if (SYS.addListener) SYS.addListener('action', take);
    take();
  }
  function bindTicket() {
    // Dans l'APK, « Photographier » ouvre l'appareil photo d'Android (le fichier reste possible avec « Choisir une image »).
    const camLbl = document.querySelector('label[for="tkCam"]');
    if (camLbl && SYS && SYS.captureTicket) camLbl.addEventListener('click', (e) => { e.preventDefault(); captureTicket(); });
    ['#tkCam', '#tkFile'].forEach((s) => $(s).addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) readTicketImage(f); }));
    $('#tkForm').addEventListener('submit', (e) => { e.preventDefault(); $('#tkText').blur(); analyzeTicket(); });
    $('#tkNew').addEventListener('click', () => { newTicket(false); $('#tkText').focus(); });
    $('#tkDemo').addEventListener('click', () => {
      newTicket(false);
      const p = AP.ticketParse(demoTicket());
      fillForm(p, false);
      toast('Ticket d’exemple lu : ' + p.lines.length + ' produits, ' + tkLabel(p.store) + '.');
      analyzeTicket();
    });
  }
  function ticketClick(e) {
    const t = e.target.closest('[data-tk-dismiss],[data-tk-open],[data-tk-del]');
    if (!t) return false;
    const d = t.dataset;
    if (d.tkDismiss) {
      const tk = S.tickets.find((x) => x.id === d.tk);
      if (tk) {
        tk.dismissed = (tk.dismissed || []).concat(d.tkDismiss);
        tk.hits = (tk.hits || []).filter((id) => id !== d.tkDismiss);
        kv.set('tickets', S.tickets); renderTickets();
      }
      const el = t.closest('.tm'); if (el) el.remove();
      toast('Noté : ce rappel ne sera plus rapproché de ce ticket.');
    } else if (d.tkOpen) openTicket(d.tkOpen);
    else if (d.tkDel) {
      S.tickets = S.tickets.filter((x) => x.id !== d.tkDel); kv.set('tickets', S.tickets);
      if (S.tkCur === d.tkDel) newTicket(false);
      renderTickets(); toast('Ticket supprimé.');
    }
    return true;
  }

  /* ---------- Mes produits ---------- */
  function addHistory(code) {
    const k = AP.stripZ(code), prev = S.history.find((h) => AP.stripZ(h.code) === k);
    S.history = AP.addScan(S.history, code, S.prefs);
    kv.set('history', S.history); renderProducts();
    if (!prev || !AP.recentScans([prev], S.prefs).length) veilleSync();
  }
  function follow(code, name) {
    const k = AP.stripZ(code);
    if (S.products.some((p) => AP.stripZ(p.code) === k)) { toast('Ce produit est déjà suivi.'); return; }
    const lc = S.lastLot && AP.stripZ(S.lastLot.code) === k ? S.lastLot : null;
    S.products.unshift({ code: code, name: name || nameOf(code), added: Date.now(), status: '', checked: 0, lotCheck: lc, who: ($('#followWho') && $('#code').value === code && $('#followWho').value) || '' });
    kv.set('products', S.products); renderProducts(); veilleSync();
    toast('Produit suivi : vous serez alerté s’il est rappelé.');
    $$('[data-follow-code="' + code + '"]').forEach((b) => { b.disabled = true; b.textContent = 'Produit déjà suivi'; b.className = 'btn ghost wide'; });
  }
  function setStatus(code, st) {
    const k = AP.stripZ(code);
    S.products.forEach((p) => { if (AP.stripZ(p.code) === k) { p.status = st; p.checked = Date.now(); } });
    kv.set('products', S.products); renderProducts();
  }
  function statusOf(p) {
    const items = (S.latest && S.latest.items) || [];
    if (items.some((r) => AP.matchesProducts(r, new Set([AP.stripZ(p.code)])))) return 'rappel';
    return p.status;
  }
  function renderProducts() {
    watchC = null;
    const followed = new Set(S.products.map((p) => AP.stripZ(p.code)));
    const items = (S.latest && S.latest.items) || [], keys = AP.storeKeys(S.prefs);
    $('#products').innerHTML = S.products.length ? S.products.map((p, i) => {
      const st = statusOf(p);
      // Piste par le code article ou le nom (rappels en cours chargés), si aucun rappel ne porte ce code.
      let soft = null;
      if (st !== 'rappel' && i < 100) {
        const w1 = AP.watchSets([p], [], {});
        items.some((r) => { if (r.ended) return false; const h = AP.productHit(r, w1, keys); if (h && h.why !== 'produit') soft = { h, r }; return !!soft; });
      }
      const lc = st === 'rappel' && p.lotCheck ? p.lotCheck : null;
      const LV = { concerne: 'concerné par le rappel', probable: 'peut-être concerné', absent: 'absent de la fiche de rappel', sanslot: 'fiche sans lot précis : concerné' };
      const txt = lc && LV[lc.verdict] ? 'Rappel pour ce code-barres · votre lot ' + (lc.lot || lc.date) + ' : ' + LV[lc.verdict] +
          (lc.auto ? ' (fiche mise à jour, revérifié ' + fmtAgo(lc.at) + ')' : '')
        : st === 'rappel' ? 'Rappel trouvé : touchez Vérifier, puis vérifiez votre lot'
        : st === 'ok' ? 'Aucun rappel officiel connu · vérifié ' + fmtAgo(p.checked) : 'Pas encore vérifié';
      const eu = S.eu ? AP.euByCode(S.eu, p.code) : [], world = S.monde ? AP.mondeByCode(S.monde, p.code) : [];
      return '<div class="prod' + ((st === 'rappel' && !(lc && lc.verdict === 'absent')) || eu.length || world.length ? ' bad' : '') + '"><div><b>' + esc(p.name || 'Produit sans nom') + '</b><small class="code">' + esc(p.code) + '</small><small>' + esc(txt) + '</small>' +
        (AP.proches(S.prefs).length ? '<select class="prod-who" data-prod-who="' + esc(p.code) + '" aria-label="Pour qui est ' + esc(p.name || 'ce produit') + ' ?">' + Quotidien.whoOptions(p.who).replace('>Moi<', '>Pour moi<') + '</select>' : '') +
        (eu.length ? '<small><button class="linkbtn" type="button" data-id="' + esc(AP.euRoute(eu[0].id)) + '">Signalé dangereux dans l’UE (' + esc(eu[0].nc || 'Safety Gate') + ') : voir l’alerte</button></small>' : '') +
        (world.length ? '<small><button class="linkbtn" type="button" data-id="' + esc(AP.mondeRoute(world[0].id)) + '">Rappelé ' + esc(PAYS_DE[world[0].pays] || 'à l’étranger') + ' : voir le rappel</button></small>' : '') +
        (soft ? '<small><button class="linkbtn" type="button" data-id="' + esc(soft.r.id) + '">' + (soft.h.why === 'variable' ? 'Rappel possible (même code article)' : 'Rappel possible au nom proche') + ' : ' + esc(soft.r.title) + '</button></small>' : '') + '</div>' +
        '<div class="acts">' + (AP.barcodeDigits(p.code) ? '<button class="iconbtn ean-btn" type="button" data-ean="' + esc(AP.barcodeDigits(p.code)) + '" data-ean-t="' + esc(p.name || '') + '" aria-label="Afficher le code-barres"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M3 5v14M6 5v14M8 5v14M11 5v14M14 5v14M16 5v14M19 5v14M21 5v14" stroke="currentColor" stroke-width="1.6"/></svg></button>' : '') +
        '<button class="iconbtn" type="button" data-check="' + esc(p.code) + '" aria-label="Vérifier ce produit"><svg class="ico"><use href="#i-search"/></svg></button>' +
        '<button class="iconbtn" type="button" data-del="' + esc(p.code) + '" aria-label="Ne plus suivre"><svg class="ico"><use href="#i-x"/></svg></button></div></div>';
    }).join('') : '<div class="empty"><p>Aucun produit suivi. Scannez un produit puis touchez « Suivre ce produit » : vous serez alerté s’il est rappelé plus tard.</p>' +
      '<a class="btn primary" href="#scanner"><svg class="ico"><use href="#i-scan"/></svg><span>Scanner un produit</span></a></div>';
    $('#checkAll').hidden = !S.products.length;
    const days = AP.scanDays(S.prefs);
    $('#scanInfo').textContent = days ? 'Surveillés ' + days + ' jours : vous serez prévenu si l’un d’eux est rappelé ensuite, même sans le suivre.' : 'Scans récents non surveillés (Réglages → Alertes).';
    renderNames(); Quotidien.renderStock(); Quotidien.renderProches();
    $('#history').innerHTML = S.history.length ? S.history.slice(0, AP.SHOW_HISTORY).map((h) =>
      '<div class="prod"><div><b>' + esc(h.name || 'Produit scanné') + '</b><small class="code">' + esc(h.code) + '</small><small>' + esc(fmtAgo(h.at)) + '</small></div>' +
      '<div class="acts"><button class="iconbtn" type="button" data-check="' + esc(h.code) + '" aria-label="Vérifier à nouveau"><svg class="ico"><use href="#i-search"/></svg></button>' +
      (followed.has(AP.stripZ(h.code)) ? '' : '<button class="btn sm ghost" type="button" data-follow-code="' + esc(h.code) + '">Suivre</button>') + '</div></div>'
    ).join('') : '<p class="muted">Vos scans récents apparaîtront ici.</p>';
  }
  /* ---------- Produits sans code-barres (1.14.0) ----------
     Vrac, coupe, fruits et légumes : l'utilisateur écrit le nom (et la marque s'il la connaît). Chaque nouveau rappel
     au nom proche déclenche une alerte « rappel possible ». Les noms restent sur le téléphone. */
  function knownRecalls() {
    const by = new Map();
    ((S.latest && S.latest.items) || []).concat(Array.from(S.byId.values())).forEach((r) => { if (r && r.id && r.title) by.set(r.id, r); });
    return Array.from(by.values());
  }
  function renderNames() {
    const list = AP.cleanNames(S.prefs.watchNames), recs = knownRecalls();
    $('#names').innerHTML = list.map((n, i) => {
      const m = AP.nameCandidates(recs, n, '');
      const txt = m.length
        ? '<small><button class="linkbtn" type="button" data-id="' + esc(m[0].r.id) + '">Rappel possible : ' + esc(m[0].r.title) + (m.length > 1 ? ' (et ' + (m.length - 1) + ' autre' + (m.length > 2 ? 's' : '') + ')' : '') + '</button></small>'
        : '<small>Aucun rappel en cours au nom proche parmi les ' + recs.filter((r) => !r.ended).length + ' rappels chargés</small>';
      return '<div class="prod' + (m.length ? ' bad' : '') + '"><div><b>' + esc(n) + '</b>' + txt + '</div>' +
        '<div class="acts"><button class="iconbtn" type="button" data-name-del="' + i + '" aria-label="Ne plus surveiller ce nom"><svg class="ico"><use href="#i-x"/></svg></button></div></div>';
    }).join('');
    $('#nameAdd').disabled = list.length >= AP.MAX_NAMES;
  }
  function addName(e) {
    e.preventDefault();
    const inp = $('#nameInput'), v = inp.value.replace(/\s+/g, ' ').trim();
    if (!v) return;
    if (!AP.nameEntry(v, '')) { toast('Écrivez le nom du produit, par exemple « comté Juraflore ».'); return; }
    const before = AP.cleanNames(S.prefs.watchNames), after = AP.cleanNames(before.concat(v));
    if (after.length === before.length) { toast(before.length >= AP.MAX_NAMES ? 'Liste pleine : ' + AP.MAX_NAMES + ' noms au plus.' : 'Ce nom est déjà surveillé.'); return; }
    S.prefs.watchNames = after; saveP();
    inp.value = ''; inp.blur();
    renderProducts(); renderList();
    const m = AP.nameCandidates(knownRecalls(), v, '');
    toast(m.length ? 'Rappel possible au nom proche : touchez-le pour vérifier.' : 'Nom surveillé : vous serez prévenu si un rappel porte un nom proche.');
  }
  function delName(i) {
    const list = AP.cleanNames(S.prefs.watchNames);
    if (i < 0 || i >= list.length) return;
    list.splice(i, 1); S.prefs.watchNames = list; saveP(); renderProducts(); renderList();
    toast('Nom retiré.');
  }

  async function checkAll() {
    if (!S.products.length) { toast('Aucun produit à vérifier.'); return; }
    const btn = $('#checkAll'), lbl = btn.querySelector('span'); btn.disabled = true;
    let bad = 0, done = 0, fail = 0;
    // En ligne : une seule surveillance groupée (20 codes par requête) au lieu d'une requête par produit.
    if (S.mode === 'live') {
      lbl.textContent = 'Vérification groupée…';
      try {
        const r = await AP.checkNew({ force: true });
        if (r.watched) {
          S.alerts = r.alerts; r.recs.forEach(reg); adopt(r); renderAlerts(); notifyHits(r.hits);
          bad = S.products.filter((p) => p.status === 'rappel').length;
          btn.disabled = false; lbl.textContent = 'Vérifier tous mes produits'; renderProducts();
          toast(bad ? bad + ' produit(s) rappelé(s) : ouvrez-les pour voir la fiche.' : 'Aucun rappel officiel connu pour vos produits.');
          return;
        }
      } catch (e) { /* repli : vérification produit par produit */ }
    }
    for (const p of S.products.slice(0, 60)) {
      lbl.textContent = 'Vérification ' + (++done) + ' / ' + Math.min(60, S.products.length) + '…';
      try {
        let recs;
        if (S.mode === 'demo') recs = S.demo.filter((r) => AP.matchesProducts(r, new Set([AP.stripZ(p.code)])));
        else if (S.mode === 'live' && S.schema) recs = await AP.lookupOnline(S.schema, p.code);
        else if (S.index) recs = AP.lookupIndex(S.index, p.code);
        else throw new Error('hors ligne');
        recs.forEach((r) => { if (!r.partial) reg(r); });
        p.status = recs.length ? 'rappel' : 'ok'; p.checked = Date.now(); if (recs.length) bad++;
      } catch (e) { fail++; }
    }
    kv.set('products', S.products); renderProducts();
    btn.disabled = false; lbl.textContent = 'Vérifier tous mes produits';
    toast(fail === done ? 'Vérification impossible : pas de connexion.' : bad ? bad + ' produit(s) rappelé(s) : ouvrez-les pour voir la fiche.' : 'Aucun rappel officiel connu pour vos produits.');
  }

  /* ---------- Magasins ---------- */
  const fmtDist = (m) => (m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km');
  const errMsg = (e) => String((e && (e.message || e.code)) || e || 'erreur inconnue');
  // Position : dans l'APK, celle du téléphone (services Google) ; sinon celle du navigateur, avec un second essai précis.
  async function getPosition() {
    if (SYS) {
      try { const p = await SYS.getPosition(); return { lat: p.lat, lon: p.lon }; }
      catch (e) {
        const c = e && e.code;
        const err = new Error(c === 'DENIED' ? 'Localisation refusée. Autorisez la position pour Alerte Panier dans les réglages Android.'
          : c === 'OFF' ? 'La localisation du téléphone est désactivée. Activez-la puis réessayez.'
            : 'Position introuvable (' + errMsg(e) + '). Réessayez à l’extérieur ou près d’une fenêtre.');
        err.code = c; throw err;
      }
    }
    if (!('geolocation' in navigator)) throw new Error('Localisation indisponible sur cet appareil.');
    const once = (high) => new Promise((res, rej) => navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), rej,
      { enableHighAccuracy: high, timeout: high ? 20000 : 10000, maximumAge: 300000 }));
    try { return await once(false); }
    catch (e) {
      if (e && e.code === 1) throw new Error('Localisation refusée. Autorisez la position pour ce site dans le navigateur.');
      try { return await once(true); } catch (e2) { throw new Error('Position introuvable (' + (e2 && e2.message ? e2.message : 'délai dépassé') + ').'); }
    }
  }
  // Recherche OpenStreetMap : par le téléphone dans l'APK (User-Agent et Referer propres, exigés par Overpass depuis juin 2026).
  // Serveurs l'un après l'autre (AP.OVERPASS_SERVERS), second essai si un serveur est saturé.
  async function overpass(ql) {
    if (SYS) {
      try { const r = await SYS.overpass({ query: ql }); return JSON.parse(r.json); }
      catch (e) { throw new Error(errMsg(e)); }
    }
    const errs = [], t0 = Date.now();
    let empty = null;
    for (const ep of AP.OVERPASS_SERVERS) {
      if (Date.now() - t0 > 100000) break;
      const host = new URL(ep).host;
      let err = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        let r;
        try {
          const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
          r = await fetch(ep, { method: 'POST', signal: ctl.signal, referrerPolicy: 'strict-origin-when-cross-origin',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: 'data=' + encodeURIComponent(ql) })
            .finally(() => clearTimeout(timer));
        } catch (e) { err = e && e.name === 'AbortError' ? 'délai dépassé' : 'pas de réponse'; break; }
        const text = await r.text().catch(() => '');
        if (r.status !== 200) {
          const d = AP.textSnippet(text);
          err = 'HTTP ' + r.status + (d !== 'vide' ? ' (' + d + ')' : '');
          if (attempt === 0 && AP.overpassRetryable(r.status)) { await new Promise((ok) => setTimeout(ok, 4000)); continue; }
          break;
        }
        const a = AP.overpassAnswer(text);
        if (a.error) { err = a.error; break; }
        if (a.empty && AP.overpassRegional(ep)) { empty = a.json; break; }
        return a.json;
      }
      if (err) errs.push(host + ' : ' + err);
    }
    if (empty) return empty;
    throw new Error(errs.join(' ; ') || 'aucun serveur disponible');
  }
  async function locate() {
    const btn = $('#locBtn'), lbl = btn.querySelector('span');
    btn.disabled = true; lbl.textContent = 'Recherche de votre position…';
    try {
      const p = await getPosition();
      lbl.textContent = 'Recherche des supermarchés…';
      await findStores(p.lat, p.lon);
    } catch (e) {
      $('#storeErr').hidden = false;
      $('#storeErr').textContent = errMsg(e) + ' Vous pouvez aussi choisir vos enseignes ci-dessous.';
    } finally {
      btn.disabled = false; lbl.textContent = 'Trouver les supermarchés autour de moi';
    }
  }
  async function findStores(lat, lon) {
    $('#storeErr').hidden = true;
    let j;
    try { j = await overpass(AP.overpassQuery(lat, lon, 3000)); }
    catch (e) {
      // Serveurs indisponibles : derniers magasins trouvés près d'ici (moins de 1 km, 60 jours), signalés comme tels.
      const c = await kv.get('storesCache2');
      if (c && c.stores && c.stores.length && Date.now() - c.at < 60 * 86400000 && AP.distance(lat, lon, c.lat, c.lon) < 1000) {
        S.stores = c.stores.map((x) => Object.assign({}, x, { dist: AP.distance(lat, lon, x.lat, x.lon) })).sort((a, b) => a.dist - b.dist);
        renderStores();
        $('#storeErr').hidden = false;
        $('#storeErr').textContent = 'Serveurs OpenStreetMap indisponibles pour le moment : voici les magasins trouvés ici le ' +
          new Date(c.at).toLocaleDateString('fr-FR') + '. Réessayez plus tard pour une liste à jour.';
        return;
      }
      throw new Error('Recherche des magasins impossible : ' + errMsg(e) + '. Les serveurs publics d’OpenStreetMap sont souvent saturés le soir : réessayez dans quelques minutes.');
    }
    S.stores = AP.parseStores(j, lat, lon, 25);
    if (S.stores.length) kv.set('storesCache2', { at: Date.now(), lat, lon, stores: S.stores });
    renderStores();
    if (!S.stores.length) { $('#storeErr').hidden = false; $('#storeErr').textContent = 'Aucun supermarché à moins de 3 km dans OpenStreetMap. Choisissez vos enseignes ci-dessous.'; }
    else toast(S.stores.length + ' supermarché' + (S.stores.length > 1 ? 's' : '') + ' trouvé' + (S.stores.length > 1 ? 's' : '') + ' autour de vous.');
  }
  const SHOP_LABEL = { supermarket: 'Supermarché', hypermarket: 'Hypermarché', convenience: 'Supérette', organic: 'Bio' };
  function renderStores() {
    const items = liveItems(), cur = S.prefs.store;
    $('#stores').innerHTML = S.stores.map((s, i) => {
      const n = AP.storeSummary(items, s).count;
      const on = cur && cur.name === s.name && cur.key === s.key;
      const hab = AP.isHabituel(S.prefs.habituels, s);
      return '<div class="store' + (on ? ' on' : '') + '"><div><b>' + esc(s.name) + '</b><small>' + esc([SHOP_LABEL[s.shop], fmtDist(s.dist), s.addr].filter(Boolean).join(' · ')) + '</small>' +
        '<small>' + (n ? n + ' rappel' + (n > 1 ? 's' : '') + ' récent' + (n > 1 ? 's citent' : ' cite') + ' cette enseigne' : 'Aucun rappel récent ne cite cette enseigne') + '</small></div>' +
        '<div class="store-acts"><button class="btn sm ' + (on ? 'ghost' : 'primary') + '" type="button" data-store="' + i + '">' + (on ? 'Choisi' : 'Choisir') + '</button>' +
        '<button class="btn sm ghost hab" type="button" data-hab="' + i + '" aria-pressed="' + hab + '" aria-label="' + (hab ? 'Retirer de mes magasins habituels' : 'Ajouter à mes magasins habituels') + '">' + (hab ? '★ Habituel' : '☆ Habituel') + '</button></div></div>';
    }).join('');
  }
  // Mes magasins habituels : rappels en cours de leur enseigne, retrait.
  function renderHabituels() {
    const list = S.prefs.habituels || [], items = liveItems();
    $('#habs').innerHTML = list.length ? list.map((s, i) => {
      const n = AP.storeSummary(items, s).count;
      return '<div class="store"><div><b>★ ' + esc(s.name) + '</b><small>' + esc([SHOP_LABEL[s.shop], s.addr || AP.enseigneLabel(s.key)].filter(Boolean).join(' · ')) + '</small>' +
        '<small>' + (n ? n + ' rappel' + (n > 1 ? 's' : '') + ' en cours ' + (n > 1 ? 'citent' : 'cite') + ' ' + esc(AP.enseigneLabel(s.key)) : 'Aucun rappel récent ne cite ' + esc(AP.enseigneLabel(s.key))) + '</small></div>' +
        '<button class="btn sm ghost" type="button" data-habdel="' + i + '" aria-label="Retirer ' + esc(s.name) + ' de mes magasins habituels">Retirer</button></div>';
    }).join('') : '<p class="muted">Aucun pour l’instant. Cherchez les supermarchés autour de vous, puis touchez « ☆ Habituel » (' + AP.MAX_HABITUELS + ' magasins au plus).</p>';
    $('#habInfo').textContent = list.length
      ? 'Leurs rappels passent en tête de liste et vous êtes alerté de chaque nouveau rappel qui cite leur enseigne' + (VEILLE ? ', même Alerte Panier fermé.' : '.') + ' Rien n’est masqué.'
      : '';
  }
  function toggleHab(s) {
    const r = AP.toggleHabituel(S.prefs.habituels, s);
    if (r.full) { toast('Déjà ' + AP.MAX_HABITUELS + ' magasins habituels : retirez-en un d’abord.'); return; }
    S.prefs.habituels = r.list; storesChanged();
    toast(r.added ? s.name + ' ajouté à vos magasins habituels.' : s.name + ' retiré de vos magasins habituels.');
  }
  function renderCurrent() {
    const s = S.prefs.store, h = AP.hereStore(S.prefs);
    $('#current').innerHTML = (h ? '<div class="curstore here"><svg class="ico"><use href="#i-pin"/></svg><div><small>Vous êtes ici (reconnu automatiquement)</small><b>' + esc(h.name) + '</b><small>' + esc(h.addr || AP.enseigneLabel(h.key)) + '</small></div></div>' : '') +
      (s ? '<div class="curstore"><svg class="ico"><use href="#i-pin"/></svg><div><small>Votre magasin</small><b>' + esc(s.name) + '</b><small>' + esc(s.addr || AP.enseigneLabel(s.key)) + '</small></div>' +
      '<button type="button" id="unstore" aria-label="Retirer ce magasin"><svg class="ico"><use href="#i-x"/></svg></button></div>' : '');
  }
  function renderEnseignes() {
    const on = (e) => S.prefs.enseignes.indexOf(e[0]) >= 0;
    const list = AP.ENSEIGNES.filter((e, i) => S.ensAll || i < ENS_FIRST || on(e)), rest = AP.ENSEIGNES.length - list.length;
    $('#ens').innerHTML = list.map((e) => '<button class="chip" type="button" data-ens="' + e[0] + '" aria-pressed="' + on(e) + '">' + esc(e[1]) + '</button>').join('') +
      (rest > 0 ? '<button class="chip more" type="button" data-ens-all>+ ' + rest + ' autres enseignes</button>'
        : S.ensAll ? '<button class="chip more" type="button" data-ens-all>Moins d’enseignes</button>' : '');
  }
  const ENS_FIRST = 12; // supermarchés les plus courants, affichés d'emblée
  function storesChanged() { saveP(); renderStoreBar(); renderCurrent(); renderStoreCard(); renderStores(); renderHabituels(); renderMag(); renderList(); }

  /* ---------- Magasin où l'on se trouve : reconnu application ouverte ----------
     Option « Reconnaître le magasin où je suis ». Tant qu’Alerte Panier est affiché, la position est suivie sur le
     téléphone (arrêtée dès qu'il passe en arrière-plan). Présence confirmée 45 s près d'un magasin : ses rappels
     passent en tête (rien n'est masqué) et un bandeau prévient, une fois par magasin toutes les 6 h. La position
     n'est ni enregistrée ni envoyée, sauf arrondie à ~100 m à OpenStreetMap, au plus tous les 300 m parcourus. */
  const geoOK = () => (SYS || 'geolocation' in navigator) && S.mode !== 'demo' && !IN_FRAME;
  function startStoreWatch() {
    if (!S.prefs.autoStore || S.watching || !geoOK() || document.visibilityState !== 'visible') return;
    S.watching = true;
    if (SYS) { // APK : position du téléphone toutes les 20 s, précision élevée
      const poll = async () => {
        if (!S.watching) return;
        try { const p = await SYS.getPosition({ high: true }); onFix({ lat: p.lat, lon: p.lon, acc: p.accuracy > 0 ? p.accuracy : null }); }
        catch (e) { if (e && e.code === 'DENIED') geoDenied(); }
        if (S.watching) S.pollT = setTimeout(poll, 20000);
      };
      poll();
      return;
    }
    S.geoWatch = navigator.geolocation.watchPosition(
      (p) => onFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
      (err) => { if (err && err.code === 1) geoDenied(); },
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 60000 });
  }
  function stopStoreWatch() {
    S.watching = false;
    if (S.geoWatch != null && 'geolocation' in navigator) navigator.geolocation.clearWatch(S.geoWatch);
    S.geoWatch = null;
    clearTimeout(S.pollT); clearTimeout(S.fixTimer); clearTimeout(S.dwellTimer); S.fixTimer = null; S.dwellTimer = null;
  }
  function geoDenied() {
    S.prefs.autoStore = false; saveP(); stopStoreWatch(); renderAutoStore();
    toast('Localisation refusée : la reconnaissance du magasin est désactivée.');
  }
  // Positions traitées toutes les 15 s au plus ; la plus récente n'est jamais perdue.
  function onFix(fix) {
    S.lastPos = fix;
    if (S.fixTimer) return;
    const wait = Math.max(0, 15000 - (Date.now() - (S.lastFix || 0)));
    S.fixTimer = setTimeout(() => { S.fixTimer = null; processFix(); }, wait);
  }
  async function processFix() {
    const pos = S.lastPos, now = Date.now();
    if (!pos || S.fixBusy || !S.watching) return;
    S.lastFix = now; S.fixBusy = true;
    try {
      if (S.nearCache === undefined) S.nearCache = (await kv.get('nearStores')) || null;
      if (AP.storesNeedRefresh(S.nearCache, pos.lat, pos.lon, now) && now - (S.nearTry || 0) > 120000) {
        S.nearTry = now;
        try {
          const j = await overpass(AP.nearQuery(pos.lat, pos.lon));
          S.nearCache = { lat: +pos.lat.toFixed(3), lon: +pos.lon.toFixed(3), at: now, stores: AP.parseStores(j, pos.lat, pos.lon, 80) };
          kv.set('nearStores', S.nearCache);
        } catch (e) { /* OpenStreetMap indisponible : nouvel essai dans 2 min */ }
      }
      if (!S.track) { const h = AP.hereStore(S.prefs); S.track = h ? { here: h, hereId: h.id } : {}; }
      const res = AP.trackStore(S.track, { lat: pos.lat, lon: pos.lon, acc: pos.acc, at: now }, (S.nearCache && S.nearCache.stores) || []);
      S.track = res.state;
      if (res.event === 'enter') enterStore(res.store);
      else if (res.event === 'leave') leaveStore();
      else if (res.event === 'stay' && S.prefs.here && now - S.prefs.here.at > 120000) { S.prefs.here.at = now; kv.set('prefs', S.prefs); }
      // Immobile, le téléphone n'envoie parfois plus de position : on reconfirme nous-mêmes après 45 s.
      clearTimeout(S.dwellTimer);
      if (S.track.pendingId && !SYS) S.dwellTimer = setTimeout(processFix, AP.STORE_DWELL + 1000);
    } finally { S.fixBusy = false; }
  }
  function enterStore(st) {
    const now = Date.now(), visits = S.prefs.visits || {};
    S.prefs.here = { id: st.id, name: st.name, key: st.key, addr: st.addr, lat: st.lat, lon: st.lon, at: now };
    const due = AP.visitDue(visits, st.id, now);
    visits[st.id] = now;
    Object.keys(visits).forEach((k) => { if (now - visits[k] > 30 * 86400000) delete visits[k]; });
    S.prefs.visits = visits;
    saveP(); renderStoreBar(); renderCurrent(); renderList();
    const sum = AP.storeSummary(liveItems(), st);
    // Liste complète redemandée à RappelConso si elle a plus de 30 min : le bandeau est mis à jour à l'arrivée.
    refreshLive().then((fresh) => {
      const h = AP.hereStore(S.prefs);
      if (!fresh || !h || h.id !== st.id || !due) return;
      const now2 = AP.storeSummary(liveItems(), st);
      if (now2.count !== sum.count || !$('#hereBar').hidden) renderHere(now2);
    });
    if (!due) return;
    renderHere(sum);
    if (!sum.count) toast('Vous êtes chez ' + st.name + ' : aucun rappel en cours ne cite cette enseigne' + (liveLatest().liveAt ? '.' : ' parmi les dernières fiches (vérification en cours).'));
  }
  function leaveStore() {
    if (!S.prefs.here) return;
    S.prefs.here = null; saveP();
    renderHere(null); renderStoreBar(); renderCurrent(); renderList();
  }
  function renderHere(sum) {
    renderStoreCard();
    const h = AP.hereStore(S.prefs), box = $('#hereBar');
    if (!h || !sum || !sum.count) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = '<span><b>Vous êtes chez ' + esc(h.name) + '.</b> ' + sum.count + ' rappel' + (sum.count > 1 ? 's' : '') + ' en cours ' +
      (sum.count > 1 ? 'citent' : 'cite') + ' cette enseigne : ' + esc(sum.items.slice(0, 2).map((r) => r.title).join(', ')) + (sum.count > 2 ? '…' : '.') + ' Vérifiez vos achats.</span>' +
      '<button class="btn sm primary" type="button" id="hereGo">Voir les rappels</button>' + (cardFor(h.key) ? '<button class="btn sm ghost" type="button" data-card="' + esc(cardFor(h.key).id) + '">Ma carte</button>' : '') + '<button class="btn sm ghost" type="button" id="hereX">OK</button>';
    box.hidden = false;
    $('#hereGo').onclick = () => { box.hidden = true; location.hash = 'rappels'; showStore(h.key); window.scrollTo(0, 0); };
    $('#hereX').onclick = () => { box.hidden = true; };
  }
  function renderAutoStore() {
    $('#autoStore').checked = !!S.prefs.autoStore;
    $('#autoStoreInfo').textContent = S.prefs.autoStore
      ? 'Activé. Quand Alerte Panier est affiché, il reconnaît le magasin où vous êtes après une quarantaine de secondes, met ses rappels en tête et vous prévient par un bandeau.'
      : 'Ouvrez Alerte Panier en arrivant au magasin : il reconnaît le magasin tout seul et affiche ses rappels en premier. La position reste sur le téléphone.';
  }
  async function toggleAutoStore(on) {
    if (!on) { S.prefs.autoStore = false; stopStoreWatch(); S.track = null; leaveStore(); saveP(); renderAutoStore(); return; }
    if (!geoOK()) { $('#autoStore').checked = false; toast('Localisation indisponible ici.'); return; }
    try { await getPosition(); }
    catch (e) { $('#autoStore').checked = false; toast(errMsg(e)); return; }
    S.prefs.autoStore = true; saveP(); renderAutoStore(); startStoreWatch();
    toast('Reconnaissance du magasin activée.');
  }

  /* ---------- Veille application fermée (APK Android) ---------- */
  let veilleT = 0;
  function veilleSync() {
    if (!VEILLE || S.mode === 'demo') return;
    clearTimeout(veilleT);
    veilleT = setTimeout(async () => {
      try {
        const sync = await kv.get('sync');
        const shared = ((await kv.get('euAlerted')) || []).concat((await kv.get('mondeAlerted')) || []);
        S.veille = await VEILLE.configure(AP.veilleConfig(S.prefs, S.products, S.history, sync, S.latest && S.latest.items, S.stock, S.tickets, shared));
        renderVeille();
      } catch (e) { /* ancienne APK sans veille */ }
    }, 600);
  }
  function renderVeille() {
    if (!VEILLE) return;
    $('#bgWrap').hidden = false; $('#bgInfo').hidden = false;
    $('#bgCheck').checked = S.prefs.bgCheck !== false;
    const v = S.veille || {};
    let t;
    if (!S.prefs.notif) t = 'Activez d’abord les notifications ci-dessus.';
    else if (S.prefs.bgCheck === false) t = 'Désactivé : les nouveaux rappels sont vérifiés seulement quand Alerte Panier est ouvert.';
    else if (v.notifications === false) t = 'Les notifications d’Alerte Panier sont bloquées dans les réglages Android.';
    else {
      t = 'Le téléphone vérifie les nouveaux rappels environ toutes les 30 minutes, même Alerte Panier fermé (Android peut espacer en économie d’énergie). ' +
        'Il compare lui-même vos produits suivis et scannés, les produits reconnus sur vos tickets, votre foyer, vos magasins habituels, vos enseignes et vos catégories aux rappels français, ' +
        'et toutes les 6 heures vos codes-barres aux alertes européennes et hors UE : rien n’est envoyé.';
      if (v.lastRun) t += ' Dernière vérification : ' + fmtAgo(v.lastRun) + (v.error ? ' (échec : ' + v.error + ', nouvel essai plus tard)' : '') + '.';
    }
    $('#bgInfo').textContent = t;
  }
  // Rappel touché dans une notification de la veille : on ouvre sa fiche.
  async function takeVeille() {
    try {
      const r = await VEILLE.takePending();
      if (r && r.id && /^[A-Za-z0-9-]+$/.test(String(r.id))) location.hash = 'rappel-' + r.id;
      else if (r && r.list) location.hash = 'alertes';
    } catch (e) { /* rien */ }
  }

  /* ---------- Mon foyer ---------- */
  const kindLabel = (k) => (AP.KINDS.find((x) => x[0] === k) || [0, 'Adulte'])[1];
  function renderFoyer() {
    const ps = S.prefs.profiles || [];
    $('#foyer').innerHTML = ps.length ? ps.map((p) => '<div class="prod"><div><b>' + esc(p.name) + '</b><small>' +
      esc([p.proche ? 'proche, vit ailleurs' : '', kindLabel(p.kind), AP.profileFood(p), p.fragile ? 'immunité affaiblie' : ''].filter(Boolean).join(' · ')) +
      '</small></div><div class="acts prof-acts"><button class="btn sm ghost" type="button" data-prof-edit="' + esc(p.id) + '" aria-label="Modifier ' + esc(p.name) + '">Modifier</button><button class="btn sm ghost" type="button" data-prof-del="' + esc(p.id) + '" aria-label="Retirer ' + esc(p.name) + '">Retirer</button></div></div>').join('')
      : '<p class="muted">Aucun membre. Ajoutez un bébé, une femme enceinte, une personne allergique… : les rappels qui les concernent passent en tête.</p>';
    const full = ps.length >= AP.MAX_PROFILES;
    $('#profAdd').hidden = true; $('#profOpen').hidden = full;
    $('#sumFoyer').textContent = ps.length ? ps.length + ' membre' + (ps.length > 1 ? 's' : '') + ' : ' + ps.map((p) => p.name).join(', ') : 'Aucun membre';
    $('#pAllerg').innerHTML = AP.ALLERGENES.map((a) => '<button class="chip" type="button" data-allerg="' + a[0] + '" aria-pressed="false">' + esc(a[1]) + '</button>').join('');
    $('#pIntol').innerHTML = AP.INTOLERANCES.map((a) => '<button class="chip" type="button" data-intol="' + a[0] + '" aria-pressed="false">' + esc(a[1]) + '</button>').join('');
    $('#pKind').innerHTML = AP.KINDS.map((k) => '<option value="' + k[0] + '">' + esc(k[1]) + '</option>').join('');
    $('#aFoyer').checked = S.prefs.alertFoyer !== false;
  }
  // Formulaire d'un membre : ajout, ou modification (profEdit = identifiant ; ses produits et tickets restent à lui).
  let profEdit = '';
  function openProfile(id) {
    const p = (S.prefs.profiles || []).find((x) => x.id === id) || { name: '', kind: 'adulte', allergies: [], intolerances: [], autres: [] };
    profEdit = p.id || '';
    $('#profTitle').textContent = profEdit ? 'Modifier ' + p.name : 'Nouveau membre';
    $('#profSave').textContent = profEdit ? 'Enregistrer' : 'Ajouter';
    $('#pName').value = p.name; $('#pKind').value = p.kind; $('#pFragile').checked = !!p.fragile; $('#pProche').checked = !!p.proche;
    $('#pAutres').value = (p.autres || []).join(', ');
    $$('#pAllerg [data-allerg]').forEach((b) => b.setAttribute('aria-pressed', String((p.allergies || []).indexOf(b.dataset.allerg) >= 0)));
    $$('#pIntol [data-intol]').forEach((b) => b.setAttribute('aria-pressed', String((p.intolerances || []).indexOf(b.dataset.intol) >= 0)));
    $('#profAdd').hidden = false; $('#profOpen').hidden = true;
    $('#profAdd').scrollIntoView({ block: 'nearest' });
    if (!profEdit) $('#pName').focus();
  }
  function addProfile(e) {
    e.preventDefault();
    const name = $('#pName').value.trim(), edit = profEdit;
    if (!name) { toast('Indiquez un prénom ou un surnom.'); $('#pName').focus(); return; }
    const on = (sel, k) => $$(sel + ' [aria-pressed="true"]').map((b) => b.dataset[k]);
    const p = AP.newProfile(name, $('#pKind').value, on('#pAllerg', 'allerg'), $('#pFragile').checked, $('#pProche').checked, on('#pIntol', 'intol'), $('#pAutres').value);
    if (edit) S.prefs.profiles = S.prefs.profiles.map((x) => (x.id === edit ? Object.assign(p, { id: edit }, x.paused ? { paused: true } : {}) : x));
    else S.prefs.profiles = (S.prefs.profiles || []).concat([p]).slice(0, AP.MAX_PROFILES);
    saveP(); renderFoyer(); renderProducts(); renderList();
    toast(edit ? name + ' : fiche enregistrée.' : name + ' ajouté au foyer. Les rappels qui le concernent passent en tête.');
  }

  /* ---------- Fiches risques ---------- */
  function renderRisks() {
    $('#riskList').innerHTML = AP.RISQUES.map((f) => '<button class="chip" type="button" data-risque="' + f.id + '">' + esc(f.titre) + '</button>').join('');
  }
  function showRisk(id) {
    const f = AP.RISQUES.find((x) => x.id === id);
    if (!f) return;
    $('#sheet').innerHTML = '<div class="sh-top"><b>Comprendre le risque</b><button type="button" data-close aria-label="Fermer"><svg class="ico"><use href="#i-x"/></svg></button></div>' +
      '<div class="sh-body"><h2 id="sheetTitle">' + esc(f.titre) + '</h2>' + risqueHtml(f, true).replace(/^<details class="risk" open><summary>.*?<\/summary>/, '<div class="risk">').replace(/<\/details>$/, '</div>') + '</div>';
    $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
    const c = $('#sheet [data-close]'); if (c) c.focus();
  }

  /* ---------- Widget d'écran d'accueil (APK) ---------- */
  let widgetT = 0;
  function widgetSync() {
    if (!SYS || !SYS.widget || S.mode === 'demo') return;
    clearTimeout(widgetT);
    widgetT = setTimeout(() => {
      const items = (S.latest && S.latest.items) || [], keys = AP.storeKeys(Object.assign({}, S.prefs, { here: null }));
      const unread = S.alerts.filter((a) => !a.read);
      const mine = keys.length ? items.filter((r) => !r.ended && keys.some((k) => AP.soldAt(r, k))).length : -1;
      const foyer = (S.prefs.profiles || []).length ? items.filter((r) => !r.ended && AP.foyerRank(r, S.prefs.profiles) === 2).length : -1;
      SYS.widget({ unread: unread.length, title: unread[0] ? unread[0].title : (items[0] ? items[0].title : ''), mine, foyer, at: Date.now() }).catch(() => {});
    }, 800);
  }

  /* ---------- Réglages ---------- */
  function renderSettings() {
    $('#notif').checked = !!S.prefs.notif && (LN ? true : 'Notification' in window && Notification.permission === 'granted');
    $('#aProd').checked = S.prefs.alertProducts !== false;
    $('#scanDays').value = String(AP.scanDays(S.prefs));
    $('#aTicket').checked = S.prefs.alertTickets !== false;
    $('#aStore').checked = S.prefs.alertStores !== false;
    $('#aCat').checked = S.prefs.alertCats !== false;
    renderFollowCats(); renderIndexInfo(); renderVeille(); renderSums();
    if (VEILLE) $('#notifInfo').textContent = 'Les nouveaux rappels sont vérifiés à l’ouverture d’Alerte Panier, toutes les 15 minutes tant qu’il est ouvert, et en arrière-plan si l’option ci-dessous est activée.';
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (!standalone && !IN_FRAME && !NATIVE) {
      $('#installSet').hidden = false;
      $('#installTxt').textContent = ios ? 'Sur iPhone : touchez le bouton Partager de Safari, puis « Sur l’écran d’accueil ». Les notifications fonctionnent ensuite (iOS 16.4 ou plus).'
        : 'Ajoutez Alerte Panier à votre écran d’accueil pour l’ouvrir comme une application et recevoir les alertes.';
    }
  }
  // Ligne d'état sous le titre des rubriques de Réglages : on voit l'essentiel sans tout ouvrir.
  function renderSums() {
    const n = ['alertProducts', 'alertTickets', 'alertStores', 'alertCats', 'alertFoyer'].filter((k) => S.prefs[k] !== false).length;
    $('#sumAlerts').textContent = (S.prefs.notif ? 'Notifications activées' : 'Notifications désactivées') + ' · ' + n + ' type' + (n > 1 ? 's' : '') + ' d’alerte sur 5';
    const v = self.LOTCHECK_VERSION || {};
    $('#sumUpd').textContent = topAvail ? 'Version ' + topAvail.version + ' disponible' : 'Version installée : ' + (v.version || '?');
  }
  function renderIndexInfo() {
    $('#idxInfo').textContent = S.index
      ? 'Base hors ligne du ' + new Date(S.index.at).toLocaleDateString('fr-FR') + ' : ' + S.index.codes.toLocaleString('fr-FR') + ' codes-barres, ' + S.index.fiches.toLocaleString('fr-FR') + ' fiches.'
      : 'Téléchargez les codes-barres de tous les rappels pour vérifier un produit même sans connexion en magasin.';
    $('#idxBtn').textContent = S.index ? 'Mettre à jour la base hors ligne' : 'Télécharger la base hors ligne';
    $('#sumIdx').textContent = S.index ? 'Base du ' + new Date(S.index.at).toLocaleDateString('fr-FR') : 'Base non téléchargée';
  }
  async function downloadIndex() {
    if (S.mode === 'demo') { toast('Indisponible dans l’aperçu.'); return; }
    const b = $('#idxBtn'); b.disabled = true; b.textContent = 'Téléchargement… (peut prendre une minute)';
    try { S.index = await AP.downloadIndex(); toast('Base hors ligne prête.'); }
    catch (e) { toast('Téléchargement impossible : ' + (e && e.message ? e.message : 'réessayez plus tard.')); }
    b.disabled = false; renderIndexInfo();
  }
  async function toggleNotif(on) {
    if (!on) { S.prefs.notif = false; saveP(); return; }
    if (LN) {
      let st = 'denied';
      try { st = (await LN.requestPermissions()).display; } catch (e) { /* refusé */ }
      if (st !== 'granted') { $('#notif').checked = false; S.prefs.notif = false; saveP(); toast('Notifications refusées. Autorisez-les dans les réglages Android d’Alerte Panier.'); return; }
      S.prefs.notif = true; saveP(); toast('Notifications activées.'); return;
    }
    if (!('Notification' in window)) { $('#notif').checked = false; toast('Notifications non disponibles ici. Sur iPhone, installez d’abord l’application.'); return; }
    let p = Notification.permission;
    try { if (p === 'default') p = await Notification.requestPermission(); } catch (e) { p = 'denied'; }
    if (p !== 'granted') { $('#notif').checked = false; S.prefs.notif = false; saveP(); toast('Notifications refusées. Vous pouvez les autoriser dans les réglages du navigateur.'); return; }
    S.prefs.notif = true; saveP(); registerPeriodic(); toast('Notifications activées.');
  }
  let wipeArm = 0;
  async function wipe() {
    const b = $('#wipe');
    if (Date.now() - wipeArm > 4000) { wipeArm = Date.now(); b.textContent = 'Touchez encore pour confirmer'; setTimeout(() => { b.textContent = 'Effacer toutes mes données'; }, 4000); return; }
    await kv.clear(); location.hash = 'rappels'; location.reload();
  }

  /* ---------- Application Android ---------- */
  function notifId(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return (Math.abs(h) % 2000000000) || 1; }
  async function nativeNotify(hits) {
    // Rappels déjà annoncés par la veille en arrière-plan : gardés dans Alertes, sans seconde notification.
    if (VEILLE) {
      try { const done = new Set(((await VEILLE.notified()).ids || []).map(String)); hits = hits.filter((h) => !done.has(String(h.id))); }
      catch (e) { /* ancienne APK */ }
    }
    if (!hits.length) return;
    LN.schedule({ notifications: hits.slice(0, 3).map((h) => ({
      id: notifId(h.id), title: whyText(h.why, h.who, h.mine), body: AP.hitBody(h), extra: { id: h.id }
    })) }).catch(() => {});
  }
  function initNative() {
    if (!NATIVE) return;
    document.documentElement.classList.add('native');
    if (VEILLE) { VEILLE.addListener('open', takeVeille); takeVeille(); }
    if (LN) LN.addListener('localNotificationActionPerformed', (a) => {
      const id = a && a.notification && a.notification.extra && a.notification.extra.id;
      if (id && /^[A-Za-z0-9-]+$/.test(String(id))) location.hash = 'rappel-' + id;
      else if (a && a.notification && a.notification.extra && a.notification.extra.go === 'frigo') location.hash = 'frigo';
    });
  }

  /* ---------- Rapport de problème (arrêts de l'application, erreurs) ---------- */
  // Dernières erreurs JavaScript, gardées sur le téléphone pour le rapport (aucune donnée personnelle).
  function noteError(msg) {
    try {
      const l = JSON.parse(localStorage.getItem('lotcheck-erreurs') || '[]');
      l.push(new Date().toLocaleString('fr-FR') + ' — ' + String(msg).slice(0, 300));
      localStorage.setItem('lotcheck-erreurs', JSON.stringify(l.slice(-8)));
    } catch (e) { /* stockage indisponible */ }
  }
  window.addEventListener('error', (e) => noteError((e.message || 'erreur') + (e.filename ? ' (' + e.filename.split('/').pop() + ':' + e.lineno + ')' : '')));
  window.addEventListener('unhandledrejection', (e) => noteError('Promesse : ' + errMsg(e.reason)));
  async function bugReport(crashText) {
    let dev = '', crash = crashText || '';
    if (SYS && SYS.lastCrash) { try { const r = await SYS.lastCrash(); dev = r.device || ''; if (!crash) crash = r.text || ''; } catch (e) { /* ancienne APK */ } }
    let errs = [];
    try { errs = JSON.parse(localStorage.getItem('lotcheck-erreurs') || '[]'); } catch (e) { /* vide */ }
    return ['Rapport Alerte Panier ' + LOCAL.version + (LOCAL.build ? ' (build ' + LOCAL.build + ')' : ''), dev || navigator.userAgent,
      crash ? '--- Dernier arrêt ---\n' + crash : 'Aucun arrêt enregistré.',
      errs.length ? '--- Dernières erreurs ---\n' + errs.join('\n') : 'Aucune erreur enregistrée.'].join('\n\n');
  }
  async function sendReport(text) {
    try {
      if (SYS && SYS.share) { await SYS.share({ title: 'Rapport de problème Alerte Panier', text }); return true; }
      if (navigator.share) { await navigator.share({ title: 'Rapport Alerte Panier', text }); return true; }
      await navigator.clipboard.writeText(text); toast('Rapport copié : collez-le dans votre message.'); return true;
    } catch (e) { toast('Envoi impossible : ' + errMsg(e)); return false; }
  }
  async function crashCheck() {
    if (!SYS || !SYS.lastCrash) return;
    let r = null;
    try { r = await SYS.lastCrash(); } catch (e) { return; }
    if (!r || !r.text) return;
    const b = $('#crashBanner');
    b.innerHTML = '<b>Alerte Panier s’est arrêté la dernière fois</b><br>Envoyez le rapport pour nous aider à corriger le problème (aucune donnée personnelle : version, modèle du téléphone, erreur).<br>' +
      '<button class="btn sm primary" type="button" id="crashSend">Envoyer le rapport</button><button class="btn sm ghost" type="button" id="crashClose">Fermer</button>';
    b.hidden = false;
    const close = () => { b.hidden = true; SYS.clearCrash().catch(() => {}); };
    $('#crashSend').onclick = async () => { if (await sendReport(await bugReport(r.text))) close(); };
    $('#crashClose').onclick = close;
  }

  /* ---------- Mises à jour de l'application ---------- */
  const LOCAL = Object.assign({ version: '0.0.0', build: 0 }, window.LOTCHECK_VERSION || {});
  const fmtSize = (b) => (b ? ' (' + (b / 1048576).toFixed(1).replace('.', ',') + ' Mo)' : '');
  function renderUpdate(st) {
    $('#autoUpd').checked = S.prefs.autoUpdate !== false;
    const inst = 'Version installée : ' + LOCAL.version + (LOCAL.build ? ' (build ' + LOCAL.build + ')' : '') + '.';
    const last = st && st.last;
    let txt;
    if (!NATIVE) txt = inst + ' La version web se met à jour d’elle-même à chaque ouverture.';
    else if (last && last.available && AP.isNewer(last, LOCAL)) txt = inst + ' La version ' + last.version + ' est disponible' + fmtSize(last.size) + ' : touchez le bouton pour la télécharger et l’installer.';
    else if (st && st.at) txt = inst + ' À jour (vérifié ' + new Date(st.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ').';
    else txt = inst;
    $('#updTxt').textContent = txt;
    topButton(last && last.available && AP.isNewer(last, LOCAL) ? last : null);
  }
  // Bouton « Mise à jour » toujours visible dans la barre du haut ; jaune quand une version est disponible.
  let topAvail = null;
  function topButton(u) {
    topAvail = u;
    const b = $('#topUpd');
    b.classList.toggle('new', !!u);
    $('#topUpdTxt').textContent = u ? 'Mettre à jour ' + u.version : 'Mise à jour';
    if ($('#sumUpd')) renderSums();
    b.setAttribute('aria-label', u ? 'Installer Alerte Panier ' + u.version : 'Rechercher une mise à jour d’Alerte Panier');
  }
  async function topClick() {
    const b = $('#topUpd');
    if (b.disabled) return;
    b.disabled = true;
    try {
      if (topAvail && NATIVE) { updateBanner(topAvail); await installUpdate(topAvail); }
      else await checkUpdate(true, true);
    } finally { b.disabled = false; }
  }
  function updateBanner(u) {
    const b = $('#updBanner');
    if (!u) { b.hidden = true; b.innerHTML = ''; return; }
    b.innerHTML = '<b>' + (u.web ? 'Nouvelle version d’Alerte Panier' : 'Alerte Panier ' + esc(u.version) + ' est disponible') + '</b><br>' +
      '<span id="updState">' + (u.web ? 'Une nouvelle version a été chargée.' : 'Un geste suffit : téléchargement puis installation. Vos produits, tickets et réglages sont conservés.') + '</span><br>' +
      '<button class="btn sm primary" type="button" id="updGo">' + (u.web ? 'Recharger maintenant' : 'Mettre à jour' + esc(fmtSize(u.size))) + '</button>' +
      '<button class="btn sm ghost" type="button" id="updLater">Plus tard</button>';
    b.hidden = false;
    $('#updGo').onclick = () => (u.web ? location.reload() : installUpdate(u));
    $('#updLater').onclick = async () => {
      updateBanner(null);
      if (!u.web) { const st = (await kv.get('update')) || {}; st.later = Date.now() + AP.UPDATE_LATER; st.laterFor = u.version + '+' + u.build; await kv.set('update', st); }
    };
  }
  let installing = false;
  function updProgress(msg) {
    const p = $('#updProg'); p.hidden = !msg; p.textContent = msg || '';
    const s = $('#updState'); if (s && msg) s.textContent = msg;
  }
  // Un geste : téléchargement dans l'application, vérification, puis installateur d'Android (confirmation obligatoire).
  async function installUpdate(u) {
    if (installing) return;
    if (!SYS || !SYS.installApk) {
      try { if (SYS) await SYS.openUrl({ url: u.url }); else window.open(u.url, '_blank', 'noopener'); toast('Téléchargement lancé. Ouvrez le fichier Alerte Panier, puis confirmez l’installation.'); }
      catch (e) { toast('Ouverture impossible : ' + errMsg(e)); }
      return;
    }
    installing = true;
    const btns = ['#updBtn', '#updGo'].map((x) => $(x)).filter(Boolean);
    btns.forEach((b) => { b.disabled = true; });
    updProgress('Téléchargement d’Alerte Panier ' + u.version + '…');
    try {
      const r = await SYS.installApk({ url: u.url });
      updProgress('Téléchargé. Touchez « Mettre à jour » (ou « Installer ») dans la fenêtre d’Android pour terminer.');
      toast('Alerte Panier ' + (r.version || u.version) + ' est prêt : confirmez l’installation.');
    } catch (e) {
      const c = e && e.code;
      updProgress(c === 'PERMISSION' ? 'Dans le réglage qui vient de s’ouvrir, activez « Autoriser depuis cette source » pour Alerte Panier, revenez ici et touchez de nouveau « Mettre à jour ».'
        : c === 'SAME' ? 'Cette version est déjà installée.'
          : 'Mise à jour impossible : ' + errMsg(e) + '. Réessayez, ou téléchargez-la depuis la page GitHub d’Alerte Panier.');
    } finally {
      installing = false;
      btns.forEach((b) => { b.disabled = false; });
    }
  }
  // manual : bouton « Mettre à jour Alerte Panier » : recherche immédiate, puis installation si une version existe.
  async function checkUpdate(manual, fromTop) {
    if (!NATIVE) {
      if (manual) {
        const r = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration().catch(() => null);
        if (r) { await r.update().catch(() => {}); toast('Vérification faite : la nouvelle version, s’il y en a une, se charge toute seule.'); }
        else toast('La version web se met à jour à chaque ouverture.');
      }
      return;
    }
    if (!manual && (S.prefs.autoUpdate === false || S.mode === 'demo')) return;
    const st = (await kv.get('update')) || {};
    if (!manual && st.at && Date.now() - st.at < AP.UPDATE_EVERY) {
      if (st.last && st.last.available && AP.isNewer(st.last, LOCAL) && !(st.later > Date.now() && st.laterFor === st.last.version + '+' + st.last.build)) updateBanner(st.last);
      renderUpdate(st);
      return;
    }
    const b = $('#updBtn'); if (manual) { b.disabled = true; updProgress('Recherche d’une nouvelle version…'); }
    let found = null;
    try {
      const u = await AP.checkUpdate(LOCAL);
      st.at = Date.now(); st.last = u;
      if (u.available) {
        found = u;
        const later = st.later > Date.now() && st.laterFor === u.version + '+' + u.build;
        if (manual || !later) updateBanner(u);
        const tag = u.version + '+' + u.build;
        if (!manual && LN && S.prefs.notif && st.notified !== tag) {
          st.notified = tag;
          LN.schedule({ notifications: [{ id: 990001, title: 'Mise à jour d’Alerte Panier', body: 'La version ' + u.version + ' est disponible. Ouvrez Alerte Panier et touchez « Mettre à jour ».' }] }).catch(() => {});
        }
      } else if (manual) { updProgress('Alerte Panier est à jour (' + LOCAL.version + ').'); if (fromTop) toast('Alerte Panier est à jour (version ' + LOCAL.version + ').'); }
      await kv.set('update', st);
      renderUpdate(st);
    } catch (e) {
      if (manual) { updProgress('Recherche impossible : ' + errMsg(e) + '. Vérifiez la connexion.'); if (fromTop) toast('Recherche de mise à jour impossible : ' + errMsg(e) + '.'); }
    } finally { if (manual) b.disabled = false; }
    if (manual && found) await installUpdate(found);
  }
  function initUpdates() {
    renderUpdate();
    if (SYS && SYS.addListener) SYS.addListener('updateProgress', (p) => {
      if (!installing || !p) return;
      const pc = p.total > 0 ? Math.min(100, Math.round(p.loaded / p.total * 100)) + ' %' : (p.loaded / 1048576).toFixed(1).replace('.', ',') + ' Mo';
      updProgress('Téléchargement… ' + pc);
    });
    $('#updBtn').addEventListener('click', () => checkUpdate(true));
    $('#topUpd').addEventListener('click', topClick);
    $('#autoUpd').addEventListener('change', (e) => { S.prefs.autoUpdate = e.target.checked; saveP(); if (e.target.checked) checkUpdate(false); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false); });
    if (!NATIVE && !IN_FRAME && 'serviceWorker' in navigator) {
      // Version web : un nouveau service worker a pris la main → proposer de recharger.
      let had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) updateBanner({ web: true }); had = true; });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
      });
    }
    checkUpdate(false);
  }

  /* ---------- Service worker ---------- */
  function registerSW() {
    if (NATIVE) { initNative(); return; } // l'APK embarque déjà tous les fichiers
    if (IN_FRAME || !('serviceWorker' in navigator)) return;
    if (!(location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) return;
    navigator.serviceWorker.register('sw.js').then((r) => { if (S.prefs.notif) registerPeriodic(r); }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'alerts') kv.get('alerts').then((a) => { S.alerts = a || []; renderAlerts(); }); });
  }
  async function registerPeriodic(reg0) {
    try {
      const r = reg0 || await navigator.serviceWorker.ready;
      if (!('periodicSync' in r)) return;
      const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
      if (st.state === 'granted') await r.periodicSync.register('rappels', { minInterval: 4 * 3600000 });
    } catch (e) { /* non pris en charge */ }
  }

  /* ---------- Navigation ---------- */
  function initErgo() {
    // Hauteur de l'en-tête : la barre de recherche se cale juste dessous.
    const top = $('.top'), setH = () => document.documentElement.style.setProperty('--toph', top.offsetHeight + 'px');
    setH(); window.addEventListener('resize', setH);
    // Barre de recherche collée en haut de la liste : repliée en descendant, revenue dès qu'on remonte.
    const bar = $('#toolbar');
    let lastY = window.scrollY, tick = false;
    window.addEventListener('scroll', () => {
      if (tick) return; tick = true;
      requestAnimationFrame(() => {
        tick = false;
        const y = window.scrollY, d = y - lastY;
        if (Math.abs(d) > 6) { bar.classList.toggle('tuck', d > 0 && y > $('#list').offsetTop + 80 && document.activeElement !== $('#q')); lastY = y; }
        bar.classList.toggle('stuck', bar.getBoundingClientRect().top <= top.offsetHeight + 1 && y > 40);
      });
    }, { passive: true });
    // Toucher l'onglet de l'écran affiché ramène en haut.
    $$('.tabs a').forEach((a) => a.addEventListener('click', (e) => {
      if (a.dataset.v === S.view && location.hash.slice(1) === a.dataset.v) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    }));
    // Effacer la recherche d'un geste.
    const q = $('#q'), clr = $('#qClear');
    const sync = () => { clr.hidden = !q.value; };
    q.addEventListener('input', sync);
    clr.addEventListener('click', () => { q.value = ''; sync(); q.dispatchEvent(new Event('input')); q.focus(); });
    // Foyer : formulaire ouvert à la demande.
    $('#profOpen').addEventListener('click', () => openProfile(''));
    $('#profCancel').addEventListener('click', () => { $('#profAdd').hidden = true; $('#profOpen').hidden = (S.prefs.profiles || []).length >= AP.MAX_PROFILES; });
  }
  function showView(v) {
    if (S.view === 'scanner' && v !== 'scanner') stopCam();
    S.view = v;
    VIEWS.forEach((x) => { $('#view-' + x).hidden = x !== v; });
    $$('.tabs a').forEach((a) => { if (a.dataset.v === v || (v === 'ticket' && a.dataset.v === 'scanner')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (v === 'produits') renderProducts();
    if (v === 'ticket') renderTickets();
    if (v === 'magasins') { renderCurrent(); renderStores(); refreshLive(); }
    window.scrollTo(0, 0);
  }
  function route() {
    const h = location.hash.slice(1);
    if (h.indexOf('rappel-') === 0) {
      if (!S.view) showView('rappels');
      if (S.ready) showSheet(h.slice(7)); else S.pending = h.slice(7);
      return;
    }
    hideSheet(); S.sheetPushed = false;
    if (h === 'cartes') { // cartes de fidélité : dans l'écran Magasin
      showView('magasins');
      const s = $('#sectCards'); s.open = true; setTimeout(() => s.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
      return;
    }
    if (h === 'frigo' || h === 'region') { // rubriques de Mes produits et de Magasin
      showView(h === 'frigo' ? 'produits' : 'magasins');
      setTimeout(() => $(h === 'frigo' ? '#frigo' : '#regionT').scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
      return;
    }
    showView(VIEWS.indexOf(h) >= 0 ? h : 'rappels');
  }

  function bind() {
    window.addEventListener('hashchange', route);
    document.addEventListener('error', (e) => { if (e.target && e.target.tagName === 'IMG') e.target.remove(); }, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#sheetWrap').hidden) closeSheet();
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('card')) { e.preventDefault(); open(e.target.dataset.id); }
    });
    document.addEventListener('click', (e) => {
      const fn = e.target.closest('[data-find-name]');
      if (fn) { findByName(fn.dataset.findName); return; }
      if (Tuto.click(e) || Quotidien.click(e) || ticketClick(e) || lotClick(e)) return;
      const t = e.target.closest('[data-ean],[data-zone],[data-mag],[data-eucat],[data-pays],[data-id],[data-cat],[data-follow-cat],[data-alert],[data-close],[data-follow-r],[data-share],[data-follow-code],[data-check],[data-del],[data-name-del],[data-store],[data-hab],[data-habdel],[data-ens],[data-ens-all],[data-try],[data-allerg],[data-intol],[data-prof-edit],[data-prof-del],[data-risque],[data-dem],[data-dem-open],[data-week-off],[data-clear],[data-reload],[data-eupays],[data-eupays-mode],#heroWeek,#readAll,#unstore');
      if (!t) return;
      const d = t.dataset;
      if (t.id === 'readAll') markRead(null);
      else if (t.id === 'heroWeek') showWeek(!S.weekOn);
      else if (d.weekOff !== undefined) showWeek(false);
      else if (d.clear !== undefined) clearFilters();
      else if (d.mag !== undefined) toggleMag(d.mag);
      else if (t.id === 'unstore') { S.prefs.store = null; storesChanged(); }
      else if (d.close !== undefined) closeSheet();
      else if (d.zone) setZone(d.zone);
      else if (d.eucat !== undefined) { S.euCat = d.eucat; S.euShown = 50; renderCats(); renderEU(); }
      else if (d.ean) showEan(d.ean, d.eanT);
      else if (d.reload) reloadZone(d.reload);
      else if (d.eupays !== undefined) { S.euPays = d.eupays; S.euShown = 50; renderCats(); renderEU(); }
      else if (d.eupaysMode !== undefined) { S.euPaysMode = S.euPaysMode === 'co' ? 'nc' : 'co'; S.euPays = ''; S.euShown = 50; renderCats(); renderEU(); }
      else if (d.pays !== undefined) { S.mondePays = d.pays; S.mondeShown = 50; renderCats(); renderMonde(); }
      else if (d.alert) open(d.alert);
      else if (d.id) open(d.id);
      else if (d.cat !== undefined) { S.cat = d.cat; renderCats(); loadList(true); }
      else if (d.followCat) {
        const i = S.prefs.cats.findIndex((x) => AP.sameCat(x, d.followCat));
        if (i >= 0) S.prefs.cats.splice(i, 1); else S.prefs.cats.push(d.followCat);
        saveP(); renderFollowCats();
      }
      else if (d.followR) {
        const r = S.byId.get(d.followR);
        if (!r || !r.gtins.length) { toast('Ce rappel n’indique pas de code-barres à suivre.'); return; }
        r.gtins.forEach((g) => follow(g, r.title));
      }
      else if (d.share) { const r = S.byId.get(d.share); if (r) share(r); }
      else if (d.followCode) follow(d.followCode);
      else if (d.check) { location.hash = 'scanner'; checkCode(d.check); }
      else if (d.nameDel !== undefined) delName(+d.nameDel);
      else if (d.del) { S.products = S.products.filter((p) => p.code !== d.del); kv.set('products', S.products); renderProducts(); veilleSync(); toast('Produit retiré.'); }
      else if (d.store) { const s = S.stores[+d.store]; if (s) { S.prefs.store = { name: s.name, key: s.key, addr: s.addr }; storesChanged(); toast('Magasin choisi : ses rappels passent en tête.'); } }
      else if (d.profEdit) openProfile(d.profEdit);
      else if (d.allerg || d.intol) t.setAttribute('aria-pressed', String(t.getAttribute('aria-pressed') !== 'true'));
      else if (d.profDel) { S.prefs.profiles = (S.prefs.profiles || []).filter((p) => p.id !== d.profDel); saveP(); renderFoyer(); renderList(); renderProducts(); toast('Membre retiré du foyer.'); }
      else if (d.risque) showRisk(d.risque);
      else if (d.dem !== undefined && d.demId) setDem(d.demId, d.dem);
      else if (d.demOpen) open(d.demOpen);
      else if (d.hab) { const s = S.stores[+d.hab]; if (s) toggleHab(s); }
      else if (d.habdel) { const s = (S.prefs.habituels || [])[+d.habdel]; if (s) toggleHab(s); }
      else if (d.ens) {
        const i = S.prefs.enseignes.indexOf(d.ens);
        if (i >= 0) S.prefs.enseignes.splice(i, 1); else S.prefs.enseignes.push(d.ens);
        t.setAttribute('aria-pressed', String(i < 0)); storesChanged();
      }
      else if (d.ensAll !== undefined) { S.ensAll = !S.ensAll; renderEnseignes(); }
      else if (d.try) { $('#code').value = d.try; checkCode(d.try); }
    });
    $('#storeBar').addEventListener('click', () => { location.hash = 'magasins'; });
    let deb = 0;
    const search = () => { if (S.zone === 'eu') { S.euShown = 50; renderEU(); } else if (S.zone === 'monde') { S.mondeShown = 50; renderMonde(); } else loadList(true); };
    $('#q').addEventListener('input', (e) => { clearTimeout(deb); deb = setTimeout(() => { S.q = e.target.value.trim(); search(); }, S.zone === 'fr' ? 380 : 200); });
    $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(deb); S.q = $('#q').value.trim(); $('#q').blur(); search(); });
    $('#more').addEventListener('click', () => { if (S.zone === 'eu') { S.euShown += 50; renderEU(); } else if (S.zone === 'monde') { S.mondeShown += 50; renderMonde(); } else loadList(false); });
    $('#camBtn').addEventListener('click', toggleCam);
    $('#finderIdle').addEventListener('click', toggleCam);
    $('#torchBtn').addEventListener('click', toggleTorch);
    $('#zoomBtn').addEventListener('click', toggleZoom);
    $('#photo').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) scanPhoto(f); });
    $('#manual').addEventListener('submit', (e) => { e.preventDefault(); $('#code').blur(); checkCode($('#code').value); });
    $('#locBtn').addEventListener('click', locate);
    bindTicket();
    document.addEventListener('submit', (e) => { if (e.target && e.target.id === 'lotForm') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); runLot(); } });
    document.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'lotPhoto') { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) readLotPhoto(f); }
      if (e.target && e.target.dataset && e.target.dataset.demFile) { const f = e.target.files && e.target.files[0]; const id = e.target.dataset.demFile; e.target.value = ''; if (f) saveDemPhoto(id, f); }
    });
    $('#checkAll').addEventListener('click', checkAll);
    $('#notif').addEventListener('change', (e) => toggleNotif(e.target.checked).then(() => { saveP(); Quotidien.planDates(); Quotidien.renderStock(); renderVeille(); renderSums(); }));
    $('#bgCheck').addEventListener('change', (e) => { S.prefs.bgCheck = e.target.checked; saveP(); renderVeille(); });
    $('#aFoyer').addEventListener('change', (e) => { S.prefs.alertFoyer = e.target.checked; saveP(); renderSums(); });
    $('#profAdd').addEventListener('submit', addProfile);
    $('#nameForm').addEventListener('submit', addName);
    $('#autoStore').addEventListener('change', (e) => toggleAutoStore(e.target.checked));
    $('#scanDays').addEventListener('change', (e) => { S.prefs.scanDays = +e.target.value; S.history = AP.keepHistory(S.history, S.prefs); kv.set('history', S.history); saveP(); renderProducts(); });
    [['#aProd', 'alertProducts'], ['#aTicket', 'alertTickets'], ['#aStore', 'alertStores'], ['#aCat', 'alertCats']].forEach((x) => $(x[0]).addEventListener('change', (e) => { S.prefs[x[1]] = e.target.checked; saveP(); renderSums(); }));
    $('#idxBtn').addEventListener('click', downloadIndex);
    $('#wipe').addEventListener('click', wipe);
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); S.install = e; $('#installSet').hidden = false; $('#installBtn').hidden = false;
    });
    $('#installBtn').addEventListener('click', async () => {
      if (!S.install) return; S.install.prompt();
      try { await S.install.userChoice; } catch (e) { /* rien */ }
      S.install = null; $('#installBtn').hidden = true;
    });
  }

  init().catch((e) => { console.error(e); toast('Erreur au démarrage de l’application.'); });
})();
