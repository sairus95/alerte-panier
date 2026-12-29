/* Alerte Panier — au quotidien (1.22.0) : premier lancement guidé, frigo et placard (dates limites), proches, région,
   corrections de tickets apprises. Règles dans core.js ; app.js fournit l'état et les outils (init). Rien ne quitte le téléphone. */
var Quotidien = (function () {
  'use strict';
  let X = null, S = null, $ = null, esc = null;
  const X_ICO = '<svg class="ico"><use href="#i-x"/></svg>';
  const prochesOf = () => AP.proches(S.prefs);
  const whoName = (id) => AP.whoName(S.prefs, id);

  /* ---------- Pour qui ? ---------- */
  function whoOptions(sel) {
    return '<option value="">Moi</option>' + prochesOf().map((p) => '<option value="' + esc(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('');
  }
  function whoField(id, sel, label) {
    return prochesOf().length ? '<label class="fld">' + (label || 'Pour qui ?') + '<select id="' + id + '">' + whoOptions(sel) + '</select></label>' : '';
  }

  /* ---------- Frigo et placard ---------- */
  function saveStock() {
    S.stock = AP.keepStock(S.stock);
    X.kv.set('stock', S.stock); X.watchChanged(); X.veilleSync(); planDates(); renderStock();
  }
  function recallOf(it) { // rappel en cours trouvé pour ce produit (code-barres, ou nom proche)
    const w = AP.watchSets([it], [], {});
    let best = null;
    X.knownRecalls().some((r) => {
      if (r.ended) return false;
      const h = AP.productHit(r, w, AP.storeKeys(S.prefs));
      if (h && (!best || h.why === 'produit')) best = { r, sure: h.why === 'produit' };
      return !!best && best.sure;
    });
    return best;
  }
  const PLACE_LBL = {}; AP.PLACES.forEach((p) => { PLACE_LBL[p[0]] = p[1]; });
  function item(it) {
    const st = AP.stockState(it), rc = recallOf(it), who = whoName(it.who);
    return '<div class="prod stk ' + st.level + (rc || it.status === 'rappel' ? ' bad' : '') + '"><div><b>' + esc(it.name) + '</b>' +
      '<small>' + esc([PLACE_LBL[it.place], who ? 'pour ' + who : ''].filter(Boolean).join(' · ')) + '</small>' +
      '<small class="stk-date">' + esc(st.text) + '</small>' +
      (rc ? '<small><button class="linkbtn" type="button" data-id="' + esc(rc.r.id) + '">' + (rc.sure ? 'Rappel trouvé' : 'Rappel possible') + ' : ' + esc(rc.r.title) + '</button></small>'
        : it.status === 'rappel' && it.code ? '<small><button class="linkbtn" type="button" data-check="' + esc(it.code) + '">Rappel trouvé pour ce code-barres : vérifier</button></small>' : '') +
      '</div><div class="acts"><button class="btn sm ghost" type="button" data-q="fini" data-qid="' + esc(it.id) + '">Terminé</button>' +
      '<button class="iconbtn" type="button" data-q="modif" data-qid="' + esc(it.id) + '" aria-label="Modifier ' + esc(it.name) + '"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button></div></div>';
  }
  function renderStock() {
    const box = $('#stock'); if (!box) return;
    const act = AP.stockActive(S.stock), soon = AP.stockSoon(S.stock), f = S.stockPlace || '';
    const list = f ? act.filter((x) => x.place === f) : act, done = AP.keepStock(S.stock).filter((x) => x.doneAt);
    $('#stockFilter').innerHTML = act.length ? [['', 'Tout']].concat(AP.PLACES).map((p) => {
      const n = p[0] ? act.filter((x) => x.place === p[0]).length : act.length;
      return p[0] && !n ? '' : '<button class="chip" type="button" data-q="place" data-qv="' + p[0] + '" aria-pressed="' + (f === p[0]) + '">' + p[1] + ' <small>' + n + '</small></button>';
    }).join('') : '';
    box.innerHTML = list.length ? list.slice(0, S.stockAll ? 999 : 8).map(item).join('') +
        (list.length > 8 && !S.stockAll ? '<button class="btn ghost wide" type="button" data-q="tout">Voir les ' + list.length + ' produits</button>' : '')
      : act.length ? '<p class="muted">Rien ici.</p>' : '<p class="muted">Rien de rangé pour l’instant. Ajoutez un produit, ou rangez vos achats depuis un ticket : vous serez prévenu avant la date limite, et si un rappel les concerne.</p>';
    $('#stockDone').textContent = done.length ? done.length + ' produit' + (done.length > 1 ? 's' : '') + ' terminé' + (done.length > 1 ? 's' : '') + ' depuis moins de 90 jours, toujours comparé' + (done.length > 1 ? 's' : '') + ' aux nouveaux rappels.' : '';
    $('#stockSet').hidden = !act.length;
    $('#stockNotif').checked = S.prefs.stockNotif !== false;
    $('#stockWeekly').checked = S.prefs.stockWeekly !== false;
    $('#stockLead').value = String([0, 1, 2, 3].indexOf(S.prefs.stockLead) >= 0 ? S.prefs.stockLead : 1);
    $('#stockInfo').textContent = !X.LN ? 'Les notifications de dates existent dans l’application Android. Ici, les dates proches s’affichent à l’ouverture.'
      : S.prefs.notif ? 'Une notification par jour au plus, à 9 h, même application fermée.' : 'Activez d’abord les notifications dans Réglages → Alertes.';
    // Accueil : les dates proches, sous les alertes de rappel.
    const bar = $('#stockBar'), late = soon.filter((x) => AP.stockState(x).level === 'passe').length;
    bar.hidden = !soon.length;
    bar.innerHTML = soon.length ? '<svg class="ico"><use href="#i-basket"/></svg><span><b>' + (late ? late + ' DLC dépassée' + (late > 1 ? 's' : '') + (soon.length > late ? ', ' + (soon.length - late) + ' à consommer bientôt' : '') : soon.length + ' à consommer bientôt') + '</b> : ' + esc(soon.slice(0, 3).map((x) => x.name).join(', ')) + (soon.length > 3 ? '…' : '') + '</span><span class="go">Voir</span>' : '';
  }
  function sheet(title, body) {
    $('#sheet').innerHTML = '<div class="sh-top"><b>' + esc(title) + '</b><button type="button" data-close aria-label="Fermer">' + X_ICO + '</button></div><div class="sh-body">' + body + '</div>';
    $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden';
    const c = $('#sheet [data-close]'); if (c) c.focus();
  }
  const placeOpts = (sel) => AP.PLACES.map((p) => '<option value="' + p[0] + '"' + (p[0] === sel ? ' selected' : '') + '>' + p[1] + '</option>').join('');
  // it : produit existant ({ id }), ou ébauche ({ name, code }).
  function stockForm(it) {
    it = it || {};
    const place = it.place || AP.guessPlace(it.name || ''), kind = it.kind || (place === 'frigo' ? 'dlc' : 'ddm');
    sheet(it.id ? 'Modifier le produit' : 'Ajouter au frigo ou au placard',
      '<form id="stockForm" class="qform" data-qid="' + esc(it.id || '') + '" data-code="' + esc(it.code || '') + '" data-status="' + esc(it.status || '') + '"><h2 id="sheetTitle" class="h3">' + (it.id ? esc(it.name) : 'Quel produit ?') + '</h2>' +
      '<label class="fld">Nom du produit<input id="sfName" maxlength="80" autocomplete="off" value="' + esc(it.name || '') + '" placeholder="Ex. : yaourts nature"' + (it.code ? '' : ' required') + '></label>' +
      (it.code ? '<p class="muted">Code-barres <span class="code">' + esc(it.code) + '</span></p>' : '') +
      '<div class="lot-grid"><label class="fld">Où ?<select id="sfPlace">' + placeOpts(place) + '</select></label>' + whoField('sfWho', it.who) + '</div>' +
      '<label class="fld">Mention sur l’emballage<select id="sfKind"><option value="dlc"' + (kind === 'dlc' ? ' selected' : '') + '>« À consommer jusqu’au » (DLC)</option><option value="ddm"' + (kind === 'ddm' ? ' selected' : '') + '>« De préférence avant » (DDM)</option></select></label>' +
      '<label class="fld">Date (facultative)<input id="sfUntil" type="date" value="' + esc(it.until || '') + '"></label>' +
      '<label class="btn ghost wide" for="sfPhoto"><svg class="ico"><use href="#i-camera"/></svg><span>Photographier la date</span></label><input id="sfPhoto" type="file" accept="image/*" capture="environment" hidden>' +
      '<div id="sfRead" aria-live="polite"></div>' +
      '<button class="btn primary wide" type="submit">' + (it.id ? 'Enregistrer' : 'Ajouter') + '</button>' +
      (it.id ? '<button class="btn danger wide" type="button" data-q="suppr" data-qid="' + esc(it.id) + '">Ajouté par erreur : supprimer</button>' : '') + '</form>');
  }
  function submitStock(f) {
    const old = S.stock.find((x) => x.id === f.dataset.qid);
    const who = $('#sfWho') ? $('#sfWho').value : (old && old.who) || '';
    const it = AP.makeStock(Object.assign({}, old || {}, { name: $('#sfName').value, code: f.dataset.code, place: $('#sfPlace').value, kind: $('#sfKind').value, until: $('#sfUntil').value, who: who,
      status: old ? old.status : f.dataset.status, checked: old ? old.checked : 0 }));
    if (!it) { X.toast('Écrivez le nom du produit.'); $('#sfName').focus(); return; }
    if (!old && AP.stockActive(S.stock).length >= AP.MAX_STOCK) { X.toast('Liste pleine : ' + AP.MAX_STOCK + ' produits au plus.'); return; }
    S.stock = old ? S.stock.map((x) => (x.id === old.id ? it : x)) : [it].concat(S.stock);
    saveStock(); X.closeSheet();
    const rc = recallOf(it);
    X.toast(rc ? (rc.sure ? 'Attention : un rappel vise ce produit.' : 'Rappel possible au nom proche : vérifiez la fiche.') : old ? 'Modifié.' : it.name + ' rangé : ' + PLACE_LBL[it.place].toLowerCase() + '.');
  }
  async function readDate(file) {
    const box = $('#sfRead'); if (!box) return;
    if (S.tkBusy || S.lotBusy) { X.toast('Lecture déjà en cours…'); return; }
    S.lotBusy = true;
    const say = (t) => { const b = $('#sfRead'); if (b) b.innerHTML = '<p class="muted">' + esc(t) + '</p>'; };
    S.ocrSink = (t) => say(t.replace('du ticket', 'de la date'));
    say('Préparation de la photo…');
    try {
      const got = AP.findDates(await X.readText(file)).filter((d) => d.d), b = $('#sfRead');
      if (!b) return;
      if (!got.length) { say('Aucune date lisible : recopiez-la à la main.'); return; }
      const iso = (d) => d.y + '-' + String(d.m).padStart(2, '0') + '-' + String(d.d).padStart(2, '0');
      const opts = got.map(iso).filter((v, i, a) => a.indexOf(v) === i).slice(0, 4);
      if (!$('#sfUntil').value) $('#sfUntil').value = opts[0];
      b.innerHTML = '<p class="muted">Lu sur la photo : vérifiez que c’est exact.</p><div class="chips wrap">' + opts.map((v) => '<button class="chip" type="button" data-q="date" data-qv="' + v + '">' + esc(X.fmtDate(v)) + '</button>').join('') + '</div>';
    } catch (e) { say('Lecture de la photo impossible ici : recopiez la date à la main.'); }
    finally { S.lotBusy = false; S.ocrSink = null; }
  }
  // Ranger les achats d'un ticket : lignes à cocher, rangement proposé, date à compléter.
  function ticketStock(id) {
    const t = S.tickets.find((x) => x.id === id); if (!t) return;
    const have = new Set(t.stocked || []);
    const rows = t.lines.filter((l) => !have.has(l));
    if (!rows.length) { X.toast('Tous les produits de ce ticket sont déjà rangés.'); return; }
    sheet('Ranger mes achats', '<form id="tkStockForm" class="qform" data-qid="' + esc(t.id) + '"><h2 id="sheetTitle" class="h3">Que garder à l’œil ?</h2>' +
      '<p class="muted">Cochez les produits à suivre. La date est facultative : sans elle, le produit est seulement comparé aux rappels.</p>' +
      rows.map((l) => { const p = AP.guessPlace(l); return '<fieldset class="tks"><label class="tks-name"><input type="checkbox" name="on"' + (p === 'frigo' ? ' checked' : '') + '><span>' + esc(l) + '</span></label>' +
        '<div class="lot-grid"><select name="place" aria-label="Rangement de ' + esc(l) + '">' + placeOpts(p) + '</select><input name="until" type="date" aria-label="Date limite de ' + esc(l) + '"></div></fieldset>'; }).join('') +
      '<p class="fine">Frigo : « à consommer jusqu’au » (DLC). Placard et congélateur : « de préférence avant » (DDM). Modifiable ensuite.</p>' +
      '<button class="btn primary wide" type="submit">Ranger les produits cochés</button></form>');
    $('#tkStockForm').rows = rows;
  }
  function submitTicketStock(f) {
    const t = S.tickets.find((x) => x.id === f.dataset.qid), add = [];
    f.querySelectorAll('fieldset').forEach((el, i) => {
      if (!el.querySelector('[name=on]').checked) return;
      const it = AP.makeStock({ name: f.rows[i], place: el.querySelector('[name=place]').value, until: el.querySelector('[name=until]').value, who: (t && t.who) || '' }, Date.now() + i);
      if (it) { add.push(it); if (t) t.stocked = (t.stocked || []).concat(f.rows[i]); }
    });
    if (!add.length) { X.toast('Cochez au moins un produit.'); return; }
    if (AP.stockActive(S.stock).length + add.length > AP.MAX_STOCK) { X.toast('Liste pleine : ' + AP.MAX_STOCK + ' produits au plus.'); return; }
    S.stock = add.concat(S.stock); X.kv.set('tickets', S.tickets); saveStock(); X.closeSheet();
    X.toast(add.length + ' produit' + (add.length > 1 ? 's rangés' : ' rangé') + ' : à retrouver dans Mes produits.');
  }
  // Notifications de dates (APK) : reprogrammées à chaque changement et à chaque ouverture.
  let planT = 0;
  function planDates() {
    if (!X.LN || S.mode === 'demo') return;
    clearTimeout(planT);
    planT = setTimeout(async () => {
      try {
        const pend = ((await X.LN.getPending()).notifications || []).filter((n) => n.id >= AP.STOCK_NOTIF);
        if (pend.length) await X.LN.cancel({ notifications: pend.map((n) => ({ id: n.id })) });
        const plan = S.prefs.notif ? AP.stockPlan(S.stock, S.prefs) : [];
        if (plan.length) await X.LN.schedule({ notifications: plan.map((p) => ({ id: p.id, title: p.title, body: p.body, extra: { go: 'frigo' }, schedule: { at: new Date(p.at), allowWhileIdle: true } })) });
      } catch (e) { /* notifications refusées : les dates restent affichées dans l'application */ }
    }, 700);
  }

  /* ---------- Proches ---------- */
  function renderProches() {
    const box = $('#proches'); if (!box) return;
    const ps = prochesOf();
    box.innerHTML = ps.map((p) => {
      const n = S.products.filter((x) => x.who === p.id).length + AP.stockActive(S.stock).filter((x) => x.who === p.id).length, k = S.tickets.filter((t) => t.who === p.id).length;
      return '<div class="prod"><div><b>' + esc(p.name) + '</b><small>' + esc(n + ' produit' + (n > 1 ? 's' : '') + (k ? ' · ' + k + ' ticket' + (k > 1 ? 's' : '') : '') + ' surveillé' + (n + k > 1 ? 's' : '')) + '</small></div></div>';
    }).join('');
    $('#procheTxt').textContent = ps.length ? 'Au scan, sur un ticket ou au frigo, choisissez « Pour qui ? ». Si un rappel concerne ces achats, l’alerte arrive ici et un message est prêt à envoyer.'
      : 'Un parent âgé, un étudiant… Ajoutez la personne, puis ses produits ou ses tickets : l’alerte arrive sur votre téléphone, avec un message prêt à lui envoyer.';
    const w = $('#tkWhoBox');
    if (w) { const cur = $('#tkWho').value; w.hidden = !ps.length; $('#tkWho').innerHTML = whoOptions(cur); }
  }
  // Fiche de rappel : proches concernés, message prêt.
  function warnBox(r) {
    if (!prochesOf().length || r.partial) return '';
    const o = AP.ownersOf(r, S.prefs, AP.watchedList(S.products, S.stock), S.tickets);
    return o.names.length ? '<div class="callout foyer"><b>' + 'Peut concerner ' + esc(o.names.join(', ')) + '</b><p>D’après les produits, tickets ou le profil que vous avez enregistrés. Comparez le lot et la date avec la fiche.</p>' +
      o.names.map((n) => '<button class="btn primary wide" type="button" data-q="prevenir" data-qv="' + esc(n) + '" data-qid="' + esc(r.id) + '">Prévenir ' + esc(n) + '</button>').join('') + '</div>' : '';
  }

  /* ---------- Région ---------- */
  function renderRegion() {
    const s = $('#dep'); if (!s) return;
    const cur = S.prefs.dep || '';
    s.innerHTML = '<option value="">Non précisé</option>' + AP.DEPS.map((d) => '<option value="' + d[0] + '"' + (d[0] === cur ? ' selected' : '') + '>' + d[0] + ' · ' + esc(d[1]) + '</option>').join('');
    $('#depInfo').textContent = cur ? 'Région : ' + AP.depRegion(cur) + '. Dans Rappels, la pastille « Ma région » met en tête les rappels vendus près de chez vous. Aucun n’est masqué.'
      : 'Certains rappels ne concernent que quelques départements. Choisissez le vôtre pour les voir en premier.';
  }
  function setDep(v) { S.prefs.dep = AP.depName(v) ? v : ''; if (!S.prefs.dep) S.regOn = false; X.saveP(); renderRegion(); X.renderList(); }

  /* ---------- Tickets qui apprennent ---------- */
  let last = null; // dernière correction automatique, pour l'annuler
  function applyLearn(p) {
    const r = AP.learnApply(p.lines, S.learn, p.store);
    last = r.changes.length || r.ignored.length ? { store: p.store, changes: r.changes, ignored: r.ignored } : null;
    S.tkRead = (S.tkRead || []).concat(r.read);
    showLearn();
    return Object.assign({}, p, { lines: r.lines });
  }
  function showLearn() {
    const b = $('#tkLearn'); if (!b) return;
    const n = AP.learnCount(S.learn);
    $('#learnInfo').hidden = !n;
    $('#learnTxt').textContent = n + ' correction' + (n > 1 ? 's' : '') + ' apprise' + (n > 1 ? 's' : '') + ' sur vos tickets (' + Object.keys(S.learn).map(AP.enseigneLabel).join(', ') + ').';
    if (!last) { b.innerHTML = ''; return; }
    b.innerHTML = '<div class="learn"><b>D’après vos tickets précédents chez ' + esc(AP.enseigneLabel(last.store)) + '</b>' +
      last.changes.map((c, i) => '<p><s>' + esc(c.from) + '</s> → <b>' + esc(c.to) + '</b> <button class="linkbtn" type="button" data-q="annuler" data-qv="' + i + '">Annuler</button></p>').join('') +
      last.ignored.map((l, i) => '<p>Ligne retirée : ' + esc(l) + ' <button class="linkbtn" type="button" data-q="remettre" data-qv="' + i + '">Remettre</button></p>').join('') + '</div>';
  }
  function undoLearn(i, ignored) {
    const ta = $('#tkText'), c = last && (ignored ? { from: last.ignored[i] } : last.changes[i]); if (!c || !c.from) return;
    if (ignored) { ta.value = (ta.value.trim() ? ta.value.replace(/\s+$/, '') + '\n' : '') + c.from; last.ignored.splice(i, 1); S.tkRead.push({ raw: c.from, shown: c.from }); }
    else { ta.value = ta.value.split('\n').map((l) => (l.trim() === c.to ? c.from : l)).join('\n'); last.changes.splice(i, 1); S.tkRead.forEach((x) => { if (x.raw === c.from) x.shown = c.from; }); }
    S.learn = AP.learnForget(S.learn, last.store, c.from); X.kv.set('tkLearn', S.learn);
    if (!last.changes.length && !last.ignored.length) last = null;
    showLearn();
  }
  // À la comparaison : ce que l'utilisateur a changé depuis la lecture. Renvoie [[ligne affichée, texte lu]] pour la comparaison.
  function learnTicket(store, lines) {
    const read = S.tkRead || [];
    if (!read.length) return null;
    const alt = read.filter((x) => x.raw !== x.shown && lines.indexOf(x.shown) >= 0).map((x) => [x.shown, x.raw]);
    const r = AP.learnFrom(S.learn, store, read, lines);
    if (r.added) {
      S.learn = r.learn; X.kv.set('tkLearn', S.learn);
      S.tkRead = lines.map((l) => ({ raw: l, shown: l })); // déjà appris : pas compté deux fois pour le même ticket
      X.toast('Noté pour vos prochains tickets ' + AP.enseigneLabel(store) + '.');
    }
    showLearn();
    return alt;
  }
  function resetTicket() { S.tkRead = null; last = null; showLearn(); }

  /* ---------- Premier lancement ---------- */
  let step = 0;
  const empty = () => !S.products.length && !S.history.length && !S.tickets.length && !S.stock.length && !S.cards.length && !(S.prefs.profiles || []).length && !(S.prefs.enseignes || []).length && !S.prefs.store && !(S.prefs.habituels || []).length;
  async function maybeGuide() {
    if (await X.kv.get('guide')) return;
    if (!empty()) { X.kv.set('guide', { done: Date.now(), auto: true }); return; } // déjà utilisée : pas de guide imposé
    if (['', 'rappels'].indexOf(location.hash.slice(1)) >= 0) openGuide();
  }
  function openGuide() { step = 1; $('#guide').hidden = false; document.body.style.overflow = 'hidden'; drawGuide(); }
  function closeGuide(go) {
    $('#guide').hidden = true; document.body.style.overflow = ''; X.kv.set('guide', { done: Date.now(), step });
    X.settingsChanged();
    if (go) location.hash = go;
  }
  function drawGuide() {
    const g = $('#guideBody'), ps = S.prefs.profiles || [];
    $('#guideStep').textContent = 'Étape ' + step + ' sur 3';
    $('#guideBar').style.width = Math.round(step / 3 * 100) + '%';
    if (step === 1) {
      g.innerHTML = '<h2 id="guideTitle" tabindex="-1">Qui voulez-vous protéger ?</h2><p>Bébé, grossesse, allergie, personne âgée, animal : les rappels qui les concernent passeront en premier. Vous pouvez passer cette étape.</p>' +
        (ps.length ? '<div class="plist">' + ps.map((p) => '<div class="prod"><div><b>' + esc(p.name) + '</b><small>' + esc([X.kindLabel(p.kind), p.proche ? 'proche' : '', AP.profileFood(p)].filter(Boolean).join(' · ')) + '</small></div><button class="btn sm ghost" type="button" data-q="gretire" data-qid="' + esc(p.id) + '">Retirer</button></div>').join('') + '</div>' : '') +
        (ps.length < AP.MAX_PROFILES ? '<form id="gForm" class="qform"><label class="fld">Prénom ou surnom<input id="gName" maxlength="30" autocomplete="off" required></label>' +
        '<label class="fld">Profil<select id="gKind">' + AP.KINDS.map((k) => '<option value="' + k[0] + '">' + esc(k[1]) + '</option>').join('') + '</select></label>' +
        '<details class="more"><summary>Ajouter des allergies ou intolérances</summary><p class="muted">Allergies</p><div class="chips wrap" id="gAll">' + AP.ALLERGENES.map((a) => '<button class="chip" type="button" data-allerg="' + a[0] + '" aria-pressed="false">' + esc(a[1]) + '</button>').join('') + '</div><p class="muted">Intolérances</p><div class="chips wrap" id="gIntol">' +
        AP.INTOLERANCES.map((a) => '<button class="chip" type="button" data-intol="' + a[0] + '" aria-pressed="false">' + esc(a[1]) + '</button>').join('') + '</div><label class="fld">Autre<input id="gAutres" maxlength="200" autocomplete="off" placeholder="Ex. : kiwi, tomate"></label></details>' +
        '<label class="switch"><input type="checkbox" id="gProche"><span>Cette personne vit ailleurs : je veille pour elle</span></label>' +
        '<button class="btn ghost wide" type="submit">Ajouter cette personne</button></form>' : '') +
        '<p class="fine">Ces informations de santé restent sur ce téléphone et ne sont envoyées nulle part. En ajoutant une personne, vous acceptez leur enregistrement ici ; vous pouvez les effacer à tout moment.</p>';
    } else if (step === 2) {
      const on = S.prefs.enseignes || [];
      g.innerHTML = '<h2 id="guideTitle" tabindex="-1">Où faites-vous vos courses ?</h2><p>Les rappels de ces enseignes s’afficheront en premier et déclencheront une alerte. Aucun autre rappel n’est masqué.</p>' +
        '<div class="chips wrap">' + AP.ENSEIGNES.slice(0, S.gAll ? 99 : 12).map((e) => '<button class="chip" type="button" data-q="gens" data-qv="' + e[0] + '" aria-pressed="' + (on.indexOf(e[0]) >= 0) + '">' + esc(e[1]) + '</button>').join('') +
        (S.gAll ? '' : '<button class="chip more" type="button" data-q="gplus">Plus d’enseignes</button>') + '</div>' +
        '<label class="fld">Votre département (facultatif)<select id="gDep"><option value="">Non précisé</option>' + AP.DEPS.map((d) => '<option value="' + d[0] + '"' + (d[0] === S.prefs.dep ? ' selected' : '') + '>' + d[0] + ' · ' + esc(d[1]) + '</option>').join('') + '</select></label>' +
        '<p class="fine">Votre position n’est pas demandée ici. Vous pourrez chercher les magasins proches dans l’onglet Magasin.</p>';
    } else {
      g.innerHTML = '<h2 id="guideTitle" tabindex="-1">Vérifiez un premier produit</h2><p>Prenez un ticket de caisse récent, ou un produit de votre cuisine.</p>' +
        '<label class="switch"><input type="checkbox" id="gNotif"' + (S.prefs.notif ? ' checked' : '') + '><span>M’avertir par une notification si un rappel me concerne</span></label>' +
        '<button class="guide-go" type="button" data-q="gva" data-qv="ticket"><svg class="ico"><use href="#i-receipt"/></svg><span><b>Un ticket de caisse</b><small>Tous vos achats d’un coup, surveillés 90 jours</small></span></button>' +
        '<button class="guide-go" type="button" data-q="gva" data-qv="scanner"><svg class="ico"><use href="#i-scan"/></svg><span><b>Un produit</b><small>Le code-barres de l’emballage</small></span></button>';
    }
    $('#guideBack').hidden = step === 1;
    $('#guideNext').textContent = step === 3 ? 'Plus tard' : step === 1 && !ps.length ? 'Passer' : 'Continuer';
    $('#guideLater').hidden = step === 3;
    $('#guide').scrollTop = 0;
    const h = $('#guideTitle'); if (h) h.focus({ preventScroll: true });
  }
  function guideAdd() {
    const name = $('#gName').value.trim(); if (!name) return false;
    const all = Array.from(document.querySelectorAll('#gAll [aria-pressed="true"]')).map((b) => b.dataset.allerg);
    S.prefs.profiles = (S.prefs.profiles || []).concat([AP.newProfile(name, $('#gKind').value, all, false, $('#gProche').checked,
      Array.from(document.querySelectorAll('#gIntol [aria-pressed="true"]')).map((b) => b.dataset.intol), $('#gAutres').value)]).slice(0, AP.MAX_PROFILES);
    X.saveP(); return true;
  }

  /* ---------- Gestes ---------- */
  function click(e) {
    const t = e.target.closest('[data-q]'); if (!t) return false;
    const a = t.dataset.q, id = t.dataset.qid, v = t.dataset.qv;
    if (a === 'ajout') stockForm({ name: t.dataset.name || '', code: t.dataset.code || '', status: t.dataset.status || '', who: t.dataset.who || '' });
    else if (a === 'modif') stockForm(S.stock.find((x) => x.id === id));
    else if (a === 'fini') {
      const it = S.stock.find((x) => x.id === id); if (!it) return true;
      it.doneAt = Date.now(); saveStock();
      X.toast('Terminé. Un rappel publié dans les 90 jours vous sera quand même signalé.');
    } else if (a === 'suppr') { S.stock = S.stock.filter((x) => x.id !== id); saveStock(); X.closeSheet(); X.toast('Supprimé.'); }
    else if (a === 'place') { S.stockPlace = v; renderStock(); }
    else if (a === 'tout') { S.stockAll = true; renderStock(); }
    else if (a === 'date') $('#sfUntil').value = v;
    else if (a === 'ticket') ticketStock(id);
    else if (a === 'proche') { location.hash = 'reglages'; setTimeout(() => { const s = $('#sectFoyer'); s.open = true; $('#profOpen').click(); if ($('#pProche')) $('#pProche').checked = true; s.scrollIntoView({ block: 'start' }); }, 80); }
    else if (a === 'prevenir') { const r = S.byId.get(id); if (r) X.sendText('Rappel de produit', AP.warnText(r, X.ficheUrl(r), v)); }
    else if (a === 'region') X.toggleRegion();
    else if (a === 'annuler') undoLearn(+v, false);
    else if (a === 'remettre') undoLearn(+v, true);
    else if (a === 'oublier') { S.learn = {}; last = null; X.kv.set('tkLearn', {}); showLearn(); X.toast('Corrections oubliées.'); }
    else if (a === 'guide') openGuide();
    else if (a === 'gretire') { S.prefs.profiles = S.prefs.profiles.filter((p) => p.id !== id); X.saveP(); drawGuide(); }
    else if (a === 'gens') { const l = S.prefs.enseignes || (S.prefs.enseignes = []), i = l.indexOf(v); if (i >= 0) l.splice(i, 1); else l.push(v); t.setAttribute('aria-pressed', String(i < 0)); X.saveP(); }
    else if (a === 'gplus') { S.gAll = true; drawGuide(); }
    else if (a === 'gva') closeGuide(v);
    return true;
  }
  function submit(e) {
    const f = e.target; if (!f || ['stockForm', 'tkStockForm', 'gForm'].indexOf(f.id) < 0) return;
    e.preventDefault();
    if (f.id === 'stockForm') submitStock(f); else if (f.id === 'tkStockForm') submitTicketStock(f); else if (guideAdd()) drawGuide();
  }
  function change(e) {
    const t = e.target, id = t && t.id;
    if (id === 'sfPhoto') { const f = t.files && t.files[0]; t.value = ''; if (f) readDate(f); }
    else if (id === 'sfPlace') $('#sfKind').value = t.value === 'frigo' ? 'dlc' : 'ddm';
    else if (id === 'dep' || id === 'gDep') setDep(t.value);
    else if (id === 'gNotif') X.toggleNotif(t.checked).then(() => { t.checked = !!S.prefs.notif; planDates(); });
    else if (id === 'stockNotif' || id === 'stockWeekly') { S.prefs[id] = t.checked; X.saveP(); planDates(); }
    else if (id === 'stockLead') { S.prefs.stockLead = +t.value; X.saveP(); planDates(); }
    else if (t && t.dataset && t.dataset.prodWho) {
      const p = S.products.find((x) => x.code === t.dataset.prodWho);
      if (p) { p.who = t.value; X.kv.set('products', S.products); X.veilleSync(); renderProches(); X.toast(t.value ? 'Surveillé pour ' + whoName(t.value) + '.' : 'Surveillé pour vous.'); }
    }
  }
  async function init(ctx) {
    X = ctx; S = ctx.S; $ = ctx.$; esc = ctx.esc;
    S.stock = AP.keepStock((await X.kv.get('stock')) || []);
    S.learn = (await X.kv.get('tkLearn')) || {};
    document.addEventListener('submit', submit);
    document.addEventListener('change', change);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#guide').hidden) closeGuide(); });
    // Widget, raccourci ou notification : le guide laisse la place et reviendra au prochain démarrage.
    window.addEventListener('hashchange', () => { if (!$('#guide').hidden && ['', 'rappels', 'reglages'].indexOf(location.hash.slice(1)) < 0) { $('#guide').hidden = true; document.body.style.overflow = ''; } });
    $('#guideNext').addEventListener('click', () => {
      if (step === 1 && $('#gName') && $('#gName').value.trim()) guideAdd(); // nom saisi sans toucher « Ajouter »
      if (step === 3) closeGuide(); else { step++; drawGuide(); }
    });
    $('#guideBack').addEventListener('click', () => { step--; drawGuide(); });
    $('#guideLater').addEventListener('click', () => closeGuide());
    $('#stockBar').addEventListener('click', () => { location.hash = 'frigo'; });
    render(); planDates();
  }
  function render() { renderStock(); renderProches(); renderRegion(); showLearn(); }
  return { init, render, renderStock, renderProches, click, maybeGuide, planDates, applyLearn, learnTicket, resetTicket, warnBox, whoField, whoOptions };
})();
if (typeof self !== 'undefined') self.Quotidien = Quotidien;
