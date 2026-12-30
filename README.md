# Alerte Panier

*Appelée LotCheck de la version 1.0 à la 1.19 ; de nouveau « Alerte Panier », comme au début du projet, depuis la 1.20.0. Les noms techniques gardent « LotCheck » (identifiant Android `io.github.sairus95.lotcheck`, plugins `LotCheck*`, liens `lotcheck://`) : les changer empêcherait la mise à jour par-dessus l'application installée et ferait perdre les données.*

Application pour téléphone qui avertit des **produits rappelés** : impropres à la consommation, dangereux ou faisant l'objet d'une alerte. Elle relaie les rappels officiels publiés sur [RappelConso](https://rappel.conso.gouv.fr/) et les alertes européennes (Safety Gate, RASFF). Elle ne fabrique jamais sa propre liste.

C'est une application web installable (PWA) : pas de serveur, pas de compte, et vos données restent sur le téléphone.

## Fonctions

- **Scanner un produit** : code-barres par caméra, photo ou saisie. Le résultat est « rappel trouvé » ou « aucun rappel officiel connu », jamais « produit sûr ».
- **Vérifier son lot** : le numéro de lot et la date limite de l'emballage, recopiés ou photographiés, disent si **votre** produit est concerné par le rappel.
- **Vérifier un ticket de caisse** : la photo est lue sur le téléphone (OCR en français), les produits sont comparés aux rappels, puis surveillés pendant 90 jours. Depuis la 1.15.0, Alerte Panier recadre le ticket, retire les ombres, redresse le texte et comprend les libellés abrégés des grandes surfaces (« FRMG BLC », « CRF »).
- **Liste des rappels** : recherche (marque, produit, numéro de lot) et filtres par catégorie, y compris les produits sans code-barres.
- **Filtre par magasin** (1.21.0) : dans l'onglet **France**, une rangée « Magasin » (vos magasins ★ d'abord, puis les enseignes les plus citées, avec leur nombre de rappels en cours). Un toucher met les rappels de l'enseigne en tête ; la distribution large et tous les autres rappels suivent, **aucun n'est masqué**. Combinable avec la catégorie et la recherche ; « Tous » revient à la liste habituelle. Les magasins enregistrés ne changent pas. **1.21.1** : tous les filtres s'additionnent (plusieurs magasins, 7 derniers jours, catégorie, recherche en plusieurs mots) ; correction des catégories, publiées en minuscules par RappelConso, qui ne trouvaient rien une fois combinées, et des alertes par catégorie suivie, application ouverte.
- **Tutoriel** (1.23.0) : toutes les fonctions en 10 chapitres courts, une fois au démarrage (puis seulement les nouveautés après une mise à jour), puis dans Réglages → Tutoriel.
- **Premier lancement guidé** (1.22.0) : 3 étapes, foyer, magasins et département, premier ticket ou produit. Facultatif, à revoir dans Réglages.
- **Frigo et placard** (1.22.0, Mes produits) : dates limites tapées ou photographiées, ajout depuis un scan ou un ticket, notification avant la date (APK) et point du dimanche. Chaque produit rangé est comparé aux rappels, encore 90 jours après avoir été terminé.
- **Veille pour un proche** (1.22.0) : produits et tickets d'un parent ou d'un étudiant ; l'alerte arrive sur votre téléphone (« Un produit de Maman est rappelé »), avec un message prêt à lui envoyer.
- **Tickets qui apprennent** (1.22.0) : vos corrections sont retenues enseigne par enseigne, affichées et annulables. Le texte lu à l'origine reste comparé aux rappels.
- **Ma région** (1.22.0) : la pastille « Ma région » met en tête les rappels dont la zone de vente cite votre département ou votre région ; aucun n'est masqué.
- **Publiés ces 7 derniers jours** (1.17.0) : la pastille jaune compte **toutes** les fiches RappelConso de la semaine (fenêtre glissante de 7 × 24 h), pas seulement les 100 dernières lignes chargées. Un toucher affiche la liste complète, avec recherche, catégories et enseigne mise en avant ; « Voir tous les rappels » revient à la liste habituelle.
- **Liste européenne** (onglet **Europe**) : produits non alimentaires signalés dangereux dans l'Union européenne (Safety Gate) et alertes alimentaires européennes (RASFF), 12 derniers mois, en français, avec recherche et catégories. Le scan et les produits suivis tiennent compte de Safety Gate.
- **Catalogue Open Food Facts** (1.25.0) : chaque lundi, le workflow « Données partagées » extrait de l'export Parquet d'Open Food Facts (~8 Go) les produits vendus en France scannés au moins 5 fois (80 000 au plus : code, nom, marque, quantité ; `scripts/build-off.py`) et publie `off/catalogue-fr.tsv.gz` (~1 Mo, ODbL, fichier séparé des rappels). L'application le garde 7 jours (copie dans l'APK) : nom d'un produit scanné même sans connexion, et **code-barres probable de chaque ligne de ticket** (`AP.ticketProduct` : abréviations, lettres mal lues, quantité imprimée ; aucun code si deux produits différents sont aussi probables), comparé aux codes-barres des fiches de rappel. Une fiche au libellé différent peut ainsi être trouvée (« Produit probable : … · code-barres …, présent dans la fiche »).
- **Alertes complètes application fermée** (1.25.0, APK) : la veille Android (environ toutes les 30 min) compare aussi aux nouveaux rappels français les **codes-barres probables des tickets** surveillés, et, toutes les 6 heures, les produits suivis, scannés et reconnus sur les tickets à l'**index des codes-barres des alertes européennes et hors UE** (`codes/alertes.json`, ~300 Ko, publié chaque matin ; relu seulement s'il a changé, ETag). Notifications « Un de vos produits est signalé dangereux en Europe », « … rappelé hors de l'Union européenne », « Un rappel pourrait concerner un de vos achats ». Une alerte n'est annoncée qu'une fois, par la veille ou par l'application.
- **Fiches sans code-barres** (1.25.1) : environ la moitié des rappels alimentaires en cours n'indiquent aucun code-barres. Après un scan sans résultat, l'application propose la recherche par la marque ou le nom. Les produits pesés dont le code commence par « 02 » sont reconnus.
- **Sources contrôlées** (1.25.0) : RappelConso vérifié chaque jour (champs, export, dates, codes-barres), second passage quotidien des listes, source en retard signalée dans l'application, liens officiels vers l'Italie, le Luxembourg, l'Allemagne, l'Irlande et la FSIS.
- **Collecte renforcée** (1.25.0) : Royaume-Uni (fiche détaillée de chaque alerte : format, lot ou date limite, consigne aux consommateurs, mesures du distributeur ; relue seulement si elle change), Canada (marque tirée du titre), FDA (zone de vente), CPSC (marque du distributeur ou du titre), Nouvelle-Zélande (nouvel essai si la liste est vide, diagnostic dans le journal), Australie et Nouvelle-Zélande (page de protection reconnue et jamais contournée : données de la veille gardées).
- **Actualiser** (1.18.1) : sous les onglets Europe et Monde, date des données affichées et bouton « Actualiser ». Les deux listes sont gardées 6 h sur le téléphone, et retéléchargées après chaque mise à jour de l'application (avant, une nouvelle source, comme l'Australie en 1.18.0, n'apparaissait qu'après ces 6 h).
- **Filtre par pays** (1.17.0) : sous les onglets **Europe** et **Monde**, une rangée « Pays » filtre la liste. Europe : pays qui a signalé l'alerte (France en premier) ou, d'un toucher sur « Signalé par ⇄ », pays de fabrication (« Fabriqué en »), combinable avec la catégorie et la recherche. Monde : Canada, États-Unis, Royaume-Uni. L'onglet France n'a pas de sous-menu pays (RappelConso ne couvre que la France).
- **Monde** (onglet **Monde**) : rappels officiels des 12 derniers mois au Canada (en français), aux États-Unis (FDA, CPSC) et au Royaume-Uni (FSA), avec recherche par pays ; le scan et les produits suivis en tiennent compte. Liens vers les sites de la Suisse, de la Belgique et de l'OCDE.
- **Codes-barres dessinés** : le numéro d'un produit (fiche de rappel, produit suivi, code tapé ou scanné) est redessiné en code-barres EAN-13, EAN-8 ou UPC-A, à montrer en grand à la caisse ou au service client, sans ticket.
- **Mon magasin** : localisation des magasins proches (OpenStreetMap) ou choix des enseignes. Les rappels de l'enseigne passent en tête de liste, **aucun n'est masqué**.
- **Mes magasins habituels** : jusqu'à 5 magasins marqués « ★ Habituel ». Leurs rappels passent en tête et chaque nouveau rappel qui cite leur enseigne déclenche une alerte, même Alerte Panier fermé (APK).
- **Magasin reconnu, application ouverte** (option) : en arrivant dans un magasin, Alerte Panier ouvert le reconnaît après une quarantaine de secondes, met ses rappels en tête et affiche un bandeau.
- **Alerte à l'approche d'un magasin** (APK Android, option) : en approchant d'un magasin dont l'enseigne est citée par un rappel en cours, une notification le signale, **même application fermée**.
- **Alertes application fermée** (APK Android) : le téléphone vérifie lui-même les nouveaux rappels environ toutes les 30 minutes et notifie ceux qui concernent vos produits, magasins, enseignes ou catégories, sans serveur.
- **Membres et intolérances** (1.24.0) : chaque membre a ses allergies, ses intolérances (lactose, gluten, fructose, polyols, histamine, sulfites, phénylalanine, glutamate, caféine) et ses ingrédients à éviter, écrits librement. Fiche modifiable. Correction : « œufs » écrit avec « œ » est reconnu (allergie, recherche, tickets).
- **Mon foyer** : profils (bébé, enfant, femme enceinte, personne âgée, immunité affaiblie, animal, 14 allergènes). Les rappels qui concernent un membre, d'après le texte de la fiche officielle, passent en tête (« Pour Léa ») et déclenchent une alerte prioritaire. Données de santé gardées sur le téléphone.
- **Comprendre le risque** : fiches en langage simple (listeria, salmonelle, E. coli STEC, botulisme, allergène non déclaré, oxyde d'éthylène, corps étranger) : symptômes, délais, bons réflexes, sources officielles citées.
- **Guide du remboursement** : dans chaque fiche, quoi faire, où rapporter, quel justificatif, d'après la fiche officielle ; suivi « À faire / Rapporté, en attente / Remboursé » et photo du justificatif sur le téléphone (Mes produits → Mes démarches).
- **Partager à un proche** : message prêt à envoyer (produit, lots, motif, consigne, lien vers la fiche officielle).
- **Widget d'écran d'accueil** (APK Android) : alertes non lues, rappels en cours dans mes magasins et pour mon foyer, dernier rappel, et deux boutons **Ticket** et **Produit** (1.11.0).
- **Portefeuille de cartes de fidélité** (1.13.0 ; depuis la 1.13.1 dans l'écran **Magasin** → « Mes cartes de fidélité », lien depuis Mes produits) : 20 cartes au plus, ajoutées en photographiant leur code (EAN-13, EAN-8, UPC, Code 128, Code 39, QR, PDF417) ou en tapant le numéro. En caisse : code redessiné sans réseau, luminosité au maximum et écran allumé (APK), numéro en clair. Sous la carte, jamais devant le code : rappels en cours de l'enseigne et rappels vendus partout. Bouton « Montrer ma carte » sur l'écran Magasin et dans le bandeau « Vous êtes chez… ». Les enseignes des cartes peuvent être mises en avant (réglage), les numéros restent sur le téléphone ; export / import en fichier.
- **Widget « Scanner un ticket »** (1.11.0, 2 × 1) : un toucher ouvre Alerte Panier directement sur l'appareil photo ; la photo du ticket est lue et comparée aux rappels. Mêmes raccourcis par **appui long sur l'icône** (« Scanner un ticket », « Scanner un produit »).
- **Mes produits et alertes** : suivi des produits scannés, alertes quand un rappel ou une alerte européenne concerne un produit, quand une fiche mise à jour ajoute votre lot, ou quand un rappel concerne un achat, une enseigne ou une catégorie suivie.
- **Détection renforcée** (1.14.0) : en plus du code-barres exact, trois filets présentés comme des « rappels possibles », à vérifier sur la fiche :
  - **produits sans code-barres** (Mes produits → « Produits sans code-barres ») : vrac, coupe, fruits et légumes, écrits à la main (« comté Juraflore ») et comparés au nom et à la marque de chaque nouveau rappel ; les noms des produits scannés servent aussi pour les rappels qui ne citent aucun code-barres ;
  - **étiquettes de balance** (prix ou poids variable, code commençant par 2) : seul le code article (7 premiers chiffres) est comparé, au scan comme pour les alertes ;
  - **scans récents surveillés** 30 jours (60, 90 ou non dans Réglages → Alertes) même sans « Suivre » : alerte si un rappel est publié après le scan.
- **Hors ligne** : base des codes-barres rappelés téléchargeable pour vérifier en magasin sans réseau.

## Ergonomie (1.12.0)

- **Onglet Santé retiré** : Alerte Panier ne relaie plus les rappels de médicaments et dispositifs médicaux de l'ANSM (onglet, relevé quotidien `donnees.yml`, copie dans l'APK, scripts et tests supprimés ; l'ancien fichier `ansm/` disparaît de la branche `donnees` au prochain passage et la liste gardée sur le téléphone est libérée). Rappels : **France** et **Europe**.
- **Rappels** : bandeau plus compact ; la **recherche et les catégories restent collées sous l'en-tête**, se replient quand on descend et reviennent dès qu'on remonte ; bouton ✕ pour effacer la recherche ; toucher l'onglet affiché ramène en haut.
- **Scanner** : toucher le viseur ouvre la caméra ; boutons « Caméra » et « Photo » sur une ligne.
- **Cadrage du code-barres** (1.12.1) : une seule fenêtre de visée, centrée, à la forme d'un code EAN (environ 1,8 × plus large que haute), l'extérieur assombri, consigne « Placez le code-barres dans le cadre ». La vidéo remplit tout le viseur et la zone analysée correspond exactement à la fenêtre affichée (`AP.scanBox`, `AP.scanRegionFor`). Image en haute définition et mise au point continue quand le téléphone le permet ; boutons **Lampe** et **×2** (zoom, pour viser de plus loin quand le code est flou de près) s'ils sont disponibles. Correction : avec une largeur de zone impaire, le lecteur ne décodait rien ; elle est désormais toujours paire.
- **Mon magasin** : action principale d'abord, puis magasins habituels et enseignes (les 12 plus courantes et celles suivies, « + N autres enseignes » pour le reste) ; les deux options de localisation regroupées dans « Être prévenu en magasin », explications de confidentialité repliées (« Comment ma position est utilisée »).
- **Mes produits** : état vide avec un bouton « Scanner un produit » ; « Vérifier tous mes produits » affiché seulement s'il y a des produits.
- **Réglages** (ancien onglet « Alertes », icône engrenage) : rubriques repliables avec une ligne d'état (Alertes — ouverte —, Mon foyer, Comprendre les risques, Scanner sans réseau, Mises à jour et problèmes, Sources et limites) ; formulaire du foyer derrière « + Ajouter un membre ». Les alertes reçues restent en tête de l'écran Rappels.
- **Barre du haut** : bouton de mise à jour réduit à son icône, avec libellé jaune seulement quand une version est prête.

## Faire évoluer Alerte Panier

Chaque nouvelle version ou fonctionnalité est envoyée sur `main` dès qu'elle est prête (règles détaillées dans `CLAUDE.md`) : version montée dans `package.json`, tests, README et spécification à jour. GitHub publie alors automatiquement le site et l'APK (`v<version>` dans les Releases).

## Mettre en ligne avec GitHub Pages

Le dépôt contient un workflow (`.github/workflows/pages.yml`) qui lance les tests puis publie le site à chaque envoi sur `main`.

1. Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
2. Envoyez un commit sur `main` (ou relancez le workflow dans l'onglet **Actions**).
3. L'application est en ligne à l'adresse `https://<votre-compte>.github.io/<nom-du-depot>/`.

La caméra, la localisation, les notifications et l'installation exigent une adresse **https**, ce que fournit GitHub Pages.

Pour tester sur un ordinateur : `python3 -m http.server 8000` dans le dossier, puis ouvrez http://localhost:8000.

## Application Android (APK)

Le dossier `android/` contient l'application Android (Capacitor 8), qui embarque les fichiers web.

- **Télécharger** : onglet **Releases** du dépôt, fichier `Alerte Panier-<version>.apk`. Il est recompilé et republié automatiquement à chaque envoi sur `main` (workflow `.github/workflows/android.yml`).
- **Installer** : ouvrir l'APK sur le téléphone et autoriser l'installation depuis le navigateur (« sources inconnues »).
- **Compiler soi-même** (Android Studio ou SDK Android + JDK 21) : `npm ci`, puis `npm run android:apk`. L'APK sort dans `android/app/build/outputs/apk/release/`.
- **Signature** : par défaut, l'APK est signé avec la **clé de test** du dépôt (`android/app/lotcheck-test.keystore`), publique, réservée aux essais. Pour une diffusion réelle (Play Store ou mises à jour sûres), créez une clé privée et enregistrez-la dans **Settings → Secrets and variables → Actions** : `LOTCHECK_KEYSTORE_BASE64` (le fichier .keystore en base64), `LOTCHECK_KEYSTORE_PASSWORD`, `LOTCHECK_KEY_ALIAS`, `LOTCHECK_KEY_PASSWORD`. Changer de clé oblige à désinstaller l'ancienne version.
- **Correction 1.10.2 — « Alerte Panier s'arrête systématiquement »** : depuis Android 14, une tâche de fond qui attend le réseau (veille des rappels, recherche des magasins de l'alerte à l'approche) exige la permission `ACCESS_NETWORK_STATE` ; elle manquait, Android levait une `SecurityException` et fermait Alerte Panier en arrière-plan (au redémarrage, à l'installation d'une mise à jour, en se déplaçant). Permission ajoutée, chaque planification et chaque récepteur protégés (l'erreur est notée dans le rapport au lieu d'arrêter l'application), test de non-régression.
- **Rapport de problème** (1.10.1) : si Alerte Panier s'arrête (plantage Java, ou moteur d'affichage arrêté par Android faute de mémoire), la cause est notée sur le téléphone (`CrashReport`, installé par `LotCheckApp`). Au lancement suivant, un bandeau propose **« Envoyer le rapport »** (feuille de partage : version, modèle, Android, WebView, trace de l'erreur, dernières erreurs JavaScript ; aucune donnée personnelle). Bouton **« Signaler un problème »** dans Alertes → Mises à jour. Si le moteur d'affichage s'arrête, l'écran est relancé au lieu de fermer l'application (une fois par minute au plus).
- **Mises à jour automatiques** (depuis la 1.4.0) : au démarrage et au retour dans l'application (deux fois par jour au plus), Alerte Panier interroge GitHub (`releases/latest`). Si une version plus récente existe : bandeau **« Mettre à jour (taille) » / « Plus tard »** (masqué 3 jours) et une notification par version. Produits, tickets et réglages sont conservés.
  - *Bouton « Mise à jour » dans la barre du haut* (depuis la 1.6.0, visible sur tous les écrans) : il devient jaune, « Mettre à jour 1.x.y », quand une version est disponible. Un toucher lance la recherche, puis le téléchargement et l'installation ; sinon « Alerte Panier est à jour ».
  - *Bouton « Mettre à jour Alerte Panier »* (dans **Réglages → Mises à jour et problèmes**, depuis la 1.5.0) : un seul geste. Alerte Panier cherche la nouvelle version, la télécharge lui-même (progression affichée), vérifie que le fichier est bien Alerte Panier en version plus récente, puis ouvre l'installateur d'Android. **Android demande toujours de confirmer** (obligatoire hors Play Store). La première fois, Android demande d'autoriser Alerte Panier à installer des applications (« Autoriser depuis cette source ») : le réglage s'ouvre tout seul. Permission `REQUEST_INSTALL_PACKAGES`.
  - *Mise à jour automatique* (interrupteur, activé par défaut) : recherche deux fois par jour au plus et proposition par bandeau et notification.
  - *Détection* : `version.js` porte la version et le numéro de build, réécrit à la compilation. Les notes de chaque release contiennent une ligne cachée `<!-- lotcheck-build: {"version":"…","build":…} -->`. Chaque envoi sur `main` devient une mise à jour proposée.
  - *Sécurité* : seul un APK des Releases de ce dépôt est proposé ; les mises à jour exigent la même clé de signature.
  - *Une dernière fois à la main* : les téléphones en 1.2.0 ou 1.3.0 installent la 1.4.0 depuis les Releases ; les suivantes sont proposées par l'application.
- **Magasins autour de moi** (« Trouver les supermarchés autour de moi ») : depuis la 1.6.1, seulement les **supermarchés et hypermarchés** (toute enseigne), et les **supérettes et magasins bio d'une enseigne connue** (Carrefour City, Franprix, U Express, Biocoop…). Plus de magasins de jouets, bricolage, animalerie, parfumerie, sport… Le type s'affiche dans la liste. Même règle pour l'alerte à l'approche.
  Détails techniques : dans l'APK, la position vient du téléphone (services Google, sinon dernière position connue) et la recherche OpenStreetMap est envoyée par le téléphone avec un User-Agent et un Referer propres à Alerte Panier (exigés par overpass-api.de depuis juin 2026, sinon erreur HTTP 406). Serveurs essayés l'un après l'autre (1.4.1) : overpass.openstreetmap.fr (France), overpass-api.de, maps.mail.ru (VK), overpass.private.coffee ; second essai après 4 s si un serveur est saturé (429, 502, 503, 504) ; pages d'erreur HTML et délais dépassés reconnus. Si tous échouent, les derniers magasins trouvés au même endroit (moins de 1 km, 60 jours) sont affichés avec leur date. En cas d'échec, le message dit pourquoi (position refusée, localisation coupée, serveur en erreur).
- **Différences avec la version web** : les alertes utilisent les notifications Android, et les nouveaux rappels sont vérifiés aussi application fermée (depuis la 1.9.0, voir « Alertes application fermée »).

## Alerte à l'approche d'un magasin (APK)

Écran **Magasin → « Me prévenir quand j'approche d'un magasin concerné par un rappel, même application fermée »** (désactivé par défaut).

- **Fonctionnement** : géorepérage du système (services Google Play, bibliothèque `play-services-location`). Le téléphone surveille jusqu'à 95 magasins proches (rayon de 300 m) dont l'enseigne est citée par au moins un rappel en cours. L'application, elle, peut rester fermée : c'est Android qui réveille Alerte Panier à l'approche.
- **Notification** : « Carrefour Market République à proximité — 2 rappels en cours citent Carrefour. Vérifiez avant d'acheter. », avec les premiers titres, le nombre de rappels vendus partout (jamais masqués) et la date de la liste. La toucher ouvre Alerte Panier avec ce magasin en tête de liste. Application ouverte : simple bandeau.
- **Pas de harcèlement** : une alerte par magasin toutes les 6 h, par enseigne toutes les 3 h, 6 par jour au plus ; rien en passant devant à plus de ~32 km/h, sauf si l'on reste 2 minutes sur place.
- **Déplacements** : en sortant d'une zone de 0,5 à 2 km, le téléphone cherche de nouveau les magasins (OpenStreetMap, position **arrondie à ~100 m**) dès que le réseau est disponible. Zones remises après un redémarrage ou une mise à jour.
- **Autorisations** : position précise, puis **« Toujours autoriser »** (Android 10 et plus, réglée dans la page des autorisations), et notifications. Bouton « Tester la notification ».
- **Données** : le nombre de rappels par enseigne est envoyé au téléphone à chaque synchronisation, calculé sur **toutes** les fiches en cours (1.19.0). **Vérifié à l'arrivée** (1.19.0) : quand rien d'autre n'empêche l'alerte (vitesse, délais, quota) et que la liste a plus de 30 min, le téléphone redemande à RappelConso toutes les fiches en cours (une requête « export » anonyme, 8 s au plus, hors du fil principal) avant de prévenir ; sans réseau, la dernière liste enregistrée sert. La veille (application fermée) la redemande aussi toutes les 6 h et réinscrit les zones. Une liste plus récente vérifiée par le téléphone n'est pas remplacée par celle de l'application. Liste de plus de 30 jours et aucun réseau : plus d'alerte.
- **Code** : `approche.js` (résumé par enseigne, réglage), `android/app/src/main/java/io/github/sairus95/lotcheck/approche/` (plugin Capacitor `LotCheckApproche`, zones, notifications, recherche des magasins en arrière-plan). Règles testées par `ApprocheRulesTest` (JUnit, lancé par le workflow APK) et `tests/approche.test.js`.
- **Play Store** : la localisation en arrière-plan exige une déclaration et une vidéo de démonstration. Sans effet pour l'APK des Releases.

## Alertes application fermée (APK)

Réglage **Réglages → Alertes → « Vérifier aussi quand Alerte Panier est fermé »** (activé avec les notifications).

- **Fonctionnement** : tâche périodique d'Android (JobScheduler, environ toutes les 30 minutes, réseau requis, conservée après un redémarrage). Le téléphone interroge l'API RappelConso (requête anonyme : fiches publiées depuis la dernière vue) et compare **lui-même** les nouvelles fiches à ce que l'application lui a confié : codes-barres suivis et scannés, enseignes (magasin choisi, magasins habituels, enseignes cochées), catégories suivies. Aucun serveur, aucune donnée personnelle envoyée.
- **Notification** : « Un de vos produits est rappelé », « Nouveau rappel chez Carrefour », « Nouveau rappel : Alimentation » ; au-delà de 3 fiches, une notification qui les résume. La toucher ouvre la fiche (ou les alertes).
- **Sans doublon** : la veille s'arrête quand Alerte Panier est ouvert (il vérifie lui-même toutes les 15 min) ; une fiche déjà annoncée en arrière-plan reste dans Alertes sans seconde notification.
- **Limites** : Android peut espacer les passages en économie d'énergie (Doze), parfois d'une ou plusieurs heures ; les tickets de caisse et les alertes européennes ne sont comparés qu'à l'ouverture.
- **Code** : `android/app/src/main/java/io/github/sairus95/lotcheck/veille/` (plugin Capacitor `LotCheckVeille`, tâche `VeilleJob`, règles `VeilleRules` testées par `VeilleRulesTest`), configuration préparée par `AP.veilleConfig` (`core.js`).
- Des notifications « push » envoyées par un serveur (Firebase) resteraient possibles plus tard pour des alertes encore plus rapides ; elles demandent un compte Firebase et un serveur.

## Magasins habituels et magasin reconnu

- **Magasins habituels** : dans **Magasin**, après « Trouver les supermarchés autour de moi », le bouton **« ☆ Habituel »** ajoute un magasin (5 au plus). La section « Mes magasins habituels » affiche le nombre de rappels en cours qui citent son enseigne. Le téléphone garde le nom, l'enseigne, l'adresse et la position du magasin (arrondie), jamais la vôtre.
- **Rappels du magasin à jour (1.19.0)** : les comptes « rappels en cours qui citent l'enseigne » (bandeau du magasin reconnu, écran Magasin, magasins habituels, bandeau sous la carte de fidélité, résumé envoyé à l'alerte d'approche) portent sur **toutes les fiches encore en cours** et plus seulement sur les 100 dernières. `AP.fetchLive` les demande à RappelConso en une requête « export » (fin de procédure à venir, ou publiées depuis moins de 90 jours, comme `lifecycle`), repli par pages de 100 ; liste gardée sur le téléphone (`kv` « liveRecalls »), redemandée en entrant dans un magasin ou en ouvrant l'écran Magasin si elle a plus de 30 min (6 h sinon), utilisée 24 h au plus (`AP.liveMerge`). Le bandeau se met à jour quand la liste arrive. « Voir les rappels » liste toutes les fiches en cours, l'enseigne en tête, puis tous les autres rappels : rien n'est masqué (bouton « Voir tous les rappels » pour revenir). Essai dans Chromium (RappelConso, OpenStreetMap et position simulés) : 12 rappels de l'enseigne au lieu de 2 parmi les 100 dernières fiches.
- **Magasin reconnu, application ouverte** : option « Reconnaître le magasin où je suis ». Tant qu’Alerte Panier est affiché, la position est suivie sur le téléphone (navigateur : `watchPosition` ; APK : position précise toutes les 20 s), puis arrêtée dès que l'application passe en arrière-plan. Magasins proches recherchés dans OpenStreetMap avec une position arrondie à ~100 m (rayon 800 m), de nouveau après 300 m parcourus ou 7 jours. Présence confirmée après 45 s à moins de 70 à 150 m ; sortie au-delà de 300 m. Le magasin reconnu passe en tête pendant 2 h, avec un bandeau « Vous êtes chez … » une fois par magasin toutes les 6 h. Complète l'alerte à l'approche (APK, application fermée).

## Mon foyer, risques, remboursement, partage, widget

- **Profils** (Réglages → Mon foyer, 8 au plus) : `{ id, name, kind, allergies[], fragile }`. Règles (`AP.foyerRules`) lues **uniquement** dans la fiche officielle :
  - allergie : l'allergène cité dans le motif, les risques, la description ou les préconisations **et** la fiche parle d'allergène ou d'ingrédient non déclaré (le titre n'est pas lu : un « fromage au lait » rappelé pour Listeria ne concerne pas un allergique au lait ; la noix de coco n'est pas un fruit à coque) ;
  - femme enceinte : Listeria, toxoplasme, femmes enceintes citées (priorité haute), salmonelle (à noter) ;
  - bébé : produit ou public bébé, Cronobacter, E. coli STEC, étouffement ou ingestion (haute), Listeria (à noter) ; enfant : STEC, étouffement (haute) ;
  - personne âgée, immunité affaiblie : Listeria, publics cités ; animal : produits pour animaux.
  Priorité haute : groupe « Concerne votre foyer » en tête de liste, pastille « Pour Léa », bloc « Pour votre foyer » dans la fiche, alerte « Rappel important pour votre foyer » (y compris application fermée sur Android). Rien n'est masqué, aucun conseil médical n'est ajouté.
  Alerte Panier Plus (abonnement Google Play, au-delà d'un membre) n'est pas activé : il demande la publication sur le Play Store. Tous les profils sont gratuits dans cette version.
- **Fiches risques** (`AP.RISQUES`, `AP.risquesFor`) : rédigées d'après Santé publique France, l'Institut Pasteur, l'Assurance maladie et la DGCCRF (liens dans chaque fiche). Affichées dans la fiche du rappel (« Comprendre le risque ») et dans Alertes et réglages. Elles complètent les préconisations de la fiche officielle, sans les remplacer ni remplacer un avis médical.
- **Guide du remboursement** (`AP.guideSteps`) : conduite à tenir, modalités de compensation (« même sans ticket » reconnu), contact (lien d'appel), fin de la procédure, ticket de caisse surveillé correspondant. Suivi (`demarches`) et photo du justificatif (`demPhoto:<id>`, JPEG réduit à 1 200 px) dans IndexedDB.
- **Partage** (`AP.shareText`) : feuille de partage d'Android dans l'APK (`LotCheckSysteme.share`), partage du navigateur sinon, ou copie du message.
- **Widget** (`systeme/WidgetProvider`, `res/layout/widget_lotcheck.xml`) : chiffres envoyés par l'application (`LotCheckSysteme.widget`) et par la veille (nouvelles alertes) ; aucune connexion propre ; le toucher ouvre les alertes ; boutons Ticket et Produit.
- **Widget « Scanner un ticket » et raccourcis** (1.11.0, `systeme/TicketWidgetProvider`, `res/xml/shortcuts.xml`) : liens internes `lotcheck://ticket` et `lotcheck://scanner` (`RaccourcisRules`) ; l'application les lit au démarrage ou au retour (`LotCheckSysteme.takeAction`, événement `action`). Ticket : `LotCheckSysteme.captureTicket` ouvre l'appareil photo d'Android (autorisation caméra demandée), redresse la photo et la réduit à 2 000 px, puis la lecture habituelle du ticket démarre. Le bouton « Photographier » de l'écran Ticket utilise aussi cet appareil photo dans l'APK.
- **Sauvegarde Android désactivée** (`allowBackup="false"`) : les données de santé du foyer et le reste des données personnelles ne partent pas dans la sauvegarde Google.

## Portefeuille de cartes de fidélité (1.13.0)

- **Données** : clé locale `cards` (IndexedDB), `{ id, name, key, number, format, color, added }`, 20 au plus (`AP.makeCard`, `AP.putCard`). Seules les enseignes (`AP.cardKeys`, sans numéro) vont dans `prefs.cardKeys` : tri des rappels (`AP.storeKeys`, réglage `cardsInStores`, activé par défaut) et veille application fermée. Aucun numéro dans `AP.veilleConfig` (testé).
- **Ajout** : photo du code (APK : `LotCheckSysteme.captureTicket` ; navigateur : sélecteur de fichier) lue par html5-qrcode avec tous les formats de cartes (`AP.cardFormatOf`), ou saisie (format deviné : EAN si la clé est juste, sinon Code 128, `AP.cardFormatGuess`). Enseigne choisie dans la liste ou « Autre » (nom libre) ; couleur au choix ; noms en texte, sans logo.
- **En caisse** : `lib/jsbarcode.min.js` (EAN, UPC, Code 128, Code 39) et `lib/qrcode.js` (QR), MIT, embarqués ; PDF417 non redessiné (numéro affiché). APK : `LotCheckSysteme.screen({ bright })` (luminosité de la fenêtre au maximum, `FLAG_KEEP_SCREEN_ON`, rétablis en fermant) ; navigateur : Wake Lock. Retour Android = fermer la carte.
- **Bandeau** (`AP.cardBanner`) : mêmes comptes que `AP.storeSummary`, rappels vendus partout signalés, « Aucun rappel en cours ne cite … » sinon ; liste de plus de 30 jours → « à mettre à jour » ; « Voir les rappels » ouvre la liste avec l'enseigne en tête.
- **Vie privée** : numéros jamais envoyés, sauvegarde Android désactivée : **Exporter** (partage ou fichier `cartes-lotcheck.json`) et **Importer** ; suppression d'une carte ou de toutes (double toucher).
- **Tests** : `tests/cartes.test.js` ; essai dans Chromium : EAN-13, Code 128 et QR affichés puis relus par le lecteur de l'application.

## Détection renforcée (1.14.0)

- **Nom** : `AP.nameEntry` prépare un libellé (mots utiles comme pour les tickets, mots faibles à 0,5, marque Open Food Facts après « – »). `AP.nameScore` : deux mots en commun et 60 % des mots du libellé ou de la fiche (un seul mot pour un nom écrit à la main d'un mot) ; marques connues et différentes → aucune correspondance ; produit avec code-barres face à une fiche avec codes-barres → le code tranche, pas de nom. « Forte » si la marque est retrouvée. Noms écrits à la main : `prefs.watchNames` (30 au plus, `AP.cleanNames`).
- **Code article** : `AP.variableKey` (EAN-13 commençant par 2, clé juste, code article non nul). Scan : `AP.lookupVariable` (jeu « codes », plage `gtin >= 2xxxxxx000000 and gtin <= 2xxxxxx999999`), `AP.lookupIndexVariable` hors ligne. Alerte ignorée si la fiche n'est vendue que dans d'autres enseignes que les vôtres (codes propres à chaque enseigne).
- **Scans** : `AP.addScan` garde les 30 derniers scans affichés et ceux encore surveillés (200 au plus) ; `AP.recentScans` ; surveillance ciblée (`watchProducts`) et alertes « Un produit que vous avez scanné est rappelé » pour une fiche publiée **après** le scan (`AP.afterScan`).
- **Au scan** : sans fiche pour ce code, Alerte Panier cherche les rappels sans code-barres de la même marque (`AP.lookupByName`, une requête) et les affiche sous « Rappel sans code-barres au nom proche ».
- **Partout** : `AP.watchSets` + `AP.productHit` (produit suivi > scan > code article > nom), badges sur les cartes de rappel, ligne « Rappel possible » sous un produit suivi, titres d'alerte communs (`AP.whyText`, `AP.hitBody`) à l'application, au service worker et à Android.
- **Android** : `VeilleRules` applique les mêmes règles application fermée (scans, codes article, noms). `AP.veilleConfig` envoie `scans`, `names`, `stop`, `weak`, `shops` ; cas partagés `noms-cas.tsv` écrits par `tests/detection.test.js` et relus en JUnit.
- **Tests** : `tests/detection.test.js`, `tests/data.test.js` (surveillance d'un scan, nom écrit à la main, recherche par code article et par marque), `VeilleRulesTest`.

## Installer la version web sur le téléphone

- **Android (Chrome)** : ouvrez l'adresse, puis Réglages → « Installer l'application », ou menu ⋮ → « Ajouter à l'écran d'accueil ».
- **iPhone (Safari)** : bouton Partager → « Sur l'écran d'accueil ». Les notifications fonctionnent à partir d'iOS 16.4, une fois l'application installée.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `index.html` | Structure des 6 écrans |
| `styles.css` | Apparence (clair et sombre) |
| `version.js` | Version et numéro de build (réécrit à la compilation) : mise à jour automatique |
| `approche.js` | Alerte à l'approche d'un magasin : résumé des rappels par enseigne envoyé au téléphone, réglage (APK) |
| `tuto.js` | Tutoriel : chapitres, ouverture au premier démarrage, liste dans Réglages |
| `quotidien.js` | Au quotidien : premier lancement, frigo et placard, proches, région, corrections de tickets (règles dans `core.js`) |
| `android/.../veille/` | Alertes application fermée : tâche périodique, comparaison sur le téléphone, notifications (APK) |
| `core.js` | Données : API RappelConso (deux jeux), reconnaissance des champs, qualité des codes-barres, synchronisation et surveillance des produits suivis, liste européenne, enseignes, alertes, base hors ligne, tickets, vérification du lot, magasins, mise à jour. Partagé avec le service worker. |
| `app.js` | Interface : listes France et Europe, scanner, ticket de caisse, magasins, mes produits, réglages |
| `sw.js` | Service worker : hors ligne, vérification en arrière-plan, clic sur les notifications |
| `manifest.webmanifest`, `icons/` | Installation sur l'écran d'accueil |
| `lib/html5-qrcode.min.js` | Lecture des codes-barres (licence Apache 2.0) |
| `ocr/fra.js` | Modèle français de Tesseract, utilisé si le CDN est inaccessible |
| `tests/` | Tests (`npm test`) : filtre par magasin (`filtre-magasin.test.js`), rappels du magasin à jour et alerte d'approche vérifiée à l'arrivée (`temps-reel.test.js`, qui écrit aussi les cas lus par `ApprocheRulesTest`), données RappelConso sur une fiche réelle (`data.test.js`), liste européenne sur un rapport réel (`europe.test.js`, `fixtures/`), RASFF (`rasff.test.js`, `build-eu.test.js`), rappels hors UE (`monde.test.js`), codes-barres dessinés (`codebarres.test.js`), interface 1.12.0 (`ergonomie.test.js`), magasin reconnu, magasins habituels et veille (`magasin.test.js`), foyer, risques, remboursement et partage (`foyer.test.js`, qui écrit aussi les cas lus par `VeilleRulesTest`), tickets, lot, magasins, mise à jour, alerte d'approche |
| `android/`, `capacitor.config.json`, `package.json` | Application Android (APK) et sa compilation |
| `scripts/build-web.js` | Copie l'application web dans `www/` pour l'APK |
| `scripts/build-eu.js`, `scripts/safetygate.js`, `scripts/rasff.js` | Liste européenne : rapports Safety Gate et alertes RASFF, traduction, fichier `eu/alertes.json` (workflow `donnees.yml`, branche `donnees`) |
| `docs/specification-technique.md` | Spécification complète et feuille de route |

## Données

Deux jeux RappelConso V2 de data.economie.gouv.fr, chacun pour ce qu'il fait le mieux (chacun se replie sur l'autre) :

| Jeu | Contenu | Utilisé pour |
|---|---|---|
| `rappelconso-v2-gtin-espaces` | Une ligne par fiche, **y compris les fiches sans code-barres** (vrac, automobiles…). Pas de colonne `gtin` : les codes sont dans `identification_produits`. | Liste, recherche, catégories, nouveaux rappels, tickets |
| `rappelconso-v2-gtin-trie` | Une ligne par fiche et par code-barres, colonne `gtin` de type entier (zéros de tête perdus). | Scan, base hors ligne, surveillance des produits suivis |

Ce qui est fait à chaque récupération :

- **Champs** : les noms techniques ne sont pas codés en dur, `core.js` les reconnaît (`RULES`). Après un changement de `RULES`, augmentez `SCHEMA_V` pour que les téléphones relisent les champs. Les vrais noms ont été vérifiés sur une fiche réelle (`tests/data.test.js`) : `id`, `numero_fiche`, `numero_version`, `libelle`, `gtin`, `identification_produits`, `date_publication`, `date_de_fin_de_la_procedure_de_rappel`…
- **Codes-barres** : lus dans la colonne `gtin` ou dans le **premier** sous-champ de chaque produit de `identification_produits` (`GTIN$lot$type de date$date1$date2`), jamais dans un numéro de lot. Les codes impossibles (0, trop courts, mauvaise clé) sont écartés. Les codes internes de magasin (préfixes 02x, 04x, 2xx) et les suites factices sont gardés, mais le scan **avertit** de vérifier marque et nom.
- **Statut** : « en cours » jusqu'à la date de fin de procédure. Sans date de fin valable (absente ou antérieure à la publication), le rappel est considéré en cours **90 jours** après sa publication, puis « fin non communiquée ».
- **Textes** : les champs à valeurs multiples (`|`, `¤`) sont mis en forme, les majuscules remises, les dates écrites à la française.
- **Synchronisation** (`AP.checkNew`) :
  - les 100 dernières fiches, puis **rattrapage** jusqu'à 500 fiches publiées depuis la dernière visite ;
  - **surveillance ciblée** des produits suivis, au plus toutes les 6 h (ou sur « Vérifier tous mes produits ») : une requête groupée par 20 codes, qui trouve aussi les rappels anciens ;
  - **fiche modifiée** (nouvelle version, nouveaux lots) : le lot déjà vérifié comme « absent » est revérifié, avec une alerte « Fiche mise à jour : votre lot est concerné » s'il y figure désormais ;
  - la **base hors ligne** reçoit les codes des nouvelles fiches à chaque passage ;
  - un nouvel essai en cas de serveur saturé (429) ou en panne (5xx).

## Liste européenne (Safety Gate)

Safety Gate (ex-RAPEX) est le système d'alerte rapide de l'Union européenne pour les produits **non alimentaires** dangereux : jouets, cosmétiques, appareils électriques, puériculture, vêtements… Chaque autorité nationale y signale les produits dangereux trouvés et les mesures prises. Données de la Commission européenne, **licence CC0**.

- **Source** : un rapport par semaine (publié le vendredi), en XML, en anglais et en français : `https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/en`. Pas d'export complet ni d'API documentée pour la recherche.
- **Conversion** : `scripts/build-eu.js` (sans dépendance, lecture dans `scripts/safetygate.js`) lit les 52 derniers rapports, prend les identifiants dans le rapport anglais et les textes dans le rapport français (produit, danger), traduit catégories, risques, mesures et pays, et écrit `eu/alertes.json` (~1 Ko par alerte, ~700 Ko compressé pour l'année).
  - Codes-barres : codes collés sans séparateur découpés, chaînes GS1 `(01)…` lues, « Unknown » et clés fausses écartés.
  - Vente en ligne : seulement le nom des plateformes (Amazon, Shein, Cdiscount…), jamais l'identifiant du vendeur.
  - Alerte dont la seule mesure est un refus à la frontière : marquée « Refusé à la frontière » (le produit n'a pas atteint le marché).
- **Publication** : le workflow `donnees.yml` génère le fichier **chaque jour** (et quand les scripts changent) et le publie sur la branche **`donnees`** du dépôt (un seul commit, remplacé chaque jour). Cela ne dépend pas de GitHub Pages. Si la Commission ne répond pas, la version de la veille reste en ligne. L'APK en embarque une copie à sa compilation.
- **Application** (`AP.loadEurope`) : télécharge `https://raw.githubusercontent.com/sairus95/alerte-panier/donnees/eu/alertes.json`, sinon sa copie embarquée, au plus toutes les 6 h, et le garde pour le mode hors ligne. Jamais de retour à des données plus anciennes.
  - Onglet **Europe** dans Rappels : recherche (marque, produit, modèle, code-barres, lot, pays), catégories, fiche détail (danger, risques, mesures, pays qui a signalé, pays d'origine, vente en ligne, lien vers l'alerte officielle).
  - **Scan** : un code-barres signalé en Europe s'affiche, même sans fiche RappelConso (« Produit signalé dangereux en Europe »).
  - **Produits suivis** : alerte « Un de vos produits est signalé dangereux en Europe », une fois par alerte, et mention dans Mes produits.
- Formulation prudente : un produit signalé dans un autre pays n'est pas forcément vendu en France ; l'application invite à comparer marque, modèle, lot et code-barres.
- Le format XML a été vérifié sur le rapport réel 2026-43 (67 alertes, `tests/fixtures/`). Le rapport français n'a pas pu être relevé : s'il manque ou diffère, les textes restent en anglais (« Description disponible en anglais seulement »), les libellés traduits par l'application restent en français.

### Alertes alimentaires européennes (RASFF)

Le RASFF est le système d'alerte rapide de l'Union européenne pour l'**alimentation**, l'alimentation animale et les matériaux au contact des aliments (Commission européenne).

- **Source** : la recherche publique du portail RASFF Window (`webgate.ec.europa.eu/rasff-window`), interrogée par `scripts/rasff.js` page par page jusqu'à 12 mois en arrière.
- **Tri** : les refus à la frontière sont écartés (le produit n'est pas entré dans l'UE). Sont gardées les **alertes** (risque grave, produit sur le marché) et toutes les notifications qui concernent la France (notifiée par la France ou produit d'origine française).
- **Contenu** : sujet (en anglais, tel que publié), catégorie, risque, type de notification, pays qui a signalé, pays d'origine, lien vers la notification officielle. Le RASFF ne publie **ni marque ni lot** : ces alertes ne servent pas au scan, elles signalent un danger sur un type d'aliment.
- **Publication** : dans le même fichier `eu/alertes.json` que Safety Gate (`src: 'rasff'`). Si une des deux sources ne répond pas, ses données de la veille sont gardées ; le fichier indique la fraîcheur de chacune (`sources`).

## Médicaments et dispositifs médicaux

Ils ne sont pas sur RappelConso (rappels publiés par l'ANSM, ansm.sante.fr). L'onglet Santé qui les relayait (1.8.0 à 1.11.0) a été **retiré en 1.12.0**.

## Rappels hors Union européenne (onglet Monde)

- **Sources** (données ouvertes, réutilisation autorisée avec mention de la source) :
  - Canada : jeu « Rappels et avis de sécurité » en français (Santé Canada, ACIA, Transports Canada), Licence du gouvernement ouvert – Canada ; repli sur le jeu anglais ;
  - États-Unis : openFDA, rapports de rappel des aliments et des médicaments (domaine public) ; CPSC, API Recalls des produits de consommation (domaine public, codes UPC) ;
  - Royaume-Uni : Food Standards Agency, alertes alimentaires et allergènes (Open Government Licence v3.0) ;
  - Australie (1.18.0) : Food Standards Australia New Zealand, rappels alimentaires (CC BY 4.0) : liste paginée et page de chaque rappel (rubriques Product, Business, Distributed in, Recall reason, Date marking, Problem, Food safety hazard, What to do) ;
  - Nouvelle-Zélande (1.18.0) : New Zealand Food Safety (Ministry for Primary Industries), rappels alimentaires (CC BY 4.0, « Source : Ministry for Primary Industries ») : liste et page de chaque rappel.
  Pour l'Australie et la Nouvelle-Zélande (pas d'API), les rappels déjà lus sont gardés d'un jour à l'autre et seules les nouvelles pages sont téléchargées (pause de 0,3 s entre deux pages, 80 au plus par passage) ; arrêt au premier rappel de plus de 12 mois.
- **Collecte** : `scripts/monde.js` et `scripts/build-monde.js`, chaque matin par `donnees.yml` → `monde/alertes.json` sur la branche `donnees` (copie embarquée dans l'APK). Une source injoignable garde ses données de la veille. Premier passage réel (14/12/2026) : 1 800 rappels canadiens, 2 184 FDA, 573 CPSC, 137 FSA ; 717 avec code-barres ; ~3,2 Mo.
- **Codes-barres** : colonne UPC de la CPSC ; pour la FDA, seulement les numéros précédés de « UPC », « GTIN » ou « EAN » avec une clé de contrôle juste (jamais un numéro de lot).
- **Application** : onglet Monde, pastilles par pays, fiche avec la source, l'encadré « pas forcément vendu en France » et le lien officiel ; textes américains et britanniques en anglais, tels que publiés. Le scan affiche « Produit rappelé à l'étranger » ; un produit suivi rappelé à l'étranger déclenche une alerte.
- **Sans données ouvertes** : Suisse (Recallswiss : pas d'API publique), Belgique (AFSCA : site protégé par un CAPTCHA, non contourné), OCDE (GlobalRecalls : pas d'accès public aux données, usage commercial soumis à accord), Australie hors aliments (ACCC, Product Safety Australia : CC BY 4.0, mais le site refuse les serveurs de GitHub, HTTP 403, non contourné ; lecteur du flux RSS prêt et testé, désactivé). Liens vers leurs sites ; demandes d'accès aux données à envoyer.

## Codes-barres dessinés

`AP.barcodeSvg` dessine en SVG un EAN-13, un EAN-8 ou un UPC-A (12 chiffres, mêmes barres qu'en EAN-13 avec un 0 devant) à partir du numéro, après contrôle de la clé ; un GTIN-14 commençant par 0 est ramené à 13 chiffres, et les codes de RappelConso privés de leurs zéros de tête sont complétés. Affichage dans les fiches (RappelConso, Europe, Monde), le résultat du scan ou du code tapé, et Mes produits ; toucher le code l'ouvre en grand. Vérifié par un décodeur indépendant (`tests/codebarres.test.js`) et par la lecture ZXing d'une capture d'écran.

## Vérification du lot

Un rappel ne concerne souvent que certains lots ou certaines dates.

1. Bouton **« Vérifier mon lot »** au scan et sous chaque correspondance de ticket, ou bloc **« Mon produit est-il concerné ? »** dans chaque fiche.
2. L'utilisateur recopie ou photographie le lot et la date limite (DLC ou DDM). La photo est lue sur le téléphone.
3. `AP.lotEntries` découpe le champ « identification des produits » de la fiche (GTIN $ lot $ date, produits séparés par `|`) : lots simples ou multiples, plages, préfixes, « tous les lots », dates au jour ou au mois, plages de dates.
4. `AP.lotCheck` rend un verdict prudent : **concerné**, **peut-être concerné** (lot à un caractère près, O/0, I/1…), **lot absent de la fiche**, **fiche sans lot précis** ou **incomplet**. Jamais « produit sûr ».

**Textes en clair (1.20.1)** : la fiche affiche une carte par lot et date (« Numéro de lot : Non indiqué sur la fiche », « Date limite de consommation (DLC) : 02/12/2026 ») et une phrase qui dit quoi regarder (`AP.identItems`, `AP.identIntro`). Les numéros qui ne sont pas de vrais codes-barres sont signalés à part. Fiches à plusieurs produits : chaque produit est lu séparément (`AP.identSegs`) ; avant, le code du 2e produit s'affichait comme une date et n'était pas reconnu. Un produit sans lot est jugé sur sa date, jamais « lot absent » d'office.

Le format réel du champ reste à vérifier sur de vraies fiches RappelConso (voir la spécification, §11).

## Lecture des tickets de caisse

1. **Préparation de la photo (1.15.0, fusionnée en 1.15.1)**, sur le téléphone : photo Android gardée en 3 000 px (`TicketPhoto`), papier repéré sur une petite image et recadré avec une marge (`AP.ocrCrop`), ticket mis à 1 400 px de large depuis la photo en pleine résolution, 5 Mpx au plus (`AP.ocrScale`), ombres et jaunissement retirés par un fond estimé localement (`AP.ocrClean`), texte redressé jusqu'à ±10° (`AP.ocrSkew`, `AP.ocrRotate`). Avant, la photo entière était réduite à 2 200 px : sur un ticket photographié en entier, le texte devenait trop petit.
2. Lecture par [Tesseract.js](https://github.com/naptha/tesseract.js) en mode « bloc de texte » (`tessedit_pageseg_mode` 6) : produit et prix restent sur la même ligne. Le moteur est téléchargé la première fois depuis cdn.jsdelivr.net (quelques Mo), puis mis en cache.
3. `AP.ticketParse` nettoie chaque ligne (`AP.ocrLine` : débris des colonnes, prix et tout ce qui suit, chiffres pris pour des lettres comme « CH0COLAT », `AP.ocrFix` ; un volume « 0,75L » n'est pas un prix). Sur un ticket imprimé en majuscules (décidé sur les lignes qui portaient un prix), il garde dans chaque ligne la plus longue suite de mots en majuscules et retire « EUR », code TVA et bruit ; un ticket en minuscules (Lidl) n'est pas touché, une liste tapée à la main non plus. Il retire totaux, TVA, paiement, adresse, horaires, et détecte la date et l'enseigne : la plus haute sur le ticket, même mal lue (« terRmarché », « IIDI » pour Lidl).
   **1.17.1 (vrai ticket Carrefour Market)** : seules les lignes entre l'en-tête des colonnes (« TVA DESCRIPTION QTE x P.U. MONTANT TTC ») et le premier total ou paiement (« TOTAL ALIMENTAIRE », « 2 ARTICLE(S) TOTAL A PAYER ») sont gardées (`AP.ticketZone`) : en-tête du magasin, TVA, garantie, facture et QR code ne deviennent plus des produits. La colonne des prix est coupée au premier grand écart suivi de centimes, même mal lus (« Ma.65e », « 3.196 » pour 3.19€). Un nombre de 5 chiffres dans un libellé n'est plus pris pour un code postal (« 37.5% » lu « 97088 »), « 8H30 » est reconnu comme une heure (mais pas « 37:88 »), une quantité lue en lettres est remise en chiffres (« T0CL » → 70CL).
4. `AP.ticketMatches` compare chaque ligne aux rappels publiés depuis 60 jours avant l'achat. Un mot de ticket correspond au début d'un mot du rappel (« FROM » → fromage), à une abréviation sans voyelles (« FRMG » → fromage, « BLC » → blanc, « PRC » → porc) ou à un mot de 6 lettres ou plus avec une lettre mal lue (« STRASBOURQ ») ou deux lettres de même forme (1.17.1 : « BACAROT » → Bacardi, paires o/d, i/t, i/l, c/g…) : `AP.tokTicket`. « CRF » = Carrefour. Il faut au moins deux mots en commun couvrant 60 % de la ligne.
5. **« Correspondance forte »** si la marque ou l'enseigne confirme, sinon **« possible »**. Le ticket est surveillé 90 jours au plus.

Banc d'essai (12 photos de tickets de synthèse : pâles, ombrés, inclinés, froissés, ticket entier sur une table, ticket de 25 articles) : 36 produits retrouvés sur 135 avec l'ancienne lecture, 131 avec la préparation de la branche `v1.15.0-lecture-tickets` (seuil local, mode 4), 133 avec celle de `main`, gardée en 1.15.1. Textes OCR dans `tests/fixtures/ocr/`, vrai texte OCR d'un ticket Intermarché dans `tests/ticket.test.js`, vrai ticket Carrefour Market (photo entière et recadrée) dans `tests/fixtures/ocr/vrai-carrefour-market*.txt`, tests dans `tests/ticket-ocr.test.js`. La lecture du lot sur l'emballage garde la préparation simple.

Une correspondance reste une piste à vérifier (lot, date limite), jamais une certitude.

## Limites connues

- **Cartes de fidélité** : certains anciens lecteurs laser de caisse ne lisent pas les écrans (donner le numéro) ; PDF417 non redessiné ; cagnotte et offres des enseignes non reproduites.

- **Alertes application fermée** : APK Android, environ toutes les 30 minutes (espacé par Android en économie d'énergie). Version web : sur Android installé, quelques fois par jour (Periodic Background Sync) ; sur iPhone, à l'ouverture. Des alertes instantanées demanderaient un serveur de notifications push (voir la spécification, §7).
- **Foyer** : lecture par mots-clés de la fiche : un motif rédigé de façon inhabituelle peut échapper ; le profil ne remplace jamais la lecture de la fiche. Les changements de téléphone ne transfèrent pas les données (sauvegarde Android désactivée).
- **Monde** : textes en anglais pour les États-Unis et le Royaume-Uni ; codes-barres pour environ 15 % des rappels (UPC) ; lots du Royaume-Uni absents de la liste (page officielle) ; ~3 Mo à télécharger.
- **Widget** : APK Android seulement ; chiffres à jour à chaque ouverture d’Alerte Panier et à chaque alerte de la veille.
- **Magasin reconnu** : application ouverte et affichée seulement ; dépend de la précision de la position en intérieur et des magasins présents dans OpenStreetMap.
- **Produits sans code-barres** (vrac, coupe) : comparés par le nom et la marque (1.14.0), ce qui reste une piste : un nom trop général (« lait ») donne des rappels possibles sans rapport, un nom rédigé autrement sur la fiche peut échapper.
- **Étiquettes de balance** : la règle « 7 premiers chiffres = article » est la plus courante en France mais pas universelle ; ces codes sont propres à chaque enseigne.
- **Rattrapage** : au-delà de 500 fiches publiées pendant une absence (environ 3 mois), les plus anciennes ne déclenchent pas d'alerte d'enseigne ou de catégorie. Les produits suivis (120 au plus) restent couverts par la surveillance ciblée.
- **Europe** : 12 derniers mois seulement ; environ la moitié des alertes Safety Gate ont un code-barres ; les alertes RASFF n'ont ni marque ni lot, et leur sujet reste en anglais ; pas de rapprochement avec RappelConso (chaque alerte s'affiche avec sa source).
- **Tickets** : la lecture dépend de la photo (reflets, papier très effacé, perspective forte) ; vérifiée sur des tickets de synthèse, pas encore sur de vrais tickets de chaque enseigne. Les marques de distributeur abrégées autres que « CRF » peuvent échapper à la comparaison. Lecture plus longue qu'avant (image plus grande) : une dizaine de secondes de plus sur un téléphone d'entrée de gamme.
- **Médicaments** : non couverts (retirés en 1.12.0) ; voir ansm.sante.fr.
- **Retard de publication** : l'API peut avoir environ 1 h de retard sur le site RappelConso.
- **Mises à jour** : Android demande toujours une confirmation pour installer un APK hors Play Store. Chaque envoi sur `main` produit une mise à jour proposée.
- **Magasins** : dépend des magasins présents dans OpenStreetMap et de la disponibilité des serveurs Overpass publics (saturés à certaines heures).
- **Alerte à l'approche** : APK Android avec services Google Play seulement ; dépend des magasins présents dans OpenStreetMap ; Android peut retarder l'alerte d'une à deux minutes (économie d'énergie).
- **Magasins** : la correspondance repose sur le texte « distributeurs » des fiches, parfois incomplet.

## Sources et mentions

- Rappels : RappelConso (DGCCRF, DGAL, DGEC, DGPR), data.economie.gouv.fr, Licence Ouverte v2.0. Gardez la mention de la source.
- Alertes européennes : Safety Gate, système d'alerte rapide de l'UE pour les produits non alimentaires dangereux, Commission européenne (CC0 1.0) ; RASFF, système d'alerte rapide pour les denrées alimentaires et les aliments pour animaux, Commission européenne (réutilisation autorisée avec mention de la source).
- Fiches risques : rédigées d'après Santé publique France, Institut Pasteur, Assurance maladie (ameli.fr) et DGCCRF ; liens dans chaque fiche.
- Rappels hors UE : gouvernement du Canada (Licence du gouvernement ouvert – Canada) ; FDA et CPSC, États-Unis (domaine public) ; Food Standards Agency, Royaume-Uni (Open Government Licence v3.0).
- Magasins : © contributeurs OpenStreetMap (ODbL).
- Noms des produits scannés : Open Food Facts (ODbL).
- Lecture des codes-barres : html5-qrcode (Apache 2.0). Lecture des tickets : Tesseract.js et modèle `fra` de tesseract-ocr (Apache 2.0).

Application indépendante et non officielle. « Aucun rappel connu » ne garantit pas qu'un produit est sans danger. En cas de symptômes, consultez un médecin. Urgence : 15 ou 112.
