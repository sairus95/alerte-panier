# Spécification technique — Application de rappel de produits

*Version 1.25.1 — 30 décembre 2026 (produits pesés en « 02 », recherche par le nom après un scan sans résultat, §6.21)*
*Version 1.25 — 29 décembre 2026 (sources : collecte renforcée, catalogue Open Food Facts, alertes complètes application fermée, contrôle quotidien de RappelConso, §6.18 à §6.20)*
*Version 1.24 — 29 décembre 2026 (membres du foyer : intolérances, ingrédients libres, modification ; « œufs » reconnu, §6.17)*
*Version 1.23 — 29 décembre 2026 (tutoriel de toutes les fonctions au démarrage, §6.16)*
*Version 1.22 — 29 décembre 2026 (au quotidien : premier lancement guidé, frigo et placard, proches, tickets qui apprennent, région, §6.15)*
*Version 1.21.1 — 22 décembre 2026 (filtres additionnés : catégories comparées sans majuscules, plusieurs magasins, 7 derniers jours, §6.3.5)*
*Version 1.21 — 22 décembre 2026 (filtre par magasin dans la liste des rappels, §6.3.5)*
*Version 1.20.1 — 21 décembre 2026 (textes de rappel en clair, fiches à plusieurs produits lues séparément, §6.5 ter)*
*Version 1.20 — 21 décembre 2026 : l'application s'appelle de nouveau **Alerte Panier** (nom affiché, fichier APK `AlertePanier-<version>.apk`, notifications, widgets), à la demande de l'utilisateur. Les noms techniques « LotCheck » restent (identifiant Android `io.github.sairus95.lotcheck`, plugins `LotCheckSysteme` / `LotCheckApproche` / `LotCheckVeille`, liens `lotcheck://`, base `alerte-panier`), pour que la mise à jour s'installe par-dessus sans perte de données. Dans la suite du document, « LotCheck » désigne la même application.*

