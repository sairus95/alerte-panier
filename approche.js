/* Alerte Panier — alerte à l'approche d'un magasin, même application fermée (APK Android).
   Dépend de core.js (AP). Le téléphone surveille les magasins proches (géorepérage natif,
   plugin LotCheckApproche) ; ce fichier lui transmet, à chaque synchronisation, le nombre
   de rappels en cours par enseigne, et gère le réglage dans l'écran Magasin. */
var Approche = (function () {
  'use strict';
  var TITLES = 3;

  /* ---------- Données envoyées au téléphone ---------- */

  // Enseignes reconnues : [clé, nom, motif]. Le motif est relu tel quel par Java (même syntaxe).
  function brands() {
    return AP.ENSEIGNES.map(function (e) { return [e[0], e[1], e[2].source]; });
  }

  // Par enseigne : rappels en cours qui la citent (n, premiers titres) et rappels à distribution
  // large ou non précisée qui ne la citent pas (other) : ils restent signalés, jamais masqués.
  // 1.19.0 : titres les plus récents d'abord (même ordre que ApprocheRules.summarize, côté téléphone).
  function summary(items) {
    var live = (items || []).filter(function (r) { return r && !r.ended; })
      .sort(function (a, b) { return (AP.parseDate(b.date) || 0) - (AP.parseDate(a.date) || 0); });
    var out = {};
    AP.ENSEIGNES.forEach(function (e) {
      var mine = [], other = 0;
      live.forEach(function (r) {
        if (AP.soldAt(r, e[0])) mine.push(r);
        else if (AP.isBroad(r)) other++;
      });
      if (mine.length) {
        out[e[0]] = { label: e[1], n: mine.length, other: other, titles: mine.slice(0, TITLES).map(function (r) { return r.title; }) };
      }
    });
    return out;
  }

  /* ---------- Application Android ---------- */

  var P = null, st = null, deps = null, busy = false;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function plugin() {
    var C = typeof window !== 'undefined' && window.Capacitor;
    return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.LotCheckApproche || null;
  }

  // deps : { prefs(), save(), latest(), toast(msg), banner(html), chooseStore(store), go(view) } fournis par app.js.
  function init(d) {
    deps = d;
    P = plugin();
    var card = $('#apCard');
    if (!card) return;
    card.hidden = false;
    if (!P) {
      $('#apOn').disabled = true;
      $('#apTxt').textContent = 'Disponible dans l’application Android (APK). Dans le navigateur, le téléphone ne peut pas surveiller les magasins quand l’application est fermée.';
      return;
    }
    $('#apOn').addEventListener('change', function (e) { toggle(e.target.checked); });
    $('#apActs').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ap === 'always') askBackground();
      else if (b.dataset.ap === 'settings') P.openSettings();
      else if (b.dataset.ap === 'test') test();
      else if (b.dataset.ap === 'refresh') P.refreshStores({}).then(function (s) { render(s); deps.toast('Recherche des magasins lancée.'); });
    });
    P.addListener('approach', function (ev) { foreground(ev); });
    P.addListener('open', function () { takePending(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') { status(); takePending(); }
    });
    takePending();
    sync();
  }

  function status() {
    if (!P) return Promise.resolve(null);
    return P.getStatus().then(render).catch(function () { return null; });
  }

  // À chaque synchronisation des rappels : nouveau résumé par enseigne.
  function sync() {
    if (!P || !deps) return Promise.resolve(null);
    var latest = deps.latest(), prefs = deps.prefs();
    var data = { enabled: !!prefs.approche, brands: brands() };
    if (latest && latest.items) { data.summary = summary(latest.items); data.dataAt = latest.at || Date.now(); }
    return P.configure(data).then(render).catch(function () { return null; });
  }

  async function toggle(on) {
    if (busy) return;
    busy = true;
    var prefs = deps.prefs();
    try {
      if (on) {
        var s = await P.getStatus();
        if (!s.available) { deps.toast('Les services Google Play sont nécessaires pour cette alerte.'); $('#apOn').checked = false; return; }
        if (!s.location) s = await P.requestLocation();
        if (!s.location) { deps.toast('Position refusée. Autorisez la position précise dans les réglages Android d’Alerte Panier.'); $('#apOn').checked = false; render(s); return; }
        if (!s.notifications && deps.askNotifications) await deps.askNotifications();
        prefs.approche = true; deps.save();
        await sync();
        if (!s.background) askBackground(true);
      } else {
        prefs.approche = false; deps.save();
        await sync();
        deps.toast('Alerte à l’approche désactivée. Les magasins surveillés ont été effacés.');
      }
    } catch (e) {
      deps.toast('Réglage impossible : ' + (e && e.message ? e.message : 'réessayez.'));
    } finally { busy = false; }
  }

  // Android 10 et plus : autorisation « Toujours » demandée à part, dans les réglages du système.
  async function askBackground(first) {
    try {
      var s = await P.requestBackground();
      render(s);
      if (s.background) { deps.toast('C’est prêt : vous serez prévenu en approchant d’un magasin concerné.'); await sync(); }
      else if (!first) deps.toast('Choisissez « Toujours autoriser » dans Autorisations → Position.');
    } catch (e) { deps.toast(e && e.message ? e.message : 'Autorisation impossible.'); }
  }

  async function test() {
    var prefs = deps.prefs(), sum = summary((deps.latest() || {}).items), key = prefs.store && prefs.store.key;
    if (!key || !sum[key]) key = Object.keys(sum).sort(function (a, b) { return sum[b].n - sum[a].n; })[0];
    if (!key) { deps.toast('Aucun rappel en cours ne cite une enseigne pour le moment : rien à montrer.'); return; }
    var name = prefs.store && prefs.store.key === key ? prefs.store.name : AP.enseigneLabel(key);
    await sync();
    var r = await P.test({ key: key, name: name });
    if (r.shown) deps.toast('Notification d’essai envoyée pour ' + name + '.');
    else deps.toast('Notification impossible (' + r.reason + '). Vérifiez que les notifications sont autorisées.');
  }

  // Application ouverte : l'alerte s'affiche dans l'application plutôt qu'en notification.
  function foreground(ev) {
    if (!ev || !ev.store) return;
    deps.banner('<b>' + esc(ev.title) + '</b><br>' + esc(ev.body) + ' <button class="btn sm primary" type="button" id="apSee">Voir les rappels</button>');
    var b = $('#apSee');
    if (b) b.onclick = function () { deps.banner(''); deps.chooseStore(ev.store); deps.go('rappels'); };
  }

  // Notification touchée : ce magasin devient le magasin courant, ses rappels passent en tête (aucun masqué).
  function takePending() {
    if (!P) return;
    P.takePending().then(function (r) {
      if (r && r.store && r.store.key) { deps.chooseStore(r.store); deps.go('rappels'); deps.toast('Rappels de ' + (r.store.name || AP.enseigneLabel(r.store.key)) + ' en tête de liste.'); }
    }).catch(function () {});
  }

  function render(s) {
    if (!s) return s;
    st = s;
    var on = !!deps.prefs().approche, txt, acts = [];
    $('#apOn').checked = on;
    if (!s.available) txt = 'Les services Google Play sont introuvables sur ce téléphone : l’alerte à l’approche ne peut pas fonctionner.';
    else if (!on) txt = 'Quand vous approchez d’un magasin (environ 300 m) dont l’enseigne est citée par un rappel en cours, une notification vous le signale, même application fermée.';
    else if (!s.location) { txt = 'Position refusée : autorisez la position précise.'; acts.push(['settings', 'Ouvrir les réglages']); }
    else if (!s.background) {
      txt = 'Dernière étape : dans Autorisations → Position, choisissez « Toujours autoriser ». Sans cela, rien ne se passe application fermée.';
      acts.push(['always', 'Autoriser « Toujours »']); acts.push(['settings', 'Réglages d’Alerte Panier']);
    } else {
      txt = s.stores ? s.stores + ' magasin' + (s.stores > 1 ? 's' : '') + ' surveillé' + (s.stores > 1 ? 's' : '') + ' autour de vous.'
        : s.storesAt ? 'Aucun magasin proche n’est cité par un rappel en cours.' : 'Recherche des magasins proches en cours…';
      if (s.storesAt) txt += ' Magasins mis à jour ' + ago(s.storesAt) + ', de nouveau dès que vous vous déplacez.';
      // 1.19.0 : rappels de l'enseigne vérifiés auprès de RappelConso au moment où vous arrivez.
      txt += ' Les rappels de l’enseigne sont vérifiés auprès de RappelConso à votre arrivée' +
        (s.liveAt ? ' (dernière vérification ' + ago(s.liveAt) + ').' : '.');
      if (!s.notifications) { txt += ' ⚠️ Notifications désactivées : autorisez-les pour être prévenu.'; acts.push(['settings', 'Autoriser les notifications']); }
      acts.push(['test', 'Tester la notification']);
      acts.push(['refresh', 'Rechercher les magasins']);
    }
    $('#apTxt').textContent = txt;
    $('#apActs').innerHTML = acts.map(function (a) { return '<button class="btn sm ghost" type="button" data-ap="' + a[0] + '">' + esc(a[1]) + '</button>'; }).join(' ');
    return s;
  }

  function ago(ts) {
    var m = Math.round((Date.now() - ts) / 60000);
    if (m < 60) return 'il y a ' + Math.max(1, m) + ' min';
    if (m < 1440) return 'il y a ' + Math.round(m / 60) + ' h';
    return 'le ' + new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }

  return { brands: brands, summary: summary, init: init, sync: sync, status: status };
})();
if (typeof self !== 'undefined') self.Approche = Approche;
