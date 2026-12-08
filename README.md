# LotCheck

Application pour téléphone qui avertit des **produits rappelés** : impropres à la consommation, dangereux ou faisant l'objet d'une alerte. Elle relaie les rappels officiels publiés sur [RappelConso](https://rappel.conso.gouv.fr/) et ne fabrique jamais sa propre liste.

C'est une application web installable (PWA) : pas de serveur, pas de compte, et vos données restent sur le téléphone.

## Fonctions

- **Scanner un produit** : code-barres par caméra, photo ou saisie. Le résultat est « rappel trouvé » ou « aucun rappel officiel connu », jamais « produit sûr ».
- **Vérifier son lot** : le numéro de lot et la date limite de l'emballage, recopiés ou photographiés, disent si **votre** produit est concerné par le rappel.
- **Vérifier un ticket de caisse** : la photo est lue sur le téléphone (OCR en français), les produits sont comparés aux rappels, puis surveillés pendant 90 jours.
- **Liste des rappels** : recherche (marque, produit, numéro de lot) et filtres par catégorie.
- **Mon magasin** : localisation des magasins proches (OpenStreetMap) ou choix des enseignes. Les rappels de l'enseigne passent en tête de liste, **aucun n'est masqué**.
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
- **Différences avec la version web** : les alertes utilisent les notifications Android. Les nouveaux rappels sont vérifiés à l'ouverture et au retour dans l'application (pas encore de vérification quand l'application est fermée).

## Installer la version web sur le téléphone

- **Android (Chrome)** : ouvrez l'adresse, puis Alertes → « Installer sur ce téléphone », ou menu ⋮ → « Ajouter à l'écran d'accueil ».
- **iPhone (Safari)** : bouton Partager → « Sur l'écran d'accueil ». Les notifications fonctionnent à partir d'iOS 16.4, une fois l'application installée.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `index.html` | Structure des 6 écrans |
| `styles.css` | Apparence (clair et sombre) |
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
- **Magasins** : la correspondance repose sur le texte « distributeurs » des fiches, parfois incomplet.

## Sources et mentions

- Rappels : RappelConso (DGCCRF, DGAL, DGEC, DGPR), data.economie.gouv.fr. Gardez la mention de la source.
- Magasins : © contributeurs OpenStreetMap (ODbL).
- Noms des produits scannés : Open Food Facts (ODbL).
- Lecture des codes-barres : html5-qrcode (Apache 2.0). Lecture des tickets : Tesseract.js et modèle `fra` de tesseract-ocr (Apache 2.0).

Application indépendante et non officielle. « Aucun rappel connu » ne garantit pas qu'un produit est sans danger. En cas de symptômes, consultez un médecin. Urgence : 15 ou 112.