*Version 1.19 — 19 décembre 2026 (rappels du magasin à jour selon le lieu : liste complète des rappels en cours, alerte d'approche vérifiée à l'arrivée, §6.3.4)*
*Version 1.18.1 — 14 décembre 2026 (listes Europe et Monde retéléchargées après une mise à jour de l'application, bouton « Actualiser », §6.14)*
*Version 1.18 — 14 décembre 2026 (onglet Monde : Australie et Nouvelle-Zélande, §6.14)*
*Version 1.17.1 — 14 décembre 2026 (lecture d'un vrai ticket Carrefour Market : liste des produits bornée par l'en-tête des colonnes et le total, colonne des prix, lettres de même forme, §12.1)*
*Version 1.17 — 14 décembre 2026 (pastille « publiés ces 7 derniers jours » : compte exact et liste complète de la semaine, §6.12 ; sous-menu pays Europe et Monde, §6.13)*
*Version 1.16 — 14 décembre 2026 (rappels hors UE : Canada, États-Unis, Royaume-Uni §6.10 ; codes-barres dessinés §6.11)*
*Version 1.15.1 — 14 décembre 2026 (fusion des deux 1.15.0 sur les tickets : préparation de main gardée, nettoyage des lignes et enseigne mal lue de la branche v1.15.0-lecture-tickets ajoutés, §12.1)*
*Version 1.15 — 13 décembre 2026 (lecture des tickets de grandes surfaces : recadrage, ombres, redressement, mode bloc, mots abrégés ou mal lus, §12.1 point 6)*
*Version 1.14 — 12 décembre 2026 (détection renforcée : produits sans code-barres par le nom, étiquettes de balance par le code article, scans récents surveillés, §6.1 bis)*
*Version 1.13.1 — 12 décembre 2026 (cartes de fidélité déplacées dans l'écran Magasin, §12.1.1)*
*Version 1.13 — 12 décembre 2026 (portefeuille de cartes de fidélité, §12.1.1)*
*Version 1.12.1 — 12 décembre 2026 (cadrage du code-barres : fenêtre unique alignée sur la zone analysée, dimensions paires, lampe et zoom, §6.1)*
*Version 1.12 — 12 décembre 2026 (onglet Santé et source ANSM retirés §6.8 ; ergonomie de l'interface §6.9)*
*Version 1.11.1 — 12 décembre 2026 (cartes de fidélité dématérialisées, option secondaire non planifiée, §12.1.1 ; réalisée en 1.13)*
*Version 1.11 — 11 décembre 2026 (widget « Scanner un ticket », boutons du widget, raccourcis de l'icône, appareil photo natif pour le ticket, §6.8.1)*
*Version 1.10.3 — 11 décembre 2026 (onglet Santé vide : historique de 12 mois lu dans la liste du site de l'ANSM, §6.8 point 3 bis)*
*Version 1.10.2 — 11 décembre 2026 (arrêts en arrière-plan corrigés : permission ACCESS_NETWORK_STATE exigée par JobScheduler depuis Android 14, planifications et récepteurs protégés, §6.5 bis)*
*Version 1.10.1 — 11 décembre 2026 (rapport de problème et relance après arrêt du moteur d'affichage, §6.5 bis)*
*Version 1.10 — 11 décembre 2026 (profils du foyer §12.2.1 ; fiches risques et guide du remboursement §12.3.1 ; partage et widget §6.8.1)*
*Version 1.9 — 11 décembre 2026 (alertes application fermée sur Android §6.4.1 ; magasins habituels §6.3.2 ; magasin reconnu application ouverte §6.3.3)*
*Version 1.8 — 10 décembre 2026 (alertes alimentaires européennes RASFF §6.7.1 ; rappels de médicaments et dispositifs médicaux de l'ANSM §6.8)*
*Version 1.7 — 10 décembre 2026 (acquisition des données renforcée : champs vérifiés, deux jeux RappelConso, codes-barres contrôlés, rattrapage, surveillance des produits suivis, revérification des lots §2, §5, §6.5 ; liste européenne Safety Gate §6.7)*
*Version 1.6.1 — 10 décembre 2026 (recherche limitée aux supermarchés, §6.3 point 7)*
*Version 1.6 — 10 décembre 2026 (bouton de mise à jour dans la barre du haut, §6.6)*
*Version 1.5 — 8 décembre 2026 (bouton de mise à jour en un geste, §6.6)*
*Version 1.4.1 — 8 décembre 2026 (serveurs OpenStreetMap fiabilisés, §6.3 point 7)*
*Version 1.4 — 8 décembre 2026 (mise à jour automatique de l'APK §6.6 ; recherche des magasins réparée §6.3)*
*Version 1.3 — 8 décembre 2026 (alerte à l'approche d'un magasin, application fermée, voir §6.3.1)*
*Version 1.2 — 6 décembre 2026 (scan du ticket de caisse réalisé dans l'app V1.1, voir §12.1)*

## 1. Objectif

Application mobile qui permet de :
- **scanner** un produit et savoir immédiatement s'il fait l'objet d'un rappel officiel ;
- **consulter la liste** des produits rappelés (impropres à la consommation ou dangereux) ;
- **filtrer par magasin** selon la position de l'utilisateur ;
- **recevoir des alertes** sur les nouveaux rappels qui le concernent.

Principe directeur : l'application **ne fabrique pas sa propre liste**. Elle relaie les données officielles de l'État et cite toujours la source.

---

## 2. Sources de données

| Source | Contenu | Rôle dans l'app | Priorité |
|---|---|---|---|
| **RappelConso V2** (DGCCRF, DGAL, DGEC, DGPR) — data.economie.gouv.fr | Rappels alimentaires et non alimentaires en France depuis le 31/03/2021, mis à jour en temps réel, avec code-barres (GTIN) | Source principale | MVP |
| **ANSM** | Rappels de médicaments et dispositifs médicaux (absents de RappelConso) | Intégrée en 1.8.0, **retirée en 1.12.0** (§6.8) | — |
| **Safety Gate (ex-RAPEX)** | Alertes européennes sur les produits non alimentaires dangereux (≈ 75 par semaine, CC0) | Source complémentaire ✅ (app 1.7.0, §6.7) | V3 |
| **RASFF** | Alertes européennes sur l'alimentation, l'alimentation animale et les matériaux au contact (sans marque ni lot) | Source complémentaire ✅ (app 1.8.0, §6.7.1) | V3 |
| **Canada, États-Unis (FDA, CPSC), Royaume-Uni (FSA)** | Rappels officiels hors UE, données ouvertes | Source complémentaire ✅ (app 1.16.0, §6.10) | V3 |
| **Suisse (Recallswiss), Belgique (AFSCA), OCDE (GlobalRecalls)** | Rappels nationaux / mondiaux | Liens seulement : pas de données ouvertes (CAPTCHA pour l'AFSCA, non contourné) ; demandes d'accès à envoyer | — |
| **INC, 60 Millions de consommateurs** | Articles et essais | Non intégrés : reproduction soumise à accord (demande d'autorisation pour des liens et extraits) | — |

### Jeux de données RappelConso V2

Mesures publiques du 08/11/2026 sur les exports complets (plan d'intégration RappelConso du projet open4goods), et fiche réelle n° 2021-05-0242 publiée par Open Food Facts (dépôt openfoodfacts/food-recall).

| Jeu | Contenu mesuré | Rôle dans l'app (1.7.0) |
|---|---|---|
| `rappelconso-v2-gtin-espaces` | 19 207 fiches, **une ligne par fiche**, y compris ~6 600 fiches **sans code-barres** (vrac, automobiles : 1 922 fiches). **Pas de colonne `gtin`** : les codes sont dans `identification_produits`. | « Liste » : liste, recherche, catégories, détection des nouveaux rappels, tickets |
| `rappelconso-v2-gtin-trie` | 18 862 lignes, 12 619 fiches, **une ligne par fiche et par code-barres**. Colonne `gtin` de type **entier** : les zéros de tête sont perdus (UPC-A à 11 chiffres). 35 colonnes. | « Codes » : scan, base hors ligne, surveillance des produits suivis |

- Chaque jeu se replie sur l'autre s'il est indisponible.
- L'ancien jeu de données V1 (`rappelconso0`) est **déprécié** : ne pas l'utiliser.
- ⚠️ Les produits sans code-barres ne sont pas trouvables par scan : ils restent dans la liste et la recherche texte.

### Qualité des codes-barres (mesurée)

- 89 lignes ont un GTIN à `0`, 259 un GTIN de 1 à 7 chiffres, des suites factices existent.
- ~870 lignes portent un code de **diffusion restreinte** (préfixes GS1 02x, 04x et 2xx après remise à 13 chiffres) : codes internes aux magasins (produits pesés, à la coupe, marques d'enseigne), **réattribués d'une enseigne à l'autre**. Un même code peut désigner un autre produit ailleurs.
- 1 826 GTIN figurent sur plusieurs fiches : un même produit peut avoir plusieurs rappels.
- Règles de l'app (`AP.gtinKind`) : code impossible (0, moins de 7 chiffres, mauvaise clé) → écarté ; code interne ou suite factice à clé juste → **gardé**, le scan **avertit** de vérifier marque, nom et magasin. Rien de plausible n'est masqué.

### Accès

- API Opendatasoft : `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/{dataset_id}/records`
- Exports complets : `.../datasets/{dataset_id}/exports/json` (aussi `csv`, `jsonl`, `parquet`). L'export CSV complet pèse ~32 Mo (4,6 Mo compressé) ; l'app ne demande que les colonnes utiles.
- ⚠️ Limite documentée de l'API `records` : **10 000 résultats maximum** en pagination (`offset`). Le chargement complet passe donc par l'**export**.
- Aucune authentification. Licence affichée : **Licence Ouverte v2.0 (Etalab)**. Quotas anonymes : non vérifiés.
- ⚠️ Un retard d'environ **1 h** de l'API V2 par rapport à la publication a été signalé par des développeurs. À intégrer dans les promesses faites à l'utilisateur (« alertes sous 1 à 2 h »).
- ⚠️ L'API n'est pas joignable depuis l'environnement de développement (refus du proxy) : les noms et formats ci-dessous viennent des sources publiques citées, pas d'un appel direct.

### Champs utiles (noms techniques vérifiés)

| Nom technique | Usage |
|---|---|
| `id` (ex. « 556 ») | Clé du rappel dans l'app, identique dans les deux jeux, présente dans l'URL de la fiche |
| `numero_fiche` (ex. « 2021-05-0242 »), `numero_version` | Référence officielle ; la version augmente quand la fiche est modifiée (1 361 lignes en version 2 ou plus) |
| `rappel_guid` | Identifiant technique |
| `libelle` | Titre, affichage liste |
| `date_publication` (horodatage ISO) | Tri, synchronisation incrémentale |
| `gtin` (jeu « codes » seulement, entier) | Correspondance avec le scan |
| `identification_produits` | `GTIN$lot$type de date$date 1$date 2`, produits séparés par `\|` (ex. `3760289220694$ken134f$non concerné$$`) : base de la vérification du lot (§6.5) et des codes du jeu « liste » |
| `categorie_produit` (10 valeurs), `sous_categorie_produit` | Filtres |
| `marque_produit`, `modeles_ou_references` (valeurs séparées par `¤`) | Affichage et vérification par l'utilisateur |
| `date_debut_commercialisation`, `date_date_fin_commercialisation` | Période de vente |
| `date_de_fin_de_la_procedure_de_rappel` | Rappel « en cours » ou non (§5) |
| `zone_geographique_de_vente` | Filtre géographique |
| `distributeurs` (texte libre), `lien_vers_la_liste_des_distributeurs` (document, ~24 % des lignes) | Filtre par enseigne / magasin |
| `motif_rappel`, `risques_encourus`, `description_complementaire_risque` | Fiche détail |
| `preconisations_sanitaires` | Fiche détail (affichées telles quelles) |
| `conduites_a_tenir_par_le_consommateur`, `modalites_de_compensation` (valeurs séparées par `\|`), `numero_contact` | Fiche détail |
| `nature_juridique_rappel` | Fiche détail (volontaire / imposé par arrêté préfectoral) |
| `marque_salubrite`, `temperature_conservation`, `conditionnements` | Fiche détail (produits alimentaires) |
| `liens_vers_les_images` (séparés par `\|`), `lien_vers_affichette_pdf`, `lien_vers_la_fiche_rappel` (page HTML publique) | Visuels + lien vers la source |

Le texte de l'export est en **minuscules** : l'app remet les majuscules à l'affichage.

---

## 3. Architecture

```
[RappelConso API] ──(cron 15 min)──▶ [Backend : synchro + normalisation]
                                          │
                                          ├── Base PostgreSQL (rappels, produits, GTIN, enseignes)
                                          ├── API interne (recherche, GTIN, filtres)
                                          └── Service de notifications push (FCM / APNs)
                                          │
                                   [App mobile]
                                          └── Cache local SQLite (liste des GTIN rappelés, recherche hors ligne)
```

Choix recommandés :
- **App** : Flutter ou React Native (un seul code iOS + Android).
- **Scan** : ML Kit (Android / iOS) ou la bibliothèque de scan native de la plateforme.
- **Backend** : léger (Node, Python ou Supabase). Il sert à ne pas faire interroger l'API publique par chaque téléphone, à normaliser les données et à envoyer les notifications.

---

## 4. Modèle de données

**Rappel**
- `id` (référence de la fiche RappelConso)
- `titre`, `categorie`, `sous_categorie`
- `date_publication`, `date_debut_commercialisation`, `date_fin_commercialisation`
- `motif`, `risques`, `preconisations_sanitaires`, `conduite_a_tenir`
- `nature_juridique`, `zone_geographique`
- `url_fiche`, `url_affichette`, `images[]`
- `source` (`rappelconso` | `ansm` | `safety_gate`)
- `statut` (`actif` | `archivé`)
- `maj_le`

**ProduitRappele**
- `id`, `rappel_id`
- `gtin` (normalisé en 14 chiffres)
- `marque`, `libelle`, `lots[]`, `dates_limites[]`

**Distributeur**
- `rappel_id`, `enseigne_normalisee` (ex. « carrefour », « leclerc »), `libelle_brut`

**Ticket** (stocké uniquement sur le téléphone, 90 jours au plus)
- `id`, `date` (date d'achat), `store` (enseigne normalisée ou vide)
- `lines[]` (libellés des produits lus), `dismissed[]` (rappels écartés par l'utilisateur), `hits[]`, `checked`

**CarteFidelite** (§12.1.1 ; stockée uniquement sur le téléphone)
- `id`, `enseigne` (clé de `AP.ENSEIGNES` ou `autre`), `nom` (libellé libre)
- `numero`, `format` (`ean13` | `ean8` | `code128` | `code39` | `qr` | `pdf417`)
- `ajoutee_le`, `derniere_utilisation`

**SignalementUtilisateur** (séparé des rappels officiels, voir §8)

---

## 5. Synchronisation

Réalisé dans l'app 1.7.0 (`AP.checkNew`, à l'ouverture, toutes les 15 min app ouverte, et en arrière-plan sur Android) :

1. **Dernières fiches** : les 100 lignes les plus récentes du jeu « liste ».
2. **Rattrapage** : si ces 100 lignes sont toutes plus récentes que la dernière synchronisation, les pages suivantes sont lues jusqu'à la retrouver (500 lignes au plus, environ 3 mois de publications). Un téléphone resté éteint ne rate plus les rappels publiés entre-temps.
3. **Surveillance ciblée des produits suivis** : au plus toutes les 6 h (ou sur « Vérifier tous mes produits »), une requête groupée par 20 codes sur la colonne `gtin` du jeu « codes » (120 produits au plus). Elle trouve aussi les rappels **anciens** et ceux sortis de la fenêtre des dernières fiches.
   - Alerte « produit » si un rappel est trouvé pour un produit jugé sans rappel, ou publié après sa dernière vérification.
   - Un produit rappelé ne repasse jamais en « aucun rappel » (une fiche peut manquer au jeu « codes »).
4. **Fiches modifiées** : chaque fiche liée à un produit suivi a une empreinte (version + identification des produits). Si elle change et que le lot de l'utilisateur était « absent » (ou « peut-être »), le lot est **revérifié automatiquement**. S'il figure désormais sur la fiche : alerte « Fiche mise à jour : votre lot est concerné ».
5. **Statut** : « en cours » jusqu'à `date_de_fin_de_la_procedure_de_rappel`. Si cette date est absente (3 096 lignes) ou antérieure à la publication (194 lignes), le rappel est considéré en cours **90 jours** après publication (90e centile mesuré de la durée des procédures), puis affiché « fin non communiquée ».
6. **Normalisation** : codes-barres lus dans la colonne `gtin` ou dans le **premier** sous-champ de chaque produit de `identification_produits` (jamais dans un lot), comparés sans zéros de tête ; codes impossibles écartés (§2) ; valeurs multiples (`|`, `¤`) mises en forme ; majuscules remises ; dates à la française.
7. **Base hors ligne** : téléchargée depuis l'export du jeu « codes » (colonnes utiles seulement), puis complétée à chaque synchronisation avec les codes des nouvelles fiches.
8. **Réseau** : un nouvel essai après 1,5 s en cas de serveur saturé (429) ou en panne (5xx).

Pour un futur backend (§3) :
- chargement initial par l'export complet, mise à jour incrémentale toutes les 15 min (`date_publication >= dernière_synchro`) ;
- rafraîchissement complet chaque nuit via l'export, pour récupérer les fiches *modifiées* (`numero_version`) et *retirées* (`numero_fiche` absent du nouvel export) ;
- normaliser les noms d'enseignes (minuscules, sans accents, table de correspondance des variantes) ;
- chaque nouvelle fiche déclenche le moteur de notifications (§7).

---

## 6. Fonctionnalités

### 6.1 Scan

1. L'utilisateur scanne le code-barres (EAN-13, EAN-8 ou UPC).
   - **Cadrage (1.12.1)** : fenêtre de visée unique, centrée, de la forme d'un code EAN (`AP.scanBox` : 86 % de la largeur, 400 px au plus, rapport 1,8, 62 % de la hauteur au plus), extérieur assombri ; le cadre du lecteur html5-qrcode est masqué. La vidéo remplit le viseur (`object-fit: cover`, malgré le style en ligne du lecteur). Le lecteur découpe l'image « étirée » (rapports largeur et hauteur séparés) : `AP.scanRegionFor` calcule la zone à lui donner pour analyser exactement la fenêtre affichée (+8 %). **Dimensions toujours paires** : une largeur impaire empêche tout décodage (constaté et testé avec une vidéo de code-barres).
   - Caméra : 1920 × 1080 idéal et mise au point continue (réglages ignorés s'ils ne sont pas pris en charge, nouvel essai sans eux en cas d'échec) ; boutons Lampe (`torch`) et ×2 (`zoom`) selon les capacités de la caméra.
2. Le code est normalisé en GTIN-14, puis recherché **d'abord dans le cache local** (fonctionne sans réseau en magasin), ensuite sur le backend.
3. Trois résultats possibles :
   - 🔴 **Rappel trouvé** : fiche détail avec les lots et dates concernés, que l'utilisateur doit **comparer avec son produit** (un même GTIN peut n'être rappelé que pour certains lots), et la conduite à tenir.
   - 🟢 **Aucun rappel connu** : formulation prudente obligatoire. Écrire « Aucun rappel officiel connu pour ce code-barres », **jamais** « Produit sûr ».
   - ⚪ **Produit sans code-barres ou introuvable** : proposer la recherche par nom ou par marque.
4. Le produit scanné peut être ajouté à **« Mes produits »** pour être alerté si un rappel est publié plus tard.

### 6.1 bis Détection renforcée ✅ (app 1.14.0)

Objectif : rattraper les rappels que le code-barres exact ne trouve pas, sans jamais présenter une piste comme une certitude.

1. **Par le nom** (rappels sans code-barres : vrac, coupe, fruits et légumes, et fiches qui ne citent que des lots).
   - Libellés comparés : noms écrits à la main dans Mes produits → « Produits sans code-barres » (`prefs.watchNames`, 30 au plus), noms Open Food Facts des produits suivis et des scans récents (« Nom – Marque »).
   - Règle (`AP.nameScore`, identique en Java) : mots utiles (mêmes listes que les tickets), début de mot accepté ; au moins deux mots en commun couvrant 60 % des mots du libellé **ou** de la fiche (titre, marque, modèles) ; un seul mot pour un nom écrit à la main d'un mot (4 lettres au moins, pas un mot faible) ; marques connues et différentes : rien ; produit avec code-barres face à une fiche avec codes-barres : rien (le code a tranché).
   - Niveau « forte » si la marque fait partie des mots retrouvés, « possible » sinon. Texte : « Rappel possible : même nom qu'un de vos produits », avec le libellé concerné.
   - Au scan, sans fiche pour ce code : rappels sans code-barres de la même marque (une requête `search(marque_produit, …)` sur le jeu « liste ») et rappels déjà chargés.
2. **Étiquettes de balance** (prix ou poids variable).
   - `AP.variableKey` : EAN-13 commençant par 2, clé de contrôle juste, code article (chiffres 2 à 7) non nul → 7 premiers chiffres.
   - Scan : plage sur la colonne entière du jeu « codes » (`gtin >= 2xxxxxx000000 and gtin <= 2xxxxxx999999`), base hors ligne parcourue sinon. Résultat « Rappel possible pour ce produit pesé » avec l'avertissement « codes propres à chaque enseigne ».
   - Alerte : seulement si la fiche est vendue dans une de vos enseignes, largement ou sans précision (`storeRank > 0`), ou si aucune enseigne n'est connue.
3. **Scans récents** : surveillés 30 jours par défaut (`prefs.scanDays` : 30, 60, 90 ou 0), historique de 200 scans au plus (30 affichés). Ils entrent dans la surveillance ciblée après les produits suivis (120 codes au plus) ; alerte « Un produit que vous avez scanné est rappelé » seulement pour une fiche publiée après le scan.
4. **Priorité** d'une raison « produit » (`AP.productHit`) : produit suivi > scan récent > code article > nom ; dans la veille Android : produit, scan, code article, foyer, nom, enseigne, catégorie.
5. **Vie privée** : noms, scans et codes restent sur le téléphone ; la veille Android les reçoit par `AP.veilleConfig` (`scans`, `names`, `stop`, `weak`, `shops`), jamais envoyés.

### 6.2 Liste des produits rappelés

- Liste triée du plus récent au plus ancien, avec badges de catégorie (alimentaire, hygiène-beauté, jouets, électroménager, automobile…).
- Filtres : catégorie, enseigne, période, rappels actifs uniquement.
- Recherche plein texte : marque, libellé, numéro de lot.
- Fiche détail : photos, lots, dates, risques, préconisations, lien vers la fiche officielle RappelConso et vers l'affichette PDF.

### 6.3 Localisation par magasin

1. Demande de permission de géolocalisation, **facultative** : l'app doit fonctionner sans.
2. Recherche des magasins proches via **OpenStreetMap** (API Overpass, `shop=supermarket|convenience|...` avec la balise `brand`). Gratuit, sans clé, mais à mettre en cache.
3. L'utilisateur confirme ou choisit son magasin (« Je suis chez Leclerc de… »).
4. Mise en avant des rappels dont la liste de distributeurs contient cette enseigne.
5. ⚠️ **Règle de sécurité** : le filtre par magasin **met en avant**, il ne **masque** jamais. Les rappels nationaux ou sans distributeur précis restent visibles, car les listes de distributeurs sont parfois incomplètes.
6. ✅ « Mes magasins habituels » (1.9.0, §6.3.2).
7. **Types de magasins** (1.6.1) : `shop=supermarket|hypermarket` quelle que soit l'enseigne, `shop=convenience|organic` seulement si l'enseigne est reconnue (`AP.ENSEIGNES`). Jouets, bricolage, animalerie, parfumerie, sport, électronique, grands magasins : exclus, dans la recherche comme dans l'alerte à l'approche (`ApprocheEngine.SHOPS`).
8. **Exigences d'Overpass** (depuis juin 2026) : les appels depuis un navigateur doivent porter un Referer, les autres un User-Agent propre à l'application ; sinon HTTP 406. Dans l'APK, position et recherche passent par le plugin natif `LotCheckSysteme` (User-Agent `LotCheck/<version>`, Referer du site). Depuis la 1.4.1, serveurs dans l'ordre : overpass.openstreetmap.fr (France seulement, réponse vide → serveur suivant), overpass-api.de, maps.mail.ru (VK), overpass.private.coffee (overpass.kumi.systems en est un autre nom : retiré). Second essai après 4 s sur 429/502/503/504, budget total 100 s ; page HTML d'erreur ou remarque « runtime error » = échec du serveur (`OverpassRules.java`, `AP.overpassAnswer`). Repli : derniers magasins trouvés à moins de 1 km (60 jours), affichés avec leur date. Requête sur toute la zone de 3 km (`out center tags;` sans limite), tri par distance, doublons nœud/bâtiment retirés (`AP.parseStores`). Message d'erreur précis à l'écran.

#### 6.3.1 Alerte à l'approche d'un magasin ✅ (APK 1.3.0)

Option de l'écran Magasin, désactivée par défaut : « Me prévenir quand j'approche d'un magasin concerné par un rappel, même application fermée ».

1. **Surveillance native** : géorepérage du système (Google Play services, `play-services-location`). Android réveille LotCheck ; aucun service permanent.
2. **Zones** : 95 magasins au plus (limite système : 100 zones), les plus proches, seulement les enseignes citées par au moins un rappel en cours ; rayon 300 m ; transitions « entrée » et « présence 2 min ».
3. **Magasins** : OpenStreetMap (Overpass), rayon 3 km, position **arrondie à ~100 m**. Nouvelle recherche en sortant d'une zone de suivi de 0,5 à 2 km, ou après 7 jours (JobScheduler, réseau requis). Zones remises au redémarrage et à la mise à jour de l'app.
4. **Données** : à chaque synchronisation, l'app (`approche.js`) envoie au code natif, par enseigne, le nombre de rappels en cours, 3 titres et le nombre de rappels à distribution large qui ne la citent pas. Les motifs d'enseigne de `core.js` sont relus tels quels en Java. Liste de plus de 30 jours : plus d'alerte.
5. **Notification** : « Carrefour Market … à proximité — N rappels en cours citent Carrefour. Vérifiez avant d'acheter. », titres, rappels vendus partout (**jamais masqués**), date de la liste et source RappelConso. La toucher ouvre l'app avec ce magasin en tête. Application ouverte : bandeau.
6. **Limites d'envoi** : 6 h par magasin, 3 h par enseigne, 6 par 24 h ; rien au-delà de ~32 km/h (passage en voiture) sauf présence de 2 min.
7. **Autorisations** : position précise, « Toujours autoriser » (Android 10+), notifications. Play Store : déclaration et vidéo justificative obligatoires pour la localisation en arrière-plan.
8. **Tests** : `tests/approche.test.js` et `ApprocheRulesTest` (JUnit, lancé par le workflow APK).

#### 6.3.2 Mes magasins habituels ✅ (app 1.9.0)

1. Bouton « ☆ Habituel » sur chaque magasin trouvé autour de soi ; 5 magasins au plus (`AP.toggleHabituel`). Gardés sur le téléphone : identifiant OpenStreetMap, nom, enseigne, adresse, type, position du magasin arrondie (4 décimales).
2. Leurs enseignes entrent dans `AP.storeKeys` : rappels en tête de liste (tri seulement, rien n'est masqué), raison d'alerte « enseigne » dans l'application et dans la veille application fermée (§6.4.1).
3. Section « Mes magasins habituels » : nombre de rappels en cours qui citent l'enseigne (`AP.storeSummary`), retrait.

#### 6.3.3 Magasin reconnu, application ouverte ✅ (app 1.9.0)

1. Option « Reconnaître le magasin où je suis », désactivée par défaut. Position suivie seulement pendant que LotCheck est affiché (navigateur : `watchPosition` ; APK : `LotCheckSysteme.getPosition({ high: true })` toutes les 20 s), arrêtée en arrière-plan.
2. Magasins proches : Overpass, rayon 800 m, position arrondie à 3 décimales (~100 m), même filtre de types que §6.3 point 7 (`AP.nearQuery`) ; nouvelle recherche après 300 m ou 7 jours.
3. Règles (`AP.trackStore`) : précision > 200 m ignorée ; présence confirmée après 45 s à moins de 70 à 150 m ; on reste dans le magasin jusqu'à 150 m, 300 m sans autre magasin (parking) ; un autre magasin proche (galerie marchande) doit être confirmé à son tour.
4. Effets : magasin en tête de `storeKeys` pendant 2 h, mention « Vous êtes ici » dans Magasin et la barre « Mis en avant », bandeau « Vous êtes chez … : N rappels en cours citent cette enseigne » une fois par magasin toutes les 6 h. Pas de notification (l'application est affichée) ; l'alerte à l'approche (§6.3.1) couvre l'application fermée.
5. Tests : `tests/magasin.test.js`, essai dans Chrome (position simulée : arrivée, 64 s sur place, bandeau, départ).

#### 6.3.4 Rappels du magasin à jour selon le lieu ✅ (app 1.19.0)

Demandé par l'utilisateur le 19/12/2026 (« améliorer la détection des produits en temps réel par rapport à la localisation »). Choisis parmi 4 propositions : rappels du magasin à jour, alerte d'approche à jour. Non retenus pour l'instant : scan au magasin (magasin gardé avec le produit scanné), rappels de votre région (zone géographique de vente).

1. **Constat** : les comptes par enseigne ne portaient que sur les 100 dernières fiches chargées ; un rappel encore en cours publié il y a trois semaines n'était plus compté. L'alerte d'approche utilisait le résumé de la dernière ouverture de l'application, parfois vieux de plusieurs jours (et plus d'alerte au-delà de 30 jours).
2. **Liste complète** (`AP.fetchLive`) : une requête `exports/json` sur le jeu « liste » avec `fin_de_procédure >= aujourd'hui or date_publication >= aujourd'hui − 90 jours` (`AP.liveWhere`, même règle que `lifecycle`), champs du schéma seulement, 2 000 fiches au plus ; repli par pages de 100 (15 au plus) si l'export est refusé ou si les dates ne sont pas filtrables. Fiches terminées écartées.
3. **Application** : liste gardée (`kv` « liveRecalls »), redemandée en entrant dans un magasin reconnu ou en ouvrant l'écran Magasin si elle a plus de 30 min, au démarrage si elle a plus de 30 min (magasin, carte, habituels ou alerte d'approche) ou 6 h ; utilisée 24 h au plus, fusionnée avec les dernières fiches (`AP.liveMerge`). Comptes : bandeau « Vous êtes chez … » (mis à jour à l'arrivée de la liste), magasins trouvés, magasins habituels, bandeau sous la carte (`AP.cardBanner`), résumé de l'alerte d'approche (titres les plus récents d'abord). « Voir les rappels » ouvre la vue « enseigne en tête » (`showStore`) : toutes les fiches en cours puis les autres, groupes habituels, barre « Rappels en cours · Carrefour en tête · liste complète vérifiée à HH:MM », bouton « Voir tous les rappels » : rien n'est masqué.
4. **Alerte d'approche (Android)** : le récepteur des zones passe sur un fil à part (`goAsync`). Si la vitesse, les délais et le quota permettent l'alerte et que la liste a plus de 30 min (`ApprocheRules.LIVE_FRESH`), `ApprocheEngine.liveRefresh` redemande l'export (8 s au plus, User-Agent LotCheck), recalcule le résumé de toutes les enseignes (`ApprocheRules.summarize` : `ended` = `lifecycle`, motifs d'enseigne, `VeilleRules.isBroad`) et l'enregistre (`summary`, `dataAt`, `liveAt`) ; sans réseau, ancien résumé. La veille (`VeilleEngine.run`) appelle `ApprocheEngine.liveTick` : liste redemandée toutes les 6 h, zones réinscrites. `configure` ne remplace pas une liste du téléphone plus récente que celle de l'application. Réglage : « Les rappels de l'enseigne sont vérifiés auprès de RappelConso à votre arrivée (dernière vérification …) ».
5. **Tests** : `tests/temps-reel.test.js` (requête, export et repli, fusion, résumé trié, branchements) écrit `approche-live-cas.tsv`, relu par `ApprocheRulesTest.resumeCommeEnJavaScript` ; `ApprocheRulesTest.requeteEtFinDeProcedure`. Essai dans Chromium avec RappelConso, OpenStreetMap et la position simulés : bandeau après 60 s de présence, 12 rappels de l'enseigne au lieu de 2, vue « enseigne en tête » 12 + 138, une seule requête export.
6. **Limites** : l'export n'a pas pu être essayé sur le vrai service depuis la session (accès refusé) : le repli par pages le remplace s'il est refusé. Android peut retarder l'événement de zone ; sans réseau à l'arrivée, l'alerte reprend la dernière liste. Volume : de l'ordre de 1 à 2 Mo par vérification, au plus toutes les 30 min.

#### 6.3.5 Filtre par magasin dans la liste ✅ (app 1.21.0)

Demandé par l'utilisateur le 22/12/2026 (« Tu peux rajouter un filtre par magasin »).

1. **Rangée « Magasin »** (`#magBar`, onglet France, au-dessus des catégories) : « Tous », puis `AP.storeChoices` : enseignes de l'utilisateur (★, `AP.storeKeys`), puis les autres de la plus citée à la moins citée, avec le nombre de rappels en cours (liste complète, §6.3.4). Le nombre suit la catégorie. Les enseignes sans rappel restent proposées, à la fin.
2. **Un toucher** (`showStore`) : « Vendus chez Lidl » en tête, puis foyer, distribution large, autres rappels. **Rien n'est masqué.** Un second toucher, « Tous » ou « Voir tous les rappels » revient à la liste habituelle. Recherche et catégories se combinent.
3. Choix temporaire : ne modifie ni les magasins enregistrés, ni les alertes.
4. **Limite** : l'enseigne est lue dans le texte « distributeurs » des fiches, parfois incomplet ; le filtre porte sur l'enseigne, pas sur un magasin précis. Europe et Monde : pas de rangée (ces sources ne donnent pas les enseignes de façon exploitable).
5. **Tests** : `tests/filtre-magasin.test.js`.
6. **Filtres additionnés (1.21.1)**, après un retour de l'utilisateur (« Quand j'additionne les filtres ça fonctionne pas ») :
   - Cause : `categorie_produit` est publié en minuscules (« alimentation »), la fiche porte « Alimentation » (`cap`). Égalité stricte → liste vide dès qu'une catégorie s'ajoutait au magasin ou aux 7 derniers jours, et aucune alerte « catégorie suivie » dans l'application (la veille Android normalisait déjà). `AP.sameCat` partout ; les exemples fictifs, déjà en majuscules, masquaient l'erreur : **tester les filtres avec des lignes au format publié**.
   - Plusieurs magasins à la fois (`S.storeOn` = liste de clés, `toggleMag`) ; magasin et 7 derniers jours ne s'excluent plus ; recherche : tous les mots, dans n'importe quel ordre (`AP.matchRecall`) ; nombres de la rangée calculés avec tous les filtres ; « Retirer tous les filtres » si la liste est vide.

### 6.4 Notifications

Déclencheurs :
- nouveau rappel sur un produit de « Mes produits » ou de l'historique de scan → **priorité haute** ;
- nouveau rappel qui ressemble à un achat d'un ticket surveillé (§12.1) → **priorité haute** ;
- nouveau rappel dans « Mes magasins habituels » ;
- nouveau rappel dans les catégories suivies (ex. alimentation bébé, allergènes).

Paramètres : choix des catégories, mode silencieux la nuit, résumé quotidien ou alertes immédiates.

#### 6.4.1 Alertes application fermée, sans serveur ✅ (APK 1.9.0)

Choix : plutôt qu'un serveur de notifications push (§7, qui demande un compte Firebase, un serveur et la gestion de jetons), le téléphone vérifie lui-même. Aucune donnée personnelle ne quitte le téléphone.

1. **Planification** : `JobScheduler`, tâche périodique 30 min (souplesse 10 min), réseau requis, persistante au redémarrage (`VeilleJob`, `BootReceiver`). Android peut l'espacer en économie d'énergie.
2. **Configuration** (`AP.veilleConfig`, envoyée par `LotCheckVeille.configure` à chaque synchronisation et changement de réglage) : activée si notifications + réglage « Vérifier aussi quand LotCheck est fermé » ; codes-barres suivis et scannés (600 au plus, sans nom ni lot) ; enseignes de `storeKeys` sans le magasin du moment, avec leurs noms et les motifs de `core.js` ; catégories suivies ; date de la dernière fiche vue (`sync.last`) et identifiants des fiches déjà vues par l'application.
3. **Passage** (`VeilleEngine.run`) : rien si l'application est au premier plan. Requête `rappelconso-v2-gtin-espaces/records` : `select` des 7 champs utiles, `where date_publication > (dernière vue − 6 h)` (retard de l'API), tri décroissant, 100 lignes ; repli sans filtre (40 lignes) si l'API répond 400. Premier passage : mémorisation seulement.
4. **Comparaison** (`VeilleRules`, mêmes règles que `reasons()`) : produit suivi, puis enseigne (`soldAt`, enseignes inconnues par leur nom), puis catégorie. Fiches déjà vues (application ou veille, 30 jours) ou déjà annoncées écartées.
5. **Notification** : canal « Nouveaux rappels » (importance haute) ; une par fiche jusqu'à 3, sinon une synthèse ; toucher ouvre la fiche (`takePending`) ou les alertes. L'application ne renotifie pas une fiche annoncée par la veille (`LotCheckVeille.notified`), mais l'ajoute à Alertes.
6. **Hors veille** : tickets de caisse, alertes européennes et revérification des lots restent faits à l'ouverture.
7. **Tests** : `VeilleRulesTest` (JUnit, workflow APK), `tests/magasin.test.js` (configuration, rien de personnel en trop, motifs d'enseigne identiques).

### 6.5 Vérification du lot : authentifier le produit défectueux ✅ (app V1.2, revérification automatique 1.7.0)

Objectif : passer de « ce code-barres est rappelé » à « **mon** produit est concerné, ou non ».

1. **Accès** : bouton « Vérifier mon lot » au scan et sur chaque correspondance de ticket, bloc « Mon produit est-il concerné ? » dans chaque fiche.
2. **Saisie** : numéro de lot et date limite (DLC ou DDM, au jour ou au mois), recopiés ou **photographiés**. La photo est lue sur le téléphone (OCR) et les lots et dates lus sont proposés à toucher ; l'utilisateur confirme.
3. **Lecture de la fiche** : le champ `identification_produits` est découpé (produits séparés par `|`, sous-champs par `$`). Le format officiel `GTIN$lot$type de date$date 1$date 2` est lu **par position** depuis la 1.7.0 : une date ISO ou une heure de fabrication ne peut plus être prise pour un lot. Deux dates différentes sont lues comme une plage (sens de la prudence). Les autres formats restent lus de façon tolérante : lots simples et multiples, plages (« 2025-14 à 2025-22 »), préfixes (« commençant par 2506 »), « tous les lots », dates simples, au mois, et plages de dates. Si le scan a donné le GTIN, seules les lignes de ce GTIN sont comparées.
4. **Verdicts** (formulations prudentes, jamais « produit sûr ») :
   - 🔴 **Concerné** : lot identique, dans la plage, au bon préfixe, ou « tous les lots », sans date contradictoire ;
   - 🟡 **Peut-être concerné** : lot à un caractère près (O/0, I/1, S/5, B/8, Z/2), lot partiellement présent, bon lot mais autre date, bonne date sans lot ;
   - ⚪ **Lot absent de la fiche** : invite à relire, rappelle que la fiche peut être complétée, propose de suivre le produit ;
   - 🔴 **Fiche sans lot précis** : tous les produits du rappel sont à considérer comme concernés ;
   - **Incomplet** : demande le lot ou la date nécessaire.
5. **Traçabilité** : chaque résultat est horodaté et cite la fiche RappelConso. Le dernier contrôle est gardé avec le produit suivi (« votre lot L2412A : absent de la fiche »).
6. ✅ **Revérification automatique** (1.7.0) : quand une fiche liée à un produit suivi change, les lots « absents » sont revérifiés, et l'utilisateur est alerté si son lot apparaît (§5, point 4).
7. **Tests** : `tests/lot.test.js`, `tests/data.test.js` (fiche réelle, revérification après mise à jour), `test-lot.js` (42 cas).

À faire ensuite :
- Rattacher le lot à un achat de ticket (pour le guide du remboursement, §12.3).

### 6.5 ter Textes de rappel en clair ✅ (app 1.20.1)

Demande de l'utilisateur du 21/12/2026, sur une fiche affichée « Code 0201336000000 · Lot pas de lot · Date limite de consommation 02/12/2026 au , 1111651111113 ».

1. **Cause** (déduite du texte affiché) : `identification_produits` arrive sous forme de **liste** ; l'application la recollait avec « , » au lieu de « | » (la veille Android utilisait déjà « | »). Le code du 2e produit passait pour la 2e date du 1er, et ses codes-barres et lots n'étaient pas lus. `toRecall` recolle les champs multiples avec « | » ; `AP.identSegs` redécoupe aussi les fiches déjà enregistrées, sans couper une liste de lots à virgules.
2. **Affichage** (`identBox`, `AP.identItems`, `AP.identIntro`) : phrase selon ce que la fiche précise (lot, date, les deux, rien) ; une carte par lot et date, produits identiques regroupés, 4 visibles et le reste repliable (rien n'est retiré) ; « pas de lot », « non concerné »… → « Non indiqué sur la fiche » ; numéros à clé fausse signalés comme n'étant pas des codes-barres valides. Même texte dans le partage (`AP.identLines`).
3. **Vérification du lot** : un code-barres mal recopié n'est plus pris pour un lot ; sur une fiche mixte, un produit sans lot est jugé sur sa date (concerné) ou la date est demandée, jamais « lot absent » d'office.
4. **Tests** : `tests/textes-rappel.test.js`, essai dans Chrome (390 px, clair et sombre). Non vérifié sur la fiche réelle (API refusée depuis la session).

### 6.5 bis Rapport de problème ✅ (APK 1.10.1)

1. `LotCheckApp` (classe `Application`) installe `CrashReport` pour tout le processus (application, tâches de fond, récepteurs) : la trace d'un plantage est écrite dans `files/dernier-arret.txt` avec la version, le build, Android, le modèle et la version de WebView, puis Android ferme l'application comme d'habitude.
2. `MainActivity` écoute `onRenderProcessGone` : moteur d'affichage arrêté (mémoire insuffisante ou plantage) → cause notée, écran relancé (`recreate`) au lieu de la fermeture ; deux fois en moins d'une minute → fermeture normale (pas de boucle).
3. Au lancement suivant : bandeau « LotCheck s'est arrêté la dernière fois » avec **Envoyer le rapport** (feuille de partage d'Android, `LotCheckSysteme.share`) et **Fermer** (`clearCrash`). Les 8 dernières erreurs JavaScript sont gardées dans `localStorage` (`lotcheck-erreurs`) et ajoutées au rapport. Bouton « Signaler un problème » dans les réglages.
4. Aucune donnée personnelle dans le rapport (pas de produits, tickets, lots, foyer ni position).
5. **Règle (1.10.2)** : toute tâche JobScheduler avec contrainte réseau impose `ACCESS_NETWORK_STATE` (Android 14+, sinon `SecurityException`) ; tout `JobScheduler.schedule` est dans un `try` ; `BootReceiver`, `GeofenceReceiver`, `WidgetProvider` et les tâches de fond attrapent toute erreur et l'écrivent dans le rapport au lieu d'arrêter l'application. Vérifié par `tests/maj-magasins.test.js`.

### 6.6 Mise à jour automatique de l'application ✅ (APK 1.4.0)

1. **Numéro de build** : `version.js` (`self.LOTCHECK_VERSION`) porte la version de `package.json` et le numéro de build, réécrit à la compilation (APK : numéro d'exécution du workflow ; site : idem). Les notes de chaque release contiennent `<!-- lotcheck-build: {"version":"1.4.0","build":42} -->`. Une version plus haute, ou la même avec un build plus haut (étiquette republiée), est une mise à jour.
2. **Bouton « Mise à jour » de la barre du haut** (1.6.0, tous les écrans ; jaune « Mettre à jour 1.x.y » si une version est disponible ; icône seule sous 360 px de large), **bouton « Mettre à jour LotCheck »** (1.5.0, en haut d'Alertes et réglages) et bouton du bandeau : recherche, puis `LotCheckSysteme.installApk` télécharge l'APK dans le cache de l'app (progression `updateProgress`), vérifie le nom de paquet et un `versionCode` plus élevé, et ouvre l'installateur via FileProvider. Sans l'autorisation « Installer des applications inconnues », le réglage s'ouvre (`ACTION_MANAGE_UNKNOWN_APP_SOURCES`). Android confirme toujours. Seules les URL `https://github.com/sairus95/alerte-panier/releases/download/…apk` sont acceptées.
3. **Recherche automatique** : `AP.checkUpdate` interroge `https://api.github.com/repos/sairus95/alerte-panier/releases/latest` au démarrage (sans attendre RappelConso) et au retour dans l'app, deux fois par jour au plus (limite anonyme : 60 appels/h). Bandeau « Mettre à jour (taille) » / « Plus tard » (3 jours), notification unique par version si les notifications sont activées. Le bouton ouvre l'APK dans le navigateur (`LotCheckSysteme.openUrl`) ; Android exige une confirmation pour installer.
3. **Web** : le service worker change de nom de cache à chaque déploiement ; revérifié au retour dans l'app ; bandeau « Recharger maintenant » quand une nouvelle version a pris la main.
4. **Réglage** « Mettre à jour LotCheck automatiquement » (activé par défaut) et bouton « Rechercher une mise à jour ».
5. **Sécurité** : seul un `.apk` des Releases de `sairus95/alerte-panier` sur github.com est proposé. Même clé de signature obligatoire.
6. **Tests** : `tests/maj-magasins.test.js` (versions, lecture des vraies notes générées par le workflow, APK refusé hors dépôt, fichiers du service worker présents dans les copies web et Pages).

### 6.7 Liste européenne : Safety Gate ✅ (app 1.7.0)

Objectif : signaler aussi les produits **non alimentaires** jugés dangereux ailleurs dans l'Union européenne. Mesures publiques (08/11/2026) : 91 % des codes-barres de Safety Gate depuis 2021 ne figurent pas dans RappelConso ; quand la France notifie, le rappel est en général aussi sur RappelConso.

1. **Source** : rapports hebdomadaires XML de la Commission européenne (liste : `…/api/download/weeklyReport/list/xml/en`, un rapport par vendredi, même structure depuis 2005, version française avec `?language=fr`). Licence CC0. Pas d'export complet ; la recherche JSON du portail n'est pas utilisable hors navigateur.
2. **Conversion côté GitHub** (`scripts/build-eu.js`, `scripts/safetygate.js`, sans dépendance) : 52 derniers rapports ; identifiants depuis le rapport anglais, textes (produit, danger, description) depuis le rapport français ; catégories, risques, niveaux, mesures et pays traduits par des tables ; codes-barres validés (codes collés découpés, chaînes GS1 `(01)`, « Unknown » écarté ; avant 2020, lecture du lot et du modèle) ; vente en ligne réduite aux noms de plateformes (aucune donnée de vendeur) ; « Refusé à la frontière » repéré. Fichier compact `eu/alertes.json` (~1 Ko par alerte).
3. **Publication** : workflow `donnees.yml` chaque jour (05:23 UTC), à la main, et quand les scripts changent. Le fichier part sur la branche **`donnees`** du dépôt (un seul commit, remplacé chaque jour) : l'application le lit sur `raw.githubusercontent.com`, ce qui **ne dépend pas de GitHub Pages**. Si la Commission ne répond pas, le workflow échoue et la version de la veille reste en ligne. L'APK embarque une copie faite à sa compilation.
4. **Application** : téléchargement au plus toutes les 6 h (branche `donnees`, sinon copie embarquée), conservé hors ligne, jamais remplacé par des données plus anciennes.
   - Onglet **France / Europe** dans Rappels, recherche multi-mots (marque, produit, modèle, code-barres, lot, pays, plateforme), catégories.
   - Fiche : danger, risques et niveau, mesures (imposées ou volontaires), marque, modèle, lot, codes-barres, pays notifiant, pays d'origine, plateformes, lien vers l'alerte officielle. Encadré : « pas forcément vendu en France : comparez marque, modèle, lot, code-barres ».
   - **Scan** : alerte européenne affichée avec le résultat RappelConso, ou seule (« Produit signalé dangereux en Europe »), y compris hors ligne.
   - **Produits suivis** : alerte `europe` une fois par alerte, mention dans Mes produits.
5. **Tests** : `tests/europe.test.js` sur le rapport réel 2026-43 (67 alertes), essai dans Chrome.
6. **Limites** : 12 mois d'historique ; ~50 % d'alertes avec code-barres (les autres se trouvent par marque et modèle) ; rapport français non vérifié (repli sur l'anglais) ; dédoublonnage avec RappelConso non fait (les deux s'affichent, chacun avec sa source).

#### 6.7.1 Alertes alimentaires européennes : RASFF ✅ (app 1.8.0)

1. **Source** : recherche publique de RASFF Window (POST `…/rasff-window/backend/public/notification/search/consolidated/`, pages de 100), jusqu'à ce qu'une page entière ait plus de 12 mois. Champs : référence, date de validation, sujet, pays notifiant, pays d'origine, catégorie, type de produit, classification, décision sur le risque. Ni marque, ni lot, ni code-barres.
2. **Tri** (`scripts/rasff.js`) : refus à la frontière écartés ; gardées : les alertes et les notifications liées à la France (notifiant ou origine).
3. **Fichier** : fusionné dans `eu/alertes.json` (`src: 'rasff'`, id `RASFF <référence>`), trié par date. `build-eu.js` garde les données de la veille d'une source qui échoue (avertissement dans le workflow) et n'échoue que si aucune source n'a de données ; `sources` indique le nombre et la fraîcheur par source.
4. **Application** : cartes « Alerte alimentaire RASFF · origine », fiche avec risque, classification, pays, lien vers la notification et encadré « un risque signalé sur un type de produit ». Non utilisées pour le scan ni pour les produits suivis (pas de code-barres).

### 6.8 Médicaments et dispositifs médicaux : ANSM — retiré (app 1.12.0)

Intégré de la 1.8.0 à la 1.11.0 (onglet **Santé**, relevé cumulé des flux RSS et de la liste du site de l'ANSM, `ansm/rappels.json`). Retiré à la demande en 1.12.0 :

1. Interface : plus d'onglet Santé (Rappels : France / Europe), plus de lien ANSM dans les sources.
2. Code : `AP.loadSante`, `santeFilter`, `santeKinds`, `renderSante`, `detailSante` supprimés ; `scripts/ansm.js`, `scripts/build-ansm.js`, `tests/ansm.test.js` et leurs fixtures supprimés.
3. Données : `donnees.yml` ne relève plus l'ANSM (un seul passage par jour, 05:23 UTC, pour l'Europe) et retire `ansm/` de la branche `donnees` ; l'APK n'embarque plus de copie ; la liste gardée sur le téléphone (clé `sante`) est libérée au démarrage.
4. Les médicaments ne sont donc plus couverts : l'application renvoie implicitement à ansm.sante.fr (absents de RappelConso).

---

### 6.8.1 Partage et widget ✅ (app 1.10.0)

- **Partager à un proche** : `AP.shareText` (produit, lots, motif, consigne, lien vers la fiche officielle) ; feuille de partage Android (`LotCheckSysteme.share`), Web Share, ou copie.
- **Widget Android** (`WidgetProvider`) : alertes non lues, dernier titre, rappels en cours de mes magasins et de mon foyer, heure ; mis à jour par l'application (`LotCheckSysteme.widget`) et par la veille (`addUnread`) ; pas de mise à jour périodique propre ; toucher = alertes ; boutons **Ticket** et **Produit** (1.11.0).
- **Widget « Scanner un ticket »** (1.11.0, `TicketWidgetProvider`, 2 × 1) et **raccourcis de l'icône** (`res/xml/shortcuts.xml`) : intention explicite vers `MainActivity` avec `lotcheck://ticket` ou `lotcheck://scanner` (`RaccourcisRules.action`, testé en JUnit) ; `SystemePlugin` garde l'action (démarrage ou `onNewIntent`) et la rend une fois (`takeAction`, événement `action`). Ticket : `captureTicket` → `ACTION_IMAGE_CAPTURE` vers un fichier du cache (FileProvider), autorisation caméra demandée (obligatoire puisque CAMERA est déclarée), photo redressée (EXIF), 2 000 px, JPEG → `readTicketImage`. Scanner : écran Scanner et caméra ouverte.

---

### 6.9 Ergonomie de l'interface ✅ (app 1.12.0)

1. **Rappels** : bandeau compact ; barre collante (`#toolbar`, `position: sticky` sous l'en-tête, hauteur `--toph` mesurée) avec recherche et catégories, repliée en descendant (classe `tuck`) et revenue dès qu'on remonte ; bouton ✕ (`#qClear`). Toucher l'onglet de l'écran affiché ramène en haut.
2. **Scanner** : le viseur (`#finderIdle`, bouton) ouvre la caméra ; boutons « Caméra » / « Photo » sur une ligne.
3. **Mon magasin** : bouton « Supermarchés autour de moi », magasins habituels, enseignes suivies (12 plus courantes + celles suivies ; « + N autres enseignes », `S.ensAll`) ; « Être prévenu en magasin » regroupe la reconnaissance du magasin et l'alerte à l'approche ; textes de confidentialité repliés (`details.more`).
4. **Mes produits** : état vide avec bouton « Scanner un produit » ; « Vérifier tous mes produits » masqué sans produit.
5. **Réglages** (onglet renommé, icône engrenage ; les alertes reçues restent en tête de Rappels) : rubriques `<details class="sect">` avec ligne d'état (`renderSums` : notifications et types d'alerte actifs, membres du foyer, date de la base hors ligne, version installée ou disponible). Alertes ouverte par défaut. Formulaire du foyer derrière « + Ajouter un membre » (`#profOpen`).
6. **Barre du haut** : bouton de mise à jour en icône seule, libellé jaune quand une version est prête (§6.6 point 2).
7. Tests : `tests/ergonomie.test.js` (zones, éléments utilisés par le code, rubriques, barre collante, enseignes), essai dans Chrome au format téléphone (390 × 844).

---

### 6.10 Rappels hors Union européenne ✅ (app 1.16.0)

1. **Sources** : Canada `SCRSAMDonneesOuvertes.json` (français ; champs NID, Titre, URL, Organisation, Produit, Problème, Ce que vous devez faire, Catégorie, Classe de rappel, Dernière mise à jour, Archivé ; noms lus en anglais ou en français) ; openFDA `food|drug/enforcement.json` (report_date sur 12 mois, pages de 1 000, 3 000 au plus par type) ; CPSC `saferproducts.gov/RestWebServices/Recall` (RecallDateStart) ; FSA `data.food.gov.uk/food-alerts/id?since=…`.
2. **Format** (`scripts/monde.js`) : `{ id, src, pays, d, t, p, b, r, cat, cl, g, lot, act, u, lang }` + champs propres (FDA : n, st ; CPSC : co, sold ; FSA : al ; Canada : org). Codes-barres seulement à clé juste et précédés de UPC/GTIN/EAN.
3. **Publication** : `donnees.yml`, chaque matin, `monde/alertes.json` ; données de la veille par source si une autorité ne répond pas ; taux de remplissage des champs en annotation (repère un changement de format). Sur une branche `v*` : mêmes étapes sans publication.
4. **Application** (`AP.loadMonde`, `mondeFilter`, `mondeByCode`, `mondePays`, `mondeProductHits`) : onglet Monde, scan, produits suivis (alerte `monde`), jamais présenté comme un rappel français.
5. **Mesures du 14/12/2026** : Canada 1 800 (titre, produit, problème, catégorie 100 % ; classe 44 % ; consigne 29 %), FDA 2 184 (codes-barres 32 %), CPSC 573 (consigne 100 %, codes 3 %), FSA 137 ; 3,2 Mo.

### 6.11 Codes-barres dessinés ✅ (app 1.16.0)

`AP.barcodeSvg` / `barcodeModules` / `barcodeText` : EAN-13 (parités L/G selon le premier chiffre), EAN-8, UPC-A (EAN-13 avec 0), GTIN-14 à 0 ramené à 13 chiffres ; clé de contrôle obligatoire ; marges de 9 modules, barres de garde allongées. Affiché dans les fiches, le résultat du scan et Mes produits ; plein écran pour la caisse. Tests : décodeur indépendant ; lecture ZXing (EAN-13 reconnu).

### 6.12 Publiés ces 7 derniers jours ✅ (app 1.17.0)

Demande de l'utilisateur du 14/12/2026 (« dans publiés ces 7 derniers jours, intègre tous les produits » → liste complète au toucher). Avant : la pastille comptait seulement les fiches de la semaine parmi les 100 dernières lignes chargées, et ne menait nulle part.

- `AP.fetchWeek(schema)` : pages de 100 lignes du jeu « liste », de la plus récente à la plus ancienne, jusqu'à la première ligne plus vieille que 7 × 24 h ; 10 pages au plus (`complete: false` au-delà, affiché « les 1 000 plus récents »). `AP.weekOf` / `AP.inWeek` : même fenêtre glissante pour le compte de secours.
- Pastille = bouton `#heroWeek` (`aria-pressed`). Compte exact une fois la semaine chargée ; « 100+ » tant que seules les 100 dernières lignes sont connues et qu'elles sont toutes de la semaine.
- Liste : bandeau « Publiés ces 7 derniers jours · N rappels » et « Voir tous les rappels » ; recherche et catégories filtrent la semaine sur le téléphone ; groupes « Vendus chez… », « Distribution large », « Autres rappels » comme d'habitude, **rien n'est masqué** ; pas de bouton « plus de rappels ». Passer à Europe ou Monde quitte la liste de la semaine.
- Rechargée à chaque rafraîchissement (refresh). Hors ligne ou en démonstration : fiches de la semaine déjà enregistrées.
- Tests : `tests/semaine.test.js` (168 fiches sur 300 en deux pages, plafond de 1 000, une seule page si la semaine est courte, bouton et liste).

### 6.13 Sous-menu pays (Europe, Monde) ✅ (app 1.17.0)

Demande de l'utilisateur du 14/12/2026 (« dans le menu France Europe Monde, mets des sous-menus par pays pour mieux filtrer »).

- Rangée `#paysBar` (« Pays ») au-dessus des catégories, dans la barre de recherche collante.
- **Europe** : `AP.euPays(data, mode, cat)` → `[valeur, libellé, nombre]`, France d'abord, puis par nombre décroissant, « Inconnu » en dernier ; nombre selon la catégorie choisie. `mode` = `nc` (pays qui a signalé, toujours rempli, 32 valeurs au 14/12/2026) ou `co` (pays de fabrication, 179 valeurs, Chine 2 400 sur 5 471). Bascule « Signalé par ⇄ » / « Fabriqué en ⇄ ». `AP.euFilter(data, q, cat, pays, mode)` combine recherche, catégorie et pays. « European Commission » affiché « Commission européenne ».
- **Monde** : les pastilles de pays (Canada, États-Unis, Royaume-Uni) passent dans la même rangée ; pas de rangée de catégories (catégories hétérogènes entre sources).
- **France** : pas de rangée pays (RappelConso ne couvre que la France).
- Tests : `tests/pays.test.js`. Essai dans Chrome avec les données publiées : France 901 alertes signalées, France + Jouets 194, fabriqué en Chine 2 400, Royaume-Uni 137.

### 6.14 Australie et Nouvelle-Zélande dans l'onglet Monde ✅ (app 1.18.0)

Demande de l'utilisateur du 14/12/2026 (« C'est normal qu'il y ait l'Angleterre, les États-Unis et le Canada ? » → oui, seuls pays en données ouvertes ; « Oui » pour vérifier et ajouter l'Australie et la Nouvelle-Zélande).

| Source | Licence | Accès | Premier essai réel (14/12/2026) |
|---|---|---|---|
| FSANZ, rappels alimentaires (Australie) | CC BY 4.0 (« Food Standards Australia New Zealand ») | liste `food-recalls/recall-alert?page=N` (12 par page) + page de chaque rappel ; flux RSS limité aux 10 derniers, non utilisé | 63 rappels ; d, t, r, act 100 %, lot 95 %, p / sold / cl 38 % (anciennes pages sans ces rubriques) |
| MPI / New Zealand Food Safety | CC BY 4.0 (« Source : Ministry for Primary Industries ») | une page de liste par année + page de chaque rappel ; pas de flux | 52 rappels ; d, t, p, r, act 100 %, sold 98 %, lot 94 % |
| ACCC / Product Safety Australia (produits non alimentaires) | CC BY 4.0 (« Source : ACCC © Commonwealth of Australia ») | flux RSS `rss/recalls.xml` (rubriques dans la description) | **HTTP 403** depuis GitHub Actions : non contourné ; lien seulement (`LIENS`), `fetchAccc` gardé et testé hors de `FETCHERS` |

- Lecture des pages (`scripts/monde.js`) : `htmlLines` (HTML → lignes), `sections` (intitulés connus : ligne entière, « Intitulé : valeur » ou ligne courte sans point final), `meta` (og:title, article:published_time, published_at, description), `dayText` (« 25 November 2026 », « 02.12.26 », RFC 822, ISO). Codes-barres seulement par `codesIn` (aucun trouvé à ce jour).
- Pages déjà lues : reprises du fichier de la veille (par lien) ; parcours de la liste du plus récent au plus ancien, arrêt au premier rappel de plus de 12 mois ; 80 nouvelles pages au plus par passage, 0,3 s entre deux.
- Application : `AP.PAYS` AU / NZ, « Rappelé en Australie / en Nouvelle-Zélande », pastilles pays, licence de la source dans la fiche (« texte extrait de l'avis officiel »), lien ACCC dans « Autres pays » et dans les réglages.
- **1.18.1** : l'utilisateur ne voyait encore que 3 pays après la mise à jour (fichier Monde gardé 6 h sur le téléphone, sans moyen de le recharger). Le cache (`kv` « europe » / « monde ») enregistre la version de l'application (`app`) : `AP.sharedFresh` exige moins de 6 h **et** la même version, donc tout nouvel APK retélécharge les listes. Ligne « Données du … · Actualiser » (`dataBar`, `reloadZone`, téléchargement forcé, message si pas de connexion). `tests/actualiser.test.js` ; essai Chrome : 3 pays → « Actualiser » → 5 pays, gardés après redémarrage.
- Tests : `tests/oceanie.test.js` (pages de synthèse aux structures relevées, anciennes pages FSANZ, arrêt à 12 mois, pages connues non retéléchargées, ACCC, panne).

### 6.15 Au quotidien ✅ (app 1.22.0)

Demande de l'utilisateur du 29/12/2026, choisie dans l'analyse du même jour (`pistes-amelioration.md` du projet). Règles pures dans `core.js`, interface dans le nouveau fichier **`quotidien.js`** (`Quotidien.init`, gestes en `data-q`). Tout reste sur le téléphone.

1. **Premier lancement guidé** (`#guide`) : 3 étapes, foyer, enseignes et département, premier ticket ou produit (et notifications). « Plus tard » et « Passer » à tout moment. Affiché seulement si l'application est vide (aucun produit, scan, ticket, carte, enseigne ni membre) ; clé `guide` ; « Revoir le guide de démarrage » dans Réglages.
2. **Tickets qui apprennent** (clé `tkLearn`, par enseigne, 300 règles au plus) : `AP.learnFrom` compare la lecture et la liste validée (`AP.learnDiff`). Ligne corrigée : reprise dès la première fois (même numéro, une lettre d'écart tolérée). Mot corrigé dans une ligne, ou ligne retirée : repris après deux tickets. Corrections affichées au-dessus du formulaire, annulables une à une ; « Tout oublier ». **Ne masque rien** : le texte lu avant correction reste comparé aux rappels (`ticket.alt`). Rien n'est appris si l'enseigne n'est pas indiquée.
3. **Frigo et placard** (clé `stock`, 200 produits au plus, écran Mes produits, adresse `#frigo`) : ajout à la main, depuis un scan ou depuis un ticket (« Ranger ces achats »), date tapée ou photographiée.
   - `AP.stockState` : DLC dépassée = « ne plus consommer » ; DDM passée = « date conseillée passée, vérifiez l'emballage et l'aspect » ; congélateur = DLC valable seulement si congelé avant.
   - Chaque produit rangé est comparé aux rappels comme un produit suivi (`AP.watchedList` : code-barres, sinon nom), application ouverte et fermée. « Terminé » : retiré de la liste, **encore comparé 90 jours**.
   - Notifications de dates (`AP.stockPlan`, APK) : programmées par LocalNotifications, une par jour au plus à 9 h (jour même, veille, 2 ou 3 jours avant) et point du dimanche à 18 h ; identifiants à partir de 2 100 000 000. Navigateur : bandeau sur l'accueil seulement.
4. **Veille pour un proche** : membre du foyer avec `proche: true`. Produits, tickets et produits rangés portent `who`. `AP.tagOwners` ajoute `who` et `mine` aux alertes ; titre « Un produit de Maman est rappelé » (`AP.whyText(why, who, mine)`, `VeilleRules.title`, `owners` dans `veilleConfig`). Fiche : « Prévenir Maman », message prêt (`AP.warnText`), envoyé par l'utilisateur. Proche retiré : ses produits deviennent les miens.
5. **Ma région** (`prefs.dep`, adresse `#region`) : `AP.zoneRank` lit la zone de vente (départements, numéros, codes postaux, régions actuelles et anciennes). Pastille « Ma région » dans la rangée des magasins : près de chez vous, puis France entière ou zone non précisée, puis autres régions. **Rien n'est masqué** ; au moindre mot non compris, la fiche reste « zone non précisée ». S'additionne avec magasin, 7 jours, catégorie et recherche. Pas d'alerte propre à la région.
6. **Tests** : `tests/quotidien.test.js` (15), `VeilleRulesTest.produitDUnProche`, essai dans Chromium (390 × 844).
7. **Limites** : pas de synchronisation entre deux téléphones ; formes réelles de la zone de vente non relevées sur le vrai service ; Android peut décaler les notifications de dates ; à essayer sur un vrai téléphone.

---

### 6.16 Tutoriel ✅ (app 1.23.0)

Demande de l'utilisateur du 29/12/2026 (« créer un tuto au démarrage de toutes les fonctionnalités »). Fichier **`tuto.js`**.

1. **Dix chapitres** (neuf en 1.23.0) : bienvenue, rappels, scanner, ticket, frigo et placard, foyer et proches, allergies et intolérances (1.24.0), magasins et cartes, alertes et widgets, produit rappelé. Une image d'exemple, 3 ou 4 points, un lien « … maintenant » vers la fonction.
2. **Au démarrage** : une seule fois (clé `tuto`), y compris après la mise à jour pour les utilisateurs actuels. « Passer » à tout moment, balayage ou boutons. Ensuite, configuration en 3 étapes (§6.15) si l'application est vide. Ouverture par une notification ou un widget : reporté au démarrage suivant.
3. **Réglages → Tutoriel** : chaque chapitre, et « Refaire la configuration de départ ».
4. **Règle** : toute nouvelle fonction visible est ajoutée au chapitre concerné. Nouveau chapitre (1.24.0) : lui donner `v` et augmenter `VERSION` ; ceux qui ont déjà vu le tutoriel voient seulement ce chapitre, une fois, sous « Nouveauté ». Tests : `tests/tuto.test.js`.

---

### 6.17 Membres du foyer : intolérances ✅ (app 1.24.0)

Demande de l'utilisateur du 29/12/2026 (« Dans mon foyer tu peux rajouter les membres avec leurs intolérances »).

1. **Profil** : `intolerances[]` (`AP.INTOLERANCES` : lactose, gluten, fructose, polyols, histamine, sulfites, phénylalanine, glutamate, caféine) et `autres[]` (ingrédients libres, 10 au plus, `AP.cleanAutres`), en plus de `allergies[]`. Aussi dans la configuration de départ. Bouton « Modifier » : l'identifiant est gardé, donc les produits et tickets d'un proche restent à lui.
2. **Règles** (`AP.foyerRules`, priorité haute, fiche sans le titre) : le nom de l'intolérance suffit (« lactose », « histamine ») ; les ingrédients (lait, blé…) et les mots libres demandent un contexte (« non déclaré », ou « présence / traces / teneur de » juste avant : `presenceOf`). « Présence de salmonelles dans le lait » ne concerne pas une intolérance au lactose. Appliquées aussi application fermée (motifs transmis à Android).
3. **Correction** : `norm` (JavaScript et Java) ne lisait pas « œ » : « Présence d'œufs non déclarée » n'alertait pas une allergie aux œufs. « œ » → « oe », « æ » → « ae ». Les formes féminines (« non déclarée », « non mentionnées ») et « non indiqué », « non signalé », « non étiqueté » manquaient aussi au contexte des allergies.
4. **Tests** : `tests/foyer.test.js` (cas partagés avec Java).
5. **Limite** : la fiche doit citer l'ingrédient ; elle ne donne pas la composition du produit. Ce n'est pas un avis médical.

---

### 6.18 Récupération des données renforcée et catalogue Open Food Facts ✅ (app 1.25.0)

*Préparé le 15/12/2026 sur la branche `v1.19.0-donnees`, resté non fusionné, repris en 1.25.0.* Demande de l'utilisateur du 15/12/2026 (« Améliore la récupération des données »), après la mesure du 14/12 (catalogue France complet : 1 129 874 produits, 14 à 21 Mo compressés ; scannés au moins 5 fois : 56 443, ~1 Mo).

**Trous relevés dans la collecte du 14/12 au soir** et corrections (`scripts/monde.js`) :

| Source | Avant | 1.25.0 |
|---|---|---|
| Nouvelle-Zélande (MPI) | liste vide une fois (« aucune fiche ») | 3 essais espacés de 20 s ; diagnostic (taille, titre de la page) ; page de protection (`blockedPage` : CAPTCHA, « access denied », défi Cloudflare…) jamais contournée ; liens `mpi.govt.nz` sans « www » acceptés |
| Royaume-Uni (FSA) | lot 0 %, consigne 0 % | fiche `/food-alerts/id/<numéro>` : format (`packSizeDescription`), date limite / lot (`batchDescription`), `consumerAdvice` → consigne, `actionTaken` → mesures ; reprise de la veille tant que `modified` ne change pas (`x`, `mod`) ; 200 fiches au plus par passage |
| Canada | marque 0 % | `brandOfTitle` (« de marque X en raison… », « de marques X et Y », « X brand … ») |
| FDA | zone de vente absente | `distribution_pattern` → `sold` |
| CPSC | marque 65 %, catégorie 28 % | distributeurs, puis « X Recalls … » du titre ; catégorie par défaut « Produit de consommation » |
| FSANZ | — | page de protection reconnue, jamais contournée |

**Catalogue Open Food Facts** (`scripts/build-off.py`, étape hebdomadaire de `donnees.yml`, chaque lundi ou s'il manque) : export Parquet (Hugging Face, ~7,9 Go, téléchargé en ~1 min, lu par morceaux avec pyarrow), produits `en:france` scannés au moins 5 fois, code GTIN valide, nom (français d'abord), première marque, quantité ; du plus scanné au moins scanné, 80 000 au plus ; `off/catalogue-fr.tsv.gz` + `off/catalogue-fr.json`. ODbL : attribution (« © les contributeurs d'Open Food Facts ») et partage à l'identique ; fichier séparé des rappels (aucune base combinée publiée). Copie dans l'APK.

- Application : `kv` « offcat » (texte, 7 jours, version de l'application), `DecompressionStream('gzip')`. `AP.parseCatalogue` (index des 3 premières lettres et du squelette consonantique pour retrouver les abréviations), `AP.catalogueName` (nom au scan avant l'API, sans connexion), `AP.ticketProduct` / `AP.ticketCodes` (meilleur produit pour une ligne : ligne entière retrouvée ou marque ; aucun code si un produit au nom différent est presque aussi probable ; mêmes noms en plusieurs formats → jusqu'à 5 codes ; quantité du ticket « 400G » / « 70CL » → format correspondant). `t.codes` enregistré avec le ticket : `AP.ticketMatch` signale une fiche qui porte l'un de ces codes (`via: 'code'`, « Produit probable : … · code-barres …, présent dans la fiche »), y compris dans la veille des tickets.
- Tests : `tests/collecte119.test.js`, `tests/catalogue.test.js`.

### 6.19 Alertes complètes application fermée ✅ (app 1.25.0)

Demande de l'utilisateur du 15/12/2026 (« Des alertes complètes même application fermée sur mon profil »). La veille Android couvrait déjà le profil pour RappelConso (produits suivis, scans récents, codes article, foyer, noms, enseignes, catégories) ; il lui manquait les tickets, l'Europe et le hors UE.

- **Tickets** : `AP.ticketCodeList(tickets, prefs)` → `[[code, produit]]` des tickets encore surveillés (400 au plus, réglage « alertes de tickets » respecté), passés par `veilleConfig` (`tickets`) ; `VeilleRules.Config.ticket`, raison `TICKET` (« Un rappel pourrait concerner un de vos achats », « · sur votre ticket : produit »). Veille relancée après chaque analyse de ticket. Application ouverte : codes des tickets aussi comparés aux listes Europe et Monde.
- **Europe + hors UE** : `scripts/build-codes.js` publie chaque matin `codes/alertes.json` (`[[adresse de la fiche, zone, pays, titre, [codes]]]`, 2 607 alertes, ~315 Ko au 15/12/2026, contre ~9 Mo pour les listes complètes). `VeilleEngine.runShared` : au plus toutes les 6 h, seulement si l'index a changé (ETag / If-None-Match), seulement s'il y a des codes à chercher ; `VeilleRules.shared` → raisons `EUROPE` / `MONDE`, clé = pays ; notification avec la source (« Safety Gate / RASFF », « autorités du pays ») ; la fiche s'ouvre dans l'application (`eu-…`, `monde-…`). Une panne de l'index n'arrête pas la veille RappelConso.
- **Une seule annonce** : identifiants annoncés dans « notified » (partagé avec RappelConso, lu par l'application, qui garde l'alerte sans seconde notification) ; alertes déjà vues par l'application (`euAlerted`, `mondeAlerted`) passées dans `shared` → `appShared`.
- Non couvert application fermée : règles du foyer sur les alertes européennes et hors UE (textes anglais), comparaison des lignes de ticket par le nom (faite à l'ouverture).
- Tests : `tests/veille-profil.test.js`, JUnit `produitDuTicketReconnuDansUnRappel`, `alertesEuropeEtHorsUE`.

### 6.20 Sources contrôlées ✅ (app 1.25.0)

Demande de l'utilisateur du 29/12/2026 (« Tu peux améliorer les sources des produits non consommables ? »).

1. **Contrôle de RappelConso** (`scripts/controle-rappelconso.js`, job `controle` de `donnees.yml`, depuis `main` seulement) : avec les fonctions de `core.js`, vérifie les 13 champs utiles, la date de la dernière fiche (5 jours de silence au plus), l'export des rappels en cours, la colonne des codes-barres ; mesure la part de codes-barres et de zones de vente comprises. Échec = e-mail de GitHub, sans bloquer la publication.
   Depuis le 30/12/2026, il détaille aussi les fiches sans code-barres lisible (cause, exemples, comparaison avec le second jeu, part par mois et par catégorie) et les zones de vente non comprises.
2. **Second passage** à 13 h 41 UTC : rattrape un passage du matin raté ou retardé (28/12/2026 : prévu 5 h 23, publié 14 h 35).
3. **Source en retard** : `sources[…].at` = dernier relevé réussi ; au-delà de 48 h, l'onglet Europe ou Monde le dit (`AP.lateSources`).
4. **Sources étudiées le 29/12/2026, non intégrées** (liens officiels dans « Autres pays ») :

| Source | Raison |
|---|---|
| Italie, Ministero della Salute | Licence CC BY 4.0, environ 600 avis par an, mais d'autres projets signalent que le site refuse (403) un programme qui ne se fait pas passer pour Chrome : jamais fait ici. À demander au ministère. Le dépôt tiers `allerta-consumatori-dati` n'est pas une source officielle. |
| États-Unis, USDA FSIS (viandes) | API officielle, mais refus signalé des programmes (Akamai) |
| Allemagne, lebensmittelwarnung.de | Pas d'API ; reprise seulement intégrale et sans mélange avec d'autres sources |
| Luxembourg, ALVA ; Irlande, FSAI | Pas de jeu de données ni de licence de réutilisation trouvés pour les rappels |

---

### 6.21 Fiches sans code-barres ✅ (app 1.25.1)

1. **Mesure du 30/12/2026** (contrôle quotidien, vrai service) : 71 des 100 dernières fiches sans code-barres lisible. 39 vides, une trentaine de véhicules (dates de fabrication à la place du code), 2 numéros factices ou de balance, 2 numéros de lot. Le second jeu officiel n'a de code pour **aucune** de ces 71 fiches : **ce n'est pas un défaut de lecture**. Rappels en cours : 46 % des fiches d'alimentation ont un code.
2. **Conséquence** : le scan seul ne suffit pas. Après « Aucun rappel officiel connu », l'application propose « Chercher dans les rappels » par la marque ou le nom (`findByName`).
3. **Produits pesés en « 02 »** : `AP.variableKey` lit aussi ce préfixe ; `AP.recallArticles` lit l'article d'une fiche dont le code est un modèle au prix à zéro sans clé juste (« 0207511000000 »). Au scan : rappels en cours, puis jeu des codes-barres. Même règle application fermée (`VeilleRules.articleKey`). Toujours « rappel possible ».
4. **Tests** : `tests/detection.test.js`, `VeilleRulesTest`. Limite : hors ligne, la base des codes-barres ne contient pas ces modèles.

---

## 7. Notifications : logique serveur

```
pour chaque nouvelle fiche F :
    utilisateurs_cibles =
        ceux ayant un GTIN de F dans « Mes produits » ou leur historique   (priorité haute)
      ∪ ceux ayant une enseigne de F dans « Mes magasins »                 (normale)
      ∪ ceux suivant la catégorie de F                                     (normale)
    dédoublonner, respecter les préférences, envoyer par FCM / APNs
```

Pour limiter les données personnelles, la correspondance « Mes produits » peut aussi se faire **sur le téléphone** : le serveur envoie une notification silencieuse « nouveaux GTIN », et l'app vérifie localement. C'est aussi le cas pour les tickets, qui ne quittent jamais le téléphone.

---

## 8. Signalements des utilisateurs

- Les rappels officiels sont **publiés uniquement par les professionnels**, qui ont l'obligation de les déclarer sur pro.rappel.conso.gouv.fr. L'app ne peut pas créer de rappel.
- Un bouton « Signaler un problème » redirige vers **SignalConso**, la plateforme officielle de signalement des consommateurs.
- Si un espace de signalements communautaires est ajouté plus tard :
  - affichage **séparé**, libellé « Signalements non vérifiés » ;
  - jamais mélangé visuellement avec les rappels officiels ;
  - modération obligatoire (risque de diffamation envers une marque).

---

## 9. Cadre légal et conformité

- **Licence des données** : vérifier la licence affichée sur le jeu de données (généralement la Licence Ouverte Etalab). Elle impose de **citer la source** (« Source : RappelConso — DGCCRF ») et la date de mise à jour.
- **RGPD** : la géolocalisation (y compris l'alerte à l'approche, traitée sur le téléphone ; seule une position arrondie à ~100 m part vers OpenStreetMap, et l'heure des alertes envoyées est gardée 24 h), l'historique de scan et les tickets de caisse sont des données personnelles. Il faut un consentement explicite, le traitement local quand c'est possible, une durée de conservation limitée (90 jours pour les tickets), une politique de confidentialité et une suppression de compte simple.
- **Responsabilité** : mention dans l'app et les CGU. L'application relaie les informations officielles. Une absence de rappel ne garantit pas qu'un produit est sans danger. En cas de symptômes, il faut consulter un médecin ou appeler le 15.
- **Médicaments** : rappels de l'ANSM relayés de la 1.8.0 à la 1.11.0, retirés en 1.12.0 (§6.8).
- **INC, 60 Millions de consommateurs** : aucun contenu repris sans accord écrit ; demandes d'autorisation à envoyer (liens et extraits).

---

## 10. Feuille de route

**MVP (6 à 8 semaines)**
1. ✅ Synchronisation RappelConso V2 (1.7.0 : deux jeux, rattrapage, surveillance ciblée, revérification des lots)
2. Liste, recherche et fiche détail
3. Scan avec cache hors ligne
4. Notifications par catégorie et « Mes produits »

**V2**
5. Localisation et filtre par enseigne (OpenStreetMap) — ✅ alerte à l'approche d'un magasin, application fermée (APK 1.3.0)
6. ✅ « Mes magasins habituels » (1.9.0) ; ✅ alertes application fermée sans serveur (APK 1.9.0, §6.4.1) ; ✅ magasin reconnu application ouverte (1.9.0)
7. ~~Intégration ANSM~~ (1.8.0, retirée en 1.12.0, §6.8)

**V3**
8. ✅ Safety Gate (Europe) — liste, scan et produits suivis (1.7.0, §6.7) ; RASFF, alertes alimentaires (1.8.0, §6.7.1)
9. ✅ Widget d'écran d'accueil, partage d'une alerte à un proche (1.10.0)
10. Éventuel espace de signalements communautaires modéré

Les pistes d'évolution au-delà de la V3 sont détaillées au §12. Le scan du ticket de caisse (§12.1) est déjà présent dans l'app web V1.1.

---

## 11. Points à confirmer avant de coder

- [x] Relever les **identifiants techniques exacts** des champs (§2) : vérifiés sur une fiche réelle et sur la liste des 35 colonnes publiée (07/12/2026). Reste à faire, une fois l'API joignable : un appel direct pour confirmer.
- [x] Format des GTIN multiples : une ligne par GTIN dans `rappelconso-v2-gtin-trie` (colonne entière, zéros de tête perdus) ; dans `rappelconso-v2-gtin-espaces`, pas de colonne `gtin`, codes en tête de chaque produit de `identification_produits`.
- [~] **Lots** : format `GTIN$lot$type de date$date 1$date 2` confirmé sur une fiche réelle, lu par position depuis la 1.7.0. Reste à relever sur une centaine de fiches le format des dates (ISO ou jj/mm/aaaa) et le sens de deux dates (plage ou deux dates distinctes).
- [x] Format des distributeurs : texte libre (`distributeurs`, toujours rempli) + lien vers un document (`lien_vers_la_liste_des_distributeurs`, ~24 % des lignes). Le filtre par enseigne reste fondé sur le texte libre.
- [~] Licence : Licence Ouverte v2.0 (métadonnée). Quotas anonymes de l'API : non vérifiés.
- [ ] Mesurer le délai réel de publication (API V2 contre site RappelConso).
- [ ] Étudier l'existant (RappAlert.fr, l'application RappelConso) pour définir ce qui différencie l'app.
- [ ] **Safety Gate** : relever un rapport en français (`?language=fr`) pour confirmer que la structure et les numéros d'alerte sont identiques à l'anglais ; vérifier les premiers passages du workflow `donnees.yml`.
- [ ] **RASFF** : vérifier le premier passage réel de `donnees.yml` (la recherche publique n'a pas pu être appelée depuis l'environnement de développement ; format vérifié sur une notification réelle).
- [ ] **INC et 60 Millions** : réponse aux demandes d'autorisation (liens « Pour aller plus loin », extraits).
- [ ] **Veille application fermée** : mesurer sur de vrais téléphones (Samsung, Xiaomi, Pixel) l'intervalle réel entre deux passages en économie d'énergie.
- [~] **Ticket de caisse** : le prototype V1.1 lit correctement un ticket net (test sur une image de ticket générée). Vrais tickets essayés : Intermarché (1.15.0), Carrefour Market (1.17.1, 2/2 produits). Reste à tester sur de **vrais tickets** des autres grandes enseignes (papier thermique pâli, froissé, photos en magasin) et à mesurer le taux de fausses alertes sur un mois de rappels réels (§12.1).
- [ ] **Cartes de fidélité / drive** : vérifier si les enseignes proposent un export ou une API de l'historique d'achat, et à quelles conditions (§12.1). Recherche du 12/12/2026 : historique visible dans les applications des enseignes (Mon E.Leclerc, Carrefour), aucune API publique trouvée ; seules pistes réalistes : partenariat ou export RGPD (art. 20) importé à la main.
- [ ] **Cartes dématérialisées** (§12.1.1) : essayer l'affichage à l'écran sur les caisses de 4 ou 5 enseignes (dont une caisse automatique) et noter les formats de code-barres des cartes réelles ; même essai pour les codes-barres de produits dessinés (§6.11).

---

## 12. Pistes d'évolution

*Idées issues de la séance de réflexion du 27/11/2026. Objectif : se démarquer de l'application officielle RappelConso. Elles sont à prioriser et ne sont pas encore planifiées, sauf mention contraire.*

> **Piste prioritaire : le scan du ticket de caisse.** ✅ Réalisé dans l'app web V1.1 (6/12/2026). C'est la fonctionnalité qui rend l'app utile au quotidien sans effort de la part de l'utilisateur.

### 12.1 Détecter les achats sans effort

- ✅ **Scan du ticket de caisse** (V1.1) : l'utilisateur prend une photo du ticket. L'app lit les produits par OCR et les compare aux rappels. Il n'a plus à scanner chaque article.
  - ✅ **Lecture plus fiable** : deux 1.15.0 faites en parallèle par deux conversations le 13/12/2026, **fusionnées en 1.15.1**.
    - Branche `v1.15.0-lecture-tickets` (non publiée seule) : recadrage `paperBox`, seuil local de Bradley `binarize`, `ticketScale` 1 400 px, Tesseract mode 4 ; nettoyage des lignes (suite de mots en majuscules, prix, « EUR », code TVA et bruit retirés ; enseigne la plus haute, même mal lue) ; photo Android en 3 000 px.
    - Banc d'essai commun (12 photos, 135 produits) : 131 retrouvés avec la préparation de la branche, 133 avec celle de `main` (détails ci-dessous). Gardée : celle de `main`, à 1 400 px, avec une marge de recadrage plus large (6 % et 5 %) pour que le redressement ne coupe pas les coins. Ajoutés de la branche : nettoyage des tickets en majuscules (décidé sur les lignes qui portaient un prix, pour ne pas abîmer les tickets en minuscules comme Lidl), « EUR » et volumes, enseigne la plus haute et mal lue (complétée pour les noms courts : « IIDI » pour Lidl), photo Android en 3 000 px, tests sur un vrai ticket Intermarché.
  - **Réalisation** : OCR sur le téléphone avec Tesseract.js (modèle français, la photo n'est envoyée nulle part). Extraction des lignes de produits, de l'enseigne et de la date. Liste corrigeable par l'utilisateur.
  - **Rapprochement** : comparaison mot à mot, un mot abrégé correspond au début d'un mot du rappel (« FROM » → fromage), plus un petit dictionnaire d'abréviations. Au moins deux mots en commun couvrant 60 % de la ligne. Rappels publiés jusqu'à 60 jours avant l'achat.
  - **Niveaux** : « Correspondance forte » si presque tous les mots sont retrouvés et que la marque ou l'enseigne confirme, sinon « possible ». Les rappels d'autres enseignes restent affichés (règle « mettre en avant, ne jamais masquer »).
  - **Suivi** : ticket surveillé 90 jours, alerte « Un rappel pourrait concerner un de vos achats », bouton « Ce n'est pas mon produit ».
  - Le résultat reste prudent : « rappel possiblement lié à cet achat, vérifiez le lot ».
  - **Lecture des tickets de grandes surfaces (1.15.0)**, après un retour de l'utilisateur (« tickets mal lus ») :
    1. Papier repéré (plus grande zone claire sur une image de 300 px, seuil d'Otsu, `AP.ocrCrop`) et recadré ; pas de recadrage si le fond est clair ou si la zone est trop petite.
    2. Ticket redessiné depuis la photo en pleine résolution à 1 400 px de large (1 600 en 1.15.0), 5 Mpx et × 2,5 au plus (`AP.ocrScale`). Avant : photo entière réduite à 2200 px, texte trop petit pour un ticket photographié en entier.
    3. Ombres et jaunissement retirés : fond = maximum local par cellules (1/40 du petit côté), élargi et lissé, image divisée par le fond, puis 0,5 % le plus sombre en noir et papier en blanc (`AP.ocrClean`).
    4. Inclinaison mesurée de −10° à +10° (variance des projections de l'encre, `AP.ocrSkew`) et corrigée au-delà de 0,5° (`AP.ocrRotate`).
    5. Tesseract en mode 6 (« bloc de texte uniforme »), espaces conservés.
    6. Lignes nettoyées (`AP.ocrLine`) : signes isolés des marges de colonnes, prix et tout ce qui le suit (TVA, débris) ; chiffres pris pour des lettres au milieu d'un mot (`AP.ocrFix` : 0→O, 1→I, 5→S, 8→B) ; une ligne qui portait un prix n'est jamais prise pour l'en-tête de l'enseigne.
    7. Mots (`AP.tokTicket`, tickets seulement, la comparaison par le nom reste identique à Android) : début de mot, abréviation sans voyelles (même première lettre, lettres dans l'ordre, la moitié du mot au moins, une voyelle au plus), une lettre mal lue pour 6 lettres et plus ; « CRF » = Carrefour.
    8. Banc d'essai : 12 photos de tickets de synthèse (Carrefour, Leclerc, Intermarché, Lidl, Auchan ; pâles, ombrés, inclinés, froissés, entiers sur une table, 25 articles) : 36/135 produits retrouvés avant, 133/135 après ; essai dans Chromium avec l'application : 10/10 sur les deux photos les plus difficiles. La lecture du lot sur l'emballage garde la préparation simple.
  - **Vrai ticket Carrefour Market (1.17.1)**, photo de l'utilisateur du 14/12/2026 (2 articles, papier froissé, filigrane du dos visible) : l'app gardait en-tête, pied et bruit comme produits et perdait la ligne Bacardi. Corrigé : liste des produits bornée par l'en-tête des colonnes et le premier total (`AP.ticketZone`) ; colonne des prix coupée au premier grand écart suivi de centimes ; « € » lu « 6 » ; pas de code postal dans la liste des produits ; heure « 8H30 » ; quantité lue en lettres (« T0CL ») ; deux lettres de même forme (`lookAlike` : « BACAROT » → Bacardi, « possible » seulement). Résultat : 2 lignes sur 2, plus aucun bruit. Limite : le recadrage n'a pas trouvé le papier (mur aussi clair que le ticket), la police étroite reste mal lue (« BE L'RAPPY » → « BE URAPPY »).
  - À améliorer : vrais tickets de chaque enseigne à essayer ; dictionnaire d'abréviations par enseigne et autres marques de distributeur (« MDD », « MP ») ; apprentissage à partir des corrections de l'utilisateur ; correction de perspective.
- **Lien avec les cartes de fidélité ou l'historique du drive** : vérification automatique des achats des dernières semaines. Cela dépend de ce que les enseignes rendent accessible (voir §11).
- **Inventaire frigo et placard** : les produits scannés restent en mémoire et sont surveillés contre les rappels publiés plus tard. C'est une extension de « Mes produits » (§6.1).

#### 12.1.1 Portefeuille de cartes de fidélité ✅ (app 1.13.0)

Réalisé d'après la conception du 12/12/2026 (fonction de confort, sans onglet principal).
1. **Accès** (1.13.1, à la demande de l'utilisateur) : écran **Magasin** → rubrique « Mes cartes de fidélité » (ouverte, ligne d'état), adresse `#cartes` ; lien « Mes cartes de fidélité » dans Mes produits ; bouton « Montrer ma carte » sur l'écran Magasin (magasin reconnu ou choisi) et dans le bandeau « Vous êtes chez… ».
2. **Ajout** : photo du code lue par html5-qrcode (EAN-13, EAN-8, UPC-A/E, Code 128, Code 39/93, QR, PDF417, ITF) ou saisie ; format deviné (`AP.cardFormatGuess`), corrigé s'il ne convient pas au numéro (`AP.cardFormatFits`) ; enseigne de `AP.ENSEIGNES` ou « Autre » ; 20 cartes au plus ; même numéro chez la même enseigne = remplacement.
3. **Affichage en caisse** : fond blanc, code régénéré sans réseau (JsBarcode et qrcode-generator, MIT, dans `lib/`), numéro en clair groupé par 4 ; APK : luminosité au maximum et écran maintenu allumé (`LotCheckSysteme.screen`), rétablis à la fermeture ; navigateur : Wake Lock. PDF417 : non redessiné, le numéro est affiché.
4. **Bandeau rappels** sous la carte (`AP.cardBanner`) : comptes identiques à `AP.storeSummary`, rappels vendus partout jamais masqués, « Aucun rappel en cours ne cite … », date de la liste et source ; liste de plus de 30 jours → « à mettre à jour » ; « Voir les rappels » met l'enseigne en tête.
5. **Lien avec les magasins** : réglage « Mettre en avant les rappels des enseignes de mes cartes » (activé par défaut) → enseignes ajoutées à `AP.storeKeys` après les choix explicites (tri seulement) et à la veille, **sans numéro**.
6. **Vie privée** : numéros uniquement sur le téléphone (clé `cards`) ; export / import manuel (`AP.cardsExport`, `AP.cardsImport`) ; suppression d'une carte ou de toutes (double toucher).
7. **Marques** : nom en texte, couleur choisie, aucun logo.
8. **Tests** : `tests/cartes.test.js` (formats, rangement, bandeau = storeSummary, aucun numéro dans la veille, export/import, bibliothèques MIT déclarées) ; essai Chromium : EAN-13, Code 128 et QR affichés puis relus par le lecteur de l'application.

### 12.2 Des alertes adaptées à chacun

- **Profils du foyer** : bébé, femme enceinte, allergies (gluten, arachide…), personne âgée, animal de compagnie. Certains rappels passent alors en priorité haute selon le profil, par exemple « allergène non déclaré » pour un allergique, ou listeria pour une femme enceinte.
- **Foyer partagé** : un rappel détecté pour un membre prévient tout le foyer.
- **Veille pour un proche** : surveiller les produits d'un parent âgé et recevoir l'alerte à sa place.
- ⚠️ **RGPD** : les allergies, la grossesse et l'état de santé sont des **données de santé**, une catégorie sensible (art. 9 RGPD). Elles exigent un consentement explicite et doivent être stockées et traitées **uniquement sur le téléphone** dans la mesure du possible.

#### 12.2.1 Profils du foyer ✅ (app 1.10.0)

Réalisé d'après la conception de LotCheck Plus (document du projet `lotcheck-plus-offre-payante.md`, §13.2), **sans le paiement** : l'abonnement Google Play (au-delà d'un membre) demande la publication sur le Play Store ; tous les profils sont gratuits dans l'APK GitHub.

1. Profil `{ id, name, kind, allergies[], fragile }`, 8 au plus ; types adulte, bébé, enfant, femme enceinte, personne âgée, animal ; 14 allergènes du règlement UE 1169/2011 ; option immunité affaiblie.
2. Règles en données (`AP.foyerRules` : motifs qui doivent tous figurer, portée « fiche sans titre » pour les allergies, priorité haute ou normale), appliquées par `AP.profileReasons` / `AP.foyerHits` / `AP.foyerRank` et, pour la priorité haute, par la veille Android (`VeilleRules.Rule`). Parité JavaScript / Java vérifiée par `foyer-cas.tsv` (écrit par `tests/foyer.test.js`, lu par `VeilleRulesTest`).
3. Affichage : groupe « Concerne votre foyer » en tête (rien n'est masqué), pastilles « Pour… » / « À noter pour… », bloc « Pour votre foyer » dans la fiche avec renvoi au médecin. Alerte `foyer` (réglage « Quand un rappel concerne un membre de mon foyer »).
4. RGPD : données de santé (art. 9) sur le téléphone uniquement ; sauvegarde Android désactivée (`allowBackup="false"`).


- **Guide du remboursement** : quoi rapporter, où, avec quel justificatif (à partir des « modalités de compensation » de la fiche), et un suivi « remboursé / en attente ». Le ticket de caisse photographié peut servir de justificatif.
#### 12.3.1 Réalisé (app 1.10.0)

- **Fiches risques** (`AP.RISQUES`) : listeria, salmonelle, E. coli STEC, botulisme, allergène non déclaré, oxyde d'éthylène, corps étranger. Symptômes, délai, publics, que faire, urgence 15/112 ; sources : Santé publique France, Institut Pasteur, ameli.fr, DGCCRF. Reconnues dans le motif et les risques (`AP.risquesFor`, 2 au plus) ; liste dans Alertes et réglages.
- **Guide du remboursement** (`AP.guideSteps`) : étapes depuis la conduite à tenir, la compensation (« sans ticket » reconnu), le contact et la fin de procédure ; ticket surveillé correspondant (`AP.ticketFor`). Suivi `demarches` (À faire, Rapporté en attente, Remboursé, Terminé sans remboursement) et photo du justificatif, sur le téléphone ; liste « Mes démarches » dans Mes produits.

- **Fiches risques en langage simple** : listeria, salmonelle, E. coli… Elles décrivent les symptômes à surveiller et leur délai d'apparition, en s'appuyant **uniquement sur les préconisations officielles** et les sources de santé publique, avec un renvoi vers le médecin ou le 15.
- **Couplage anti-gaspi** : rappels de DLC sur l'inventaire. Les gens ouvrent ainsi l'app chaque semaine, pas seulement le jour d'un rappel.

### 12.4 Pistes de financement (sans revente de données)

- **Version pro** pour les crèches, cantines, EHPAD et petites épiceries : vérification de leur stock et registre de traçabilité des contrôles.
- **Partenariats** avec des mutuelles ou des associations de consommateurs.
- **Option payante (freemium)** : foyer partagé, profils multiples. Les alertes de sécurité de base, dont le scan du ticket, restent **gratuites**.
