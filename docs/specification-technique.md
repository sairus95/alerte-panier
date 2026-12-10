# Spécification technique — Application de rappel de produits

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
| **ANSM** | Rappels de médicaments et dispositifs médicaux (absents de RappelConso) | Source secondaire | V2 |
| **Safety Gate (ex-RAPEX)** | Alertes européennes sur les produits non alimentaires dangereux | Source complémentaire | V3 |

### Jeux de données RappelConso V2

- `rappelconso-v2-gtin-trie` : produits triés par GTIN.
- `rappelconso-v2-gtin-espaces` : même contenu, les codes GTIN y sont séparés par des espaces.
- L'ancien jeu de données V1 (`rappelconso0`) est **déprécié** : ne pas l'utiliser.
- ⚠️ Le jeu de données ne contient **que les produits dotés d'un GTIN**. Les produits sans code-barres (vrac, à la coupe, boucherie) ne sont pas trouvables par scan. Il faut une recherche texte en complément.

### Accès

- API Opendatasoft : `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/{dataset_id}/records`
- Exports complets (CSV / JSON) : `.../datasets/{dataset_id}/exports/json`
- ⚠️ Limite connue de l'API `records` : **10 000 résultats maximum** en pagination (`offset`). Le chargement initial doit donc passer par l'**export**, pas par la pagination.
- ⚠️ Un retard d'environ **1 h** de l'API V2 par rapport à la publication a été signalé par des développeurs. À intégrer dans les promesses faites à l'utilisateur (« alertes sous 1 à 2 h »).

### Champs utiles (libellés officiels)

Les identifiants techniques exacts sont à relever sur un échantillon JSON (voir §11).

| Libellé | Usage |
|---|---|
| ID de la fiche / Référence fiche | Clé unique du rappel |
| Titre de la fiche | Affichage liste |
| Date de publication | Tri, synchronisation incrémentale |
| GTIN (code-barres) | Correspondance avec le scan |
| Identifiant unique produit | Clé produit |
| Catégorie / sous-catégorie | Filtres |
| Marque, modèle / référence, lots | Affichage et vérification par l'utilisateur |
| Date de début / fin de commercialisation | Rappel « actif » ou non |
| Zone géographique de vente | Filtre géographique |
| Lien vers la liste des distributeurs | Filtre par enseigne / magasin |
| Motif du rappel, risques encourus, description complémentaire du risque | Fiche détail |
| Préconisations sanitaires | Fiche détail (affichées telles quelles) |
| Conduite à tenir par le consommateur, modalités de compensation | Fiche détail |
| Nature juridique du rappel | Fiche détail (volontaire / imposé) |
| Marque de salubrité | Fiche détail (produits animaux) |
| Liens vers les images, affichette PDF, lien vers la fiche RappelConso | Visuels + lien vers la source |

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

**SignalementUtilisateur** (séparé des rappels officiels, voir §8)

---

## 5. Synchronisation

1. **Chargement initial** : téléchargement de l'export JSON complet, puis insertion en base.
2. **Mise à jour incrémentale** toutes les 15 minutes : requête `records` filtrée sur `date_publication > dernière_synchro`, triée par date décroissante.
3. **Rafraîchissement complet** chaque nuit via l'export, pour récupérer les fiches *modifiées* (une fiche peut être mise à jour après publication : nouveaux lots, nouveaux distributeurs).
4. **Normalisation** :
   - éclater les GTIN multiples en une ligne par GTIN ;
   - compléter chaque GTIN à 14 chiffres (zéros à gauche) pour comparer EAN-8, EAN-13 et UPC-A ;
   - normaliser les noms d'enseignes (minuscules, sans accents, table de correspondance des variantes).
5. **Détection des nouveautés** : chaque nouvelle fiche déclenche le moteur de notifications (§7).

---

## 6. Fonctionnalités

### 6.1 Scan

1. L'utilisateur scanne le code-barres (EAN-13, EAN-8 ou UPC).
2. Le code est normalisé en GTIN-14, puis recherché **d'abord dans le cache local** (fonctionne sans réseau en magasin), ensuite sur le backend.
3. Trois résultats possibles :
   - 🔴 **Rappel trouvé** : fiche détail avec les lots et dates concernés, que l'utilisateur doit **comparer avec son produit** (un même GTIN peut n'être rappelé que pour certains lots), et la conduite à tenir.
   - 🟢 **Aucun rappel connu** : formulation prudente obligatoire. Écrire « Aucun rappel officiel connu pour ce code-barres », **jamais** « Produit sûr ».
   - ⚪ **Produit sans code-barres ou introuvable** : proposer la recherche par nom ou par marque.
4. Le produit scanné peut être ajouté à **« Mes produits »** pour être alerté si un rappel est publié plus tard.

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
6. Option : « Mes magasins habituels » (2 à 3 enseignes) pour les notifications.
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

