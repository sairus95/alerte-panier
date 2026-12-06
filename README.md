# Alerte Panier

Application pour téléphone qui avertit des **produits rappelés** : impropres à la consommation, dangereux ou faisant l'objet d'une alerte. Elle relaie les rappels officiels publiés sur [RappelConso](https://rappel.conso.gouv.fr/) et ne fabrique jamais sa propre liste.

C'est une application web installable (PWA) : pas de serveur, pas de compte, et vos données restent sur le téléphone.

## Fonctions

- **Scanner un produit** : code-barres par caméra, photo ou saisie. Le résultat est « rappel trouvé » ou « aucun rappel officiel connu », jamais « produit sûr ».
- **Vérifier un ticket de caisse** : la photo est lue sur le téléphone (OCR en français), les produits sont comparés aux rappels, puis surveillés pendant 90 jours.
- **Liste des rappels** : recherche (marque, produit, numéro de lot) et filtres par catégorie.
- **Mon magasin** : localisation des magasins proches (OpenStreetMap) ou choix des enseignes. Les rappels de l'enseigne passent en tête de liste, **aucun n'est masqué**.
- **Mes produits et alertes** : suivi des produits scannés, alertes quand un rappel concerne un produit, un achat, une enseigne ou une catégorie suivie.
- **Hors ligne** : base des codes-barres rappelés téléchargeable pour vérifier en magasin sans réseau.

## Mettre en ligne avec GitHub Pages

Le dépôt contient un workflow (`.github/workflows/pages.yml`) qui lance les tests puis publie le site à chaque envoi sur `main`.

1. Dans le dépôt : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
2. Envoyez un commit sur `main` (ou relancez le workflow dans l'onglet **Actions**).
3. L'application est en ligne à l'adresse `https://<votre-compte>.github.io/<nom-du-depot>/`.

La caméra, la localisation, les notifications et l'installation exigent une adresse **https**, ce que fournit GitHub Pages.

Pour tester sur un ordinateur : `python3 -m http.server 8000` dans le dossier, puis ouvrez http://localhost:8000.

## Installer sur le téléphone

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
| `tests/` | Tests de la lecture des tickets et du rapprochement (`node --test tests/*.test.js`) |
| `docs/specification-technique.md` | Spécification complète et feuille de route |

## Données

- Jeu de données : `rappelconso-v2-gtin-espaces` sur data.economie.gouv.fr, avec repli sur `rappelconso-v2-gtin-trie`.
- Les noms techniques des champs ne sont pas codés en dur : `core.js` les reconnaît d'après leur nom ou leur libellé (`RULES`). Si un champ s'affiche vide alors qu'il existe sur RappelConso, ajoutez son nom dans `RULES`.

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
