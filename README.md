# LotCheck

Application pour téléphone qui avertit des **produits rappelés** : impropres à la consommation, dangereux ou faisant l'objet d'une alerte. Elle relaie les rappels officiels publiés sur [RappelConso](https://rappel.conso.gouv.fr/) et ne fabrique jamais sa propre liste.

C'est une application web installable (PWA) : pas de serveur, pas de compte, et vos données restent sur le téléphone.

## Fonctions

- **Scanner un produit** : code-barres par caméra, photo ou saisie. Le résultat est « rappel trouvé » ou « aucun rappel officiel connu », jamais « produit sûr ».
- **Vérifier son lot** : le numéro de lot et la date limite de l'emballage, recopiés ou photographiés, disent si **votre** produit est concerné par le rappel.
- **Vérifier un ticket de caisse** : la photo est lue sur le téléphone (OCR en français), les produits sont comparés aux rappels, puis surveillés pendant 90 jours.
- **Liste des rappels** : recherche (marque, produit, numéro de lot) et filtres par catégorie.
- **Mon magasin** : localisation des magasins proches (OpenStreetMap) ou choix des enseignes. Les rappels de l'enseigne passent en tête de liste, **aucun n'est masqué**.
- **Alerte à l'approche d'un magasin** (APK Android, option) : en approchant d'un magasin dont l'enseigne est citée par un rappel en cours, une notification le signale, **même application fermée**.
- **Mes produits et alertes** : suivi des produits scannés, alertes quand un rappel concerne un produit, un achat, une enseigne ou une catégorie suivie.
- **Hors ligne** : base des codes-barres rappelés téléchargeable pour vérifier en magasin sans réseau.

## Faire évoluer LotCheck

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

- **Télécharger** : onglet **Releases** du dépôt, fichier `LotCheck-<version>.apk`. Il est recompilé et republié automatiquement à chaque envoi sur `main` (workflow `.github/workflows/android.yml`).
- **Installer** : ouvrir l'APK sur le téléphone et autoriser l'installation depuis le navigateur (« sources inconnues »).
- **Compiler soi-même** (Android Studio ou SDK Android + JDK 21) : `npm ci`, puis `npm run android:apk`. L'APK sort dans `android/app/build/outputs/apk/release/`.
- **Signature** : par défaut, l'APK est signé avec la **clé de test** du dépôt (`android/app/lotcheck-test.keystore`), publique, réservée aux essais. Pour une diffusion réelle (Play Store ou mises à jour sûres), créez une clé privée et enregistrez-la dans **Settings → Secrets and variables → Actions** : `LOTCHECK_KEYSTORE_BASE64` (le fichier .keystore en base64), `LOTCHECK_KEYSTORE_PASSWORD`, `LOTCHECK_KEY_ALIAS`, `LOTCHECK_KEY_PASSWORD`. Changer de clé oblige à désinstaller l'ancienne version.
- **Mises à jour automatiques** (depuis la 1.4.0) : au démarrage et au retour dans l'application (deux fois par jour au plus), LotCheck interroge GitHub (`releases/latest`). Si une version plus récente existe : bandeau **« Mettre à jour (taille) » / « Plus tard »** (masqué 3 jours) et une notification par version. Produits, tickets et réglages sont conservés.
  - *Bouton « Mise à jour » dans la barre du haut* (depuis la 1.6.0, visible sur tous les écrans) : il devient jaune, « Mettre à jour 1.x.y », quand une version est disponible. Un toucher lance la recherche, puis le téléchargement et l'installation ; sinon « LotCheck est à jour ».
  - *Bouton « Mettre à jour LotCheck »* (en haut de **Alertes et réglages**, depuis la 1.5.0) : un seul geste. LotCheck cherche la nouvelle version, la télécharge lui-même (progression affichée), vérifie que le fichier est bien LotCheck en version plus récente, puis ouvre l'installateur d'Android. **Android demande toujours de confirmer** (obligatoire hors Play Store). La première fois, Android demande d'autoriser LotCheck à installer des applications (« Autoriser depuis cette source ») : le réglage s'ouvre tout seul. Permission `REQUEST_INSTALL_PACKAGES`.
  - *Mise à jour automatique* (interrupteur, activé par défaut) : recherche deux fois par jour au plus et proposition par bandeau et notification.
  - *Détection* : `version.js` porte la version et le numéro de build, réécrit à la compilation. Les notes de chaque release contiennent une ligne cachée `<!-- lotcheck-build: {"version":"…","build":…} -->`. Chaque envoi sur `main` devient une mise à jour proposée.
  - *Sécurité* : seul un APK des Releases de ce dépôt est proposé ; les mises à jour exigent la même clé de signature.
  - *Une dernière fois à la main* : les téléphones en 1.2.0 ou 1.3.0 installent la 1.4.0 depuis les Releases ; les suivantes sont proposées par l'application.
- **Magasins autour de moi** (« Trouver les supermarchés autour de moi ») : depuis la 1.6.1, seulement les **supermarchés et hypermarchés** (toute enseigne), et les **supérettes et magasins bio d'une enseigne connue** (Carrefour City, Franprix, U Express, Biocoop…). Plus de magasins de jouets, bricolage, animalerie, parfumerie, sport… Le type s'affiche dans la liste. Même règle pour l'alerte à l'approche.
  Détails techniques : dans l'APK, la position vient du téléphone (services Google, sinon dernière position connue) et la recherche OpenStreetMap est envoyée par le téléphone avec un User-Agent et un Referer propres à LotCheck (exigés par overpass-api.de depuis juin 2026, sinon erreur HTTP 406). Serveurs essayés l'un après l'autre (1.4.1) : overpass.openstreetmap.fr (France), overpass-api.de, maps.mail.ru (VK), overpass.private.coffee ; second essai après 4 s si un serveur est saturé (429, 502, 503, 504) ; pages d'erreur HTML et délais dépassés reconnus. Si tous échouent, les derniers magasins trouvés au même endroit (moins de 1 km, 60 jours) sont affichés avec leur date. En cas d'échec, le message dit pourquoi (position refusée, localisation coupée, serveur en erreur).
- **Différences avec la version web** : les alertes utilisent les notifications Android. Les nouveaux rappels sont vérifiés à l'ouverture et au retour dans l'application (pas encore de vérification quand l'application est fermée).

## Alerte à l'approche d'un magasin (APK)

Écran **Magasin → « Me prévenir quand j'approche d'un magasin concerné par un rappel, même application fermée »** (désactivé par défaut).

- **Fonctionnement** : géorepérage du système (services Google Play, bibliothèque `play-services-location`). Le téléphone surveille jusqu'à 95 magasins proches (rayon de 300 m) dont l'enseigne est citée par au moins un rappel en cours. L'application, elle, peut rester fermée : c'est Android qui réveille LotCheck à l'approche.
- **Notification** : « Carrefour Market République à proximité — 2 rappels en cours citent Carrefour. Vérifiez avant d'acheter. », avec les premiers titres, le nombre de rappels vendus partout (jamais masqués) et la date de la liste. La toucher ouvre LotCheck avec ce magasin en tête de liste. Application ouverte : simple bandeau.
- **Pas de harcèlement** : une alerte par magasin toutes les 6 h, par enseigne toutes les 3 h, 6 par jour au plus ; rien en passant devant à plus de ~32 km/h, sauf si l'on reste 2 minutes sur place.
- **Déplacements** : en sortant d'une zone de 0,5 à 2 km, le téléphone cherche de nouveau les magasins (OpenStreetMap, position **arrondie à ~100 m**) dès que le réseau est disponible. Zones remises après un redémarrage ou une mise à jour.
- **Autorisations** : position précise, puis **« Toujours autoriser »** (Android 10 et plus, réglée dans la page des autorisations), et notifications. Bouton « Tester la notification ».
- **Données** : le nombre de rappels par enseigne est envoyé au téléphone à chaque synchronisation. Si LotCheck n'a pas été ouvert depuis 30 jours, les alertes s'arrêtent (liste trop ancienne).
- **Code** : `approche.js` (résumé par enseigne, réglage), `android/app/src/main/java/io/github/sairus95/lotcheck/approche/` (plugin Capacitor `LotCheckApproche`, zones, notifications, recherche des magasins en arrière-plan). Règles testées par `ApprocheRulesTest` (JUnit, lancé par le workflow APK) et `tests/approche.test.js`.
- **Play Store** : la localisation en arrière-plan exige une déclaration et une vidéo de démonstration. Sans effet pour l'APK des Releases.

## Installer la version web sur le téléphone

- **Android (Chrome)** : ouvrez l'adresse, puis Alertes → « Installer sur ce téléphone », ou menu ⋮ → « Ajouter à l'écran d'accueil ».
- **iPhone (Safari)** : bouton Partager → « Sur l'écran d'accueil ». Les notifications fonctionnent à partir d'iOS 16.4, une fois l'application installée.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `index.html` | Structure des 6 écrans |
| `styles.css` | Apparence (clair et sombre) |
| `version.js` | Version et numéro de build (réécrit à la compilation) : mise à jour automatique |
| `approche.js` | Alerte à l'approche d'un magasin : résumé des rappels par enseigne envoyé au téléphone, réglage (APK) |
| `core.js` | Données : API RappelConso, reconnaissance des champs, enseignes, alertes, base hors ligne, lecture et rapprochement des tickets. Partagé avec le service worker. |
| `app.js` | Interface : liste, scanner, ticket de caisse, magasins, mes produits, réglages |
| `sw.js` | Service worker : hors ligne, vérification en arrière-plan, clic sur les notifications |
| `manifest.webmanifest`, `icons/` | Installation sur l'écran d'accueil |
| `lib/html5-qrcode.min.js` | Lecture des codes-barres (licence Apache 2.0) |
| `ocr/fra.js` | Modèle français de Tesseract, utilisé si le CDN est inaccessible |
| `tests/` | Tests des tickets, du rapprochement et de la vérification du lot (`node --test tests/*.test.js`) |
| `android/`, `capacitor.config.json`, `package.json` | Application Android (APK) et sa compilation |
| `scripts/build-web.js` | Copie l'application web dans `www/` pour l'APK |
| `docs/specification-technique.md` | Spécification complète et feuille de route |

## Données

- Jeu de données : `rappelconso-v2-gtin-espaces` sur data.economie.gouv.fr, avec repli sur `rappelconso-v2-gtin-trie`.
- Les noms techniques des champs ne sont pas codés en dur : `core.js` les reconnaît d'après leur nom ou leur libellé (`RULES`). Si un champ s'affiche vide alors qu'il existe sur RappelConso, ajoutez son nom dans `RULES`.

## Vérification du lot

Un rappel ne concerne souvent que certains lots ou certaines dates.

1. Bouton **« Vérifier mon lot »** au scan et sous chaque correspondance de ticket, ou bloc **« Mon produit est-il concerné ? »** dans chaque fiche.
2. L'utilisateur recopie ou photographie le lot et la date limite (DLC ou DDM). La photo est lue sur le téléphone.
3. `AP.lotEntries` découpe le champ « identification des produits » de la fiche (GTIN $ lot $ date, produits séparés par `|`) : lots simples ou multiples, plages, préfixes, « tous les lots », dates au jour ou au mois, plages de dates.
4. `AP.lotCheck` rend un verdict prudent : **concerné**, **peut-être concerné** (lot à un caractère près, O/0, I/1…), **lot absent de la fiche**, **fiche sans lot précis** ou **incomplet**. Jamais « produit sûr ».

Le format réel du champ reste à vérifier sur de vraies fiches RappelConso (voir la spécification, §11).

## Lecture des tickets de caisse

1. La photo est réduite, passée en niveaux de gris, puis lue par [Tesseract.js](https://github.com/naptha/tesseract.js) sur le téléphone. Le moteur est téléchargé la première fois depuis cdn.jsdelivr.net (quelques Mo), puis mis en cache.
2. `AP.ticketParse` garde les lignes de produits (retire prix, totaux, TVA, paiement, adresse, horaires) et détecte l'enseigne et la date.
3. `AP.ticketMatches` compare chaque ligne aux rappels publiés depuis 60 jours avant l'achat. Un mot abrégé correspond au début d'un mot du rappel (« FROM » → fromage). Il faut au moins deux mots en commun couvrant 60 % de la ligne.
4. **« Correspondance forte »** si la marque ou l'enseigne confirme, sinon **« possible »**. Le ticket est surveillé 90 jours au plus.

Une correspondance reste une piste à vérifier (lot, date limite), jamais une certitude.

## Limites connues

- **Alertes application fermée** : sur Android installé, vérification quelques fois par jour (Periodic Background Sync). Sur iPhone, à l'ouverture. Des alertes instantanées demandent un petit serveur de notifications push (voir la spécification, §7).
- **Produits sans code-barres** (vrac, coupe) : à chercher par nom ; rarement identifiables sur un ticket.
- **Tickets** : la lecture dépend de la photo (papier pâli, froissé, reflets). Les marques de distributeur abrégées peuvent échapper à la comparaison.
- **Médicaments** : absents de RappelConso (rappelés par l'ANSM), non inclus.
- **Retard de publication** : l'API peut avoir environ 1 h de retard sur le site RappelConso.
- **Mises à jour** : Android demande toujours une confirmation pour installer un APK hors Play Store. Chaque envoi sur `main` produit une mise à jour proposée.
- **Magasins** : dépend des magasins présents dans OpenStreetMap et de la disponibilité des serveurs Overpass publics (saturés à certaines heures).
- **Alerte à l'approche** : APK Android avec services Google Play seulement ; dépend des magasins présents dans OpenStreetMap ; Android peut retarder l'alerte d'une à deux minutes (économie d'énergie).
- **Magasins** : la correspondance repose sur le texte « distributeurs » des fiches, parfois incomplet.

## Sources et mentions

- Rappels : RappelConso (DGCCRF, DGAL, DGEC, DGPR), data.economie.gouv.fr. Gardez la mention de la source.
- Magasins : © contributeurs OpenStreetMap (ODbL).
- Noms des produits scannés : Open Food Facts (ODbL).
- Lecture des codes-barres : html5-qrcode (Apache 2.0). Lecture des tickets : Tesseract.js et modèle `fra` de tesseract-ocr (Apache 2.0).

Application indépendante et non officielle. « Aucun rappel connu » ne garantit pas qu'un produit est sans danger. En cas de symptômes, consultez un médecin. Urgence : 15 ou 112.