### 6.4 Notifications

Déclencheurs :
- nouveau rappel sur un produit de « Mes produits » ou de l'historique de scan → **priorité haute** ;
- nouveau rappel qui ressemble à un achat d'un ticket surveillé (§12.1) → **priorité haute** ;
- nouveau rappel dans « Mes magasins habituels » ;
- nouveau rappel dans les catégories suivies (ex. alimentation bébé, allergènes).

Paramètres : choix des catégories, mode silencieux la nuit, résumé quotidien ou alertes immédiates.

---

### 6.6 Mise à jour automatique de l'application ✅ (APK 1.4.0)

1. **Numéro de build** : `version.js` (`self.LOTCHECK_VERSION`) porte la version de `package.json` et le numéro de build, réécrit à la compilation (APK : numéro d'exécution du workflow ; site : idem). Les notes de chaque release contiennent `<!-- lotcheck-build: {"version":"1.4.0","build":42} -->`. Une version plus haute, ou la même avec un build plus haut (étiquette republiée), est une mise à jour.
2. **Bouton « Mise à jour » de la barre du haut** (1.6.0, tous les écrans ; jaune « Mettre à jour 1.x.y » si une version est disponible ; icône seule sous 360 px de large), **bouton « Mettre à jour LotCheck »** (1.5.0, en haut d'Alertes et réglages) et bouton du bandeau : recherche, puis `LotCheckSysteme.installApk` télécharge l'APK dans le cache de l'app (progression `updateProgress`), vérifie le nom de paquet et un `versionCode` plus élevé, et ouvre l'installateur via FileProvider. Sans l'autorisation « Installer des applications inconnues », le réglage s'ouvre (`ACTION_MANAGE_UNKNOWN_APP_SOURCES`). Android confirme toujours. Seules les URL `https://github.com/sairus95/alerte-panier/releases/download/…apk` sont acceptées.
3. **Recherche automatique** : `AP.checkUpdate` interroge `https://api.github.com/repos/sairus95/alerte-panier/releases/latest` au démarrage (sans attendre RappelConso) et au retour dans l'app, deux fois par jour au plus (limite anonyme : 60 appels/h). Bandeau « Mettre à jour (taille) » / « Plus tard » (3 jours), notification unique par version si les notifications sont activées. Le bouton ouvre l'APK dans le navigateur (`LotCheckSysteme.openUrl`) ; Android exige une confirmation pour installer.
3. **Web** : le service worker change de nom de cache à chaque déploiement ; revérifié au retour dans l'app ; bandeau « Recharger maintenant » quand une nouvelle version a pris la main.
4. **Réglage** « Mettre à jour LotCheck automatiquement » (activé par défaut) et bouton « Rechercher une mise à jour ».
5. **Sécurité** : seul un `.apk` des Releases de `sairus95/alerte-panier` sur github.com est proposé. Même clé de signature obligatoire.
6. **Tests** : `tests/maj-magasins.test.js` (versions, lecture des vraies notes générées par le workflow, APK refusé hors dépôt, fichiers du service worker présents dans les copies web et Pages).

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
- **Médicaments** : ne pas les présenter comme couverts tant que la source ANSM n'est pas intégrée.

---

## 10. Feuille de route

**MVP (6 à 8 semaines)**
1. Synchronisation RappelConso V2 et base de données
2. Liste, recherche et fiche détail
3. Scan avec cache hors ligne
4. Notifications par catégorie et « Mes produits »

**V2**
5. Localisation et filtre par enseigne (OpenStreetMap) — ✅ alerte à l'approche d'un magasin, application fermée (APK 1.3.0)
6. « Mes magasins habituels »
7. Intégration ANSM (médicaments)

**V3**
8. Safety Gate (Europe)
9. Widget d'écran d'accueil, partage d'une alerte à un proche
10. Éventuel espace de signalements communautaires modéré

Les pistes d'évolution au-delà de la V3 sont détaillées au §12. Le scan du ticket de caisse (§12.1) est déjà présent dans l'app web V1.1.

---

## 11. Points à confirmer avant de coder

- [ ] Télécharger un échantillon JSON de `rappelconso-v2-gtin-trie` et relever les **identifiants techniques exacts** des champs (§2).
- [ ] Vérifier le format des GTIN multiples (séparateur, un ou plusieurs par ligne) dans les deux variantes du jeu de données.
- [ ] Vérifier le format de la liste des distributeurs : lien vers un fichier ou texte libre ? Cela détermine la difficulté du filtre par enseigne.
- [ ] Confirmer la licence et les conditions d'usage de l'API (quotas, clé éventuelle).
- [ ] Mesurer le délai réel de publication (API V2 contre site RappelConso).
- [ ] Étudier l'existant (RappAlert.fr, l'application RappelConso) pour définir ce qui différencie l'app.
- [ ] **Ticket de caisse** : le prototype V1.1 lit correctement un ticket net (test sur une image de ticket générée). Reste à tester sur de **vrais tickets** des grandes enseignes (papier thermique pâli, froissé, photos en magasin) et à mesurer le taux de fausses alertes sur un mois de rappels réels (§12.1).
- [ ] **Cartes de fidélité / drive** : vérifier si les enseignes proposent un export ou une API de l'historique d'achat, et à quelles conditions (§12.1).

---

## 12. Pistes d'évolution

*Idées issues de la séance de réflexion du 27/11/2026. Objectif : se démarquer de l'application officielle RappelConso. Elles sont à prioriser et ne sont pas encore planifiées, sauf mention contraire.*

> **Piste prioritaire : le scan du ticket de caisse.** ✅ Réalisé dans l'app web V1.1 (6/12/2026). C'est la fonctionnalité qui rend l'app utile au quotidien sans effort de la part de l'utilisateur.

### 12.1 Détecter les achats sans effort

- ✅ **Scan du ticket de caisse** (V1.1) : l'utilisateur prend une photo du ticket. L'app lit les produits par OCR et les compare aux rappels. Il n'a plus à scanner chaque article.
  - **Réalisation** : OCR sur le téléphone avec Tesseract.js (modèle français, la photo n'est envoyée nulle part). Extraction des lignes de produits, de l'enseigne et de la date. Liste corrigeable par l'utilisateur.
  - **Rapprochement** : comparaison mot à mot, un mot abrégé correspond au début d'un mot du rappel (« FROM » → fromage), plus un petit dictionnaire d'abréviations. Au moins deux mots en commun couvrant 60 % de la ligne. Rappels publiés jusqu'à 60 jours avant l'achat.
  - **Niveaux** : « Correspondance forte » si presque tous les mots sont retrouvés et que la marque ou l'enseigne confirme, sinon « possible ». Les rappels d'autres enseignes restent affichés (règle « mettre en avant, ne jamais masquer »).
  - **Suivi** : ticket surveillé 90 jours, alerte « Un rappel pourrait concerner un de vos achats », bouton « Ce n'est pas mon produit ».
  - Le résultat reste prudent : « rappel possiblement lié à cet achat, vérifiez le lot ».
  - À améliorer : dictionnaire d'abréviations par enseigne, marques de distributeur (« CRF », « MDD »), apprentissage à partir des corrections de l'utilisateur.
- **Lien avec les cartes de fidélité ou l'historique du drive** : vérification automatique des achats des dernières semaines. Cela dépend de ce que les enseignes rendent accessible (voir §11).
- **Inventaire frigo et placard** : les produits scannés restent en mémoire et sont surveillés contre les rappels publiés plus tard. C'est une extension de « Mes produits » (§6.1).

### 12.2 Des alertes adaptées à chacun

- **Profils du foyer** : bébé, femme enceinte, allergies (gluten, arachide…), personne âgée, animal de compagnie. Certains rappels passent alors en priorité haute selon le profil, par exemple « allergène non déclaré » pour un allergique, ou listeria pour une femme enceinte.
- **Foyer partagé** : un rappel détecté pour un membre prévient tout le foyer.
- **Veille pour un proche** : surveiller les produits d'un parent âgé et recevoir l'alerte à sa place.
- ⚠️ **RGPD** : les allergies, la grossesse et l'état de santé sont des **données de santé**, une catégorie sensible (art. 9 RGPD). Elles exigent un consentement explicite et doivent être stockées et traitées **uniquement sur le téléphone** dans la mesure du possible.

### 12.3 Aider à agir après l'alerte

- **Guide du remboursement** : quoi rapporter, où, avec quel justificatif (à partir des « modalités de compensation » de la fiche), et un suivi « remboursé / en attente ». Le ticket de caisse photographié peut servir de justificatif.
- **Fiches risques en langage simple** : listeria, salmonelle, E. coli… Elles décrivent les symptômes à surveiller et leur délai d'apparition, en s'appuyant **uniquement sur les préconisations officielles** et les sources de santé publique, avec un renvoi vers le médecin ou le 15.
- **Couplage anti-gaspi** : rappels de DLC sur l'inventaire. Les gens ouvrent ainsi l'app chaque semaine, pas seulement le jour d'un rappel.

### 12.4 Pistes de financement (sans revente de données)

- **Version pro** pour les crèches, cantines, EHPAD et petites épiceries : vérification de leur stock et registre de traçabilité des contrôles.
- **Partenariats** avec des mutuelles ou des associations de consommateurs.
- **Option payante (freemium)** : foyer partagé, profils multiples. Les alertes de sécurité de base, dont le scan du ticket, restent **gratuites**.
