/* Alerte Panier — tutoriel (1.23.0) : toutes les fonctions en chapitres courts. S'ouvre une fois au démarrage, toujours
   possible à passer, puis disponible chapitre par chapitre dans Réglages. Les images sont des exemples fictifs dessinés
   avec les éléments de l'application. */
var Tuto = (function () {
  'use strict';
  let X = null, $ = null, at = 0, first = false, seq = [];
  // Augmenter VERSION et donner « v » au chapitre ajouté : ceux qui ont déjà vu le tutoriel ne voient que les nouveaux.
  const VERSION = 2;
  const ico = (n) => '<svg class="ico"><use href="#i-' + n + '"/></svg>';
  const badge = (c, t) => '<span class="badge ' + c + '">' + t + '</span>';
  const card = (title, meta, badges) => '<div class="card hot"><div><span class="tag">Alimentation</span><h3>' + title + '</h3><p class="meta">' + meta + '</p><div class="badges">' + badges + '</div></div></div>';
  const chip = (t, on) => '<span class="chip"' + (on ? ' aria-pressed="true"' : '') + '>' + t + '</span>';
  const row = (b, s, cls) => '<div class="prod ' + (cls || '') + '"><div><b>' + b + '</b><small>' + s + '</small></div></div>';
  // id, titre court (Réglages), icône, grand titre, image, points [gras, texte], bouton « Essayer » [texte, adresse].
  const CH = [
    { id: 'bienvenue', t: 'Bienvenue', i: 'logo', h: 'Vos courses, vérifiées',
      m: () => '<div class="tu-logo">' + ico('logo') + '</div>',
      p: [['Chaque jour, des produits sont rappelés.', 'Alerte Panier vous dit si l’un d’eux est chez vous.'],
        ['Sources officielles seulement.', 'RappelConso en France, les autorités en Europe et dans le monde.'],
        ['Vos produits, tickets et profils restent sur votre téléphone.', 'Ni compte, ni publicité. Seuls le code-barres scanné et, si vous l’autorisez, votre position servent à interroger les services de rappels et de cartes.']] },
    { id: 'rappels', t: 'Consulter les rappels', i: 'list', h: 'Tous les rappels, les vôtres d’abord', go: ['Voir les rappels', 'rappels'],
      m: () => '<div class="chips">' + chip('France', 1) + chip('Europe') + chip('Monde') + '</div><div class="chips">' + chip('Ma région', 1) + chip('★ Lidl') + chip('Alimentation') + '</div>' + card('Fromage frais aux herbes', 'Exemple', badge('red', 'Chez Lidl') + badge('grey', 'Vendu dans votre région')),
      p: [['France, Europe, Monde.', 'Un onglet par source, avec un filtre par pays.'],
        ['Magasin, région, catégorie, recherche.', 'Les filtres s’additionnent. Le magasin et la région mettent en tête, sans rien masquer.'],
        ['La pastille jaune', 'liste tout ce qui a été publié ces 7 derniers jours.']] },
    { id: 'scanner', t: 'Scanner un produit', i: 'scan', h: 'Un doute ? Scannez', go: ['Scanner un produit', 'scanner'],
      m: () => '<div class="tu-scan"><i></i><svg class="big"><use href="#i-scan"/></svg></div>' + row('Aucun rappel officiel connu', 'Vérifié à l’instant'),
      p: [['Visez le code-barres.', 'Lampe et zoom sont là si votre téléphone les permet ; vous pouvez aussi taper les chiffres.'],
        ['« Suivre ce produit »', 'vous prévient s’il est rappelé plus tard. Vos scans récents sont surveillés 30 jours.'],
        ['Sans réseau en magasin :', 'téléchargez la base hors ligne dans Réglages.'],
        ['Produit sans code-barres :', 'écrivez son nom dans Mes produits.']] },
    { id: 'ticket', t: 'Vérifier un ticket', i: 'receipt', h: 'Un ticket, tous vos achats vérifiés', go: ['Vérifier un ticket', 'ticket'],
      m: () => row('STEAK HACHE 5% 2X125G', 'Correspondance possible : vérifiez le lot', 'bad') + row('YAOURT NAT X4', 'Aucun rappel trouvé'),
      p: [['Photographiez le ticket bien à plat,', 'sur un fond sombre. Il est lu sur votre téléphone.'],
        ['Vos achats sont surveillés 90 jours.', 'Une correspondance est une piste à vérifier, pas une certitude.'],
        ['Corrigez une ligne mal lue :', 'l’application s’en souvient pour le prochain ticket de la même enseigne.']] },
    { id: 'frigo', t: 'Frigo et placard', i: 'basket', h: 'Vos dates limites, sans y penser', go: ['Remplir mon frigo', 'frigo'],
      m: () => row('Yaourts nature', 'Frigo · à consommer jusqu’à demain', 'stk bientot') + row('Jambon blanc', 'Frigo · DLC dépassée : ne plus consommer', 'stk passe'),
      p: [['Ajoutez un produit', 'à la main, depuis un scan ou depuis un ticket. La date se photographie aussi.'],
        ['Vous êtes prévenu avant la date', '(application Android), et le dimanche pour faire le point.'],
        ['« Terminé »', 'retire le produit de la liste, mais les rappels restent surveillés 90 jours.']] },
    { id: 'foyer', t: 'Foyer et proches', i: 'check', h: 'Protégez ceux qui comptent', go: ['Ajouter une personne', 'foyer'],
      m: () => row('Léa', 'Bébé') + row('Maman', 'Proche, vit ailleurs · personne âgée') + '<div class="badges">' + badge('fill', 'Pour Léa') + badge('fill', 'Pour Maman') + '</div>',
      p: [['Bébé, grossesse, personne âgée, animal :', 'les rappels qui les concernent passent en premier.'],
        ['Un proche vit ailleurs ?', 'Notez ses produits ou ses tickets : l’alerte arrive chez vous, avec un message prêt à lui envoyer.'],
        ['Informations de santé :', 'gardées sur ce téléphone. Elles ne remplacent pas l’avis d’un médecin.']] },
    { id: 'intolerances', v: 2, t: 'Allergies et intolérances', i: 'alert', h: 'Allergies et intolérances de chacun', go: ['Remplir mon foyer', 'foyer'],
      m: () => row('Nina', 'Allergies : œufs · intolérances : lactose, gluten · à éviter : kiwi') + '<div class="chips">' + chip('Lactose', 1) + chip('Gluten', 1) + chip('Histamine') + '</div>',
      p: [['Dans Réglages → Mon foyer,', 'ajoutez chaque membre, vous compris, et touchez ses allergies et ses intolérances.'],
        ['Un ingrédient absent de la liste ?', 'Écrivez-le dans « Autre », par exemple « kiwi, tomate ». « Modifier » complète une fiche à tout moment.'],
        ['Un rappel cite cet ingrédient ?', 'Il passe en tête avec la raison, et une alerte vous prévient.'],
        ['Lisez toujours l’étiquette :', 'l’application lit les fiches de rappel, pas la composition des produits.']] },
    { id: 'magasin', t: 'Magasins et cartes', i: 'shop', h: 'En magasin, au bon moment', go: ['Choisir mes magasins', 'magasins'],
      m: () => row('★ Carrefour Market', '3 rappels en cours citent cette enseigne') + '<div class="tu-card"><b>Ma carte</b><span class="tu-bars"></span></div>',
      p: [['Magasins habituels et enseignes :', 'leurs rappels s’affichent en tête et vous alertent.'],
        ['À l’approche d’un magasin', 'concerné, une notification vous prévient (Android, à activer).'],
        ['Cartes de fidélité :', 'rangées ici, à montrer en caisse, avec les rappels de l’enseigne dessous.']] },
    { id: 'alertes', t: 'Alertes et widgets', i: 'bell', h: 'Soyez prévenu, même application fermée', go: ['Régler mes alertes', 'reglages'],
      m: () => '<div class="alert">' + ico('alert') + '<div><b>Un de vos produits est rappelé</b><span>Fromage frais aux herbes</span></div></div>',
      p: [['Activez les notifications', 'dans Réglages, puis choisissez ce qui vous intéresse : produits, tickets, magasins, catégories, foyer.'],
        ['Application fermée,', 'le téléphone vérifie environ toutes les 30 minutes (Android). Vos produits et vos tickets sont aussi comparés aux alertes d’Europe et du monde.'],
        ['Widgets et raccourcis (Android) :', 'scannez un ticket depuis l’écran d’accueil ou par un appui long sur l’icône.']] },
    { id: 'rappele', t: 'Mon produit est rappelé', i: 'alert', h: 'Un rappel vous concerne ? On vous guide',
      m: () => card('Fromage frais aux herbes', 'Lot L2411A', badge('red', 'Rappel en cours')) + '<div class="tu-btns"><span class="btn red sm">Vérifier mon lot</span><span class="btn ghost sm">Partager</span></div>',
      p: [['Vérifiez votre lot,', 'tapé ou photographié : tous les lots ne sont pas toujours concernés.'],
        ['Comprenez le risque :', 'symptômes et bons réflexes, d’après les autorités de santé.'],
        ['Faites-vous rembourser :', 'les étapes, le justificatif et le suivi. Le code-barres s’affiche en grand pour la caisse.'],
        ['En cas de symptômes,', 'consultez un médecin. Urgence : 15 ou 112.']] }
  ];

  function draw() {
    const c = CH[seq[at]], n = seq.length, last = at === n - 1, news = n < CH.length;
    $('#tutoStep').textContent = (news ? 'Nouveauté' + (n > 1 ? 's' : '') : 'Tutoriel') + (n > 1 ? ' · ' + (at + 1) + ' sur ' + n : '');
    $('#tutoBar').style.width = Math.round((at + 1) / n * 100) + '%';
    $('#tutoBody').innerHTML = '<div class="tu-pic" aria-hidden="true">' + c.m() + '</div><h2 id="tutoTitle" tabindex="-1">' + c.h + '</h2><ul class="tu-pts">' +
      c.p.map((x) => '<li><b>' + x[0] + '</b> ' + x[1] + '</li>').join('') + '</ul>' +
      (c.go ? '<button class="linkbtn tu-go" type="button" data-tuto-go="' + c.go[1] + '">' + c.go[0] + ' maintenant</button>' : '');
    $('#tutoBack').hidden = at === 0;
    $('#tutoSkip').textContent = first ? 'Passer' : 'Fermer';
    $('#tutoSkip').hidden = last;
    $('#tutoNext').textContent = last ? (first && !news ? 'Commencer' : 'Terminer') : 'Suivant';
    $('#tuto').scrollTop = 0;
    $('#tutoTitle').focus({ preventScroll: true });
  }
  // list : chapitres à montrer (tous par défaut).
  function open(i, list) { seq = list || CH.map((c, k) => k); at = Math.max(0, Math.min(seq.length - 1, i || 0)); $('#tuto').hidden = false; document.body.style.overflow = 'hidden'; draw(); }
  const hide = () => { $('#tuto').hidden = true; document.body.style.overflow = ''; };
  // go : fonction à essayer tout de suite ; sinon, au premier démarrage, la configuration en 3 étapes suit.
  function close(go) {
    const was = first;
    hide(); first = false; X.kv.set('tuto', { v: VERSION, at: Date.now(), page: at });
    if (go === 'foyer') { location.hash = 'reglages'; setTimeout(() => { const s = $('#sectFoyer'); s.open = true; s.scrollIntoView({ block: 'start' }); }, 80); }
    else if (go) location.hash = go;
    if (go && was) X.toast('Le tutoriel reste disponible dans Réglages.');
    else if (was) X.next();
  }
  const step = (d) => { if (at + d >= seq.length) close(); else if (at + d >= 0) { at += d; draw(); } };
  function click(e) {
    const t = e.target.closest('[data-tuto],[data-tuto-go]'); if (!t) return false;
    if (t.dataset.tutoGo) close(t.dataset.tutoGo); else { first = false; open(+t.dataset.tuto); }
    return true;
  }
  async function start() {
    const seen = await X.kv.get('tuto'), news = seen ? CH.map((c, i) => i).filter((i) => (CH[i].v || 1) > (seen.v || 1)) : null;
    if (seen && !news.length) { X.next(); return; }
    if (['', 'rappels'].indexOf(location.hash.slice(1)) < 0) return; // ouvert depuis une notification ou un widget : la prochaine fois
    first = true; open(0, news);
  }
  function init(ctx) {
    X = ctx; $ = ctx.$;
    $('#tutoList').innerHTML = CH.map((c, i) => '<button class="tu-row" type="button" data-tuto="' + i + '">' + ico(c.i) + '<span>' + c.t + '</span></button>').join('');
    $('#tutoNext').addEventListener('click', () => step(1));
    $('#tutoBack').addEventListener('click', () => step(-1));
    $('#tutoSkip').addEventListener('click', () => close());
    document.addEventListener('keydown', (e) => {
      if ($('#tuto').hidden) return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' && at < seq.length - 1) step(1); else if (e.key === 'ArrowLeft') step(-1);
    });
    let x0 = null, y0 = 0;
    $('#tuto').addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    $('#tuto').addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && !(dx < 0 && at === seq.length - 1)) step(dx < 0 ? 1 : -1);
    }, { passive: true });
    // Widget, raccourci ou notification pendant le tutoriel : on laisse la place, il reviendra au prochain démarrage.
    window.addEventListener('hashchange', () => { if (!$('#tuto').hidden && ['', 'rappels'].indexOf(location.hash.slice(1)) < 0) hide(); });
  }
  return { init, start, click, open, CHAPTERS: CH.map((c) => ({ id: c.id, t: c.t, v: c.v || 1, go: c.go ? c.go[1] : '' })), VERSION };
})();
if (typeof self !== 'undefined') self.Tuto = Tuto;
